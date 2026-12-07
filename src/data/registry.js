import { AREAS, PHASE } from './areas.js';

/**
 * Seat registry generated from the ID scheme in report Section 6.5.1 / Table 6.7.
 * 199 records: 189 seats + 10 computer stations. Only the 84 Phase 1 positions get a QR token.
 */

const pad = (n, w) => String(n).padStart(w, '0');

function phase1Ids(area) {
  switch (area.id) {
    case 'ML-IND':
      return Array.from({ length: 40 }, (_, i) => ({ id: `ML-IND-${pad(i + 1, 3)}`, unit: null, position: i + 1 }));
    case 'ML-PC':
      return Array.from({ length: 6 }, (_, i) => ({
        id: `ML-PC-${pad(i + 1, 2)}`, unit: null, position: i + 1,
        note: i === 5 ? 'HukumOnline collaboration computer' : null,
      }));
    case 'ML-CUB':
      return Array.from({ length: 7 }, (_, c) => ['A', 'B'].map((p) => ({
        id: `ML-CUB-C${c + 1}-${p}`, unit: `C${c + 1}`, position: p,
      }))).flat();
    case 'ML-G6':
      return Array.from({ length: 4 }, (_, t) => Array.from({ length: 6 }, (_, k) => ({
        id: `ML-G6-T${t + 1}-${k + 1}`, unit: `T${t + 1}`, position: k + 1,
      }))).flat();
    default:
      return [];
  }
}

function otherIds(area) {
  switch (area.id) {
    case 'ML-G5':
      return [1, 2].flatMap((t) => [1, 2, 3, 4, 5].map((k) => `ML-G5-T${t}-${k}`));
    case 'ML-SOF': {
      const shared = [5, 4, 4, 3, 3, 7, 7].flatMap((n, s) => Array.from({ length: n }, (_, k) => `ML-SOF-S${s + 1}-${k + 1}`));
      const single = [1, 2, 3, 4].map((i) => `ML-SOF-I${i}`);
      return [...shared, ...single];
    }
    case 'ML-DSC':
      return [1, 2].flatMap((r) => Array.from({ length: 7 }, (_, k) => `ML-DSC-R${r}-${k + 1}`));
    case 'ML-SVC':
      return [1, 2, 3, 4].map((i) => `ML-SVC-${pad(i, 2)}`);
    case 'LC-G8':
      return [1, 2].flatMap((t) => Array.from({ length: 8 }, (_, k) => `LC-G8-T${t}-${k + 1}`));
    case 'LC-DSC':
      return [[3, 6], [4, 8], [5, 12], [6, 8]].flatMap(([r, n]) => Array.from({ length: n }, (_, k) => `LC-DSC-R${r}-${k + 1}`));
    default:
      return [];
  }
}

/** Deterministic 53-bit string hash (cyrb53). Used only to derive opaque demo tokens. */
function cyrb53(str, seed = 0) {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i += 1) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

// Demo-only secret. In a static site it ships to the browser, so it is obfuscation, not security.
const TOKEN_SEED = 'akl-qr-demo-2026';

export function tokenForSeat(seatId) {
  const a = cyrb53(`${TOKEN_SEED}|${seatId}`, 7).toString(36);
  const b = cyrb53(`${seatId}|${TOKEN_SEED}`, 13).toString(36);
  return `q${(a + b).replace(/[^a-z0-9]/g, '').slice(0, 15)}`;
}

function buildRegistry() {
  const records = [];
  for (const area of AREAS) {
    if (area.phase === PHASE.ONE) {
      for (const s of phase1Ids(area)) {
        records.push({
          seatId: s.id, areaId: area.id, seatType: area.seatType, phase: area.phase,
          unit: s.unit, position: s.position, note: s.note ?? null,
          qrToken: tokenForSeat(s.id),
          // Fields from Section 6.2.1 that stay empty until a dated audit (Table 6.7A).
          isServiceable: null, accessibleFeature: null,
        });
      }
    } else {
      for (const id of otherIds(area)) {
        records.push({
          seatId: id, areaId: area.id, seatType: null, phase: area.phase,
          unit: null, position: null, note: null, qrToken: null,
          isServiceable: null, accessibleFeature: null,
        });
      }
    }
  }
  return records;
}

export const REGISTRY = buildRegistry();
export const PHASE1_SEATS = REGISTRY.filter((r) => r.phase === PHASE.ONE);
const byId = new Map(REGISTRY.map((r) => [r.seatId, r]));
const byToken = new Map(PHASE1_SEATS.map((r) => [r.qrToken, r]));

export const seatById = (id) => byId.get(id) ?? null;
/** Resolve an opaque QR token to its seat (server-side in a real deployment). */
export const seatByToken = (token) => byToken.get(token) ?? null;
export const seatsInArea = (areaId) => REGISTRY.filter((r) => r.areaId === areaId);
