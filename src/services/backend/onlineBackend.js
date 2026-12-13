import { dueReminders } from '../../domain/engine.js';
import { BOOKING } from '../../domain/constants.js';
import { formatTime } from '../../domain/time.js';
import { mapSnapshot, studentKeyForLabel } from './mapSnapshot.js';

/**
 * SHARED ONLINE backend (Supabase).
 * - Identity: Supabase anonymous sign-in, one per browser/device (no NIM, no SSO, no PIN).
 * - Authority: every change is a Postgres function (supabase/migrations); the browser never writes tables.
 * - Sync: Realtime postgres_changes trigger a refetch of get_snapshot(); polling every 15 s and on
 *   focus/visibility is the fallback, so a blocked websocket only delays updates.
 * - Local storage holds only the Supabase auth session and non-authoritative UI data (reminder history).
 */
const POLL_MS = 15000;
const ACTED_WINDOW_MS = 8000;

const RPC = {
  reserve: 'reserve_seat_with_reason',
  cancel: 'cancel_booking',
  checkIn: 'check_in',
  checkout: 'check_out',
  requestRenewal: 'request_renewal',
  reportProblem: 'report_problem',
  createHandoff: 'create_handoff',
  redeemHandoff: 'redeem_handoff',
  revokeDevice: 'revoke_device',
};

const STATE_TEXT = {
  EXPIRED: (b) => `Booking ${b.id} for ${b.seatId} expired: no check-in by ${formatTime(b.graceDeadline)}. The seat stays UNKNOWN until verified.`,
  CHECKED_IN: (b) => `Booking ${b.id} is now checked in at ${b.seatId} (from a linked device).`,
  CHECKED_OUT: (b) => `Booking ${b.id} at ${b.seatId} was checked out.`,
  CANCELLED: (b) => `Booking ${b.id} for ${b.seatId} was cancelled.`,
  DISPUTED: (b) => `Booking ${b.id} for ${b.seatId} is DISPUTED after a problem report.`,
};

export function friendlyAuthError(error) {
  const msg = String(error?.message ?? error ?? '');
  if (/anonymous/i.test(msg) && /disabled|not enabled/i.test(msg)) {
    return 'Anonymous sign-ins are switched off in this Supabase project. Turn on Authentication → Sign In / Providers → "Allow anonymous sign-ins".';
  }
  if (/fetch|network/i.test(msg)) return 'Could not reach the shared backend. Check your internet connection and try again.';
  return msg || 'Unknown error';
}

