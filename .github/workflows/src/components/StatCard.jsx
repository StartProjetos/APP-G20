import Icon from './Icon.jsx';

export default function StatCard({ label, value, hint, icon = 'info', tone = 'blue' }) {
  return (
    <div className={`stat stat-${tone}`}>
      <div className="stat-icon"><Icon name={icon} size={22} /></div>
      <div className="stat-body">
        <div className="stat-label">{label}</div>
        <div className="stat-value">{value}</div>
        {hint && <div className="stat-hint">{hint}</div>}
      </div>
    </div>
  );
}
