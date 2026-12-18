# Gestão de Expedição — Minalba Brasil (Filial Belém)

Controle de **produção**, **fila/carregamento de veículos** e **expedição** de Garrafão G20 (20 L) e Mini pote (5 L).
React + Vite (PWA instalável no Android) • **Firebase** (Authentication + Firestore, plano **Spark gratuito**) • hospedagem **GitHub Pages**.

## Perfis
| Perfil | Pode |
|---|---|
| **Conferente de Produção** | Único que lança, corrige e movimenta tudo (produção, operações, empresas, usuários). |
| **Supervisor de Logística** | Consulta (dashboard, histórico, relatórios, auditoria) + **cadastra/edita empresas e distribuidores**. |
| **Supervisor Comercial** | Igual ao Supervisor de Logística: consulta + cadastra/edita empresas e distribuidores. |
| **Supervisor Industrial** | Somente consulta. |

A regra é aplicada **no servidor** (`firestore.rules`), não apenas escondendo botões.

## Fluxo do veículo
Aguardando atendimento → Na fila → Em carregamento → Carregamento finalizado → Aguardando liberação → Expedido.
Previsto, carregado e expedido são guardados separados. Produção e expedição nunca são somadas.
Datas/horas das etapas vêm do relógio do servidor; cada etapa registra o usuário.

## Configuração (passo a passo)
1. **Firebase Console** (console.firebase.google.com) → *Adicionar projeto* (plano Spark).
2. *Authentication* → *Começar* → habilitar **E-mail/senha**. Em *Configurações → Domínios autorizados* adicione `startprojetos.github.io` (seu usuário do GitHub + `.github.io`).
3. *Firestore Database* → *Criar banco de dados* (modo produção, região `southamerica-east1`).
4. Firestore → aba **Regras** → cole o conteúdo de `firestore.rules` → **Publicar**.
5. *Configurações do projeto → Seus aplicativos → Web (</>)* → registre o app e copie `apiKey`, `authDomain`, `projectId`, `appId`.
6. **GitHub** → repositório → *Settings → Secrets and variables → Actions* → crie: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
7. GitHub → *Settings → Pages → Source = GitHub Actions*. Envie os arquivos (incluindo `.github/workflows/deploy.yml` — pasta com ponto não sobe pelo "Upload"; crie o arquivo manualmente em *Add file → Create new file* se necessário). Rode *Actions → Publicar no GitHub Pages*.

> As chaves `VITE_FIREBASE_*` são **públicas por natureza** (identificam o projeto). A segurança está nas regras do Firestore. Nunca coloque chaves de conta de serviço no código.

### Criar os usuários
1. Firebase → *Authentication → Users → Add user* (e-mail e senha) para cada pessoa.
2. A pessoa entra no app uma vez: o perfil nasce **inativo** e sem privilégio (tela "Acesso pendente").
3. **Primeiro Conferente (manual, uma única vez):** Firebase → Firestore → coleção `profiles` → documento da pessoa → altere `role` para `conferente` e `active` para `true`.
4. A partir daí, esse Conferente ativa os demais e define perfis em **Usuários e permissões**. Ninguém altera o próprio perfil.

## Desenvolvimento local
```
npm install
cp .env.example .env   # preencha VITE_FIREBASE_*
npm run dev
npm run build
```

## Testes — o que foi e o que NÃO foi executado
Executado de fato:
- `npm run build` (compila) e verificação em subpasta do GitHub Pages.
- `npm run build:fake` + `npm run test:ui`: 30 verificações de interface e lógica dos serviços contra um **Firestore falso em memória** (login, nova operação, placa duplicada, fluxo completo, quantidades separadas, auditoria, correção com motivo, produção duplicada, dashboard, telas, supervisor somente leitura, primeiro acesso inativo).

**NÃO executado:** `tests/rules.test.mjs` (regras reais no emulador do Firebase) — o emulador não pôde ser baixado no ambiente de desenvolvimento. O teste está pronto: rode `npm run test:rules` (precisa de Java) ou o workflow manual *Testar regras do Firestore* no GitHub. Também **não** foram testados: Firebase real de ponta a ponta, instalação real no Android e o site publicado. Faça um teste de aceitação antes de usar em produção.

## Limitações do plano Spark (sem Cloud Functions)
- Auditoria é gravada pelo app na mesma transação da alteração; as regras exigem que ela exista, seja do mesmo usuário, com horário do servidor e (nas correções) motivo ≥ 5 caracteres, e que seja imutável. Porém o **conteúdo** "valor anterior/novo" é montado pelo app e as regras não o conferem campo a campo (um Conferente mal-intencionado com acesso técnico poderia gravar conteúdo inexato). Para garantia total seria preciso Cloud Functions (plano Blaze).
- A ordem cronológica das etapas, em correções, é validada só no app.
- Correção de produção altera apenas **quantidade e observações**; para errar data/turno/produto, zere o lançamento (com motivo) e crie o correto.
- Unicidade de empresa (nome/CNPJ) é verificada no app.
- Cotas gratuitas do Spark: 50 mil leituras e 20 mil gravações/dia (suficiente para uso de uma filial; a fila atualiza a cada 15 s).
- **Modo offline não é suportado**: o PWA instala e abre a tela offline, mas gravações exigem internet (falham com aviso em vez de ficarem pendentes).

## Auditoria, exclusão e backup
Nada é excluído (regras proíbem). Empresas inativas somem da seleção de novas operações, mas permanecem no histórico. Exporte os dados periodicamente (Firebase → Firestore → exportação) conforme sua política.

## Relatórios
12 relatórios com filtros, exportação **PDF** e **Excel** (título, período, data de emissão, identificação do sistema).

## Estrutura
`src/` app • `firestore.rules` regras • `firebase.json` • `tests/` testes • `.github/workflows/` publicação e teste de regras.
