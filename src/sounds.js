export const SOUND_STORAGE_KEY = 'extra-roll-score-sound-enabled';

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

let sharedAudioCtx = null;

function getAudioContext(AudioCtxOverride = null) {
  if (AudioCtxOverride) {
    return new AudioCtxOverride();
  }
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume?.().catch(() => {});
  }
  return sharedAudioCtx;
}

/**
 * Synthétise une syllabe vocale de coq avec filtre formant nasillard + vibrato.
 */
function scheduleRoosterSyllable(ctx, {
  startOffset,
  duration,
  freqStart,
  freqPeak,
  freqEnd,
  formantFreq = 1650,
  formantQ = 4.2,
  gainPeak = 0.24,
  vibratoHz = 26,
  vibratoDepth = 16
}) {
  const t0 = ctx.currentTime + startOffset;
  const tPeak = t0 + duration * 0.35;
  const tEnd = t0 + duration;

  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freqStart, t0);
  osc.frequency.exponentialRampToValueAtTime(freqPeak, tPeak);
  osc.frequency.exponentialRampToValueAtTime(freqEnd, tEnd);

  // Vibrato organique
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.setValueAtTime(vibratoHz, t0);
  lfoGain.gain.setValueAtTime(vibratoDepth, t0);
  lfo.connect(lfoGain);
  lfoGain.connect(osc.frequency);

  // Filtre formant (timbre de coq claironnant)
  const formant = ctx.createBiquadFilter();
  formant.type = 'bandpass';
  formant.frequency.setValueAtTime(formantFreq, t0);
  formant.Q.setValueAtTime(formantQ, t0);

  // Enveloppe dynamique
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.linearRampToValueAtTime(gainPeak, t0 + Math.min(0.03, duration * 0.2));
  amp.gain.setValueAtTime(gainPeak * 0.85, t0 + duration * 0.72);
  amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);

  osc.connect(formant);
  formant.connect(amp);
  amp.connect(ctx.destination);

  osc.start(t0);
  lfo.start(t0);
  osc.stop(tEnd + 0.02);
  lfo.stop(tEnd + 0.02);
}

/**
 * 1) Cocorico d'ouverture (clic sur COMMENCER) : « Co-co-ri-COOO ! »
 */
export function playStartRooster({ enabled = true, AudioCtxOverride = null } = {}) {
  if (!enabled) return false;
  const ctx = getAudioContext(AudioCtxOverride);
  if (!ctx) return false;

  const syllables = [
    // "Co-"
    { startOffset: 0.0, duration: 0.11, freqStart: 560, freqPeak: 740, freqEnd: 650, formantFreq: 1500, gainPeak: 0.22 },
    // "-co-"
    { startOffset: 0.13, duration: 0.11, freqStart: 620, freqPeak: 820, freqEnd: 700, formantFreq: 1650, gainPeak: 0.23 },
    // "-ri-"
    { startOffset: 0.26, duration: 0.14, freqStart: 700, freqPeak: 960, freqEnd: 880, formantFreq: 1850, gainPeak: 0.25 },
    // "-COOO !" (note tenue montante puis descendante avec vibrato)
    { startOffset: 0.43, duration: 0.48, freqStart: 880, freqPeak: 1120, freqEnd: 760, formantFreq: 1950, formantQ: 3.6, gainPeak: 0.28, vibratoHz: 22, vibratoDepth: 22 }
  ];

  for (const s of syllables) {
    scheduleRoosterSyllable(ctx, s);
  }
  return true;
}

/**
 * 2) Cri de coq / gloussement rapide de fin de manche : « Cot-cot-côô ! »
 * Plus bref et rythmique pour ponctuer chaque manche sans gêner le rythme.
 */
export function playRoundEndRooster({ enabled = true, AudioCtxOverride = null } = {}) {
  if (!enabled) return false;
  const ctx = getAudioContext(AudioCtxOverride);
  if (!ctx) return false;

  const syllables = [
    // "Cot-"
    { startOffset: 0.0, duration: 0.08, freqStart: 480, freqPeak: 660, freqEnd: 510, formantFreq: 1350, formantQ: 5.0, gainPeak: 0.2 },
    // "-cot-"
    { startOffset: 0.1, duration: 0.08, freqStart: 520, freqPeak: 710, freqEnd: 540, formantFreq: 1450, formantQ: 5.0, gainPeak: 0.22 },
    // "-côô !" (petit trille joyeux)
    { startOffset: 0.21, duration: 0.24, freqStart: 640, freqPeak: 890, freqEnd: 620, formantFreq: 1750, formantQ: 4.0, gainPeak: 0.24, vibratoHz: 32, vibratoDepth: 18 }
  ];

  for (const s of syllables) {
    scheduleRoosterSyllable(ctx, s);
  }
  return true;
}

/**
 * 3) Grand Cocorico triomphal de fin de partie (quand un joueur gagne) :
 * Double appel claironnant + fanfare dorée finale !
 */
export function playVictoryRooster({ enabled = true, AudioCtxOverride = null } = {}) {
  if (!enabled) return false;
  const ctx = getAudioContext(AudioCtxOverride);
  if (!ctx) return false;

  const syllables = [
    // Premier appel rapide
    { startOffset: 0.0, duration: 0.1, freqStart: 620, freqPeak: 840, freqEnd: 720, formantFreq: 1650, gainPeak: 0.23 },
    { startOffset: 0.12, duration: 0.12, freqStart: 740, freqPeak: 980, freqEnd: 880, formantFreq: 1850, gainPeak: 0.25 },
    { startOffset: 0.26, duration: 0.28, freqStart: 880, freqPeak: 1180, freqEnd: 920, formantFreq: 2050, gainPeak: 0.27, vibratoHz: 24, vibratoDepth: 20 },
    // Grand cocorico final plus haut et ample
    { startOffset: 0.62, duration: 0.12, freqStart: 760, freqPeak: 1020, freqEnd: 920, formantFreq: 1900, gainPeak: 0.26 },
    { startOffset: 0.76, duration: 0.62, freqStart: 980, freqPeak: 1320, freqEnd: 860, formantFreq: 2150, formantQ: 3.4, gainPeak: 0.3, vibratoHz: 20, vibratoDepth: 28 }
  ];

  for (const s of syllables) {
    scheduleRoosterSyllable(ctx, s);
  }
  return true;
}
