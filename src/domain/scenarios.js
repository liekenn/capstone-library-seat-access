import { PHASE1_AREAS } from '../data/areas.js';
import { PHASE1_SEATS, REGISTRY, seatById, seatByToken } from '../data/registry.js';
import { BOOKING, PHYSICAL } from './constants.js';
import {
  checkIn, checkout, createInitialState, findAlternatives, reportProblem, reserve, setOutage, tick,
} from './engine.js';
import { activeBookingForSeat, effectiveStatus, heldAdvanceCount } from './seatStatus.js';
import { MINUTE } from './time.js';

/**
 * Scripted scenarios for report tests T01–T05, T07, T11–T14 and T17 (Tables 7.2, 7.3).
 * They run the real engine on an isolated in-memory state with fictitious test sessions
 * and a fixed clock (Monday 7 Dec 2026, 12:30 WIB). Used by the Demo Toolkit and by Vitest.
 */
export const SCENARIO_T0 = Date.UTC(2026, 11, 7, 5, 30); // 12:30 WIB, a Monday

let n = 0;
const testId = () => `test-session-${(n += 1)}`;

function fresh({ allAvailable = false, extraSessions = 0 } = {}) {
  const s = createInitialState(SCENARIO_T0, { newId: testId });
  if (allAvailable) {
    for (const seat of PHASE1_SEATS) s.seats[seat.seatId] = { status: PHYSICAL.AVAILABLE, verifiedAt: SCENARIO_T0, evidence: 'SIMULATED_FIXTURE', reason: null };
  }
  for (let i = 1; i <= extraSessions; i += 1) s.students[`X${i}`] = { label: `Test account X${i}`, sessionId: testId() };
  return s;
}

const tok = (id) => seatById(id).qrToken;
let req = 0;
const rid = () => `scenario-req-${(req += 1)}`;

function recorder() {
  const steps = [];
  const check = (label, pass, detail = '') => steps.push({ label, pass: Boolean(pass), detail });
  return { steps, check };
}

