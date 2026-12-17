// The game board: two seats facing each other (duel) or a column of players
// (party). It only draws; the rules live in core.js and the timing in app.js.
import { h, bind, anim, button } from './dom.js';
import { uiScale } from './stage.js';
import { fillCard, staticCard } from './cards.js';
import { fill, points } from './i18n/index.js';

const FLY_MS = 250;
const THEME_MS = 450;
const NOTE_MS = 2500;
const TILTS = [-3, -1.5, 2, 3, -2, 1];
const RATIO = 78 / 62; // card height to width

function center(r) {
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
}

// A card flies from where it was: transform properties are animated by their
// individual names so they do not fight the card's own tilt.
function flip(el, fromRect, ms) {
  const a = center(fromRect);
  const b = center(el.getBoundingClientRect());
  if (!b.w) return;
  // Rectangles use screen axes. Translate in the destination parent's
  // axes, undoing the stage scale and the far player's half turn.
  const scale = uiScale();
  let x = (a.x - b.x) / scale;
  let y = (a.y - b.y) / scale;
  if (el.closest('.seat.s1')) [x, y] = [-x, -y];
  anim(el, [
    { translate: x + 'px ' + y + 'px', scale: a.w / b.w },
    { translate: '0 0', scale: 1 },
  ], { duration: ms, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

function pointsWord(lang, n) {
  return points(lang, n).slice(String(n).length + 1);
}

// o: { mode: 'duel' | 'party', count, lang, handlers }
export function createTable(root, o) {
  const lang = o.lang;
  const duel = o.mode === 'duel';
  const count = o.count;
  const hd = o.handlers;
  const tileEls = new Map(); // card id -> tile button
  const noteTimers = [];
  let lastGame = null;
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
  let partyTheme = null;
  let rowsEl = null;
  let skipBtn = null;
  let rej = null;
  let partyBar = null;
  let partyNote = null;
  let bottomEl = null;

  if (duel) {
    const shelf = h('div', 'shelf');
    const seatEls = [0, 1].map((seat) => {
      const sec = h('section', 'seat s' + seat);
      sec.setAttribute('aria-label', fill(lang.game.player, { n: seat + 1 }));
      const bar = h('div', 'bar');
      const main = h('div', 'barmain');
      const score = h('div', 'score');
      const num = h('span', 'num');
      const word = h('span', 'word');
      score.append(num, word);
      const acts = h('div', 'acts');
      const chal = rejectButton(() => hd.reject(seat));
      chal.btn.hidden = true;
      const pass = button('btn pass', lang.game.pass);
      pass.setAttribute('aria-pressed', 'false');
      bind(pass, () => hd.pass(seat));
      acts.append(chal.btn, pass);
      main.append(score, acts);
      const note = h('div', 'note');
      note.hidden = true;
      bar.append(main, note);
      const hand = h('div', 'hand');
      sec.append(bar, hand);
      seats[seat] = { sec, bar, hand, num, word, chal, pass, note };
      return sec;
    });
    const th1 = h('div', 'theme s1');
    const th0 = h('div', 'theme s0');
    themeEls = [th0, th1];
    shelf.append(menuButton());
    slots = slotsInto(shelf);
    el.append(seatEls[1], th1, shelf, th0, seatEls[0]);
  } else {
    const top = h('div', 'ptop');
    partyTheme = h('div', 'ptheme');
    top.append(partyTheme, menuButton());
    themeEls = [partyTheme];
    const shelf = h('div', 'pshelf');
    slots = slotsInto(shelf);
    rowsEl = h('div', 'rows');
    rowsEl.style.gridTemplateRows = 'repeat(' + count + ', minmax(0, 1fr))';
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
  if (duel) themeEls[1].setAttribute('aria-hidden', 'true');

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
      const tiles = handEls(game, seat, st);
      if (tiles.length !== hand.childElementCount || tiles.some((t, i) => t !== hand.children[i])) {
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

  function renderTheme(game, enter) {
    if (themeEls[0].textContent !== game.theme) {
      themeEls.forEach(t => { t.textContent = game.theme || ''; });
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
        u.pass.textContent = p.pass ? lang.game.passWaiting : lang.game.pass;
        u.pass.classList.toggle('on', p.pass);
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

  // ---------- Sizing ----------
  function fitWideDuel(game) {
    // Both hands share the available height equally. Reserve space for
    // the middle shelf and two lines of text facing each player.
    const css = getComputedStyle(el);
    const height = el.clientHeight - parseFloat(css.paddingTop) - parseFloat(css.paddingBottom);
    const sw = Math.max(32, Math.min(62, height * 0.125));
    el.style.setProperty('--sw', sw + 'px');
    el.style.setProperty('--sh', sw * RATIO + 'px');
    const cap = Math.max(32, Math.min(88, (height - sw * RATIO - 128) / (2 * RATIO)));
    seats.forEach(({ hand }, seat) => {
      hand.style.maxWidth = '';
      hand.style.minHeight = '';
      const n = Math.max(5, game.players[seat].hand.length);
      const gap = n > 7 ? 3 : 6;
      hand.style.gap = gap + 'px';
      const tw = Math.max(32, Math.min(cap, (hand.clientWidth - gap * (n - 1) - 1) / n));
      hand.style.setProperty('--tw', tw + 'px');
      hand.style.setProperty('--th', tw * RATIO + 'px');
      hand.style.setProperty('--fs', tw * 0.68 + 'px');
      hand.style.setProperty('--dot', (tw < 48 ? 3 : 5) + 'px');
    });
    fitDuelText(Math.min(30, Math.max(19, height * 0.059)));
  }

  function fitDuelText(fontSize) {
    el.style.setProperty('--tfs', fontSize + 'px');
    while (themeEls.some(t => t.scrollHeight > t.clientHeight + 1) && fontSize > 14) {
      fontSize -= 1;
      el.style.setProperty('--tfs', fontSize + 'px');
    }
  }

  function fitDuel(game, wide) {
    if (wide) return fitWideDuel(game);
    const W = root.clientWidth;
    const H = root.clientHeight;
    // Larger screens can also use more of the row for cards. Reserve
    // rounding space so a fractional stage width never wraps the fifth card.
    const extra = uiScale() - 1;
    const inner = W - 24 - (extra > 0 ? 1 : 0);
    const tw1 = Math.min(72 + extra * 32, (inner - 4 * 8) / 5);
    const sw = H <= 740 ? 56 : 62;
    el.style.setProperty('--sw', sw + 'px');
    el.style.setProperty('--sh', sw * RATIO + 'px');
    const fontSize = Math.max(22, Math.min(30, H * 0.034));
    seats.forEach((u, seat) => {
      const n = game.players[seat].hand.length;
      let tw = tw1;
      let maxW = '';
      if (n > 5) {
        const per = Math.ceil(n / 2);
        tw = Math.max(44, Math.min(tw1 * 0.84, (inner - (per - 1) * 8) / per));
        if (extra > 0) tw = Math.floor(tw);
        maxW = per * tw + (per - 1) * 8 + 'px';
      }
      const th = tw * RATIO;
      u.hand.style.gap = '';
      u.hand.style.maxWidth = maxW;
      u.hand.style.setProperty('--tw', tw + 'px');
      u.hand.style.setProperty('--th', th + 'px');
      u.hand.style.setProperty('--fs', tw * 0.71 + 'px');
      u.hand.style.setProperty('--dot', (tw >= 56 ? 5 : 4) + 'px');
      u.hand.style.minHeight = tw1 * RATIO + 'px';
    });
    fitDuelText(fontSize);
  }

  function fitParty(game, wide) {
    const H = root.clientHeight;
    const maxLines = H >= 740 ? 3 : 2;
    let fs = 28;
    partyTheme.style.height = wide ? '100%' : maxLines * 28 * 1.14 + 'px';
    const sw = wide
      ? Math.min(62, H * 0.15, Math.floor((partyTheme.parentElement.clientWidth - 48) / 3))
      : count <= 4 ? (H <= 740 ? 56 : 62) : 44;
    el.style.setProperty('--sw', sw + 'px');
    el.style.setProperty('--sh', sw * RATIO + 'px');
    partyTheme.style.fontSize = fs + 'px';
    while (partyTheme.scrollHeight > partyTheme.clientHeight + 1 && fs > 14) {
      fs -= 2;
      partyTheme.style.fontSize = fs + 'px';
    }
    const rowsH = rowsEl.clientHeight;
    const rowH = rowsH / count;
    const th = Math.min(78 + (uiScale() - 1) * 40, Math.max(32, rowH - (wide && rowH < 60 ? 5 : 10)));
    const gap = 6;
    rows.forEach((r, i) => {
      const n = game.players[i].hand.length;
      const avail = r.hand.clientWidth;
      let tw = Math.max(44, th * 62 / 78);
      let ml = gap;
      if (n * tw + (n - 1) * gap > avail) tw = Math.max(34, (avail - (n - 1) * gap) / n);
      if (n > 1 && n * tw + (n - 1) * gap > avail) ml = (avail - tw) / (n - 1) - tw;
      r.hand.style.setProperty('--tw', tw + 'px');
      r.hand.style.setProperty('--th', th + 'px');
      r.hand.style.setProperty('--fs', Math.min(tw * 0.72, th * 0.56) + 'px');
      r.hand.style.setProperty('--dot', (th >= 60 ? 5 : 4) + 'px');
      r.hand.style.setProperty('--ml', ml + 'px');
    });
  }

  function fit(game) {
    const g = game || lastGame;
    if (!g || !root.clientWidth) return;
    const wide = el.closest('#stage').classList.contains('land');
    if (duel) fitDuel(g, wide); else fitParty(g, wide);
  }

  // opts: { fly: DOMRect, back: {id, rect}, pop: id, theme: bool }
  function update(game, st, opts) {
    opts = opts || {};
    lastGame = game;
    renderTheme(game, opts.theme);
    renderHands(game, st);
    renderSlots(game);
    renderBars(game, st);
    fit(game);
    // A hand can shrink from two rows to one during fit(), moving the shelf.
    if (opts.fly) {
      const target = slots[game.played.length - 1]?.querySelector('.sc');
      if (target) flip(target, opts.fly, FLY_MS);
    }
    if (opts.back) {
      const t = tileEls.get(opts.back.id);
      if (t) flip(t, opts.back.rect, FLY_MS);
    }
    if (opts.pop) {
      const t = tileEls.get(opts.pop);
      if (t) {
        anim(t, [{ scale: 0.5, opacity: 0 }, { scale: 1, opacity: 1 }],
          { duration: 260, easing: 'cubic-bezier(.2,.9,.3,1.3)', delay: 120, fill: 'backwards' });
      }
    }
  }

  // ---------- Countdown ----------
  // The countdown drains the reject button; it runs even with reduced motion.
  function rejectFor(owner) {
    return duel ? seats[1 - owner].chal : rej;
  }
  const api = {
    update,
    fit: () => fit(),
    resetTiles: () => tileEls.clear(),
    tileRect(id) {
      const t = tileEls.get(id);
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
    // The rejection message: on the owner's bar in a duel, in the bottom bar in a party.
    note(seat) {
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
    },
    destroy() {
      api.clearDrain();
      noteTimers.forEach((t) => clearTimeout(t));
      root.replaceChildren();
    },
  };
  return api;
}
