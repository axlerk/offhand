import test from 'node:test';
import assert from 'node:assert';
import { createGame, seededRng, buildCards, validateDeck } from '../app/js/core.js';
import { decks, deckById } from '../app/js/decks/index.js';
import { languages, pickLanguage, fill, points } from '../app/js/i18n/index.js';

const ru = deckById('ru');

function newGame(seed, extra) {
  return createGame(Object.assign({ players: 2, deck: ru, rng: seededRng(seed || 1) }, extra));
}

test('every deck in the list can be played', () => {
  assert.ok(decks.length >= 1);
  assert.strictEqual(new Set(decks.map((d) => d.id)).size, decks.length);
  for (const deck of decks) assert.deepStrictEqual(validateDeck(deck), [], deck.id);
});

test('validateDeck names what is wrong', () => {
  const bad = { id: 'X', name: '', letters: [{ letter: 'AB', weight: 5, count: 0 }], themes: ['a', 'a'] };
  const problems = validateDeck(bad);
  assert.ok(problems.length >= 4, problems.join('; '));
});

test('every interface language has the same keys as the first', () => {
  const keys = (o, prefix = '') => Object.entries(o).flatMap(([k, v]) =>
    v && typeof v === 'object' && !Array.isArray(v) ? keys(v, prefix + k + '.') : [prefix + k]);
  const base = keys(languages[0]).sort();
  for (const language of languages) assert.deepStrictEqual(keys(language).sort(), base, language.id);
});

test('language choice, placeholders and Russian plurals', () => {
  assert.strictEqual(pickLanguage(['es-AR', 'ru-RU']).id, 'es');
  assert.strictEqual(pickLanguage(['de', 'ru-RU']).id, 'ru');
  assert.strictEqual(pickLanguage(['xx']).id, 'en');
  assert.strictEqual(pickLanguage(['ru'], 'es').id, 'es');
  assert.strictEqual(pickLanguage(['ru'], 'zz').id, 'ru');
  for (const language of languages) {
    assert.ok(decks.some((d) => d.id === language.id), language.id + ' has a deck');
    assert.ok(points(language, 1).endsWith(language.points[0]));
    assert.ok(points(language, 5).endsWith(language.points[language.plural(5)]));
  }
  assert.strictEqual(fill('{a} против {b}', { a: 3, b: 41 }), '3 против 41');
  const lang = languages[0];
  const word = (n) => points(lang, n).split(' ')[1];
  assert.deepStrictEqual([1, 2, 5, 11, 12, 21, 22, 25, 111].map(word),
    ['очко', 'очка', 'очков', 'очков', 'очков', 'очко', 'очка', 'очков', 'очков']);
});

