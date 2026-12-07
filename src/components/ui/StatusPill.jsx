import { CircleHelp } from 'lucide-react';
import { BOOKING_LABEL, PHYSICAL_LABEL } from '../../domain/constants.js';
import { STATUS_ICON } from './statusIcons.js';

/** Physical seat status: colour + icon + text, never colour alone. */
export function StatusPill({ status, size, suffix }) {
  const Icon = STATUS_ICON[status] ?? CircleHelp;
  return (
    <span className={`status-pill${size === 'lg' ? ' lg' : ''}`} data-status={status}>
      <Icon aria-hidden="true" />
      {PHYSICAL_LABEL[status] ?? status}
      {suffix}
    </span>
  );
}

/** Booking (reservation record) state – deliberately styled differently from physical status. */
export function BookingPill({ state, id }) {
  return (
    <span className="booking-pill" data-state={state} title="Booking state (reservation record)">
      {id ? `${id} · ` : ''}
      {BOOKING_LABEL[state] ?? state}
    </span>
  );
}
