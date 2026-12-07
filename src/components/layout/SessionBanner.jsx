import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, LogOut, QrCode, Timer } from 'lucide-react';
import { useDemo } from '../../hooks/useDemo.jsx';
import { activeBookingForSession } from '../../domain/seatStatus.js';
import { BOOKING } from '../../domain/constants.js';
import { formatDuration, formatTime } from '../../domain/time.js';
import { enableCheckinSound, playCheckinSound } from '../../services/checkinSound.js';

/**
 * Non-dismissible banner (report Section 5.2.1): seat ID, scheduled end, live countdown,
 * "Do not forget to check out", and direct actions. It has no close button by design.
 */
export function SessionBanner() {
  const { state, sessionId, now } = useDemo();
  const b = sessionId ? activeBookingForSession(state, sessionId) : null;
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundError, setSoundError] = useState('');
  const soundedFor = useRef(null);
  const bookingId = b?.id;
  const bookingState = b?.state;
  const checkinStart = b?.startAt;

  useEffect(() => {
    if (!soundEnabled || !bookingId || bookingState !== BOOKING.HELD ||
        now < checkinStart || soundedFor.current === bookingId) return;
    if (playCheckinSound()) soundedFor.current = bookingId;
  }, [soundEnabled, bookingId, bookingState, checkinStart, now]);

  const armCheckinSound = async () => {
    try {
      await enableCheckinSound();
      setSoundEnabled(true);
      setSoundError('');
    } catch {
      setSoundError('Sound unavailable. Check browser volume and keep this page open.');
    }
  };

  if (!b) return null;

  if (b.state === BOOKING.HELD) {
    const beforeStart = now < b.startAt;
    return (
      <div className="session-banner held" role="region" aria-label="Active hold">
        <div className="container">
          <div className="sb-main">
            <span className="sb-icon"><CalendarClock aria-hidden="true" /></span>
            <div>
              <div className="sb-title">Seat {b.seatId} is held · {b.id}</div>
              <div className="sb-sub">
                {beforeStart ? `Check-in opens ${formatTime(b.startAt)} · ` : ''}Check in at the seat before {formatTime(b.graceDeadline)} or the booking expires.
              </div>
            </div>
          </div>
          <span className="sb-count" aria-label="Time left to check in">{formatDuration(Math.max(0, b.graceDeadline - now))}</span>
          <button type="button" className="btn btn-light btn-sm" onClick={armCheckinSound} disabled={soundEnabled} title="Audible reminder works while this page is open, after you enable it">
            {soundEnabled ? 'Sound on' : 'Enable sound'}
          </button>
          {soundError && <span role="status" className="small">{soundError}</span>}
          <Link className="btn btn-accent btn-sm" to="/check-in"><QrCode aria-hidden="true" />Check in</Link>
          <Link className="btn btn-light btn-sm" to="/my-booking">My booking</Link>
        </div>
      </div>
    );
  }

  const left = b.sessionEnd - now;
  const overdue = left <= 0;
  return (
    <div className={`session-banner${overdue ? ' overdue' : ''}`} role="region" aria-label="Active session">
      <div className="container">
        <div className="sb-main">
          <span className="sb-icon"><Timer aria-hidden="true" /></span>
          <div>
            <div className="sb-title">{overdue ? 'Session time ended – please check out' : `In session at ${b.seatId}`} · ends {formatTime(b.sessionEnd)}</div>
            <div className="sb-sub">Do not forget to check out. Leaving without checkout keeps your session open and the seat unverified.</div>
          </div>
        </div>
        <span className="sb-count" aria-label={overdue ? 'Time since session end' : 'Time remaining'}>{overdue ? `+${formatDuration(-left)}` : formatDuration(left)}</span>
        <Link className="btn btn-accent btn-sm" to="/my-session"><LogOut aria-hidden="true" />Check out</Link>
        <Link className="btn btn-light btn-sm" to="/my-session">Request renewal</Link>
      </div>
    </div>
  );
}
