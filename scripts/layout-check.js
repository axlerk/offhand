// Runs test/layout.html in headless Chrome and exits non-zero on a failure.
// With --shots <dir>, also saves screenshots of review states for a design
// review. Needs a local Chrome or Chromium (set CHROME to its path).
import http from 'node:http';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.bin': 'application/octet-stream',
};
const CHROMES = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
].filter(Boolean);

const shotsAt = process.argv.indexOf('--shots');
const shotsDir = shotsAt > 0 ? resolve(process.argv[shotsAt + 1]) : null;

// Only the public app and the modules used by the browser test.
const testFiles = new Set(['/scripts/room-fixture.js', '/worker/room.js', '/worker/match.js', '/worker/layout-hash.js']);
function serve() {
  const server = http.createServer(async (req, res) => {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.endsWith('/')) path += 'index.html';
    const file = path === '/layout.html' ? join(ROOT, 'test/layout.html')
      : path.startsWith('/app/') || testFiles.has(path) ? join(ROOT, path) : null;
    try {
      if (!file) throw new Error('outside');
      const body = await readFile(file);
      res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end();
    }
  });
  return new Promise(done => server.listen(0, 'localhost', () => done(server)));
}

async function launch() {
  const chrome = CHROMES.find(p => existsSync(p));
  if (!chrome) throw new Error('No Chrome found. Set CHROME to a Chrome or Chromium binary.');
  const profile = mkdtempSync(join(tmpdir(), 'offhand-layout-'));
  const proc = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile,
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank',
  ], { stdio: 'ignore' });
  const portFile = join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !existsSync(portFile); i++) await new Promise(r => setTimeout(r, 100));
  const [port, path] = readFileSync(portFile, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = e => {
    const msg = JSON.parse(e.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, fail } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message)); else ok(msg.result);
    } else listeners.forEach(fn => fn(msg));
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    pending.set(++id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  const close = async () => {
    ws.close();
    const exited = new Promise(ok => proc.once('exit', ok));
    proc.kill();
    await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { send, listeners, close };
}

async function page(browser) {
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => browser.send(method, params, sessionId);
  const evaluate = async expression =>
    (await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.value;
  const go = async url => {
    await call('Page.enable');
    const loaded = new Promise(ok => {
      const fn = m => { if (m.sessionId === sessionId && m.method === 'Page.loadEventFired') { browser.listeners.delete(fn); ok(); } };
      browser.listeners.add(fn);
    });
    await call('Page.navigate', { url });
    await loaded;
  };
  return { call, evaluate, go };
}

async function check(base, browser) {
  const tab = await page(browser);
  await tab.call('Emulation.setDeviceMetricsOverride', { width: 1400, height: 1500, deviceScaleFactor: 1, mobile: false });
  await tab.go(base + '/layout.html');
  for (let i = 0; i < 120; i++) {
    const text = await tab.evaluate("document.querySelector('pre').textContent");
    if (!text.startsWith('Checking')) return text;
    await new Promise(r => setTimeout(r, 500));
  }
  return 'Timed out';
}

const STATES = ['', 'duel-mid', 'duel-bighand', 'party3-mid', 'party7-mid', 'party7-bighand', 'duel-roundEnd', 'party-gameEnd', 'setup', 'rules', 'menu'];
const SIZES = [[320, 568], [393, 852], [852, 393], [820, 1180], [1180, 820]];
const LANGS = ['ru', 'es', 'en'];

async function shoot(base, browser, dir) {
  mkdirSync(dir, { recursive: true });
  const tab = await page(browser);
  for (const lang of LANGS) {
    await tab.go(base + '/app/');
    await tab.evaluate(`localStorage.clear(); localStorage.setItem('offhand.lang', '${lang}')`);
    for (const [width, height] of SIZES) {
      await tab.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
      for (const state of STATES) {
        await tab.go(base + '/app/?seed=24' + (state ? '&state=' + state : ''));
        await tab.evaluate('document.fonts.ready.then(() => new Promise(r => setTimeout(r, 600)))');
        const { data } = await tab.call('Page.captureScreenshot', { format: 'png' });
        writeFileSync(join(dir, `${lang}-${state || 'cover'}-${width}x${height}.png`), Buffer.from(data, 'base64'));
      }
    }
  }
}

const server = await serve();
const base = 'http://localhost:' + server.address().port;
const browser = await launch();
let failed = false;
try {
  const result = await check(base, browser);
  console.log(result);
  failed = result !== 'All layouts passed';
  if (shotsDir) {
    await shoot(base, browser, shotsDir);
    console.log('Screenshots in ' + shotsDir);
  }
} finally {
  await browser.close();
  server.close();
}
process.exit(failed ? 1 : 0);
