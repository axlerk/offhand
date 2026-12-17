import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, seededRng } from '../app/js/core.js';
import { decks, deckById } from '../app/js/decks/index.js';
import { lockedId } from '../app/js/locked.js';
import { openSlot } from '../app/js/store.js';

function storage() {
  const entries = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (k, v) => entries.set(k, v),
    getItem: k => entries.get(k) ?? null,
    removeItem: k => entries.delete(k),
  } });
  return entries;
}

const all = [...decks, { ...deckById('es'), id: lockedId }];

test('each deck continues its own cycle across modes, skips, reloads and quits', () => {
  const entries = storage();
  const orders = new Map();
  for (const deck of all) {
    assert.equal(openSlot(deck).history, null);
    const game = createGame({ players: 2, deck, rng: seededRng(1) });
    game.startRound();
    game.skipTheme();
    openSlot(deck).write('duel', 2, game.snapshot());
    const resumed = openSlot(deck).saved.game;
    assert.equal(resumed.theme, game.theme);
    resumed.skipTheme();
    openSlot(deck).write('duel', 2, resumed.snapshot(), true);
    orders.set(deck, resumed.snapshot().themes);
    assert.equal(openSlot(deck).saved, null);
  }
  for (const deck of all) {
    const order = orders.get(deck);
    const game = createGame({ players: 7, deck, history: openSlot(deck).history, rng: seededRng(2) });
    game.startRound();
    assert.equal(game.theme, order[3]);
    for (let i = 4; i < order.length; i++) {
      game.skipTheme();
      assert.equal(game.theme, order[i]);
    }
    openSlot(deck).write('party', 7, game.snapshot(), true);
    const next = createGame({ players: 2, deck, history: openSlot(deck).history, rng: seededRng(3) });
    next.startRound();
    assert.equal(next.snapshot().themeIndex, 0);
    checkCycle(order, next.snapshot().themes);
  }
  for (const raw of entries.values()) assert.ok(JSON.parse(raw).order.every(Number.isInteger));
});

function checkCycle(previous, next) {
  assert.deepEqual([...next].sort(), [...previous].sort());
  const recent = previous.slice(-Math.ceil(previous.length / 5));
  for (const theme of recent) assert.ok(next.indexOf(theme) >= Math.floor(next.length / 2));
}

test('cycle boundaries within a game defer recent themes too', () => {
  const deck = decks[0];
  const game = createGame({ players: 2, deck, rng: seededRng(4) });
  game.startRound();
  for (let i = 0; i < 5; i++) {
    const previous = game.snapshot().themes;
    for (const theme of previous) {
      assert.equal(game.theme, theme);
      game.skipTheme();
    }
    checkCycle(previous, game.snapshot().themes);
  }
});

test('invalid history and saves from larger decks are ignored', () => {
  const entries = storage();
  const deck = decks[0];
  const game = createGame({ players: 2, deck });
  game.startRound();
  openSlot(deck).write('duel', 2, game.snapshot(), true);
  assert.equal(openSlot({ ...deck, themes: deck.themes.slice(1) }).history, null);
  const [[key, raw]] = entries;
  const { order } = JSON.parse(raw);
  entries.set(key, JSON.stringify({ order: order.filter(i => i < 156), themeIndex: 3 }));
  assert.equal(openSlot(deck).history, null);
  for (const value of ['{', JSON.stringify({ order, themeIndex: -1 }),
    JSON.stringify({ order: order.fill(0), themeIndex: 0 })]) {
    entries.set(key, value);
    assert.equal(openSlot(deck).history, null);
  }
});

test('each deck keeps its own game, including scores, hands and pending plays', () => {
  storage();
  const snapshots = new Map();
  for (const deck of all) {
    const game = createGame({ players: 3, deck });
    game.startRound();
    while (game.phase === 'play') {
      game.play(0, game.players[0].hand[0].id);
      game.settle();
    }
    game.startRound();
    game.play(2, game.players[2].hand[0].id);
    snapshots.set(deck, game.snapshot());
    assert.equal(openSlot(deck).write('party', 3, game.snapshot()), 'ok');
  }
  for (const [deck, snapshot] of snapshots) {
    const slot = openSlot(deck);
    assert.deepEqual(slot.saved.game.snapshot(), snapshot);
    assert.equal(slot.write('party', 3, snapshot, true), 'ok');
    assert.equal(openSlot(deck).saved, null);
    assert.equal(openSlot(deck).history.themeIndex, snapshot.themeIndex);
  }
});

test('a stale tab cannot overwrite or discard a newer save and its history', () => {
  storage();
  const deck = decks[0];
  const first = openSlot(deck);
  const game = createGame({ players: 2, deck });
  game.startRound();
  first.write('duel', 2, game.snapshot());
  const second = openSlot(deck);
  const other = second.saved.game;
  other.skipTheme();
  second.write('duel', 2, other.snapshot());
  assert.equal(first.write('duel', 2, game.snapshot()), 'stale');
  assert.equal(first.write('duel', 2, game.snapshot(), true), 'stale');
  assert.deepEqual(openSlot(deck).saved.game.snapshot(), other.snapshot());
  assert.equal(openSlot(deck).history.themeIndex, 1);
});

