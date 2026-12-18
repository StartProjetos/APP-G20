// Teste de interface + lógica dos serviços contra um Firestore FALSO em memória.
// ATENÇÃO: isto NÃO testa as regras de segurança reais (firestore.rules) — para isso use tests/rules.test.mjs.
// Uso: FAKE_FIREBASE=1 VITE_FIREBASE_*=x npx vite build --outDir .fake-dist && node tests/ui.fake.test.mjs
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const DIST = path.resolve(process.argv[2] || '.fake-dist');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let p = path.join(DIST, decodeURIComponent(req.url.split('?')[0]));
  if (!fs.existsSync(p) || fs.statSync(p).isDirectory()) p = path.join(DIST, 'index.html');
  res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' });
  fs.createReadStream(p).pipe(res);
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

let pass = 0; const fails = [];
const ok = (cond, name) => { if (cond) { pass += 1; console.log('  ok  ', name); } else { fails.push(name); console.log('  FALHA', name); } };

const SEED = `
  window.__seed = () => {
    const { authState, store } = window.__fake;
    authState.users['conf@x.com'] = { uid: 'u-conf', password: 'senha123' };
    authState.users['sup@x.com'] = { uid: 'u-sup', password: 'senha123' };
    authState.users['novo@x.com'] = { uid: 'u-novo', password: 'senha123' };
    const t = { toDate: () => new Date() };
    store.set('profiles/u-conf', { full_name: 'Carlos Conferente', email: 'conf@x.com', role: 'conferente', active: true });
    store.set('profiles/u-sup', { full_name: 'Sara Supervisora', email: 'sup@x.com', role: 'supervisor_logistica', active: true });
    store.set('companies/c1', { legal_name: 'Distribuidora Norte Ltda', trade_name: 'Norte', cnpj: '11222333000181', active: true });
    store.set('companies/c2', { legal_name: 'Inativa SA', trade_name: null, cnpj: null, active: false });
  };
  window.__seed();
`;

const browser = await chromium.launch();
async function newSession(email) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript(`window.addEventListener('DOMContentLoaded',()=>{});`);
  await page.goto(`${base}#/login`);
  await page.evaluate(SEED.replace('window.__seed();', ''));
  await page.evaluate(() => window.__seed());
  await page.fill('input[type=email]', email);
  await page.fill('input[type=password]', 'senha123');
  await page.click('button:has-text("Entrar")');
  return { page, errors, ctx };
}
const text = (page) => page.locator('main').innerText();
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

