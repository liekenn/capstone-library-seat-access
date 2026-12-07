import { OPENING_HOURS } from '../config/policy.js';

/**
 * Library-local time helpers. The library is in Indonesia (WIB, UTC+7, no daylight saving),
 * so all opening-hour checks use WIB regardless of the visitor's own time zone.
 */
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

export function libParts(ms) {
  const d = new Date(ms + WIB_OFFSET_MS);
  return {
    dow: d.getUTCDay(),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    dayStartMs: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - WIB_OFFSET_MS,
  };
}

const hoursFor = (calendar) => OPENING_HOURS[calendar === 'break' ? 'break' : 'term'];

export function isWeekday(ms) {
  const { dow } = libParts(ms);
  return dow >= 1 && dow <= 5;
}

export function isOpen(ms, calendar = 'term', practiceMode = false) {
  if (practiceMode) return true; // Academic practice is deliberately available 24/7.
  const { minutes } = libParts(ms);
  const h = hoursFor(calendar);
  return isWeekday(ms) && minutes >= h.open && minutes < h.close;
}

/** Closing time (ms) on the library day that contains `ms`. */
export function closingAt(ms, calendar = 'term', practiceMode = false) {
  if (practiceMode) return ms + 48 * 60 * MINUTE; // Demo future holds survive until their check-in deadline.
  return libParts(ms).dayStartMs + hoursFor(calendar).close * MINUTE;
}

export function openingAt(ms, calendar = 'term') {
  return libParts(ms).dayStartMs + hoursFor(calendar).open * MINUTE;
}

/** Next weekday at hh:mm WIB strictly after `ms` (or today if still ahead). */
export function nextWeekdayAt(ms, hh, mm) {
  let { dayStartMs } = libParts(ms);
  for (let i = 0; i < 8; i += 1) {
    const candidate = dayStartMs + (hh * 60 + mm) * MINUTE;
    if (candidate > ms && isWeekday(candidate)) return candidate;
    dayStartMs += DAY;
  }
  return ms;
}

const pad = (n) => String(n).padStart(2, '0');

export function formatTime(ms) {
  if (ms == null) return '—';
  const d = new Date(ms + WIB_OFFSET_MS);
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDateTime(ms) {
  if (ms == null) return '—';
  const d = new Date(ms + WIB_OFFSET_MS);
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}, ${formatTime(ms)} WIB`;
}

export function formatDuration(ms) {
  const neg = ms < 0;
  const total = Math.floor(Math.abs(ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const body = h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  return neg ? `-${body}` : body;
}

export function formatAge(ms) {
  if (ms == null) return 'never';
  const m = Math.floor(ms / MINUTE);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return `${h} h ${m % 60} min ago`;
}


/** Convert an HH:mm clock in the library's WIB timezone to today's epoch milliseconds.
 * Invalid or empty inputs produce NaN, never an unintended current-time booking.
 */
export function parseLibraryClock(clock, now, practiceMode = false) {
  if (typeof clock !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(clock)) return NaN;
  const [hh, mm] = clock.split(':').map(Number);
  let at = libParts(now).dayStartMs + (hh * 60 + mm) * MINUTE;
  // Demo bookings made around midnight can pick 00:01 of the next day.
  if (practiceMode && at < now - MINUTE) at += DAY; // Any past HH:mm becomes its next occurrence.
  return at;
}

/** One minute after the current minute (avoids already-past default start times). */
export function nextMinuteClock(now) {
  return formatTime(Math.floor(now / MINUTE) * MINUTE + MINUTE);
}
