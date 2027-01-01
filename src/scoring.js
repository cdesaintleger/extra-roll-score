export const DEFAULT_TARGET_SCORE = 100;
export const ELIMINATION_BONUS = 10;
export const EGG_CARD_VALUES = [1, 2, 3, 4, 5, 6];
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 10;
export const MAX_GOLDEN_EGGS = 4;

export const PLAYER_COLORS = [
  '#3466B5', // Bleu (Joueur 1)
  '#638C3B', // Vert (Joueur 2)
  '#C98A2B', // Ocre doré (Joueur 3)
  '#D9642B', // Orange brûlé (Joueur 4)
  '#D63333', // Rouge carte 6/8
  '#8E1B32', // Bordeaux carte 7
  '#6B46A8', // Violet
  '#1E8A7E', // Sarcelle
  '#C73866', // Framboise
  '#14245C'  // Bleu marine
];

export const PLAYER_AVATARS = ['🥚', '🐔', '🦊', '🍳', '🎲', '🐥', '🌟', '🔥', '🍀', '👑'];

export const MULTIPLIER_MODES = {
  additive: {
    id: 'additive',
    label: 'Cumulatif (×2, ×3, ×4…)',
    description: '1 œuf d’or = ×2, 2 œufs d’or = ×3, 3 œufs d’or = ×4'
  },
  exponential: {
    id: 'exponential',
    label: 'Doublant (×2, ×4, ×8…)',
    description: 'Chaque œuf d’or double le total des œufs de la manche'
  }
};

export function clampInt(value, min = 0, max = 9999) {
  const parsed = Number.parseInt(String(value), 10);
  if (!Number.isFinite(parsed)) return min;
  return Math.max(min, Math.min(max, parsed));
}

export function computeMultiplier(goldenEggs, mode = 'additive') {
  const count = clampInt(goldenEggs, 0, MAX_GOLDEN_EGGS);
  if (count === 0) return 1;
  if (mode === 'exponential') {
    return 2 ** count;
  }
  return 1 + count;
}

export function normalizeEntry(entry = {}) {
  const eliminated = Boolean(entry.eliminated);
  const eggs = clampInt(entry.eggs ?? 0, 0, 999);
  const goldenEggs = clampInt(entry.goldenEggs ?? 0, 0, MAX_GOLDEN_EGGS);
  const eliminations = clampInt(entry.eliminations ?? 0, 0, 20);
  return {
    eggs,
    goldenEggs,
    eliminations,
    eliminated
  };
}

export function computeEntryPoints(entry, multiplierMode = 'additive') {
  const normalized = normalizeEntry(entry);
  const multiplier = computeMultiplier(normalized.goldenEggs, multiplierMode);
  const eggPoints = normalized.eliminated ? 0 : normalized.eggs * multiplier;
  const bonusPoints = normalized.eliminations * ELIMINATION_BONUS;
  return {
    eggPoints,
    bonusPoints,
    multiplier,
    total: eggPoints + bonusPoints
  };
}

export function formatEntryBreakdown(entry, multiplierMode = 'additive') {
  const normalized = normalizeEntry(entry);
  const { multiplier, total } = computeEntryPoints(normalized, multiplierMode);
  const parts = [];

  if (normalized.eliminated) {
    parts.push('Éliminé (0)');
  } else if (normalized.eggs > 0 || normalized.eliminations === 0) {
    if (multiplier > 1) {
      parts.push(`${normalized.eggs} × ${multiplier}`);
    } else {
      parts.push(`${normalized.eggs}`);
    }
  }

  if (normalized.eliminations > 0) {
    parts.push(`+${normalized.eliminations * ELIMINATION_BONUS}`);
  }

  return `${parts.join(' ')} = ${total}`;
}