test('a round deals five letters and shows a theme', () => {
  const game = newGame();
  game.startRound();
  assert.strictEqual(game.phase, 'play');
  assert.ok(ru.themes.includes(game.theme));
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

test('the theme changes when everyone passes, or when the table skips it', () => {
  const game = newGame();
  game.startRound();
  const first = game.theme;
  assert.strictEqual(game.setPass(0, true), false);
  assert.strictEqual(game.setPass(1, true), true);
  const second = game.theme;
  assert.notStrictEqual(second, first);
  assert.ok(game.players.every((p) => !p.pass));
  assert.strictEqual(game.skipTheme(), true);
  assert.notStrictEqual(game.theme, second);
  game.play(0, game.players[0].hand[0].id);
  assert.strictEqual(game.skipTheme(), false); // not while an answer can be rejected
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

test('seven players can play, and penalties never run the deck dry', () => {
  const game = newGame(3, { players: 7 });
  game.startRound();
  for (let n = 0; n < 200; n++) {
    game.play(n % 7, game.players[n % 7].hand[0].id);
    assert.ok(game.reject());
  }
  const held = game.players.flatMap((p) => p.hand.map((c) => c.id));
  assert.strictEqual(new Set(held).size, held.length);
  assert.strictEqual(held.length, 7 * 5 + 200);
});

test('a snapshot restores the same game, mid-round and after JSON', () => {
  const game = newGame(5, { players: 3 });
  game.startRound();
  game.play(0, game.players[0].hand[0].id);
  game.settle();
  game.play(1, game.players[1].hand[0].id);
  game.reject();
  game.play(2, game.players[2].hand[1].id); // left pending
  const saved = JSON.parse(JSON.stringify(game.snapshot()));
  const again = createGame({ players: 3, deck: ru, rng: seededRng(99) }, saved);
  assert.ok(again);
  assert.deepStrictEqual(again.snapshot(), saved);
  assert.strictEqual(again.theme, game.theme);
  assert.deepStrictEqual(again.players.map((p) => p.hand.map((c) => c.letter)),
    game.players.map((p) => p.hand.map((c) => c.letter)));
  assert.ok(again.reject());
});

test('a damaged snapshot is refused', () => {
  const game = newGame(5);
  game.startRound();
  const good = JSON.parse(JSON.stringify(game.snapshot()));
  const broken = [
    null, 'text', {},
    Object.assign({}, good, { deckId: 'other' }),
    Object.assign({}, good, { phase: 'idle' }),
    Object.assign({}, good, { theme: '<img src=x onerror=alert(1)>' }),
    Object.assign({}, good, { themeIndex: 9999 }),
    Object.assign({}, good, { players: good.players.slice(0, 1) }),
    Object.assign({}, good, { draw: good.draw.concat(good.draw[0]) }),
    Object.assign({}, good, { draw: [123456] }),
    Object.assign({}, good, { played: [{ player: 5, card: good.draw[0] }] }),
    Object.assign({}, good, { players: [{ hand: 'x', score: 0 }, good.players[1]] }),
    Object.assign({}, good, { players: [Object.assign({}, good.players[0], { score: -1 }), good.players[1]] }),
  ];
  for (const snapshot of broken) {
    assert.strictEqual(createGame({ players: 2, deck: ru }, snapshot), null, JSON.stringify(snapshot).slice(0, 60));
  }
  assert.ok(createGame({ players: 2, deck: ru }, good));
});

test('cards carry the vowel mark from the deck', () => {
  const cards = buildCards(ru.letters);
  assert.strictEqual(cards.length, 125);
  assert.ok(cards.find((c) => c.letter === 'А').vowel);
  assert.ok(!cards.find((c) => c.letter === 'К').vowel);
});

test('new rounds restore cleanly and old saves with a duplicated table are recoverable', () => {
  for (const deck of decks) {
    for (const players of [2, 7]) {
      const options = { deck, players, rng: seededRng(9) };
      const game = createGame(options);
      game.startRound();
      while (game.phase === 'play') {
        game.play(0, game.players[0].hand[0].id);
        game.settle();
      }
      const oldTable = game.snapshot().played.map(p => p.card);
      game.startRound();
      assert.deepEqual(game.snapshot().discard, []);
      game.play(1, game.players[1].hand[0].id);
      game.settle();
      game.skipTheme();
      const saved = game.snapshot();
      assert.deepEqual(createGame(options, saved).snapshot(), saved);
      const legacy = { ...saved, discard: [...oldTable, ...saved.discard] };
      assert.deepEqual(createGame(options, legacy).snapshot(), saved);
      assert.equal(createGame(options, { ...legacy, discard: [999999, ...saved.discard] }), null);
    }
  }
});

test('a restored final play can still be challenged before scoring', () => {
  const game = newGame(5);
  game.startRound();
  while (game.players[0].hand.length) game.play(0, game.players[0].hand[0].id);
  const restored = createGame({ players: 2, deck: ru }, game.snapshot());
  assert.ok(restored.reject());
  assert.equal(restored.players[0].hand.length, 2);
  assert.equal(restored.phase, 'play');
});
