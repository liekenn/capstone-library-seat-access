import { OPENING_HOURS, POLICY, PROVENANCE } from '../config/policy.js';
import { ProvenanceBadge } from '../components/ui/Badges.jsx';
import { Notice } from '../components/ui/Notice.jsx';
export default function Rules() {
  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">Rules &amp; parameters</span>
        <h1>The rules this prototype enforces</h1>
        <p className="lead">Each value shows where it comes from. Report proposals are test parameters under evaluation, not approved library policy.</p>
      </header>
      <div className="stack-lg">
        <section className="card card-pad stack" aria-labelledby="library-rules-title">
          <h2 id="library-rules-title">Library Rules &amp; Regulations</h2>
          <p className="muted">Use study seats responsibly, for academic and research activities, and respect other library users.</p>
          <div className="grid-2">
            <div>
              <h3>Permitted activities</h3>
              <ul>
                <li>Individual study, reading and exam preparation.</li>
                <li>Assignments, research and academic projects.</li>
                <li>Quiet group study and academic discussion.</li>
                <li>Studying while waiting for the next class.</li>
              </ul>
            </div>
            <div>
              <h3>Library conduct</h3>
              <ul>
                <li>Keep voices low and treat furniture and materials carefully.</li>
                <li>Do not sleep, smoke, play games or engage in disruptive entertainment inside the library.</li>
                <li>Eat and drink outside the library; dispose of rubbish properly.</li>
                <li>Do not leave personal belongings overnight.</li>
              </ul>
            </div>
          </div>
          <Notice tone="info" title="Proposed study-seat guidelines (subject to library approval)">
            Do not reserve or occupy a study seat solely to wait for class, relax or socialize without an academic purpose. Do not use belongings to hold a seat unnecessarily. These additional guidelines are proposals, not approved library policy.
          </Notice>
          <a href="https://library.president.ac.id/about/rules.html" target="_blank" rel="noreferrer">Official Adam Kurniawan Library Rules &amp; Regulations</a>
        </section>
        <Notice tone="sim" title="Academic Practice Mode (online demo only)">
          Website testing is available 24/7. Any HH:mm WIB is selectable in Practice Mode, and a shared QR may be scanned immediately after booking,
          and the 20-minute simulated-status freshness cutoff is disabled for the prepared fixture. These are explicit DEMO OVERRIDES,
          not approved library operating hours, not field observations and not modifications to the report's engineering requirements.
          QR token, booking ownership and replay prevention still apply. An unconfirmed reservation expires 15 minutes after the reserved start, as proposed in the report.
        </Notice>
        <div className="row">
          {Object.keys(PROVENANCE).map((k) => <span key={k} className="row" style={{ gap: 8 }}><ProvenanceBadge provenance={k} /><span className="small muted">{PROVENANCE[k]}</span></span>)}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Rule</th><th>Value used</th><th>Status</th></tr></thead>
            <tbody>
              <tr><td><strong>Opening hours</strong></td><td>{OPENING_HOURS.term.label}; {OPENING_HOURS.break.label}. {OPENING_HOURS.closedNote}.</td><td><ProvenanceBadge provenance={OPENING_HOURS.provenance} /></td></tr>
              {Object.entries(POLICY).map(([k, p]) => (
                <tr key={k}><td><strong>{p.label}</strong></td><td>{p.display}</td><td><ProvenanceBadge provenance={p.provenance} /></td></tr>
              ))}
              <tr><td><strong>One active booking per student session</strong></td><td>A second hold is refused while one is HELD or CHECKED_IN</td><td><ProvenanceBadge provenance="DEMO_ASSUMPTION" /></td></tr>
              <tr><td><strong>Cancellation</strong></td><td>Seat becomes UNKNOWN until verified</td><td><ProvenanceBadge provenance="DEMO_ASSUMPTION" /></td></tr>
            </tbody>
          </table>
        </div>
        <div className="grid-2">
          <Notice tone="warn" title="Not decided yet, so not enforced:">
            the rule and time limit for belongings left on a seat (OI-3, T08); the renewal priority rule (T09); role-based access to incident logs (T10);
            accessible-seat allocation; the freshness limit (only a demo value is used). The prototype displays these cases but never applies an invented rule.
          </Notice>
          <Notice tone="info" title="Fail-closed:">
            disputed, stale, expired, duplicate or unapproved cases are never offered as available (Section 7.1.1). When in doubt, the seat is UNKNOWN.
          </Notice>
        </div>
      </div>
    </div>
  );
}
