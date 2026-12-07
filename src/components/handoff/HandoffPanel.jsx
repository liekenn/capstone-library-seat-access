import { useEffect, useState } from 'react';
import { Smartphone, RefreshCw, ShieldAlert, Unlink } from 'lucide-react';
import { useDemo } from '../../hooks/useDemo.jsx';
import { handoffUrlForToken } from '../../services/qrToken.js';
import { qrDataUrl } from '../../services/qrImage.js';
import { formatDuration } from '../../domain/time.js';
import { Notice } from '../ui/Notice.jsx';
import { SkeletonBlock } from '../ui/Empty.jsx';

/**
 * Booking HANDOFF QR: opens this booking on another device (e.g. laptop → phone).
 * Deliberately styled differently from seat labels, and it is never a check-in.
 */
export function HandoffPanel({ booking, compact = false }) {
  const { mode, actions, state, pushToast } = useDemo();
  const [code, setCode] = useState(null); // { token, expiresAt, localExpiry }
  const [img, setImg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(() => Date.now());

  useEffect(() => {
    if (!code) return undefined;
    const id = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [code]);

  useEffect(() => {
    let alive = true;
    if (code) qrDataUrl(handoffUrlForToken(code.token)).then((u) => alive && setImg(u)).catch((e) => alive && setError(String(e?.message ?? e)));
    return () => { alive = false; };
  }, [code]);

  if (mode !== 'online') {
    return (
      <Notice tone="sim" title="Open on another device:">
        not available in the local single-browser demo. Connect the shared Supabase backend (docs/SUPABASE-SETUP.md) to hand a booking from a laptop to a phone.
      </Notice>
    );
  }
  if (booking.role !== 'OWNER') {
    return <Notice tone="info" title="Linked device.">This device opened the booking through a one-time handoff code. Only the device that made the booking can create new codes.</Notice>;
  }

  const left = code ? code.localExpiry - tick : 0;
  const expired = code && left <= 0;
  const linked = (state.devices ?? []).filter((d) => d.bookingId === booking.id && d.role === 'DELEGATE');

  const create = async () => {
    setBusy(true); setError(''); setImg(null);
    const res = await actions.createHandoff({ bookingId: booking.id });
    setBusy(false);
    if (res.ok) setCode({ token: res.token, localExpiry: Date.now() + (res.expiresAt - res.serverNow) });
    else { setCode(null); setError(res.message); }
  };
  const revoke = async (userId) => {
    const res = await actions.revokeDevice({ bookingId: booking.id, userId });
    pushToast(res.ok ? { tone: 'ok', title: 'Linked device removed', body: res.message } : { tone: 'danger', title: 'Could not remove device', body: res.message });
  };

  return (
    <section className={`handoff-card${compact ? ' compact' : ''}`} aria-labelledby={`handoff-${booking.id}`}>
      <div className="handoff-head">
        <span className="handoff-tag"><Smartphone aria-hidden="true" />Booking handoff</span>
        <span className="handoff-not">Not a seat check-in</span>
      </div>
      <h3 id={`handoff-${booking.id}`}>Open {booking.id} on your phone</h3>
      <p className="small muted" style={{ margin: 0 }}>
        Scan this code with your phone to open the <strong>same</strong> booking there. It works once, expires after 5 minutes and does not check you in:
        at the seat you still scan the seat&rsquo;s own QR label.
      </p>
      {!code && (
        <button type="button" className="btn btn-handoff" onClick={create} disabled={busy}><Smartphone aria-hidden="true" />{busy ? 'Creating…' : 'Show handoff QR'}</button>
      )}
      {code && (
        <div className="handoff-qr">
          <div className={`handoff-frame${expired ? ' expired' : ''}`}>
            {img ? <img src={img} alt={`One-time handoff QR for booking ${booking.id}`} /> : <SkeletonBlock height={180} />}
            {expired && <div className="handoff-expired">Expired</div>}
          </div>
          <div className="stack" style={{ gap: 8 }}>
            <div className="handoff-timer" role="timer" aria-live="off">{expired ? 'Code expired' : `Expires in ${formatDuration(left)}`}</div>
            <p className="tiny muted" style={{ margin: 0 }}>Single use. Making a new code cancels this one. Anyone who scans it first gets access to this booking, so only show it to your own phone.</p>
            <button type="button" className="btn btn-outline btn-sm" onClick={create} disabled={busy}><RefreshCw aria-hidden="true" />New code</button>
          </div>
        </div>
      )}
      {error && <Notice tone="danger" title="Handoff code not created.">{error}</Notice>}
      {linked.length > 0 && (
        <div className="handoff-linked">
          <span className="small" style={{ fontWeight: 700 }}><ShieldAlert size={15} aria-hidden="true" style={{ verticalAlign: '-2px' }} /> Linked devices: {linked.length}</span>
          {linked.map((d) => (
            <button key={d.userId} type="button" className="btn btn-ghost btn-sm" onClick={() => revoke(d.userId)}><Unlink aria-hidden="true" />Remove device …{d.userId.slice(-4)}</button>
          ))}
        </div>
      )}
    </section>
  );
}
