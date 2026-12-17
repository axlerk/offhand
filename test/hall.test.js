import test from 'node:test';
import assert from 'node:assert/strict';
import { protocol } from '../app/js/protocol.js';
import { Room } from '../worker/room.js';

const version = await protocol();

function setup() {
  const data = new Map();
  const sockets = [];
  const ctx = {
    storage: {
      kv: {
        get: k => structuredClone(data.get(k)),
        put: (k, v) => data.set(k, structuredClone(v)),
        delete: k => data.delete(k),
        list: ({ prefix, limit }) => [...data].filter(([k]) => k.startsWith(prefix)).sort().slice(0, limit),
      },
      setAlarm: time => { ctx.next = time; },
    },
    getWebSockets: () => sockets.filter(s => s.readyState === 1),
    getWebSocketAutoResponseTimestamp: ws => ws.ping,
  };
  let room = new Room(ctx);
  function connect(token = crypto.randomUUID()) {
    const ws = {
      token, readyState: 1,
      serializeAttachment(value) { this.info = structuredClone(value); },
      deserializeAttachment() { return structuredClone(this.info); },
      close(code) { this.code = code; this.readyState = 3; },
      send(raw) { this.state = JSON.parse(raw); },
      async act(type, options) { await room.message(this, JSON.stringify({ type, ...options })); },
      exit() { this.close(1000); room.disconnect(this); },
    };
    sockets.push(ws);
    room.accept(ws);
    return ws;
  }
  async function join(token = crypto.randomUUID(), revision = version) {
    const ws = connect(token);
    await ws.act('join', { token, version: revision, deck: 'ru' });
    return ws;
  }
  return { ctx, connect, join, wake() { room = new Room(ctx); }, alarm() { room.alarm(); } };
}

const settings = { deck: 'ru', mode: 'voice' };

test('only compatible players occupy seats, the host starts and a replacement evicts the old socket', async () => {
  const { join, wake } = setup();
  assert.equal((await join(undefined, 'old')).code, 4004);
  const a = await join(), b = await join();
  assert.equal((await join()).code, 4001);
  await b.act('start', settings);
  assert.equal(a.state.game, undefined);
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