export const SCENARIOS = [
  {
    id: 'T01', req: 'R1a', title: 'Two students reserve the same seat',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId; const B = s.students.B.sessionId;
      const r1 = reserve(s, { sessionId: A, seatId: 'ML-IND-017' }, SCENARIO_T0); s = r1.state;
      check('Student A gets a HELD booking', r1.ok && r1.booking.state === BOOKING.HELD, r1.message);
      const r2 = reserve(s, { sessionId: B, seatId: 'ML-IND-017' }, SCENARIO_T0); s = r2.state;
      check('Student B is refused (no duplicate hold)', !r2.ok && r2.code === 'SEAT_ALREADY_HELD', r2.message);
      check('Student B receives alternatives of the same type', r2.alternatives?.length > 0 && r2.alternatives.every((id) => seatById(id).seatType === 'INDIVIDUAL'), (r2.alternatives ?? []).join(', '));
      check('Exactly one active booking exists for the seat', s.bookings.filter((b) => b.seatId === 'ML-IND-017' && b.state === BOOKING.HELD).length === 1);
      const r3 = reserve(s, { sessionId: A, seatId: 'ML-IND-018' }, SCENARIO_T0);
      check('Student A cannot hold a second seat at the same time', !r3.ok && r3.code === 'SESSION_HAS_ACTIVE_BOOKING', r3.message);
      return steps;
    },
  },
  {
    id: 'T02', req: 'R3', title: 'Wrong seat, wrong user, late scan and replay are rejected',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId; const B = s.students.B.sessionId;
      s = reserve(s, { sessionId: A, seatId: 'ML-IND-017' }, SCENARIO_T0).state;
      let r = checkIn(s, { sessionId: A, token: tok('ML-IND-018'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE); s = r.state;
      const b = s.bookings[0];
      check('Wrong-seat scan is blocked', r.code === 'WRONG_SEAT', r.message);
      check('Original hold stays HELD and unchanged', b.state === BOOKING.HELD && b.seatId === 'ML-IND-017');
      check('A mismatch flag is logged', b.flags.some((f) => f.type === 'WRONG_SEAT_SCAN'));
      r = checkIn(s, { sessionId: B, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE); s = r.state;
      check('Another student scanning the held seat is refused', r.code === 'WRONG_USER', r.message);
      r = checkIn(s, { sessionId: A, token: 'qnotarealtoken000', method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE); s = r.state;
      check('An unknown token is refused', r.code === 'INVALID_TOKEN');
      const id = rid();
      r = checkIn(s, { sessionId: A, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: id }, SCENARIO_T0 + 2 * MINUTE); s = r.state;
      check('A correct scan in time checks in', r.code === 'CHECKED_IN');
      r = checkIn(s, { sessionId: A, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: id }, SCENARIO_T0 + 3 * MINUTE);
      check('Re-sending the same request is rejected as a replay', r.code === 'REPLAYED_REQUEST');
      let s2 = fresh();
      const A2 = s2.students.A.sessionId;
      s2 = reserve(s2, { sessionId: A2, seatId: 'ML-IND-017' }, SCENARIO_T0).state;
      r = checkIn(s2, { sessionId: A2, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + 15 * MINUTE);
      check('A scan at the 15-minute deadline is refused as late', r.code === 'GRACE_EXPIRED');
      return steps;
    },
  },
  {
    id: 'T03', req: 'R3, R7', title: 'Hold expires at 15 minutes without arrival',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId; const B = s.students.B.sessionId;
      s = reserve(s, { sessionId: A, seatId: 'ML-IND-017' }, SCENARIO_T0).state;
      s = tick(s, SCENARIO_T0 + 14 * MINUTE).state;
      check('Still HELD at 14 minutes', s.bookings[0].state === BOOKING.HELD);
      const t = tick(s, SCENARIO_T0 + 15 * MINUTE); s = t.state;
      check('EXPIRED at 15 minutes', s.bookings[0].state === BOOKING.EXPIRED);
      check('Expiry is logged', s.audit.some((a) => a.type === 'BOOKING_EXPIRED'));
      const st = effectiveStatus(s, 'ML-IND-017', SCENARIO_T0 + 15 * MINUTE);
      check('Seat is UNKNOWN, not AVAILABLE', st.status === PHYSICAL.UNKNOWN, st.reason);
      const r = reserve(s, { sessionId: B, seatId: 'ML-IND-017' }, SCENARIO_T0 + 16 * MINUTE);
      check('The seat is not offered until verified', !r.ok && r.code === 'NOT_AVAILABLE');
      return steps;
    },
  },
  {
    id: 'T04', req: 'R3', title: 'Checked-in student forgets to check out',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId; const B = s.students.B.sessionId;
      s = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, SCENARIO_T0).state;
      s = checkIn(s, { sessionId: A, token: tok('ML-PC-03'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE).state;
      const end = s.bookings[0].sessionEnd;
      check('Session end is 3 hours after check-in', end === SCENARIO_T0 + MINUTE + 180 * MINUTE);
      const t = tick(s, end + 31 * MINUTE); s = t.state;
      const keys = t.events.filter((e) => e.type === 'REMINDER').map((e) => e.key);
      check('Reminders at 30, 15, 5 min, at end and after end were issued', ['T-30', 'T-15', 'T-5', 'END', 'AFTER+15', 'AFTER+30'].every((k) => keys.includes(k)), keys.join(', '));
      check('Booking stays CHECKED_IN (unresolved), not auto-closed', s.bookings[0].state === BOOKING.CHECKED_IN);
      check('Seat is not shown as AVAILABLE', effectiveStatus(s, 'ML-PC-03', end + 31 * MINUTE).status === PHYSICAL.UNKNOWN);
      check('Another student cannot reserve it', !reserve(s, { sessionId: B, seatId: 'ML-PC-03' }, end + 31 * MINUTE).ok);
      const r = checkout(s, { sessionId: A, bookingId: s.bookings[0].id }, end + 32 * MINUTE); s = r.state;
      check('After checkout without a staff check the seat stays UNKNOWN', effectiveStatus(s, 'ML-PC-03', end + 32 * MINUTE).status === PHYSICAL.UNKNOWN);
      return steps;
    },
  },
  {
    id: 'T05', req: 'R3, R10', title: 'Seat occupied although shown available',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId; const B = s.students.B.sessionId;
      s = reserve(s, { sessionId: A, seatId: 'ML-IND-017' }, SCENARIO_T0).state;
      const r = reportProblem(s, { sessionId: A, seatId: 'ML-IND-017', reason: 'OCCUPIED_BY_OTHER' }, SCENARIO_T0 + 2 * MINUTE); s = r.state;
      check('Booking becomes DISPUTED', s.bookings[0].state === BOOKING.DISPUTED);
      check('Seat shows UNKNOWN', effectiveStatus(s, 'ML-IND-017', SCENARIO_T0 + 2 * MINUTE).status === PHYSICAL.UNKNOWN);
      check('A staff case is opened as Pending Staff Verification', s.incidents[0]?.status === 'PENDING_STAFF_VERIFICATION');
      check('The offer is suppressed for other students', !reserve(s, { sessionId: B, seatId: 'ML-IND-017' }, SCENARIO_T0 + 3 * MINUTE).ok);
      check('An alternative in the same type is offered', r.alternatives.length > 0 && !r.alternatives.includes('ML-IND-017'));
      check('No staff resolution is recorded', s.incidents.every((i) => i.status === 'PENDING_STAFF_VERIFICATION'));
      return steps;
    },
  },
  {
    id: 'T07', req: 'R3', title: 'Service outage during reserve and check-in',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId;
      s = reserve(s, { sessionId: A, seatId: 'ML-IND-017' }, SCENARIO_T0).state;
      s = setOutage(s, true, SCENARIO_T0 + MINUTE).state;
      const before = JSON.stringify(s.bookings);
      const r1 = reserve(s, { sessionId: s.students.B.sessionId, seatId: 'ML-IND-018' }, SCENARIO_T0 + MINUTE);
      const r2 = checkIn(s, { sessionId: A, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE);
      check('Reserve and check-in are refused during the outage', r1.code === 'OUTAGE' && r2.code === 'OUTAGE');
      check('No booking state changed', JSON.stringify(r2.state.bookings) === before && JSON.stringify(r1.state.bookings) === before);
      check('Statuses are shown as UNKNOWN (stale), not AVAILABLE', effectiveStatus(s, 'ML-IND-018', SCENARIO_T0 + MINUTE).status === PHYSICAL.UNKNOWN);
      s = setOutage(s, false, SCENARIO_T0 + 2 * MINUTE).state;
      const r3 = checkIn(s, { sessionId: A, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + 2 * MINUTE); s = r3.state;
      check('After recovery the check-in succeeds', r3.code === 'CHECKED_IN');
      check('No seat is double-booked', PHASE1_SEATS.every((x) => s.bookings.filter((b) => b.seatId === x.seatId && [BOOKING.HELD, BOOKING.CHECKED_IN].includes(b.state)).length <= 1));
      return steps;
    },
  },
  {
    id: 'T11', req: 'R1a, R3', title: 'Seat IDs and QR label tokens',
    run() {
      const { steps, check } = recorder();
      const ids = PHASE1_SEATS.map((x) => x.seatId);
      const toks = PHASE1_SEATS.map((x) => x.qrToken);
      check('84 Phase 1 IDs, all unique', ids.length === 84 && new Set(ids).size === 84);
      check('84 tokens, all unique', new Set(toks).size === 84);
      check('Every token resolves to its own seat', PHASE1_SEATS.every((x) => seatByToken(x.qrToken)?.seatId === x.seatId));
      check('No token contains its seat ID', PHASE1_SEATS.every((x) => !x.qrToken.toUpperCase().includes(x.seatId) && !x.qrToken.toUpperCase().includes(x.seatId.replaceAll('-', ''))));
      let s = fresh();
      s = reserve(s, { sessionId: s.students.A.sessionId, seatId: 'ML-CUB-C3-B' }, SCENARIO_T0).state;
      const r = checkIn(s, { sessionId: s.students.C.sessionId, token: tok('ML-CUB-C3-B'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE);
      check('A scan by a user without the HELD booking is rejected', r.code === 'WRONG_USER');
      return steps;
    },
  },
  {
    id: 'T12', req: 'R1a', title: 'Capacity pools; Phase 2 and service positions',
    run() {
      const { steps, check } = recorder();
      const pools = PHASE1_AREAS.map((a) => PHASE1_SEATS.filter((x) => x.areaId === a.id).length);
      check('Pools are 40, 6, 14 and 24 (total 84)', pools.join(',') === '40,6,14,24');
      check('Registry holds 199 records, 195 student positions', REGISTRY.length === 199 && REGISTRY.filter((r) => r.areaId !== 'ML-SVC').length === 195);
      const s = fresh();
      const A = s.students.A.sessionId;
      const refused = ['ML-G5-T1-1', 'ML-SOF-S1-1', 'LC-DSC-R5-12', 'ML-SVC-01'].map((id) => reserve(s, { sessionId: A, seatId: id }, SCENARIO_T0));
      check('Phase 2 and service positions are refused', refused.every((r) => !r.ok && r.code === 'NOT_IN_PILOT'), refused.map((r) => r.code).join(', '));
      return steps;
    },
  },
  {
    id: 'T13', req: 'R5a, R7', title: 'Advance-hold cap per area',
    run() {
      const { steps, check } = recorder();
      let s = fresh({ allAvailable: true, extraSessions: 46 });
      const sessions = Object.values(s.students).map((x) => x.sessionId);
      let k = 0;
      let refusedOk = true;
      for (const area of PHASE1_AREAS) {
        const seats = PHASE1_SEATS.filter((x) => x.areaId === area.id);
        for (let i = 0; i < area.holdCap; i += 1) s = reserve(s, { sessionId: sessions[k++], seatId: seats[i].seatId }, SCENARIO_T0).state;
        const extra = reserve(s, { sessionId: sessions[k], seatId: seats[area.holdCap].seatId }, SCENARIO_T0);
        refusedOk = refusedOk && !extra.ok && extra.code === 'CAP_REACHED' && extra.walkInCount === area.count - area.holdCap;
        s = extra.state;
      }
      const held = PHASE1_AREAS.map((a) => heldAdvanceCount(s, a.id));
      check('Accepted holds stop at 20, 3, 7 and 12 (total 42)', held.join(',') === '20,3,7,12', held.join(', '));
      check('The next request in each area is refused with the walk-in alternative', refusedOk);
      const open = PHASE1_SEATS.filter((x) => !activeBookingForSeat(s, x.seatId)).length;
      check('42 positions stay open to walk-in claims', open === 42);
      const w = checkIn(s, { sessionId: sessions[k], token: tok('ML-PC-06'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE);
      check('A walk-in can still claim a non-held position', w.code === 'WALK_IN_CHECKED_IN');
      return steps;
    },
  },
  {
    id: 'T14', req: 'R1a', title: 'Seat-type compatibility',
    run() {
      const { steps, check } = recorder();
      let s = fresh({ allAvailable: true });
      for (const t of ['INDIVIDUAL', 'WITH_PC', 'CUBICLE', 'GROUP6']) {
        const alts = findAlternatives(s, t, SCENARIO_T0, { limit: 100 });
        check(`${t}: only ${t} seats are offered`, alts.length > 0 && alts.every((id) => seatById(id).seatType === t), `${alts.length} offered`);
      }
      for (const x of PHASE1_SEATS.filter((p) => p.areaId === 'ML-PC')) s.seats[x.seatId] = { ...s.seats[x.seatId], status: PHYSICAL.OCCUPIED };
      check('With all PCs occupied, no other type is offered as a PC', findAlternatives(s, 'WITH_PC', SCENARIO_T0).length === 0);
      return steps;
    },
  },
  {
    id: 'T17', req: 'R5a, R7', title: 'Walk-in access without a hold',
    run() {
      const { steps, check } = recorder();
      let s = fresh();
      const A = s.students.A.sessionId; const B = s.students.B.sessionId;
      let r = checkIn(s, { sessionId: B, token: tok('ML-IND-017'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0); s = r.state;
      check('Walk-in check-in is accepted without a hold', r.code === 'WALK_IN_CHECKED_IN' && r.booking.kind === 'WALK_IN');
      check('The walk-in session is bound to the scanning student', r.booking.sessionId === B);
      s = reserve(s, { sessionId: A, seatId: 'ML-PC-03' }, SCENARIO_T0).state;
      r = checkIn(s, { sessionId: s.students.C.sessionId, token: tok('ML-PC-03'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE);
      check('A held seat cannot be taken by walk-in', r.code === 'WRONG_USER');
      r = checkIn(s, { sessionId: s.students.C.sessionId, seatNumber: 'ML-PC-04', method: 'MANUAL', requestId: rid() }, SCENARIO_T0 + MINUTE);
      check('Seat-number entry cannot start a walk-in session', r.code === 'MANUAL_NEEDS_BOOKING');
      r = checkIn(s, { sessionId: s.students.C.sessionId, token: tok('ML-IND-039'), method: 'QR_DEMO', requestId: rid() }, SCENARIO_T0 + MINUTE);
      check('Walk-in on a seat that is not verified AVAILABLE is refused', r.code === 'NOT_AVAILABLE');
      check('Desk-assisted claim path', true, 'Not executable: staff-side service is outside the student-facing scope.');
      steps[steps.length - 1].notExecutable = true;
      return steps;
    },
  },
];

export function runScenario(sc) {
  try {
    const steps = sc.run();
    const executed = steps.filter((x) => !x.notExecutable);
    return { id: sc.id, steps, pass: executed.every((x) => x.pass) };
  } catch (e) {
    return { id: sc.id, steps: [{ label: 'Scenario crashed', pass: false, detail: String(e?.message ?? e) }], pass: false };
  }
}
