import { describe, it, expect } from 'vitest';
import { createInitialState, reserve, checkIn, tick } from '../../src/domain/engine.js';
import { SHARED_DEMO_QR_TOKEN } from '../../src/services/qrToken.js';
import { BOOKING } from '../../src/domain/constants.js';

const now = Date.UTC(2026, 11, 7, 3, 0); // 10:00 Monday WIB.
const seat = 'ML-PC-03';
function ready(practice) {
  const state = createInitialState(now);
  state.demoPractice = practice;
  state.seats[seat] = { status: 'AVAILABLE', verifiedAt: now, evidence: 'SIMULATED_FIXTURE' };
  return state;
}
describe('15-minute arrival grace in Practice Mode and normal mode', () => {
  it('sets the deadline 15 minutes after a future reserved start', () => {
    const state = ready(true);
    const held = reserve(state, { sessionId: state.students.A.sessionId, seatId: seat, startAt: now + 20 * 60_000 }, now);
    expect(held.ok).toBe(true);
    expect(held.booking.graceDeadline - held.booking.startAt).toBe(15 * 60_000);
    expect(held.booking.graceDeadline - held.booking.createdAt).toBe(35 * 60_000);
    expect(tick(held.state, held.booking.graceDeadline - 1).state.bookings[0].state).toBe(BOOKING.HELD);
    const after = tick(held.state, held.booking.graceDeadline + 1);
    expect(after.state.bookings[0].state).toBe(BOOKING.EXPIRED);
    expect(after.state.seats[seat].status).toBe('UNKNOWN');
  });
  it('allows early owner check-in but refuses an attempt after the 15-minute grace', () => {
    const state = ready(true);
    const held = reserve(state, { sessionId: state.students.A.sessionId, seatId: seat, startAt: now + 20 * 60_000 }, now);
    expect(held.ok).toBe(true);
    const ok = checkIn(held.state, { sessionId: state.students.A.sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: 'grace-good' }, now + 10_000);
    expect(ok.ok).toBe(true);
    expect(ok.booking.state).toBe(BOOKING.CHECKED_IN);
    expect(tick(ok.state, held.booking.graceDeadline + 1).state.bookings[0].state).toBe(BOOKING.CHECKED_IN);
    const late = checkIn(held.state, { sessionId: state.students.A.sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: 'grace-late' }, held.booking.graceDeadline + 1);
    expect(late.ok).toBe(false);
    expect(late.code).toBe('GRACE_EXPIRED');
  });
  it('keeps the proposed normal grace at 15 minutes outside Practice Mode', () => {
    const state = ready(false);
    const held = reserve(state, { sessionId: state.students.A.sessionId, seatId: seat, startAt: now }, now);
    expect(held.ok).toBe(true);
    expect(held.booking.graceDeadline - held.booking.startAt).toBe(15 * 60_000);
  });
});
