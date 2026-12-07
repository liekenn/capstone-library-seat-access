/** Booking (reservation record) states – report Section 6.1.2, Table 6.1. */
export const BOOKING = {
  REQUESTED: 'REQUESTED',
  HELD: 'HELD',
  CHECKED_IN: 'CHECKED_IN',
  CHECKED_OUT: 'CHECKED_OUT',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  DISPUTED: 'DISPUTED',
};

export const ACTIVE_BOOKING_STATES = [BOOKING.HELD, BOOKING.CHECKED_IN];

/** Physical seat status – independent of booking state (Section 6.1.2). */
export const PHYSICAL = {
  AVAILABLE: 'AVAILABLE',
  OCCUPIED: 'OCCUPIED',
  BELONGINGS_ONLY: 'BELONGINGS_ONLY',
  TEMPORARILY_UNATTENDED: 'TEMPORARILY_UNATTENDED',
  HELD: 'HELD',
  OUT_OF_SERVICE: 'OUT_OF_SERVICE',
  UNKNOWN: 'UNKNOWN',
};

export const PHYSICAL_ORDER = [
  PHYSICAL.AVAILABLE,
  PHYSICAL.OCCUPIED,
  PHYSICAL.BELONGINGS_ONLY,
  PHYSICAL.HELD,
  PHYSICAL.TEMPORARILY_UNATTENDED,
  PHYSICAL.OUT_OF_SERVICE,
  PHYSICAL.UNKNOWN,
];

export const PHYSICAL_LABEL = {
  AVAILABLE: 'Available',
  OCCUPIED: 'Occupied',
  BELONGINGS_ONLY: 'Belongings only',
  TEMPORARILY_UNATTENDED: 'Temporarily away',
  HELD: 'Held',
  OUT_OF_SERVICE: 'Out of service',
  UNKNOWN: 'Unknown',
};

export const BOOKING_LABEL = {
  REQUESTED: 'Requested',
  HELD: 'Held',
  CHECKED_IN: 'Checked in',
  CHECKED_OUT: 'Checked out',
  CANCELLED: 'Cancelled',
  EXPIRED: 'Expired',
  DISPUTED: 'Disputed',
};

/** Evidence sources (Section 6.2.3). The display never treats them as equivalent physical truth. */
export const EVIDENCE = {
  SIMULATED_FIXTURE: 'Simulated verification (demo fixture, not a real staff audit)',
  BOOKING_RECORD: 'Booking record (digital claim, not a physical check)',
  USER_CHECKIN_SIGNAL: 'User check-in signal',
  BOOKING_EXPIRED_UNVERIFIED: 'Booking expired – physical state not verified',
  HOLD_CANCELLED_UNVERIFIED: 'Hold cancelled – physical state not verified',
  CHECKOUT_AWAITING_VERIFICATION: 'Checked out – awaiting physical verification',
  STUDENT_REPORT_PENDING: 'Student report – pending staff verification',
  CLOSING_RESET: 'Library closing – reset until the next opening check',
  NOT_VERIFIED: 'No verification recorded',
  NOT_IN_PILOT: 'Outside the Phase 1 pilot – not audited in this prototype',
};

export const REPORT_REASONS = {
  OCCUPIED_BY_OTHER: { label: 'Seat is occupied by someone else', disputes: true },
  BELONGINGS_ONLY: { label: 'Only belongings on the seat', disputes: true },
  BROKEN: { label: 'Seat or equipment is broken / unusable', disputes: true },
  CANNOT_SCAN: { label: 'I cannot scan the QR code', disputes: false },
  OTHER: { label: 'Other problem', disputes: false },
};
