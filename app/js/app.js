import { openOnline } from './online.js';
import { lockedId, requestDeck } from './locked.js';
// Offhand: the controller. Screens, saved game, the challenge window.
import { createGame, seededRng } from './core.js';
import { decks } from './decks/index.js';
import { languages, pickLanguage } from './i18n/index.js';
import { isLocalHost } from './dom.js';
import { createTable } from './table.js';
import { coverScreen, setupScreen, rulesScreen, menuScreen, resultScreen } from './screens.js';
import { openSlot, readLanguage, writeLanguage } from './store.js';
import { runDebugState } from './debug.js';

const WINDOW_MS = 4000;

const lang = pickLanguage(navigator.languages, readLanguage());
const params = new URLSearchParams(location.search);
const debugOn = isLocalHost();
const seedParam = debugOn ? params.get('seed') : null;
const stateParam = debugOn ? params.get('state') : null;
const rng = seedParam !== null && seedParam !== '' && !isNaN(Number(seedParam))
  ? seededRng(Number(seedParam)) : undefined;

document.documentElement.lang = lang.id;
document.title = lang.title;
const appTitle = document.querySelector('meta[name="apple-mobile-web-app-title"]');
if (appTitle) appTitle.content = lang.title;

const stage = document.getElementById('stage');
const tableRoot = document.getElementById('table');
const overlayRoot = document.getElementById('overlay');

const S = {
  mode: null,       // 'duel' | 'party'
  players: 0,
  deck: null,
  game: null,
  table: null,
  screen: 'cover',
  locked: false,    // tiles are locked until the window ends
  rulesBack: 'cover',
  setupCount: 3,
  setupDeck: null,
};

// ---------- The challenge window ----------
const win = { owner: -1, elapsed: 0, t0: 0, timer: null, paused: false, frozen: false };

function runWindow() {
  win.t0 = performance.now();
  win.paused = false;
  clearTimeout(win.timer);
  win.timer = setTimeout(endWindow, Math.max(0, WINDOW_MS - win.elapsed));
  if (S.table) S.table.playDrain();
}

function pauseWindow() {
  if (win.owner < 0 || win.paused) return;
  win.elapsed += performance.now() - win.t0;
  clearTimeout(win.timer);
  win.timer = null;
  win.paused = true;
  if (S.table) S.table.pauseDrain();
}

function resumeWindow() {
  if (win.owner < 0 || !win.paused || win.frozen) return;
  runWindow();
}

function closeWindow() {
  clearTimeout(win.timer);
  win.timer = null;
  win.owner = -1;
  win.elapsed = 0;
  win.paused = false;
  win.frozen = false;
  if (S.table) S.table.clearDrain();
}

// frozen: review states keep the window open and still.
function startWindow(owner, elapsed, frozen) {
  win.owner = owner;
  win.elapsed = elapsed || 0;
  win.frozen = !!frozen;
  S.table.startDrain(owner, WINDOW_MS, win.elapsed, !!frozen);
  if (frozen) {
    win.paused = true;
    clearTimeout(win.timer);
  } else {
    runWindow();
  }
}

function endWindow() {
  win.timer = null;
  const result = S.game.settle();
  closeWindow();
  S.locked = false;
  handle(result);
}

function handle(result) {
  if (result === 'roundEnd' || result === 'gameEnd') {
    commit();
    show('result');
  } else {
    commit({ theme: result === 'theme' });
  }
}

// ---------- Saving and drawing ----------
const saving = !stateParam;
let slot = null;
let saveStatus = 'ok';

function save(finish = false) {
  if (!saving || !S.game) return true;
  const status = slot.write(S.mode, S.players, S.game.snapshot(), finish);
  if (status !== 'ok' && status !== saveStatus) window.alert(lang.menu[status]);
  saveStatus = status;
  return status === 'ok';
}

function uiState() {
  return { owner: win.owner, locked: S.locked };
}

function commit(opts) {
  if (S.table) {
    S.table.update(S.game, uiState(), opts);
  }
  save();
}

// ---------- Screens ----------
function standalone() {
  return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
}

function defaultDeck() {
  return decks.find((d) => d.id === lang.id) || decks[0];
}

