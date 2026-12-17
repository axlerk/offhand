import { DurableObject } from 'cloudflare:workers';
import { Room } from './room.js';

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/online') return env.ASSETS.fetch(request);
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('WebSocket required', { status: 426 });
    }
    if (request.headers.get('Origin') !== url.origin) return new Response(null, { status: 403 });
    return env.HALL.getByName('duel').fetch(request);
  },
};

export class Hall extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('{"type":"ping"}', '{"type":"pong"}'));
    this.room = new Room(ctx);
  }

  fetch() {
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    this.room.accept(ws);
    return new Response(null, { status: 101, webSocket: client });
  }

  webSocketMessage(ws, raw) { return this.room.message(ws, raw); }
  webSocketClose(ws, code, reason) {
    this.room.disconnect(ws);
    // Complete the close handshake so the browser can reconnect immediately.
    if (code === 1006 || ws.readyState === 3) return;
    if (code === 1000 || (code >= 3000 && code < 5000)) ws.close(code, reason);
    else ws.close();
  }
  webSocketError(ws) { this.room.disconnect(ws); }
  alarm() { this.room.alarm(); }
}
