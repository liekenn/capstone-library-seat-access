import { Link } from 'react-router-dom';
import { useDemo } from '../../hooks/useDemo.jsx';
import { isOpen } from '../../domain/time.js';
import { OPENING_HOURS, value } from '../../config/policy.js';
import { Notice } from '../ui/Notice.jsx';

/** Explains, in place, why statuses may all be UNKNOWN: closed library, outage or stale fixture. */
export function SystemNotices() {
  const { state, now } = useDemo();
  if (state.demoPractice) {
    return <div className="stack" style={{ marginBottom: 20 }}>
      <Notice tone="sim" title="Practice Mode · Always open for testing.">
        All seat statuses are simulated, not live library occupancy. Reserve any time, then scan the shared demo QR to check in.
        Published library opening hours and normal early-check-in rules still apply outside this academic simulation.
      </Notice>
    </div>;
  }
  const open = isOpen(now, state.calendar);
  const stale = now - state.fixtureLoadedAt > value('freshnessLimitMs');
  return (
    <div className="stack" style={{ marginBottom: 20 }}>
      {state.outage && (
        <Notice tone="danger" title="Simulated service outage." role="alert">
          The last confirmed state is shown as stale and no seat is offered. Reservations, check-in and checkout are refused without
          changing anything (Table 6.1). In a real pilot the desk route would be used.
        </Notice>
      )}
      {!open && (
        <Notice tone="warn" title="The library is closed at the current demo time.">
          Opening hours: {OPENING_HOURS[state.calendar === 'break' ? 'break' : 'term'].label}. {OPENING_HOURS.closedNote}. All statuses reset
          to UNKNOWN at closing (Table 6.10). To explore the journey, <Link to="/demo">set the demo clock to opening hours</Link> in the Demo Toolkit.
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
