import { OPENING_HOURS, POLICY } from '../config/policy.js';
import { useDemo } from '../hooks/useDemo.jsx';

export default function Rules() {
  const { state } = useDemo();
  const practice = state.demoPractice;
  const overrides = {
    holdCapShare: '50% per area',
    ...(practice ? {
    maxSessionMs: 'Up to 3 hours',
    freshnessLimitMs: 'Disabled during practice sessions',
    bookingHorizonMs: 'Any HH:mm WIB; past times refer to the next occurrence',
    earlyCheckInMs: 'Allowed after reservation, before the deadline',
    sessionEndCappedAtClosing: 'Not applied during practice sessions',
    } : {}),
  };
  return (
    <div className="container page">
      <header className="page-head">
        <h1>Library Rules &amp; Regulations</h1>
        <p className="lead">Study responsibly and respect other library users.</p>
      </header>
      <div className="stack-lg">
        <section className="card card-pad stack" aria-labelledby="library-rules-title">
          <h2 id="library-rules-title">General Rules</h2>
          <div className="grid-2">
            <div>
              <h3>Permitted activities</h3>
              <p>Use the library mainly for study and research: reading, assignments, exam preparation and quiet group work. Studying between classes is welcome.</p>
              <h3>Respect and care</h3>
              <p>Dress appropriately, speak quietly, use furniture properly and return it to its place. Put consulted books on the trolley.</p>
              <p>Use rubbish bins; never mark, tear or damage walls, furniture or materials.</p>
            </div>
            <div>
              <h3>Prohibited activities</h3>
              <p>Keep sleeping, smoking, eating, drinking, online gaming, joking and phone or radio use outside the library.</p>
              <p>Never leave belongings overnight; the library disclaims responsibility for lost belongings or issued books.</p>
              <h3>Lost property and discipline</h3>
              <p>Report lost or found items immediately. Staff may remove disruptive users and discipline rule violations.</p>
            </div>
          </div>
          <div className="rule-box">
            <strong>Study-seat guidelines (proposed)</strong>
            <p style={{ marginBottom: 0 }}>Reserve seats for academic activities only. Do not occupy seats merely to wait for class, relax or socialize, or block seats with belongings. On-site QR check-in is subject to library approval under its phone-use rule.</p>
          </div>
          <a href="https://library.president.ac.id/about/rules.html" target="_blank" rel="noreferrer">Official library regulations</a>
        </section>
        <section className="card card-pad stack" aria-label="Other library regulations">
          <h2>Library Services</h2>
          <details><summary><strong>Library users and access</strong></summary>
            <p>Registered students, active faculty and staff qualify for membership. Community users need permission from the head librarian for limited access; others may use the reading room.</p>
          </details>
          <details><summary><strong>Borrowing and returning books</strong></summary>
            <p>Show ID; borrow only for yourself, never transfer loans, obtain staff authorization before removal, return on time and clear overdue items/fines before borrowing.</p>
            <p>Loans: students 3 books/7 days, staff 10/7 days (three extensions each), faculty 15/120 days. General book fines: Rp10,000/volume day one, Rp3,000/day thereafter. Replace lost/damaged items with equivalent current editions.</p>
          </details>
          <details><summary><strong>Library clearance</strong></summary>
            <p>Submit final-report files via PUIS, provide signed examiner approval, return loans and settle fines before graduation. Follow the current <a href="https://library.president.ac.id/about/rules.html" target="_blank" rel="noreferrer">official submission instructions</a> for document formats and verification.</p>
          </details>
        </section>
        <section className="stack" aria-label="Reservation rules">
          <h2>Reservation Rules</h2>
          <p className="small muted">Proposed booking rules and current settings.</p>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Rule</th><th>Value</th></tr></thead>
              <tbody>
                <tr><td><strong>Library opening hours</strong></td><td>{OPENING_HOURS.term.label}; {OPENING_HOURS.break.label}. {OPENING_HOURS.closedNote}.</td></tr>
                {practice && <tr><td><strong>Practice access</strong></td><td>24/7</td></tr>}
                {Object.entries(POLICY).map(([k, p]) => (
                  <tr key={k}><td><strong>{p.label}</strong></td><td>{overrides[k] ?? p.display}</td></tr>
                ))}
                <tr><td><strong>Reservation purpose</strong></td><td>Enter an academic reason and accept the library rules.</td></tr>
                <tr><td><strong>Active bookings</strong></td><td>One per student session.</td></tr>
                <tr><td><strong>Cancellation, expiry and checkout</strong></td><td>The seat becomes UNKNOWN until verified.</td></tr>
              </tbody>
            </table>
          </div>
          <p className="small muted">Renewal approval, belongings time limits and staff verification procedures are still pending.</p>
        </section>
      </div>
    </div>
  );
}
