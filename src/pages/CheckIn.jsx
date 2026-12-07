import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Camera, CircleCheck, CircleDashed, CircleX, Keyboard, LogOut, QrCode, ScanLine } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { activeBookingForSession } from '../domain/seatStatus.js';
import { BOOKING } from '../domain/constants.js';
import { PHASE1_AREAS } from '../data/areas.js';
import { PHASE1_SEATS } from '../data/registry.js';
import { SHARED_DEMO_QR_TOKEN, extractHandoffToken, extractToken, newRequestId } from '../services/qrToken.js';
import { useSeatLabels } from '../hooks/useSeatLabels.js';
import { formatDuration, formatTime } from '../domain/time.js';
import { StudentGate } from '../components/booking/StudentGate.jsx';
import { SystemNotices } from '../components/booking/SystemNotices.jsx';
import { CameraScanner } from '../components/booking/CameraScanner.jsx';
import { BookingPill } from '../components/ui/StatusPill.jsx';
import { Notice } from '../components/ui/Notice.jsx';
import { SimBadge } from '../components/ui/Badges.jsx';

const OK_CODES = ['CHECKED_IN', 'WALK_IN_CHECKED_IN', 'CHECKED_OUT'];

function Check({ ok, children }) {
  const Icon = ok === true ? CircleCheck : ok === false ? CircleX : CircleDashed;
  return <li data-ok={String(ok ?? 'pending')}><Icon aria-hidden="true" /><span>{children}</span></li>;
}

