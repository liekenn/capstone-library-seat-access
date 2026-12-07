import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CirclePlus, LogOut, Timer } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { dueReminders, reminderSchedule } from '../domain/engine.js';
import { activeBookingForSession } from '../domain/seatStatus.js';
import { BOOKING } from '../domain/constants.js';
import { formatDateTime, formatDuration, formatTime, MINUTE } from '../domain/time.js';
import { value } from '../config/policy.js';
import { notificationPermission, requestNotificationPermission } from '../services/notifications.js';
import { StudentGate } from '../components/booking/StudentGate.jsx';
import { BookingPill } from '../components/ui/StatusPill.jsx';
import { Empty } from '../components/ui/Empty.jsx';
import { Notice } from '../components/ui/Notice.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { ProvenanceBadge } from '../components/ui/Badges.jsx';

export default function MySession() {
  const { state, now, sessionId, actions, pushToast } = useDemo();
  const [confirm, setConfirm] = useState(false);
  const [perm, setPerm] = useState(notificationPermission());
  const mine = sessionId ? activeBookingForSession(state, sessionId) : null;
  const b = mine?.state === BOOKING.CHECKED_IN ? mine : null;

  const doCheckout = async () => {
    setConfirm(false);
    const res = await actions.checkout({ bookingId: b.id, method: 'SESSION_CONTROL' });
    pushToast(res.ok ? { tone: 'ok', title: 'Checked out', body: 'Thank you. The seat stays UNKNOWN until it is verified.' } : { tone: 'danger', title: 'Checkout refused', body: res.message });
  };
  const doRenew = async () => {
    const res = await actions.requestRenewal({ bookingId: b.id });
    pushToast(res.ok ? { tone: 'info', title: 'Renewal request pending', body: res.message } : { tone: 'warn', title: 'Renewal not sent', body: res.message });
  };

  let body;
  if (!b) {
    body = (
      <Empty icon={Timer} title="No active session" action={<div className="row" style={{ justifyContent: 'center' }}><Link className="btn btn-primary" to="/check-in">Check in at a seat</Link><Link className="btn btn-outline" to="/my-booking">My Booking</Link></div>}>
        {mine?.state === BOOKING.HELD ? `Your booking ${mine.id} is held. Check in at ${mine.seatId} to start the session.` : 'A session starts when you check in at a seat with a valid QR scan.'}
      </Empty>
    );
  } else {
    const total = b.sessionEnd - b.checkedInAt;
    const left = b.sessionEnd - now;
    const overdue = left <= 0;
    const pct = overdue ? 100 : Math.max(0, Math.min(100, (left / total) * 100));
    const fired = state.remindersFired[b.id] ?? [];
    const schedule = reminderSchedule(b);
    const nextRepeat = overdue ? b.sessionEnd + Math.ceil((now - b.sessionEnd + 1) / value('repeatAfterExpiryMs')) * value('repeatAfterExpiryMs') : null;
    const pending = dueReminders(b, now, fired).length;

    body = (
      <div className="split">
        <div className="stack-lg">
          <section className="card card-pad" aria-labelledby="sess-title">
            <div className="row-between" style={{ marginBottom: 20 }}>
              <div>
                <span className="eyebrow">Active session</span>
                <h2 id="sess-title" style={{ margin: 0 }}>Seat <span className="mono">{b.seatId}</span></h2>
              </div>
              <BookingPill state={b.state} id={b.id} />
            </div>
            <div className="grid-2" style={{ alignItems: 'center' }}>
              <div className={`countdown-ring${overdue ? ' overdue' : ''}`} style={{ '--p': pct }} role="timer" aria-live="off" aria-label={overdue ? 'Session overdue' : 'Time remaining'}>
                <div className="countdown-inner">
                  <div>
                    <small>{overdue ? 'Overdue by' : 'Time remaining'}</small>
                    <div className="big">{overdue ? `+${formatDuration(-left)}` : formatDuration(left)}</div>
                    <small>ends {formatTime(b.sessionEnd)} WIB</small>
                  </div>
                </div>
              </div>
              <dl className="kv">
                <dt>Checked in</dt><dd>{formatDateTime(b.checkedInAt)}</dd>
                <dt>Method</dt><dd>{b.checkinMethod?.replaceAll('_', ' ').toLowerCase()}{b.kind === 'WALK_IN' ? ' · walk-in' : ''}</dd>
                <dt>Session end</dt><dd>{formatDateTime(b.sessionEnd)}</dd>
                <dt>Renewal</dt><dd>{b.renewal ? 'Requested – PENDING authorisation' : 'Not requested'}</dd>
              </dl>
            </div>
            {overdue && (
              <Notice tone="danger" title="Your session has passed its end time.">
                The session stays open (unresolved) until you check out. The seat is not released as AVAILABLE – it is shown as UNKNOWN, and reminders repeat every 15 minutes.
              </Notice>
            )}
            <div className="row" style={{ marginTop: 20 }}>
              <button type="button" className="btn btn-primary btn-lg" onClick={() => setConfirm(true)}><LogOut aria-hidden="true" />Check out</button>
              <button type="button" className="btn btn-outline btn-lg" onClick={doRenew} disabled={Boolean(b.renewal)}><CirclePlus aria-hidden="true" />{b.renewal ? 'Renewal pending' : 'Request renewal'}</button>
            </div>
            <p className="small muted" style={{ marginTop: 12 }}>
              Renewal requests are recorded as <strong>PENDING</strong>. The renewal priority rule is not approved (report T09, policy open), so the session is never extended automatically.
            </p>
          </section>
        </div>
        <aside className="sticky-col stack">
          <section className="card card-pad" aria-labelledby="rem-title">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h2 id="rem-title" className="card-title"><Bell size={18} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 6 }} aria-hidden="true" />Reminders</h2>
              <ProvenanceBadge provenance="REPORT_PROPOSED" />
            </div>
            <ul className="timeline">
              {schedule.map((r) => (
                <li key={r.key} className={fired.includes(r.key) ? 'done' : 'future'}>
                  <span className="t-time">{formatTime(r.at)}</span>{r.key === 'END' ? 'At session end' : `${r.key.slice(2)} min before end`}
                  {fired.includes(r.key) ? ' · sent' : ''}
                </li>
              ))}
              {overdue && <li className="future"><span className="t-time">{formatTime(nextRepeat)}</span>Next repeat (every {value('repeatAfterExpiryMs') / MINUTE} min until checkout)</li>}
            </ul>
            {pending > 0 && <p className="tiny muted">Sending…</p>}
            <div className="stack" style={{ gap: 8, marginTop: 6 }}>
              <p className="small muted" style={{ margin: 0 }}>The banner at the top of every page is the main reminder. Device notifications are optional and may be blocked or dismissed by your browser.</p>
              {perm === 'default' && <button type="button" className="btn btn-outline btn-sm" onClick={async () => setPerm(await requestNotificationPermission())}>Allow device notifications</button>}
              {perm === 'granted' && <span className="badge badge-confirmed">Device notifications allowed</span>}
              {perm === 'denied' && <span className="badge badge-proposed">Device notifications blocked – in-app banner only</span>}
            </div>
          </section>
        </aside>
      </div>
    );
  }

  return (
    <div className="container page">
      <header className="page-head">
        <span className="eyebrow">My Session</span>
        <h1>My session</h1>
        <p className="lead">Live countdown, reminders and checkout for your current seat.</p>
      </header>
      <StudentGate purpose="see your session">{body}</StudentGate>
      <Dialog open={confirm} onClose={() => setConfirm(false)} labelledBy="co-title">
        <h2 id="co-title">Check out of {b?.seatId}?</h2>
        <p className="muted">Your session ends now. Checkout records that you left; it does not prove the seat is empty, so it will show UNKNOWN until verified. Please take your belongings with you.</p>
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="btn btn-outline" onClick={() => setConfirm(false)}>Stay checked in</button>
          <button type="button" className="btn btn-primary" onClick={doCheckout}>Check out</button>
        </div>
      </Dialog>
    </div>
  );
}
