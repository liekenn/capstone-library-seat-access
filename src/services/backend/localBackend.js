import * as store from '../store.js';
import * as engine from '../../domain/engine.js';
import { PHASE1_SEATS } from '../../data/registry.js';

/**
 * LOCAL DEMO backend: the original browser-only engine. Used ONLY when no Supabase connection values
 * are configured. Not shared between devices, not multi-user, not authoritative.
 */
export function createLocalBackend() {
  const sessionId = () => {
    const k = store.getCurrentStudent();
    return k ? store.getState().students[k]?.sessionId ?? null : null;
  };
  const run = (fn) => store.dispatch((s, n) => fn(s, n));
  const needsOnline = async () => ({ ok: false, code: 'NEEDS_SHARED_BACKEND', message: 'Booking handoff between devices needs the shared online backend (Supabase). This build is running the local single-browser demo.' });

  let view = null;
  const listeners = new Set();
  const rebuild = () => {
    const state = store.getState();
    const key = store.getCurrentStudent();
    view = {
      state,
      studentKey: key,
      student: key ? state.students[key] : null,
      clockOffset: store.getClockOffset(),
      status: { connection: 'local', realtime: 'none', lastSyncAt: null, error: null },
      toolkit: { controls: true, labels: true, reason: null },
    };
  };
  store.subscribe(() => { rebuild(); listeners.forEach((l) => l()); });

  return {
    mode: 'local',
    init() { store.init(); rebuild(); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getView() {
      // Rebuild when the store or the tab's chosen student changed (sessionStorage is not an event source).
      if (!view || view.state !== store.getState() || view.studentKey !== store.getCurrentStudent() || view.clockOffset !== store.getClockOffset()) rebuild();
      return view;
    },
    now: store.now,
    async signIn(key) { store.setCurrentStudent(key); return { ok: true }; },
    async signOut() { store.setCurrentStudent(null); return { ok: true }; },
    async tick() {
      const sid = sessionId();
      const res = await run((s, n) => engine.tick(s, n));
      return (res?.events ?? []).filter((e) => e.sessionId === sid);
    },
    async refresh() {},
    actions: {
      reserve: async ({ seatId, startAt, reservationReason, rulesAccepted }) => {
        const purpose = typeof reservationReason === 'string' ? reservationReason.trim() : '';
        if (!purpose || purpose.length > 200) return { ok: false, code: 'INVALID_REASON', message: 'Enter an academic purpose (1–200 characters).' };
        if (rulesAccepted !== true) return { ok: false, code: 'RULES_NOT_ACCEPTED', message: 'Please accept the library rules.' };
        return run((s, n) => engine.reserve(s, { sessionId: sessionId(), seatId, startAt: startAt ?? n, reservationReason: purpose }, n));
      },
      cancel: ({ bookingId }) => run((s, n) => engine.cancel(s, { sessionId: sessionId(), bookingId }, n)),
      checkIn: (p) => run((s, n) => engine.checkIn(s, { sessionId: sessionId(), ...p }, n)),
      checkout: ({ bookingId, method }) => run((s, n) => engine.checkout(s, { sessionId: sessionId(), bookingId, method }, n)),
      requestRenewal: ({ bookingId }) => run((s, n) => engine.requestRenewal(s, { sessionId: sessionId(), bookingId }, n)),
      reportProblem: ({ seatId, reason, note }) => run((s, n) => engine.reportProblem(s, { sessionId: sessionId(), seatId, reason, note }, n)),
      createHandoff: needsOnline,
      redeemHandoff: needsOnline,
      revokeDevice: needsOnline,
    },
    demo: {
      simulateWalk: () => run((s, n) => engine.simulateVerificationWalk(s, n)).then((r) => ({ ok: true, message: `${r.refreshed} fixture records re-stamped.` })),
      setClockOffset: async (ms) => { store.setClockOffset(ms); return { ok: true }; },
      setCalendar: (c) => run((s, n) => engine.setCalendar(s, c, n)),
      setOutage: (on) => run((s, n) => engine.setOutage(s, on, n)),
      reset: async () => { store.resetDemo(); return { ok: true, message: 'Fresh simulated fixture loaded.' }; },
      labels: async () => ({ ok: true, labels: PHASE1_SEATS.map((s) => ({ seatId: s.seatId, token: s.qrToken })) }),
      audit: async () => ({ ok: true, audit: store.getState().audit.slice(-60).reverse() }),
    },
  };
}
