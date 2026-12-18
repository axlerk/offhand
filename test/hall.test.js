import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, version } from '../scripts/room-fixture.js';

const settings = { deck: 'ru', mode: 'voice' };

test('fallback heartbeats renew joined seats only and never count as moves', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { connect, join, wake, alarm } = setup();
  const early = connect();
  await early.act('ping');
  assert.equal(early.pongs, 1);
  assert.equal(early.readyState, 1);
  const host = await join();
  const peer = await join();
  await host.act('start', settings);
  const before = host.state;
  t.mock.timers.tick(50000);
  await early.act('ping');
  await peer.act('ping');
  await host.act('ping');
  wake();
  t.mock.timers.tick(10000);
  alarm();
  assert.equal(early.code, 4000);
  assert.equal(host.readyState, 1);
  assert.equal(host.pongs, 1);
  assert.equal(host.state, before);
  t.mock.timers.tick(50000);
  alarm();
  assert.equal(host.code, 4000);
});

test('lobby edits merge across seats and stop when play starts', async () => {
  const { join } = setup();
  const host = await join(), guest = await join();
  await Promise.all([
    host.act('settings', { mode: 'text' }),
    guest.act('settings', { deck: 'es' }),
  ]);
  await guest.act('settings', { mode: 'invalid', deck: 'en' });
  for (const ws of [host, guest]) {
    assert.equal(ws.state.deck, 'es');
    assert.equal(ws.state.mode, 'text');
  }
  await guest.act('settings', { mode: 'voice' });
  await host.act('start', { deck: 'es', mode: 'text' });
  assert.equal(host.state.game, undefined);
  await host.act('start', { deck: 'es', mode: 'voice' });
  await guest.act('settings', { deck: 'ru', mode: 'text' });
  await host.act('pause', { paused: true });
  assert.ok(guest.state.game);
  assert.equal(guest.state.deck, 'es');
  assert.equal(guest.state.mode, 'voice');
});

test('either seat can start once both are ready, and a second start is ignored', async () => {
  for (const seat of [0, 1]) {
    const { join } = setup();
    const first = await join();
    await first.act('start', settings);
    assert.equal(first.state.game, undefined);
    const players = [first, await join()];
    await players[seat].act('start', settings);
    const dealt = players.map(ws => ws.state);
    for (const state of dealt) assert.equal(state.game.hand.length, 5);
    await players[1 - seat].act('start', settings);
    players.forEach((ws, i) => assert.equal(ws.state, dealt[i]));
  }
});

test('simultaneous next round and replay taps deal once without an error', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { join, alarm } = setup();
  const a = await join(), b = await join();
  await a.act('start', settings);
  for (;;) {
    while (a.state.game.phase === 'play') {
      const { hand, revision } = a.state.game;
      await a.act('play', { card: hand[0].id, revision });
      assert.equal(a.state.event, 'play');
      t.mock.timers.tick(4000);
      a.ping = b.ping = new Date();
      alarm();
    }
    const { phase, round, revision } = a.state.game;
    const replay = phase === 'gameEnd';
    const [first, second] = replay ? [b, a] : [a, b];
    await first.act('next', { revision });
    const dealt = second.state;
    assert.equal(dealt.event, 'next');
    assert.equal(dealt.game.round, replay ? 1 : round + 1);
    await second.act('next', { revision });
    assert.equal(second.state, dealt);
    await second.act('pass', { revision });
    assert.equal(second.state.event, 'invalid');
    if (replay) break;
  }
});

test('only compatible players occupy seats and a replacement evicts the old socket', async () => {
  const { join, wake } = setup();
  assert.equal((await join(undefined, 'old')).code, 4004);
  const a = await join(), b = await join();
  assert.equal((await join()).code, 4001);
  const replacement = await join(a.token);
  assert.equal(a.code, 4002);
  a.exit();
  wake();
  replacement.exit();
  assert.equal(b.state.seat, 0);
  assert.equal(b.state.connected, false);
});

test('pause, pending challenge, hand and owner survive hibernation, quit releases both seats', async () => {
  const { join, wake } = setup();
  const a = await join(), b = await join();
  await a.act('start', settings);
  await a.act('play', { card: a.state.game.hand[0].id, revision: 0 });
  await b.act('pause', { paused: true });
  assert.equal(a.state.game.remaining, 0);
  wake();
  await a.act('play', { card: a.state.game.hand[0].id, revision: 1 });
  await b.act('pause', { paused: false });
  assert.ok(a.state.game.remaining > 0);
  assert.equal(a.state.game.hand.length, 4);
  wake();
  await b.act('reject', { revision: 1 });
  assert.equal(a.state.game.hand.length, 6);
  await b.act('quit');
  assert.equal(a.code, 4003);
  assert.equal(b.code, 4003);
  assert.equal((await join()).state.seat, 0);
});

test('an empty table releases the lobby and only the original pair can resume in either order', async () => {
  const { join, wake } = setup();
  const a = await join(), b = await join();
  await a.act('start', settings);
  const hand = a.state.game.hand;
  a.exit();
  assert.equal((await join()).code, 4001);
  b.exit();
  wake();
  const c = await join(), d = await join();
  assert.equal(d.state.game, undefined);
  await c.act('start', settings);
  await d.act('quit');
  const b2 = await join(b.token);
  const a2 = await join(a.token);
  assert.equal(b2.state.seat, 1);
  assert.deepEqual(a2.state.game.hand, hand);
});

test('alarms settle plays, clear dead peers and expire suspended games', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { join, ctx, wake, alarm } = setup();
  const a = await join(), b = await join();
  await a.act('start', settings);
  await a.act('play', { card: a.state.game.hand[0].id, revision: 0 });
  assert.equal(ctx.next, Date.now() + 4000);
  wake();
  t.mock.timers.tick(4000);
  alarm();
  assert.equal(a.state.game.pending, -1);
  t.mock.timers.tick(61000);
  alarm();
  assert.equal(a.code, 4000);
  assert.equal(b.code, 4000);
  t.mock.timers.tick(86400001);
  alarm();
  await join(a.token);
  assert.equal((await join(b.token)).state.game, undefined);
});

test('Argentina requires verified metadata on each socket', async () => {
  const { join } = setup();
  const a = await join(), b = await join();
  const privateDeck = { ...settings, deck: 'es-ar' };
  await a.act('settings', privateDeck);
  await a.act('start', privateDeck);
  assert.equal(a.state.ready, false);
  assert.equal(a.state.game, undefined);
  await b.act('unlock', { layout: {} });
  assert.equal(b.code, 4004);
});

test('a challenge alarm lets a fresh socket join but pings cannot extend admission', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() });
  const { join, connect, ctx, wake, alarm } = setup();
  const a = await join(), b = await join();
  await a.act('start', settings);
  await a.act('play', { card: a.state.game.hand[0].id, revision: 0 });
  t.mock.timers.tick(3000);
  const replacement = connect(b.token);
  const idle = connect();
  const admissionDeadline = Date.now() + 60000;
  wake();
  t.mock.timers.tick(1000);
  alarm();
  assert.equal(a.state.game.pending, -1);
  assert.equal(replacement.readyState, 1);
  await replacement.act('join', { token: b.token, version, deck: 'ru' });
  assert.equal(replacement.state.seat, 1);
  t.mock.timers.tick(58000);
  idle.ping = a.ping = replacement.ping = new Date();
  alarm();
  assert.equal(ctx.next, admissionDeadline);
  t.mock.timers.tick(1000);
  alarm();
  assert.equal(idle.code, 4000);
  assert.equal(replacement.readyState, 1);
});
