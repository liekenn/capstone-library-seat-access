import { Link } from 'react-router-dom';
import { effectiveStatus } from '../../domain/seatStatus.js';
import { PHYSICAL_LABEL } from '../../domain/constants.js';
import { seatsInArea } from '../../data/registry.js';
import { STATUS_ICON } from '../ui/statusIcons.js';

function SeatTile({ seat, st, dim, mine, label }) {
  const Icon = STATUS_ICON[st.status];
  return (
    <Link
      to={`/seat/${seat.seatId}`}
      className={`seat${dim ? ' dim' : ''}${mine ? ' mine' : ''}`}
      data-status={st.status}
      aria-label={`${seat.seatId}, ${PHYSICAL_LABEL[st.status]}${mine ? ', your booking' : ''}`}
      title={`${seat.seatId} – ${PHYSICAL_LABEL[st.status]}`}
    >
      <Icon aria-hidden="true" />
      <span>{label}</span>
    </Link>
  );
}

/**
 * Schematic seat map. Positions are NOT surveyed (report Section 6.5.2, Figure 6.4):
 * the layout only groups seats by unit so students can pick a specific ID.
 */
export function SeatMap({ areaId, state, now, onlyAvailable, mySeatId }) {
  const seats = seatsInArea(areaId);
  const tile = (seat, label) => {
    const st = effectiveStatus(state, seat.seatId, now);
    return <SeatTile key={seat.seatId} seat={seat} st={st} label={label} mine={seat.seatId === mySeatId} dim={onlyAvailable && st.status !== 'AVAILABLE'} />;
  };

  if (areaId === 'ML-CUB') {
    const units = [...new Set(seats.map((s) => s.unit))];
    return (
      <div className="map map-cub">
        {units.map((u) => (
          <div key={u} className="unit cubicle">
            <span className="unit-label">{u}</span>
            <div className="unit-seats">{seats.filter((s) => s.unit === u).map((s) => tile(s, s.position))}</div>
          </div>
        ))}
      </div>
    );
  }
  if (areaId === 'ML-G6') {
    const units = [...new Set(seats.map((s) => s.unit))];
    return (
      <div className="map map-g6">
        {units.map((u) => {
          const us = seats.filter((s) => s.unit === u);
          return (
            <div key={u} className="unit table6">
              <div className="t-row">{us.slice(0, 3).map((s) => tile(s, s.position))}</div>
              <div className="t-top"><span>Table {u}</span></div>
              <div className="t-row">{us.slice(3).map((s) => tile(s, s.position))}</div>
            </div>
          );
        })}
      </div>
    );
  }
  if (areaId === 'ML-PC') {
    return <div className="map map-pc">{seats.map((s) => tile(s, s.seatId.slice(-2)))}</div>;
  }
  return <div className="map map-ind">{seats.map((s) => tile(s, s.seatId.slice(-3)))}</div>;
}
