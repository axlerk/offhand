import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createGame, validateDeck, buildCards } from '../app/js/core.js';
import { decks, deckById } from '../app/js/decks/index.js';
import { decryptDeck, lockedId } from '../app/js/locked.js';
import { writeSave, readSave } from '../app/js/store.js';

const bytes = readFileSync('app/js/decks/es-ar.bin');

test('private deck rejects an invalid password', async () => {
  await assert.rejects(decryptDeck(bytes, 'wrong'), { name: 'OperationError' });
});

test('local import matches all TSV cards', { skip: !existsSync('private/cards.tsv') }, async () => {
  const deck = await decryptDeck(bytes, readFileSync('private/password.txt', 'utf8').trim());
  assert.equal(deck.id, lockedId);
  assert.deepEqual(validateDeck(deck), []);
  const rows = readFileSync('private/cards.tsv', 'utf8').trim().split(/\r?\n/).slice(1).map(line => line.split('\t'));
  assert.equal(rows.length, 240);
  assert.deepEqual(deck.themes, rows.map(row => row[2]));
  assert.deepEqual(buildCards(deck.letters).map(c => c.letter + c.weight).sort(),
    rows.map(row => row[3] + row[4]).sort());
});

test('only private saves require unlocking and omit theme text', () => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k), removeItem: k => storage.delete(k),
  } });
  const es = deckById('es');
  const locked = { ...es, id: lockedId };
  for (const deck of [es, locked]) {
    for (const players of [2, 7]) {
      const game = createGame({ deck, players });
      game.startRound();
      writeSave(players === 2 ? 'duel' : 'party', players, deck, game.snapshot());
      if (deck === locked) {
        assert.deepEqual(readSave(decks), { locked: true });
        assert.ok(!storage.get('offhand.v1').includes(game.theme));
      }
      assert.deepEqual(readSave([...decks, locked]).game.snapshot(), game.snapshot());
    }
  }
});
