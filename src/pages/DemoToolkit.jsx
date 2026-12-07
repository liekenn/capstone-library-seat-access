import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleCheck, CircleX, Clock3, FlaskConical, Play } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { SCENARIOS, runScenario } from '../domain/scenarios.js';
import { formatDateTime } from '../domain/time.js';
import { Notice } from '../components/ui/Notice.jsx';

export default function DemoToolkit() {
  const { now, state } = useDemo();
  const [results, setResults] = useState({});
  const runOne = (sc) => setResults((r) => ({ ...r, [sc.id]: runScenario(sc) }));
  const runAll = () => setResults(Object.fromEntries(SCENARIOS.map((sc) => [sc.id, runScenario(sc)])));
  return <div className="container page">
    <header className="page-head">
      <span className="eyebrow"><FlaskConical size={14} aria-hidden="true" /> Academic testing only</span>
      <h1>Practice Mode</h1>
      <p className="lead">No clock adjustments, verification walks or outage controls are needed. Use Find a Seat to try the reservation and shared QR check-in flow.</p>
    </header>
    <section className="card card-pad stack" aria-labelledby="practice-clock-title">
      <h2 id="practice-clock-title" className="card-title"><Clock3 size={20} style={{ display: 'inline', marginRight: 8, verticalAlign: '-4px' }} aria-hidden="true" />Current WIB time (display only)</h2>
      <div className="mono" style={{ fontSize: '1.5rem', fontWeight: 700 }}>{formatDateTime(now)}</div>
      <Notice tone="sim" title={state.demoPractice ? 'Practice Mode active – available 24/7.' : 'Practice Mode not activated in Supabase.'}>
        {state.demoPractice
          ? 'Simulated seat data is used for training. This is not real library occupancy. Bookings can be checked in immediately using the shared demo QR. Actual opening-hour and early-check-in policies are unchanged in the capstone report.'
          : 'The project owner must install Capstone_Practice_Mode_24H_Supabase.sql before the online website can use these rules.'}
      </Notice>
      <div className="row"><Link to="/find" className="btn btn-primary">Find a seat</Link><Link to="/check-in" className="btn btn-outline">Check in</Link></div>
    </section>
    <section className="card card-pad" style={{ marginTop: 24 }} aria-labelledby="scenario-title">
      <div className="row-between" style={{ marginBottom: 12 }}>
        <div><h2 id="scenario-title" className="card-title">Engineering test scenarios</h2>
          <p className="small muted">These tests use isolated, fictional local records and do not modify the shared Supabase data.</p>
        </div>
        <button className="btn btn-primary" type="button" onClick={runAll}><Play aria-hidden="true" />Run all</button>
      </div>
      {SCENARIOS.map((sc) => {
        const r = results[sc.id];
        return <div key={sc.id} className="scenario-row">
          <span className="scenario-id">{sc.id}</span>
          <div><strong>{sc.title}</strong><div className="tiny muted">Serves {sc.req}</div></div>
          <div className="row" style={{ gap: 8 }}>
            {r && <span className={`result-tag ${r.pass ? 'pass' : 'fail'}`}>{r.pass ? 'PASS (simulated)' : 'FAIL'}</span>}
            <button type="button" className="btn btn-outline btn-sm" onClick={() => runOne(sc)}>Run</button>
          </div>
          {r && <ul className="step-log">{r.steps.map((st) => <li key={st.label} className={st.notExecutable ? '' : st.pass ? 'ok' : 'bad'}>
            {st.notExecutable ? <span className="result-tag na">N/A</span> : st.pass ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}
            <span>{st.label}{st.detail ? <span className="muted"> — {st.detail}</span> : null}</span>
          </li>)}</ul>}
        </div>;
      })}
      <p className="small muted">These results are demonstrations, not actual R1–R10 outcome measurements.</p>
    </section>
  </div>;
}
