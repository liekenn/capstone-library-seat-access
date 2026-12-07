import { value } from '../config/policy.js';
import { PHASE } from '../data/areas.js';
import { seatById, seatsInArea } from '../data/registry.js';
import { ACTIVE_BOOKING_STATES, BOOKING, PHYSICAL, PHYSICAL_ORDER } from './constants.js';
import { isOpen } from './time.js';

export const activeBookingForSeat = (state, seatId) =>
  state.bookings.find((b) => b.seatId === seatId && ACTIVE_BOOKING_STATES.includes(b.state)) ?? null;

export const activeBookingForSession = (state, sessionId) =>
  state.bookings.find((b) => b.sessionId === sessionId && ACTIVE_BOOKING_STATES.includes(b.state)) ?? null;

export const openIncidentForSeat = (state, seatId) =>
  state.incidents.find((i) => i.seatId === seatId && i.status === 'PENDING_STAFF_VERIFICATION') ?? null;

/**
 * Physical status shown to students. Fail-closed: anything missing, stale, disputed,
 * reported or ambiguous is UNKNOWN (Section 6.1.2, Table 6.9 S1, Section 7.1.1).
 */
export function effectiveStatus(state, seatId, now) {
  const seat = seatById(seatId);
  if (!seat) return null;
  const base = { seatId, verifiedAt: null, ageMs: null, stale: false, lastKnown: null, reason: null };

  if (seat.phase !== PHASE.ONE) {
    return { ...base, status: PHYSICAL.UNKNOWN, evidence: 'NOT_IN_PILOT', reason: 'Outside the Phase 1 pilot. Status display and walk-in only; no QR claims.' };
  }

  const active = activeBookingForSeat(state, seatId);
  if (active?.state === BOOKING.HELD) {
    return { ...base, status: PHYSICAL.HELD, evidence: 'BOOKING_RECORD', verifiedAt: active.createdAt, ageMs: now - active.createdAt, bookingId: active.id };
  }
  if (active?.state === BOOKING.CHECKED_IN) {
    if (now >= active.sessionEnd) {
      return { ...base, status: PHYSICAL.UNKNOWN, evidence: 'USER_CHECKIN_SIGNAL', verifiedAt: active.checkedInAt, ageMs: now - active.checkedInAt, bookingId: active.id, reason: 'Session time ended without checkout. Physical state unverified; not offered.' };
    }
    return { ...base, status: PHYSICAL.OCCUPIED, evidence: 'USER_CHECKIN_SIGNAL', verifiedAt: active.checkedInAt, ageMs: now - active.checkedInAt, bookingId: active.id };
  }

  const rec = state.seats[seatId];
  if (!rec || rec.verifiedAt == null) {
    return { ...base, status: PHYSICAL.UNKNOWN, evidence: rec?.evidence ?? 'NOT_VERIFIED', reason: rec?.reason ?? 'No verification recorded yet.' };
  }
  const ageMs = now - rec.verifiedAt;
  const withRec = { ...base, verifiedAt: rec.verifiedAt, ageMs, evidence: rec.evidence, incidentId: rec.incidentId ?? null };

  if (rec.status === PHYSICAL.UNKNOWN) {
    return { ...withRec, status: PHYSICAL.UNKNOWN, reason: rec.reason };
  }
  if (!isOpen(now, state.calendar, state.demoPractice)) {
    return { ...withRec, status: PHYSICAL.UNKNOWN, evidence: 'CLOSING_RESET', lastKnown: rec.status, reason: 'The library is closed. All statuses reset to UNKNOWN until the next opening check (Table 6.10).' };
  }
  if (state.outage) {
    return { ...withRec, status: PHYSICAL.UNKNOWN, stale: true, lastKnown: rec.status, reason: 'Simulated service outage: last confirmed state is shown as stale and nothing is offered.' };
  }
  if (!state.demoPractice && ageMs > value('freshnessLimitMs')) {
    return { ...withRec, status: PHYSICAL.UNKNOWN, stale: true, lastKnown: rec.status, reason: 'Last verification is older than the freshness limit, so the status is treated as UNKNOWN.' };
  }
  return { ...withRec, status: rec.status };
}

export const isOfferable = (state, seatId, now) =>
  effectiveStatus(state, seatId, now)?.status === PHYSICAL.AVAILABLE && !openIncidentForSeat(state, seatId);

/** Mutually exclusive counts for an area (Section 6.2.1), plus freshness info. */
export function areaSummary(state, areaId, now) {
  const counts = Object.fromEntries(PHYSICAL_ORDER.map((s) => [s, 0]));
  let newest = null;
  let oldest = null;
  for (const seat of seatsInArea(areaId)) {
    const st = effectiveStatus(state, seat.seatId, now);
    counts[st.status] += 1;
    if (st.verifiedAt != null && st.status !== PHYSICAL.UNKNOWN) {
      newest = newest == null ? st.verifiedAt : Math.max(newest, st.verifiedAt);
      oldest = oldest == null ? st.verifiedAt : Math.min(oldest, st.verifiedAt);
    }
  }
  return { areaId, counts, newestVerifiedAt: newest, oldestVerifiedAt: oldest };
}

export const heldAdvanceCount = (state, areaId) =>
  state.bookings.filter((b) => b.areaId === areaId && b.kind === 'ADVANCE' && b.state === BOOKING.HELD).length;
