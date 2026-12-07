/**
 * Real recorded-asset sound playback for a foreground academic demo.
 * We deliberately use HTMLAudioElement instead of a silent browser notification:
 * Android Chrome can play media after a tap; autoplay in the background is NOT guaranteed.
 * Audio amplitude is bounded in the WAV asset, and the final output volume is controlled by
 * the phone's OS/headphones. No background/locked-phone sound promise.
 */
const ALERT_FILE = `${import.meta.env.BASE_URL}sounds/checkin-alert.wav`;
let audio = null;
let enabled = false;
let lastError = '';

function mediaElement() {
  if (!audio) {
    if (typeof Audio === 'undefined') throw new Error('This browser does not support audio playback');
    audio = new Audio(ALERT_FILE);
    audio.preload = 'auto';
    audio.volume = 1;
  }
  return audio;
}

function buzz() {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([180, 90, 180, 90, 270]);
    }
  } catch {
    // Vibration is optional and unsupported on many devices.
  }
}

/** Always called directly by a click / tap. The tap is also the immediate sound test. */
export async function enableCheckinSound() {
  const el = mediaElement();
  el.pause();
  el.currentTime = 0;
  // IMPORTANT: call play() synchronously within the user gesture, before the first await.
  const started = el.play();
  if (!started || typeof started.then !== 'function') {
    enabled = true;
    lastError = '';
    buzz();
    return true;
  }
  try {
    await started;
    enabled = true;
    lastError = '';
    buzz();
    return true;
  } catch (err) {
    enabled = false;
    lastError = err?.message || 'Phone blocked audio playback';
    // eslint-disable-next-line preserve-caught-error
    throw new Error(`Audio blocked: ${lastError}`);
  }
}

/** Replay test. Must be invoked by a user gesture. */
export async function testCheckinSound() {
  return enableCheckinSound();
}

/** Attempt foreground automatic play at the reserved start time. */
export async function playCheckinSound() {
  if (!enabled) return false;
  try {
    const el = mediaElement();
    el.pause();
    el.currentTime = 0;
    await el.play();
    buzz();
    lastError = '';
    return true;
  } catch (err) {
    lastError = err?.message || 'Autoplay blocked by phone';
    return false;
  }
}

export function soundStatus() {
  return { enabled, lastError };
}
