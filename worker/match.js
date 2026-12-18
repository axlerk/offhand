import { createGame, WINDOW_MS } from '../app/js/core.js';
import { decks } from '../app/js/decks/index.js';

export const onlineDecks = decks.map(deck => ({
  ...deck, themes: deck.themes.map((_, i) => String(i)),
}));
export { WINDOW_MS };
const initial = word => word.trim().normalize('NFC').toUpperCase().charAt(0)
  .replace('Ё', 'Е').replace(/[ÁÉÍÓÚÜ]/, c => c.normalize('NFD')[0]);

// All moves are serialized by a single Durable Object. A revision identifies
// the exact table a player tapped, including the particular answer challenged.
export class Match {
  constructor(deckId, mode, saved, layout) {
    this.deck = deckId === 'es-ar'
      ? { id: deckId, letters: layout.letters, themes: Array.from({ length: layout.count }, (_, i) => String(i)) }
      : onlineDecks.find(d => d.id === deckId);
    // An append-only deck update must not invalidate an ongoing match.
    if (saved) this.deck = { ...this.deck, themes: this.deck.themes.slice(0, saved.game.themes.length) };
    this.mode = mode;
    this.game = createGame({ players: 2, deck: this.deck }, saved?.game);
    if (!this.game) throw new Error('Invalid match');
    if (!saved) this.game.startRound();
    this.words = saved?.words || [];
    this.revision = saved?.revision || 0;
    this.lastPass = -1;
    this.deadline = 0;
  }

  snapshot() {
    return { game: this.game.snapshot(), words: this.words, revision: this.revision };
  }

  sync(now, connected) {
    if (!this.game.pending) return;
    if (!connected) this.deadline = 0;
    else if (!this.deadline) this.deadline = now + WINDOW_MS;
  }

  expire(now) {
    if (!this.deadline || now < this.deadline) return false;
    this.deadline = 0;
    this.game.settle();
    if (!this.game.played.length) this.words = [];
    this.revision++;
    return true;
  }

  move(seat, msg, now) {
    const g = this.game;
    // Both players can tap pass before either device receives the other vote.
    const simultaneousPass = msg.type === 'pass' && this.lastPass === 1 - seat &&
      msg.revision === this.revision - 1 && g.players[1 - seat].pass;
    if (!simultaneousPass && msg.revision !== this.revision) return false;
    if (g.phase !== 'play') {
      if (msg.type !== 'next') return false;
      g.startRound();
      this.words = [];
    } else if (msg.type === 'reject') {
      if (!g.pending || g.pending.player === seat || !g.reject()) return false;
      this.words.pop();
      this.deadline = 0;
    } else if (msg.type === 'pass') {
      if (g.pending) return false;
      if (g.setPass(seat, !g.players[seat].pass)) this.words = [];
    } else if (msg.type === 'play') {
      if (this.locked()) return false;
      // Validate before calling play(), which accepts the previous answer.
      const card = g.players[seat].hand.find(c => c.id === msg.card);
      if (!card) return false;
      const word = this.mode === 'text' && typeof msg.word === 'string' ? msg.word.trim() : '';
      if (this.mode === 'text' && (word.length < 2 || word.length > 64 ||
          initial(word) !== card.letter || /[\u0000-\u001f]/.test(word))) return false;
      g.play(seat, card.id);
      this.words.push(word);
      this.deadline = now + WINDOW_MS;
    } else return false;
    this.lastPass = msg.type === 'pass' ? seat : -1;
    this.revision++;
    return true;
  }

  locked() {
    const g = this.game;
    return g.played.length >= g.perTheme || g.players.some(p => !p.hand.length);
  }

  view(seat, now) {
    const g = this.game;
    return {
      revision: this.revision, phase: g.phase, round: g.round,
      theme: this.deck.themes.indexOf(g.theme), locked: this.locked(),
      hand: g.players[seat].hand, opponentCount: g.players[1 - seat].hand.length,
      scores: g.players.map(p => p.score), passes: g.players.map(p => p.pass),
      played: g.played.map((p, i) => ({ ...p, word: this.words[i] })),
      pending: g.pending?.player ?? -1, remaining: Math.max(0, this.deadline - now),
      lastRound: g.lastRound, winners: g.winners,
    };
  }
}
