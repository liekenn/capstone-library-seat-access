import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarClock, CircleCheck, Flag, QrCode, SearchX } from 'lucide-react';
import { useDemo } from '../hooks/useDemo.jsx';
import { seatById } from '../data/registry.js';
import { PHASE, SEAT_TYPES, areaById } from '../data/areas.js';
import { activeBookingForSeat, effectiveStatus, heldAdvanceCount } from '../domain/seatStatus.js';
import { reserve, startOptions } from '../domain/engine.js';
import { HandoffPanel } from '../components/handoff/HandoffPanel.jsx';
import { EVIDENCE, PHYSICAL_LABEL } from '../domain/constants.js';
import { POLICY } from '../config/policy.js';
import { formatDateTime, formatTime, nextMinuteClock, parseLibraryClock } from '../domain/time.js';
import { StatusPill, BookingPill } from '../components/ui/StatusPill.jsx';
import { ProvenanceBadge } from '../components/ui/Badges.jsx';
import { Notice } from '../components/ui/Notice.jsx';
import { Empty } from '../components/ui/Empty.jsx';
import { FreshnessStamp } from '../components/seats/FreshnessStamp.jsx';
import { StudentGate } from '../components/booking/StudentGate.jsx';
import { SystemNotices } from '../components/booking/SystemNotices.jsx';

function Alternatives({ ids, title = 'Choose another verified seat of the same type' }) {
  if (!ids?.length) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <span className="small" style={{ fontWeight: 700 }}>{title}</span>
      <div className="alt-list">{ids.map((id) => <Link key={id} to={`/seat/${id}`}>{id}</Link>)}</div>
    </div>
  );
}

