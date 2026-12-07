/**
 * Seating areas from report Table 6.7 (registry) and Table 6.8 (capacity allocation).
 * Counts are library-reported and team-confirmed (Table 6.7A), not a seat-by-seat audit.
 */
export const SEAT_TYPES = {
  INDIVIDUAL: { id: 'INDIVIDUAL', label: 'Individual', long: 'Individual – no computer' },
  WITH_PC: { id: 'WITH_PC', label: 'With PC', long: 'Individual – with computer' },
  CUBICLE: { id: 'CUBICLE', label: 'Cubicle', long: 'Shared table – 2 seats (cubicle)' },
  GROUP6: { id: 'GROUP6', label: 'Group (6)', long: 'Group table – 6 chairs' },
};

export const PHASE = { ONE: 'PHASE_1', TWO: 'PHASE_2', EXCLUDED: 'EXCLUDED' };

export const AREAS = [
  {
    id: 'ML-IND', name: 'Individual Study Area', location: 'Main Library', phase: PHASE.ONE,
    seatType: 'INDIVIDUAL', count: 40, holdCap: 20,
    scheme: 'ML-IND-001 to ML-IND-040',
    blurb: 'Quiet single desks without a computer. The largest Phase 1 area.',
  },
  {
    id: 'ML-PC', name: 'Computer Area', location: 'Main Library', phase: PHASE.ONE,
    seatType: 'WITH_PC', count: 6, holdCap: 3,
    scheme: 'ML-PC-01 to ML-PC-06 (5 computers + 1 HukumOnline collaboration computer)',
    blurb: 'Individual positions with a library computer.',
  },
  {
    id: 'ML-CUB', name: 'Cubicle Area', location: 'Main Library', phase: PHASE.ONE,
    seatType: 'CUBICLE', count: 14, holdCap: 7,
    scheme: 'Cubicles C1–C7, positions A and B (ML-CUB-C1-A to ML-CUB-C7-B)',
    blurb: 'Seven two-seat cubicles. Positions A and B are reserved separately.',
  },
  {
    id: 'ML-G6', name: 'Group Tables (6 chairs)', location: 'Main Library', phase: PHASE.ONE,
    seatType: 'GROUP6', count: 24, holdCap: 12,
    scheme: 'Tables T1–T4, chairs 1–6 (ML-G6-T1-1 to ML-G6-T4-6)',
    blurb: 'Four tables of six chairs. Each chair is reserved individually; no whole-table holds.',
  },
  { id: 'ML-G5', name: 'Group Tables (5 chairs)', location: 'Main Library', phase: PHASE.TWO, count: 10, scheme: 'T1–T2, positions 1–5' },
  { id: 'ML-SOF', name: 'Sofas', location: 'Main Library', phase: PHASE.TWO, count: 37, scheme: 'Shared sofas S1–S7 (5,4,4,3,3,7,7) and individual sofas I1–I4' },
  { id: 'ML-DSC', name: 'Discussion Rooms 1–2', location: 'Main Library', phase: PHASE.TWO, count: 14, scheme: 'Rooms R1 and R2, 7 chairs each' },
  { id: 'ML-SVC', name: 'Service Computers', location: 'Main Library', phase: PHASE.EXCLUDED, count: 4, scheme: 'ML-SVC-01 to ML-SVC-04 (3 circulation, 1 Bank Indonesia Library)' },
  { id: 'LC-G8', name: 'Group Tables (8 chairs)', location: 'Library Corner', phase: PHASE.TWO, count: 16, scheme: 'T1–T2, positions 1–8' },
  { id: 'LC-DSC', name: 'Discussion Rooms 3–6', location: 'Library Corner', phase: PHASE.TWO, count: 34, scheme: 'Rooms R3 (6), R4 (8), R5 (12), R6 (8)' },
];

export const PHASE1_AREAS = AREAS.filter((a) => a.phase === PHASE.ONE);
export const areaById = (id) => AREAS.find((a) => a.id === id);
