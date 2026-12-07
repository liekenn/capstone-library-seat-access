import { describe, expect, it } from 'vitest';
import { createInitialState, reserve, checkIn } from '../../src/domain/engine.js';
import { effectiveStatus } from '../../src/domain/seatStatus.js';
import { SHARED_DEMO_QR_TOKEN } from '../../src/services/qrToken.js';
import { isOpen } from '../../src/domain/time.js';

const now = Date.UTC(2026, 11, 7, 14, 37); // Monday 21:37 WIB, after library closing.

describe('Academic 24/7 Practice Mode (not real library rules)', () => {
  it('allows demo-only opening outside published hours', () => {
    expect(isOpen(now, 'term')).toBe(false);
    expect(isOpen(now, 'term', true)).toBe(true);
  });
  it('allows owned QR check-in directly for a future reserved start; prevents others', () => {
    const s = createInitialState(now);
    s.demoPractice = true;
    const owner = s.students.A.sessionId;
    const other = s.students.B.sessionId;
    const seat = 'ML-PC-03';
    s.seats[seat] = { status: 'AVAILABLE', verifiedAt: now - 60*60_000, evidence: 'SIMULATED_FIXTURE' };
    expect(effectiveStatus(s, seat, now).status).toBe('AVAILABLE');
    const held = reserve(s, { sessionId: owner, seatId: seat, startAt: now + 30*60_000 }, now);
    expect(held.ok).toBe(true);
    const wrong = checkIn(held.state, { sessionId: other, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: 'practice-bad-1234' }, now + 1000);
    expect(wrong.ok).toBe(false);
    const ok = checkIn(held.state, { sessionId: owner, token: SHARED_DEMO_QR_TOKEN, method: 'QR_CAMERA', requestId: 'practice-good-1234' }, now + 2000);
    expect(ok.ok).toBe(true);
    expect(ok.booking.state).toBe('CHECKED_IN');
    expect(ok.booking.sessionEnd).toBeGreaterThan(now + 2*60*60_000);
  });
});
