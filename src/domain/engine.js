import { value } from '../config/policy.js';
import { SHARED_DEMO_QR_TOKEN } from '../services/qrToken.js';
import { areaById, PHASE } from '../data/areas.js';
import { PHASE1_SEATS, seatById, seatByToken } from '../data/registry.js';
import { buildFixture } from '../data/demoFixture.js';
import { BOOKING, PHYSICAL, REPORT_REASONS } from './constants.js';
import { transition } from './bookingMachine.js';
import {
  activeBookingForSeat, activeBookingForSession, effectiveStatus, heldAdvanceCount, isOfferable,
} from './seatStatus.js';
import { closingAt, formatTime, isOpen, MINUTE } from './time.js';

/**
 * Reservation engine for the LOCAL DEMO. Every function is pure:
 *   (state, input, now) → { ok, code, message, state, ...extra }
 * `now` is passed in so tests and the Demo Toolkit can use an adjustable clock (Section 7.1.2).
 * The browser store wraps calls in a tab lock; that is NOT multi-user atomicity.
 */

export const DEMO_STUDENTS = ['A', 'B', 'C'];

const randomId = () =>
  (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

export function createInitialState(now, { newId = randomId } = {}) {
  return {
    schemaVersion: 1,
    createdAt: now,
    calendar: 'term',
    outage: false,
    seats: buildFixture(now),
    fixtureLoadedAt: now,
    bookings: [],
    incidents: [],
    notifications: [],
    remindersFired: {},
    usedRequestIds: [],
    audit: [],
    counters: { booking: 400, incident: 0 },
    students: Object.fromEntries(DEMO_STUDENTS.map((k) => [k, { label: `Demo Student ${k}`, sessionId: newId() }])),
  };
}

// ---------- helpers ----------

const clone = (s) => structuredClone(s);

function log(state, now, type, detail) {
  state.audit.push({ at: now, type, ...detail });
  if (state.audit.length > 400) state.audit.splice(0, state.audit.length - 400);
}

const fail = (state, code, message, extra = {}) => ({ ok: false, code, message, state, ...extra });
const studentLabelFor = (state, sessionId) =>
  Object.values(state.students).find((s) => s.sessionId === sessionId)?.label ?? 'Unknown session';
const isKnownSession = (state, sessionId) =>
  Boolean(sessionId) && Object.values(state.students).some((s) => s.sessionId === sessionId);

function sessionEndFor(now, calendar, practiceMode = false) {
  const end = now + value('maxSessionMs');
  return value('sessionEndCappedAtClosing') ? Math.min(end, closingAt(now, calendar, practiceMode)) : end;
}

function setSeatUnknown(state, seatId, now, evidence, reason, extra = {}) {
  state.seats[seatId] = { status: PHYSICAL.UNKNOWN, verifiedAt: now, evidence, reason, ...extra };
}

/** Same-type alternatives that can be offered right now (Concept 1 alternatives, not a queue). */
export function findAlternatives(state, seatType, now, { excludeSeatId = null, respectCap = true, limit = 6 } = {}) {
  const out = [];
  for (const seat of PHASE1_SEATS) {
    if (seat.seatType !== seatType || seat.seatId === excludeSeatId) continue;
    if (!isOfferable(state, seat.seatId, now)) continue;
    if (respectCap && heldAdvanceCount(state, seat.areaId) >= areaById(seat.areaId).holdCap) continue;
    out.push(seat.seatId);
    if (out.length >= limit) break;
  }
  return out;
}

/** Positions that a walk-in could still claim on arrival (not held, verified AVAILABLE). */
export const walkInAvailable = (state, areaId, now) =>
  PHASE1_SEATS.filter((s) => s.areaId === areaId && isOfferable(state, s.seatId, now)).map((s) => s.seatId);

/** Start-time options for the reservation form. */
export function startOptions(now, calendar = 'term', practiceMode = false) {
  if (!isOpen(now, calendar, practiceMode)) return [];
  const step = value('startStepMs');
  const close = closingAt(now, calendar, practiceMode);
  const opts = [{ value: now, label: `Now (${formatTime(now)})` }];
  const firstStep = Math.ceil((now + 1) / step) * step;
  for (let t = firstStep; t <= now + value('bookingHorizonMs') && t < close; t += step) {
    opts.push({ value: t, label: formatTime(t) });
  }
  return opts;
}

// ---------- reservation ----------

export function reserve(prev, { sessionId, seatId, startAt }, now) {
  const state = clone(prev);
  const seat = seatById(seatId);
  const start = startAt ?? now;

  if (state.outage) return fail(prev, 'OUTAGE', 'The service is unavailable (simulated outage). No reservation was made; please use the desk route.');
  if (!isKnownSession(state, sessionId)) return fail(prev, 'NO_SESSION', 'Choose a demo student session before reserving.');
  if (!seat) return fail(prev, 'UNKNOWN_SEAT', `Seat ${seatId} is not in the registry.`);
  if (seat.phase !== PHASE.ONE) {
    return fail(prev, 'NOT_IN_PILOT', seat.phase === PHASE.EXCLUDED
      ? `${seatId} is a service computer and is not a student seat.`
      : `${seatId} is in a Phase 2 area. Phase 2 positions are status display and walk-in only; QR advance holds are not available.`);
  }
  if (!isOpen(now, state.calendar, state.demoPractice)) return fail(prev, 'CLOSED', 'The library is closed now, so no hold can be placed.');
  // Practice: every HH:mm clock value is eligible (its next occurrence is <24 h away).
  // Outside Practice Mode retain the report's usual one-hour horizon and closing rule.
  const startOutOfRange = state.demoPractice
    ? start < now - MINUTE || start > now + 24 * 60 * MINUTE
    : start < now - MINUTE || start > now + value('bookingHorizonMs') || start >= closingAt(now, state.calendar, state.demoPractice);
  if (startOutOfRange) {
    return fail(prev, 'START_OUT_OF_RANGE', state.demoPractice
      ? 'Choose any valid time from 00:00 to 23:59 WIB; earlier times roll over to the next day.'
      : 'Choose a start time between now and the booking horizon, before closing time.');
  }

  const mine = activeBookingForSession(state, sessionId);
  if (mine) {
    return fail(prev, 'SESSION_HAS_ACTIVE_BOOKING', `You already have an active booking (${mine.id}, ${mine.seatId}). One active booking per student session.`, { existingBookingId: mine.id });
  }
  const alternatives = () => findAlternatives(state, seat.seatType, now, { excludeSeatId: seatId });

  if (activeBookingForSeat(state, seatId)) {
    log(state, now, 'RESERVE_REFUSED_CONFLICT', { seatId });
    return fail(state, 'SEAT_ALREADY_HELD', `${seatId} already has an active booking. No duplicate hold is created.`, { alternatives: alternatives() });
  }
  const st = effectiveStatus(state, seatId, now);
  if (st.status !== PHYSICAL.AVAILABLE || !isOfferable(state, seatId, now)) {
    return fail(prev, 'NOT_AVAILABLE', `${seatId} cannot be reserved: status is ${st.status}${st.reason ? ` – ${st.reason}` : ''}.`, { alternatives: alternatives() });
  }
  const area = areaById(seat.areaId);
  const held = heldAdvanceCount(state, area.id);
  if (held >= area.holdCap) {
    const walkIns = walkInAvailable(state, area.id, now);
    log(state, now, 'RESERVE_REFUSED_CAP', { seatId, areaId: area.id, held });
    return fail(state, 'CAP_REACHED', `The advance-hold cap for ${area.id} is reached (${held} of ${area.holdCap}). The remaining positions are kept for walk-in check-in on arrival.`, { walkInAlternatives: walkIns.slice(0, 6), walkInCount: walkIns.length });
  }

  state.counters.booking += 1;
  const id = `BK-${String(state.counters.booking).padStart(4, '0')}`;
  let booking = {
    id, seatId, areaId: seat.areaId, seatType: seat.seatType,
    sessionId, studentLabel: studentLabelFor(state, sessionId), kind: 'ADVANCE',
    state: BOOKING.REQUESTED, createdAt: now, startAt: start,
    // Demo check-in: 30 seconds from the time of reservation, regardless of chosen HH:mm start.
    // Outside Practice Mode, use the 15-minute report-based arrival grace from the start time.
    graceDeadline: state.demoPractice ? now + 30_000 : start + value('arrivalGraceMs'),
    checkedInAt: null, sessionEnd: null, endedAt: null, checkinMethod: null,
    flags: [], renewal: null,
    history: [{ from: null, to: BOOKING.REQUESTED, at: now, note: 'Reservation requested' }],
  };
  booking = transition(booking, BOOKING.HELD, now, 'Seat eligible, recently verified, within area cap');
  state.bookings.push(booking);
  log(state, now, 'BOOKING_HELD', { bookingId: id, seatId, areaId: area.id });
  return { ok: true, code: 'HELD', message: `${seatId} is held for you. Booking ${id}.`, state, booking };
}

export function cancel(prev, { sessionId, bookingId }, now) {
  const state = clone(prev);
  const idx = state.bookings.findIndex((b) => b.id === bookingId);
  const b = state.bookings[idx];
  if (!b) return fail(prev, 'NOT_FOUND', 'Booking not found.');
  if (b.sessionId !== sessionId) return fail(prev, 'NOT_OWNER', 'This booking belongs to another session.');
  if (b.state !== BOOKING.HELD) return fail(prev, 'NOT_HELD', `Only a HELD booking can be cancelled (this one is ${b.state}).`);
  if (state.outage) return fail(prev, 'OUTAGE', 'The service is unavailable (simulated outage). Nothing was changed.');
  state.bookings[idx] = { ...transition(b, BOOKING.CANCELLED, now, 'Cancelled by student'), endedAt: now };
  setSeatUnknown(state, b.seatId, now, 'HOLD_CANCELLED_UNVERIFIED', 'The hold was cancelled. The seat is not offered again until its physical state is verified.');
  log(state, now, 'BOOKING_CANCELLED', { bookingId: b.id, seatId: b.seatId });
  return { ok: true, code: 'CANCELLED', message: `Booking ${b.id} was cancelled.`, state, booking: state.bookings[idx] };
}

// ---------- check-in ----------

/**
 * On-site check-in (Table 6.1; Section 6.5.1). Accepts:
 *  - method QR_CAMERA / QR_LINK / QR_DEMO with an opaque `token`, or
 *  - method MANUAL with `seatNumber` (report S3 fallback; only for the student's own HELD booking).
 * `requestId` must be unique per attempt; a reused request is rejected as a replay.
 */
export function checkIn(prev, { sessionId, token, seatNumber, method, requestId }, now) {
  const state = clone(prev);
  if (state.outage) return fail(prev, 'OUTAGE', 'The service is unavailable (simulated outage). No check-in was recorded and nothing changed; please use the desk route.');
  if (!requestId) return fail(prev, 'NO_REQUEST_ID', 'Missing request identifier.');
  if (state.usedRequestIds.includes(requestId)) {
    log(state, now, 'CHECKIN_REPLAY_REJECTED', { requestId });
    return fail(state, 'REPLAYED_REQUEST', 'This check-in request was already used. Replayed requests are rejected.');
  }
  state.usedRequestIds.push(requestId);
  if (state.usedRequestIds.length > 500) state.usedRequestIds.splice(0, state.usedRequestIds.length - 500);

  let seat;
  if (method === 'MANUAL') {
    const id = String(seatNumber ?? '').trim().toUpperCase();
    seat = seatById(id);
    if (!seat || seat.phase !== PHASE.ONE) return fail(state, 'UNKNOWN_SEAT', `"${id || '(empty)'}" is not a Phase 1 seat number.`);
  } else {
    // Shared QR is only a controlled demo shortcut; it DOES NOT verify the physical chair.
    // Resolve it to the signed-in user's own HELD booking, never to an arbitrary seat.
    if (String(token ?? '').trim() === SHARED_DEMO_QR_TOKEN) {
      const ownBooking = activeBookingForSession(state, sessionId);
      if (ownBooking?.state !== BOOKING.HELD && ownBooking?.state !== BOOKING.CHECKED_IN) {
        return fail(state, 'DEMO_BOOKING_REQUIRED', 'Reserve a seat before scanning the shared demo QR. Walk-in check-in requires a seat-specific QR.');
      }
      seat = seatById(ownBooking.seatId);
    } else {
      seat = seatByToken(String(token ?? '').trim());
    }
    if (!seat) {
      log(state, now, 'CHECKIN_INVALID_TOKEN', { method });
      return fail(state, 'INVALID_TOKEN', 'This QR code is not a recognised seat label for the Phase 1 pilot.');
    }
  }
  if (!isKnownSession(state, sessionId)) return fail(state, 'NO_SESSION', 'Choose a demo student session before checking in.');

  const mine = activeBookingForSession(state, sessionId);
  if (mine?.state === BOOKING.CHECKED_IN) {
    if (mine.seatId === seat.seatId) {
      return fail(state, 'ALREADY_CHECKED_IN', `You are already checked in at ${seat.seatId}. Scan again from My Session to check out.`, { bookingId: mine.id });
    }
    return fail(state, 'IN_ANOTHER_SESSION', `You are checked in at ${mine.seatId}. Check out there first.`);
  }

  if (mine?.state === BOOKING.HELD) {
    const idx = state.bookings.findIndex((b) => b.id === mine.id);
    if (mine.seatId !== seat.seatId) {
      state.bookings[idx] = { ...mine, flags: [...mine.flags, { type: 'WRONG_SEAT_SCAN', at: now, scannedSeatId: seat.seatId, method }] };
      log(state, now, 'CHECKIN_WRONG_SEAT', { bookingId: mine.id, heldSeat: mine.seatId, scannedSeat: seat.seatId });
      return fail(state, 'WRONG_SEAT', `Wrong seat. Your booking ${mine.id} is for ${mine.seatId}, but you scanned ${seat.seatId}. Your hold is unchanged.`, { bookingId: mine.id });
    }
    if (now < mine.startAt - (state.demoPractice ? 24 * 60 * MINUTE : value('earlyCheckInMs'))) {
      return fail(state, 'TOO_EARLY', `Check-in opens at ${formatTime(mine.startAt)} (your reserved start time).`, { bookingId: mine.id });
    }
    if (now >= mine.graceDeadline) {
      return fail(state, 'GRACE_EXPIRED', `The check-in deadline (${formatTime(mine.graceDeadline)}) has passed. The booking expires.`, { bookingId: mine.id });
    }
    const updated = transition(mine, BOOKING.CHECKED_IN, now, `Valid on-site check-in (${method})`);
    state.bookings[idx] = { ...updated, checkedInAt: now, sessionEnd: sessionEndFor(now, state.calendar, state.demoPractice), checkinMethod: method };
    log(state, now, 'CHECKED_IN', { bookingId: mine.id, seatId: seat.seatId, method });
    return { ok: true, code: 'CHECKED_IN', message: `Checked in at ${seat.seatId}.`, state, booking: state.bookings[idx] };
  }

  // No active booking for this session.
  const other = activeBookingForSeat(state, seat.seatId);
  if (other) {
    const idx = state.bookings.findIndex((b) => b.id === other.id);
    state.bookings[idx] = { ...other, flags: [...other.flags, { type: 'SCAN_BY_OTHER_SESSION', at: now, method }] };
    log(state, now, 'CHECKIN_WRONG_USER', { bookingId: other.id, seatId: seat.seatId });
    return fail(state, 'WRONG_USER', `${seat.seatId} is ${other.state === BOOKING.HELD ? 'held' : 'in use'} under another booking. Check-in refused.`);
  }
  if (method === 'MANUAL') {
    return fail(state, 'MANUAL_NEEDS_BOOKING', 'Seat-number entry is only a fallback for your own held booking. For walk-in check-in, scan the seat QR.');
  }
  if (!isOpen(now, state.calendar, state.demoPractice)) return fail(state, 'CLOSED', 'The library is closed now.');
  const st = effectiveStatus(state, seat.seatId, now);
  if (!isOfferable(state, seat.seatId, now)) {
    return fail(state, 'NOT_AVAILABLE', `Walk-in check-in refused: ${seat.seatId} is ${st.status}${st.reason ? ` – ${st.reason}` : ''}.`, {
      alternatives: findAlternatives(state, seat.seatType, now, { excludeSeatId: seat.seatId, respectCap: false }),
    });
  }

  state.counters.booking += 1;
  const id = `BK-${String(state.counters.booking).padStart(4, '0')}`;
  let booking = {
    id, seatId: seat.seatId, areaId: seat.areaId, seatType: seat.seatType,
    sessionId, studentLabel: studentLabelFor(state, sessionId), kind: 'WALK_IN',
    state: BOOKING.REQUESTED, createdAt: now, startAt: now, graceDeadline: null,
    checkedInAt: null, sessionEnd: null, endedAt: null, checkinMethod: method,
    flags: [], renewal: null,
    history: [{ from: null, to: BOOKING.REQUESTED, at: now, note: 'Walk-in scan at seat' }],
  };
  booking = transition(booking, BOOKING.CHECKED_IN, now, 'Walk-in check-in (no advance hold)');
  booking = { ...booking, checkedInAt: now, sessionEnd: sessionEndFor(now, state.calendar, state.demoPractice) };
  state.bookings.push(booking);
  log(state, now, 'WALK_IN_CHECKED_IN', { bookingId: id, seatId: seat.seatId });
  return { ok: true, code: 'WALK_IN_CHECKED_IN', message: `Walk-in check-in at ${seat.seatId}.`, state, booking };
}

// ---------- session ----------

export function checkout(prev, { sessionId, bookingId, method = 'SESSION_CONTROL' }, now) {
  const state = clone(prev);
  const idx = state.bookings.findIndex((b) => b.id === bookingId);
  const b = state.bookings[idx];
  if (!b) return fail(prev, 'NOT_FOUND', 'Booking not found.');
  if (b.sessionId !== sessionId) return fail(prev, 'NOT_OWNER', 'This booking belongs to another session.');
  if (b.state !== BOOKING.CHECKED_IN) return fail(prev, 'NOT_CHECKED_IN', `Only a checked-in booking can be checked out (this one is ${b.state}).`);
  if (state.outage) return fail(prev, 'OUTAGE', 'The service is unavailable (simulated outage). Your session is unchanged; please check out at the desk.');
  state.bookings[idx] = { ...transition(b, BOOKING.CHECKED_OUT, now, `Checked out (${method})`), endedAt: now };
  setSeatUnknown(state, b.seatId, now, 'CHECKOUT_AWAITING_VERIFICATION', 'Checked out. Checkout does not prove the seat is empty; it stays UNKNOWN until verified.');
  log(state, now, 'CHECKED_OUT', { bookingId: b.id, seatId: b.seatId, method });
  return { ok: true, code: 'CHECKED_OUT', message: `Checked out of ${b.seatId}.`, state, booking: state.bookings[idx] };
}

/** Renewal stays PENDING: the priority rule is not approved (T09). The session is never extended here. */
export function requestRenewal(prev, { sessionId, bookingId }, now) {
  const state = clone(prev);
  const idx = state.bookings.findIndex((b) => b.id === bookingId);
  const b = state.bookings[idx];
  if (!b) return fail(prev, 'NOT_FOUND', 'Booking not found.');
  if (b.sessionId !== sessionId) return fail(prev, 'NOT_OWNER', 'This booking belongs to another session.');
  if (b.state !== BOOKING.CHECKED_IN) return fail(prev, 'NOT_CHECKED_IN', 'Renewal can only be requested during an active session.');
  if (b.renewal?.status === 'PENDING_AUTHORIZATION') return fail(prev, 'ALREADY_PENDING', 'A renewal request is already pending.');
  state.bookings[idx] = { ...b, renewal: { status: 'PENDING_AUTHORIZATION', requestedAt: now } };
  log(state, now, 'RENEWAL_REQUESTED', { bookingId: b.id });
  return { ok: true, code: 'RENEWAL_PENDING', message: 'Renewal request recorded as PENDING. Your session end time has not changed.', state, booking: state.bookings[idx] };
}

// ---------- report a problem (S4) ----------

export function reportProblem(prev, { sessionId, seatId, reason, note = '' }, now) {
  const state = clone(prev);
  const seat = seatById(seatId);
  if (!isKnownSession(state, sessionId)) return fail(prev, 'NO_SESSION', 'Choose a demo student session before reporting.');
  if (!seat || seat.phase !== PHASE.ONE) return fail(prev, 'UNKNOWN_SEAT', 'Reports in this prototype cover Phase 1 seats only.');
  if (!REPORT_REASONS[reason]) return fail(prev, 'NO_REASON', 'Select a reason.');

  state.counters.incident += 1;
  const incidentId = `INC-${String(state.counters.incident).padStart(4, '0')}`;
  const mine = activeBookingForSession(state, sessionId);
  let disputedBookingId = null;
  if (mine && mine.seatId === seatId && REPORT_REASONS[reason].disputes) {
    const idx = state.bookings.findIndex((b) => b.id === mine.id);
    state.bookings[idx] = { ...transition(mine, BOOKING.DISPUTED, now, `Student report ${incidentId}: ${reason}`), endedAt: now };
    disputedBookingId = mine.id;
  }
  state.incidents.push({
    id: incidentId, seatId, areaId: seat.areaId, reason, note: String(note).slice(0, 280),
    createdAt: now, reporterSessionId: sessionId, bookingId: disputedBookingId ?? (mine?.seatId === seatId ? mine.id : null),
    status: 'PENDING_STAFF_VERIFICATION',
  });
  setSeatUnknown(state, seatId, now, 'STUDENT_REPORT_PENDING', `Problem reported (${incidentId}). Not offered until staff verify it.`, { incidentId });
  log(state, now, 'INCIDENT_OPENED', { incidentId, seatId, reason, disputedBookingId });
  const alternatives = findAlternatives(state, seat.seatType, now, { excludeSeatId: seatId });
  return {
    ok: true, code: 'INCIDENT_PENDING', state, incidentId, disputedBookingId, alternatives,
    message: `Report ${incidentId} sent. ${seatId} is now UNKNOWN and will not be offered. Pending staff verification.`,
  };
}

// ---------- time-driven processing ----------

export function reminderSchedule(booking) {
  if (booking.state !== BOOKING.CHECKED_IN || booking.sessionEnd == null) return [];
  const end = booking.sessionEnd;
  return value('remindersBeforeEndMs')
    .map((ms) => ({ key: `T-${ms / MINUTE}`, at: end - ms, text: `${ms / MINUTE} minutes left in your session at ${booking.seatId}. Do not forget to check out.` }))
    .filter((r) => r.at > booking.checkedInAt)
    .concat([{ key: 'END', at: end, text: `Your session at ${booking.seatId} has reached its end time. Please check out.` }]);
}

export function dueReminders(booking, now, fired = []) {
  if (booking.state !== BOOKING.CHECKED_IN) return [];
  const list = reminderSchedule(booking);
  const repeat = value('repeatAfterExpiryMs');
  for (let k = 1, at = booking.sessionEnd + repeat; at <= now; k += 1, at += repeat) {
    list.push({ key: `AFTER+${(k * repeat) / MINUTE}`, at, text: `Your session at ${booking.seatId} is still open ${(k * repeat) / MINUTE} minutes after its end. Please check out.` });
  }
  return list.filter((r) => r.at <= now && !fired.includes(r.key));
}

/** Applies expiry, closing-time rules and reminders. Returns { state, events }. */
export function tick(prev, now) {
  let changed = false;
  const state = clone(prev);
  const events = [];

  state.bookings = state.bookings.map((b) => {
    if (b.state === BOOKING.HELD && now >= b.graceDeadline) {
      changed = true;
      setSeatUnknown(state, b.seatId, now, 'BOOKING_EXPIRED_UNVERIFIED', 'The hold expired without check-in. Expiry does not prove the seat is empty; not offered until verified.');
      log(state, now, 'BOOKING_EXPIRED', { bookingId: b.id, seatId: b.seatId });
      events.push({ type: 'EXPIRED', bookingId: b.id, sessionId: b.sessionId, text: `Booking ${b.id} for ${b.seatId} expired: no check-in by ${formatTime(b.graceDeadline)}.` });
      return { ...transition(b, BOOKING.EXPIRED, now, 'No check-in within the arrival grace'), endedAt: now };
    }
    return b;
  });

  state.bookings = state.bookings.map((b) => {
    const close = closingAt(b.createdAt, state.calendar, state.demoPractice);
    if (now < close) return b;
    if (b.state === BOOKING.HELD) {
      changed = true;
      setSeatUnknown(state, b.seatId, now, 'CLOSING_RESET', 'Reset at closing time.');
      events.push({ type: 'CLOSING', bookingId: b.id, sessionId: b.sessionId, text: `Booking ${b.id} was cancelled at closing time.` });
      return { ...transition(b, BOOKING.CANCELLED, now, 'HELD claims cancelled at closing (Table 6.10)'), endedAt: now };
    }
    if (b.state === BOOKING.CHECKED_IN) {
      changed = true;
      setSeatUnknown(state, b.seatId, now, 'CLOSING_RESET', 'Reset at closing time.');
      events.push({ type: 'CLOSING', bookingId: b.id, sessionId: b.sessionId, text: `Session ${b.id} was closed at closing time.` });
      return { ...transition(b, BOOKING.CHECKED_OUT, now, 'Session closed at library closing (Table 6.10)'), endedAt: now };
    }
    return b;
  });

  for (const b of state.bookings) {
    const fired = state.remindersFired[b.id] ?? [];
    const due = dueReminders(b, now, fired);
    if (due.length) {
      changed = true;
      state.remindersFired[b.id] = [...fired, ...due.map((d) => d.key)];
      for (const d of due) {
        const n = { id: `${b.id}:${d.key}`, bookingId: b.id, sessionId: b.sessionId, at: d.at, text: d.text, key: d.key };
        state.notifications.push(n);
        events.push({ type: 'REMINDER', ...n });
      }
      log(state, now, 'REMINDERS_ISSUED', { bookingId: b.id, keys: due.map((d) => d.key) });
    }
  }
  if (state.notifications.length > 200) state.notifications.splice(0, state.notifications.length - 200);
  return { state: changed ? state : prev, events };
}

// ---------- Demo Toolkit simulation operations (clearly labelled as simulated) ----------

/**
 * Simulated verification walk: refreshes the timestamps of records that came from the demo fixture.
 * It never resolves student reports, expiries or checkouts – those stay UNKNOWN (no faked staff action).
 */
export function simulateVerificationWalk(prev, now) {
  const state = clone(prev);
  const fresh = buildFixture(now);
  let refreshed = 0;
  for (const [seatId, rec] of Object.entries(state.seats)) {
    if (rec.evidence === 'SIMULATED_FIXTURE' || rec.evidence === 'NOT_VERIFIED') {
      state.seats[seatId] = fresh[seatId];
      refreshed += 1;
    }
  }
  state.fixtureLoadedAt = now;
  log(state, now, 'SIM_VERIFICATION_WALK', { refreshed });
  return { ok: true, state, refreshed };
}

export function setOutage(prev, on, now) {
  const state = clone(prev);
  state.outage = Boolean(on);
  log(state, now, on ? 'SIM_OUTAGE_START' : 'SIM_OUTAGE_END', {});
  return { ok: true, state };
}

export function setCalendar(prev, calendar, now) {
  const state = clone(prev);
  state.calendar = calendar === 'break' ? 'break' : 'term';
  log(state, now, 'SIM_CALENDAR', { calendar: state.calendar });
  return { ok: true, state };
}
