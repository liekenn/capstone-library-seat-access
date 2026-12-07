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
describe('30-second check-in expiry in academic Practice Mode only', () => {
  it('starts the 30 seconds at reservation creation, even for a future selected HH:mm', () => {
    const state = ready(true);
    const held = reserve(state, { sessionId: state.students.A.sessionId, seatId: seat, startAt: now + 8 * 60 * 60_000 }, now);
    expect(held.ok).toBe(true);
    expect(held.booking.graceDeadline - held.booking.createdAt).toBe(30_000);
    expect(held.booking.graceDeadline).toBeLessThan(held.booking.startAt);
    const after = tick(held.state, now + 30_001);
    expect(after.state.bookings[0].state).toBe(BOOKING.EXPIRED);
    expect(after.state.seats[seat].status).toBe('UNKNOWN');
  });
  it('allows the owner to check in before 30 seconds but refuses a later attempt', () => {
    const state = ready(true);
    const held = reserve(state, { sessionId: state.students.A.sessionId, seatId: seat, startAt: now + 8 * 60 * 60_000 }, now);
    expect(held.ok).toBe(true);
    const ok = checkIn(held.state, { sessionId: state.students.A.sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: '30s-good' }, now + 10_000);
    expect(ok.ok).toBe(true);
    expect(ok.booking.state).toBe(BOOKING.CHECKED_IN);
    expect(tick(ok.state, now + 31_000).state.bookings[0].state).toBe(BOOKING.CHECKED_IN);
    const late = checkIn(held.state, { sessionId: state.students.A.sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: '30s-late' }, now + 31_000);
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
