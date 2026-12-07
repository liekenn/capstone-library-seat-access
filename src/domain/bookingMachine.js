import { BOOKING } from './constants.js';

/**
 * Booking lifecycle (report Section 6.1.2, Table 6.1):
 * REQUESTED → HELD → CHECKED_IN → CHECKED_OUT, with CANCELLED / EXPIRED / DISPUTED.
 * REQUESTED → CHECKED_IN is used only for walk-in check-in without a hold (Table 6.8, T17).
 */
export const TRANSITIONS = {
  [BOOKING.REQUESTED]: [BOOKING.HELD, BOOKING.CHECKED_IN, BOOKING.CANCELLED],
  [BOOKING.HELD]: [BOOKING.CHECKED_IN, BOOKING.EXPIRED, BOOKING.CANCELLED, BOOKING.DISPUTED],
  [BOOKING.CHECKED_IN]: [BOOKING.CHECKED_OUT, BOOKING.DISPUTED],
  [BOOKING.CHECKED_OUT]: [],
  [BOOKING.CANCELLED]: [],
  [BOOKING.EXPIRED]: [],
  [BOOKING.DISPUTED]: [],
};

export const canTransition = (from, to) => (TRANSITIONS[from] ?? []).includes(to);

/** Returns a new booking object in state `to`, or throws if the transition is not allowed. */
export function transition(booking, to, at, note = null) {
  if (!canTransition(booking.state, to)) {
    throw new Error(`Illegal booking transition ${booking.state} → ${to} for ${booking.id}`);
  }
  return {
    ...booking,
    state: to,
    history: [...booking.history, { from: booking.state, to, at, note }],
  };
}