function buildOverlay(name) {
  switch (name) {
    case 'cover': {
      const saves = new Map(decks.map(deck => [deck.id, openSlot(deck).saved]));
      const argentina = openSlot({ id: lockedId }).saved;
      const saved = S.setupDeck.id === lockedId ? argentina : saves.get(S.setupDeck.id);
      return coverScreen({
        lang,
        languages,
        onLanguage: (id) => { writeLanguage(id); location.reload(); },
        deck: defaultDeck(),
        saved,
        standalone: standalone(),
        hasSave: id => !!saves.get(id) || (id === 'es' && !!argentina),
        hasArgentina: !!argentina,
        argentina: S.setupDeck.id === lockedId,
        onArgentina: (enabled) => {
          S.setupDeck = enabled ? { id: lockedId } : defaultDeck();
          show('cover');
        },
        onResume: resumeSaved,
        onDuel: () => startNew('duel', 2, S.setupDeck),
        onOnline: () => {
          S.screen = 'online';
          stage.hidden = true;
          wake();
          openOnline(lang, S.setupDeck.id, () => {
            stage.hidden = false;
            show('cover');
          });
        },
        onParty: () => show('setup'),
        onRules: () => { S.rulesBack = 'cover'; show('rules'); },
      });
    }
    case 'setup':
      return setupScreen({
        lang,
        count: S.setupCount,
        onCount: (n) => { S.setupCount = n; },
        onStart: () => startNew('party', S.setupCount, S.setupDeck),
        onBack: () => show('cover'),
      });
    case 'rules':
      return rulesScreen({ lang, onClose: () => show(S.rulesBack) });
    case 'menu':
      return menuScreen({
        lang,
        onResume: () => { resumeWindow(); show(null); },
        onRules: () => { S.rulesBack = 'menu'; show('rules'); },
        onLeave: () => { if (save() || window.confirm(lang.menu.leaveAnyway)) leaveTable(); },
        onQuit: goHome,
      });
    case 'result':
      return resultScreen({ lang, mode: S.mode, game: S.game, onNext: nextRound, onHome: goHome });
    default:
      return null;
  }
}

function show(name) {
  S.screen = name;
  if (applyUpdate()) return;
  const built = name ? buildOverlay(name) : null;
  if (built) overlayRoot.replaceChildren(built); else overlayRoot.replaceChildren();
  overlayRoot.hidden = !built;
  tableRoot.hidden = !S.game || name === 'cover' || name === 'setup';
  tableRoot.inert = !!name;
  if (S.game) wake(); else unwake();
}

// ---------- Game flow ----------
function buildTable() {
  if (S.table) S.table.destroy();
  S.table = createTable(tableRoot, {
    mode: S.mode,
    count: S.players,
    lang,
    handlers: {
      tile: onTile,
      reject: onReject,
      pass: onPass,
      skip: onSkip,
      menu: onMenu,
    },
  });
}

function begin(mode, players, deck, game) {
  closeWindow();
  S.mode = mode;
  S.players = players;
  S.deck = deck;
  S.game = game;
  S.locked = false;
  tableRoot.hidden = false;
  buildTable();
}

function startNew(mode, players, deck) {
  if (deck.id === lockedId) {
    requestDeck(unlocked => startGame(mode, players, unlocked));
  } else {
    startGame(mode, players, deck);
  }
}

function startGame(mode, players, deck) {
  const next = openSlot(deck);
  if (saving && next.saved && !next.saved.finished && !window.confirm(lang.cover.replace)) return;
  slot = next;
  saveStatus = 'ok';
  const history = saving ? slot.history : null;
  const game = createGame({ players, deck, rng, history });
  begin(mode, players, deck, game);
  game.startRound();
  show(null);
  commit({ theme: true });
}

function resumeSaved() {
  if (S.setupDeck.id === lockedId) requestDeck(restore);
  else restore(S.setupDeck);
}

function restore(deck) {
  slot = openSlot(deck, rng);
  saveStatus = 'ok';
  const { saved } = slot;
  if (!saved) { window.alert(lang.cover.invalid); show('cover'); return; }
  begin(saved.mode, saved.players, saved.deck, saved.game);
  const game = saved.game;
  if (game.pending) {
    const owner = game.pending.player;
    S.locked = game.played.length >= game.perTheme || game.players[owner].hand.length === 0;
    startWindow(owner, 0, false);
  }
  show(null);
  commit({ theme: game.phase === 'play' });
  if (game.phase !== 'play') show('result');
}

function nextRound() {
  if (S.game.phase !== 'roundEnd' && S.game.phase !== 'gameEnd') return;
  closeWindow();
  S.table.resetTiles();
  S.game.startRound();
  S.locked = false;
  show(null);
  commit({ theme: true });
}

