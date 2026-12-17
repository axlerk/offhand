import { protocol } from './protocol.js';
// One seat per browser profile. Only the opaque seat token lives on this device.
let token;
function seatToken() {
  if (token) return token;
  const key = 'offhand.online.seat';
  token = crypto.randomUUID();
  try {
    const saved = localStorage.getItem(key);
    if (/^[a-f0-9-]{36}$/.test(saved)) token = saved;
    else localStorage.setItem(key, token);
  } catch { /* reconnects still work until the page is closed */ }
  return token;
}

export function connectHall(deck, receive, status) {
  let socket, retry, heartbeat, lastSeen;
  let delay = 750;
  const version = protocol();
  const url = new URL('/online', location.href);
  url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';

  function send(message) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  }

  function stop() {
    clearTimeout(retry);
    retry = null;
    clearInterval(heartbeat);
    if (socket) {
      socket.onclose = socket.onmessage = socket.onopen = null;
      socket.close();
      socket = null;
    }
  }

  function connect() {
    stop();
    status('connecting');
    socket = new WebSocket(url);
    lastSeen = Date.now();
    socket.onopen = async e => {
      const revision = await version;
      if (socket === e.target) send({ type: 'join', token: seatToken(), deck, version: revision });
    };
    socket.onmessage = e => {
      lastSeen = Date.now();
      delay = 750;
      const message = JSON.parse(e.data);
      if (message.type === 'state') receive(message);
      if (message.type === 'ended') {
        stop();
        status('ended');
      }
    };
    socket.onclose = e => {
      stop();
      const reason = { 4001: 'full', 4002: 'replaced', 4003: 'ended', 4004: 'update' }[e.code];
      status(reason || 'connecting');
      if (reason) return;
      retry = setTimeout(connect, delay);
      delay = Math.min(8000, delay * 2);
    };
    heartbeat = setInterval(check, 10000);
  }

  function check() {
    if (!socket) return;
    if (Date.now() - lastSeen > 25000) connect();
    else send({ type: 'ping' });
  }

  const listeners = new AbortController();
  document.addEventListener('visibilitychange', check, { signal: listeners.signal });
  window.addEventListener('pageshow', check, { signal: listeners.signal });
  window.addEventListener('online', () => { if (retry && !socket) connect(); }, { signal: listeners.signal });
  connect();
  return { send, connect, close() { listeners.abort(); stop(); } };
}
