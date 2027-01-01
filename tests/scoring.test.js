import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_TARGET_SCORE,
  EGG_CARD_VALUES,
  ELIMINATION_BONUS,
  addPlayerToGame,
  commitCurrentRound,
  computeEntryPoints,
  computeMultiplier,
  createInitialGame,
  deletePastRound,
  detectWinners,
  formatEntryBreakdown,
  getProximityState,
  getStandings,
  hasCurrentRoundActivity,
  removePlayerFromGame,
  renamePlayer,
  resetGameScores,
  undoLastAction,
  updateCurrentRoundEntry,
  updateGameSettings,
  updatePastRoundEntry
} from '../src/scoring.js';

test('computeMultiplier supports additive and exponential golden egg modes', () => {
  assert.equal(computeMultiplier(0, 'additive'), 1);
  assert.equal(computeMultiplier(1, 'additive'), 2);
  assert.equal(computeMultiplier(2, 'additive'), 3);
  assert.equal(computeMultiplier(3, 'additive'), 4);

  assert.equal(computeMultiplier(0, 'exponential'), 1);
  assert.equal(computeMultiplier(1, 'exponential'), 2);
  assert.equal(computeMultiplier(2, 'exponential'), 4);
  assert.equal(computeMultiplier(3, 'exponential'), 8);
});

test('computeEntryPoints multiplies eggs by golden eggs and adds +10 elimination bonuses', () => {
  const normal = computeEntryPoints({ eggs: 12, goldenEggs: 1, eliminations: 2, eliminated: false });
  assert.equal(normal.multiplier, 2);
  assert.equal(normal.eggPoints, 24);
  assert.equal(normal.bonusPoints, 2 * ELIMINATION_BONUS);
  assert.equal(normal.total, 44);

  // When eliminated, eggs are lost (0), but +10 elimination bonuses still count!
  const busted = computeEntryPoints({ eggs: 18, goldenEggs: 2, eliminations: 1, eliminated: true });
  assert.equal(busted.eggPoints, 0);
  assert.equal(busted.bonusPoints, 10);
  assert.equal(busted.total, 10);
});

test('formatEntryBreakdown formats readable scoring details', () => {
  assert.equal(formatEntryBreakdown({ eggs: 14, goldenEggs: 1, eliminations: 1 }), '14 × 2 +10 = 38');
  assert.equal(formatEntryBreakdown({ eggs: 9, goldenEggs: 0, eliminations: 0 }), '9 = 9');
  assert.equal(formatEntryBreakdown({ eggs: 12, goldenEggs: 1, eliminations: 2, eliminated: true }), 'Éliminé (0) +20 = 20');
});

test('full round flow, past round correction, undo, and winner detection', () => {
  let game = createInitialGame({
    playerNames: ['Alice', 'Bob', 'Chloé'],
    targetScore: DEFAULT_TARGET_SCORE
  });

  const [alice, bob, chloe] = game.players;
  assert.equal(hasCurrentRoundActivity(game), false);

  // Round 1
  game = updateCurrentRoundEntry(game, alice.id, { eggs: 25, goldenEggs: 1 }); // 50
  game = updateCurrentRoundEntry(game, bob.id, { eggs: 15, eliminations: 2 }); // 35
  game = updateCurrentRoundEntry(game, chloe.id, { eggs: 20, eliminated: true, eliminations: 1 }); // 10
  assert.equal(hasCurrentRoundActivity(game), true);

  game = commitCurrentRound(game);
  assert.equal(game.rounds.length, 1);
  assert.equal(detectWinners(game).hasWinner, false);

  // Correct Bob's round 1 score (forgot 1 golden egg -> 15*2 + 20 = 50)
  const round1Id = game.rounds[0].id;
  game = updatePastRoundEntry(game, round1Id, bob.id, { goldenEggs: 1 });
  let standings = getStandings(game);
  assert.equal(standings.find((s) => s.player.id === bob.id).score, 50);

  // Undo restores Bob's previous score
  game = undoLastAction(game);
  standings = getStandings(game);
  assert.equal(standings.find((s) => s.player.id === bob.id).score, 35);

  // Round 2: Alice reaches 110, Bob reaches 115 -> Bob wins!
  game = updateCurrentRoundEntry(game, alice.id, { eggs: 30, goldenEggs: 1 }); // +60 -> 110
  game = updateCurrentRoundEntry(game, bob.id, { eggs: 40, goldenEggs: 1 }); // +80 -> 115
  game = commitCurrentRound(game);

  const winState = detectWinners(game);
  assert.equal(winState.hasWinner, true);
  assert.equal(winState.winners.length, 1);
  assert.equal(winState.winners[0].player.id, bob.id);
  assert.equal(winState.topScore, 115);

  // Deleting round 2 clears winner
  game = deletePastRound(game, game.rounds[1].id);
  assert.equal(game.rounds.length, 1);
  assert.equal(detectWinners(game).hasWinner, false);
});

test('winner detection supports ties and custom targetScore', () => {
  let game = createInitialGame({ playerNames: ['A', 'B'], targetScore: 50 });
  const [a, b] = game.players;
  game = updateCurrentRoundEntry(game, a.id, { eggs: 25, goldenEggs: 1 }); // 50
  game = updateCurrentRoundEntry(game, b.id, { eggs: 20, goldenEggs: 1, eliminations: 1 }); // 50
  game = commitCurrentRound(game);

  const result = detectWinners(game);
  assert.equal(result.hasWinner, true);
  assert.equal(result.winners.length, 2);

  // Raise target score to 100 -> no winner yet
  game = updateGameSettings(game, { targetScore: 100 });
  assert.equal(detectWinners(game).hasWinner, false);
});

test('player management and resetGameScores preserve player roster', () => {
  let game = createInitialGame({ playerNames: ['Léa', 'Tom'] });
  game = addPlayerToGame(game, 'Nino');
  assert.equal(game.players.length, 3);

  game = renamePlayer(game, game.players[2].id, 'Nina');
  assert.equal(game.players[2].name, 'Nina');

  game = updateCurrentRoundEntry(game, game.players[0].id, { eggs: 12 });
  game = commitCurrentRound(game);
  assert.equal(game.rounds.length, 1);

  game = resetGameScores(game);
  assert.equal(game.rounds.length, 0);
  assert.equal(game.players.length, 3);

  game = removePlayerFromGame(game, game.players[2].id);
  assert.equal(game.players.length, 2);
});

test('getProximityState classifies normal, warm, hot, and winner thresholds', () => {
  assert.equal(getProximityState(40, 100).level, 'normal');
  assert.equal(getProximityState(69, 100).level, 'normal');

  const warm = getProximityState(75, 100);
  assert.equal(warm.level, 'warm');
  assert.equal(warm.remaining, 25);
  assert.equal(warm.emoji, '😮');

  const hot = getProximityState(92, 100);
  assert.equal(hot.level, 'hot');
  assert.equal(hot.remaining, 8);
  assert.equal(hot.emoji, '🔥');

  const win = getProximityState(105, 100);
  assert.equal(win.level, 'winner');
  assert.equal(win.remaining, 0);
  assert.equal(win.emoji, '🏆');
});

test('EGG_CARD_VALUES covers exact card egg values from 1 to 6', () => {
  assert.deepEqual(EGG_CARD_VALUES, [1, 2, 3, 4, 5, 6]);
});
