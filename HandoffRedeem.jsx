import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { CircleCheck, CircleX, QrCode, Smartphone } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { formatTime } from '../domain/time.js';
import { Notice } from '../components/ui/Notice.jsx';
import { BookingPill } from '../components/ui/StatusPill.jsx';

/**
 * Receiving side of a booking handoff QR (#/h/<token>). One route with an optional token keeps this
 * component mounted while the token is stripped from the URL.
 * The token is removed from the address bar immediately and redeemed only after an explicit tap,
 * so link previews or history do not consume or leak it.
 */
export default function HandoffRedeem() {
  const { token: routeToken } = useParams();
  const navigate = useNavigate();
  const { mode, actions, pushToast } = useDemo();
  const [token, setToken] = useState(routeToken ?? null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (routeToken) navigate('/h', { replace: true });
  }, [routeToken, navigate]);

  const redeem = async () => {
    setBusy(true);
    const res = await actions.redeemHandoff(token);
    setToken(null); // single use from this page as well
    setBusy(false);
    setResult(res);
    if (res.ok) pushToast({ tone: 'ok', title: 'Booking opened on this device', body: res.message });
  };

  const hasToken = Boolean(token);
  const b = result?.booking;

  return (
    <div className="container page" style={{ maxWidth: 720 }}>
      <header className="page-head">
        <span className="eyebrow"><Smartphone size={14} aria-hidden="true" /> Booking handoff</span>
        <h1>Open a booking on this device</h1>
        <p className="lead">A handoff code moves access to an existing booking onto this phone or browser. It does not check you in.</p>
      </header>

      {mode !== 'online' && (
        <Notice tone="warn" title="Shared backend not connected.">This build runs the local single-browser demo, so bookings from another device cannot be opened here.</Notice>
      )}

      {mode === 'online' && !result && hasToken && (
        <section className="card card-pad stack">
          <Notice tone="info" title="Handoff code detected.">
            Tap below to open the booking on this device. The code is checked by the server, works once and expires 5 minutes after it was created.
            This device gets its own anonymous demo session – no NIM, password or campus account.
          </Notice>
          <button type="button" className="btn btn-handoff btn-lg" onClick={redeem} disabled={busy}><Smartphone aria-hidden="true" />{busy ? 'Checking code…' : 'Open booking on this device'}</button>
        </section>
      )}

      {mode === 'online' && !result && !hasToken && (
        <Notice tone="warn" title="No handoff code.">Scan the handoff QR shown on the device that made the booking (My Booking → Open on your phone).</Notice>
      )}

      {result && (
        <section className={`result-card ${result.ok ? 'ok' : 'bad'}`} role="alert">
          <h3>{result.ok ? <CircleCheck aria-hidden="true" /> : <CircleX aria-hidden="true" />}{result.ok ? 'Booking opened here' : 'Handoff refused'}</h3>
          <p style={{ margin: 0 }}>{result.message}</p>
          <code className="tiny muted">Result code: {result.code}</code>
          {b && (
            <div className="stack" style={{ gap: 10 }}>
              <BookingPill state={b.state} id={b.id} />
              <dl className="kv">
                <dt>Seat</dt><dd className="mono">{b.seatId}</dd>
                {b.state === 'HELD' && <><dt>Check in before</dt><dd>{formatTime(b.graceDeadline)} WIB</dd></>}
              </dl>
              <div className="row">
                {b.state === 'HELD' && <Link className="btn btn-primary" to="/check-in"><QrCode aria-hidden="true" />Scan the seat QR to check in</Link>}
                <Link className="btn btn-outline" to={b.state === 'CHECKED_IN' ? '/my-session' : '/my-booking'}>Open {b.state === 'CHECKED_IN' ? 'My Session' : 'My Booking'}</Link>
              </div>
            </div>
          )}
          {!result.ok && <p className="small" style={{ margin: 0 }}>Ask the booking device for a new code (My Booking → Show handoff QR).</p>}
        </section>
      )}
    </div>
  );
}
