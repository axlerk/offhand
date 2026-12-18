// The game board: two seats facing each other (duel) or a column of players
// (party). It only draws; the rules live in core.js and the timing in app.js.
import { h, bind, anim, button } from './dom.js';
import { fillCard, staticCard } from './cards.js';
import { fill, points } from './i18n/index.js';

const FLY_MS = 250;
const THEME_MS = 450;
const NOTE_MS = 2500;
const TILTS = [-3, -1.5, 2, 3, -2, 1];

function center(r) {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
}

// A card flies from where it was: transform properties are animated by their
// individual names so they do not fight the card's own tilt.
function flip(el, fromRect, ms) {
  const a = center(fromRect);
  const b = center(el.getBoundingClientRect());
  if (!a.w || !b.w) return;
  // Only the far player on a shared device has inverted axes.
  let x = a.x - b.x;
  let y = a.y - b.y;
  if (el.closest('.seat.s1:not(.remote)')) [x, y] = [-x, -y];
  anim(el, [
    { translate: x + 'px ' + y + 'px', scale: a.w / b.w },
    { translate: '0 0', scale: 1 },
  ], { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

function pointsWord(lang, n) {
  return points(lang, n).slice(String(n).length + 1);
}

// Online duels use the far prompt's space for answers and show only card backs.
export function createTable(root, o) {
  const lang = o.lang;
  const duel = o.mode === 'duel';
  const online = !!o.answers;
  const count = o.count;
  const hd = o.handlers;
  const tileEls = new Map(); // card id -> tile button
  const noteTimers = [];
  let drain = null;

  root.replaceChildren();
  const el = h('div', 'table ' + (duel ? 'duel' : 'party'));
  root.append(el);

  function menuButton() {
    const b = button('menubtn');
    b.setAttribute('aria-label', lang.game.menu);
    for (let k = 0; k < 3; k++) b.append(h('i'));
    bind(b, () => hd.menu());
    return b;
  }

  function slotsInto(parent) {
    const list = [];
    for (let i = 0; i < 3; i++) {
      const s = h('div', 'slot');
      if (!duel) s.append(h('span', 'who'));
      parent.append(s);
      list.push(s);
    }
    return list;
  }

  function rejectButton(onTap) {
    const b = button('btn chal');
    const fillEl = h('span', 'fill');
    fillEl.setAttribute('aria-hidden', 'true');
    fillEl.append(h('span', '', lang.game.reject));
    b.append(h('span', '', lang.game.reject), fillEl);
    bind(b, onTap);
    return { btn: b, fill: fillEl };
  }

  // ---------- Duel ----------
  const seats = [];
  // ---------- Party ----------
  const rows = [];
  let slots = [];
  let themeEls = [];
  let skipBtn = null;
  let rej = null;
  let partyBar = null;
  let partyNote = null;
  let bottomEl = null;

  if (duel) {
    const shelf = h('div', 'shelf');
    const seatEls = [0, 1].map((seat) => {
      const sec = h('section', 'seat s' + seat);
      const remote = online && seat === 1;
      if (remote) sec.classList.add('remote');
      sec.setAttribute('aria-label', online ? (remote ? lang.online.other : lang.online.you)
        : fill(lang.game.player, { n: seat + 1 }));
      const bar = h('div', 'bar');
      const main = h('div', 'barmain');
      const score = h('div', 'score');
      const num = h('span', 'num');
      const word = h('span', 'word');
      score.append(num, word);
      const acts = h('div', 'acts');
      const chal = remote ? null : rejectButton(() => hd.reject(seat));
      const pass = remote ? h('span', 'peer-status') : button('btn pass', lang.game.pass);
      if (chal) {
        chal.btn.hidden = true;
        bind(pass, () => hd.pass(seat));
        acts.append(chal.btn);
      }
      acts.append(pass);
      main.append(score, acts);
      const note = h('div', 'note');
      note.hidden = true;
      bar.append(main, note);
      const hand = h('div', 'hand');
      if (remote) hand.setAttribute('role', 'img');
      sec.append(bar, hand);
      seats[seat] = { sec, bar, hand, num, word, chal, pass, note };
      return sec;
    });
    const prompt = h('div', 'theme s0');
    themeEls = [prompt];
    if (!online) themeEls.push(h('div', 'theme s1'));
    if (o.themeLang) prompt.lang = o.themeLang;
    shelf.append(menuButton());
    slots = slotsInto(shelf);
    el.append(seatEls[1], themeEls[1] || prompt, shelf, o.answers || prompt, seatEls[0]);
  } else {
    const top = h('div', 'ptop');
    const partyTheme = h('div', 'ptheme');
    top.append(partyTheme, menuButton());
    themeEls = [partyTheme];
    const shelf = h('div', 'pshelf');
    slots = slotsInto(shelf);
    const rowsEl = h('div', 'rows');
    for (let i = 0; i < count; i++) {
      const row = h('div', 'row');
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', fill(lang.game.player, { n: i + 1 }));
      const pl = h('div', 'pl');
      const n = h('b', '', String(i + 1));
      n.setAttribute('aria-hidden', 'true');
      const score = h('small');
      pl.append(n, score);
      const hand = h('div', 'phand');
      row.append(pl, hand);
      rowsEl.append(row);
      rows.push({ row, score, hand });
    }
    bottomEl = h('div', 'pbottom');
    partyBar = h('div', 'pbar');
    skipBtn = button('btn', lang.game.skip);
    bind(skipBtn, () => hd.skip());
    rej = rejectButton(() => hd.reject(-1));
    partyBar.append(skipBtn, rej.btn);
    partyNote = h('div', 'note');
    partyNote.hidden = true;
    bottomEl.append(partyBar, partyNote);
    el.append(top, shelf, rowsEl, bottomEl);
  }

  themeEls[0].setAttribute('aria-live', 'polite');
  if (themeEls[1]) themeEls[1].setAttribute('aria-hidden', 'true');

  // ---------- Rendering ----------
  function makeTile(card, seat) {
    const t = button('tile');
    fillCard(lang, t, card);
    bind(t, () => hd.tile(seat, card.id));
    return t;
  }

  function handEls(game, seat, st) {
    return game.players[seat].hand.map((c) => {
      let t = tileEls.get(c.id);
      if (!t) {
        t = makeTile(c, seat);
        tileEls.set(c.id, t);
      }
      t.disabled = st.locked || game.phase !== 'play';
      return t;
    });
  }

  function renderHands(game, st) {
    const targets = duel ? seats.map((s) => s.hand) : rows.map((r) => r.hand);
    targets.forEach((hand, seat) => {
      if (online && seat === 1) {
        const count = game.players[seat].count;
        if (count === hand.childElementCount) return;
        hand.style.setProperty('--cards', count);
        hand.setAttribute('aria-label', lang.online.cards + ': ' + count);
        while (hand.childElementCount > count) hand.lastElementChild.remove();
        while (hand.childElementCount < count) hand.append(h('div', 'tile back'));
        return;
      }
      const tiles = handEls(game, seat, st);
      const changedCount = tiles.length !== hand.childElementCount;
      if (changedCount) hand.style.setProperty('--cards', tiles.length);
      if (changedCount || tiles.some((t, i) => t !== hand.children[i])) {
        hand.replaceChildren(...tiles);
      }
    });
    tileEls.forEach((t, id) => { if (!t.isConnected) tileEls.delete(id); });
  }

  function renderSlots(game) {
    slots.forEach((slot, i) => {
      const entry = game.played[i];
      const cur = slot.querySelector('.sc');
      const who = slot.querySelector('.who');
      if (!entry) {
        if (cur) cur.remove();
        if (who) who.textContent = '';
        slot.classList.remove('o0', 'o1');
        return;
      }
      if (cur && Number(cur.dataset.id) === entry.card.id) return;
      if (cur) cur.remove();
      const c = staticCard(lang, entry.card);
      c.classList.add('sc');
      if (duel) c.classList.add('s' + entry.player);
      c.dataset.id = String(entry.card.id);
      c.style.setProperty('--rot', TILTS[entry.card.id % TILTS.length] + 'deg');
      slot.classList.remove('o0', 'o1');
      if (duel) slot.classList.add('o' + entry.player);
      slot.append(c);
      if (who) who.textContent = String(entry.player + 1);
    });
  }

  // Shrink a long prompt to the largest whole-pixel size that fits its box.
  // Both duel prompts have the same box, so the first one is measured.
  const theme = themeEls[0];
  function fitTheme() {
    themeEls.forEach(t => { t.style.fontSize = ''; });
    if (!theme.clientHeight || theme.scrollHeight <= theme.clientHeight + 1) return;
    let low = 14;
    let high = Math.floor(parseFloat(getComputedStyle(theme).fontSize));
    while (low < high) {
      const size = Math.ceil((low + high) / 2);
      theme.style.fontSize = size + 'px';
      if (theme.scrollHeight > theme.clientHeight + 1) high = size - 1;
      else low = size;
    }
    themeEls.forEach(t => { t.style.fontSize = low + 'px'; });
  }
  // The box changes on rotation, when a hand wraps and when the table is shown.
  const observer = new ResizeObserver(fitTheme);
  observer.observe(theme);

  function renderTheme(game, enter) {
    if (theme.textContent !== game.theme) {
      themeEls.forEach(t => { t.textContent = game.theme || ''; });
      fitTheme();
    }
    if (!enter) return;
    themeEls.forEach((t, i) => {
      const dir = duel && i === 1 ? '0 -12px' : '0 12px';
      anim(t, [{ opacity: 0, translate: dir }, { opacity: 1, translate: '0 0' }], { duration: THEME_MS, easing: 'ease-out' });
    });
  }

  function renderBars(game, st) {
    // A new play must immediately expose the full challenge window.
    if (st.owner >= 0) {
      for (const bar of el.querySelectorAll('.noting')) {
        bar.classList.remove('noting');
        bar.querySelector('.note').hidden = true;
      }
    }
    const open = game.phase === 'play';
    if (duel) {
      seats.forEach((u, seat) => {
        const p = game.players[seat];
        u.num.textContent = String(p.score);
        u.word.textContent = pointsWord(lang, p.score);
        u.pass.classList.toggle('on', p.pass);
        if (!u.chal) {
          u.pass.textContent = p.pass ? lang.game.pass : fill(lang.cover.round, { n: game.round });
          return;
        }
        u.pass.textContent = p.pass ? lang.game.passWaiting : lang.game.pass;
        u.pass.setAttribute('aria-pressed', p.pass ? 'true' : 'false');
        u.pass.disabled = !open || st.owner >= 0;
        u.chal.btn.hidden = !(st.owner >= 0 && seat !== st.owner);
      });
    } else {
      game.players.forEach((p, i) => { rows[i].score.textContent = points(lang, p.score); });
      skipBtn.disabled = !open || st.owner >= 0;
      const live = st.owner >= 0 && open;
      rej.btn.classList.toggle('off', !live);
      rej.btn.disabled = !live;
    }
  }

  // The rejection message: on the owner's bar in a duel, in the bottom bar in a party.
  function noteRejection(seat) {
    const bar = duel ? seats[seat].bar : bottomEl;
    const note = duel ? seats[seat].note : partyNote;
    const key = duel ? seat : 0;
    note.textContent = lang.game.rejected;
    note.hidden = false;
    bar.classList.add('noting');
    clearTimeout(noteTimers[key]);
    noteTimers[key] = setTimeout(() => {
      note.hidden = true;
      bar.classList.remove('noting');
    }, NOTE_MS);
  }

  // A rejection appends the returned card and then the penalty, even for a hidden hand.
  function update(game, st, opts) {
    opts = opts || {};
    renderTheme(game, opts.theme);
    renderHands(game, st);
    renderSlots(game);
    renderBars(game, st);
    if (opts.fly) {
      const target = slots[game.played.length - 1]?.querySelector('.sc');
      if (target) flip(target, opts.fly, FLY_MS);
    }
    if (opts.returned != null) {
      noteRejection(opts.returned);
      const penalty = (duel ? seats : rows)[opts.returned].hand.lastElementChild;
      if (opts.back) flip(penalty.previousElementSibling, opts.back, FLY_MS);
      anim(penalty, [{ scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1 }],
        { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.3)', delay: 120, fill: 'backwards' });
    }
  }

  // ---------- Countdown ----------
  // The countdown drains the reject button; it runs even with reduced motion.
  function rejectFor(owner) {
    return duel ? seats[1 - owner].chal : rej;
  }
  const api = {
    update,
    resetTiles: () => tileEls.clear(),
    tileRect(id, remote = false) {
      const t = remote ? seats[1].hand.lastElementChild : tileEls.get(id);
      return t ? t.getBoundingClientRect() : null;
    },
    lastSlotRect() {
      let last = null;
      slots.forEach((s) => { const c = s.querySelector('.sc'); if (c) last = c; });
      return last ? last.getBoundingClientRect() : null;
    },
    startDrain(owner, ms, at, paused) {
      api.clearDrain();
      const target = rejectFor(owner).fill;
      if (!target.animate) return;
      drain = target.animate(
        [{ clipPath: 'inset(0 0 0 0)' }, { clipPath: 'inset(0 100% 0 0)' }],
        { duration: ms, easing: 'linear', fill: 'forwards' });
      drain.currentTime = at;
      if (paused) drain.pause();
    },
    pauseDrain() { if (drain) drain.pause(); },
    playDrain() { if (drain) drain.play(); },
    clearDrain() {
      if (drain) { drain.cancel(); drain = null; }
    },
    destroy() {
      observer.disconnect();
      api.clearDrain();
      noteTimers.forEach((t) => clearTimeout(t));
      root.replaceChildren();
    },
  };
  return api;
}
