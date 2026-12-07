import { OPENING_HOURS, POLICY, PROVENANCE } from '../config/policy.js';
import { PHASE1_AREAS, SEAT_TYPES } from '../data/areas.js';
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
        <Notice tone="sim" title="Academic Practice Mode (online demo only)">
          Website testing is available 24/7. Any HH:mm WIB is selectable in Practice Mode, and a shared QR may be scanned immediately after booking,
          and the 20-minute simulated-status freshness cutoff is disabled for the prepared fixture. These are explicit DEMO OVERRIDES,
          not approved library operating hours, not field observations and not modifications to the report's engineering requirements.
          QR token, booking ownership and replay prevention still apply. In this online demo, an unconfirmed reservation expires 30 seconds after booking (the original report proposes 15 minutes after the reserved start).
        </Notice>
        <div className="row">
          {Object.keys(PROVENANCE).map((k) => <span key={k} className="row" style={{ gap: 8 }}><ProvenanceBadge provenance={k} /><span className="small muted">{PROVENANCE[k]}</span></span>)}
        </div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Rule</th><th>Value used</th><th>Status</th><th>Source</th></tr></thead>
            <tbody>
              <tr><td><strong>Opening hours</strong></td><td>{OPENING_HOURS.term.label}; {OPENING_HOURS.break.label}. {OPENING_HOURS.closedNote}.</td><td><ProvenanceBadge provenance={OPENING_HOURS.provenance} /></td><td>{OPENING_HOURS.source}</td></tr>
              {Object.entries(POLICY).map(([k, p]) => (
                <tr key={k}><td><strong>{p.label}</strong></td><td>{p.display}</td><td><ProvenanceBadge provenance={p.provenance} /></td><td>{p.source}</td></tr>
              ))}
              <tr><td><strong>One active booking per student session</strong></td><td>A second hold is refused while one is HELD or CHECKED_IN</td><td><ProvenanceBadge provenance="DEMO_ASSUMPTION" /></td><td>Implements “reject duplicate/conflicting holds” (Table 6.1, T01)</td></tr>
              <tr><td><strong>Cancellation</strong></td><td>Seat becomes UNKNOWN until verified</td><td><ProvenanceBadge provenance="DEMO_ASSUMPTION" /></td><td>Conservative reading of Table 6.1 fail-safe responses</td></tr>
            </tbody>
          </table>
        </div>

        <section>
          <h2>Phase 1 capacity and advance-hold caps</h2>
          <p className="muted">Report Table 6.8. Counts are library-reported and team-confirmed; usable seats are not yet audited (Table 6.7A).</p>
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Area</th><th>Seat type</th><th>Positions</th><th>Max. advance holds</th><th>Kept for walk-in</th></tr></thead>
              <tbody>
                {PHASE1_AREAS.map((a) => <tr key={a.id}><td><span className="area-code">{a.id}</span> {a.name}</td><td>{SEAT_TYPES[a.seatType].long}</td><td>{a.count}</td><td>{a.holdCap}</td><td>{a.count - a.holdCap}</td></tr>)}
                <tr><td><strong>Phase 1 total</strong></td><td /><td><strong>84</strong></td><td><strong>42</strong></td><td><strong>42</strong></td></tr>
              </tbody>
            </table>
          </div>
        </section>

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
