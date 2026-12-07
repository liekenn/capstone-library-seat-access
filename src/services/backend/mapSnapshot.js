import { DEMO_STUDENTS } from '../../domain/engine.js';

/**
 * Maps the server snapshot (public.get_snapshot) into the state shape used by the UI and the
 * pure domain helpers (effectiveStatus, areaSummary, activeBookingForSession, ...).
 * The SERVER stays authoritative: this mapping is only used to render and to pre-explain refusals.
 *
 * - Bookings this device may act on (owner or redeemed handoff) get sessionId = this device's user id.
 * - Every other active claim becomes an anonymous placeholder (sessionId 'other', no identity),
 *   built from the public seat_status claim columns, so HELD/OCCUPIED and hold caps render everywhere.
 */
export const OTHER_SESSION = 'other';

export function studentKeyForLabel(label) {
  const m = /Demo Student ([ABC])\b/.exec(label ?? '');
  return m ? m[1] : null;
}

export function mapSnapshot(snap, { notifications = [], remindersFired = {} } = {}) {
  const uid = snap?.profile?.userId ?? null;
  const label = snap?.profile?.label ?? null;
  const key = studentKeyForLabel(label);

  const mine = (snap?.bookings ?? []).map((b) => ({ ...b, sessionId: uid }));
  const mineActiveSeats = new Set(mine.filter((b) => b.state === 'HELD' || b.state === 'CHECKED_IN').map((b) => b.seatId));

  const seats = {};
  const others = [];
  for (const [seatId, s] of Object.entries(snap?.seats ?? {})) {
    seats[seatId] = { status: s.status, verifiedAt: s.verifiedAt, evidence: s.evidence, reason: s.reason, incidentId: s.incidentId ?? null };
    if (s.claimState && !mineActiveSeats.has(seatId)) {
      others.push({
        id: `claim:${seatId}`, seatId, areaId: seatId.split('-').slice(0, 2).join('-'), seatType: null,
        sessionId: OTHER_SESSION, studentLabel: 'Another demo session', kind: s.claimKind, state: s.claimState,
        createdAt: s.claimCreatedAt, startAt: s.claimStartAt, graceDeadline: s.claimGraceDeadline,
        checkedInAt: s.claimCheckedInAt, sessionEnd: s.claimSessionEnd, endedAt: null,
        flags: [], renewal: null, history: [], anonymous: true,
      });
    }
  }

  const students = Object.fromEntries(DEMO_STUDENTS.map((k) => [k, { label: `Demo Student ${k}`, sessionId: null }]));
  if (uid) {
    const k = key ?? 'L';
    students[k] = { label: label ?? 'Demo Student', sessionId: uid };
  }

  return {
    schemaVersion: 1,
    online: true,
    demoPractice: Boolean(snap?.settings?.demoPractice),
    calendar: snap?.settings?.calendar ?? 'term',
    outage: Boolean(snap?.settings?.outage),
    fixtureLoadedAt: snap?.settings?.fixtureLoadedAt ?? null,
    seats,
    bookings: [...mine, ...others],
    incidents: (snap?.incidents ?? []).map((i) => ({ ...i, reporterSessionId: i.mine ? uid : OTHER_SESSION })),
    devices: snap?.devices ?? [],
    notifications,
    remindersFired,
    usedRequestIds: [],
    audit: [],
    counters: {},
    students,
  };
}
