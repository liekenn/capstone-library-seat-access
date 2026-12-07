/** Optional audible check-in reminder for an open browser tab.
 * Requires a direct user gesture to arm Web Audio; not push notifications.
 */
let audioContext = null;

export function playCheckinSound() {
  if (!audioContext || audioContext.state !== 'running') return false;
  try {
    const t = audioContext.currentTime;
    for (let i = 0; i < 3; i += 1) {
      const osc = audioContext.createOscillator();
      const gain = audioContext.createGain();
      osc.type = 'sine';
      osc.frequency.value = i === 1 ? 880 : 740;
      const start = t + i * 0.22;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.13, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.19);
      osc.connect(gain);
      gain.connect(audioContext.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    }
    return true;
  } catch {
    return false;
  }
}

export async function enableCheckinSound() {
  if (typeof window === 'undefined') throw new Error('Browser audio unavailable');
  const AudioConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioConstructor) throw new Error('Audio not supported on this browser');
  if (!audioContext || audioContext.state === 'closed') {
    audioContext = new AudioConstructor();
  }
  await audioContext.resume();
  if (audioContext.state !== 'running') throw new Error('Sound blocked by browser');
  playCheckinSound(); // a short user-initiated test sound
}
