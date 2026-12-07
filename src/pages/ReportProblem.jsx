import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Backpack, Ban, CircleHelp, Flag, Hourglass, QrCode, User } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { REPORT_REASONS } from '../domain/constants.js';
import { activeBookingForSession } from '../domain/seatStatus.js';
import { PHASE1_SEATS, seatById } from '../data/registry.js';
import { PHASE } from '../data/areas.js';
import { formatDateTime } from '../domain/time.js';
import { StudentGate } from '../components/booking/StudentGate.jsx';
import { Notice } from '../components/ui/Notice.jsx';

const REASON_ICON = { OCCUPIED_BY_OTHER: User, BELONGINGS_ONLY: Backpack, BROKEN: Ban, CANNOT_SCAN: QrCode, OTHER: CircleHelp };

export default function ReportProblem() {
  const { seatId: routeSeat } = useParams();
  const { state, sessionId, actions, pushToast } = useDemo();
  const mine = sessionId ? activeBookingForSession(state, sessionId) : null;
  const [seatId, setSeatId] = useState(routeSeat ?? mine?.seatId ?? '');
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const seat = seatById(seatId);
  const myReports = state.incidents.filter((i) => i.reporterSessionId === sessionId).slice().reverse();

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    const res = await actions.reportProblem({ seatId, reason, note });
    setBusy(false);
    setResult(res);
    if (res.ok) pushToast({ tone: 'warn', title: `Report ${res.incidentId} sent`, body: 'Pending staff verification.' });
  };

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow"><span className="screen-code">S4</span> Report a problem</span>
        <h1>Report a problem</h1>
        <p className="lead">Tell us what is wrong with a seat. The seat is set to UNKNOWN, it stops being offered, and a case waits for staff verification.</p>
      </header>

      <StudentGate purpose="send a report">
        <div className="split">
          <div className="stack-lg">
            {result?.ok ? (
              <section className="card card-pad stack" role="alert">
                <span className="eyebrow">Report received</span>
                <h2 style={{ marginBottom: 0 }}>{result.incidentId} · Pending Staff Verification</h2>
                <p className="muted" style={{ margin: 0 }}>Seat <strong className="mono">{seatId}</strong> · {REPORT_REASONS[reason]?.label}</p>
                <div className="rule-box">
                  <strong>What happens next</strong>
                  <ul>
                    <li>The seat status is now UNKNOWN and the seat is not offered to anyone.</li>
                    {result.disputedBookingId && <li>Your booking {result.disputedBookingId} is now DISPUTED, so you can choose another seat.</li>}
                    {reason === 'CANNOT_SCAN' && <li>Your booking is unchanged. You can still use the seat-number fallback on the check-in screen.</li>}
                    <li>Library staff would verify the seat and record the result. <strong>This prototype has no staff console</strong>, so the case stays pending – it is never marked as resolved automatically.</li>
                  </ul>
                </div>
                {result.alternatives?.length > 0 && (
                  <div className="stack" style={{ gap: 8 }}>
                    <strong className="small">Verified alternatives of the same type</strong>
                    <div className="alt-list">{result.alternatives.map((id) => <Link key={id} to={`/seat/${id}`}>{id}</Link>)}</div>
                  </div>
                )}
                <div className="row">
                  <Link className="btn btn-primary" to="/find">Back to Find a Seat</Link>
                  <button type="button" className="btn btn-outline" onClick={() => { setResult(null); setReason(''); setNote(''); }}>Report another problem</button>
                </div>
              </section>
            ) : (
              <form className="card card-pad stack" onSubmit={submit}>
                <div className="field">
                  <label htmlFor="seat">Seat</label>
                  <select id="seat" className="input" value={seatId} onChange={(e) => setSeatId(e.target.value)} required>
                    <option value="">Select a Phase 1 seat…</option>
                    {PHASE1_SEATS.map((s) => <option key={s.seatId} value={s.seatId}>{s.seatId}{mine?.seatId === s.seatId ? ' (your booking)' : ''}</option>)}
                  </select>
                  {seat && seat.phase !== PHASE.ONE && <span className="hint">Only Phase 1 seats can be reported in this prototype.</span>}
                </div>
                <fieldset className="field" style={{ border: 0, padding: 0, margin: 0 }}>
                  <legend className="label" style={{ marginBottom: 8 }}>Reason</legend>
                  <div className="radio-cards">
                    {Object.entries(REPORT_REASONS).map(([key, r]) => {
                      const Icon = REASON_ICON[key] ?? Hourglass;
                      return (
                        <label key={key} className="radio-card">
                          <input type="radio" name="reason" value={key} checked={reason === key} onChange={() => setReason(key)} required />
                          <Icon aria-hidden="true" />{r.label}
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
                <div className="field">
                  <label htmlFor="note">Short note (optional)</label>
                  <textarea id="note" className="input" maxLength={280} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Describe the seat only. Do not include names or personal details." />
                </div>
                {result && !result.ok && <Notice tone="danger">{result.message}</Notice>}
                <button type="submit" className="btn btn-danger-solid btn-lg" disabled={busy || !seatId || !reason}><Flag aria-hidden="true" />Send report</button>
              </form>
            )}
          </div>
          <aside className="sticky-col stack">
            <div className="card card-pad">
              <h2 className="card-title" style={{ marginBottom: 12 }}>Your reports</h2>
              {myReports.length ? (
                <ul className="timeline">
                  {myReports.map((i) => (
                    <li key={i.id}>
                      <span className="t-time">{i.id}</span><span className="mono">{i.seatId}</span>
                      <div className="small muted">{REPORT_REASONS[i.reason]?.label} · {formatDateTime(i.createdAt)}</div>
                      <span className="badge badge-proposed" style={{ marginTop: 4 }}>Pending Staff Verification</span>
                    </li>
                  ))}
                </ul>
              ) : <p className="muted small" style={{ margin: 0 }}>No reports from this demo session yet.</p>}
            </div>
            <Notice tone="info" title="Why the seat turns UNKNOWN.">A report is evidence that the displayed status may be wrong. Showing UNKNOWN avoids sending another student to an unusable seat (false AVAILABLE is the critical error, Table 4.15).</Notice>
          </aside>
        </div>
      </StudentGate>
    </div>
  );
}
