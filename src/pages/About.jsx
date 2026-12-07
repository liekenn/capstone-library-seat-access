import { useDemo } from '../hooks/useDemo.jsx';
import { Link } from 'react-router-dom';
import { Notice } from '../components/ui/Notice.jsx';

const img = (f) => `${import.meta.env.BASE_URL}images/${f}`;

export default function About() {
  const { mode } = useDemo();
  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">About &amp; disclaimer</span>
        <h1>An academic prototype, clearly labelled</h1>
        <p className="lead">Capstone Design, Industrial Engineering, President University – Group 3. Project title: <strong>Library Seat Availability and User Access</strong>.</p>
      </header>
      <div className="split">
        <div className="prose">
          <Notice tone="danger" title="Not an official service.">This website is not operated, endorsed or approved by President University or the Adam Kurniawan Library. It does not make real reservations.</Notice>

          <h2>What is implemented</h2>
          <p>The student-facing journey of <strong>Concept 1: QR-Based Seat Reservation</strong> as specified in the report (Chapters 5–7): screens S1–S4 (Table 6.9), the booking and physical-status state machines (Table 6.1), the 84-position Phase 1 registry and 50% hold caps (Tables 6.7, 6.8), QR and walk-in check-in, session reminders, checkout and problem reports. Concepts 2 (automatic occupancy detection) and 3 (virtual queue and seat allocation) are separate alternatives in the report and are deliberately not implemented here.</p>

          <h2>What is simulated</h2>
          <ul>
            <li><strong>Seat status</strong> comes from a simulated verified fixture. It is invented sample data, not live or historical library occupancy.</li>
            <li><strong>Demo students A, B and C</strong> replace sign-in. Each browser or phone gets its own <em>anonymous</em> demo session. They are not university authentication, and no NIM, campus account or personal data is collected.</li>
            {mode === 'online' ? (
              <li><strong>Storage</strong> is a shared Supabase (PostgreSQL) demo database. Reservations, check-ins, expiry and reports are decided by database functions with row locks and unique constraints, and every device sees the same bookings. It is a controlled academic test backend, not a university system, and it has not been load-tested or reviewed by campus IT.</li>
            ) : (
              <li><strong>Storage</strong> is this browser's localStorage (local demo mode). Data is not shared between devices, and the same-browser lock is not the multi-user atomic database lock the report requires.</li>
            )}
            <li><strong>Seat QR tokens</strong> are opaque random values{mode === 'online' ? ' resolved only by the server; the browser never receives the token list unless the project owner opens the demo label printer' : ' (in local mode the token list ships to the browser)'}. A photographed label can still be used by the booking holder (residual risk noted in Section 6.5.1).</li>
            <li><strong>Booking handoff QR</strong> (laptop → phone) is a one-time, 5-minute code that gives a second device access to the same booking. It proves possession of the code, not identity: whoever scans it first gets access. It never counts as a check-in.</li>
            <li><strong>Time</strong> can be moved with the Demo Toolkit clock to test expiry and reminders.</li>
          </ul>

          <h2>Staff-dependent functions that are not implemented</h2>
          <p>By project decision the website is student-facing only. The following report functions need library staff and are therefore not built:</p>
          <ul>
            <li>Staff exception console and closure records (Table 6.9, Figure 6.6, test T16).</li>
            <li>Verifying a seat after expiry, checkout or a report, and setting it AVAILABLE, OCCUPIED or OUT_OF_SERVICE.</li>
            <li>Desk-assisted claims for students without a phone (T06, scenario 5).</li>
            <li>Approving renewals (T09) and applying a belongings rule (T08).</li>
            <li>Opening and closing verification walks (Table 6.10) – replaced by the labelled simulated walk.</li>
          </ul>
          <p>Student reports therefore stay <strong>Pending Staff Verification</strong>. The prototype never shows a staff resolution that did not happen.</p>

          <h2>Status of rules and results</h2>
          <p>The 15-minute grace, 3-hour session, reminder times and 50% cap are proposed design parameters, not approved library policy. Automated test results in the repository describe this local prototype only. They are not field results, do not measure R1–R10 and do not replace the paired status audit, staff time study or pilot that the report requires.</p>

          <h2 id="photo">Homepage photograph</h2>
          <p>The homepage uses a photograph of the Adam Kurniawan Library taken from the library's official website. <strong>Permission to republish it has not been confirmed.</strong> Attribution alone does not establish permission. The image is used here for the academic prototype and must be replaced, or written permission obtained, before any public deployment.</p>
          <img src={img('adam-kurniawan-library-1200.webp')} alt="Adam Kurniawan Library reference shelves" style={{ borderRadius: 16, marginTop: 12 }} loading="lazy" />
          <p className="small muted" style={{ marginTop: 8 }}>Source: Adam Kurniawan Library official website. Republication permission: not confirmed. File: public/images/ (replaceable).</p>
        </div>
        <aside className="sticky-col stack">
          <div className="card card-pad stack">
            <h3>Quick links</h3>
            <Link to="/how-it-works">How it works</Link>
            <Link to="/rules">Rules &amp; parameters</Link>
            <Link to="/demo">Demo Toolkit (academic testing)</Link>
          </div>
          <Notice tone="info">The report's gate status is “evidence closure / redesign required”. No operating deployment is claimed.</Notice>
        </aside>
      </div>
    </div>
  );
}
