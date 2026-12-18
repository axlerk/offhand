import { protocol } from '../app/js/protocol.js';
import { Room } from '../worker/room.js';

export const version = await protocol();

export function setup() {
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
      send(raw) {
        const message = JSON.parse(raw);
        if (message.type === 'pong') this.pongs = (this.pongs || 0) + 1;
        else this.state = message;
      },
      receive(raw) { return room.message(this, raw); },
      act(type, options) { return this.receive(JSON.stringify({ type, ...options })); },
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
