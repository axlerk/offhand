// Full-screen panels: cover, company setup, rules, menu, round and game end.
// Chalk text straight on the board; every string comes from the interface file.
import { h, bind, button } from './dom.js';
import { letterCard, isVowel, staticCard } from './cards.js';
import { fill, points } from './i18n/index.js';

function overlay(cls) {
  return h('div', 'overlay' + (cls ? ' ' + cls : ''));
}

function panel() {
  return h('div', 'panel');
}

// ---------- Cover ----------
// o: { lang, languages, onLanguage, deck, hasSave, standalone, onResume, onDuel, onParty, onRules }
export function coverScreen(o) {
  const t = o.lang;
  const root = overlay('cover');
  const box = panel();
  const brand = h('h1', 'brand');
  brand.setAttribute('aria-label', t.title);
  Array.from(t.title.toUpperCase()).forEach((ch) => brand.append(
    ch === ' ' ? h('span', 'gap') : letterCard(ch, isVowel(o.deck, ch))));
  const stack = h('div', 'stack');
  const choice = (title, hint, fn) => {
    const b = button('btn choice');
    b.append(h('span', 'ttl', title), h('span', 'hint', hint));
    bind(b, fn);
    return b;
  };
  if (o.saved) {
    const mode = o.saved.mode === 'duel' ? t.cover.duel : t.cover.party + ' (' + o.saved.players + ')';
    const deck = o.argentina ? 'Argentina' : t.name;
    const hint = [deck, mode, fill(t.cover.round, { n: o.saved.round })].join(' · ');
    const resume = choice(t.cover.resume, hint, o.onResume);
    resume.classList.add('resume');
    stack.append(resume);
  }
  stack.append(
    choice(t.cover.duel, t.cover.duelHint, o.onDuel),
    choice(t.cover.party, t.cover.partyHint, o.onParty));
  const rules = button('btn quiet', t.cover.rules);
  bind(rules, o.onRules);
  if (t.id === 'es') {
    const actions = h('div', 'cover-actions');
    const alternate = button('btn small', 'Argentina 🔒' + (o.hasArgentina && !o.argentina ? ' •' : ''));
    alternate.classList.toggle('on', o.argentina);
    alternate.setAttribute('aria-pressed', String(o.argentina));
    bind(alternate, () => o.onArgentina(!o.argentina));
    actions.append(rules, alternate);
    stack.append(actions);
  } else {
    stack.append(rules);
  }
  box.append(brand, h('p', 'lead', t.cover.lead), stack);
  root.append(box);
  if (o.languages.length > 1) {
    const langs = h('div', 'langs');
    o.languages.forEach((l) => {
      const b = button('btn quiet small', l.name);
      b.lang = l.id;
      const on = l.id === t.id;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      if (!on) bind(b, () => o.onLanguage(l.id));
      langs.append(b);
    });
    root.append(langs);
  }
  if (!o.standalone) root.append(h('p', 'install', t.cover.install));
  return root;
}

// ---------- Company setup ----------
// o: { lang, decks, deck, count, onCount, onDeck, onStart, onBack }
export function setupScreen(o) {
  const t = o.lang;
  const root = overlay('setup');
  const box = panel();
  box.append(h('h2', 'title', t.setup.title));

  let count = o.count;
  const numeral = h('div', 'numeral', String(count));
  numeral.setAttribute('aria-live', 'polite');
  const less = button('round minus');
  less.setAttribute('aria-label', t.setup.fewer);
  const more = button('round plus');
  more.setAttribute('aria-label', t.setup.more);
  [less, more].forEach((b) => {
    const sign = h('span', 'sign');
    sign.setAttribute('aria-hidden', 'true');
    b.append(sign);
  });
  const sync = () => {
    numeral.textContent = String(count);
    less.disabled = count <= 2;
    more.disabled = count >= 7;
  };
  bind(less, () => { if (count > 2) { count--; sync(); o.onCount(count); } });
  bind(more, () => { if (count < 7) { count++; sync(); o.onCount(count); } });
  sync();
  const stepper = h('div', 'stepper');
  stepper.append(less, numeral, more);
  box.append(stepper);

  if (o.decks.length > 1) {
    const group = h('div', 'decks');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', t.setup.deck);
    group.append(h('div', 'cap', t.setup.deck));
    const list = h('div', 'deckrow');
    o.decks.forEach((d) => {
      const b = button('btn', d.name);
      bind(b, () => {
        chosen = d.id;
        o.onDeck(d);
        list.querySelectorAll('button').forEach((x, i) => {
          x.setAttribute('aria-pressed', o.decks[i].id === chosen ? 'true' : 'false');
          x.classList.toggle('on', o.decks[i].id === chosen);
        });
      });
      b.classList.toggle('on', d.id === o.deck.id);
      b.setAttribute('aria-pressed', d.id === o.deck.id ? 'true' : 'false');
      list.append(b);
    });
    let chosen = o.deck.id;
    group.append(list);
    box.append(group);
  }

  const stack = h('div', 'stack');
  const start = button('btn big', t.setup.start);
  bind(start, o.onStart);
  const back = button('btn quiet', t.setup.back);
  bind(back, o.onBack);
  stack.append(start, back);
  box.append(stack);
  root.append(box);
  return root;
}

