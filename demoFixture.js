import { PHASE1_SEATS } from './registry.js';
import { PHYSICAL } from '../domain/constants.js';

/**
 * SIMULATED VERIFIED FIXTURE.
 * Report Table 6.10: every Phase 1 position starts the day as UNKNOWN until a dated check.
 * To demonstrate the journey, this fixture plays the role of a verification walk.
 * It is invented sample data – it is NOT live or historical library occupancy.
 */

// Small seeded PRNG (mulberry32) so the fixture is identical on every reset.
function mulberry32(a) {
  return () => {
    let t = (a += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fixed values used by the scenario walkthroughs of Table 6.11.
const PINNED = {
  'ML-IND-017': PHYSICAL.AVAILABLE,
  'ML-PC-03': PHYSICAL.AVAILABLE,
  'ML-PC-01': PHYSICAL.OCCUPIED,
  'ML-PC-02': PHYSICAL.AVAILABLE,
  'ML-PC-04': PHYSICAL.AVAILABLE,
  'ML-PC-05': PHYSICAL.OCCUPIED,
  'ML-PC-06': PHYSICAL.AVAILABLE,
  'ML-G6-T2-4': PHYSICAL.BELONGINGS_ONLY,
  'ML-CUB-C3-B': PHYSICAL.AVAILABLE,
  'ML-IND-039': PHYSICAL.OUT_OF_SERVICE,
  'ML-IND-040': PHYSICAL.UNKNOWN,
};

export function buildFixture(now) {
  const rand = mulberry32(20260923);
  const seats = {};
  for (const seat of PHASE1_SEATS) {
    let status = PINNED[seat.seatId];
    if (!status) {
      const r = rand();
      if (r < 0.5) status = PHYSICAL.AVAILABLE;
      else if (r < 0.8) status = PHYSICAL.OCCUPIED;
      else if (r < 0.88) status = PHYSICAL.BELONGINGS_ONLY;
      else if (r < 0.95) status = PHYSICAL.TEMPORARILY_UNATTENDED;
      else status = PHYSICAL.UNKNOWN;
    }
    seats[seat.seatId] = status === PHYSICAL.UNKNOWN
      ? { status, verifiedAt: null, evidence: 'NOT_VERIFIED', reason: 'Not reached in the simulated walk' }
      : { status, verifiedAt: now, evidence: 'SIMULATED_FIXTURE', reason: null };
  }
  return seats;
}
