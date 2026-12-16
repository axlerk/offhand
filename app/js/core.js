// Game rules, with no DOM and no timers. The UI owns timing: after play() it
// waits for its challenge window and then calls settle().

// Small seedable generator, so tests and replays are deterministic.
export function seededRng(seed) {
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

export function buildCards(letters) {
  const cards = [];
  let id = 1;
  for (const entry of letters) {
    for (let n = 0; n < entry.count; n++) {
      cards.push({ id: id++, letter: entry.letter, weight: entry.weight, vowel: !!entry.vowel });
    }
  }
  return cards;
}

// Returns a list of problems; an empty list means the deck can be played.
export function validateDeck(deck) {
  const problems = [];
  if (!deck || typeof deck !== 'object') return ['deck is not an object'];
  if (typeof deck.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(deck.id)) problems.push('id must be a short lowercase name');
  if (typeof deck.name !== 'string' || !deck.name) problems.push('name is missing');
  if (!Array.isArray(deck.letters) || deck.letters.length < 5) problems.push('letters: at least 5 entries');
  else {
    const seen = new Set();
    for (const entry of deck.letters) {
      const where = 'letter ' + JSON.stringify(entry && entry.letter);
      if (!entry || typeof entry.letter !== 'string' || Array.from(entry.letter).length !== 1) problems.push(where + ': one character expected');
      else if (seen.has(entry.letter)) problems.push(where + ': listed twice');
      else seen.add(entry.letter);
      if (![1, 2, 3].includes(entry && entry.weight)) problems.push(where + ': weight must be 1, 2 or 3');
      if (!Number.isInteger(entry && entry.count) || entry.count < 1) problems.push(where + ': count must be a positive integer');
    }
    // Seven players start with five cards each; leave room for penalties.
    if (buildCards(deck.letters.filter((e) => e && Number.isInteger(e.count))).length < 60) problems.push('letters: at least 60 cards in total');
  }
  if (!Array.isArray(deck.themes) || deck.themes.length < 30) problems.push('themes: at least 30');
  else {
    if (new Set(deck.themes).size !== deck.themes.length) problems.push('themes: duplicates');
    for (const theme of deck.themes) {
      if (typeof theme !== 'string' || !theme.trim()) problems.push('themes: empty entry');
      else if (theme.length > 60) problems.push('theme too long (60 max): ' + theme);
    }
  }
  return problems;
}

const PHASES = ['play', 'roundEnd', 'gameEnd'];

function isCard(card, byId) {
  return card && Number.isInteger(card.id) && byId.has(card.id);
}

// options: { players: number, deck, handSize, perTheme, target, rng, history }
// snapshot: optional result of an earlier game.snapshot(); createGame returns
// null when it does not fit the deck or is malformed.
export function createGame(options, snapshot) {
  const rng = options.rng || Math.random;
  const deck = options.deck;
  const allCards = buildCards(deck.letters);
  const byId = new Map(allCards.map((c) => [c.id, c]));

  const game = {
    deckId: deck.id,
    handSize: options.handSize || 5,
    perTheme: options.perTheme || 3,
    target: options.target || 40,
    players: [],
    theme: null,
    played: [],      // [{ player, card }] on the current theme
    pending: null,   // the last play, while it can still be rejected
    phase: 'idle',   // idle | play | roundEnd | gameEnd
    round: 0,
    lastRound: null, // { winner, points: [..] }
    winners: [],     // indexes with the lowest total, set at gameEnd
  };
  for (let i = 0; i < options.players; i++) game.players.push({ hand: [], score: 0, pass: false });

  const history = options.history;
  let themes = history ? history.themes.slice() : shuffle(deck.themes.slice(), rng);
  let themeIndex = history ? history.themeIndex : -1;
  let draw = [];
  let discard = [];

  function drawCard() {
    if (draw.length === 0) {
      draw = shuffle(discard, rng);
      discard = [];
    }
    // Every card is in a hand or on the table: start a second copy of the deck.
    if (draw.length === 0) {
      const base = Math.max(0, ...Array.from(byId.keys()));
      const extra = buildCards(deck.letters).map((c) => Object.assign(c, { id: c.id + base }));
      for (const c of extra) byId.set(c.id, c);
      draw = shuffle(extra, rng);
    }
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
      // Keep the most recent fifth in the back half. Mixing the whole back
      // half lets different themes become the recent ones on the next pass.
      const recent = themes.splice(-Math.ceil(themes.length / 5));
      shuffle(themes, rng);
      const back = themes.splice(Math.floor(deck.themes.length / 2));
      themes.push(...shuffle(back.concat(recent), rng));
      themeIndex = 0;
    }
    game.theme = themes[themeIndex];
    clearPasses();
  }

  function endRound(winner) {
    const points = game.players.map((p) => p.hand.reduce((sum, card) => sum + card.weight, 0));
    game.players.forEach((p, i) => { p.score += points[i]; });
    game.lastRound = { winner, points };
    game.pending = null;
    if (game.players.some((p) => p.score >= game.target)) {
      const best = Math.min(...game.players.map((p) => p.score));
      game.winners = game.players.map((p, i) => (p.score === best ? i : -1)).filter((i) => i >= 0);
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
    // The new draw pile already contains every letter on the old table.
    game.played = [];
    byId.clear();
    for (const card of allCards) byId.set(card.id, card);
    draw = shuffle(allCards.slice(), rng);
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
    if (!player) return null;
    const at = player.hand.findIndex((c) => c.id === cardId);
    if (at < 0) return null;
    const card = player.hand.splice(at, 1)[0];
    game.played.push({ player: playerIndex, card });
    game.pending = { player: playerIndex, card };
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
    const penalty = drawCard();
    game.players[pending.player].hand.push(pending.card, penalty);
    return { player: pending.player, card: pending.card, penalty };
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
    if (game.phase !== 'play' || game.pending || !game.players[playerIndex]) return false;
    game.players[playerIndex].pass = !!on;
    if (game.players.every((p) => p.pass)) {
      nextTheme();
      return true;
    }
    return false;
  };

  // The whole table agrees to move on. Returns true when the theme changed.
  game.skipTheme = function () {
    if (game.phase !== 'play' || game.pending) return false;
    nextTheme();
    return true;
  };

  // Plain data that survives JSON, enough to continue the game later.
  game.snapshot = function () {
    const ids = (cards) => cards.map((c) => c.id);
    return {
      v: 1,
      deckId: game.deckId,
      handSize: game.handSize,
      perTheme: game.perTheme,
      target: game.target,
      phase: game.phase,
      round: game.round,
      theme: game.theme,
      themes: themes.slice(),
      themeIndex,
      players: game.players.map((p) => ({ hand: ids(p.hand), score: p.score, pass: p.pass })),
      played: game.played.map((e) => ({ player: e.player, card: e.card.id })),
      pending: game.pending ? { player: game.pending.player, card: game.pending.card.id } : null,
      draw: ids(draw),
      discard: ids(discard),
      lastRound: game.lastRound,
      winners: game.winners.slice(),
      extraDecks: Math.round(byId.size / allCards.length) - 1,
    };
  };

  if (snapshot === undefined) return game;

  // Restore. Everything read from storage is checked before it is used.
  try {
    const s = snapshot;
    const int = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
    if (!s || s.v !== 1 || s.deckId !== deck.id) return null;
    if (!PHASES.includes(s.phase)) return null;
    if (!int(s.handSize, 1, 10) || !int(s.perTheme, 1, 10) || !int(s.target, 1, 1000) || !int(s.round, 1, 100000)) return null;
    if (!Array.isArray(s.players) || s.players.length !== game.players.length) return null;
    if (!int(s.extraDecks, 0, 3)) return null;
    for (let n = 1; n <= s.extraDecks; n++) {
      for (const c of buildCards(deck.letters)) {
        c.id += allCards.length * n;
        byId.set(c.id, c);
      }
    }
    const themeSet = new Set(deck.themes);
    if (!Array.isArray(s.themes) || s.themes.length !== deck.themes.length) return null;
    if (!s.themes.every((t) => themeSet.has(t)) || new Set(s.themes).size !== s.themes.length) return null;
    if (!int(s.themeIndex, 0, s.themes.length - 1) || s.themes[s.themeIndex] !== s.theme) return null;

    const used = new Set();
    const take = (id) => {
      if (!Number.isInteger(id) || !byId.has(id) || used.has(id)) throw new Error('bad card');
      used.add(id);
      return byId.get(id);
    };
    const seat = (n) => { if (!int(n, 0, game.players.length - 1)) throw new Error('bad seat'); return n; };

    game.players.forEach((p, i) => {
      const from = s.players[i];
      if (!from || !Array.isArray(from.hand) || !int(from.score, 0, 100000)) throw new Error('bad player');
      p.hand = from.hand.map(take);
      p.score = from.score;
      p.pass = from.pass === true;
    });
    if (!Array.isArray(s.played) || s.played.length > s.perTheme) return null;
    game.played = s.played.map((e) => ({ player: seat(e.player), card: take(e.card) }));
    if (s.pending) {
      const last = game.played[game.played.length - 1];
      if (!last || last.player !== s.pending.player || last.card.id !== s.pending.card) return null;
      game.pending = { player: last.player, card: last.card };
    }
    if (!Array.isArray(s.draw) || !Array.isArray(s.discard)) return null;
    draw = s.draw.map(take);
    // Older rounds started with the previous table duplicated at the
    // front of the discard pile. Repair only that prefix, never the hands.
    let first = 0;
    if (s.round > 1 && s.extraDecks === 0 && Array.isArray(s.discard)) {
      const surplus = used.size + s.discard.length - allCards.length;
      if (surplus > 0 && surplus <= s.perTheme) {
        const rest = new Set(s.discard.slice(surplus));
        if (s.discard.slice(0, surplus).every(id => used.has(id) || rest.has(id))) first = surplus;
      }
    }
    discard = s.discard.slice(first).map(take);

    if (s.lastRound) {
      const lr = s.lastRound;
      if (!Array.isArray(lr.points) || lr.points.length !== game.players.length || !lr.points.every((n) => int(n, 0, 1000))) return null;
      game.lastRound = { winner: seat(lr.winner), points: lr.points.slice() };
    }
    if (s.phase !== 'play' && !game.lastRound) return null;
    if (!Array.isArray(s.winners)) return null;
    game.winners = s.winners.map(seat);
    game.handSize = s.handSize;
    game.perTheme = s.perTheme;
    game.target = s.target;
    game.phase = s.phase;
    game.round = s.round;
    themes = s.themes.slice();
    themeIndex = s.themeIndex;
    game.theme = s.theme;
    return game;
  } catch (error) {
    return null;
  }
}
