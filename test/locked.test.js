import { digest, layout } from '../app/js/protocol.js';
import { layoutHash } from '../worker/layout-hash.js';
import { Match } from '../worker/match.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { createGame, validateDeck, buildCards } from '../app/js/core.js';
import { deckById } from '../app/js/decks/index.js';
import { decryptDeck, lockedId } from '../app/js/locked.js';
import { openSlot } from '../app/js/store.js';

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
  const data = await layout(deck);
  assert.equal(await digest(data), layoutHash);
  const online = new Match(lockedId, 'voice', undefined, data);
  assert.equal(online.deck.themes.length, deck.themes.length);
  assert.deepEqual(buildCards(online.deck.letters), buildCards(deck.letters));
  assert.deepEqual(deck.themes, rows.map(row => row[2]));
  assert.deepEqual(buildCards(deck.letters).map(c => c.letter + c.weight).sort(),
    rows.map(row => row[3] + row[4]).sort());
});

test('only private saves require unlocking and omit theme text', () => {
  const storage = new Map();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    setItem: (k, v) => storage.set(k, v), getItem: k => storage.get(k) ?? null, removeItem: k => storage.delete(k),
  } });
  const es = deckById('es');
  const locked = { ...es, id: lockedId };
  for (const deck of [es, locked]) {
    for (const players of [2, 7]) {
      const game = createGame({ deck, players });
      game.startRound();
      assert.equal(openSlot(deck).write(players === 2 ? 'duel' : 'party', players, game.snapshot()), 'ok');
      if (deck === locked) {
        const info = openSlot({ id: lockedId }).saved;
        assert.equal(info.locked, true);
        assert.equal(info.game, undefined);
        assert.ok(!storage.get('offhand.deck.v2.es-ar').includes(game.theme));
      }
      assert.deepEqual(openSlot(deck).saved.game.snapshot(), game.snapshot());
    }
  }
});
