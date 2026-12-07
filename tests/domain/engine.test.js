import { describe, expect, it } from 'vitest';
import {
  cancel, checkIn, checkout, createInitialState, reminderSchedule, reportProblem, requestRenewal, reserve,
  simulateVerificationWalk, startOptions, tick,
} from '../../src/domain/engine.js';
import { transition } from '../../src/domain/bookingMachine.js';
import { effectiveStatus } from '../../src/domain/seatStatus.js';
import { parseLibraryClock, nextMinuteClock } from '../../src/domain/time.js';
import { seatById } from '../../src/data/registry.js';
import { BOOKING, PHYSICAL } from '../../src/domain/constants.js';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 7, 5, 30); // Monday 12:30 WIB
let k = 0;
const setup = () => {
  const s = createInitialState(T0, { newId: () => `sess-${(k += 1)}` });
  return { s, A: s.students.A.sessionId, B: s.students.B.sessionId };
};
const tok = (id) => seatById(id).qrToken;
let r = 0;
const rid = () => `r-${(r += 1)}`;

describe('booking state machine (Table 6.1)', () => {
  it('rejects illegal transitions', () => {
    const b = { id: 'x', state: BOOKING.EXPIRED, history: [] };
    expect(() => transition(b, BOOKING.CHECKED_IN, T0)).toThrow(/Illegal/);
    expect(() => transition({ ...b, state: BOOKING.CHECKED_OUT }, BOOKING.HELD, T0)).toThrow();
  });
  it('records REQUESTED → HELD history for an advance hold', () => {
    const { s, A } = setup();
    const res = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, T0);
    expect(res.booking.history.map((h) => h.to)).toEqual([BOOKING.REQUESTED, BOOKING.HELD]);
    expect(res.booking.id).toBe('BK-0401');
  });
});

describe('reservation guards', () => {
  it('refuses when the library is closed', () => {
    const { s, A } = setup();
    expect(reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, Date.UTC(2026, 11, 12, 5, 30)).code).toBe('CLOSED');
  });
  it('refuses a start time beyond the demo horizon', () => {
    const { s, A } = setup();
    expect(reserve(s, { sessionId: A, seatId: 'ML-PC-03', startAt: T0 + 61 * MIN }, T0).code).toBe('START_OUT_OF_RANGE');
  });
  it('treats a status older than the freshness limit as UNKNOWN and refuses it', () => {
    const { s, A } = setup();
    expect(effectiveStatus(s, 'ML-PC-03', T0 + 21 * MIN).status).toBe(PHYSICAL.UNKNOWN);
    expect(reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, T0 + 21 * MIN).code).toBe('NOT_AVAILABLE');
  });
  it('refuses unknown sessions (no anonymous bookings)', () => {
    const { s } = setup();
    expect(reserve(s, { sessionId: 'someone-else', seatId: 'ML-PC-03' }, T0).code).toBe('NO_SESSION');
  });
  it('offers start-time options only while open, with 1-minute precision', () => {
    const opts = startOptions(T0 + 2 * MIN);
    expect(opts[0].label).toMatch(/^Now/);
    expect(opts.length).toBe(61);
    expect(opts[1].label).toBe('12:33');
    expect(startOptions(Date.UTC(2026, 11, 12, 5, 30))).toEqual([]);
  });
  it('accepts a start time with arbitrary minute precision (not rounded to 15 minutes)', () => {
    const { s, A } = setup();
    const res = reserve(s, { sessionId: A, seatId: 'ML-PC-03', startAt: T0 + MIN }, T0);
    expect(res.ok).toBe(true);
    expect(res.booking.startAt).toBe(T0 + MIN);
    expect(res.booking.graceDeadline).toBe(T0 + 16 * MIN);
  });
});

describe('check-in rules', () => {
  it('refuses check-in before a future start time and accepts it inside the window', () => {
    const { s, A } = setup();
    let st = reserve(s, { sessionId: A, seatId: 'ML-PC-03', startAt: T0 + 30 * MIN }, T0).state;
    expect(checkIn(st, { sessionId: A, token: tok('ML-PC-03'), method: 'QR_DEMO', requestId: rid() }, T0 + 10 * MIN).code).toBe('TOO_EARLY');
    st = tick(st, T0 + 40 * MIN).state;
    expect(st.bookings[0].state).toBe(BOOKING.HELD); // grace counts from start, not booking time
    expect(checkIn(st, { sessionId: A, token: tok('ML-PC-03'), method: 'QR_DEMO', requestId: rid() }, T0 + 44 * MIN).code).toBe('CHECKED_IN');
  });
  it('manual seat-number fallback works only for the own held seat', () => {
    const { s, A } = setup();
    const st = reserve(s, { sessionId: A, seatId: 'ML-IND-017' }, T0).state;
    expect(checkIn(st, { sessionId: A, seatNumber: 'ml-ind-018', method: 'MANUAL', requestId: rid() }, T0).code).toBe('WRONG_SEAT');
    const ok = checkIn(st, { sessionId: A, seatNumber: ' ml-ind-017 ', method: 'MANUAL', requestId: rid() }, T0);
    expect(ok.code).toBe('CHECKED_IN');
    expect(ok.booking.checkinMethod).toBe('MANUAL');
  });
  it('caps the session at closing time', () => {
    const late = Date.UTC(2026, 11, 7, 12, 0); // 19:00 WIB
    const s = createInitialState(late, { newId: () => `late-${(k += 1)}` });
    const A = s.students.A.sessionId;
    const res = checkIn(s, { sessionId: A, token: tok('ML-PC-02'), method: 'QR_DEMO', requestId: rid() }, late);
    expect(res.code).toBe('WALK_IN_CHECKED_IN');
    expect(res.booking.sessionEnd).toBe(Date.UTC(2026, 11, 7, 13, 30)); // 20:30 WIB
    expect(reminderSchedule(res.booking).map((x) => x.key)).toEqual(['T-30', 'T-15', 'T-5', 'END']);
  });
});

