/**
 * Parameter register for the controlled prototype.
 *
 * Every value carries its provenance so the UI can show it next to the rule:
 *  - REPORT_PROPOSED: proposed in the v4 report, NOT approved library policy.
 *  - REPORT_CONFIRMED: stated in the v4 report as confirmed (published library hours).
 *  - DEMO_ASSUMPTION: chosen for this academic demo only, because the report leaves it open.
 */
export const PROVENANCE = {
  REPORT_PROPOSED: 'Proposed in report – not approved library policy',
  REPORT_CONFIRMED: 'Confirmed in report',
  DEMO_ASSUMPTION: 'Demo assumption – not in report, configurable',
};

const MIN = 60 * 1000;

export const POLICY = {
  arrivalGraceMs: {
    value: 15 * MIN,
    label: 'Arrival grace after reserved start time',
    display: '15 minutes',
    provenance: 'REPORT_PROPOSED',
    source: 'Section 5.2.1; Table 6.2; test T03',
  },
  maxSessionMs: {
    value: 180 * MIN,
    label: 'Maximum session after valid check-in',
    display: 'Up to 3 hours (ends earlier at closing time)',
    provenance: 'REPORT_PROPOSED',
    source: 'Section 5.2.1; Table 6.2',
  },
  remindersBeforeEndMs: {
    value: [30 * MIN, 15 * MIN, 5 * MIN],
    label: 'Session reminders',
    display: '30, 15 and 5 minutes before end, and at expiry',
    provenance: 'REPORT_PROPOSED',
    source: 'Table 6.2',
  },
  repeatAfterExpiryMs: {
    value: 15 * MIN,
    label: 'Repeat reminder while a session stays open after its end',
    display: 'Every 15 minutes until checkout',
    provenance: 'REPORT_PROPOSED',
    source: 'Section 5.2.1',
  },
  holdCapShare: {
    value: 0.5,
    label: 'Advance-hold cap per area',
    display: '50% of each Phase 1 area (20 / 3 / 7 / 12; total 42)',
    provenance: 'REPORT_PROPOSED',
    source: 'Table 6.8; test T13',
  },
  freshnessLimitMs: {
    value: 20 * MIN,
    label: 'Maximum age of a verified status before it is treated as UNKNOWN',
    display: '20 minutes',
    provenance: 'DEMO_ASSUMPTION',
    source: 'Table 6.2 requires a limit but leaves it uncalibrated',
  },
  bookingHorizonMs: {
    value: 60 * MIN,
    label: 'How far ahead a start time can be chosen',
    display: 'Same day, from now up to 60 minutes ahead',
    provenance: 'DEMO_ASSUMPTION',
    source: 'Not specified in report',
  },
  startStepMs: {
    value: 15 * MIN,
    label: 'Start-time options',
    display: 'Now, or in 15-minute steps',
    provenance: 'DEMO_ASSUMPTION',
    source: 'Not specified in report',
  },
  earlyCheckInMs: {
    value: 0,
    label: 'Check-in before the reserved start time',
    display: 'Not allowed: the window opens at the start time',
    provenance: 'DEMO_ASSUMPTION',
    source: 'Section 5.2.1 only states that early booking must not start the grace clock',
  },
  sessionEndCappedAtClosing: {
    value: true,
    label: 'Session end when closing time comes first',
    display: 'Session ends at closing time',
    provenance: 'DEMO_ASSUMPTION',
    source: 'Table 6.10 closes all sessions at closing; the cap itself is an interpretation',
  },
};

/** Published opening hours (Table 4.7 C4, Table 6.10). Minutes after midnight. */
export const OPENING_HOURS = {
  term: { open: 8 * 60, close: 20 * 60 + 30, label: 'Monday–Friday 08:00–20:30' },
  break: { open: 8 * 60, close: 16 * 60 + 30, label: 'Semester break: Monday–Friday 08:00–16:30' },
  closedNote: 'Closed on Saturdays, Sundays and public holidays',
  provenance: 'REPORT_CONFIRMED',
  source: 'Table 4.7 (C4); Table 6.10',
};

export const value = (key) => POLICY[key].value;
