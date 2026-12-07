import { Clock } from 'lucide-react';
import { formatAge, formatTime } from '../../domain/time.js';
import { value } from '../../config/policy.js';

/** Every figure carries a timestamp (Table 6.9 S1). */
export function FreshnessStamp({ verifiedAt, now, prefix = 'Status verified', practiceMode = false }) {
  if (verifiedAt == null) {
    return <span className="fresh fresh-none"><Clock aria-hidden="true" />No current verification – shown as UNKNOWN</span>;
  }
  const age = now - verifiedAt;
  const stale = !practiceMode && age > value('freshnessLimitMs');
  return (
    <span className={`fresh${stale ? ' fresh-stale' : ''}`}>
      <Clock aria-hidden="true" />
      {prefix} {formatTime(verifiedAt)} WIB ({formatAge(age)}){stale ? ' – stale, treated as UNKNOWN' : ''}
    </span>
  );
}
