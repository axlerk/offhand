// The saved game. Everything read back is validated; anything odd is dropped.
import { createGame } from './core.js';

const KEY = 'offhand.v1';
const MODES = ['duel', 'party'];

export function clearSave() {
  try { localStorage.removeItem(KEY); } catch (error) { /* storage blocked */ }
}

export function writeSave(mode, players, deckId, snapshot) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ mode, players, deckId, game: snapshot }));
  } catch (error) { /* storage blocked or full */ }
}

// Returns { mode, players, deck, game } or null (and removes a bad entry).
export function readSave(decks, rng) {
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (error) { return null; }
  if (raw === null) return null;
  try {
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') throw new Error('shape');
    if (!MODES.includes(data.mode)) throw new Error('mode');
    const n = data.players;
    if (!Number.isInteger(n) || n < 2 || n > 7) throw new Error('players');
    if (data.mode === 'duel' && n !== 2) throw new Error('players');
    const deck = decks.find((d) => d.id === data.deckId);
    if (!deck) throw new Error('deck');
    if (!data.game || typeof data.game !== 'object') throw new Error('snapshot');
    const game = createGame({ players: n, deck, rng }, data.game);
    if (!game) throw new Error('game');
    return { mode: data.mode, players: n, deck, game };
  } catch (error) {
    clearSave();
    return null;
  }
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
