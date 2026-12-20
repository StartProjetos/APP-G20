import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import PageHeader from '../components/PageHeader.jsx';
import Field from '../components/Field.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import StockPanel from '../components/StockPanel.jsx';
import { useToast } from '../components/Toast.jsx';
import { listCompanies } from '../services/companies.js';
import { createOperation, enqueue } from '../services/operations.js';
import { friendlyError } from '../utils/errors.js';
import { fmtInt, fmtPlate, newUuid, todayYmd } from '../utils/format.js';
import { isCpf, isPlate, maskPhone, normalizePlate, onlyDigits, toInt } from '../utils/validators.js';
import { VEHICLE_TYPES } from '../utils/constants.js';

const empty = () => ({
  op_date: todayYmd(), company_id: '', driver_name: '', driver_document: '', driver_phone: '', truck_plate: '',
  trailer_plate: '', vehicle_type: '', notes: '', planned_g20: '', planned_mini: '', send_to_queue: false,
});

export default function NewOperationPage() {
  const toast = useToast();
  const nav = useNavigate();
  const [f, setF] = useState(empty);
  const [errors, setErrors] = useState({});
  const [companies, setCompanies] = useState([]);
  const [loadingCompanies, setLoadingCompanies] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [requestId, setRequestId] = useState(newUuid);   // evita duplicidade por duplo envio

  useEffect(() => {
    listCompanies({ onlyActive: true }).then(setCompanies).catch((e) => toast.error(e.message)).finally(() => setLoadingCompanies(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const company = useMemo(() => companies.find((c) => c.id === f.company_id), [companies, f.company_id]);
  const g20 = toInt(f.planned_g20);
  const mini = toInt(f.planned_mini);

  const validate = () => {
    const e = {};
    if (!f.company_id) e.company_id = 'Selecione a empresa ou distribuidor.';
    if (f.driver_name.trim().length < 3) e.driver_name = 'Informe o nome do motorista.';
    const doc = onlyDigits(f.driver_document);
    if (f.driver_document && doc.length === 11 && !isCpf(doc)) e.driver_document = 'CPF inválido.';
    if (!isPlate(f.truck_plate)) e.truck_plate = 'Placa inválida (7 caracteres).';
    if (f.trailer_plate && !isPlate(f.trailer_plate)) e.trailer_plate = 'Placa inválida (7 caracteres).';
    if (f.driver_phone && onlyDigits(f.driver_phone).length < 10) e.driver_phone = 'Telefone incompleto.';
    if (Number.isNaN(g20) || g20 < 0) e.planned_g20 = 'Quantidade inválida.';
    if (Number.isNaN(mini) || mini < 0) e.planned_mini = 'Quantidade inválida.';
    if (!e.planned_g20 && !e.planned_mini && g20 + mini <= 0) e.planned_g20 = 'Informe a quantidade prevista de ao menos um produto.';
    if (!f.op_date) e.op_date = 'Informe a data.';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const review = (ev) => { ev.preventDefault(); if (validate()) setConfirming(true); };

  const save = async () => {
    setBusy(true);
    try {
      const items = [{ product: 'G20', planned: g20 || 0 }, { product: 'MINI5', planned: mini || 0 }];
      const op = await createOperation(f, items, requestId);
      if (f.send_to_queue) {
        try { await enqueue(op.id); } catch (e) { toast.info(`Operação criada, mas não foi possível inserir na fila: ${e.message}`); }
      }
      toast.success(`Operação OP-${String(op.op_number).padStart(6, '0')} registrada.`);
      setConfirming(false);
      setF(empty());
      setRequestId(newUuid());
      nav('/fila');
    } catch (e) {
      setConfirming(false);
      toast.error(friendlyError(e.original || e));
    } finally { setBusy(false); }
  };

  return (
    <div className="page">
      <PageHeader title="Nova operação" subtitle="Registrar a entrada de um veículo na empresa." />
      <StockPanel title="Estoque disponível (consulta)" />
      <form className="card" onSubmit={review} noValidate>
        <div className="form-grid">
          <Field label="Data da operação" required error={errors.op_date}>
            <input type="date" value={f.op_date} onChange={set('op_date')} />
          </Field>
          <Field label="Empresa / distribuidor" required error={errors.company_id} hint={!loadingCompanies && companies.length === 0 ? 'Nenhuma empresa ativa. Cadastre em "Empresas e distribuidores".' : undefined}>
            <select value={f.company_id} onChange={set('company_id')}>
              <option value="">Selecione…</option>
              {companies.map((c) => <option key={c.id} value={c.id}>{c.trade_name ? `${c.trade_name} — ${c.legal_name}` : c.legal_name}</option>)}
            </select>
          </Field>
          <Field label="Tipo de veículo">
            <select value={f.vehicle_type} onChange={set('vehicle_type')}>
              <option value="">Selecione…</option>
              {VEHICLE_TYPES.map((v) => <option key={v}>{v}</option>)}
            </select>
          </Field>
          <Field label="Nome do motorista" required error={errors.driver_name}>
            <input type="text" value={f.driver_name} onChange={set('driver_name')} autoComplete="off" />
          </Field>
          <Field label="CPF ou identificação do motorista" error={errors.driver_document}>
            <input type="text" value={f.driver_document} onChange={set('driver_document')} autoComplete="off" />
          </Field>
          <Field label="Telefone de contato" error={errors.driver_phone}>
            <input type="tel" inputMode="tel" value={f.driver_phone} onChange={(e) => setF((s) => ({ ...s, driver_phone: maskPhone(e.target.value) }))} placeholder="(91) 90000-0000" />
          </Field>
          <Field label="Placa do caminhão" required error={errors.truck_plate} hint="Ex.: ABC1D23">
            <input type="text" value={f.truck_plate} onChange={(e) => setF((s) => ({ ...s, truck_plate: normalizePlate(e.target.value).slice(0, 7) }))} autoCapitalize="characters" autoComplete="off" style={{ textTransform: 'uppercase', letterSpacing: '.08em', fontWeight: 700 }} />
          </Field>
          <Field label="Placa da carreta / reboque" error={errors.trailer_plate}>
            <input type="text" value={f.trailer_plate} onChange={(e) => setF((s) => ({ ...s, trailer_plate: normalizePlate(e.target.value).slice(0, 7) }))} autoCapitalize="characters" autoComplete="off" style={{ textTransform: 'uppercase', letterSpacing: '.08em', fontWeight: 700 }} />
          </Field>
          <span />
          <Field label="Garrafões G20 — quantidade prevista" error={errors.planned_g20}>
            <input className="qty-input" type="number" inputMode="numeric" min="0" step="1" value={f.planned_g20} onChange={set('planned_g20')} placeholder="0" />
          </Field>
          <Field label="Mini potes 5 L — quantidade prevista" error={errors.planned_mini}>
            <input className="qty-input" type="number" inputMode="numeric" min="0" step="1" value={f.planned_mini} onChange={set('planned_mini')} placeholder="0" />
          </Field>
          <Field label="Observações" className="span-all">
            <textarea value={f.notes} onChange={set('notes')} />
          </Field>
          <label className="checkbox span-all">
            <input type="checkbox" checked={f.send_to_queue} onChange={set('send_to_queue')} />
            Já inserir o veículo na fila de carregamento
          </label>
        </div>
        <div className="form-actions">
          <button type="button" className="btn btn-ghost" onClick={() => { setF(empty()); setErrors({}); }}>Limpar</button>
          <button className="btn btn-primary">Revisar e registrar</button>
        </div>
      </form>

      {confirming && (
        <ConfirmDialog title="Confirmar entrada do veículo" confirmLabel="Registrar entrada" busy={busy} onCancel={() => setConfirming(false)} onConfirm={save}>
          <dl className="kv">
            <div><dt>Empresa</dt><dd>{company?.trade_name || company?.legal_name}</dd></div>
            <div><dt>Motorista</dt><dd>{f.driver_name}</dd></div>
            <div><dt>Placa</dt><dd>{fmtPlate(f.truck_plate)}{f.trailer_plate ? ` / ${fmtPlate(f.trailer_plate)}` : ''}</dd></div>
            <div><dt>G20 previstos</dt><dd>{fmtInt(g20 || 0)}</dd></div>
            <div><dt>Mini potes previstos</dt><dd>{fmtInt(mini || 0)}</dd></div>
            <div><dt>Fila</dt><dd>{f.send_to_queue ? 'Inserir direto na fila' : 'Aguardando atendimento'}</dd></div>
          </dl>
        </ConfirmDialog>
      )}
    </div>
  );
}