test('legacy saves migrate only when their own deck is written successfully', () => {
  const entries = storage();
  const es = deckById('es');
  const game = createGame({ players: 2, deck: es });
  game.startRound();
  game.skipTheme();
  entries.set('offhand.v1', JSON.stringify({ mode: 'duel', deckId: 'es', players: 2, game: game.snapshot() }));
  const ru = deckById('ru');
  const russian = createGame({ players: 2, deck: ru });
  russian.startRound();
  openSlot(ru).write('duel', 2, russian.snapshot());
  const slot = openSlot(es);
  assert.equal(slot.history.themeIndex, 1);
  assert.deepEqual(slot.saved.game.snapshot(), game.snapshot());
  const set = localStorage.setItem;
  localStorage.setItem = () => { throw Error('quota'); };
  assert.equal(slot.write('duel', 2, game.snapshot()), 'unavailable');
  assert.ok(entries.has('offhand.v1'));
  localStorage.setItem = set;
  assert.equal(slot.write('duel', 2, game.snapshot()), 'ok');
  assert.ok(!entries.has('offhand.v1'));
  assert.deepEqual(openSlot(es).saved.game.snapshot(), game.snapshot());
  assert.deepEqual(openSlot(ru).saved.game.snapshot(), russian.snapshot());
});

test('a reworded theme keeps the saved game, and saves hold no theme text', () => {
  const entries = storage();
  for (const deck of all) {
    const game = createGame({ players: 2, deck, rng: seededRng(5) });
    game.startRound();
    openSlot(deck).write('duel', 2, game.snapshot());
    const raw = entries.get('offhand.deck.v2.' + deck.id);
    assert.ok(deck.themes.every(theme => !raw.includes(JSON.stringify(theme))));
    const at = deck.themes.indexOf(game.theme);
    const reworded = { ...deck, themes: deck.themes.map((theme, i) => (i === at ? theme + '!' : theme)) };
    const slot = openSlot(reworded);
    assert.equal(slot.saved.game.theme, game.theme + '!');
    assert.deepEqual(slot.saved.game.snapshot().players, game.snapshot().players);
    assert.equal(slot.history.themeIndex, game.snapshot().themeIndex);
  }
});

test('saves written with theme text still open', () => {
  const entries = storage();
  const deck = decks[0];
  const game = createGame({ players: 2, deck, rng: seededRng(6) });
  game.startRound();
  game.play(0, game.players[0].hand[0].id);
  const snapshot = game.snapshot();
  const order = snapshot.themes.map(theme => deck.themes.indexOf(theme));
  entries.set('offhand.deck.v2.' + deck.id, JSON.stringify(
    { order, themeIndex: snapshot.themeIndex, mode: 'duel', players: 2, deckId: deck.id, game: snapshot }));
  const slot = openSlot(deck);
  assert.deepEqual(slot.saved.game.snapshot(), snapshot);
  assert.equal(slot.write('duel', 2, snapshot), 'ok');
  assert.ok(JSON.parse(entries.get('offhand.deck.v2.' + deck.id)).game.themes.every(Number.isInteger));
});

test('appending themes preserves the current hand, pending answer and seen prefix', () => {
  storage();
  for (const deck of all) {
    const game = createGame({ players: 3, deck, rng: seededRng(9) });
    game.startRound();
    game.skipTheme();
    game.skipTheme();
    game.play(1, game.players[1].hand[0].id);
    const before = game.snapshot();
    openSlot(deck).write('party', 3, before);

    const expanded = { ...deck, themes: [...deck.themes, 'New A', 'New B', 'New C'] };
    const slot = openSlot(expanded);
    const after = slot.saved.game.snapshot();
    assert.deepEqual(after.themes.slice(0, 3), before.themes.slice(0, 3));
    assert.deepEqual(after.themes.filter(t => deck.themes.includes(t)), before.themes);
    assert.deepEqual(new Set(after.themes), new Set(expanded.themes));
    assert.deepEqual({ ...after, themes: before.themes }, before);
    assert.deepEqual(slot.history.themes, after.themes);
    assert.deepEqual(openSlot(expanded).history, slot.history);
    assert.equal(slot.write('party', 3, after), 'ok');
    assert.deepEqual(openSlot(expanded).saved.game.snapshot(), after);
  }
});

test('history alone deals appended themes before starting another cycle', () => {
  storage();
  const deck = decks[0];
  const game = createGame({ players: 2, deck });
  game.startRound();
  for (let i = 1; i < deck.themes.length; i++) game.skipTheme();
  openSlot(deck).write('duel', 2, game.snapshot(), true);

  const expanded = { ...deck, themes: [...deck.themes, 'New A', 'New B'] };
  const slot = openSlot(expanded);
  assert.equal(slot.saved, null);
  const next = createGame({ players: 2, deck: expanded, history: slot.history });
  next.startRound();
  const first = next.theme;
  next.skipTheme();
  assert.deepEqual([first, next.theme].sort(), ['New A', 'New B']);
  next.skipTheme();
  assert.equal(next.snapshot().themeIndex, 0);
});
