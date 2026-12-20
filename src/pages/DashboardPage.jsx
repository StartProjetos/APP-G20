import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import PageHeader from '../components/PageHeader.jsx';
import PeriodPicker, { resolvePeriod } from '../components/PeriodPicker.jsx';
import StatCard from '../components/StatCard.jsx';
import StockPanel from '../components/StockPanel.jsx';
import Icon from '../components/Icon.jsx';
import { useLoader } from '../hooks/usePolling.js';
import { getDaily, getSummary } from '../services/dashboard.js';
import { addDays, fmtDate, fmtInt, fmtMinutes, todayYmd } from '../utils/format.js';

const COLORS = { produced: '#1366c4', shipped: '#1f9d57' };

function Chart({ title, data, prodKey, shipKey }) {
  const rows = data.map((d) => ({ dia: fmtDate(d.day).slice(0, 5), Produzido: Number(d[prodKey]), Expedido: Number(d[shipKey]) }));
  return (
    <div className="card">
      <div className="card-title"><h2>{title}</h2></div>
      <div className="chart-box">
        <ResponsiveContainer>
          <BarChart data={rows} margin={{ top: 8, right: 8, left: -8, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e3e9f2" />
            <XAxis dataKey="dia" tick={{ fontSize: 12 }} />
            <YAxis tick={{ fontSize: 12 }} tickFormatter={(v) => fmtInt(v)} />
            <Tooltip formatter={(v) => fmtInt(v)} />
            <Legend />
            <Bar dataKey="Produzido" fill={COLORS.produced} radius={[4, 4, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="Expedido" fill={COLORS.shipped} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [period, setPeriod] = useState('hoje');
  const [custom, setCustom] = useState({ start: todayYmd(-6), end: todayYmd() });
  const { start, end } = resolvePeriod(period, custom);
  // o gráfico mostra no mínimo 7 dias para a comparação ser legível
  const chartStart = start > addDays(end, -6) ? addDays(end, -6) : start;
  const chartCapped = chartStart < addDays(end, -90) ? addDays(end, -90) : chartStart;

  const { data, error, loading, reload } = useLoader(async () => {
    const [summary, daily] = await Promise.all([getSummary(start, end), getDaily(chartCapped, end)]);
    return { summary, daily };
  }, [start, end], 30000);

  const s = data?.summary;

  return (
    <div className="page">
      <PageHeader
        title="Dashboard"
        subtitle={start === end ? `Dia ${fmtDate(start)}` : `${fmtDate(start)} a ${fmtDate(end)}`}
        actions={(
          <>
            <PeriodPicker value={period} custom={custom} onChange={(p, c) => { setPeriod(p); setCustom(c); }} />
            <button className="btn btn-ghost" onClick={() => reload()}><Icon name="refresh" /> Atualizar</button>
          </>
        )}
      />
      {error && <div className="notice notice-error">{error}</div>}
      {loading && !s && <div className="center"><div className="spinner" style={{ margin: '30px auto' }} /></div>}

      {s && (
        <div className="stack">
          <StockPanel />
          <div className="section-label">Produção realizada (apontamento de produção)</div>
          <div className="grid grid-stats">
            <StatCard label="G20 produzidos" value={fmtInt(s.produced_g20)} icon="factory" tone="blue" />
            <StatCard label="Mini potes produzidos" value={fmtInt(s.produced_mini)} icon="factory" tone="blue" />
          </div>

          <div className="section-label">Expedição (veículos liberados no período)</div>
          <div className="grid grid-stats">
            <StatCard label="G20 expedidos" value={fmtInt(s.shipped_g20)} hint={`Carregados: ${fmtInt(s.loaded_g20)}`} icon="shipped" tone="green" />
            <StatCard label="Mini potes expedidos" value={fmtInt(s.shipped_mini)} hint={`Carregados: ${fmtInt(s.loaded_mini)}`} icon="shipped" tone="green" />
            <StatCard label="Veículos atendidos" value={fmtInt(s.vehicles_served)} icon="truck" tone="green" />
          </div>

          <div className="section-label">Situação atual do pátio</div>
          <div className="grid grid-stats">
            <StatCard label="Veículos aguardando na fila" value={fmtInt(s.queue_waiting)} icon="queue" tone={s.queue_waiting > 0 ? 'yellow' : 'gray'} />
            <StatCard label="Em carregamento" value={fmtInt(s.loading_now)} icon="truck" tone="blue" />
            <StatCard label="Aguardando conferência/liberação" value={fmtInt(s.pending_release)} icon="confirm" tone={s.pending_release > 0 ? 'yellow' : 'gray'} />
          </div>

          <div className="section-label">Tempos médios (veículos expedidos no período)</div>
          <div className="grid grid-stats">
            <StatCard label="Tempo médio de espera" value={fmtMinutes(s.avg_wait_min)} hint="Chegada → início do carregamento" icon="clock" tone="yellow" />
            <StatCard label="Tempo médio de carregamento" value={fmtMinutes(s.avg_loading_min)} hint="Início → fim do carregamento" icon="clock" tone="blue" />
            <StatCard label="Tempo médio total" value={fmtMinutes(s.avg_total_min)} hint="Chegada → saída" icon="clock" tone="gray" />
          </div>

          <div className="grid grid-2">
            <Chart title="G20 — produção × expedição por dia" data={data.daily} prodKey="produced_g20" shipKey="shipped_g20" />
            <Chart title="Mini pote — produção × expedição por dia" data={data.daily} prodKey="produced_mini" shipKey="shipped_mini" />
          </div>
          <p className="legend-note">
            Produção e expedição são informações distintas e nunca são somadas. Gráficos: {fmtDate(chartCapped)} a {fmtDate(end)}.
          </p>
        </div>
      )}
    </div>
  );
}
