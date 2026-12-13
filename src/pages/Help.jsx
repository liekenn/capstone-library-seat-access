import { Link } from 'react-router-dom';
import { Notice } from '../components/ui/Notice.jsx';

export default function Help() {
  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Desk-assisted access</span>
        <h1>No smartphone? Ask at the desk</h1>
        <p className="lead">Ask the library service desk for help with seating.</p>
      </header>
      <div className="grid-2">
        <div className="card card-pad prose">
          <h2 style={{ marginTop: 0 }}>How it is designed to work</h2>
          <ul>
            <li>A staff member makes the claim for you from the <strong>same pool and hold cap</strong> as the app.</li>
            <li>The response and active staff minutes are logged so the path can be compared with the app path.</li>
            <li>You can also report a seat problem at the desk; it follows the same UNKNOWN and verification rules.</li>
            <li>You can always sit at any verified free seat as a walk-in. Half of every Phase 1 area is kept for walk-in use.</li>
          </ul>
        </div>
        <div className="stack">
          <p className="small muted">Desk-assisted digital bookings are not available yet.</p>
          <Notice tone="info">In the meantime, the normal library service desk remains the place to ask for help with seating. Opening hours: Monday–Friday 08:00–20:30 (semester break 08:00–16:30).</Notice>
          <div><Link to="/find" className="btn btn-primary">Back to Find a Seat</Link></div>
        </div>
      </div>
    </div>
  );
}
