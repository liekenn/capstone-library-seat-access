import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CalendarX2, QrCode, Ticket, Timer } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { activeBookingForSession } from '../domain/seatStatus.js';
import { BOOKING, BOOKING_LABEL } from '../domain/constants.js';
import { SEAT_TYPES } from '../data/areas.js';
import { formatDateTime, formatDuration, formatTime } from '../domain/time.js';
import { StudentGate } from '../components/booking/StudentGate.jsx';
import { BookingPill } from '../components/ui/StatusPill.jsx';
import { Empty } from '../components/ui/Empty.jsx';
import { Notice } from '../components/ui/Notice.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { HandoffPanel } from '../components/handoff/HandoffPanel.jsx';

export default function MyBooking() {
  const { state, now, sessionId, actions, pushToast, mode } = useDemo();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const mine = sessionId ? activeBookingForSession(state, sessionId) : null;
  const history = state.bookings.filter((b) => b.sessionId === sessionId).slice().reverse();
  const notes = state.notifications.filter((n) => n.sessionId === sessionId).slice(-8).reverse();

  const doCancel = async () => {
    setConfirmCancel(false);
    const res = await actions.cancel({ bookingId: mine.id });
    pushToast(res.ok ? { tone: 'ok', title: 'Booking cancelled', body: 'The seat stays UNKNOWN until it is verified again.' } : { tone: 'danger', title: 'Could not cancel', body: res.message });
  };

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">My Booking</span>
        <h1>My booking</h1>
        <p className="lead">View your active booking, session and booking history.</p>
      </header>
      <StudentGate purpose="see your bookings">
        <div className="split">
          <div className="stack-lg">
            {!mine && (
              <Empty icon={Ticket} title="No active booking" action={<div className="row" style={{ justifyContent: 'center' }}><Link to="/find" className="btn btn-primary">Find a seat</Link><Link to="/check-in" className="btn btn-outline">Walk-in check-in</Link></div>}>
                Hold a verified seat from Find a Seat, or scan an available seat for walk-in check-in.
              </Empty>
            )}
            {mine?.state === BOOKING.HELD && (
              <section className="card card-pad stack" aria-labelledby="held-title">
                <div className="row-between">
                  <div>
                    <span className="eyebrow">Active hold</span>
                    <h2 id="held-title" className="booking-id-big" style={{ fontSize: '1.7rem', margin: 0 }}>{mine.id}</h2>
                  </div>
                  <BookingPill state={mine.state} />
                </div>
                <dl className="kv">
                  <dt>Seat</dt><dd className="mono">{mine.seatId} · {SEAT_TYPES[mine.seatType].long}</dd>
                  <dt>Booked at</dt><dd>{formatDateTime(mine.createdAt)}</dd>
                  <dt>Reserved start</dt><dd>{formatDateTime(mine.startAt)}</dd>
                  {mine.reservationReason && <><dt>Reason for reservation</dt><dd style={{ overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>{mine.reservationReason}</dd></>}
                  <dt>Check in before</dt><dd style={{ color: 'var(--danger-700)' }}>{formatTime(mine.graceDeadline)} WIB · {formatDuration(Math.max(0, mine.graceDeadline - now))} left</dd>
                </dl>
                {now < mine.startAt && <Notice tone="info">{state.demoPractice ? "Practice Mode: early check-in is allowed. The deadline is 15 minutes after your reserved start." : `The check-in window opens at ${formatTime(mine.startAt)}. Booking early does not start the 15-minute clock.`}</Notice>}
                <div className="row">
                  <Link to="/check-in" className="btn btn-primary btn-lg"><QrCode aria-hidden="true" />Check in at seat</Link>
                  <Link to={`/seat/${mine.seatId}`} className="btn btn-outline btn-lg">Seat detail</Link>
                  <button type="button" className="btn btn-danger btn-lg" onClick={() => setConfirmCancel(true)}><CalendarX2 aria-hidden="true" />Cancel booking</button>
                </div>
                <HandoffPanel booking={mine} />
                {mine.flags.length > 0 && (
                  <Notice tone="warn" title="Mismatch flags on this booking:">
                    {mine.flags.map((f) => `${f.type.replaceAll('_', ' ').toLowerCase()} at ${formatTime(f.at)}${f.scannedSeatId ? ` (${f.scannedSeatId})` : ''}`).join('; ')}. Your hold is unchanged.
                  </Notice>
                )}
              </section>
            )}
            {mine?.state === BOOKING.CHECKED_IN && (
              <section className="card card-pad stack">
                <span className="eyebrow">Active session</span>
                <h2 style={{ margin: 0 }}>You are checked in at <span className="mono">{mine.seatId}</span></h2>
                <p className="muted" style={{ margin: 0 }}>Session ends {formatTime(mine.sessionEnd)} WIB.</p>
                <div className="row"><Link to="/my-session" className="btn btn-primary btn-lg"><Timer aria-hidden="true" />Open My Session</Link></div>
                <HandoffPanel booking={mine} compact />
              </section>
            )}

            <section aria-labelledby="hist-title">
              <h2 id="hist-title" style={{ fontSize: '1.35rem' }}>Booking history</h2>
              {history.length ? (
                <div className="table-wrap">
                  <table className="table">
                    <thead><tr><th>Booking</th><th>Seat</th><th>Type</th><th>State</th><th>Created</th><th>Lifecycle</th></tr></thead>
                    <tbody>
                      {history.map((b) => (
                        <tr key={b.id}>
                          <td className="mono">{b.id}{b.reservationReason && <details className="small" style={{ whiteSpace: 'normal', overflowWrap: 'anywhere', maxWidth: 220 }}><summary>Reason</summary>{b.reservationReason}</details>}</td>
                          <td className="mono">{b.seatId}</td>
                          <td>{b.kind === 'WALK_IN' ? 'Walk-in' : 'Advance hold'}</td>
                          <td><BookingPill state={b.state} /></td>
                          <td>{formatDateTime(b.createdAt)}</td>
                          <td className="small">{b.history.map((h) => `${BOOKING_LABEL[h.to]} ${formatTime(h.at)}`).join(' → ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <p className="muted">No bookings yet in this demo session.</p>}
            </section>
          </div>
          <aside className="sticky-col stack">
            <div className="card card-pad">
              <h2 className="card-title" style={{ marginBottom: 12 }}><CalendarClock size={18} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />Recent alerts</h2>
              {notes.length ? (
                <ul className="timeline">
                  {notes.map((n) => <li key={n.id} className="done"><span className="t-time">{formatTime(n.at)}</span>{n.text}</li>)}
                </ul>
              ) : <p className="muted small" style={{ margin: 0 }}>Reminders and expiry notices for this session appear here.</p>}
            </div>
            {mode === 'online'
              ? <Notice tone="info">Bookings are shared across devices that opened them. Seat data is simulated, not live occupancy.</Notice>
              : <Notice tone="sim">Local demo: bookings stay in this browser. Cross-device sync and conflict protection are unavailable.</Notice>}
          </aside>
        </div>
      </StudentGate>

      <Dialog open={confirmCancel} onClose={() => setConfirmCancel(false)} labelledBy="cancel-title">
        <h2 id="cancel-title">Cancel booking {mine?.id}?</h2>
        <p className="muted">The hold on {mine?.seatId} ends. The seat is shown as UNKNOWN until its physical state is verified again, so it is not instantly offered to someone else.</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => setConfirmCancel(false)}>Keep booking</button>
          <button type="button" className="btn btn-danger-solid" onClick={doCancel}>Cancel booking</button>
        </div>
      </Dialog>
    </div>
  );
}