describe('releasing never asserts AVAILABLE', () => {
  it('cancellation leaves the seat UNKNOWN', () => {
    const { s, A } = setup();
    let st = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, T0).state;
    st = cancel(st, { sessionId: A, bookingId: 'BK-0401' }, T0 + MIN).state;
    expect(st.bookings[0].state).toBe(BOOKING.CANCELLED);
    expect(effectiveStatus(st, 'ML-PC-03', T0 + MIN).status).toBe(PHYSICAL.UNKNOWN);
  });
  it('only the owner can cancel or check out', () => {
    const { s, A, B } = setup();
    const st = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, T0).state;
    expect(cancel(st, { sessionId: B, bookingId: 'BK-0401' }, T0).code).toBe('NOT_OWNER');
    expect(checkout(st, { sessionId: B, bookingId: 'BK-0401' }, T0).code).toBe('NOT_OWNER');
  });
  it('closing time cancels holds and closes sessions (Table 6.10)', () => {
    const { s, A, B } = setup();
    let st = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, T0).state;
    st = checkIn(st, { sessionId: B, token: tok('ML-PC-02'), method: 'QR_DEMO', requestId: rid() }, T0).state;
    st = tick(st, Date.UTC(2026, 11, 7, 13, 30)).state;
    const states = st.bookings.map((b) => b.state).sort();
    expect(states).toContain(BOOKING.CHECKED_OUT);
    expect(states).toContain(BOOKING.EXPIRED); // the hold expired first, at 12:45
  });
});

describe('renewal and reports', () => {
  it('renewal stays PENDING and does not extend the session', () => {
    const { s, A } = setup();
    let st = checkIn(s, { sessionId: A, token: tok('ML-PC-02'), method: 'QR_DEMO', requestId: rid() }, T0).state;
    const end = st.bookings[0].sessionEnd;
    const res = requestRenewal(st, { sessionId: A, bookingId: st.bookings[0].id }, T0 + MIN);
    st = res.state;
    expect(res.code).toBe('RENEWAL_PENDING');
    expect(st.bookings[0].renewal.status).toBe('PENDING_AUTHORIZATION');
    expect(st.bookings[0].sessionEnd).toBe(end);
    expect(requestRenewal(st, { sessionId: A, bookingId: st.bookings[0].id }, T0 + 2 * MIN).code).toBe('ALREADY_PENDING');
  });
  it('a CANNOT_SCAN report keeps the booking HELD but suppresses the seat', () => {
    const { s, A, B } = setup();
    let st = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, T0).state;
    st = reportProblem(st, { sessionId: A, seatId: 'ML-PC-03', reason: 'CANNOT_SCAN' }, T0 + MIN).state;
    expect(st.bookings[0].state).toBe(BOOKING.HELD);
    expect(st.incidents[0].status).toBe('PENDING_STAFF_VERIFICATION');
    st = cancel(st, { sessionId: A, bookingId: 'BK-0401' }, T0 + 2 * MIN).state;
    expect(reserve(st, { sessionId: B, seatId: 'ML-PC-03' }, T0 + 3 * MIN).ok).toBe(false);
  });
  it('the simulated verification walk never clears a reported or released seat', () => {
    const { s, A } = setup();
    let st = reportProblem(s, { sessionId: A, seatId: 'ML-PC-04', reason: 'BROKEN' }, T0).state;
    st = simulateVerificationWalk(st, T0 + 30 * MIN).state;
    expect(effectiveStatus(st, 'ML-PC-04', T0 + 30 * MIN).status).toBe(PHYSICAL.UNKNOWN);
    expect(effectiveStatus(st, 'ML-PC-03', T0 + 30 * MIN).status).toBe(PHYSICAL.AVAILABLE);
  });
  it('Phase 2 seats are always UNKNOWN in this prototype', () => {
    const { s } = setup();
    expect(effectiveStatus(s, 'ML-SOF-S1-1', T0).status).toBe(PHYSICAL.UNKNOWN);
  });
});


describe('custom WIB time entry', () => {
  it('parses HH:mm in WIB regardless of a visitor device timezone', () => {
    expect(parseLibraryClock('12:31', T0)).toBe(T0 + MIN);
    expect(nextMinuteClock(T0 + 25_000)).toBe('12:31');
  });
  it('refuses malformed HH:mm rather than creating an unexpected booking', () => {
    expect(Number.isNaN(parseLibraryClock('', T0))).toBe(true);
    expect(Number.isNaN(parseLibraryClock('25:89', T0))).toBe(true);
    expect(Number.isNaN(parseLibraryClock('12:3', T0))).toBe(true);
  });
});
