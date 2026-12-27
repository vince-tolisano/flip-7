import test from 'node:test';
import assert from 'node:assert/strict';
import * as g from '../game.js';

const setup = (...names) => names.reduce((s, name) => g.addPlayer(s, name), g.newState());
const play = (state, ...scores) =>
  g.finishRound(state.players.reduce((s, p, i) => g.setEntry(s, p.id, String(scores[i])), state));
const scores = (s) => s.players.map((p) => p.score);
const streaks = (s) => s.players.map((p) => p.streak);

test('adds round scores, counting blanks as zero', () => {
  let s = play(g.startGame(setup('Ann', 'Bo')), 30, '');
  s = play(s, 12, 40);
  assert.deepEqual(scores(s), [42, 40]);
  assert.equal(s.round, 3);
  assert.equal(s.screen, 'game');
  assert.equal(s.players[0].entry, '');
});

test('score entry keeps digits only', () => {
  const s = g.setEntry(setup('Ann'), 1, '-1e2.5');
  assert.equal(s.players[0].entry, '125');
});

test('changing a total only ends the game at the end of a round', () => {
  let s = play(g.startGame(setup('Ann', 'Bo')), 50, 40);
  s = g.setScore(s, 2, '200');
  assert.deepEqual(scores(s), [50, 200]);
  assert.equal(s.screen, 'game');
  assert.deepEqual(scores(g.setScore(s, 2, '')), [50, 0]);
  assert.deepEqual(scores(g.setScore(s, 2, '1x23')), [50, 123]);
  s = play(s, 10, '');
  assert.equal(s.screen, 'winner');
  assert.equal(g.standings(s)[0].name, 'Bo');
});

test('highest score wins once someone reaches 200', () => {
  let s = play(g.startGame(setup('Ann', 'Bo', 'Cy')), 190, 180, 100);
  s = play(s, 10, 35, 0);
  assert.equal(s.screen, 'winner');
  assert.deepEqual(
    g.standings(s).map((p) => [p.position, p.name, p.score]),
    [[1, 'Bo', 215], [2, 'Ann', 200], [3, 'Cy', 100]]
  );
});

test('a tie for first at 200+ plays another round', () => {
  let s = play(g.startGame(setup('Ann', 'Bo')), 200, 200);
  assert.equal(s.screen, 'game');
  assert.equal(s.tieBreak, true);
  s = play(s, 1, 0);
  assert.equal(s.screen, 'winner');
  assert.equal(g.standings(s)[0].name, 'Ann');
});

test('streak grows with consecutive wins and resets on a loss', () => {
  let s = play(g.startGame(setup('Ann', 'Bo')), 200, 0);
  s = play(g.startGame(s), 200, 0);
  assert.deepEqual(streaks(s), [2, 0]);
  s = play(g.startGame(s), 0, 200);
  assert.deepEqual(streaks(s), [0, 1]);
});

test('editing keeps the streak only for unaltered players', () => {
  let s = g.editPlayers(play(g.startGame(setup('Ann', 'Bo')), 200, 0));
  s = g.addPlayer(g.renamePlayer(s, 2, 'Bob'), 'Cy');
  s = g.renamePlayer(s, 1, ' Ann ');
  assert.deepEqual(streaks(g.startGame(s)), [1, 0, 0]);
  assert.deepEqual(streaks(g.renamePlayer(s, 1, 'Anna')), [0, 0, 0]);
});

test('rejects blank and duplicate names', () => {
  const s = setup('Ann', 'Bo');
  assert.ok(g.nameError(s, '  '));
  assert.ok(g.nameError(s, 'ann'));
  assert.equal(g.nameError(s, 'ann', 1), '');
});
