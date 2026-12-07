import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { BookingPill, StatusPill } from '../components/ui/StatusPill.jsx';
import { PHYSICAL_ORDER } from '../domain/constants.js';

const FLOW = [
  ['REQUESTED', 'You choose a verified available seat and a start time.'],
  ['HELD', 'The seat is locked for you. Academic Practice Mode allows 30 seconds from booking; the report design proposes 15 minutes after the reserved start.'],
  ['CHECKED_IN', 'You scanned the right label, as the right student, in time. Your session runs up to 3 hours.'],
  ['CHECKED_OUT', 'You checked out. The seat shows UNKNOWN until its physical state is verified.'],
];
const ALT = [
  ['CANCELLED', 'You cancelled a hold (or the library closed).'],
  ['EXPIRED', 'No check-in within the arrival grace. The claim is removed; the seat is not assumed empty.'],
  ['DISPUTED', 'You reported that your seat was occupied, had belongings or was broken.'],
];
const SCENARIOS = [
  ['Normal reservation', 'Hold ML-PC-03 for a computer seat, scan its label on arrival.', 'REQUESTED → HELD → CHECKED_IN, reminders before the end.', 'Fully working in the demo'],
  ['No-show', 'No check-in by the deadline (30 sec in Practice Mode; 15 min in report design).', 'HELD → EXPIRED; seat stays UNKNOWN and is not offered.', 'Working (staff check not implemented)'],
  ['Reserved seat occupied', 'Someone sits at ML-IND-017 when you arrive.', 'Report on S4 → DISPUTED; seat UNKNOWN; alternative offered.', 'Working; case stays Pending Staff Verification'],
  ['Belongings only', 'Bags on ML-G6-T2-4, nobody present.', 'Shown as Belongings only; never released automatically.', 'Display only – library rule not approved (OI-3)'],
  ['No smartphone', 'Student uses the desk.', 'Staff claim from the same pool and cap.', 'Not implemented – staff-side service'],
  ['Unusable seat', 'ML-CUB-C3-B reported broken.', 'UNKNOWN now; OUT_OF_SERVICE only after staff inspection.', 'Report works; staff inspection not implemented'],
  ['App or network outage', 'The service is unreachable.', 'No irreversible change; last state shown as stale.', 'Simulated in the Demo Toolkit'],
];

export default function HowItWorks() {
  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">How it works</span>
        <h1>From finding a seat to checking out</h1>
        <p className="lead">This prototype implements Concept 1 of the capstone report, <em>QR-Based Seat Reservation with Active-Session Reminders</em>. Concepts 2 (automatic occupancy detection) and 3 (virtual queue) remain separate alternatives and are not part of this website.</p>
      </header>

      <section className="section-tight" style={{ paddingTop: 0 }}>
        <div className="grid-2">
          <div className="card card-pad">
            <span className="eyebrow">State machine 1</span>
            <h2>Booking state</h2>
            <p className="muted">The digital reservation record (report Section 6.1.2).</p>
            <ul className="timeline">
              {FLOW.map(([s, t]) => <li key={s} className="done"><BookingPill state={s} /><div className="small" style={{ marginTop: 4 }}>{t}</div></li>)}
            </ul>
            <h3 style={{ marginTop: 10 }}>Other endings</h3>
            <ul className="timeline">
              {ALT.map(([s, t]) => <li key={s} className="future"><BookingPill state={s} /><div className="small" style={{ marginTop: 4 }}>{t}</div></li>)}
            </ul>
          </div>
          <div className="card card-pad">
            <span className="eyebrow">State machine 2</span>
            <h2>Physical seat status</h2>
            <p className="muted">What is actually at the seat, recorded with a timestamp and an evidence source. It is independent of the booking.</p>
            <div className="legend" style={{ marginBottom: 18 }}>{PHYSICAL_ORDER.map((s) => <StatusPill key={s} status={s} />)}</div>
            <ul className="prose" style={{ paddingLeft: 18 }}>
              <li>Every seat starts the day as <strong>UNKNOWN</strong> until it is verified.</li>
              <li>A status older than the freshness limit becomes UNKNOWN and cannot be booked.</li>
              <li>Expiry, cancellation and checkout <strong>never</strong> set a seat to AVAILABLE by themselves.</li>
              <li>A student report sets the seat to UNKNOWN and suppresses new offers until staff verify it.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="section-tight">
        <h2>Check-in: four checks at once</h2>
        <div className="grid-4">
          {[
            ['Right seat', 'The QR label holds an opaque token. It must resolve to the seat of your booking. A wrong seat is rejected and your hold stays.'],
            ['Right student', 'The booking must belong to your demo session. Another student scanning your seat is refused.'],
            ['Right time', 'Practice Mode: check in within 30 seconds after reserving. Report design: check in from the reserved start through its 15-minute grace. Expired holds are refused.'],
            ['Not replayed', 'Each check-in request can be used once. Re-sending the same request is rejected.'],
          ].map(([t, d]) => <div key={t} className="card card-pad-sm"><h3>{t}</h3><p className="small muted" style={{ margin: 0 }}>{d}</p></div>)}
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>No hold? <strong>Walk-in check-in</strong> lets you scan a verified AVAILABLE seat and start a session directly. The seat-number fallback works only for your own hold.</p>
      </section>

      <section className="section-tight">
        <h2>Operating scenarios (report Table 6.11)</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Scenario</th><th>Situation</th><th>System response</th><th>In this prototype</th></tr></thead>
            <tbody>{SCENARIOS.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{i === 0 ? <strong>{c}</strong> : c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </section>

      <div className="row" style={{ marginTop: 12 }}>
        <Link to="/find" className="btn btn-primary btn-lg">Try it: Find a seat <ArrowRight aria-hidden="true" /></Link>
        <Link to="/rules" className="btn btn-outline btn-lg">Rules and parameters</Link>
      </div>
    </div>
  );
}
