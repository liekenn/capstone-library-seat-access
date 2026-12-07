import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

let players;
class FakeAudio {
  constructor(src) { this.src = src; this.volume = 0; this.plays = 0; this.currentTime = 0; players.push(this); }
  pause() {}
  play() { this.plays += 1; return Promise.resolve(); }
}

beforeEach(() => {
  players = [];
  vi.resetModules();
  vi.stubGlobal('Audio', FakeAudio);
});
afterEach(() => vi.unstubAllGlobals());

describe('real check-in alarm playback', () => {
  it('requires a tap before any automatic reminder can play', async () => {
    const { playCheckinSound } = await import('../../src/services/checkinSound.js');
    expect(await playCheckinSound()).toBe(false);
    expect(players).toHaveLength(0);
  });
  it('plays an actual audio asset on enable/test tap, then can replay when check-in starts', async () => {
    const { enableCheckinSound, playCheckinSound, testCheckinSound, soundStatus } = await import('../../src/services/checkinSound.js');
    expect(await enableCheckinSound()).toBe(true);
    expect(players).toHaveLength(1);
    expect(players[0].src).toContain('sounds/checkin-alert.wav');
    expect(players[0].plays).toBe(1);
    expect(players[0].volume).toBe(1);
    expect(await playCheckinSound()).toBe(true);
    expect(players[0].plays).toBe(2);
    expect(await testCheckinSound()).toBe(true);
    expect(players[0].plays).toBe(3);
    expect(soundStatus().enabled).toBe(true);
  });
  it('does not falsely claim sound is enabled when media playback is rejected', async () => {
    class BlockedAudio extends FakeAudio {
      play() { return Promise.reject(new Error('NotAllowedError')); }
    }
    vi.stubGlobal('Audio', BlockedAudio);
    const { enableCheckinSound, soundStatus } = await import('../../src/services/checkinSound.js');
    await expect(enableCheckinSound()).rejects.toThrow('Audio blocked');
    expect(soundStatus().enabled).toBe(false);
  });
});
