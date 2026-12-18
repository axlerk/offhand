import { Match, onlineDecks } from './match.js';
import { layoutHash } from './layout-hash.js';
import { digest, protocol } from '../app/js/protocol.js';

const RETENTION = 24 * 60 * 60 * 1000;
const CHECK = 60000;
const expiresKey = saved => 'expires:' + saved.expires + ':' + saveKey(saved.tokens);
const validDeck = id => id === 'es-ar' || onlineDecks.some(d => d.id === id);
const saveKey = tokens => 'save:' + [...tokens].sort().join(':');

// Socket attachments survive hibernation. The table owns seat order and the
// private game state. A disconnected pair's save never reserves an empty room.
export class Room {
  constructor(ctx) {
    this.ctx = ctx;
    this.kv = ctx.storage.kv;
    this.clients = new Map();
    this.tokens = [];
    this.deck = 'en';
    this.mode = 'voice';
    for (const ws of ctx.getWebSockets()) {
      const info = ws.deserializeAttachment();
      if (info?.token) this.clients.set(ws, info);
    }
    const saved = this.kv.get('table');
    if (saved) {
      if (saved.snapshot && !this.clients.size) this.archive(saved);
      else if (this.clients.size) this.restore(saved);
      else this.kv.delete('table');
    }
  }

  restore(saved) {
    this.tokens = saved.tokens;
    this.deck = saved.deck;
    this.mode = saved.mode;
    this.layout = saved.layout;
    this.snapshot = saved.snapshot;
    if (this.snapshot && (this.deck !== 'es-ar' || this.layout)) {
      this.match = new Match(this.deck, this.mode, this.snapshot, this.layout);
      this.match.deadline = saved.deadline || 0;
    }
  }

  archive(saved) {
    this.kv.delete('table');
    if (saved.expires > Date.now()) {
      const key = saveKey(saved.tokens);
      this.kv.put(key, { ...saved, deadline: 0 });
      this.kv.put(expiresKey(saved), key);
    }
    this.tokens = [];
    this.snapshot = this.match = this.layout = null;
  }

  accept(ws) {
    ws.serializeAttachment({ joined: Date.now() });
    this.schedule();
  }

  async message(ws, raw) {
    if (typeof raw !== 'string' || raw.length > 4096) return ws.close(1009, 'Size');
    let msg;
    try { msg = JSON.parse(raw); } catch { return ws.close(1007, 'JSON'); }
    if (!msg || typeof msg.type !== 'string') return ws.close(1008, 'Message');
    // The runtime answers the client's heartbeat before it reaches the room.
    // Answer one that gets through as well, so it is never read as a move.
    if (msg.type === 'ping') {
      const info = this.clients.get(ws);
      if (info) {
        info.lastPing = Date.now();
        ws.serializeAttachment(info);
      }
      return ws.send('{"type":"pong"}');
    }
    if (!this.clients.has(ws)) {
      if (msg.type !== 'join' || typeof msg.token !== 'string' ||
          !/^[a-f0-9-]{36}$/.test(msg.token)) return ws.close(1008, 'Join');
      this.version ||= protocol();
      if (msg.version !== await this.version) {
        // Legacy builds only stop retrying on codes 4001 through 4003.
        return ws.close(msg.version ? 4004 : 4003, 'Update required');
      }
      if (ws.readyState === 1 && !this.clients.has(ws)) this.join(ws, msg);
      return;
    }
    const info = this.clients.get(ws);
    if (msg.type === 'unlock' && this.deck === 'es-ar' && !info.unlocked) {
      if (!msg.layout || await digest(msg.layout) !== layoutHash) return ws.close(4004, 'Deck version');
      if (this.clients.get(ws) !== info || this.deck !== 'es-ar') return;
      this.layout = msg.layout;
      if (this.snapshot && !this.match) this.match = new Match(this.deck, this.mode, this.snapshot, this.layout);
      info.unlocked = true;
      ws.serializeAttachment(info);
      return this.update('unlock');
    }
    this.action(ws, msg);
  }

  join(ws, msg) {
    if (this.tokens.includes(msg.token)) {
      for (const [peer, info] of this.clients) {
        if (info.token !== msg.token) continue;
        this.clients.delete(peer);
        peer.serializeAttachment(null);
        peer.close(4002, 'Replaced');
      }
    } else {
      if (this.tokens.length >= 2) return ws.close(4001, 'Full');
      if (!this.tokens.length) {
        this.deck = validDeck(msg.deck) ? msg.deck : 'en';
        this.mode = 'voice';
      }
      this.tokens.push(msg.token);
      if (this.tokens.length === 2) {
        const key = saveKey(this.tokens);
        const saved = this.kv.get(key);
        if (saved) {
          this.kv.delete(key);
          this.kv.delete(expiresKey(saved));
          if (saved.expires > Date.now()) this.restore(saved);
        }
      }
    }
    const info = { token: msg.token, joined: Date.now() };
    ws.serializeAttachment(info);
    this.clients.set(ws, info);
    this.update('join');
  }

