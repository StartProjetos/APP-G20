import { useMemo, useState } from 'react';
import { useAuth } from '../auth/AuthContext.jsx';
import { canWrite } from '../auth/permissions.js';
import { useLoader } from '../hooks/usePolling.js';
import { useToast } from '../components/Toast.jsx';
import PageHeader from '../components/PageHeader.jsx';
import Icon from '../components/Icon.jsx';
import ReadOnlyNotice from '../components/ReadOnlyNotice.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import QuantityModal from '../components/QuantityModal.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import OperationDetail from '../components/OperationDetail.jsx';
import { confirmQuantities, enqueue, finishLoading, listOpenOperations, listShippedBetween, release, startLoading } from '../services/operations.js';
import { elapsedMinutes, fmtInt, fmtMinutes, fmtPlate, fmtTime, todayYmd } from '../utils/format.js';
import { STATUS } from '../utils/constants.js';
import { Link } from 'react-router-dom';

const COLUMNS = ['aguardando', 'na_fila', 'em_carregamento', 'carregamento_finalizado', 'aguardando_liberacao'];
const WAIT_ALERT_MIN = 120;

export default function QueuePage() {
  const { role } = useAuth();
  const toast = useToast();
  const write = canWrite(role);
  const [busyId, setBusyId] = useState(null);
  const [qty, setQty] = useState(null);     // { mode, op }
  const [detailId, setDetailId] = useState(null);
  const [confirmDlg, setConfirmDlg] = useState(null);

  const { data, error, loading, reload, updatedAt } = useLoader(async () => {
    const today = todayYmd();
    const [open, shipped] = await Promise.all([listOpenOperations(), listShippedBetween(today, today)]);
    return { open, shipped };
  }, [], 15000);

  const grouped = useMemo(() => {
    const g = Object.fromEntries(COLUMNS.map((c) => [c, []]));
    (data?.open || []).forEach((o) => g[o.status]?.push(o));
    g.na_fila.sort((a, b) => new Date(a.queued_at) - new Date(b.queued_at));
    return g;
  }, [data]);

  const run = async (op, fn, okMsg) => {
    setBusyId(op.id);
    try { await fn(); toast.success(okMsg); await reload(true); }
    catch (e) { toast.error(e.message); await reload(true); }
    finally { setBusyId(null); }
  };

  const itemsOf = (op) => [
    { product: 'G20', qty_planned: op.planned_g20, qty_loaded: op.loaded_g20, qty_shipped: op.shipped_g20 },
    { product: 'MINI5', qty_planned: op.planned_mini, qty_loaded: op.loaded_mini, qty_shipped: op.shipped_mini },
  ];

  const submitQty = async (items) => {
    const { mode, op } = qty;
    const fn = { finish: finishLoading, confirm: confirmQuantities, release }[mode];
    const msg = { finish: 'Carregamento finalizado.', confirm: 'Conferência registrada.', release: 'Veículo liberado e expedido.' }[mode];
    await fn(op.id, items);
    toast.success(msg);
    setQty(null);
    await reload(true);
  };

  const action = (op) => {
    if (!write) return null;
    const busy = busyId === op.id;
    switch (op.status) {
      case 'aguardando':
        return <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => run(op, () => enqueue(op.id), 'Veículo inserido na fila.')}><Icon name="queue" size={16} /> Inserir na fila</button>;
      case 'na_fila':
        return <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setConfirmDlg(op)}><Icon name="play" size={16} /> Iniciar carregamento</button>;
      case 'em_carregamento':
        return <button className="btn btn-success btn-sm" disabled={busy} onClick={() => setQty({ mode: 'finish', op })}><Icon name="flag" size={16} /> Finalizar carregamento</button>;
      case 'carregamento_finalizado':
        return <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => setQty({ mode: 'confirm', op })}><Icon name="confirm" size={16} /> Conferir quantidades</button>;
      case 'aguardando_liberacao':
        return <button className="btn btn-success btn-sm" disabled={busy} onClick={() => setQty({ mode: 'release', op })}><Icon name="shipped" size={16} /> Liberar saída</button>;
      default: return null;
    }
  };

  return (
    <div className="page">
      <PageHeader
        title="Fila de veículos"
        subtitle={updatedAt ? `Atualizada às ${fmtTime(updatedAt.toISOString())} • atualiza sozinha a cada 15 s` : 'Carregando…'}
        actions={(
          <>
            <button className="btn btn-ghost" onClick={() => reload()}><Icon name="refresh" /> Atualizar</button>
            {write && <Link className="btn btn-primary" to="/nova-operacao"><Icon name="plus" /> Nova operação</Link>}
          </>
        )}
      />
      {!write && <ReadOnlyNotice />}
      {error && <div className="notice notice-error">{error}</div>}
      {loading && !data && <div className="center"><div className="spinner" style={{ margin: '30px auto' }} /></div>}

      {data && (
        <div className="stack">
          <div className="queue-cols">
            {COLUMNS.map((st) => (
              <section key={st} className="queue-col">
                <div className="queue-col-head"><span>{STATUS[st].label}</span><span className="count">{grouped[st].length}</span></div>
                {grouped[st].length === 0 && <p className="muted center" style={{ padding: 10 }}>Nenhum veículo</p>}
                {grouped[st].map((op, idx) => {
                  const wait = elapsedMinutes(op.arrived_at);
                  const late = op.status !== 'aguardando_liberacao' && wait > WAIT_ALERT_MIN;
                  return (
                    <article key={op.id} className="vcard">
                      <div className="vcard-head">
                        <div>
                          {st === 'na_fila' && <span className="pos" title="Posição na fila">{idx + 1}</span>}
                          <span className="plate">{fmtPlate(op.truck_plate)}</span>
                        </div>
                        <span className="muted nowrap">OP-{String(op.op_number).padStart(6, '0')}</span>
                      </div>
                      <div className="meta">
                        <strong style={{ color: 'var(--ink)' }}>{op.company_name}</strong>
                        <span>{op.driver_name}{op.trailer_plate ? ` • Carreta ${fmtPlate(op.trailer_plate)}` : ''}</span>
                        <span className={late ? 'wait-warn' : ''}>
                          <Icon name="clock" size={13} /> No pátio há {fmtMinutes(wait)} (chegou {fmtTime(op.arrived_at)})
                        </span>
                      </div>
                      <div className="qtys">
                        {(op.planned_g20 > 0 || op.loaded_g20 > 0) && <span className="pill">G20 prev. {fmtInt(op.planned_g20)}{op.loaded_g20 > 0 ? ` • carr. ${fmtInt(op.loaded_g20)}` : ''}</span>}
                        {(op.planned_mini > 0 || op.loaded_mini > 0) && <span className="pill">Mini prev. {fmtInt(op.planned_mini)}{op.loaded_mini > 0 ? ` • carr. ${fmtInt(op.loaded_mini)}` : ''}</span>}
                      </div>
                      <div className="vcard-actions">
                        {action(op)}
                        <button className="btn btn-ghost btn-sm" onClick={() => setDetailId(op.id)}><Icon name="eye" size={16} /> Detalhes</button>
                      </div>
                    </article>
                  );
                })}
              </section>
            ))}
          </div>

          <div className="card">
            <div className="card-title"><h2>Expedidos hoje ({data.shipped.length})</h2></div>
            {data.shipped.length === 0 ? <p className="muted">Nenhum veículo expedido hoje.</p> : (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Saída</th><th>Placa</th><th>Empresa</th><th>Motorista</th><th className="num">G20 exp.</th><th className="num">Mini exp.</th><th>Atendimento</th><th /></tr></thead>
                  <tbody>
                    {data.shipped.map((o) => (
                      <tr key={o.id}>
                        <td>{fmtTime(o.released_at)}</td>
                        <td><span className="plate" style={{ fontSize: '.9rem' }}>{fmtPlate(o.truck_plate)}</span></td>
                        <td>{o.company_name}</td>
                        <td>{o.driver_name}</td>
                        <td className="num">{fmtInt(o.shipped_g20)}</td>
                        <td className="num">{fmtInt(o.shipped_mini)}</td>
                        <td>{fmtMinutes(o.total_minutes)}</td>
                        <td><button className="btn btn-ghost btn-sm" onClick={() => setDetailId(o.id)}>Detalhes</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {qty && <QuantityModal mode={qty.mode} op={qty.op} items={itemsOf(qty.op)} onCancel={() => setQty(null)} onSubmit={submitQty} />}
      {confirmDlg && (
        <ConfirmDialog
          title="Iniciar carregamento"
          confirmLabel="Iniciar"
          busy={busyId === confirmDlg.id}
          onCancel={() => setConfirmDlg(null)}
          onConfirm={async () => { const op = confirmDlg; setConfirmDlg(null); await run(op, () => startLoading(op.id), 'Carregamento iniciado.'); }}
        >
          <p>Iniciar o carregamento do veículo <strong>{fmtPlate(confirmDlg.truck_plate)}</strong> ({confirmDlg.company_name})?</p>
        </ConfirmDialog>
      )}
      {detailId && <OperationDetail operationId={detailId} onClose={() => setDetailId(null)} onChanged={() => reload(true)} />}
    </div>
  );
}
