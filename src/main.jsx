import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './themes.css';
import './styles.css';
import privacyHtml from './privacy-policy.html?raw';
import {
  DEFAULT_TARGET_SCORE,
  EGG_CARD_VALUES,
  ELIMINATION_BONUS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MULTIPLIER_MODES,
  clampInt,
  commitCurrentRound,
  computeEntryPoints,
  computeMultiplier,
  createInitialGame,
  deletePastRound,
  detectWinners,
  formatEntryBreakdown,
  getProximityState,
  getRiskTone,
  getStandings,
  hasCurrentRoundActivity,
  normalizeEntry,
  resetGameScores,
  undoLastAction,
  updateCurrentRoundEntry,
  updateGameSettings,
  updatePastRoundEntry
} from './scoring.js';
import { isNativeAndroid, setSystemBarTheme } from './platform.js';
import { createScreenWakeLockController } from './wake-lock.js';
import {
  THEMES,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  loadSavedTheme
} from './themes.js';
import {
  loadSoundEnabled,
  playRoundEndRooster,
  playStartRooster,
  playVictoryRooster,
  saveSoundEnabled,
  stopActiveRooster
} from './sounds.js';

const GAME_STORAGE_KEY = 'extra-roll-score-game-v1';
const TARGET_PRESETS = [50, 100, 150, 200];

// Couleurs exactes des cartes numérotées 3..10 d'Extra Roll
const COUNT_TILES = [
  { n: 3, color: '#5F8D37' },
  { n: 4, color: '#C98A2B' },
  { n: 5, color: '#D9642B' },
  { n: 6, color: '#D63333' },
  { n: 7, color: '#8E1B32' },
  { n: 8, color: '#D63333' },
  { n: 9, color: '#D9642B' },
  { n: 10, color: '#C98A2B' }
];

function formatOrdinal(rank) {
  return rank === 1 ? '1er' : `${rank}e`;
}

function EggIcon({ size = 22, golden = false }) {
  return (
    <svg
      width={size}
      height={Math.round(size * 1.18)}
      viewBox="0 0 28 33"
      aria-hidden="true"
      style={{ flexShrink: 0 }}
    >
      <defs>
        <linearGradient id="eggGoldGrad" x1="20%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#FFF7B2" />
          <stop offset="50%" stopColor="#FFE135" />
          <stop offset="100%" stopColor="#E68A00" />
        </linearGradient>
      </defs>
      <path
        d="M14 2.5 C20.5 2.5 25.5 13 25.5 20.5 C25.5 27.5 20.8 30.8 14 30.8 C7.2 30.8 2.5 27.5 2.5 20.5 C2.5 13 7.5 2.5 14 2.5 Z"
        fill={golden ? 'url(#eggGoldGrad)' : '#FFFFFF'}
        stroke={golden ? '#14245C' : '#9E2A2B'}
        strokeWidth="3"
      />
      <path
        d="M9.5 10 C8 13.5 7.5 17 8 20"
        fill="none"
        stroke={golden ? '#FFFFFF' : '#F6E7C8'}
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity="0.9"
      />
    </svg>
  );
}

function loadSavedState() {
  try {
    const raw = localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) {
      return {
        game: createInitialGame({
          playerNames: ['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4']
        }),
        hasStarted: false
      };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.players) || parsed.players.length < MIN_PLAYERS) {
      return {
        game: createInitialGame({
          playerNames: ['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4']
        }),
        hasStarted: false
      };
    }
    const hasProgress =
      (parsed.rounds && parsed.rounds.length > 0) || hasCurrentRoundActivity(parsed);
    return { game: parsed, hasStarted: hasProgress };
  } catch {
    return {
      game: createInitialGame({
        playerNames: ['Joueur 1', 'Joueur 2', 'Joueur 3', 'Joueur 4']
      }),
      hasStarted: false
    };
  }
}

