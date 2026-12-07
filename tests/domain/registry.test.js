import { describe, expect, it } from 'vitest';
import { REGISTRY, PHASE1_SEATS, seatById, seatByToken, tokenForSeat } from '../../src/data/registry.js';
import { AREAS, PHASE1_AREAS } from '../../src/data/areas.js';

describe('Seat registry (Table 6.7, Section 6.5.1)', () => {
  it('has 199 records = 189 seats + 10 computer stations', () => {
    expect(REGISTRY).toHaveLength(199);
    const computers = REGISTRY.filter((r) => ['ML-PC', 'ML-SVC'].includes(r.areaId));
    expect(computers).toHaveLength(10);
  });
  it('has 195 student positions; 84 Phase 1 and 111 Phase 2', () => {
    expect(REGISTRY.filter((r) => r.phase !== 'EXCLUDED')).toHaveLength(195);
    expect(PHASE1_SEATS).toHaveLength(84);
    expect(REGISTRY.filter((r) => r.phase === 'PHASE_2')).toHaveLength(111);
  });
  it('matches every area count in Table 6.7', () => {
    for (const a of AREAS) expect(REGISTRY.filter((r) => r.areaId === a.id)).toHaveLength(a.count);
  });
  it('uses the report ID scheme', () => {
    expect(seatById('ML-IND-001')).toBeTruthy();
    expect(seatById('ML-IND-040')).toBeTruthy();
    expect(seatById('ML-PC-06').note).toMatch(/HukumOnline/);
    expect(seatById('ML-CUB-C3-B')).toBeTruthy();
    expect(seatById('ML-G6-T2-4')).toBeTruthy();
    expect(seatById('ML-G6-T4-6')).toBeTruthy();
    expect(seatById('ML-IND-041')).toBeNull();
  });
  it('caps are 50% of each Phase 1 area: 20 / 3 / 7 / 12 = 42', () => {
    expect(PHASE1_AREAS.map((a) => a.holdCap)).toEqual([20, 3, 7, 12]);
    expect(PHASE1_AREAS.reduce((n, a) => n + a.holdCap, 0)).toBe(42);
  });
  it('gives QR tokens only to Phase 1 seats, deterministic and opaque', () => {
    expect(REGISTRY.filter((r) => r.qrToken)).toHaveLength(84);
    expect(tokenForSeat('ML-IND-017')).toBe(seatById('ML-IND-017').qrToken);
    expect(seatByToken(seatById('ML-G6-T2-4').qrToken).seatId).toBe('ML-G6-T2-4');
    expect(seatById('ML-IND-017').qrToken).toMatch(/^q[a-z0-9]{10,}$/);
  });
  it('starts audit fields empty (Table 6.7A)', () => {
    expect(PHASE1_SEATS.every((s) => s.isServiceable === null && s.accessibleFeature === null)).toBe(true);
  });
});