function leaveTable() {
  closeWindow();
  if (S.table) { S.table.destroy(); S.table = null; }
  S.game = null;
  S.deck = null;
  slot = null;
  show('cover');
}

function goHome() {
  if (save(true) || window.confirm(lang.menu.leaveAnyway)) leaveTable();
}

window.addEventListener('storage', (event) => {
  if (S.screen === 'cover' && !document.querySelector('dialog[open]')) show('cover');
});

function onMenu() {
  pauseWindow();
  show('menu');
}

function onTile(seat, id) {
  const game = S.game;
  if (S.locked || game.phase !== 'play' || S.screen) return;
  const rect = S.table.tileRect(id);
  const card = game.play(seat, id);
  if (!card) return;
  S.locked = game.played.length >= game.perTheme || game.players[seat].hand.length === 0;
  win.owner = seat;
  commit({ fly: rect });
  startWindow(seat, 0, false);
}

// seat: the seat that tapped in a duel; -1 for anyone in a party.
function onReject(seat) {
  const game = S.game;
  if (win.owner < 0 || game.phase !== 'play' || S.screen) return;
  if (S.mode === 'duel' && seat === win.owner) return;
  const rect = S.table.lastSlotRect();
  const r = game.reject();
  if (!r) return;
  closeWindow();
  S.locked = false;
  commit({ back: rect ? { id: r.card.id, rect } : null, pop: r.penalty.id });
  S.table.note(r.player);
}

function onPass(seat) {
  const game = S.game;
  if (game.phase !== 'play' || win.owner >= 0 || S.screen) return;
  const changed = game.setPass(seat, !game.players[seat].pass);
  commit({ theme: changed });
}

function onSkip() {
  const game = S.game;
  if (game.phase !== 'play' || win.owner >= 0 || S.screen) return;
  if (game.skipTheme()) commit({ theme: true });
}

// ---------- Keeping the screen awake ----------
let lock = null;
let asking = false;

// show() can run twice in a row; a second request made before the first
// answers would leave a sentinel nobody releases.
async function wake() {
  if (!('wakeLock' in navigator) || lock || asking || document.visibilityState !== 'visible') return;
  asking = true;
  try {
    const sentinel = await navigator.wakeLock.request('screen');
    if (!S.game && S.screen !== 'online') {
      // The table was left while the request was pending.
      sentinel.release().catch(() => { /* already released */ });
    } else {
      lock = sentinel;
      sentinel.addEventListener('release', () => { if (lock === sentinel) lock = null; });
    }
  } catch (error) { /* not allowed or not supported */ }
  asking = false;
}

function unwake() {
  const l = lock;
  lock = null;
  try { if (l) l.release(); } catch (error) { /* already released */ }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && (S.game || S.screen === 'online')) wake();
});

// Standalone WebKit can exclude part of the screen from the viewport.
if (matchMedia('(display-mode: standalone)').matches) {
  const syncScreenGap = () => {
    const gap = Math.max(0, screen.height - innerHeight);
    document.documentElement.style.setProperty('--screen-gap', gap + 'px');
  };
  syncScreenGap();
  window.addEventListener('resize', syncScreenGap);
}
document.addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- Offline updates ----------
let updatePending = false;
function applyUpdate() {
  if (!updatePending || S.screen !== 'cover' || document.querySelector('dialog[open]')) return false;
  updatePending = false;
  location.reload();
  return true;
}

if ('serviceWorker' in navigator && !isLocalHost()) {
  const workers = navigator.serviceWorker;
  let controlled = !!workers.controller;
  workers.addEventListener('controllerchange', () => {
    // The first install takes control of an already fresh page.
    if (controlled) {
      updatePending = true;
      applyUpdate();
    }
    controlled = true;
  });
  document.addEventListener('close', applyUpdate, true);
  workers.register('sw.js').catch(() => { /* offline support is optional */ });
}

// ---------- Start ----------
S.setupDeck = defaultDeck();

if (stateParam) {
  const api = {
    lang,
    decks,
    rng,
    S,
    begin,
    show,
    commit,
    startWindow,
    openSetup: () => show('setup'),
    openRules: () => { S.rulesBack = 'cover'; show('rules'); },
    openMenu: onMenu,
  };
  if (!runDebugState(stateParam, api)) show('cover');
} else {
  show('cover');
}
