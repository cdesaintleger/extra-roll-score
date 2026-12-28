import test from 'node:test';
import assert from 'node:assert/strict';
import {
  loadSoundEnabled,
  playRoundEndRooster,
  playStartRooster,
  playVictoryRooster,
  saveSoundEnabled
} from '../src/sounds.js';

function createMockAudioContextClass(counters) {
  return class MockAudioContext {
    constructor() {
      this.currentTime = 0;
      this.state = 'running';
      this.destination = { id: 'dest' };
    }
    createOscillator() {
      counters.oscillators += 1;
      return {
        type: 'sine',
        frequency: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {},
        start() { counters.starts += 1; },
        stop() { counters.stops += 1; }
      };
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {}
        },
        connect() {}
      };
    }
    createBiquadFilter() {
      counters.filters += 1;
      return {
        type: 'bandpass',
        frequency: { setValueAtTime() {} },
        Q: { setValueAtTime() {} },
        connect() {}
      };
    }
  };
}

test('rooster sound effects schedule distinct Web Audio graphs and respect muted state', () => {
  const startCounters = { oscillators: 0, filters: 0, starts: 0, stops: 0 };
  assert.equal(
    playStartRooster({ enabled: true, AudioCtxOverride: createMockAudioContextClass(startCounters) }),
    true
  );
  assert.equal(startCounters.filters, 4); // 4 syllabes Co-co-ri-cooo

  const roundCounters = { oscillators: 0, filters: 0, starts: 0, stops: 0 };
  assert.equal(
    playRoundEndRooster({ enabled: true, AudioCtxOverride: createMockAudioContextClass(roundCounters) }),
    true
  );
  assert.equal(roundCounters.filters, 3); // 3 syllabes Cot-cot-coo

  const victoryCounters = { oscillators: 0, filters: 0, starts: 0, stops: 0 };
  assert.equal(
    playVictoryRooster({ enabled: true, AudioCtxOverride: createMockAudioContextClass(victoryCounters) }),
    true
  );
  assert.equal(victoryCounters.filters, 5); // Grand cocorico en 5 syllabes

  // Muted -> returns false and creates nothing
  const mutedCounters = { oscillators: 0, filters: 0, starts: 0, stops: 0 };
  assert.equal(
    playStartRooster({ enabled: false, AudioCtxOverride: createMockAudioContextClass(mutedCounters) }),
    false
  );
  assert.equal(mutedCounters.oscillators, 0);
});

test('sound preference persists cleanly in storage', () => {
  const map = new Map();
  const storage = {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v)
  };
  assert.equal(loadSoundEnabled(storage), true);
  saveSoundEnabled(false, storage);
  assert.equal(loadSoundEnabled(storage), false);
  saveSoundEnabled(true, storage);
  assert.equal(loadSoundEnabled(storage), true);
});
