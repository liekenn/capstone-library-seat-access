/**
 * QR payload helpers. A seat label encodes a check-in URL that carries only an opaque token
 * (report Section 6.5.1): the seat ID is never in the QR content.
 */
export function checkInUrlForToken(token) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/c/${token}`;
}

export const SHARED_DEMO_QR_TOKEN = 'qaklshared2026demo';

/** Accepts a full check-in URL or a bare token; returns the token or null. */
export function extractToken(text) {
  const raw = String(text ?? '').trim();
  if (!raw) return null;
  const m = raw.match(/#\/c\/([a-z0-9]+)/i);
  if (m) return m[1];
  if (/^[qs][a-z0-9]{8,}$/i.test(raw)) return raw;
  return null;
}

export const newRequestId = () =>
  globalThis.crypto?.randomUUID?.() ?? `req-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Booking-handoff link (device transfer). Separate route (#/h/) from seat check-in (#/c/). */
export function handoffUrlForToken(token) {
  const { origin, pathname } = window.location;
  return `${origin}${pathname}#/h/${token}`;
}

/** Returns a handoff token from a full handoff URL, or null. Never confused with a seat token. */
export function extractHandoffToken(text) {
  const m = String(text ?? '').trim().match(/#\/h\/(h[0-9a-f]{64})\b/i);
  return m ? m[1] : null;
}