export function createPlayer(name, index = 0, id = null) {
  const cleanName = String(name || '').trim() || `Joueur ${index + 1}`;
  return {
    id: id || `p_${Date.now().toString(36)}_${index}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    color: PLAYER_COLORS[index % PLAYER_COLORS.length],
    avatar: PLAYER_AVATARS[index % PLAYER_AVATARS.length]
  };
}

export function createEmptyRound(players, roundNumber = 1) {
  const entries = {};
  for (const player of players) {
    entries[player.id] = {
      eggs: 0,
      goldenEggs: 0,
      eliminations: 0,
      eliminated: false
    };
  }
  return {
    id: `r_${roundNumber}_${Date.now().toString(36)}`,
    number: roundNumber,
    entries,
    createdAt: Date.now()
  };
}

export function createInitialGame({
  playerNames = ['Joueur 1', 'Joueur 2', 'Joueur 3'],
  targetScore = DEFAULT_TARGET_SCORE,
  multiplierMode = 'additive'
} = {}) {
  const names = playerNames.slice(0, MAX_PLAYERS);
  while (names.length < MIN_PLAYERS) {
    names.push(`Joueur ${names.length + 1}`);
  }
  const players = names.map((name, idx) => createPlayer(name, idx));
  return {
    version: 1,
    targetScore: clampInt(targetScore, 10, 9999),
    multiplierMode: multiplierMode === 'exponential' ? 'exponential' : 'additive',
    players,
    rounds: [],
    currentRound: createEmptyRound(players, 1),
    history: [],
    continueAfterWin: false
  };
}

export function getPlayerTotals(game, { includeCurrentRound = false } = {}) {
  const totals = {};
  for (const player of game.players) {
    totals[player.id] = 0;
  }

  for (const round of game.rounds) {
    for (const player of game.players) {
      const entry = round.entries?.[player.id];
      if (entry) {
        totals[player.id] += computeEntryPoints(entry, game.multiplierMode).total;
      }
    }
  }

  if (includeCurrentRound && game.currentRound) {
    for (const player of game.players) {
      const entry = game.currentRound.entries?.[player.id];
      if (entry) {
        totals[player.id] += computeEntryPoints(entry, game.multiplierMode).total;
      }
    }
  }

  return totals;
}

export function getStandings(game, { includeCurrentRound = false } = {}) {
  const totals = getPlayerTotals(game, { includeCurrentRound });
  const ranked = game.players
    .map((player) => {
      const score = totals[player.id] ?? 0;
      const currentEntry = normalizeEntry(game.currentRound?.entries?.[player.id]);
      const currentPoints = computeEntryPoints(currentEntry, game.multiplierMode);
      const progress = Math.min(100, Math.round((score / Math.max(1, game.targetScore)) * 100));
      return {
        player,
        score,
        currentEntry,
        currentPoints,
        progress,
        reachedTarget: score >= game.targetScore
      };
    })
    .sort((a, b) => b.score - a.score);

  let rank = 1;
  return ranked.map((item, idx) => {
    if (idx > 0 && item.score < ranked[idx - 1].score) {
      rank = idx + 1;
    }
    return { ...item, rank };
  });
}

export function detectWinners(game) {
  const standings = getStandings(game, { includeCurrentRound: false });
  const qualifiers = standings.filter((s) => s.score >= game.targetScore);
  if (qualifiers.length === 0) {
    return { hasWinner: false, winners: [], topScore: standings[0]?.score ?? 0 };
  }
  const topScore = qualifiers[0].score;
  const winners = qualifiers.filter((s) => s.score === topScore);
  return {
    hasWinner: true,
    winners,
    topScore
  };
}

function pushHistory(game) {
  const snapshot = {
    rounds: structuredClone(game.rounds),
    currentRound: structuredClone(game.currentRound),
    continueAfterWin: game.continueAfterWin
  };
  return [...(game.history || []).slice(-19), snapshot];
}

export function updateCurrentRoundEntry(game, playerId, partialEntry) {
  const prev = normalizeEntry(game.currentRound?.entries?.[playerId]);
  const nextEntry = normalizeEntry({ ...prev, ...partialEntry });
  return {
    ...game,
    history: pushHistory(game),
    currentRound: {
      ...game.currentRound,
      entries: {
        ...game.currentRound.entries,
        [playerId]: nextEntry
      }
    }
  };
}

export function commitCurrentRound(game) {
  const committedRound = {
    ...structuredClone(game.currentRound),
    committedAt: Date.now()
  };
  const nextNumber = game.rounds.length + 2;
  return {
    ...game,
    history: pushHistory(game),
    rounds: [...game.rounds, committedRound],
    currentRound: createEmptyRound(game.players, nextNumber)
  };
}

export function updatePastRoundEntry(game, roundId, playerId, partialEntry) {
  const nextRounds = game.rounds.map((round) => {
    if (round.id !== roundId) return round;
    const prev = normalizeEntry(round.entries?.[playerId]);
    return {
      ...round,
      entries: {
        ...round.entries,
        [playerId]: normalizeEntry({ ...prev, ...partialEntry })
      }
    };
  });

  return {
    ...game,
    history: pushHistory(game),
    rounds: nextRounds
  };
}

export function deletePastRound(game, roundId) {
  const filtered = game.rounds
    .filter((round) => round.id !== roundId)
    .map((round, idx) => ({ ...round, number: idx + 1 }));

  return {
    ...game,
    history: pushHistory(game),
    rounds: filtered,
    currentRound: {
      ...game.currentRound,
      number: filtered.length + 1
    }
  };
}

export function undoLastAction(game) {
  if (!game.history || game.history.length === 0) return game;
  const last = game.history[game.history.length - 1];
  return {
    ...game,
    rounds: last.rounds,
    currentRound: last.currentRound,
    continueAfterWin: last.continueAfterWin,
    history: game.history.slice(0, -1)
  };
}

export function resetGameScores(game) {
  return {
    ...game,
    rounds: [],
    currentRound: createEmptyRound(game.players, 1),
    history: [],
    continueAfterWin: false
  };
}

export function addPlayerToGame(game, name) {
  if (game.players.length >= MAX_PLAYERS) return game;
  const player = createPlayer(name, game.players.length);
  const nextPlayers = [...game.players, player];
  const emptyEntry = normalizeEntry({});
  return {
    ...game,
    players: nextPlayers,
    currentRound: {
      ...game.currentRound,
      entries: {
        ...game.currentRound.entries,
        [player.id]: emptyEntry
      }
    },
    rounds: game.rounds.map((round) => ({
      ...round,
      entries: {
        ...round.entries,
        [player.id]: emptyEntry
      }
    }))
  };
}

export function removePlayerFromGame(game, playerId) {
  if (game.players.length <= MIN_PLAYERS) return game;
  const nextPlayers = game.players.filter((p) => p.id !== playerId);
  const strip = (entries) => {
    const copy = { ...entries };
    delete copy[playerId];
    return copy;
  };
  return {
    ...game,
    players: nextPlayers,
    currentRound: {
      ...game.currentRound,
      entries: strip(game.currentRound.entries)
    },
    rounds: game.rounds.map((round) => ({
      ...round,
      entries: strip(round.entries)
    }))
  };
}

export function renamePlayer(game, playerId, newName) {
  const clean = String(newName || '').trim();
  if (!clean) return game;
  return {
    ...game,
    players: game.players.map((p) => (p.id === playerId ? { ...p, name: clean } : p))
  };
}

export function updateGameSettings(game, { targetScore, multiplierMode } = {}) {
  return {
    ...game,
    targetScore: targetScore !== undefined ? clampInt(targetScore, 10, 9999) : game.targetScore,
    multiplierMode:
      multiplierMode === 'exponential' || multiplierMode === 'additive'
        ? multiplierMode
        : game.multiplierMode
  };
}

export function hasCurrentRoundActivity(game) {
  if (!game.currentRound?.entries) return false;
  return Object.values(game.currentRound.entries).some((entry) => {
    const n = normalizeEntry(entry);
    return n.eggs > 0 || n.goldenEggs > 0 || n.eliminations > 0 || n.eliminated;
  });
}

export function getProximityState(score, targetScore = DEFAULT_TARGET_SCORE) {
  const safeTarget = Math.max(1, targetScore);
  const remaining = Math.max(0, safeTarget - score);
  const ratio = score / safeTarget;

  if (score >= safeTarget) {
    return { level: 'winner', remaining: 0, ratio: 1, emoji: '🏆', label: 'Objectif atteint !' };
  }
  if (ratio >= 0.85) {
    return { level: 'hot', remaining, ratio, emoji: '🔥', label: `Plus que ${remaining}` };
  }
  if (ratio >= 0.7) {
    return { level: 'warm', remaining, ratio, emoji: '😮', label: `-${remaining}` };
  }
  return { level: 'normal', remaining, ratio, emoji: '', label: '' };
}

export function getRiskTone(points) {
  if (points >= 30) return 'danger';
  if (points >= 15) return 'warm';
  if (points > 0) return 'safe';
  return 'neutral';
}
