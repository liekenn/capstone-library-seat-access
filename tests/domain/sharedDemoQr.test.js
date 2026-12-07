import { describe, expect, it } from 'vitest';
import { checkIn, createInitialState, reserve } from '../../src/domain/engine.js';
import { SHARED_DEMO_QR_TOKEN } from '../../src/services/qrToken.js';

const NOW = Date.UTC(2026, 11, 7, 5, 30);
let uid = 0;
const create = () => {
  const state = createInitialState(NOW, { newId: () => `sess-${++uid}` });
  return { state, sessionId: state.students.A.sessionId, other: state.students.B.sessionId };
};

const seats = ['ML-IND-017', 'ML-PC-03', 'ML-CUB-C3-B', 'ML-G6-T1-2'];

describe('single shared academic QR for 4 different seating categories', () => {
  it.each(seats)('checks in own held seat %s without changing the seat association', (seatId) => {
    const { state, sessionId } = create();
    const r = reserve(state, { sessionId, seatId, startAt: NOW }, NOW);
    expect(r.ok).toBe(true);
    const done = checkIn(r.state, { sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: `req-${seatId}` }, NOW);
    expect(done.code).toBe('CHECKED_IN');
    expect(done.booking.seatId).toBe(seatId);
  });

  it('denies the same QR without an existing own HELD booking', () => {
    const { state, sessionId } = create();
    const res = checkIn(state, { sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_LINK', requestId: 'req-no-held' }, NOW);
    expect(res.code).toBe('DEMO_BOOKING_REQUIRED');
  });

  it('denies the wrong user, and preserves arrival-time window', () => {
    const { state, sessionId, other } = create();
    const held = reserve(state, { sessionId, seatId: 'ML-PC-03', startAt: NOW + 5 * 60_000 }, NOW);
    expect(held.ok).toBe(true);
    expect(checkIn(held.state, { sessionId: other, token: SHARED_DEMO_QR_TOKEN, method: 'QR_LINK', requestId: 'req-other-user' }, NOW).code).toBe('DEMO_BOOKING_REQUIRED');
    expect(checkIn(held.state, { sessionId, token: SHARED_DEMO_QR_TOKEN, method: 'QR_LINK', requestId: 'req-too-early' }, NOW).code).toBe('TOO_EARLY');
  });
});