export default function SeatDetail() {
  const { seatId } = useParams();
  const navigate = useNavigate();
  const { state, now, sessionId, actions, pushToast } = useDemo();
  const seat = seatById(seatId);
  const [startChoice, setStartChoice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(null);

  if (!seat) {
    return (
      <div className="container page">
        <Empty icon={SearchX} title={`Seat ${seatId} is not in the registry`} action={<Link className="btn btn-primary" to="/find">Back to Find a Seat</Link>}>
          Seat IDs follow the scheme in report Table 6.7, for example ML-IND-017 or ML-G6-T2-4.
        </Empty>
      </div>
    );
  }

  const area = areaById(seat.areaId);
  const st = effectiveStatus(state, seat.seatId, now);
  const activeOnSeat = activeBookingForSeat(state, seat.seatId);
  const isPilot = seat.phase === PHASE.ONE;
  const options = startOptions(now, state.calendar, state.demoPractice);
  // The input represents the LIBRARY's WIB time even if the visitor is abroad.
  // Until the user edits it, the default advances to the next minute.
  // One editable HH:mm input. Default is the next minute; not a mandatory Start now action.
  const selectedClock = startChoice === null ? nextMinuteClock(now) : startChoice;
  const startAt = parseLibraryClock(selectedClock, now, state.demoPractice);
  // Dry run with the same rules enforced by the database at submit time.
  const dry = isPilot && sessionId
    ? (Number.isFinite(startAt)
      ? reserve(state, { sessionId, seatId: seat.seatId, startAt }, now)
      : { ok: false, code: 'INVALID_TIME', message: 'Enter a valid start time (HH:mm).' })
    : null;

  const doReserve = async () => {
    if (!dry?.ok) return;
    setBusy(true);
    const res = await actions.reserve({ seatId: seat.seatId, startAt });
    setBusy(false);
    if (res.ok) {
      setConfirmed(res.booking);
      pushToast({ tone: 'ok', title: `Seat ${res.booking.seatId} held`, body: `Booking ${res.booking.id}. Check in by ${formatTime(res.booking.graceDeadline)}.` });
    } else {
      pushToast({ tone: 'danger', title: 'Reservation refused', body: res.message });
    }
  };

  // The absolute deadline is enforced by Supabase. Do not leave a stale "confirmed" card
  // visible after a 30-second no-show expiry.
  if (confirmed && state.bookings.some((b) => b.id === confirmed.id && b.state === 'EXPIRED')) {
    return (
      <div className="container page" style={{ maxWidth: 720 }}>
        <div className="card card-pad stack">
          <span className="eyebrow">Booking expired</span>
          <h1>Check-in deadline passed</h1>
          <Notice tone="warn">Booking {confirmed.id} expired without check-in. The seat is UNKNOWN until verified; it is not automatically available again.</Notice>
          <div className="row">
            <Link className="btn btn-primary" to="/find">Find another available seat</Link>
            <Link className="btn btn-outline" to="/my-booking">View booking history</Link>
          </div>
        </div>
      </div>
    );
  }

  if (confirmed) {
    return (
      <div className="container page" style={{ maxWidth: 720 }}>
        <div className="card confirm">
          <div className="tick"><CircleCheck aria-hidden="true" /></div>
          <span className="eyebrow">Booking confirmed · state HELD</span>
          <div className="booking-id-big">{confirmed.id}</div>
          <p className="muted" style={{ marginTop: 6 }}>Seat <strong>{confirmed.seatId}</strong> · {SEAT_TYPES[confirmed.seatType].long}</p>
          <dl className="kv" style={{ textAlign: 'left', margin: '22px auto', maxWidth: 460 }}>
            <dt>Reserved start</dt><dd>{formatDateTime(confirmed.startAt)}</dd>
            <dt>Check in before</dt><dd>{formatTime(confirmed.graceDeadline)} WIB {state.demoPractice ? `(30-second demo countdown from booking)` : `(15-minute arrival grace)`}</dd>
            <dt>Session after check-in</dt><dd>{state.demoPractice ? 'Up to 3 hours in Practice Mode' : 'Up to 3 hours, ends at closing time at the latest'}</dd>
          </dl>
          <Notice tone="info">Go to the seat and scan its QR label. If you do not check in before the deadline, the booking expires and the seat is <strong>not</strong> automatically released as available.</Notice>
          <div className="row" style={{ justifyContent: 'center', marginTop: 20 }}>
            <Link to="/check-in" className="btn btn-primary btn-lg"><QrCode aria-hidden="true" />Check in at seat</Link>
            <Link to="/my-booking" className="btn btn-outline btn-lg">View My Booking</Link>
          </div>
          <div style={{ marginTop: 24 }}><HandoffPanel booking={confirmed} /></div>
        </div>
      </div>
    );
  }

  return (
    <div className="container page">
      <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(-1)} style={{ marginBottom: 14 }}><ArrowLeft aria-hidden="true" />Back</button>
      <div className="seat-hero">
        <div>
          <span className="eyebrow"><span className="screen-code">S2</span> Seat detail</span>
          <div className="seat-id">{seat.seatId}</div>
          <p className="muted" style={{ margin: '8px 0 0' }}>
            {area.name} · {area.location}{seat.seatType ? ` · ${SEAT_TYPES[seat.seatType].long}` : ''}{seat.note ? ` · ${seat.note}` : ''}
          </p>
        </div>
        <StatusPill status={st.status} size="lg" />
      </div>

      <SystemNotices />

      <div className="split">
        <div className="stack-lg">
          <section className="card card-pad" aria-labelledby="state-title">
            <h2 id="state-title" className="card-title" style={{ marginBottom: 16 }}>Status of this position</h2>
            <div className="state-split">
              <div className="state-box">
                <span className="label">Physical seat status</span>
                <StatusPill status={st.status} />
                <p><strong>Evidence:</strong> {EVIDENCE[st.evidence] ?? st.evidence}</p>
                {st.verifiedAt != null && <FreshnessStamp verifiedAt={st.verifiedAt} now={now} prefix="Recorded" practiceMode={state.demoPractice} />}
                {st.lastKnown && <p>Last confirmed state: {PHYSICAL_LABEL[st.lastKnown]} (no longer current)</p>}
                {st.reason && <p>{st.reason}</p>}
              </div>
              <div className="state-box">
                <span className="label">Booking state</span>
                {activeOnSeat ? (
                  <>
                    <BookingPill state={activeOnSeat.state} id={activeOnSeat.sessionId === sessionId ? activeOnSeat.id : null} />
                    <p>{activeOnSeat.sessionId === sessionId ? 'This is your booking.' : 'Another student session has an active booking on this seat. A held seat is never shown as free.'}</p>
                  </>
                ) : (
                  <>
                    <span className="booking-pill">No active booking</span>
                    <p>No reservation record is holding this seat right now.</p>
                  </>
                )}
              </div>
            </div>
            {isPilot ? (
              <div className="rule-box">
                <strong>Reservation rules for this seat</strong>
                <ul>
                  <li>Only a verified AVAILABLE seat within the {area.id} cap can be held: {heldAdvanceCount(state, area.id)} of {area.holdCap} advance holds in use.</li>
                  <li>{state.demoPractice ? "Demo: scan the shared QR within 30 seconds after reserving. The booking expires if not checked in." : `Check in at this seat within ${POLICY.arrivalGraceMs.display} of your start time.`}</li>
                  <li>Session: {POLICY.maxSessionMs.display.toLowerCase()}. Reminders {POLICY.remindersBeforeEndMs.display}.</li>
                  <li>One active booking per student session. Expiry or checkout never marks the seat AVAILABLE by itself.</li>
                </ul>
                <div className="row" style={{ marginTop: 12 }}>
                  <ProvenanceBadge provenance="REPORT_PROPOSED" />
                  <Link to="/rules" className="small">All rules and their sources</Link>
                </div>
              </div>
            ) : (
              <Notice tone="warn" title={seat.phase === PHASE.EXCLUDED ? 'Service computer – not a student seat.' : 'Phase 2 area – not reservable in Phase 1.'}>
                {seat.phase === PHASE.EXCLUDED ? 'Service computers are excluded from the student seat count (Table 6.7).' : 'Phase 2 positions are status display and walk-in only until the pilot gate is passed (Table 6.8). There is no QR advance hold.'}
              </Notice>
            )}
          </section>
        </div>

        <aside className="sticky-col stack">
          {isPilot && (
            <section className="card card-pad" aria-labelledby="reserve-title">
              <h2 id="reserve-title" className="card-title" style={{ marginBottom: 14 }}><CalendarClock size={20} style={{ display: 'inline', verticalAlign: '-3px', marginRight: 8 }} aria-hidden="true" />Reserve this seat</h2>
              <StudentGate purpose="reserve">
                <div className="stack">
                  <div className="field">
                    <label htmlFor="start">Start time</label>
                    <input
                      id="start"
                      type="time"
                      step="60"
                      className="input"
                      value={selectedClock}
                      onChange={(e) => setStartChoice(e.target.value)}
                      disabled={!state.demoPractice && !options.length}
                      aria-describedby="start-help"
                    />
                    <span className="hint" id="start-help">{state.demoPractice ? "Choose any HH:mm in WIB (00:00-23:59). No fixed 15-minute steps or 60-minute limit. A time already passed today means its next occurrence. Scan the shared demo QR within 30 seconds after booking or this demo reservation expires." : "Choose any minute up to 60 minutes ahead before library closing. The 15-minute arrival grace begins at the reserved time."}</span>
                  </div>
                  {dry && !dry.ok && (
                    <div className="blocked-reason" role="status">
                      <Notice tone={dry.code === 'SESSION_HAS_ACTIVE_BOOKING' ? 'info' : 'warn'} title="Reservation not possible.">{dry.message}</Notice>
                      {dry.code === 'SESSION_HAS_ACTIVE_BOOKING' && <Link to="/my-booking" className="btn btn-outline btn-sm">Open My Booking</Link>}
                      <Alternatives ids={dry.alternatives} />
                      <Alternatives ids={dry.walkInAlternatives} title={`Positions still open for walk-in check-in on arrival (${dry.walkInCount ?? 0})`} />
                    </div>
                  )}
                  <button type="button" className="btn btn-primary btn-lg btn-block" onClick={doReserve} disabled={busy || !dry?.ok}>
                    {busy ? 'Reserving…' : 'Reserve this seat'}
                  </button>
                </div>
              </StudentGate>
            </section>
          )}
          <div className="card card-pad-sm stack" style={{ gap: 10 }}>
            <Link to={`/find?area=${area.phase === PHASE.ONE ? area.id : ''}`} className="btn btn-outline btn-block">Choose another seat</Link>
            {isPilot && <Link to={`/report/${seat.seatId}`} className="btn btn-danger btn-block"><Flag aria-hidden="true" />Report a problem</Link>}
            <p className="tiny muted" style={{ margin: 0 }}>Seat looks taken or blocked? Report it: the seat becomes UNKNOWN and waits for staff verification.</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
