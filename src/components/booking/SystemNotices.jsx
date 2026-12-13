import { Link } from 'react-router-dom';
import { useDemo } from '../../hooks/useDemo.jsx';
import { isOpen } from '../../domain/time.js';
import { OPENING_HOURS, value } from '../../config/policy.js';
import { Notice } from '../ui/Notice.jsx';

/** Explains, in place, why statuses may all be UNKNOWN: closed library, outage or stale fixture. */
export function SystemNotices() {
  const { state, now } = useDemo();
  if (state.demoPractice && !state.outage) return null;
  const open = isOpen(now, state.calendar, state.demoPractice);
  const stale = now - state.fixtureLoadedAt > value('freshnessLimitMs');
  return (
    <div className="stack" style={{ marginBottom: 20 }}>
      {state.outage && (
        <Notice tone="danger" title="Simulated service outage." role="alert">
          The last confirmed state is shown as stale and no seat is offered. Reservations, check-in and checkout are refused without
          changing anything.
        </Notice>
      )}
      {!open && (
        <Notice tone="warn" title="The library is closed at the current demo time.">
          Opening hours: {OPENING_HOURS[state.calendar === 'break' ? 'break' : 'term'].label}. {OPENING_HOURS.closedNote}. All statuses reset
          to UNKNOWN at closing. To explore the journey, <Link to="/demo">set the demo clock to opening hours</Link> in the Demo Toolkit.
        </Notice>
      )}
      {open && stale && !state.outage && (
        <Notice tone="sim" title="The simulated verification is older than the freshness limit.">
          Statuses without a newer record are therefore UNKNOWN and cannot be booked – this is the intended fail-safe.
          Run a new <Link to="/demo">simulated verification walk</Link> in the Demo Toolkit to continue the demo.
        </Notice>
      )}
    </div>
  );
}
