export const SOUND_STORAGE_KEY = 'extra-roll-score-sound-enabled';

export const ROOSTER_TRACKS = {
  start: {
    src: './sounds/rooster-start.m4a',
    volume: 0.9,
    maxDurationMs: 4200
  },
  round: {
    src: './sounds/rooster-round.m4a',
    volume: 0.85,
    maxDurationMs: 3600
  },
  victory: {
    src: './sounds/rooster-victory.m4a',
    volume: 1.0,
    maxDurationMs: 6500
  }
};

export function loadSoundEnabled(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    const raw = storage?.getItem(SOUND_STORAGE_KEY);
    if (raw === null || raw === undefined) return true;
    return raw !== 'false';
  } catch {
    return true;
  }
}

export function saveSoundEnabled(enabled, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  try {
    storage?.setItem(SOUND_STORAGE_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

let activeAudio = null;
let activeTimer = null;

export function stopActiveRooster() {
  if (activeTimer) {
    clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (activeAudio) {
    try {
      activeAudio.pause?.();
      activeAudio.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudio = null;
  }
}

export function playRoosterTrack(trackKey, { enabled = true, AudioCtor = typeof Audio !== 'undefined' ? Audio : null } = {}) {
  if (!enabled) return false;
  const spec = ROOSTER_TRACKS[trackKey];
  if (!spec || !AudioCtor) return false;

  stopActiveRooster();

  try {
    const audio = new AudioCtor(spec.src);
    audio.volume = spec.volume;
    audio.preload = 'auto';
    activeAudio = audio;

    const playResult = audio.play?.();
    if (playResult && typeof playResult.catch === 'function') {
      playResult.catch(() => {});
    }

    if (spec.maxDurationMs) {
      activeTimer = setTimeout(() => {
        if (activeAudio === audio) {
          stopActiveRooster();
        }
      }, spec.maxDurationMs);
    }
    return true;
  } catch {
    return false;
  }
}

export function playStartRooster(options = {}) {
  return playRoosterTrack('start', options);
}

export function playRoundEndRooster(options = {}) {
  return playRoosterTrack('round', options);
}

export function playVictoryRooster(options = {}) {
  return playRoosterTrack('victory', options);
}