try {
  // ---------- Conferente ----------
  console.log('Conferente');
  const { page, errors } = await newSession('conf@x.com');
  globalThis.__page = page;
  await page.waitForSelector('text=Dashboard', { timeout: 8000 });
  ok(true, 'login do conferente e dashboard');

  // nova operação
  await page.goto(`${base}#/nova-operacao`);
  await page.waitForSelector('text=Nova operação');
  await page.selectOption('select >> nth=0', { index: 1 }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll('main select')[0]?.options.length > 1);
  const companyOptions = await page.locator('main select').first().locator('option').allInnerTexts();
  ok(!companyOptions.some((o) => /Inativa/.test(o)), 'empresa inativa não aparece para nova operação');
  await page.locator('main select').first().selectOption({ label: companyOptions.find((o) => /Norte/.test(o)) });
  const inputs = page.locator('main form input[type=text], main form input:not([type])');
  await page.fill('label:has-text("Nome do motorista") input', 'João da Silva');
  await page.fill('label:has-text("Placa do caminhão") input', 'abc1d23');
  await page.fill('label:has-text("G20 — quantidade prevista") input', '300');
  await page.fill('label:has-text("Mini potes 5 L — quantidade prevista") input', '120');
  await page.click('button:has-text("Revisar e registrar")');
  await page.click('button:has-text("Registrar entrada")');
  await page.waitForSelector('text=Aguardando', { timeout: 6000 }).catch(() => {});
  let ops = await page.evaluate(() => [...window.__fake.store.entries()].filter(([k]) => k.startsWith('operations/')).map(([k, v]) => ({ k, ...v })));
  ok(ops.length === 1 && ops[0].op_number === 1 && ops[0].status === 'aguardando', 'operação criada (OP 1) com status Aguardando atendimento');
  ok(await page.evaluate(() => window.__fake.store.has('active_plates/ABC1D23')), 'trava de placa criada');
  ok(await page.evaluate(() => window.__fake.store.get('counters/operations').value) === 1, 'contador sequencial = 1');
  const opId = ops[0].k.split('/')[1];

  // duplicidade de placa
  await page.goto(`${base}#/nova-operacao`);
  await page.waitForSelector('text=Nova operação');
  await page.waitForFunction(() => document.querySelectorAll('main select')[0]?.options.length > 1);
  await page.locator('main select').first().selectOption({ label: companyOptions.find((o) => /Norte/.test(o)) });
  await page.fill('label:has-text("Nome do motorista") input', 'Outro Motorista');
  await page.fill('label:has-text("Placa do caminhão") input', 'ABC1D23');
  await page.fill('label:has-text("G20 — quantidade prevista") input', '10');
  await page.click('button:has-text("Revisar e registrar")');
  await page.click('button:has-text("Registrar entrada")');
  await page.waitForSelector('text=Já existe uma operação em andamento', { timeout: 5000 }).then(() => ok(true, 'placa duplicada bloqueada com mensagem amigável')).catch(() => ok(false, 'placa duplicada bloqueada com mensagem amigável'));
  ops = await page.evaluate(() => [...window.__fake.store.keys()].filter((k) => k.startsWith('operations/')).length);
  ok(ops === 1, 'nenhuma operação duplicada criada');

  // fluxo na fila
  await page.goto(`${base}#/fila`);
  await page.waitForSelector('button:has-text("Inserir na fila")');
  await page.click('button:has-text("Inserir na fila")');
  await page.waitForSelector('button:has-text("Iniciar carregamento")');
  await page.click('button:has-text("Iniciar carregamento")');
  await page.locator('.modal button.btn-primary, [role=dialog] button.btn-primary').last().click();
  await page.waitForSelector('button:has-text("Finalizar carregamento")');
  await page.click('button:has-text("Finalizar carregamento")');
  const qtyInputs = page.locator('.modal input.qty-input, [role=dialog] input.qty-input');
  await qtyInputs.nth(0).fill('298'); await qtyInputs.nth(1).fill('120');
  await page.click('button:has-text("Revisar")');
  await page.locator('.modal button.btn-success, [role=dialog] button.btn-success').last().click();
  await page.waitForSelector('button:has-text("Conferir quantidades")');
  await page.click('button:has-text("Conferir quantidades")');
  await page.click('button:has-text("Revisar")');
  await page.locator('.modal button.btn-success, [role=dialog] button.btn-success').last().click();
  await page.waitForSelector('button:has-text("Liberar saída")');
  await page.click('button:has-text("Liberar saída")');
  const q2 = page.locator('.modal input.qty-input, [role=dialog] input.qty-input');
  await q2.nth(0).fill('298'); await q2.nth(1).fill('120');
  await page.click('button:has-text("Revisar")');
  await page.locator('.modal button.btn-success, [role=dialog] button.btn-success').last().click();
  await wait(600);
  const op = await page.evaluate((id) => window.__fake.store.get(`operations/${id}`), opId);
  ok(op.status === 'expedido' && op.loaded_g20 === 298 && op.shipped_g20 === 298 && op.planned_g20 === 300, 'fluxo completo: previsto 300 / carregado 298 / expedido 298 separados');
  ok(op.arrived_at && op.queued_at && op.loading_started_at && op.loading_finished_at && op.checked_at && op.released_at, 'todos os horários registrados');
  ok(op.released_by === 'u-conf' && op.arrived_by === 'u-conf', 'usuário responsável registrado em cada etapa');
  ok(!(await page.evaluate(() => window.__fake.store.has('active_plates/ABC1D23'))), 'trava de placa liberada ao expedir');
  const audits = await page.evaluate((id) => [...window.__fake.store.values()].filter((v) => v.record_id === id).map((v) => v.action), opId);
  ok(audits.length === 6 && audits.filter((a) => a === 'WORKFLOW').length === 5 && audits.includes('INSERT'), `auditoria: INSERT + 5 etapas (${audits.length})`);

  // correção
  await page.goto(`${base}#/historico`);
  await page.waitForSelector('text=OP-000001');
  await page.click('text=OP-000001');
  await page.waitForSelector('button:has-text("Corrigir lançamento")');
  await page.click('button:has-text("Corrigir lançamento")');
  await page.waitForSelector('button:has-text("Salvar correção")');
  await page.fill('[role=dialog] label:has-text("Motorista") input', 'João da Silva Santos');
  await page.click('button:has-text("Salvar correção")');
  await page.waitForSelector('[role=alert]').catch(() => {});
  const err1 = await page.locator('[role=alert]').allInnerTexts();
  ok(err1.some((t) => /motivo/i.test(t)), 'correção sem motivo é recusada');
  await page.fill('[role=dialog] textarea >> nth=-1', 'Nome do motorista digitado incompleto.');
  await page.click('button:has-text("Salvar correção")');
  await wait(600);
  const corr = await page.evaluate(() => [...window.__fake.store.values()].filter((v) => v.action === 'CORRECTION'));
  ok(corr.length === 1 && corr[0].reason.includes('incompleto') && corr[0].old_data.driver_name === 'João da Silva' && corr[0].new_data.driver_name === 'João da Silva Santos', 'correção auditada com motivo, valor anterior e novo');

  // produção
  await page.goto(`${base}#/producao`);
  await page.waitForSelector('text=Produção');
  await page.fill('label:has-text("Quantidade") input.qty-input >> nth=0', '1000');
  await page.click('main form button:has-text("Lançar"), main form button.btn-primary');
  await wait(600);
  let prod = await page.evaluate(() => [...window.__fake.store.keys()].filter((k) => k.startsWith('production_records/')));
  ok(prod.length === 1 && /_manha_G20$/.test(prod[0]), 'produção lançada (id composto data_turno_produto)');
  await page.fill('label:has-text("Quantidade") input.qty-input >> nth=0', '5');
  await page.click('main form button:has-text("Lançar"), main form button.btn-primary');
  await page.waitForSelector('text=Já existe lançamento', { timeout: 4000 }).then(() => ok(true, 'lançamento de produção duplicado bloqueado')).catch(() => ok(false, 'lançamento de produção duplicado bloqueado'));

  // dashboard separa produção x expedição
  await page.goto(`${base}#/`);
  await page.waitForSelector('text=G20 produzidos');
  const dash = await text(page);
  ok(/1\.000/.test(dash) && /298/.test(dash), 'dashboard mostra produzido (1.000) e expedido (298) separados');

  // empresas / usuários / auditoria / relatórios
  await page.goto(`${base}#/empresas`);
  await page.waitForSelector('text=Distribuidora Norte');
  ok(true, 'tela de empresas carrega');
  await page.goto(`${base}#/auditoria`);
  await page.waitForSelector('main >> text=Nome do motorista digitado incompleto');
  ok(true, 'tela de auditoria exibe correção');
  await page.goto(`${base}#/relatorios`);
  await page.waitForSelector('text=Expedição diária');
  ok(true, 'tela de relatórios carrega');
  await page.goto(`${base}#/usuarios`);
  await page.waitForSelector('text=Sara Supervisora');
  ok(true, 'tela de usuários lista perfis');
  ok(errors.length === 0, `sem erros de console (${errors.join(' | ').slice(0, 200)})`);

  // ---------- Supervisor ----------
  console.log('Supervisor (somente leitura)');
  const s = await newSession('sup@x.com');
  await s.page.waitForSelector('text=Dashboard', { timeout: 8000 });
  // reaproveita o mesmo banco: copia o estado do conferente não é possível entre contextos; semeia operação mínima
  const menu = await s.page.locator('nav').innerText();
  ok(!/Nova operação/.test(menu) && !/Usuários/.test(menu), 'menu do supervisor sem Nova operação/Usuários');
  await s.page.goto(`${base}#/nova-operacao`);
  await wait(500);
  ok(!(await s.page.locator('main').innerText()).includes('Revisar e registrar'), 'rota de nova operação bloqueada para supervisor');
  await s.page.goto(`${base}#/producao`);
  await s.page.waitForSelector('text=Produção');
  ok(!(await s.page.locator('main form').count()), 'supervisor não vê formulário de produção');
  await s.page.goto(`${base}#/empresas`);
  await s.page.waitForSelector('text=Distribuidora Norte');
  ok(await s.page.locator('button:has-text("Nova empresa")').count() === 1, 'supervisor de logística vê "Nova empresa"');
  await s.page.click('button:has-text("Nova empresa")');
  await s.page.fill('[role=dialog] label:has-text("Razão social") input', 'Comercial Teste Ltda');
  await s.page.click('[role=dialog] button.btn-primary');
  await wait(700);
  ok(await s.page.evaluate(() => [...window.__fake.store.values()].some((v) => v.legal_name === 'Comercial Teste Ltda')), 'supervisor de logística cadastrou empresa');
  ok(await s.page.evaluate(() => [...window.__fake.store.values()].some((v) => v.table_name === 'companies' && v.action === 'INSERT' && v.user_id === 'u-sup')), 'cadastro de empresa auditado com o usuário');

  // ---------- Usuário novo (sem perfil) ----------
  console.log('Primeiro acesso');
  const n = await newSession('novo@x.com');
  await wait(1200);
  const prof = await n.page.evaluate(() => window.__fake.store.get('profiles/u-novo'));
  ok(prof && prof.active === false && prof.role === 'supervisor_logistica', 'perfil criado automaticamente INATIVO e sem privilégio');
  ok(/pendente|aguard/i.test(await n.page.locator('body').innerText()), 'tela de acesso pendente exibida');
} catch (e) {
  console.error('ERRO NO TESTE', e);
  if (globalThis.__page) { console.error('DIALOG:', await globalThis.__page.locator('[role=dialog]').allInnerTexts().catch(() => ''));console.error(String(await globalThis.__page.locator('body').innerText().catch(() => '')).slice(-900)); console.error(JSON.stringify(await globalThis.__page.evaluate(() => [...window.__fake.store.entries()].filter(([k]) => k.startsWith('operations/'))).catch(() => null))); }
  fails.push(String(e));
}
await browser.close();
server.close();
console.log(`\n${pass} verificações OK, ${fails.length} falhas`);
if (fails.length) { console.log(fails.join('\n')); process.exit(1); }