export function createOnlineBackend({ url, publishableKey, client = null }) {
  // `client` lets tests inject a Supabase-compatible client; the app always builds the real one.
  // supabase-js is loaded lazily so the first paint does not wait for it.
  let sb = client;
  const ready = client ? Promise.resolve(client) : import('@supabase/supabase-js').then(({ createClient }) => {
    sb = createClient(url, publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'akl-seat-access-auth' },
    });
    return sb;
  });

  const listeners = new Set();
  let snapshot = null;
  let skew = 0;
  let uid = null;
  let view = null;
  let status = { connection: 'connecting', realtime: 'connecting', lastSyncAt: null, error: null };
  let channel = null;
  let pollTimer = null;
  let refreshTimer = null;
  let inflight = null;
  let pendingEvents = [];
  const acted = new Map(); // bookingId -> time this device last changed it

  const uiKey = (k) => `akl-seat-access:ui:${uid ?? 'none'}:${k}`;
  const readUi = (k, fallback) => {
    try { return JSON.parse(localStorage.getItem(uiKey(k))) ?? fallback; } catch { return fallback; }
  };
  const writeUi = (k, v) => { try { localStorage.setItem(uiKey(k), JSON.stringify(v)); } catch { /* UI-only data */ } };

  const now = () => Date.now() + skew;

  function rebuild() {
    const state = mapSnapshot(snapshot, { notifications: readUi('notifications', []), remindersFired: readUi('reminders', {}) });
    const label = snapshot?.profile?.label ?? null;
    const key = uid && label ? (studentKeyForLabel(label) ?? 'L') : null;
    const settings = snapshot?.settings ?? {};
    view = {
      state,
      studentKey: key,
      student: key ? state.students[key] : null,
      clockOffset: settings.clockOffsetMs ?? 0,
      status: { ...status },
      toolkit: {
        controls: Boolean(settings.toolkitOpen),
        labels: Boolean(settings.toolkitOpen),
        reason: settings.toolkitOpen ? null : 'Shared demo controls are closed on this backend. The project owner can open them in the Supabase SQL editor (docs/SUPABASE-SETUP.md, step 6).',
      },
      userId: uid,
    };
  }
  const emit = () => { rebuild(); listeners.forEach((l) => l()); };
  const setStatus = (patch) => { status = { ...status, ...patch }; emit(); };

  function pushNotification(n) {
    const list = readUi('notifications', []);
    if (list.some((x) => x.id === n.id)) return false;
    writeUi('notifications', [...list, n].slice(-50));
    return true;
  }

  function diffEvents(prev, next) {
    if (!prev || !next || prev.profile?.userId !== next.profile?.userId) return;
    const before = new Map((prev.bookings ?? []).map((b) => [b.id, b.state]));
    for (const b of next.bookings ?? []) {
      const was = before.get(b.id);
      if (!was || was === b.state) continue;
      const mineRecently = acted.has(b.id) && Date.now() - acted.get(b.id) < ACTED_WINDOW_MS;
      if (mineRecently || !STATE_TEXT[b.state]) continue;
      const n = { id: `${b.id}:${b.state}`, bookingId: b.id, sessionId: uid, at: now(), text: STATE_TEXT[b.state](b), key: b.state, type: b.state === BOOKING.EXPIRED ? 'EXPIRED' : 'SYNC' };
      if (pushNotification(n)) pendingEvents.push(n);
    }
  }

  async function fetchSnapshot() {
    await ready;
    const t0 = Date.now();
    const { data, error } = await sb.rpc('get_snapshot');
    const t1 = Date.now();
    if (error) throw error;
    skew = data.appNow - Math.round((t0 + t1) / 2);
    return data;
  }

  /**
   * Fetches a new snapshot. Concurrent callers share one request, except `fresh` callers (after a
   * write), who always get a snapshot that STARTED after their write committed.
   */
  function refresh(fresh = false) {
    if (inflight) return fresh ? inflight.then(() => refresh()) : inflight;
    inflight = (async () => {
      try {
        const data = await fetchSnapshot();
        diffEvents(snapshot, data);
        snapshot = data;
        status = { ...status, connection: 'online', lastSyncAt: Date.now(), error: null };
      } catch (e) {
        status = { ...status, connection: snapshot ? 'stale' : 'error', error: friendlyAuthError(e) };
      } finally {
        inflight = null;
        emit();
      }
    })();
    return inflight;
  }

  const scheduleRefresh = () => {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(() => refresh(), 250);
  };

  function subscribeRealtime() {
    if (channel) sb.removeChannel(channel);
    channel = sb.channel(`akl-seat-sync-${Math.random().toString(36).slice(2, 8)}`);
    for (const table of ['seat_status', 'bookings', 'booking_access', 'incidents', 'demo_settings']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, scheduleRefresh);
    }
    channel.subscribe((s) => {
      if (s === 'SUBSCRIBED') { setStatus({ realtime: 'live' }); refresh(); }
      else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') setStatus({ realtime: 'polling' });
    });
  }

  async function call(fn, args, bookingIdForEcho) {
    await ready;
    if (bookingIdForEcho) acted.set(bookingIdForEcho, Date.now());
    const { data, error } = await sb.rpc(fn, args);
    if (error) {
      const message = /permission denied/i.test(error.message)
        ? 'This action needs a demo session. Choose a demo student first.'
        : friendlyAuthError(error);
      return { ok: false, code: 'BACKEND_ERROR', message };
    }
    if (data?.booking?.id) acted.set(data.booking.id, Date.now());
    if (data?.bookingId) acted.set(data.bookingId, Date.now());
    await refresh(true);
    return { ...data, state: view.state };
  }

  /** Makes sure this browser has an anonymous Supabase user, and adopts it for sync. */
  async function ensureSession() {
    await ready;
    let { data } = await sb.auth.getSession();
    if (!data.session) {
      const { error } = await sb.auth.signInAnonymously();
      if (error) return { ok: false, code: 'AUTH_ERROR', message: friendlyAuthError(error) };
      ({ data } = await sb.auth.getSession());
    }
    const next = data.session?.user?.id ?? null;
    if (next !== uid) {
      uid = next;
      subscribeRealtime();
    }
    return { ok: true };
  }

  function onAuthChange(_event, session) {
    const next = session?.user?.id ?? null;
    if (next !== uid) {
      uid = next;
      snapshot = snapshot ? { ...snapshot, profile: null, bookings: [], devices: [] } : null;
      emit();
      // Supabase-js forwards the new token to Realtime; resubscribe so RLS-filtered rows follow the new user.
      setTimeout(() => { subscribeRealtime(); refresh(); }, 0);
    }
  }

  return {
    mode: 'online',
    init() {
      rebuild();
      ready.then(() => sb.auth.getSession()).then(({ data }) => {
        uid = data.session?.user?.id ?? null;
        refresh();
        subscribeRealtime();
        sb.auth.onAuthStateChange(onAuthChange);
      }).catch((e) => setStatus({ connection: 'error', error: friendlyAuthError(e) }));
      pollTimer = setInterval(() => refresh(), POLL_MS);
      if (typeof window !== 'undefined') {
        window.addEventListener('focus', () => refresh());
        window.addEventListener('online', () => refresh());
        document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
      }
    },
    dispose() { clearInterval(pollTimer); if (channel && sb) sb.removeChannel(channel); },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    getView() { if (!view) rebuild(); return view; },
    now,
    refresh: () => refresh(true),

    async signIn(key) {
      await ready;
      const current = snapshot?.profile?.label;
      if (uid && current && studentKeyForLabel(current) !== key) {
        // Switching student on this device = a new anonymous session (a different demo user).
        await sb.auth.signOut({ scope: 'local' });
        uid = null;
      }
      const s = await ensureSession();
      if (!s.ok) { setStatus({ error: s.message }); return s; }
      return call('start_demo_session', { p_label: `Demo Student ${key}` });
    },
    async signOut() {
      await ready;
      await sb.auth.signOut({ scope: 'local' });
      uid = null;
      snapshot = snapshot ? { ...snapshot, profile: null, bookings: [], devices: [] } : null;
      emit();
      refresh();
      return { ok: true };
    },

    /** Called every second by the provider: reminders (client-side, from server times) and expiry nudges. */
    async tick() {
      const t = now();
      const state = view?.state;
      if (!state || !uid) { const ev = pendingEvents; pendingEvents = []; return ev; }
      const fired = readUi('reminders', {});
      let changed = false;
      for (const b of state.bookings.filter((x) => x.sessionId === uid)) {
        if (b.state === BOOKING.HELD && b.graceDeadline && t >= b.graceDeadline + 1000 && !inflight) refresh(); // server expires it
        const due = dueReminders(b, t, fired[b.id] ?? []);
        if (!due.length) continue;
        fired[b.id] = [...(fired[b.id] ?? []), ...due.map((d) => d.key)];
        changed = true;
        for (const d of due) {
          const n = { id: `${b.id}:${d.key}`, bookingId: b.id, sessionId: uid, at: d.at, text: d.text, key: d.key, type: 'REMINDER' };
          if (pushNotification(n)) pendingEvents.push(n);
        }
      }
      if (changed) { writeUi('reminders', fired); emit(); }
      const ev = pendingEvents;
      pendingEvents = [];
      return ev;
    },

    actions: {
      reserve: ({ seatId, startAt, reservationReason, rulesAccepted }) => call(RPC.reserve, { p_seat_id: seatId, p_start_ms: startAt ?? null, p_reservation_reason: reservationReason ?? null, p_rules_accepted: rulesAccepted === true }),
      cancel: ({ bookingId }) => call(RPC.cancel, { p_booking_id: bookingId }, bookingId),
      checkIn: ({ token = null, seatNumber = null, method, requestId }) =>
        call(RPC.checkIn, { p_token: token, p_seat_number: seatNumber, p_method: method, p_request_id: requestId }),
      checkout: ({ bookingId, method = 'SESSION_CONTROL' }) => call(RPC.checkout, { p_booking_id: bookingId, p_method: method }, bookingId),
      requestRenewal: ({ bookingId }) => call(RPC.requestRenewal, { p_booking_id: bookingId }, bookingId),
      reportProblem: ({ seatId, reason, note }) => call(RPC.reportProblem, { p_seat_id: seatId, p_reason: reason, p_note: note ?? '' }),
      createHandoff: ({ bookingId }) => call(RPC.createHandoff, { p_booking_id: bookingId }),
      async redeemHandoff(token) {
        const s = await ensureSession();
        if (!s.ok) return s;
        return call(RPC.redeemHandoff, { p_token: token });
      },
      revokeDevice: ({ bookingId, userId }) => call(RPC.revokeDevice, { p_booking_id: bookingId, p_user_id: userId }),
    },

    demo: {
      simulateWalk: () => call('sim_verification_walk', {}),
      setClockOffset: (ms) => call('set_demo_controls', { p_clock_offset_ms: Math.round(ms), p_calendar: null, p_outage: null }),
      setCalendar: (c) => call('set_demo_controls', { p_clock_offset_ms: null, p_calendar: c, p_outage: null }),
      setOutage: (on) => call('set_demo_controls', { p_clock_offset_ms: null, p_calendar: null, p_outage: Boolean(on) }),
      reset: () => call('reset_demo', {}),
      labels: async () => {
        await ready;
        const { data, error } = await sb.rpc('demo_seat_labels');
        if (error) return { ok: false, code: 'BACKEND_ERROR', message: friendlyAuthError(error) };
        return data;
      },
      audit: async () => {
        await ready;
        const { data, error } = await sb.rpc('recent_audit', { p_limit: 60 });
        if (error) return { ok: false, code: 'BACKEND_ERROR', message: friendlyAuthError(error) };
        return data;
      },
    },
  };
}
