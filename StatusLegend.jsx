import { PHYSICAL_ORDER } from '../../domain/constants.js';
import { StatusPill } from '../ui/StatusPill.jsx';

export function StatusLegend() {
  return (
    <div className="legend" aria-label="Physical status legend">
      {PHYSICAL_ORDER.map((s) => <StatusPill key={s} status={s} />)}
    </div>
  );
}