// ---------- Rules ----------
export function rulesScreen(o) {
  const t = o.lang;
  const root = overlay('rules');
  const box = panel();
  box.append(h('h2', 'title', t.rules.title));
  t.rules.text.forEach((line) => box.append(h('p', '', line)));
  const close = button('btn big', t.rules.close);
  bind(close, o.onClose);
  box.append(close);
  root.append(box);
  return root;
}

// ---------- Menu ----------
// o: { lang, onResume, onRules, onQuit }
export function menuScreen(o) {
  const t = o.lang;
  const root = overlay('menu');
  const box = panel();
  const stack = h('div', 'stack');
  const resume = button('btn big', t.menu.resume);
  bind(resume, o.onResume);
  const rules = button('btn quiet', t.menu.rules);
  bind(rules, o.onRules);
  const quit = button('btn quiet', t.menu.quit);
  const leave = button('btn quiet leave', t.menu.leave);
  bind(leave, o.onLeave);
  stack.append(resume, rules, leave, quit);
  box.append(stack);
  bind(quit, () => {
    const ask = h('p', 'lead', t.menu.quitQuestion);
    const yes = button('btn big', t.menu.quitYes);
    bind(yes, o.onQuit);
    const no = button('btn quiet', t.menu.quitNo);
    bind(no, o.onResume);
    const again = h('div', 'stack');
    again.append(no, yes);
    box.replaceChildren(ask, again);
    no.focus();
  });
  root.append(box);
  return root;
}

// ---------- Round and game end ----------
function duelHalf(o, seat) {
  const t = o.lang;
  const game = o.game;
  const half = h('section', 'half s' + seat);
  const me = game.players[seat].score;
  const opp = game.players[1 - seat].score;
  const next = button('btn big');
  if (game.phase === 'roundEnd') {
    const won = game.lastRound.winner === seat;
    half.append(h('h2', '', won ? t.round.won : t.round.left));
    if (won) {
      half.append(h('p', 'sub', t.round.wonHint));
    } else {
      const left = h('div', 'left');
      game.players[seat].hand.forEach((c) => left.append(staticCard(t, c)));
      const n = game.lastRound.points[seat];
      const gain = h('div', 'gain');
      gain.append(h('b', '', '+' + n), h('span', '', points(t, n).slice(String(n).length + 1)));
      half.append(left, gain);
    }
    half.append(h('p', 'total', fill(t.round.total, { a: me, b: opp })));
    next.textContent = t.round.next;
    bind(next, o.onNext);
    half.append(next);
  } else {
    const w = game.winners;
    const title = w.length > 1 ? t.end.draw : (w[0] === seat ? t.end.win : t.end.loss);
    half.append(h('h2', '', title), h('p', 'sub', fill(t.end.versus, { a: me, b: opp })));
    next.textContent = t.end.again;
    bind(next, o.onNext);
    const home = button('btn quiet', t.end.home);
    bind(home, o.onHome);
    half.append(next, home);
  }
  return half;
}

function partyResult(o) {
  const t = o.lang;
  const game = o.game;
  const box = panel();
  box.classList.add('wide');
  const rowsEl = h('div', 'results');
  const count = game.players.length;
  if (game.phase === 'roundEnd') {
    box.append(h('h2', 'title', fill(t.round.partyWon, { n: game.lastRound.winner + 1 })));
    game.players.forEach((p, i) => {
      const row = h('div', 'rline');
      row.append(h('b', 'pn', String(i + 1)));
      const left = h('div', 'left');
      p.hand.forEach((c) => left.append(staticCard(t, c)));
      const gain = h('div', 'gains');
      gain.append(h('b', '', '+' + game.lastRound.points[i]), h('span', '', fill(t.round.partyTotal, { n: p.score })));
      row.append(left, gain);
      rowsEl.append(row);
    });
    box.append(rowsEl);
    const next = button('btn big', t.round.next);
    bind(next, o.onNext);
    box.append(next);
  } else {
    const list = new Intl.ListFormat(t.id, { type: 'conjunction' }).format(game.winners.map((i) => String(i + 1)));
    const title = game.winners.length > 1
      ? fill(t.end.partyDraw, { list })
      : fill(t.end.partyWin, { n: game.winners[0] + 1 });
    box.append(h('h2', 'title', title));
    game.players.forEach((p, i) => {
      const row = h('div', 'rline total' + (game.winners.includes(i) ? ' win' : ''));
      row.append(h('b', 'pn', String(i + 1)), h('span', 'pts', points(t, p.score)));
      rowsEl.append(row);
    });
    box.append(rowsEl);
    const stack = h('div', 'stack');
    const again = button('btn big', t.end.again);
    bind(again, o.onNext);
    const home = button('btn quiet', t.end.home);
    bind(home, o.onHome);
    stack.append(again, home);
    box.append(stack);
  }
  rowsEl.classList.toggle('dense', count >= 5);
  return box;
}

// o: { lang, mode, game, onNext, onHome }
export function resultScreen(o) {
  if (o.mode === 'duel') {
    const root = overlay('split');
    root.append(duelHalf(o, 1), duelHalf(o, 0));
    return root;
  }
  const root = overlay('party-result');
  root.append(partyResult(o));
  return root;
}
