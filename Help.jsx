import { Link } from 'react-router-dom';
import { Notice } from '../components/ui/Notice.jsx';

export default function Help() {
  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Desk-assisted access</span>
        <h1>No smartphone? Ask at the desk</h1>
        <p className="lead">The report proposes an equivalent desk-assisted path for students who cannot use a phone (Section 6.2.2, Table 6.11 scenario 5).</p>
      </header>
      <div className="grid-2">
        <div className="card card-pad prose">
          <h2 style={{ marginTop: 0 }}>How it is designed to work</h2>
          <ul>
            <li>A staff member makes the claim for you from the <strong>same pool and hold cap</strong> as the app (T06, T17).</li>
            <li>The response and active staff minutes are logged so the path can be compared with the app path.</li>
            <li>You can also report a seat problem at the desk; it follows the same UNKNOWN and verification rules.</li>
            <li>You can always sit at any verified free seat as a walk-in. Half of every Phase 1 area is kept for walk-in use.</li>
          </ul>
        </div>
        <div className="stack">
          <Notice tone="warn" title="Not an approved or implemented service.">
            The desk-assisted path is a proposal. It must be staffed, timed and validated, and it is not currently an approved campus service.
            This student-facing prototype has no staff console, so desk claims cannot be made or tested here (T06 not executable in this scope).
          </Notice>
          <Notice tone="info">In the meantime, the normal library service desk remains the place to ask for help with seating. Opening hours: Monday–Friday 08:00–20:30 (semester break 08:00–16:30).</Notice>
          <div><Link to="/find" className="btn btn-primary">Back to Find a Seat</Link></div>
        </div>
      </div>
    </div>
  );
}
