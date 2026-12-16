// Game rules, with no DOM and no timers. The UI owns timing: after play() it
// waits for its challenge window and then calls settle().
(function (root) {
  'use strict';

  // Small seedable generator, so tests and replays are deterministic.
  function seededRng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(list, rng) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function buildDeck(letters) {
    const deck = [];
    let id = 1;
    for (const entry of letters) {
      for (let n = 0; n < entry.count; n++) {
        deck.push({ id: id++, letter: entry.letter, weight: entry.weight, vowel: !!entry.vowel });
      }
    }
    return deck;
  }

  // options: { players: [{name}], themes: [string], letters: [{letter, weight, count, vowel}],
  //            handSize, perTheme, target, rng }
  function createGame(options) {
    const rng = options.rng || Math.random;
    const game = {
      handSize: options.handSize || 5,
      perTheme: options.perTheme || 3,
      target: options.target || 40,
      players: options.players.map(function (p) {
        return { name: p.name, hand: [], score: 0, pass: false };
      }),
      theme: null,
      played: [],      // [{ player, card }] on the current theme
      pending: null,   // the last play, while it can still be rejected
      phase: 'idle',   // idle | play | roundEnd | gameEnd
      round: 0,
      lastRound: null, // { winner, points: [..] }
      winners: [],     // indexes with the lowest total, set at gameEnd
    };

    const letters = options.letters;
    let themes = shuffle(options.themes.slice(), rng);
    let themeIndex = -1;
    let draw = [];
    let discard = [];

    function drawCard() {
      if (draw.length === 0) {
        draw = shuffle(discard, rng);
        discard = [];
      }
      if (draw.length === 0) draw = shuffle(buildDeck(letters), rng);
      return draw.pop();
    }

    function clearPasses() {
      for (const p of game.players) p.pass = false;
    }

    function nextTheme() {
      for (const entry of game.played) discard.push(entry.card);
      game.played = [];
      game.pending = null;
      themeIndex++;
      if (themeIndex >= themes.length) {
        themes = shuffle(themes, rng);
        themeIndex = 0;
      }
      game.theme = themes[themeIndex];
      clearPasses();
    }

    function endRound(winner) {
      const points = game.players.map(function (p) {
        return p.hand.reduce(function (sum, card) { return sum + card.weight; }, 0);
      });
      game.players.forEach(function (p, i) { p.score += points[i]; });
      game.lastRound = { winner: winner, points: points };
      game.pending = null;
      const over = game.players.some(function (p) { return p.score >= game.target; });
      if (over) {
        const best = Math.min.apply(null, game.players.map(function (p) { return p.score; }));
        game.winners = game.players
          .map(function (p, i) { return p.score === best ? i : -1; })
          .filter(function (i) { return i >= 0; });
        game.phase = 'gameEnd';
      } else {
        game.phase = 'roundEnd';
      }
    }

    game.startRound = function () {
      if (game.phase === 'gameEnd') {
        for (const p of game.players) p.score = 0;
        game.round = 0;
        game.winners = [];
      }
      draw = shuffle(buildDeck(letters), rng);
      discard = [];
      for (const p of game.players) {
        p.hand = [];
        for (let n = 0; n < game.handSize; n++) p.hand.push(drawCard());
      }
      game.round++;
      game.lastRound = null;
      game.phase = 'play';
      nextTheme();
    };

    // Puts a letter on the theme. Returns the played card, or null when the
    // move is not allowed right now.
    game.play = function (playerIndex, cardId) {
      if (game.phase !== 'play') return null;
      if (game.pending) game.settle();
      if (game.phase !== 'play') return null;
      const player = game.players[playerIndex];
      const at = player.hand.findIndex(function (c) { return c.id === cardId; });
      if (at < 0) return null;
      const card = player.hand.splice(at, 1)[0];
      game.played.push({ player: playerIndex, card: card });
      game.pending = { player: playerIndex, card: card };
      clearPasses();
      return card;
    };

    // The table did not accept the last answer: the letter goes back and its
    // owner draws one more. Returns { player, card, penalty } or null.
    game.reject = function () {
      if (game.phase !== 'play' || !game.pending) return null;
      const pending = game.pending;
      game.played.pop();
      game.pending = null;
      const player = game.players[pending.player];
      const penalty = drawCard();
      player.hand.push(pending.card, penalty);
      return { player: pending.player, card: pending.card, penalty: penalty };
    };

    // The challenge window is over. Returns 'roundEnd', 'gameEnd', 'theme'
    // (a new theme is up) or 'play' (same theme goes on).
    game.settle = function () {
      if (game.phase !== 'play' || !game.pending) return game.phase;
      const owner = game.pending.player;
      game.pending = null;
      if (game.players[owner].hand.length === 0) {
        endRound(owner);
        return game.phase;
      }
      if (game.played.length >= game.perTheme) {
        nextTheme();
        return 'theme';
      }
      return 'play';
    };

    // "No ideas": the theme changes once every player has said so.
    // Returns true when the theme changed.
    game.setPass = function (playerIndex, on) {
      if (game.phase !== 'play' || game.pending) return false;
      game.players[playerIndex].pass = !!on;
      if (game.players.every(function (p) { return p.pass; })) {
        nextTheme();
        return true;
      }
      return false;
    };

    return game;
  }

  const api = { createGame: createGame, seededRng: seededRng, buildDeck: buildDeck };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NavskidkuCore = api;
})(typeof self !== 'undefined' ? self : this);
