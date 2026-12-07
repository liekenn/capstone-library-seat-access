import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, LogOut, QrCode, Timer, Volume2 } from 'lucide-react';
import { useDemo } from '../../hooks/useDemo.jsx';
import { activeBookingForSession } from '../../domain/seatStatus.js';
import { BOOKING } from '../../domain/constants.js';
import { formatDuration, formatTime } from '../../domain/time.js';
import { enableCheckinSound, playCheckinSound, testCheckinSound } from '../../services/checkinSound.js';

/**
 * Banner uses the absolute backend booking timestamps. The sound is an optional
 * foreground-only enhancement; booking, QR, reminders and check-in are unaffected if
 * the browser declines audio. The Test alarm button produces actual PCM sound.
 */
export function SessionBanner() {
  const { state, sessionId, now } = useDemo();
  const b = sessionId ? activeBookingForSession(state, sessionId) : null;
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundError, setSoundError] = useState('');
  const [soundMessage, setSoundMessage] = useState('');
  const soundedFor = useRef(null);
  const bookingId = b?.id;
  const bookingState = b?.state;
  const checkinStart = state.demoPractice ? b?.createdAt : b?.startAt;

  useEffect(() => {
    if (!soundEnabled || !bookingId || bookingState !== BOOKING.HELD ||
        now < checkinStart || soundedFor.current === bookingId) return;
    // Mark once before playing so a mobile autoplay rejection doesn't loop every second.
    soundedFor.current = bookingId;
    let active = true;
    playCheckinSound().then((ok) => {
      if (active && !ok) {
        setSoundError('Automatic playback was blocked. Tap Test alarm and keep this tab open.');
        setSoundMessage('');
      }
    });
    return () => { active = false; };
  }, [soundEnabled, bookingId, bookingState, checkinStart, now]);

  const armCheckinSound = async () => {
    setSoundError('');
    setSoundMessage('');
    try {
      await enableCheckinSound();
      setSoundEnabled(true);
      setSoundMessage('Alarm ready · did you hear it? Keep this tab open.');
      // If check-in is already open, the tap itself is the reminder. Avoid doubling it.
      if (b && b.state === BOOKING.HELD && now >= (state.demoPractice ? b.createdAt : b.startAt)) soundedFor.current = b.id;
    } catch {
      setSoundEnabled(false);
      setSoundError('Audio was blocked. Turn up MEDIA volume, disconnect Bluetooth earbuds if needed, and tap Enable alarm again.');
    }
  };

  const replayCheckinSound = async () => {
    setSoundError('');
    try {
      await testCheckinSound();
      setSoundMessage('Real alarm sound played. If silent, check media volume or Bluetooth output.');
    } catch {
      setSoundError('Audio playback failed. Check phone media volume and browser site settings.');
      setSoundMessage('');
    }
  };

  if (!b) return null;

  if (b.state === BOOKING.HELD) {
    const beforeStart = !state.demoPractice && now < b.startAt;
    return (
      <div className="session-banner held" role="region" aria-label="Active hold">
        <div className="container">
          <div className="sb-main">
            <span className="sb-icon"><CalendarClock aria-hidden="true" /></span>
            <div>
              <div className="sb-title">Seat {b.seatId} is held · {b.id}</div>
              <div className="sb-sub">
                {state.demoPractice ? 'Practice Mode: 30 seconds to scan the shared QR after booking · ' : beforeStart ? `Check-in opens ${formatTime(b.startAt)} · ` : ''}Check in before {formatTime(b.graceDeadline)} or the booking expires.
              </div>
            </div>
          </div>
          <span className="sb-count" aria-label="Time left to check in">{formatDuration(Math.max(0, b.graceDeadline - now))}</span>
          {!soundEnabled ? (
            <button type="button" className="btn btn-light btn-sm" onClick={armCheckinSound} title="Tap to hear the actual alarm now and arm the check-in reminder">
              <Volume2 aria-hidden="true" />Enable alarm + test
            </button>
          ) : (
            <button type="button" className="btn btn-light btn-sm" onClick={replayCheckinSound} title="Immediately replay the actual alarm through your device speaker">
              <Volume2 aria-hidden="true" />Test alarm
            </button>
          )}
          {soundError && <span role="alert" className="small">{soundError}</span>}
          {soundMessage && <span role="status" className="small">{soundMessage}</span>}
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