function SetupScreen({ initialGame, canResume, soundEnabled, onToggleSound, onStart, onResume }) {
  const initialCount = Math.max(3, Math.min(MAX_PLAYERS, initialGame.players.length || 4));
  const [count, setCount] = useState(initialCount);
  const [names, setNames] = useState(() => {
    const arr = Array.from({ length: MAX_PLAYERS }, (_, i) => initialGame.players[i]?.name || '');
    return arr;
  });
  const [targetScore, setTargetScore] = useState(initialGame.targetScore || DEFAULT_TARGET_SCORE);

  function handleNameChange(idx, val) {
    setNames((prev) => {
      const next = [...prev];
      next[idx] = val.slice(0, 15);
      return next;
    });
  }

  function handleStart(e) {
    e.preventDefault();
    const selectedNames = Array.from({ length: count }, (_, i) => {
      const trimmed = (names[i] || '').trim();
      return trimmed || `Joueur ${i + 1}`;
    });
    onStart({
      playerNames: selectedNames,
      targetScore: clampInt(targetScore, 10, 9999),
      multiplierMode: initialGame.multiplierMode
    });
  }

  return (
    <form className="setup-shell" onSubmit={handleStart}>
      <div className="setup-hero">
        <button
          type="button"
          className="topbar-btn setup-sound-btn"
          onClick={onToggleSound}
          title={soundEnabled ? 'Couper les sons' : 'Activer les sons'}
          aria-label={soundEnabled ? 'Couper les sons' : 'Activer les sons'}
        >
          {soundEnabled ? '🔊' : '🔇'}
        </button>
        <img src="./logo-hero.svg" alt="Extra Roll" className="setup-logo" />
      </div>

      <div>
        <h2 className="setup-heading">NOMBRE DE JOUEURS ?</h2>
        <div className="count-grid">
          {COUNT_TILES.map((tile) => (
            <button
              key={tile.n}
              type="button"
              className={`count-tile ${count === tile.n ? 'selected' : ''}`}
              style={{ '--tile-color': tile.color }}
              onClick={() => setCount(tile.n)}
              aria-pressed={count === tile.n}
            >
              <span className="count-num tabular">{tile.n}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="setup-heading">
          QUI JOUE ? <small>15 caractères max</small>
        </h2>
        <div className="names-grid">
          {Array.from({ length: count }, (_, idx) => (
            <input
              key={idx}
              type="text"
              maxLength={15}
              className="setup-name-input"
              placeholder={`Joueur ${idx + 1}`}
              value={names[idx]}
              onChange={(e) => handleNameChange(idx, e.target.value)}
              aria-label={`Nom du joueur ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      <div>
        <h2 className="setup-heading">OBJECTIF DE POINTS</h2>
        <div className="setup-objective-row">
          {TARGET_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`setup-preset-btn tabular ${targetScore === preset ? 'selected' : ''}`}
              onClick={() => setTargetScore(preset)}
            >
              {preset}
            </button>
          ))}
          <input
            type="number"
            inputMode="numeric"
            min="10"
            max="9999"
            className="setup-name-input tabular"
            style={{ width: 88, height: 38, padding: '0 10px', textAlign: 'center' }}
            value={targetScore}
            onChange={(e) => setTargetScore(clampInt(e.target.value, 10, 9999))}
            aria-label="Objectif personnalisé"
          />
        </div>
      </div>

      <button type="submit" className="splash-cta">
        COMMENCER
      </button>

      {canResume && (
        <button type="button" className="setup-resume-link" onClick={onResume}>
          Reprendre la partie en cours
        </button>
      )}
    </form>
  );
}

function ScoreEditorSheet({
  player,
  initialEntry,
  currentTotal,
  multiplierMode,
  titleSubtitle,
  canNext,
  onSave,
  onSaveAndNext,
  onClose
}) {
  const [entry, setEntry] = useState(() => normalizeEntry(initialEntry));
  const [eggsText, setEggsText] = useState(() => {
    const norm = normalizeEntry(initialEntry);
    return String(norm.eliminated ? 0 : norm.eggs);
  });

  useEffect(() => {
    const norm = normalizeEntry(initialEntry);
    setEntry(norm);
    setEggsText(String(norm.eliminated ? 0 : norm.eggs));
  }, [player.id, initialEntry]);

  const points = computeEntryPoints(entry, multiplierMode);
  const tone = entry.eliminated ? 'danger' : getRiskTone(points.total);

  function addEggs(delta) {
    setEntry((prev) => {
      const nextEggs = clampInt(prev.eggs + delta, 0, 999);
      setEggsText(String(nextEggs));
      return {
        ...prev,
        eliminated: false,
        eggs: nextEggs
      };
    });
  }

  function handleEggsFocus() {
    if (entry.eliminated || entry.eggs === 0 || eggsText === '0') {
      setEggsText('');
    }
  }

  function handleEggsBlur() {
    if (eggsText.trim() === '') {
      setEggsText('0');
    }
  }

  function setEggsDirect(value) {
    const digitsOnly = value.replace(/[^0-9]/g, '');
    if (digitsOnly === '') {
      setEggsText('');
      setEntry((prev) => ({ ...prev, eliminated: false, eggs: 0 }));
      return;
    }
    const parsed = clampInt(digitsOnly, 0, 999);
    setEggsText(String(parsed));
    setEntry((prev) => ({
      ...prev,
      eliminated: false,
      eggs: parsed
    }));
  }

  function toggleEliminated() {
    setEntry((prev) => {
      const nextElim = !prev.eliminated;
      setEggsText(nextElim ? '0' : String(prev.eggs));
      return {
        ...prev,
        eliminated: nextElim
      };
    });
  }

  function setGoldenEggs(count) {
    setEntry((prev) => ({
      ...prev,
      eliminated: false,
      goldenEggs: count
    }));
  }

  function changeEliminations(delta) {
    setEntry((prev) => ({
      ...prev,
      eliminations: clampInt(prev.eliminations + delta, 0, 20)
    }));
  }

  return (
    <div className="sheet-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-header">
          <div>
            <h2 className="sheet-title" style={{ color: player.color }}>
              {player.name}
            </h2>
            <p className="sheet-subtitle">{titleSubtitle}</p>
          </div>
          <button type="button" className="topbar-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>

        {/* Aperçu en direct */}
        <div className={`live-formula tone-${tone}`}>
          <div>
            <div className="live-breakdown tabular">
              {formatEntryBreakdown(entry, multiplierMode)}
            </div>
            <div className="sheet-subtitle tabular">
              Total : {currentTotal} → <strong>{currentTotal + points.total}</strong>
            </div>
          </div>
          <div className="live-total tabular">
            +{points.total}
            <EggIcon size={20} golden={entry.goldenEggs > 0 && !entry.eliminated} />
          </div>
        </div>

        {/* Œufs récoltés */}
        <div>
          <div className="section-label">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <EggIcon size={15} /> Œufs récoltés
            </span>
            <button
              type="button"
              className={`chip-btn ${entry.eliminated ? 'active-danger' : 'danger'}`}
              style={{ height: 30, padding: '0 10px', fontSize: '0.75rem' }}
              onClick={toggleEliminated}
            >
              {entry.eliminated ? '💥 Éliminé (actif)' : '💥 Éliminé (0)'}
            </button>
          </div>
          <div className="egg-input-row">
            <button
              type="button"
              className="stepper-btn"
              onClick={() => addEggs(-1)}
              aria-label="Retirer 1 œuf"
            >
              −
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              className="egg-number-input tabular"
              placeholder="0"
              value={eggsText}
              onFocus={handleEggsFocus}
              onBlur={handleEggsBlur}
              onChange={(e) => setEggsDirect(e.target.value)}
              aria-label="Nombre d'œufs"
            />
            <button
              type="button"
              className="stepper-btn"
              onClick={() => {
                setEggsText('0');
                setEntry((prev) => ({ ...prev, eggs: 0, goldenEggs: 0, eliminated: false }));
              }}
              aria-label="Remettre les œufs à zéro"
            >
              0
            </button>
          </div>
          <div className="quick-grid">
            {EGG_CARD_VALUES.map((n) => (
              <button
                key={n}
                type="button"
                className="chip-btn tabular"
                onClick={() => addEggs(n)}
              >
                +{n}
              </button>
            ))}
          </div>
        </div>

        {/* Œufs d'Or (Multiplicateur) */}
        <div>
          <div className="section-label">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <EggIcon size={15} golden /> Œufs d’or (multiplicateur)
            </span>
            <span className="tabular">×{points.multiplier}</span>
          </div>
          <div className="gold-grid">
            {[0, 1, 2, 3].map((count) => {
              const mult = computeMultiplier(count, multiplierMode);
              const selected = !entry.eliminated && entry.goldenEggs === count;
              return (
                <button
                  key={count}
                  type="button"
                  className={`gold-tile ${selected ? 'selected' : ''}`}
                  onClick={() => setGoldenEggs(count)}
                >
                  <span className="gold-tile-mult tabular">×{mult}</span>
                  <span className="gold-tile-eggs">
                    {count === 0 ? 'Aucun' : `${count} or`}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Primes d'élimination (+10) */}
        <div>
          <div className="section-label">
            <span>Primes d’élimination (+{ELIMINATION_BONUS})</span>
            <span className="tabular">+{points.bonusPoints}</span>
          </div>
          <div className="elim-row">
            <span style={{ fontSize: '0.86rem', fontWeight: 800 }}>
              Adversaires éliminés aux dés
            </span>
            <div className="elim-stepper">
              <button
                type="button"
                className="stepper-btn"
                onClick={() => changeEliminations(-1)}
                aria-label="Retirer une élimination"
              >
                −
              </button>
              <span className="stepper-val tabular">+{points.bonusPoints}</span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() => changeEliminations(1)}
                aria-label="Ajouter +10"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <button type="button" className="btn-secondary" onClick={() => onSave(entry)}>
            Enregistrer
          </button>
          {canNext ? (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onSaveAndNext(entry)}
            >
              Suivant →
            </button>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={() => onSave(entry)}
            >
              Valider ✓
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function App() {
  const initial = useMemo(() => loadSavedState(), []);
  const [game, setGame] = useState(initial.game);
  const [view, setView] = useState(initial.hasStarted ? 'play' : 'setup'); // 'setup' | 'play' | 'history' | 'settings'
  const [themeId, setThemeId] = useState(loadSavedTheme);
  const [soundEnabled, setSoundEnabled] = useState(loadSoundEnabled);
  const [wakeLockStatus, setWakeLockStatus] = useState(() =>
    isNativeAndroid() ? 'native' : 'pending'
  );
  const [editorTarget, setEditorTarget] = useState(null);
  const [showPrivacyInline, setShowPrivacyInline] = useState(false);

  // Persist sound preference
  useEffect(() => {
    saveSoundEnabled(soundEnabled);
    if (!soundEnabled) {
      stopActiveRooster();
    }
  }, [soundEnabled]);

  function handleToggleSound() {
    setSoundEnabled((v) => !v);
  }

  // Persist game locally
  useEffect(() => {
    try {
      localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(game));
    } catch {
      // ignore
    }
  }, [game]);

  // Apply theme + Android status bar style
  useEffect(() => {
    applyThemeToDocument(themeId);
    setSystemBarTheme(themeId);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeId);
    } catch {
      // ignore
    }
  }, [themeId]);

  // Keep screen awake during play (Web Wake Lock; Android uses FLAG_KEEP_SCREEN_ON natively)
  useEffect(() => {
    const controller = createScreenWakeLockController({
      disabled: isNativeAndroid(),
      onStatusChange: setWakeLockStatus
    });
    controller.start();
    return () => controller.dispose();
  }, []);

  const standings = useMemo(() => getStandings(game, { includeCurrentRound: false }), [game]);
  // Preserve player table order for 2-column grid (like official app) while displaying live rank pill
  const standingById = useMemo(() => {
    const map = new Map();
    for (const s of standings) map.set(s.player.id, s);
    return map;
  }, [standings]);

  const winInfo = useMemo(() => detectWinners(game), [game]);
  const roundHasData = useMemo(() => hasCurrentRoundActivity(game), [game]);
  const canResume = game.rounds.length > 0 || roundHasData;

  function handleQuickElimination(playerId) {
    const prev = normalizeEntry(game.currentRound?.entries?.[playerId]);
    setGame((g) =>
      updateCurrentRoundEntry(g, playerId, {
        eliminations: prev.eliminations + 1
      })
    );
  }

  function handleSaveEditor(entry, advanceNext = false) {
    if (!editorTarget) return;
    if (editorTarget.mode === 'current') {
      setGame((g) => updateCurrentRoundEntry(g, editorTarget.playerId, entry));
      if (advanceNext) {
        const idx = game.players.findIndex((p) => p.id === editorTarget.playerId);
        const nextPlayer = game.players[idx + 1];
        if (nextPlayer) {
          setEditorTarget({ mode: 'current', playerId: nextPlayer.id });
          return;
        }
      }
    } else if (editorTarget.mode === 'past') {
      setGame((g) => updatePastRoundEntry(g, editorTarget.roundId, editorTarget.playerId, entry));
    }
    setEditorTarget(null);
  }

  const editorData = useMemo(() => {
    if (!editorTarget) return null;
    const player = game.players.find((p) => p.id === editorTarget.playerId);
    if (!player) return null;
    const st = standingById.get(player.id);

    if (editorTarget.mode === 'current') {
      const idx = game.players.findIndex((p) => p.id === player.id);
      return {
        player,
        initialEntry: game.currentRound?.entries?.[player.id],
        currentTotal: st?.score ?? 0,
        titleSubtitle: `Manche ${game.currentRound.number} — Saisie rapide`,
        canNext: idx >= 0 && idx < game.players.length - 1
      };
    }

    const round = game.rounds.find((r) => r.id === editorTarget.roundId);
    if (!round) return null;
    const oldPts = computeEntryPoints(round.entries?.[player.id], game.multiplierMode).total;
    return {
      player,
      initialEntry: round.entries?.[player.id],
      currentTotal: (st?.score ?? 0) - oldPts,
      titleSubtitle: `Correction — Manche ${round.number}`,
      canNext: false
    };
  }, [editorTarget, game, standingById]);

  if (view === 'setup') {
    return (
      <SetupScreen
        initialGame={game}
        canResume={canResume}
        soundEnabled={soundEnabled}
        onToggleSound={handleToggleSound}
        onStart={(config) => {
          playStartRooster({ enabled: soundEnabled });
          setGame(createInitialGame(config));
          setView('play');
        }}
        onResume={() => setView('play')}
      />
    );
  }

  return (
    <>
      {/* Bandeau supérieur crème officiel */}
      <header className="topbar">
        <div className="topbar-inner">
          <button
            type="button"
            className="topbar-btn"
            onClick={() => setView('setup')}
            title="Configuration des joueurs"
            aria-label="Configuration des joueurs"
          >
            ←
          </button>

          <button
            type="button"
            className="objective-pill tabular"
            onClick={() => setView((v) => (v === 'settings' ? 'play' : 'settings'))}
            title="Réglages et objectif"
          >
            <span>Objectif : {game.targetScore}</span>
            <EggIcon size={17} />
          </button>

          <div className="topbar-right">
            <button
              type="button"
              className="topbar-btn"
              onClick={handleToggleSound}
              title={soundEnabled ? 'Couper les sons' : 'Activer les sons'}
              aria-label={soundEnabled ? 'Couper les sons' : 'Activer les sons'}
            >
              {soundEnabled ? '🔊' : '🔇'}
            </button>
            <button
              type="button"
              className="topbar-btn"
              disabled={!game.history || game.history.length === 0}
              onClick={() => setGame((g) => undoLastAction(g))}
              title="Annuler la dernière action"
              aria-label="Annuler"
            >
              ↶
            </button>
            <button
              type="button"
              className={`topbar-btn ${view === 'history' ? 'active' : ''}`}
              onClick={() => setView((v) => (v === 'history' ? 'play' : 'history'))}
            >
              {view === 'history' ? 'PARTIE' : `M${game.rounds.length}`}
            </button>
          </div>
        </div>
      </header>

      <div className="app-shell">
        {/* Bandeau de victoire */}
        {winInfo.hasWinner && !game.continueAfterWin && (
          <section className="winner-card" aria-live="polite">
            <div>
              <h2 className="winner-title">
                🏆{' '}
                {winInfo.winners.length > 1
                  ? 'Égalité en tête !'
                  : `${winInfo.winners[0].player.name} remporte la partie !`}
              </h2>
              <p className="winner-sub tabular">
                {winInfo.winners.map((w) => w.player.name).join(' & ')} — {winInfo.topScore} œufs
              </p>
            </div>
            <div className="winner-actions">
              <button
                type="button"
                className="btn-secondary"
                style={{ height: 40 }}
                onClick={() => setGame((g) => resetGameScores(g))}
              >
                Nouvelle partie
              </button>
              <button
                type="button"
                className="btn-secondary"
                style={{ height: 40 }}
                onClick={() => setGame((g) => ({ ...g, continueAfterWin: true }))}
              >
                Continuer
              </button>
            </div>
          </section>
        )}

        {/* VUE PARTIE : Grille 2 colonnes de cartes crème à bord blanc */}
        {view === 'play' && (
          <main className="players-grid">
            {game.players.map((player) => {
              const st = standingById.get(player.id);
              const score = st?.score ?? 0;
              const rank = st?.rank ?? 1;
              const currentEntry = st?.currentEntry ?? normalizeEntry({});
              const currentPoints = st?.currentPoints ?? computeEntryPoints(currentEntry, game.multiplierMode);
              const reachedTarget = st?.reachedTarget ?? false;
              const hasPending = currentPoints.total > 0 || currentEntry.eliminated;
              const proximity = getProximityState(score, game.targetScore);
              const proximityClass =
                proximity.level === 'winner'
                  ? 'has-winner'
                  : proximity.level === 'hot'
                    ? 'proximity-hot'
                    : proximity.level === 'warm'
                      ? 'proximity-warm'
                      : '';

              return (
                <article
                  key={player.id}
                  className={`player-card ${proximityClass}`}
                >
                  <div className="card-top-row">
                    <span className={`rank-pill tabular ${rank === 1 && score > 0 ? 'first' : ''}`}>
                      {formatOrdinal(rank)}
                    </span>
                    {proximity.level !== 'normal' && (
                      <span className={`proximity-pill tabular ${proximity.level}`}>
                        {proximity.emoji}{' '}
                        {proximity.level === 'winner' ? 'Gagné' : `-${proximity.remaining}`}
                      </span>
                    )}
                  </div>

                  <h2 className="player-card-name" style={{ color: player.color }}>
                    {player.name}
                  </h2>

                  <button
                    type="button"
                    className="score-pill-btn"
                    onClick={() => setEditorTarget({ mode: 'current', playerId: player.id })}
                    aria-label={`Saisir les points de ${player.name} (score actuel ${score})`}
                  >
                    <span className="score-pill-value tabular">{score}</span>
                    <EggIcon size={20} golden={currentEntry.goldenEggs > 0 && !currentEntry.eliminated} />
                  </button>

                  <div className="pending-strip">
                    {!hasPending && (
                      <span className="mini-badge hint">Manche {game.currentRound.number}</span>
                    )}
                    {currentEntry.eliminated && (
                      <span className="mini-badge eliminated">💥 Éliminé</span>
                    )}
                    {currentPoints.total > 0 && (
                      <span className="mini-badge pending tabular">+{currentPoints.total}</span>
                    )}
                    {!currentEntry.eliminated && currentEntry.goldenEggs > 0 && (
                      <span className="mini-badge gold tabular">×{currentPoints.multiplier}</span>
                    )}
                  </div>

                  <button
                    type="button"
                    className="plus10-btn tabular"
                    onClick={() => handleQuickElimination(player.id)}
                    title={`Prime d'élimination +${ELIMINATION_BONUS} pour ${player.name}`}
                  >
                    +{ELIMINATION_BONUS}
                  </button>
                </article>
              );
            })}
          </main>
        )}

        {/* VUE HISTORIQUE DES MANCHES (Correction rapide) */}
        {view === 'history' && (
          <section className="panel-card">
            <div className="section-label" style={{ marginBottom: 0 }}>
              <span>Historique des manches ({game.rounds.length})</span>
              <button
                type="button"
                className="topbar-btn"
                style={{ height: 32 }}
                onClick={() => setView('play')}
              >
                Retour
              </button>
            </div>
            <p className="history-hint">
              Touchez un score pour corriger les œufs, un œuf d’or ou une prime +10.
            </p>
            {game.rounds.length === 0 ? (
              <div className="empty-state">
                Aucune manche validée pour l’instant.
              </div>
            ) : (
              [...game.rounds].reverse().map((round) => (
                <div key={round.id} className="round-block">
                  <div className="round-block-head">
                    <strong>Manche {round.number}</strong>
                    <button
                      type="button"
                      className="topbar-btn"
                      style={{ height: 30, fontSize: '0.75rem' }}
                      onClick={() => setGame((g) => deletePastRound(g, round.id))}
                    >
                      Supprimer
                    </button>
                  </div>
                  <div className="round-cells">
                    {game.players.map((player) => {
                      const entry = normalizeEntry(round.entries?.[player.id]);
                      const pts = computeEntryPoints(entry, game.multiplierMode);
                      return (
                        <button
                          key={player.id}
                          type="button"
                          className="round-cell-btn"
                          onClick={() =>
                            setEditorTarget({
                              mode: 'past',
                              roundId: round.id,
                              playerId: player.id
                            })
                          }
                        >
                          <span className="round-cell-name" style={{ color: player.color }}>
                            {player.name}
                          </span>
                          <span className="round-cell-score tabular">+{pts.total}</span>
                          <span className="round-cell-detail tabular">
                            {entry.eliminated
                              ? `Éliminé${entry.eliminations ? ` +${pts.bonusPoints}` : ''}`
                              : `${entry.eggs} œufs${pts.multiplier > 1 ? ` ×${pts.multiplier}` : ''}${entry.eliminations ? ` +${pts.bonusPoints}` : ''}`}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))
            )}
          </section>
        )}

        {/* VUE RÉGLAGES */}
        {view === 'settings' && (
          <section className="panel-card">
            <div className="section-label" style={{ marginBottom: 0 }}>
              <span>Réglages de la partie</span>
              <button
                type="button"
                className="topbar-btn"
                style={{ height: 32 }}
                onClick={() => setView('play')}
              >
                Fermer
              </button>
            </div>

            <div>
              <div className="section-label">
                <span>Objectif de victoire</span>
                <span className="tabular">{game.targetScore} œufs</span>
              </div>
              <div className="preset-row">
                {TARGET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className={`preset-btn tabular ${game.targetScore === preset ? 'active' : ''}`}
                    onClick={() => setGame((g) => updateGameSettings(g, { targetScore: preset }))}
                  >
                    {preset}
                  </button>
                ))}
                <input
                  type="number"
                  inputMode="numeric"
                  min="10"
                  max="9999"
                  className="settings-input tabular"
                  style={{ width: 90, height: 38 }}
                  value={game.targetScore}
                  onChange={(e) =>
                    setGame((g) =>
                      updateGameSettings(g, { targetScore: clampInt(e.target.value, 10, 9999) })
                    )
                  }
                  aria-label="Objectif personnalisé"
                />
              </div>
            </div>

            <div>
              <div className="section-label">
                <span>Règle des Œufs d’or</span>
              </div>
              <div className="theme-list">
                {Object.values(MULTIPLIER_MODES).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`theme-option ${game.multiplierMode === mode.id ? 'active' : ''}`}
                    onClick={() => setGame((g) => updateGameSettings(g, { multiplierMode: mode.id }))}
                  >
                    <div>
                      <div style={{ fontWeight: 900 }}>{mode.label}</div>
                      <div style={{ fontSize: '0.78rem', opacity: 0.85 }}>{mode.description}</div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="section-label">
                <span>🐓 Effets sonores (coq)</span>
                <span>{soundEnabled ? 'Activés' : 'Coupés'}</span>
              </div>
              <div className="preset-row">
                <button
                  type="button"
                  className={`preset-btn ${soundEnabled ? 'active' : ''}`}
                  onClick={() => setSoundEnabled((v) => !v)}
                >
                  {soundEnabled ? '🔊 Son activé' : '🔇 Son coupé'}
                </button>
                <button
                  type="button"
                  className="preset-btn"
                  onClick={() => playStartRooster({ enabled: true })}
                >
                  Début
                </button>
                <button
                  type="button"
                  className="preset-btn"
                  onClick={() => playRoundEndRooster({ enabled: true })}
                >
                  Manche
                </button>
                <button
                  type="button"
                  className="preset-btn"
                  onClick={() => playVictoryRooster({ enabled: true })}
                >
                  Victoire
                </button>
              </div>
            </div>

            <div>
              <div className="section-label">
                <span>☀️ Écran maintenu allumé</span>
                <span>
                  {wakeLockStatus === 'active' || wakeLockStatus === 'native'
                    ? 'Actif'
                    : wakeLockStatus === 'unsupported'
                      ? 'Non supporté'
                      : 'Actif au 1er toucher'}
                </span>
              </div>
              <p className="history-hint">
                La mise en veille de l’écran est désactivée automatiquement tant que l’application est ouverte.
              </p>
            </div>

            <div>
              <div className="section-label">
                <span>Thème visuel</span>
              </div>
              <div className="theme-list">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`theme-option ${themeId === t.id ? 'active' : ''}`}
                    onClick={() => setThemeId(t.id)}
                  >
                    <div>
                      <div style={{ fontWeight: 900 }}>{t.name}</div>
                      <div style={{ fontSize: '0.78rem', opacity: 0.85 }}>{t.description}</div>
                    </div>
                    <span className="theme-swatch" style={{ background: t.themeColor }} />
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              className="btn-primary"
              onClick={() => {
                setGame((g) => resetGameScores(g));
                setView('play');
              }}
            >
              🔄 Remettre les scores à 0
            </button>

            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowPrivacyInline((v) => !v)}
            >
              🔒 {showPrivacyInline ? 'Masquer la confidentialité' : 'Politique de confidentialité (hors ligne)'}
            </button>

            {showPrivacyInline && (
              <div
                className="privacy-box"
                dangerouslySetInnerHTML={{
                  __html: privacyHtml.match(/<body[^>]*>([\s\S]*)<\/body>/i)?.[1] || privacyHtml
                }}
              />
            )}

            <a
              href="./privacy.html"
              target="_blank"
              rel="noreferrer"
              style={{ fontSize: '0.82rem', fontWeight: 800, textAlign: 'center', color: 'var(--muted)' }}
            >
              Ouvrir privacy.html
            </a>
          </section>
        )}
      </div>

      {/* Bouton splash jaune en bas pour valider la manche */}
      {view === 'play' && roundHasData && (
        <div className="bottom-bar">
          <div className="bottom-bar-inner">
            <button
              type="button"
              className="splash-cta"
              onClick={() => {
                const nextGame = commitCurrentRound(game);
                const nextWin = detectWinners(nextGame);
                if (nextWin.hasWinner && !game.continueAfterWin) {
                  playVictoryRooster({ enabled: soundEnabled });
                  navigator.vibrate?.([80, 40, 120]);
                } else {
                  playRoundEndRooster({ enabled: soundEnabled });
                  const nextStandings = getStandings(nextGame, { includeCurrentRound: false });
                  const anyHot = nextStandings.some(
                    (s) => getProximityState(s.score, nextGame.targetScore).level === 'hot'
                  );
                  if (anyHot) {
                    navigator.vibrate?.([40, 30, 40]);
                  }
                }
                setGame(nextGame);
              }}
            >
              VALIDER MANCHE {game.currentRound.number}
            </button>
          </div>
        </div>
      )}

      {/* Tiroir de saisie rapide / correction */}
      {editorData && (
        <ScoreEditorSheet
          player={editorData.player}
          initialEntry={editorData.initialEntry}
          currentTotal={editorData.currentTotal}
          multiplierMode={game.multiplierMode}
          titleSubtitle={editorData.titleSubtitle}
          canNext={editorData.canNext}
          onSave={(entry) => handleSaveEditor(entry, false)}
          onSaveAndNext={(entry) => handleSaveEditor(entry, true)}
          onClose={() => setEditorTarget(null)}
        />
      )}
    </>
  );
}

// Register offline Service Worker on Web/PWA (not inside native Android WebView)
if ('serviceWorker' in navigator && !isNativeAndroid()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // ignore
    });
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
