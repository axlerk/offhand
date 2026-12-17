// A single localStorage write keeps the game and its theme cursor together.
import { createGame, seededRng } from './core.js';

const LEGACY = 'offhand.v1';
const keyFor = id => 'offhand.deck.v2.' + id;

function decodeHistory(deck, order, themeIndex) {
  if (!Array.isArray(order) || order.length > deck.themes.length) return null;
  const n = order.length;
  // The first 240-theme release reordered the older, shorter decks.
  if (n < 240 && deck.themes.length >= 240) return null;
  if (!Number.isInteger(themeIndex) || themeIndex < 0 || themeIndex >= n) return null;
  if (new Set(order).size !== n ||
      !order.every(i => Number.isInteger(i) && i >= 0 && i < n)) return null;
  const themes = order.map(i => deck.themes[i]);
  if (n < deck.themes.length) {
    // New indices are appended to the deck. Mix them only into the unseen
    // suffix, consistently across reads, without consuming the game's RNG.
    const rng = seededRng(order.reduce((seed, i) => Math.imul(seed, 31) + i, 1));
    for (let i = n; i < deck.themes.length; i++) {
      const at = themeIndex + 1 + Math.floor(rng() * (i - themeIndex));
      themes.splice(at, 0, deck.themes[i]);
    }
  }
  return { themes, themeIndex };
}

function restore(deck, data, rng, indices) {
  const { players, mode, game } = data;
  if (!game || data.deckId !== deck.id || !['duel', 'party'].includes(mode)) return null;
  if (!Number.isInteger(players) || players < 2 || players > 7 || (mode === 'duel' && players !== 2)) return null;
  if (!Number.isInteger(game.round) || game.round < 1) return null;
  const info = { mode, players, round: game.round, finished: game.phase === 'gameEnd' };
  // A deck that is still encrypted: enough to offer the game on the cover.
  if (!deck.themes) return { ...info, locked: true };
  if (!Array.isArray(game.themes)) return null;
  // Saves hold theme indices, so a reworded theme keeps its game. Earlier
  // saves of the open decks held the text itself.
  const order = game.themes.map(t => (typeof t === 'string' ? indices.get(t) : t));
  const history = decodeHistory(deck, order, game.themeIndex);
  if (!history) return null;
  const snapshot = { ...game, themes: history.themes, theme: history.themes[history.themeIndex] };
  const restored = createGame({ players, deck, rng }, snapshot);
  return restored ? { ...info, deck, game: restored } : null;
}

// Open when starting or resuming. A stale tab must not overwrite a newer
// game or rewind the shared theme order when it exits.
export function openSlot(deck, rng) {
  const key = keyFor(deck.id);
  let previous = null;
  let legacy = null;
  let saved = null;
  let history = null;
  const indices = deck.themes && new Map(deck.themes.map((text, i) => [text, i]));
  try {
    previous = localStorage.getItem(key);
    let data = JSON.parse(previous);
    if (previous === null) {
      const old = localStorage.getItem(LEGACY);
      const candidate = JSON.parse(old);
      if (candidate?.deckId === deck.id) {
        legacy = old;
        data = candidate;
      }
    }
    if (data) {
      saved = restore(deck, data, rng, indices);
      if (deck.themes) {
        history = decodeHistory(deck, data.order, data.themeIndex);
        if (!history && saved?.game) {
          const { themes, themeIndex } = saved.game.snapshot();
          history = { themes, themeIndex };
        }
      }
    }
  } catch (error) { /* unreadable storage or malformed entry */ }

  function persist(data) {
    try {
      if (localStorage.getItem(key) !== previous) return 'stale';
      const raw = JSON.stringify(data);
      if (raw !== previous) localStorage.setItem(key, raw);
      previous = raw;
      if (legacy && localStorage.getItem(LEGACY) === legacy) localStorage.removeItem(LEGACY);
      legacy = null;
      return 'ok';
    } catch (error) { return 'unavailable'; }
  }

  function write(mode, players, snapshot, finish = false) {
    const order = snapshot.themes.map(t => indices.get(t));
    const data = { order, themeIndex: snapshot.themeIndex };
    if (!finish) {
      const game = { ...snapshot, themes: order, theme: undefined };
      Object.assign(data, { mode, players, deckId: deck.id, game });
    }
    return persist(data);
  }
  return { saved, history, write };
}

// The language chosen on the cover. Only its id is kept; the caller checks it
// against the list of languages.
const LANG_KEY = 'offhand.lang';

export function readLanguage() {
  try {
    const id = localStorage.getItem(LANG_KEY);
    return typeof id === 'string' && /^[a-z-]{2,10}$/.test(id) ? id : null;
  } catch (error) { return null; }
}

export function writeLanguage(id) {
  try { localStorage.setItem(LANG_KEY, id); } catch (error) { /* storage blocked */ }
}
