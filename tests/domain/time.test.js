import { describe, expect, it } from 'vitest';
import { closingAt, formatTime, isOpen, nextWeekdayAt } from '../../src/domain/time.js';

const wib = (y, m, d, hh, mm) => Date.UTC(y, m - 1, d, hh - 7, mm);

describe('Opening hours in WIB (Table 4.7 C4)', () => {
  it('is open Monday 08:00 and closed at 20:30', () => {
    expect(isOpen(wib(2026, 12, 7, 8, 0))).toBe(true);
    expect(isOpen(wib(2026, 12, 7, 7, 59))).toBe(false);
    expect(isOpen(wib(2026, 12, 7, 20, 29))).toBe(true);
    expect(isOpen(wib(2026, 12, 7, 20, 30))).toBe(false);
  });
  it('is closed on Saturday and Sunday', () => {
    expect(isOpen(wib(2026, 12, 12, 12, 0))).toBe(false);
    expect(isOpen(wib(2026, 12, 13, 12, 0))).toBe(false);
  });
  it('closes at 16:30 in the semester break', () => {
    expect(isOpen(wib(2026, 12, 7, 16, 29), 'break')).toBe(true);
    expect(isOpen(wib(2026, 12, 7, 16, 30), 'break')).toBe(false);
    expect(formatTime(closingAt(wib(2026, 12, 7, 9, 0), 'break'))).toBe('16:30');
  });
  it('finds the next weekday 12:30 from a Saturday', () => {
    expect(nextWeekdayAt(wib(2026, 12, 12, 10, 0), 12, 30)).toBe(wib(2026, 12, 14, 12, 30));
  });
});
