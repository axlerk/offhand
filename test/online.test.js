import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, onlineDecks, WINDOW_MS } from '../worker/match.js';

function play(match, seat, now, suffix = 'test') {
  const card = match.view(seat, now).hand[0];
  return match.move(seat, {
    type: 'play', card: card.id, revision: match.revision, word: card.letter + suffix,
  }, now);
}

test('online hands are private and only the owner can play a card', () => {
  for (const { id } of onlineDecks) {
    const m = new Match(id, 'voice');
    const a = m.view(0, 0), b = m.view(1, 0);
    assert.equal(a.theme, b.theme);
    assert.equal(a.hand.length, 5);
    assert.equal(a.opponentCount, 5);
    assert.equal(a.players, undefined);
    assert.equal(a.draw, undefined);
    assert.equal(a.themes, undefined);
    assert.equal(m.move(0, { type: 'play', revision: 0, card: b.hand[0].id }, 0), false);
    assert.ok(play(m, 0, 0));
    assert.equal(m.view(1, 0).played[0].word, '');
    assert.equal(m.view(1, 0).opponentCount, 4);
  }
});

test('invalid text does not settle an answer and stale challenges cannot hit another card', () => {
  const m = new Match('ru', 'text');
  assert.ok(play(m, 0, 100));
  const card = m.view(1, 100).hand[0];
  for (const word of ['', '1word', card.letter, card.letter + 'а'.repeat(64)]) {
    assert.equal(m.move(1, { type: 'play', card: card.id, word, revision: 1 }, 150), false);
  }
  assert.equal(m.move(0, { type: 'reject', revision: 1 }, 200), false);
  assert.equal(m.view(1, 200).remaining, WINDOW_MS - 100);
  assert.ok(play(m, 0, 300));
  assert.equal(m.move(1, { type: 'reject', revision: 1 }, 350), false);
  assert.ok(m.move(1, { type: 'reject', revision: 2 }, 400));
  assert.equal(m.view(0, 400).hand.length, 5);
  assert.equal(m.view(1, 400).played.length, 1);
  assert.equal(m.view(1, 400).pending, -1);
});

test('reconnecting restores text and restarts a paused challenge window', () => {
  const m = new Match('es', 'text');
  assert.ok(play(m, 1, 500));
  m.sync(1000, false);
  assert.equal(m.expire(9000), false);
  const copy = new Match('es', 'text', JSON.parse(JSON.stringify(m.snapshot())));
  copy.sync(9500, true);
  assert.deepEqual(copy.view(0, 9500).played, m.view(0, 1000).played);
  assert.equal(copy.expire(9500 + WINDOW_MS - 1), false);
  assert.ok(copy.expire(9500 + WINDOW_MS));
  assert.equal(copy.view(0, 14000).pending, -1);
});

test('both passes skip a theme, the third answer locks play until settled', () => {
  const m = new Match('es', 'text');
  const first = m.view(0, 0).theme;
  assert.ok(m.move(0, { type: 'pass', revision: 0 }, 0));
  assert.equal(m.view(1, 0).theme, first);
  assert.ok(m.move(1, { type: 'pass', revision: 0 }, 0));
  const second = m.view(0, 0).theme;
  assert.notEqual(second, first);
  for (let i = 0; i < 3; i++) assert.ok(play(m, i % 2, i));
  assert.equal(play(m, 1, 3), false);
  assert.equal(m.move(1, { type: 'pass', revision: 5 }, 3), false);
  assert.ok(m.expire(5000));
  assert.notEqual(m.view(0, 5000).theme, second);
  assert.deepEqual(m.words, []);
});

test('online scoring, game end and replay use the local duel rules', () => {
  const m = new Match('en', 'voice');
  let now = 0;
  let score = 0;
  while (score < 40) {
    score += m.view(1, now).hand.reduce((n, card) => n + card.weight, 0);
    for (let i = 0; i < 5; i++) {
      assert.ok(play(m, 0, now));
      now += WINDOW_MS;
      assert.ok(m.expire(now));
    }
    const g = m.view(1, now);
    assert.deepEqual(g.scores, [0, score]);
    assert.equal(g.phase, score < 40 ? 'roundEnd' : 'gameEnd');
    if (score >= 40) assert.deepEqual(g.winners, [0]);
    assert.ok(m.move(1, { type: 'next', revision: g.revision }, now));
  }
  assert.deepEqual(m.view(0, now).scores, [0, 0]);
  assert.equal(m.view(0, now).round, 1);
});
