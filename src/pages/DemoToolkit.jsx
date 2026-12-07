import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, CircleX, Clock, FlaskConical, Play, Printer, RefreshCw, RotateCcw, WifiOff } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { SCENARIOS, runScenario } from '../domain/scenarios.js';
import { formatAge, formatDateTime, isOpen, MINUTE, nextWeekdayAt } from '../domain/time.js';
import { Notice } from '../components/ui/Notice.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { SimBadge } from '../components/ui/Badges.jsx';

const NOT_EXECUTABLE = [
  ['T06', 'Student without a smartphone (desk-assisted path)', 'Needs a staff-side desk service; outside the student-facing scope.'],
  ['T08', 'Belongings and temporary absence', 'POLICY OPEN – the library has not approved a belongings rule (OI-3).'],
  ['T09', 'Renewal collides with the next hold', 'POLICY OPEN – renewal is recorded as PENDING only.'],
  ['T10', 'Sensitive log accessed without role', 'IT REVIEW OPEN – no roles or server in a static demo.'],
  ['T15', 'Student interface flow S1→S4', 'Covered by an automated UI test in the repository (tests/ui), not by this runner.'],
  ['T16', 'Staff console closes exceptions', 'Not implemented by project decision (student-facing only).'],
];

export default function DemoToolkit() {
  const { state, now, clockOffset, demo, toolkit, mode, pushToast, student, sync } = useDemo();
  const [results, setResults] = useState({});
  const [confirmReset, setConfirmReset] = useState(false);
  const [audit, setAudit] = useState({ status: 'idle', rows: [], message: '' });
  const online = mode === 'online';
  const controlsOpen = toolkit?.controls;
  const lockedNote = online && !controlsOpen ? toolkit?.reason : null;

  const loadAudit = useCallback(async () => {
    const res = await demo.audit();
    setAudit(res?.ok ? { status: 'ok', rows: res.audit, message: '' } : { status: 'closed', rows: [], message: res?.message ?? 'Audit unavailable.' });
  }, [demo]);
  useEffect(() => {
    // Load once on open (and when the toolkit opens or closes on the backend).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadAudit();
  }, [loadAudit, controlsOpen]);

  /** Runs a demo operation, reports the outcome honestly and refreshes the audit view. */
  const op = async (fn, okTitle) => {
    const res = await fn();
    if (res && res.ok === false) pushToast({ tone: 'danger', title: 'Not applied', body: res.message });
    else if (okTitle) pushToast({ tone: 'ok', title: okTitle, body: res?.message ?? '' });
    loadAudit();
    return res;
  };
  const realNow = now - clockOffset;
  const shift = (min) => op(() => demo.setClockOffset(clockOffset + min * MINUTE));
  const jumpToOpen = () => op(() => demo.setClockOffset(nextWeekdayAt(now, 12, 30) - realNow));
  const runOne = (sc) => setResults((r) => ({ ...r, [sc.id]: runScenario(sc) }));
  const runAll = () => setResults(Object.fromEntries(SCENARIOS.map((sc) => [sc.id, runScenario(sc)])));

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow"><FlaskConical size={14} aria-hidden="true" /> Academic testing only</span>
        <h1>Demo Toolkit</h1>
        <p className="lead">Controls for demonstrating and testing the prototype. Everything on this page is a simulation and is kept out of the normal student navigation.</p>
      </header>
      <Notice tone="sim" title="Simulated operations.">
        {online
          ? 'These controls act on the SHARED demo database, so every connected device sees the change (clock, calendar, outage and reset are only available while the project owner has opened the toolkit). '
          : "Moving the clock, running a verification walk or starting an outage changes only this browser's demo data. "}
        None of it represents real library staff actions or real occupancy. The toolkit cannot resolve student reports or set individual seat statuses.
      </Notice>
      {lockedNote && <div style={{ marginTop: 12 }}><Notice tone="warn" title="Shared controls are closed.">{lockedNote} The simulated verification walk below still works for any demo session.</Notice></div>}

      <div className="toolkit-grid" style={{ marginTop: 24 }}>
        <section className="card card-pad stack" aria-labelledby="clock-title">
          <div className="row-between"><h2 id="clock-title" className="card-title"><Clock size={18} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />Demo clock</h2><SimBadge>Adjustable clock (Section 7.1.2)</SimBadge></div>
          <div>
            <div style={{ fontFamily: 'var(--font-mono)', fontSize: '1.5rem', fontWeight: 800, color: 'var(--navy-900)' }}>{formatDateTime(now)}</div>
            <div className="small muted">Offset from real time: {Math.round(clockOffset / MINUTE)} min · Library {isOpen(now, state.calendar) ? 'open' : 'closed'} at this time</div>
          </div>
          <div className="row">
            {[1, 5, 15, 30, 60].map((m) => <button key={m} type="button" className="btn btn-outline btn-sm" disabled={!controlsOpen} onClick={() => shift(m)}>+{m} min</button>)}
          </div>
          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" disabled={!controlsOpen} onClick={jumpToOpen}>Jump to next weekday 12:30 WIB</button>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!controlsOpen} onClick={() => op(() => demo.setClockOffset(0))}><RotateCcw aria-hidden="true" />Back to real time</button>
          </div>
          <div className="row">
            <span className="small" style={{ fontWeight: 700 }}>Calendar</span>
            <div className="chip-group">
              <button type="button" className="chip" aria-pressed={state.calendar === 'term'} disabled={!controlsOpen} onClick={() => op(() => demo.setCalendar('term'))}>Term (08:00–20:30)</button>
              <button type="button" className="chip" aria-pressed={state.calendar === 'break'} disabled={!controlsOpen} onClick={() => op(() => demo.setCalendar('break'))}>Semester break (08:00–16:30)</button>
            </div>
          </div>
          <p className="tiny muted" style={{ margin: 0 }}>Moving the clock forward also ages the simulated verification; after 20 minutes statuses become UNKNOWN by design.</p>
        </section>

        <section className="card card-pad stack" aria-labelledby="fixture-title">
          <div className="row-between"><h2 id="fixture-title" className="card-title">Simulated verification &amp; outage</h2><SimBadge /></div>
          <p className="small" style={{ margin: 0 }}>Last simulated verification walk: <strong>{formatDateTime(state.fixtureLoadedAt)}</strong> ({formatAge(now - state.fixtureLoadedAt)}).</p>
          <p className="small muted" style={{ margin: 0 }}>
            The walk re-stamps the seats whose status came from the demo fixture. Seats that are UNKNOWN because of an expiry, a cancellation, a checkout or a
            student report stay UNKNOWN – only real staff verification could change them, and that is not implemented.
          </p>
          <div className="row">
            <button type="button" className="btn btn-primary btn-sm" disabled={online && !student} title={online && !student ? 'Choose a demo student first' : undefined} onClick={() => op(() => demo.simulateWalk(), 'Simulated walk recorded')}>
              <RefreshCw aria-hidden="true" />Run simulated verification walk
            </button>
            <button type="button" className={`btn btn-sm ${state.outage ? 'btn-danger-solid' : 'btn-outline'}`} disabled={!controlsOpen} onClick={() => op(() => demo.setOutage(!state.outage))}>
              <WifiOff aria-hidden="true" />{state.outage ? 'End simulated outage' : 'Start simulated outage (T07)'}
            </button>
          </div>
          <div className="row">
            <Link to="/sign-in" className="btn btn-outline btn-sm">Switch demo student{student ? ` (now ${student.label})` : ''}</Link>
            <Link to="/demo/labels" className="btn btn-outline btn-sm"><Printer aria-hidden="true" />Printable QR labels</Link>
            <button type="button" className="btn btn-danger btn-sm" disabled={!controlsOpen} onClick={() => setConfirmReset(true)}><RotateCcw aria-hidden="true" />Reset all demo data</button>
          </div>
        </section>
      </div>

      <section className="card card-pad" style={{ marginTop: 24 }} aria-labelledby="sc-title">
        <div className="row-between" style={{ marginBottom: 6 }}>
          <div>
            <h2 id="sc-title" className="card-title">Test scenarios (report Tables 7.2 and 7.3)</h2>
            <p className="small muted" style={{ margin: '4px 0 0' }}>Each scenario runs the local reservation engine (the rule reference implementation) on an isolated in-browser copy with fictitious test accounts and a fixed clock. Shared data is not touched. The database functions are tested separately (tests/db, see TEST_RESULTS.md).</p>
          </div>
          <button type="button" className="btn btn-primary" onClick={runAll}><Play aria-hidden="true" />Run all</button>
        </div>
        {SCENARIOS.map((sc) => {
          const r = results[sc.id];
          return (
            <div key={sc.id} className="scenario-row">
              <span className="scenario-id">{sc.id}</span>
              <div><strong>{sc.title}</strong><div className="tiny muted">Serves {sc.req}</div></div>
              <div className="row" style={{ gap: 8 }}>
                {r && <span className={`result-tag ${r.pass ? 'pass' : 'fail'}`}>{r.pass ? 'PASS (local prototype)' : 'FAIL'}</span>}
                <button type="button" className="btn btn-outline btn-sm" onClick={() => runOne(sc)}>Run</button>
              </div>
              {r && (
                <ul className="step-log">
                  {r.steps.map((st) => (
                    <li key={st.label} className={st.notExecutable ? '' : st.pass ? 'ok' : 'bad'}>
                      {st.notExecutable ? <span className="result-tag na">N/A</span> : st.pass ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}
                      <span>{st.label}{st.detail ? <span className="muted"> — {st.detail}</span> : null}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
        <h3 style={{ marginTop: 22 }}>Not executed by this runner</h3>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Test</th><th>Condition</th><th>Why</th></tr></thead>
            <tbody>{NOT_EXECUTABLE.map(([id, c, w]) => <tr key={id}><td className="mono">{id}</td><td>{c}</td><td>{w}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="small muted" style={{ marginTop: 12 }}>A pass here shows that the prototype enforces the rules as written. It is not a field result, does not measure R1–R10, and does not prove real multi-user concurrency.</p>
      </section>

      <section className="card card-pad" style={{ marginTop: 24 }} aria-labelledby="audit-title">
        <div className="row-between" style={{ marginBottom: 12 }}>
          <h2 id="audit-title" className="card-title">Audit log ({online ? 'shared backend, no user identifiers' : 'this browser'})</h2>
          <button type="button" className="btn btn-ghost btn-sm" onClick={loadAudit}><RefreshCw aria-hidden="true" />Refresh</button>
        </div>
        {audit.status === 'closed' ? <Notice tone="warn">{audit.message}</Notice> : (
          <div className="audit-log" tabIndex={0} aria-label="Audit log">
            {audit.rows.length ? audit.rows.map((a, i) => (
              <div key={`${a.at}-${i}`}><span>{formatDateTime(a.at)}</span> <b>{a.type}</b> {Object.entries(a).filter(([k, v]) => !['at', 'type'].includes(k) && v != null).map(([k, v]) => `${k}=${Array.isArray(v) ? v.join('/') : v}`).join(' ')}</div>
            )) : <div>No events yet.</div>}
          </div>
        )}
        {online && <p className="tiny muted" style={{ marginTop: 8 }}>Connection: {sync.connection} · realtime {sync.realtime}.</p>}
      </section>

      <Dialog open={confirmReset} onClose={() => setConfirmReset(false)} labelledBy="reset-title">
        <h2 id="reset-title">Reset all demo data?</h2>
        <p className="muted">{online
          ? 'All bookings, reports, handoff codes and access links in the SHARED demo database are deleted for every device, the shared clock returns to real time and the simulated fixture is reloaded.'
          : 'All bookings, reports, alerts and the audit log in this browser are deleted, the clock returns to real time and the simulated fixture is reloaded. Demo session IDs are regenerated.'}</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => setConfirmReset(false)}>Keep data</button>
          <button type="button" className="btn btn-danger-solid" onClick={() => { setConfirmReset(false); setResults({}); op(() => demo.reset(), 'Demo reset'); }}>Reset</button>
        </div>
      </Dialog>
    </div>
  );
}