  disconnect(ws) {
    const info = this.clients.get(ws);
    if (!info) return;
    this.clients.delete(ws);
    if (!this.match && !this.snapshot) this.tokens = this.tokens.filter(t => t !== info.token);
    this.update('disconnect');
  }

  ready() {
    return this.clients.size === 2 && [...this.clients.values()].every(info =>
      !info.paused && (this.deck !== 'es-ar' || info.unlocked));
  }

  action(ws, msg) {
    const info = this.clients.get(ws);
    const seat = this.tokens.indexOf(info.token);
    if (msg.type === 'quit' && (this.match || this.snapshot)) return this.reset();
    if (!this.match) {
      if (this.snapshot) return;
      if (msg.type === 'settings') {
        // Concurrent edits of different controls must not undo each other.
        const { deck = this.deck, mode = this.mode } = msg;
        if (!validDeck(deck) || !['voice', 'text'].includes(mode)) return;
        if (deck === this.deck && mode === this.mode) return;
        this.deck = deck;
        this.mode = mode;
      } else if (msg.type === 'start' && this.ready() &&
                 msg.deck === this.deck && msg.mode === this.mode) {
        this.match = new Match(this.deck, this.mode, undefined, this.layout);
      } else return;
      return this.update(msg.type);
    }
    // The other player may have started before this lobby message arrived.
    if (msg.type === 'settings' || msg.type === 'start') return;
    if (msg.type === 'pause' && typeof msg.paused === 'boolean') {
      if (!!info.paused === msg.paused) return;
      info.paused = msg.paused;
      ws.serializeAttachment(info);
      return this.update('pause');
    }
    if (!this.ready()) return;
    const now = Date.now();
    if (this.match.expire(now)) return this.update('settle');
    // Both players can advance from the same result screen. The first
    // request already sent the new deal to both seats.
    if (msg.type === 'next' && msg.revision < this.match.revision) return;
    if (!this.match.move(seat, msg, now)) return this.send(ws, 'invalid');
    this.update(msg.type, seat);
  }

  send(ws, event, actor) {
    const info = this.clients.get(ws);
    const seat = this.tokens.indexOf(info.token);
    const state = { type: 'state', event, actor, seat, deck: this.deck, mode: this.mode,
      connected: this.clients.size === 2, ready: this.ready(), unlocked: !!info.unlocked,
      paused: [...this.clients.values()].some(peer => peer.paused),
      game: this.deck === 'es-ar' && !info.unlocked ? undefined : this.match?.view(seat, Date.now()) };
    if (ws.readyState === 1) ws.send(JSON.stringify(state));
  }

  update(event, actor) {
    const now = Date.now();
    this.match?.sync(now, this.ready());
    this.snapshot = this.match?.snapshot() || this.snapshot;
    const saved = { tokens: this.tokens, deck: this.deck, mode: this.mode,
      layout: this.layout, snapshot: this.snapshot, expires: now + RETENTION,
      deadline: this.match?.deadline || 0 };
    if (!this.clients.size) this.archiveEmpty(saved);
    else this.kv.put('table', saved);
    this.schedule();
    for (const ws of this.clients.keys()) this.send(ws, event, actor);
  }

  archiveEmpty(saved) {
    if (saved.snapshot) this.archive(saved);
    else {
      this.kv.delete('table');
      this.layout = null;
    }
  }

  socketDeadline(ws) {
    const info = ws.deserializeAttachment();
    if (!info) return Infinity; // Already replaced or closed.
    // Only a completed join enables heartbeat renewal.
    const ping = info.token && this.ctx.getWebSocketAutoResponseTimestamp(ws);
    return Math.max(info.joined, info.lastPing || 0, ping ? ping.getTime() : 0) + CHECK;
  }

  // A single durable alarm covers the challenge window, dead connections and
  // expired saves. Heartbeats are answered by the runtime without waking JS.
  schedule() {
    let next = Infinity;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState === 1) next = Math.min(next, this.socketDeadline(ws));
    }
    if (this.match?.deadline) next = Math.min(next, this.match.deadline);
    for (const [key] of this.kv.list({ prefix: 'expires:', limit: 1 })) {
      next = Math.min(next, Number(key.split(':')[1]));
    }
    if (Number.isFinite(next)) this.ctx.storage.setAlarm(next);
  }

  alarm() {
    const now = Date.now();
    for (const [key, save] of this.kv.list({ prefix: 'expires:', limit: 32 })) {
      if (Number(key.split(':')[1]) > now) break;
      this.kv.delete(key);
      this.kv.delete(save);
    }
    if (this.match?.expire(now)) this.update('settle');
    for (const ws of this.ctx.getWebSockets()) {
      if (ws.readyState === 1 && now >= this.socketDeadline(ws)) {
        this.disconnect(ws);
        ws.close(4000, 'Timeout');
      }
    }
    this.schedule();
  }

  reset() {
    this.match = this.snapshot = this.layout = null;
    this.tokens = [];
    this.kv.delete('table');
    for (const ws of this.clients.keys()) {
      if (ws.readyState === 1) ws.send('{"type":"ended"}');
      ws.serializeAttachment(null);
      ws.close(4003, 'Ended');
    }
    this.clients.clear();
    this.schedule();
  }
}
