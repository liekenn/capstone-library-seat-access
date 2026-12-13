// @vitest-environment node
/**
 * Backend tests for the Supabase SQL (migrations in supabase/migrations/).
 * EXECUTION LEVEL: local PostgreSQL 16 with a Supabase auth stub (tests/db/pgHarness.js).
 * They exercise the real SQL functions, RLS policies, grants, row locks and unique indexes, with
 * separate database connections standing in for separate devices. They do NOT exercise hosted
 * Supabase Auth, PostgREST, Realtime or real browsers on real phones; see docs/CROSS-DEVICE-TESTING.md.
 * Skipped automatically when TEST_DATABASE_URL is not set.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEMO_T0, MIN, freshDb, hasDb, reqId } from './pgHarness.js';
import { tokenForSeat } from '../../src/data/registry.js';

describe.skipIf(!hasDb)('Supabase backend (local PostgreSQL + auth stub)', () => {
  let db;
  beforeEach(async () => { db = await freshDb(); }, 30000);
  afterEach(async () => { await db?.close(); });

  const snapshot = (dev) => dev.rpc('get_snapshot');

  describe('Scenario A – laptop booking, phone handoff, seat QR check-in (database level)', () => {
    it('phone opens the SAME booking via a one-time handoff, then checks in with the seat QR; both see CHECKED_IN', async () => {
      const laptop = await db.session('Demo Student A');
      const phone = await db.session('unused', { profile: false });
      const held = await laptop.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      expect(held).toMatchObject({ ok: true, code: 'HELD' });
      const bookingId = held.booking.id;

      // Phone sees nothing before the handoff.
      expect((await snapshot(phone)).bookings).toEqual([]);

      const h = await laptop.rpc('create_handoff', bookingId);
      expect(h).toMatchObject({ ok: true, code: 'HANDOFF_CREATED' });
      expect(h.token).toMatch(/^h[0-9a-f]{64}$/);
      expect(h.expiresAt - h.serverNow).toBe(5 * MIN);

      const redeemed = await phone.rpc('redeem_handoff', h.token);
      expect(redeemed).toMatchObject({ ok: true, code: 'HANDOFF_REDEEMED' });
      expect(redeemed.booking).toMatchObject({ id: bookingId, state: 'HELD', role: 'DELEGATE' });
      // Handoff is never a check-in.
      expect((await db.booking(bookingId)).state).toBe('HELD');

      const ci = await phone.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_CAMERA', reqId());
      expect(ci).toMatchObject({ ok: true, code: 'CHECKED_IN' });

      const lap = await snapshot(laptop);
      const ph = await snapshot(phone);
      expect(lap.bookings.find((b) => b.id === bookingId).state).toBe('CHECKED_IN');
      expect(ph.bookings.find((b) => b.id === bookingId).state).toBe('CHECKED_IN');
      expect(lap.seats['ML-IND-017'].claimState).toBe('CHECKED_IN');
      expect(lap.devices.filter((d) => d.bookingId === bookingId)).toHaveLength(2);
    });
  });

  describe('Scenario B – phone-only booking and check-in', () => {
    it('one session reserves and checks in; session end is capped at 3 hours', async () => {
      const phone = await db.session('Demo Student B');
      const held = await phone.rpc('reserve_seat_with_reason', 'ML-PC-03', null, 'Academic test reservation', true);
      expect(held.code).toBe('HELD');
      const ci = await phone.rpc('check_in', await db.seatToken('ML-PC-03'), null, 'QR_LINK', reqId());
      expect(ci.code).toBe('CHECKED_IN');
      expect(ci.booking.sessionEnd - ci.booking.checkedInAt).toBe(180 * MIN);
    });
  });

  describe('Scenario C – simultaneous reservations', () => {
    it('two devices reserving the same seat at the same moment: exactly one HELD', async () => {
      for (const seat of ['ML-IND-017', 'ML-CUB-C3-B', 'ML-PC-02']) {
        const a = await db.session('Demo Student A');
        const b = await db.session('Demo Student B');
        await Promise.all([a.query('begin'), b.query('begin')]);
        const results = await Promise.all([
          a.rpc('reserve_seat_with_reason', seat, null, 'Academic test reservation', true).then(async (r) => { await a.query('commit'); return r; }),
          b.rpc('reserve_seat_with_reason', seat, null, 'Academic test reservation', true).then(async (r) => { await b.query('commit'); return r; }),
        ]);
        const codes = results.map((r) => r.code).sort();
        expect(codes).toEqual(['HELD', 'SEAT_ALREADY_HELD']);
        const { rows } = await db.admin.query(`select count(*)::int n from public.bookings where seat_id = $1 and state in ('HELD','CHECKED_IN')`, [seat]);
        expect(rows[0].n).toBe(1);
      }
    });

    it('area hold cap holds under a concurrent burst (ML-PC cap 3, four available seats)', async () => {
      const seats = ['ML-PC-02', 'ML-PC-03', 'ML-PC-04', 'ML-PC-06'];
      const devs = [];
      for (let i = 0; i < seats.length; i += 1) devs.push(await db.session(`Student ${i}`));
      const results = await Promise.all(devs.map((d, i) => d.rpc('reserve_seat_with_reason', seats[i], null, 'Academic test reservation', true)));
      const codes = results.map((r) => r.code).sort();
      expect(codes).toEqual(['CAP_REACHED', 'HELD', 'HELD', 'HELD']);
      const capped = results.find((r) => r.code === 'CAP_REACHED');
      expect(capped.walkInCount).toBe(1);
    });

    it('the database rejects a second active booking even if a function were bypassed', async () => {
      const a = await db.session();
      await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await expect(db.admin.query(
        `insert into public.bookings(id, seat_id, area_id, seat_type, owner_id, student_label, kind, state, created_at, start_at, grace_deadline)
         select 'BK-9999', 'ML-IND-017', 'ML-IND', 'INDIVIDUAL', id, 'x', 'ADVANCE', 'HELD', now(), now(), now() from public.profiles limit 1`,
      )).rejects.toThrow(/bookings_one_active_per_(seat|owner)/);
    });
  });

  describe('Scenario D – unauthorised access', () => {
    it('a visitor without a session cannot reserve, read bookings or touch private tables', async () => {
      const v = await db.anon();
      await expect(v.query(`select public.reserve_seat('ML-IND-017', null)`)).rejects.toThrow(/permission denied/);
      await expect(v.query('select * from public.bookings')).rejects.toThrow(/permission denied/);
      await expect(v.query('select * from private.seat_tokens')).rejects.toThrow(/permission denied/);
      const { rows } = await v.query('select count(*)::int n from public.seat_status');
      expect(rows[0].n).toBe(199); // public, anonymous status only
    });

    it('another phone without the handoff cannot see, cancel, hand off or check in to the booking', async () => {
      const owner = await db.session('Demo Student A');
      const intruder = await db.session('Demo Student C');
      const { booking } = await owner.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);

      expect((await intruder.query('select * from public.bookings')).rows).toEqual([]);
      expect((await intruder.query('select * from public.booking_access')).rows).toEqual([]);
      expect((await snapshot(intruder)).bookings).toEqual([]);
      expect((await intruder.rpc('cancel_booking', booking.id)).code).toBe('NOT_FOUND');
      expect((await intruder.rpc('check_out', booking.id, 'X')).code).toBe('NOT_FOUND');
      expect((await intruder.rpc('create_handoff', booking.id)).code).toBe('NOT_OWNER');
      const scan = await intruder.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_CAMERA', reqId());
      expect(scan.code).toBe('WRONG_USER');
      expect((await db.booking(booking.id)).state).toBe('HELD');
      const manual = await intruder.rpc('check_in', null, 'ML-IND-017', 'MANUAL', reqId());
      expect(manual.code).toBe('WRONG_USER');
    });

    it('direct table writes are denied for signed-in sessions', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await expect(a.query(`update public.bookings set state = 'CHECKED_IN' where id = $1`, [booking.id])).rejects.toThrow(/permission denied/);
      await expect(a.query(`update public.seat_status set status = 'AVAILABLE'`)).rejects.toThrow(/permission denied/);
      await expect(a.query(`insert into public.booking_access values ('BK-0401', $1, 'OWNER')`, [a.uid])).rejects.toThrow(/permission denied/);
      await expect(a.query(`update public.demo_settings set toolkit_open = true`)).rejects.toThrow(/permission denied/);
    });
  });

  describe('Scenario E – wrong seat', () => {
    it('scanning another seat is rejected and the reservation is kept', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      const wrong = await a.rpc('check_in', await db.seatToken('ML-IND-018'), null, 'QR_CAMERA', reqId());
      expect(wrong.code).toBe('WRONG_SEAT');
      const row = await db.booking(booking.id);
      expect(row.state).toBe('HELD');
      expect(row.flags[0]).toMatchObject({ type: 'WRONG_SEAT_SCAN', scannedSeatId: 'ML-IND-018' });
      expect((await a.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_CAMERA', reqId())).code).toBe('CHECKED_IN');
    });

    it('unknown tokens and client-side demo tokens are rejected (tokens only resolve on the server)', async () => {
      const a = await db.session();
      await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      expect((await a.rpc('check_in', 'ML-IND-017', null, 'QR_LINK', reqId())).code).toBe('INVALID_TOKEN');
      expect((await a.rpc('check_in', tokenForSeat('ML-IND-017'), null, 'QR_LINK', reqId())).code).toBe('INVALID_TOKEN');
    });

    it('a replayed check-in request is rejected', async () => {
      const a = await db.session();
      await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      const id = reqId();
      expect((await a.rpc('check_in', await db.seatToken('ML-IND-018'), null, 'QR_LINK', id)).code).toBe('WRONG_SEAT');
      expect((await a.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_LINK', id)).code).toBe('REPLAYED_REQUEST');
    });

    it('check-in before the reserved start is refused (no early check-in)', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', DEMO_T0 + 30 * MIN, 'Academic test reservation', true);
      expect(booking.startAt).toBe(DEMO_T0 + 30 * MIN);
      expect((await a.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_LINK', reqId())).code).toBe('TOO_EARLY');
    });
  });

  describe('Scenario F – expiry', () => {
    it('after the 15-minute grace the booking EXPIRES, cannot check in, and the seat becomes UNKNOWN (not AVAILABLE)', async () => {
      const a = await db.session();
      const other = await db.session('Demo Student B');
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await db.setNow(DEMO_T0 + 14 * MIN);
      expect((await snapshot(a)).bookings[0].state).toBe('HELD');
      await db.setNow(DEMO_T0 + 15 * MIN + 1000);
      const snap = await snapshot(a);
      expect(snap.bookings[0].state).toBe('EXPIRED');
      expect(snap.seats['ML-IND-017']).toMatchObject({ status: 'UNKNOWN', evidence: 'BOOKING_EXPIRED_UNVERIFIED', claimState: null });
      const ci = await a.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_CAMERA', reqId());
      expect(ci).toMatchObject({ ok: false, code: 'GRACE_EXPIRED', bookingId: booking.id });
      expect((await other.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true)).code).toBe('NOT_AVAILABLE');
      // A simulated walk refreshes fixture records only; the expired seat stays UNKNOWN.
      await other.rpc('sim_verification_walk');
      expect((await db.seatRow('ML-IND-017')).status).toBe('UNKNOWN');
    });

    it('the arrival grace is measured from the reserved start time, not booking time', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', DEMO_T0 + 15 * MIN, 'Academic test reservation', true);
      expect(booking.graceDeadline).toBe(DEMO_T0 + 30 * MIN);
      await db.setNow(DEMO_T0 + 29 * MIN);
      expect((await a.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_LINK', reqId())).code).toBe('CHECKED_IN');
    });

    it('stale verification (older than 20 min) makes a seat UNKNOWN and unbookable', async () => {
      const a = await db.session();
      await db.setNow(DEMO_T0 + 21 * MIN);
      expect((await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true)).code).toBe('NOT_AVAILABLE');
      expect((await a.rpc('sim_verification_walk')).ok).toBe(true);
      expect((await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true)).code).toBe('HELD');
    });
  });

  describe('Scenario G – checkout', () => {
    it('checkout from the phone updates the laptop too and leaves the seat UNKNOWN', async () => {
      const laptop = await db.session('Demo Student A');
      const phone = await db.session('x', { profile: false });
      const { booking } = await laptop.rpc('reserve_seat_with_reason', 'ML-G6-T1-2', null, 'Academic test reservation', true);
      const h = await laptop.rpc('create_handoff', booking.id);
      await phone.rpc('redeem_handoff', h.token);
      await phone.rpc('check_in', await db.seatToken('ML-G6-T1-2'), null, 'QR_CAMERA', reqId());
      await db.setNow(DEMO_T0 + 40 * MIN);
      const out = await phone.rpc('check_out', booking.id, 'SESSION_CONTROL');
      expect(out.code).toBe('CHECKED_OUT');
      const lap = await snapshot(laptop);
      expect(lap.bookings[0].state).toBe('CHECKED_OUT');
      expect(lap.seats['ML-G6-T1-2']).toMatchObject({ status: 'UNKNOWN', evidence: 'CHECKOUT_AWAITING_VERIFICATION', claimState: null });
      expect((await laptop.rpc('check_out', booking.id, 'SESSION_CONTROL')).code).toBe('NOT_CHECKED_IN');
    });

    it('renewal stays PENDING and never extends the session', async () => {
      const a = await db.session();
      await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      const ci = await a.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_LINK', reqId());
      const r = await a.rpc('request_renewal', ci.booking.id);
      expect(r.code).toBe('RENEWAL_PENDING');
      expect(r.booking.sessionEnd).toBe(ci.booking.sessionEnd);
    });
  });

  describe('Scenario H – reported conflict', () => {
    it('a report makes the seat UNKNOWN, disputes the reporter\'s own booking and suppresses offers', async () => {
      const a = await db.session();
      const b = await db.session('Demo Student B');
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      const rep = await a.rpc('report_problem', 'ML-IND-017', 'OCCUPIED_BY_OTHER', 'Someone is sitting here');
      expect(rep).toMatchObject({ ok: true, code: 'INCIDENT_PENDING', incidentId: 'INC-0001', disputedBookingId: booking.id });
      expect(rep.alternatives).not.toContain('ML-IND-017');
      expect((await db.booking(booking.id)).state).toBe('DISPUTED');
      const snapB = await snapshot(b);
      expect(snapB.seats['ML-IND-017']).toMatchObject({ status: 'UNKNOWN', evidence: 'STUDENT_REPORT_PENDING', incidentId: 'INC-0001' });
      expect(snapB.incidents[0]).toMatchObject({ id: 'INC-0001', status: 'PENDING_STAFF_VERIFICATION', note: null, mine: false });
      expect((await b.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true)).code).toBe('NOT_AVAILABLE');
      // Walk never resolves a report.
      await b.rpc('sim_verification_walk');
      expect((await b.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true)).code).toBe('NOT_AVAILABLE');
    });
  });

  describe('Scenario I – handoff replay and expiry', () => {
    it('a used code cannot be reused by another device', async () => {
      const owner = await db.session();
      const phone = await db.session('p', { profile: false });
      const thief = await db.session('t', { profile: false });
      const { booking } = await owner.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      const h = await owner.rpc('create_handoff', booking.id);
      expect((await phone.rpc('redeem_handoff', h.token)).code).toBe('HANDOFF_REDEEMED');
      expect((await thief.rpc('redeem_handoff', h.token)).code).toBe('HANDOFF_CONSUMED');
      expect((await snapshot(thief)).bookings).toEqual([]);
    });

    it('an expired code is rejected', async () => {
      const owner = await db.session();
      const phone = await db.session('p', { profile: false });
      const { booking } = await owner.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      const h = await owner.rpc('create_handoff', booking.id);
      await db.admin.query(`update private.handoff_tokens set created_at = now() - interval '6 minutes', expires_at = now() - interval '1 minute'`);
      expect((await phone.rpc('redeem_handoff', h.token)).code).toBe('HANDOFF_EXPIRED');
    });

    it('invalid codes are rejected; a new code supersedes the old one; only hashes are stored', async () => {
      const owner = await db.session();
      const phone = await db.session('p', { profile: false });
      const { booking } = await owner.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      expect((await phone.rpc('redeem_handoff', 'h' + '0'.repeat(64))).code).toBe('HANDOFF_INVALID');
      const first = await owner.rpc('create_handoff', booking.id);
      const second = await owner.rpc('create_handoff', booking.id);
      expect((await phone.rpc('redeem_handoff', first.token)).code).toBe('HANDOFF_CONSUMED');
      expect((await phone.rpc('redeem_handoff', second.token)).code).toBe('HANDOFF_REDEEMED');
      const { rows } = await db.admin.query(`select count(*)::int n from private.handoff_tokens where encode(token_hash, 'escape') like '%' || $1 || '%'`, [second.token.slice(1, 20)]);
      expect(rows[0].n).toBe(0);
    });

    it('a device with its own active booking cannot take over another booking', async () => {
      const owner = await db.session();
      const phone = await db.session('Demo Student B');
      const { booking } = await owner.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await phone.rpc('reserve_seat_with_reason', 'ML-IND-001', null, 'Academic test reservation', true);
      const h = await owner.rpc('create_handoff', booking.id);
      expect((await phone.rpc('redeem_handoff', h.token)).code).toBe('CONFLICTING_ACTIVE_BOOKING');
    });

    it('a delegate cannot mint further handoff codes; the owner can revoke the delegate', async () => {
      const owner = await db.session();
      const phone = await db.session('p', { profile: false });
      const { booking } = await owner.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await phone.rpc('redeem_handoff', (await owner.rpc('create_handoff', booking.id)).token);
      expect((await phone.rpc('create_handoff', booking.id)).code).toBe('NOT_OWNER');
      expect((await owner.rpc('revoke_device', booking.id, phone.uid)).code).toBe('DEVICE_REVOKED');
      expect((await snapshot(phone)).bookings).toEqual([]);
      expect((await phone.rpc('check_in', await db.seatToken('ML-IND-017'), null, 'QR_LINK', reqId())).code).toBe('WRONG_USER');
    });
  });

  describe('Scenario J – refresh / reconnect', () => {
    it('a new connection for the same session (page refresh) reads the same authoritative state', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-CUB-C3-B', null, 'Academic test reservation', true);
      await a.client.end();
      const reopened = await db.session('ignored', { uid: a.uid, profile: false });
      const snap = await snapshot(reopened);
      expect(snap.profile.label).toBe('Demo Student A');
      expect(snap.bookings).toHaveLength(1);
      expect(snap.bookings[0]).toMatchObject({ id: booking.id, state: 'HELD', seatId: 'ML-CUB-C3-B' });
      expect(snap.seats['ML-CUB-C3-B'].claimState).toBe('HELD');
    });
  });

  describe('Reservation purpose', () => {
    it('rejects missing reason and consent, persists valid text and keeps it private', async () => {
      const a = await db.session();
      const b = await db.session('Demo Student B');
      expect((await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, '   ', true)).code).toBe('INVALID_REASON');
      expect((await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'x'.repeat(201), true)).code).toBe('INVALID_REASON');
      expect((await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Study', false)).code).toBe('RULES_NOT_ACCEPTED');
      expect((await snapshot(a)).bookings).toEqual([]);
      await expect(a.query("select public.reserve_seat('ML-IND-017', null)")).rejects.toThrow(/permission denied/);
      const held = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, '  Exam preparation  ', true);
      expect(held).toMatchObject({ ok: true, booking: { reservationReason: 'Exam preparation' } });
      expect((await snapshot(a)).bookings[0].reservationReason).toBe('Exam preparation');
      expect((await snapshot(b)).bookings).toEqual([]);
      expect((await b.query('select reservation_reason from public.bookings')).rows).toEqual([]);
      expect((await db.booking(held.booking.id)).rules_accepted_at).toBeTruthy();
    });
  });
  describe('Other rules', () => {
    it('booking state machine is enforced by a database trigger', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await a.rpc('cancel_booking', booking.id);
      await expect(db.admin.query(`update public.bookings set state = 'HELD' where id = $1`, [booking.id])).rejects.toThrow(/Illegal booking transition/);
    });

    it('cancel leaves the seat UNKNOWN; one active booking per session', async () => {
      const a = await db.session();
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      expect((await a.rpc('reserve_seat_with_reason', 'ML-IND-018', null, 'Academic test reservation', true)).code).toBe('SESSION_HAS_ACTIVE_BOOKING');
      await a.rpc('cancel_booking', booking.id);
      expect((await db.seatRow('ML-IND-017')).status).toBe('UNKNOWN');
    });

    it('walk-in check-in on an available seat; Phase 2 seats are not reservable', async () => {
      const a = await db.session();
      expect((await a.rpc('check_in', await db.seatToken('ML-PC-04'), null, 'QR_CAMERA', reqId())).code).toBe('WALK_IN_CHECKED_IN');
      const b = await db.session('B');
      expect((await b.rpc('reserve_seat_with_reason', 'ML-SOF-I1', null, 'Academic test reservation', true)).code).toBe('NOT_IN_PILOT');
      expect((await b.rpc('reserve_seat_with_reason', 'ML-SVC-01', null, 'Academic test reservation', true)).code).toBe('NOT_IN_PILOT');
    });

    it('closing time cancels HELD and closes CHECKED_IN, all seats UNKNOWN', async () => {
      const a = await db.session();
      await db.setNow(Date.UTC(2026, 11, 7, 13, 0), { refreshFixture: true }); // 20:00 WIB
      const { booking } = await a.rpc('reserve_seat_with_reason', 'ML-IND-017', null, 'Academic test reservation', true);
      await db.setNow(Date.UTC(2026, 11, 7, 13, 31));
      const snap = await snapshot(a);
      expect(snap.bookings.find((b) => b.id === booking.id).state).toBe('CANCELLED');
      expect(snap.seats['ML-IND-017'].evidence).toBe('CLOSING_RESET');
    });

    it('demo controls are closed unless the project owner opens the toolkit', async () => {
      const a = await db.session();
      expect((await a.rpc('set_demo_controls', 0, 'break', null)).code).toBe('TOOLKIT_CLOSED');
      expect((await a.rpc('reset_demo')).code).toBe('TOOLKIT_CLOSED');
      expect((await a.rpc('demo_seat_labels')).code).toBe('TOOLKIT_CLOSED');
      await db.admin.query('update public.demo_settings set toolkit_open = true');
      const labels = await a.rpc('demo_seat_labels');
      expect(labels.labels).toHaveLength(84);
      expect(labels.labels[0].token).not.toContain('ML-');
      expect((await a.rpc('reset_demo')).code).toBe('RESET');
    });
  });
});
