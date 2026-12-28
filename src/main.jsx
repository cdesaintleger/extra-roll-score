import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './themes.css';
import './styles.css';
import privacyHtml from './privacy-policy.html?raw';
import {
  DEFAULT_TARGET_SCORE,
  ELIMINATION_BONUS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  MULTIPLIER_MODES,
  addPlayerToGame,
  clampInt,
  commitCurrentRound,
  computeEntryPoints,
  computeMultiplier,
  createInitialGame,
  deletePastRound,
  detectWinners,
  formatEntryBreakdown,
  getRiskTone,
  getStandings,
  hasCurrentRoundActivity,
  normalizeEntry,
  removePlayerFromGame,
  renamePlayer,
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

const GAME_STORAGE_KEY = 'extra-roll-score-game-v1';
const TARGET_PRESETS = [50, 100, 150, 200];

function loadSavedGame() {
  try {
    const raw = localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) return createInitialGame();
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.players) || parsed.players.length < MIN_PLAYERS) {
      return createInitialGame();
    }
    return parsed;
  } catch {
    return createInitialGame();
  }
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

  useEffect(() => {
    setEntry(normalizeEntry(initialEntry));
  }, [player.id, initialEntry]);

  const points = computeEntryPoints(entry, multiplierMode);
  const tone = entry.eliminated ? 'danger' : getRiskTone(points.total);

  function addEggs(delta) {
    setEntry((prev) => ({
      ...prev,
      eliminated: false,
      eggs: clampInt(prev.eggs + delta, 0, 999)
    }));
  }

  function setEggsDirect(value) {
    if (value === '') {
      setEntry((prev) => ({ ...prev, eliminated: false, eggs: 0 }));
      return;
    }
    setEntry((prev) => ({
      ...prev,
      eliminated: false,
      eggs: clampInt(value, 0, 999)
    }));
  }

  function toggleEliminated() {
    setEntry((prev) => ({
      ...prev,
      eliminated: !prev.eliminated
    }));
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
          <div className="sheet-title-wrap">
            <span className="player-avatar" style={{ background: player.color + '24' }}>
              {player.avatar}
            </span>
            <div>
              <h2 className="sheet-title">{player.name}</h2>
              <p className="sheet-subtitle">{titleSubtitle}</p>
            </div>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>

        {/* Live Calculation Preview */}
        <div className={`live-formula tone-${tone}`}>
          <div>
            <div className="live-breakdown tabular">
              {formatEntryBreakdown(entry, multiplierMode)}
            </div>
            <div className="sheet-subtitle tabular">
              Total : {currentTotal} → <strong>{currentTotal + points.total} pts</strong>
            </div>
          </div>
          <div className="live-total tabular">+{points.total}</div>
        </div>

        {/* Œufs récoltés */}
        <div>
          <div className="section-label">
            <span>🥚 Œufs récoltés</span>
            <button
              type="button"
              className={`chip-btn ${entry.eliminated ? 'active-danger' : 'danger'}`}
              style={{ height: 30, padding: '0 10px', fontSize: '0.76rem' }}
              onClick={toggleEliminated}
            >
              {entry.eliminated ? '💥 Éliminé (actif)' : '💥 Éliminé (0 œuf)'}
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
              type="number"
              inputMode="numeric"
              min="0"
              max="999"
              className="egg-number-input tabular"
              value={entry.eliminated ? 0 : entry.eggs}
              onChange={(e) => setEggsDirect(e.target.value)}
              aria-label="Nombre d'œufs"
            />
            <button
              type="button"
              className="stepper-btn"
              onClick={() => setEntry((prev) => ({ ...prev, eggs: 0, goldenEggs: 0, eliminated: false }))}
              aria-label="Remettre les œufs à zéro"
            >
              0
            </button>
          </div>
          <div className="quick-grid">
            {[1, 2, 3, 5, 10, 15].map((n) => (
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
            <span>✨ Œufs d’or (multiplicateur)</span>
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

        {/* Bonus éliminations +10 */}
        <div>
          <div className="section-label">
            <span>🎯 Primes d’élimination (+{ELIMINATION_BONUS} pts)</span>
            <span className="tabular">+{points.bonusPoints} pts</span>
          </div>
          <div className="elim-row">
            <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>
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
              <span className="stepper-val tabular">
                {entry.eliminations} (+{points.bonusPoints})
              </span>
              <button
                type="button"
                className="stepper-btn"
                onClick={() => changeEliminations(1)}
                aria-label="Ajouter une élimination (+10)"
              >
                +
              </button>
            </div>
          </div>
        </div>

        <div className="sheet-footer">
          <button type="button" className="secondary-btn" onClick={() => onSave(entry)}>
            Enregistrer
          </button>
          {canNext ? (
            <button
              type="button"
              className="primary-btn"
              onClick={() => onSaveAndNext(entry)}
            >
              Suivant →
            </button>
          ) : (
            <button
              type="button"
              className="primary-btn"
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
  const [game, setGame] = useState(loadSavedGame);
  const [themeId, setThemeId] = useState(loadSavedTheme);
  const [tab, setTab] = useState('play'); // 'play' | 'history' | 'settings'
  const [editorTarget, setEditorTarget] = useState(null); // { mode: 'current' | 'past', roundId?, playerId }
  const [newPlayerName, setNewPlayerName] = useState('');
  const [showPrivacyInline, setShowPrivacyInline] = useState(false);

  // Persist game locally
  useEffect(() => {
    try {
      localStorage.setItem(GAME_STORAGE_KEY, JSON.stringify(game));
    } catch {
      // ignore storage quota errors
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
      disabled: isNativeAndroid()
    });
    controller.start();
    return () => controller.dispose();
  }, []);

  const standings = useMemo(() => getStandings(game, { includeCurrentRound: false }), [game]);
  const winInfo = useMemo(() => detectWinners(game), [game]);
  const roundHasData = useMemo(() => hasCurrentRoundActivity(game), [game]);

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

  function handleCommitRound() {
    setGame((g) => commitCurrentRound(g));
  }

  function handleAddPlayer(e) {
    e.preventDefault();
    if (game.players.length >= MAX_PLAYERS) return;
    setGame((g) => addPlayerToGame(g, newPlayerName || `Joueur ${g.players.length + 1}`));
    setNewPlayerName('');
  }

  const editorData = useMemo(() => {
    if (!editorTarget) return null;
    const player = game.players.find((p) => p.id === editorTarget.playerId);
    if (!player) return null;

    if (editorTarget.mode === 'current') {
      const idx = game.players.findIndex((p) => p.id === player.id);
      const standing = standings.find((s) => s.player.id === player.id);
      return {
        player,
        initialEntry: game.currentRound?.entries?.[player.id],
        currentTotal: standing?.score ?? 0,
        titleSubtitle: `Manche ${game.currentRound.number} — Saisie rapide`,
        canNext: idx >= 0 && idx < game.players.length - 1
      };
    }

    const round = game.rounds.find((r) => r.id === editorTarget.roundId);
    if (!round) return null;
    const standing = standings.find((s) => s.player.id === player.id);
    const oldEntryPts = computeEntryPoints(round.entries?.[player.id], game.multiplierMode).total;
    return {
      player,
      initialEntry: round.entries?.[player.id],
      currentTotal: (standing?.score ?? 0) - oldEntryPts,
      titleSubtitle: `Correction — Manche ${round.number}`,
      canNext: false
    };
  }, [editorTarget, game, standings]);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <img src="./logo.svg" alt="" className="brand-logo" />
          <div className="brand-text">
            <h1 className="brand-title">Extra Roll Score</h1>
            <div className="brand-meta">
              <span className="pill tabular">Manche {game.currentRound.number}</span>
              <span className="pill pill-gold tabular">Objectif {game.targetScore} pts</span>
            </div>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="icon-btn"
            disabled={!game.history || game.history.length === 0}
            onClick={() => setGame((g) => undoLastAction(g))}
            title="Annuler la dernière action"
          >
            ↶
          </button>
        </div>
      </header>

      <nav className="tabs" aria-label="Navigation principale">
        <button
          type="button"
          className={`tab-btn ${tab === 'play' ? 'active' : ''}`}
          onClick={() => setTab('play')}
        >
          🎲 Partie
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'history' ? 'active' : ''}`}
          onClick={() => setTab('history')}
        >
          📋 Manches ({game.rounds.length})
        </button>
        <button
          type="button"
          className={`tab-btn ${tab === 'settings' ? 'active' : ''}`}
          onClick={() => setTab('settings')}
        >
          ⚙️ Réglages
        </button>
      </nav>

      {/* Winner Banner */}
      {winInfo.hasWinner && !game.continueAfterWin && (
        <section className="winner-card" aria-live="polite">
          <div className="winner-header">
            <div>
              <h2 className="winner-title">
                🏆 {winInfo.winners.length > 1 ? 'Égalité en tête !' : `${winInfo.winners[0].player.name} remporte la partie !`}
              </h2>
              <p className="winner-sub tabular">
                {winInfo.winners.map((w) => `${w.player.avatar} ${w.player.name}`).join(' & ')} — {winInfo.topScore} points (objectif {game.targetScore})
              </p>
            </div>
          </div>
          <div className="winner-actions">
            <button
              type="button"
              className="primary-btn"
              style={{ height: 42, fontSize: '0.9rem' }}
              onClick={() => setGame((g) => resetGameScores(g))}
            >
              🔄 Nouvelle partie
            </button>
            <button
              type="button"
              className="secondary-btn"
              style={{ height: 42 }}
              onClick={() => setGame((g) => ({ ...g, continueAfterWin: true }))}
            >
              Continuer
            </button>
          </div>
        </section>
      )}

      {/* TAB: PLAY */}
      {tab === 'play' && (
        <main className="players-list">
          {standings.map(({ player, score, currentEntry, currentPoints, progress, rank, reachedTarget }) => {
            const hasPending = currentPoints.total > 0 || currentEntry.eliminated;
            return (
              <article
                key={player.id}
                className={`player-card ${reachedTarget ? 'has-winner' : ''}`}
              >
                <div className="player-row">
                  <button
                    type="button"
                    className="player-main"
                    onClick={() => setEditorTarget({ mode: 'current', playerId: player.id })}
                  >
                    <span className="player-avatar" style={{ background: player.color + '24' }}>
                      {player.avatar}
                      <span className={`rank-badge tabular ${rank === 1 && score > 0 ? 'first' : ''}`}>
                        {rank === 1 && score > 0 ? '👑' : rank}
                      </span>
                    </span>
                    <div className="player-info">
                      <div className="player-name">{player.name}</div>
                      <div className="player-round-status">
                        {!hasPending && (
                          <span className="pill" style={{ opacity: 0.72 }}>
                            Toucher pour saisir
                          </span>
                        )}
                        {currentEntry.eliminated && (
                          <span className="pill pill-danger">💥 Éliminé</span>
                        )}
                        {!currentEntry.eliminated && currentEntry.eggs > 0 && (
                          <span className="pill pill-safe tabular">
                            🥚 {currentEntry.eggs}
                          </span>
                        )}
                        {!currentEntry.eliminated && currentEntry.goldenEggs > 0 && (
                          <span className="pill pill-gold tabular">
                            ✨ ×{currentPoints.multiplier}
                          </span>
                        )}
                        {currentEntry.eliminations > 0 && (
                          <span className="pill tabular">
                            🎯 +{currentPoints.bonusPoints}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  <div className="player-score-col">
                    <button
                      type="button"
                      className="quick-elim-btn tabular"
                      onClick={() => handleQuickElimination(player.id)}
                      title={`Ajouter +${ELIMINATION_BONUS} pts (prime d'élimination) à ${player.name}`}
                    >
                      🎯 +{ELIMINATION_BONUS}
                    </button>
                    <button
                      type="button"
                      className="score-total"
                      style={{ background: 'transparent', border: 'none', padding: 0 }}
                      onClick={() => setEditorTarget({ mode: 'current', playerId: player.id })}
                    >
                      <span className="score-number tabular">{score}</span>
                      <span className="score-preview tabular">
                        {currentPoints.total > 0 ? `+${currentPoints.total} → ${score + currentPoints.total}` : `/ ${game.targetScore}`}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="progress-track" aria-hidden="true">
                  <div
                    className="progress-fill"
                    style={{
                      width: `${progress}%`,
                      background: reachedTarget ? 'var(--gold)' : player.color
                    }}
                  />
                </div>
              </article>
            );
          })}
        </main>
      )}

      {/* TAB: HISTORY */}
      {tab === 'history' && (
        <section className="panel-card">
          <p className="history-hint">
            Touchez n’importe quel score ci-dessous pour corriger les œufs, un œuf d’or ou une prime +10.
          </p>
          {game.rounds.length === 0 ? (
            <div className="empty-state">
              Aucune manche clôturée pour le moment.<br />
              Saisissez les points dans l’onglet <strong>Partie</strong> puis validez la manche.
            </div>
          ) : (
            [...game.rounds].reverse().map((round) => (
              <div key={round.id} className="round-block">
                <div className="round-block-head">
                  <strong>Manche {round.number}</strong>
                  <button
                    type="button"
                    className="icon-btn"
                    style={{ height: 30, fontSize: '0.76rem' }}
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
                        <span className="round-cell-name">
                          {player.avatar} {player.name}
                        </span>
                        <span className="round-cell-score tabular">+{pts.total}</span>
                        <span className="round-cell-detail tabular">
                          {entry.eliminated
                            ? `💥 Éliminé${entry.eliminations ? ` +${pts.bonusPoints}` : ''}`
                            : `${entry.eggs}🥚${pts.multiplier > 1 ? ` ×${pts.multiplier}` : ''}${entry.eliminations ? ` +${pts.bonusPoints}` : ''}`}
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

      {/* TAB: SETTINGS */}
      {tab === 'settings' && (
        <section className="players-list">
          {/* Objectif & règle multiplicateur */}
          <div className="panel-card">
            <div className="section-label" style={{ marginBottom: 0 }}>
              <span>🏆 Objectif de victoire</span>
              <span className="tabular">{game.targetScore} pts</span>
            </div>
            <div className="preset-row">
              {TARGET_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  className={`preset-btn tabular ${game.targetScore === preset ? 'active' : ''}`}
                  onClick={() => setGame((g) => updateGameSettings(g, { targetScore: preset }))}
                >
                  {preset} pts
                </button>
              ))}
              <input
                type="number"
                inputMode="numeric"
                min="10"
                max="9999"
                className="settings-input tabular"
                style={{ width: 92, height: 38 }}
                value={game.targetScore}
                onChange={(e) =>
                  setGame((g) =>
                    updateGameSettings(g, { targetScore: clampInt(e.target.value, 10, 9999) })
                  )
                }
                aria-label="Objectif personnalisé"
              />
            </div>

            <div className="section-label" style={{ marginBottom: 0, marginTop: 4 }}>
              <span>✨ Règle des Œufs d’or</span>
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

          {/* Joueurs */}
          <div className="panel-card">
            <div className="section-label" style={{ marginBottom: 0 }}>
              <span>👥 Joueurs ({game.players.length}/{MAX_PLAYERS})</span>
            </div>
            {game.players.map((player) => (
              <div key={player.id} className="roster-item">
                <span style={{ fontSize: '1.25rem' }}>{player.avatar}</span>
                <input
                  type="text"
                  className="settings-input"
                  value={player.name}
                  maxLength={24}
                  onChange={(e) => setGame((g) => renamePlayer(g, player.id, e.target.value))}
                  aria-label={`Nom du joueur ${player.name}`}
                />
                <button
                  type="button"
                  className="icon-btn"
                  disabled={game.players.length <= MIN_PLAYERS}
                  onClick={() => setGame((g) => removePlayerFromGame(g, player.id))}
                  aria-label={`Supprimer ${player.name}`}
                >
                  ✕
                </button>
              </div>
            ))}
            {game.players.length < MAX_PLAYERS && (
              <form className="roster-item" onSubmit={handleAddPlayer}>
                <input
                  type="text"
                  className="settings-input"
                  placeholder="Ajouter un joueur…"
                  maxLength={24}
                  value={newPlayerName}
                  onChange={(e) => setNewPlayerName(e.target.value)}
                />
                <button type="submit" className="secondary-btn" style={{ height: 42 }}>
                  + Ajouter
                </button>
              </form>
            )}
          </div>

          {/* Thèmes */}
          <div className="panel-card">
            <div className="section-label" style={{ marginBottom: 0 }}>
              <span>🎨 Thème visuel</span>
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

          {/* Actions partie & Confidentialité */}
          <div className="panel-card">
            <button
              type="button"
              className="primary-btn"
              onClick={() => {
                setGame((g) => resetGameScores(g));
                setTab('play');
              }}
            >
              🔄 Nouvelle partie (scores à 0)
            </button>
            <button
              type="button"
              className="secondary-btn"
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
              Ouvrir la page privacy.html
            </a>
          </div>
        </section>
      )}

      {/* Floating Round Commit Bar */}
      {tab === 'play' && (
        <div className="bottom-bar">
          <div className="bottom-bar-inner">
            <button
              type="button"
              className="primary-btn"
              disabled={!roundHasData}
              onClick={handleCommitRound}
            >
              ✅ Valider la manche {game.currentRound.number}
            </button>
          </div>
        </div>
      )}

      {/* Score Editor Sheet */}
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
    </div>
  );
}

// Register offline Service Worker on Web/PWA (not inside native Android WebView)
if ('serviceWorker' in navigator && !isNativeAndroid()) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {
      // ignore registration error in dev/unsupported contexts
    });
  });
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
