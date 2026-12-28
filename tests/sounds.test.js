import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROOSTER_TRACKS,
  loadSoundEnabled,
  playRoundEndRooster,
  playStartRooster,
  playVictoryRooster,
  saveSoundEnabled,
  stopActiveRooster
} from '../src/sounds.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

test('all 3 rooster audio files exist locally in public/sounds', () => {
  for (const [key, track] of Object.entries(ROOSTER_TRACKS)) {
    const rel = track.src.replace(/^\.\//, '');
    const full = path.join(rootDir, 'public', rel);
    assert.ok(fs.existsSync(full), `Missing audio file for ${key}: ${full}`);
    const stat = fs.statSync(full);
    assert.ok(stat.size > 10000, `Audio file too small for ${key}: ${stat.size} bytes`);
  }
});

test('rooster playback uses distinct local tracks, stops previous track, and respects mute', () => {
  const played = [];
  let pausedCount = 0;

  class MockAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.currentTime = 0;
    }
    play() {
      played.push(this.src);
      return Promise.resolve();
    }
    pause() {
      pausedCount += 1;
    }
  }

  assert.equal(playStartRooster({ enabled: true, AudioCtor: MockAudio }), true);
  assert.equal(playRoundEndRooster({ enabled: true, AudioCtor: MockAudio }), true);
  assert.equal(playVictoryRooster({ enabled: true, AudioCtor: MockAudio }), true);

  assert.deepEqual(played, [
    './sounds/rooster-start.m4a',
    './sounds/rooster-round.m4a',
    './sounds/rooster-victory.m4a'
  ]);
  assert.ok(pausedCount >= 2, 'Previous track should be stopped before starting next');

  // Muted -> does not play
  const before = played.length;
  assert.equal(playStartRooster({ enabled: false, AudioCtor: MockAudio }), false);
  assert.equal(played.length, before);

  stopActiveRooster();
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
