import { STATUS } from '../utils/constants.js';

export default function StatusBadge({ status }) {
  const s = STATUS[status];
  return <span className={`badge badge-${s?.tone || 'gray'}`}>{s?.label || status}</span>;
}
