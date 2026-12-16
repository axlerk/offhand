'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { createGame, seededRng, buildDeck } = require('../src/core.js');
const letters = require('../src/letters.ru.js');
const themes = require('../src/themes.ru.js');

function newGame(seed, extra) {
  return createGame(Object.assign({
    players: [{ name: 'A' }, { name: 'B' }],
    themes: themes,
    letters: letters,
    rng: seededRng(seed || 1),
  }, extra));
}

test('deck and themes are well formed', () => {
  const deck = buildDeck(letters);
  assert.strictEqual(deck.length, 125);
  assert.strictEqual(new Set(letters.map((l) => l.letter)).size, letters.length);
  assert.strictEqual(new Set(themes).size, themes.length);
  for (const theme of themes) assert.ok(theme.length <= 42, theme);
});

test('a round deals five letters and shows a theme', () => {
  const game = newGame();
  game.startRound();
  assert.strictEqual(game.phase, 'play');
  assert.ok(themes.includes(game.theme));
  for (const p of game.players) assert.strictEqual(p.hand.length, 5);
});

test('three settled answers change the theme', () => {
  const game = newGame();
  game.startRound();
  const first = game.theme;
  game.play(0, game.players[0].hand[0].id);
  assert.strictEqual(game.settle(), 'play');
  game.play(1, game.players[1].hand[0].id);
  game.play(0, game.players[0].hand[0].id); // settles the previous play itself
  assert.strictEqual(game.played.length, 3);
  assert.strictEqual(game.settle(), 'theme');
  assert.notStrictEqual(game.theme, first);
  assert.strictEqual(game.played.length, 0);
});

test('a rejected answer returns the letter and adds one', () => {
  const game = newGame();
  game.startRound();
  const card = game.players[0].hand[0];
  game.play(0, card.id);
  const result = game.reject();
  assert.strictEqual(result.card, card);
  assert.strictEqual(game.players[0].hand.length, 6);
  assert.strictEqual(game.played.length, 0);
  assert.strictEqual(game.reject(), null);
});

test('both players passing changes the theme', () => {
  const game = newGame();
  game.startRound();
  const first = game.theme;
  assert.strictEqual(game.setPass(0, true), false);
  assert.strictEqual(game.setPass(1, true), true);
  assert.notStrictEqual(game.theme, first);
  assert.ok(game.players.every((p) => !p.pass));
});

test('an empty hand ends the round and scores what is left', () => {
  const game = newGame();
  game.startRound();
  let result = 'play';
  while (game.players[0].hand.length) {
    game.play(0, game.players[0].hand[0].id);
    result = game.settle();
  }
  assert.strictEqual(result, 'roundEnd');
  const left = game.players[1].hand.reduce((s, c) => s + c.weight, 0);
  assert.deepStrictEqual(game.lastRound, { winner: 0, points: [0, left] });
  assert.strictEqual(game.players[1].score, left);
});

test('the game ends at the target and the lowest total wins', () => {
  const game = newGame(7, { target: 20 });
  let guard = 0;
  while (game.phase !== 'gameEnd' && guard++ < 50) {
    game.startRound();
    while (game.phase === 'play') {
      game.play(0, game.players[0].hand[0].id);
      game.settle();
    }
  }
  assert.strictEqual(game.phase, 'gameEnd');
  assert.deepStrictEqual(game.winners, [0]);
  game.startRound();
  assert.strictEqual(game.players[1].score, 0);
});