export default function CheckIn() {
  const { token: linkToken } = useParams();
  const navigate = useNavigate();
  const { state, now, sessionId, actions, pushToast } = useDemo();
  const [method, setMethod] = useState(linkToken ? 'link' : 'camera');
  const [demoArea, setDemoArea] = useState('ML-IND');
  const [seatNumber, setSeatNumber] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const labels = useSeatLabels();

  const mine = sessionId ? activeBookingForSession(state, sessionId) : null;
  const held = mine?.state === BOOKING.HELD ? mine : null;
  const inWindow = held ? (state.demoPractice || now >= held.startAt) && now < held.graceDeadline : null;

  const submit = async (payload) => {
    setBusy(true);
    const requestId = newRequestId();
    const res = await actions.checkIn({ requestId, ...payload });
    setBusy(false);
    // The published QR link is valid, but an old Supabase check_in function will
    // return INVALID_TOKEN until the one-time shared-demo migration is installed.
    // Never silently downgrade an invalid QR scan to manual check-in.
    const displayRes = !res.ok && res.code === 'INVALID_TOKEN' && payload.token === SHARED_DEMO_QR_TOKEN
      ? { ...res, message: 'This demo QR was read correctly, but Supabase has not enabled the shared-QR check-in function. The project owner must run the QR activation SQL in Supabase SQL Editor. This booking is still HELD; do not wait until its deadline.' }
      : res;
    setResult(displayRes);
    if (res.ok) pushToast({ tone: 'ok', title: res.code === 'WALK_IN_CHECKED_IN' ? 'Walk-in check-in accepted' : 'Checked in', body: res.message });
  };

  const onScanText = (text, m) => {
    const handoff = extractHandoffToken(text);
    if (handoff) {
      // A booking-handoff QR was scanned: open the transfer page. It is never treated as a seat check-in.
      navigate(`/h/${handoff}`);
      return;
    }
    const token = extractToken(text);
    if (!token) {
      setResult({ ok: false, code: 'INVALID_TOKEN', message: 'The scanned QR code is not a seat label for this prototype.' });
      return;
    }
    submit({ token, method: m });
  };

  const doCheckoutFromScan = async () => {
    const res = await actions.checkout({ bookingId: result.bookingId, method: 'QR_SCAN' });
    setResult(res);
    if (res.ok) pushToast({ tone: 'ok', title: 'Checked out', body: 'The seat stays UNKNOWN until it is verified.' });
  };

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow"><span className="screen-code">S3</span> Check in at seat</span>
        <h1>Check in at your seat</h1>
        <p className="lead">For this academic demo, scan the <strong>one shared printed demo QR</strong> after reserving a seat. The system verifies your booking and check-in deadline. In academic Practice Mode, QR check-in can happen immediately after booking. This shared code does not verify your physical seat location. The original design uses a different QR per seat.</p>
      </header>
      <SystemNotices />

      <StudentGate purpose="check in">
        <div className="split">
          <div className="stack-lg">
            <section className="card card-pad" aria-labelledby="scan-title">
              <div className="row-between" style={{ marginBottom: 16 }}>
                <h2 id="scan-title" className="card-title">Scan the seat label</h2>
                {method === 'demo' && <SimBadge>Demo scan – simulates the camera</SimBadge>}
              </div>
              <Notice tone="info" title="Which QR should I scan?">
                Use the <strong>single shared demo QR image</strong> supplied separately by the presenters. It works for any Phase 1 area but only for your own active reservation during its valid check-in window. This is a <strong>demo simulation</strong>: it does not prove that you are at the booked chair. The final proposed system still requires seat-specific QR labels.
              </Notice>
              <div className="method-tabs" role="tablist" aria-label="Check-in method">
                {linkToken && <button type="button" role="tab" aria-selected={method === 'link'} onClick={() => setMethod('link')}><ScanLine aria-hidden="true" />Scanned link</button>}
                <button type="button" role="tab" aria-selected={method === 'camera'} onClick={() => setMethod('camera')}><Camera aria-hidden="true" />Camera</button>
                <button type="button" role="tab" aria-selected={method === 'demo'} onClick={() => setMethod('demo')}><QrCode aria-hidden="true" />Demo scan</button>
                <button type="button" role="tab" aria-selected={method === 'manual'} onClick={() => setMethod('manual')}><Keyboard aria-hidden="true" />Enter seat number</button>
              </div>

              {method === 'link' && linkToken && (
                <div className="stack">
                  <Notice tone="info" title="QR link opened.">Confirm check-in for your current booking. The shared demo QR is not a physical seat-location verification.</Notice>
                  <button type="button" className="btn btn-primary btn-lg" disabled={busy} onClick={() => submit({ token: linkToken, method: 'QR_LINK' })}>
                    <CircleCheck aria-hidden="true" />Confirm check-in at this seat
                  </button>
                </div>
              )}
              {method === 'camera' && <CameraScanner disabled={busy} onScan={(t) => onScanText(t, 'QR_CAMERA')} />}
              {method === 'demo' && (
                <div className="stack">
                  <p className="small muted" style={{ margin: 0 }}>
                    For a desktop demo: pick the label you are “standing at”. This sends the same opaque token that the printed label holds.
                    The presenters will provide one printable shared demo QR image outside the website.
                  </p>
                  <div className="chip-group" role="group" aria-label="Area">
                    {PHASE1_AREAS.map((a) => (
                      <button key={a.id} type="button" className="chip" aria-pressed={demoArea === a.id} onClick={() => setDemoArea(a.id)}>{a.id}</button>
                    ))}
                  </div>
                  {labels.status === 'closed' && <Notice tone="warn" title="Demo scan unavailable.">{labels.message} Use the camera with printed seat labels instead.</Notice>}
                  <div className="demo-scan-grid">
                    {PHASE1_SEATS.filter((s) => s.areaId === demoArea).map((s) => (
                      <button key={s.seatId} type="button" disabled={busy || !labels.tokens[s.seatId]} className={held?.seatId === s.seatId ? 'is-mine' : undefined}
                        onClick={() => submit({ token: labels.tokens[s.seatId], method: 'QR_DEMO' })} aria-label={`Scan label at ${s.seatId}`}>
                        {s.seatId}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {method === 'manual' && (
                <form className="stack" onSubmit={(e) => { e.preventDefault(); submit({ seatNumber, method: 'MANUAL' }); }}>
                  <Notice tone="warn" title="Fallback only.">
                    Seat-number entry works only for <strong>your own held booking</strong>, with the same seat, owner and time checks. It cannot start a walk-in
                    session. Typing a number does not prove you are at the seat, so this method is logged separately (report S3, Section 6.5.1).
                  </Notice>
                  <div className="field">
                    <label htmlFor="seatno">Seat number printed on the label</label>
                    <input id="seatno" className="input mono" value={seatNumber} onChange={(e) => setSeatNumber(e.target.value)} placeholder="e.g. ML-IND-017" autoComplete="off" />
                  </div>
                  <button type="submit" className="btn btn-primary" disabled={busy || !seatNumber.trim()}>Check in with seat number</button>
                </form>
              )}
            </section>

            {result && (
              <section className={`result-card ${OK_CODES.includes(result.code) ? 'ok' : 'bad'}`} role="alert">
                <h3>{OK_CODES.includes(result.code) ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}
                  {result.code === 'CHECKED_IN' && 'Check-in accepted'}
                  {result.code === 'WALK_IN_CHECKED_IN' && 'Walk-in check-in accepted'}
                  {result.code === 'CHECKED_OUT' && 'Checked out'}
                  {!OK_CODES.includes(result.code) && 'Check-in refused'}
                </h3>
                <p style={{ margin: 0 }}>{result.message}</p>
                <code className="tiny muted">Result code: {result.code}</code>
                {result.code === 'ALREADY_CHECKED_IN' && (
                  <button type="button" className="btn btn-primary" onClick={doCheckoutFromScan}><LogOut aria-hidden="true" />Check out of this seat now</button>
                )}
                {OK_CODES.includes(result.code) && result.code !== 'CHECKED_OUT' && (
                  <button type="button" className="btn btn-primary" onClick={() => navigate('/my-session')}>Go to My Session</button>
                )}
                {result.alternatives?.length > 0 && (
                  <div className="alt-list">{result.alternatives.map((id) => <Link key={id} to={`/seat/${id}`}>{id}</Link>)}</div>
                )}
                {['WRONG_SEAT', 'INVALID_TOKEN'].includes(result.code) && <p className="small" style={{ margin: 0 }}>Scan fails at the right seat? <Link to={held ? `/report/${held.seatId}` : '/report'}>Report “cannot scan”</Link> or use the seat-number fallback.</p>}
              </section>
            )}
          </div>

          <aside className="sticky-col stack">
            <section className="card card-pad" aria-labelledby="booking-title">
              <h2 id="booking-title" className="card-title" style={{ marginBottom: 14 }}>Your booking</h2>
              {held && (
                <div className="stack" style={{ gap: 12 }}>
                  <BookingPill state={held.state} id={held.id} />
                  <dl className="kv">
                    <dt>Seat</dt><dd className="mono">{held.seatId}</dd>
                    <dt>Window opens</dt><dd>{formatTime(held.startAt)} WIB</dd>
                    <dt>Check in before</dt><dd style={{ color: 'var(--danger-700)' }}>{formatTime(held.graceDeadline)} WIB ({formatDuration(Math.max(0, held.graceDeadline - now))} left)</dd>
                  </dl>
                </div>
              )}
              {mine?.state === BOOKING.CHECKED_IN && (
                <div className="stack" style={{ gap: 12 }}>
                  <BookingPill state={mine.state} id={mine.id} />
                  <p className="small" style={{ margin: 0 }}>You are checked in at <strong className="mono">{mine.seatId}</strong>. Scanning the same label again lets you check out.</p>
                  <Link className="btn btn-outline" to="/my-session">Open My Session</Link>
                </div>
              )}
              {!mine && (
                <div className="stack" style={{ gap: 10 }}>
                  <span className="booking-pill">No active booking</span>
                  <p className="small" style={{ margin: 0 }}><strong>For the single shared demo QR:</strong> make a reservation first. Walk-in check-in is only possible with a real seat-specific QR; the shared code cannot identify a walk-in chair.</p>
                  <Link className="btn btn-outline btn-sm" to="/find">Find a seat to hold instead</Link>
                </div>
              )}
            </section>
            <section className="card card-pad" aria-labelledby="checks-title">
              <h2 id="checks-title" className="card-title" style={{ marginBottom: 14 }}>System checks</h2>
              <ul className="check-list">
                <Check ok={Boolean(sessionId)}>Signed-in demo session (not university authentication)</Check>
                <Check ok={mine ? true : null}>{held ? 'Active HELD booking found' : mine ? 'Active session found' : 'No hold – walk-in rules apply'}</Check>
                <Check ok={result ? (OK_CODES.includes(result.code) ? true : ['WRONG_SEAT', 'WRONG_USER', 'INVALID_TOKEN', 'UNKNOWN_SEAT', 'DEMO_BOOKING_REQUIRED'].includes(result.code) ? false : null) : null}>QR token and booking authorization verified (demo QR does not prove physical seat)</Check>
                <Check ok={held ? inWindow : null}>Inside the check-in window{held ? ` (${state.demoPractice ? "Practice Mode: now" : formatTime(held.startAt)}–${formatTime(held.graceDeadline)})` : ''}</Check>
                <Check ok={result ? result.code !== 'REPLAYED_REQUEST' : null}>Request not replayed</Check>
              </ul>
            </section>
          </aside>
        </div>
      </StudentGate>
    </div>
  );
}
