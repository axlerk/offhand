import { menuPanel, rulesScreen } from './screens.js';
import { layout } from './protocol.js';
import { h, button } from './dom.js';
import { createTable } from './table.js';
import { WINDOW_MS } from './core.js';
import { decks } from './decks/index.js';
import { lockedId, requestDeck } from './locked.js';
import { connectHall } from './hall.js';

function stats(tag, cls, entries) {
  const row = h(tag, cls);
  entries.forEach(([label, value], i) => {
    if (i) row.append(' · ');
    const item = h('span', 'stat');
    item.append(h('span', '', label + ':'), '\u00a0', h('b', '', value));
    row.append(item);
  });
  return row;
}

function action(label, fn, cls = '') {
  const b = button('btn ' + cls, label);
  b.onclick = fn;
  return b;
}

// Resume inside the entry gesture so the first incoming move can sound on iOS.
function chime() {
  let audio;
  function resume() {
    try {
      audio ||= new AudioContext();
      audio.resume().catch(() => {});
    } catch { /* audio is optional */ }
  }
  resume();
  return {
    resume,
    close() { audio?.close().catch(() => {}); },
    play(low = false) {
      if (audio?.state !== 'running') return;
      const tone = audio.createOscillator();
      const gain = audio.createGain();
      const t = audio.currentTime;
      tone.frequency.value = low ? 392 : 587;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.035, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      tone.connect(gain).connect(audio.destination);
      tone.start(t);
      tone.stop(t + 0.2);
    },
  };
}

export function openOnline(lang, deckId, onLeave) {
  const t = lang.online;
  const sound = chime();
  const root = h('main', 'online');
  const board = h('section', 'online-board');
  const field = h('section', 'online-table');
  const answers = h('div', 'online-answers');
  answers.setAttribute('aria-live', 'polite');
  field.hidden = true;
  const form = h('form', 'online-form');
  const input = h('input');
  input.setAttribute('aria-label', t.word);
  input.maxLength = 64;
  input.autocomplete = 'off';
  input.enterKeyHint = 'send';
  const submit = button('btn', t.send);
  submit.type = 'submit';
  form.append(input, submit, action('×', clearDraft, 'quiet'));
  form.lastChild.setAttribute('aria-label', lang.setup.back);
  form.hidden = true;
  root.append(board, field, form);
  document.body.append(root);
  const viewport = window.visualViewport;
  function fit() {
    root.style.height = viewport.height + 'px';
    root.style.top = viewport.offsetTop + 'px';
  }
  if (viewport) {
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
  }

  let state, unlocked, draft, table, menu = false;
  const enabled = { voice: true, text: false };
  for (const mode of Object.keys(enabled)) {
    try {
      const saved = localStorage.getItem('offhand.sound.' + mode);
      if (saved !== null) enabled[mode] = saved === 'true';
    } catch { /* keep defaults */ }
  }

  function hideTable() {
    table?.clearDrain();
    field.hidden = true;
    board.hidden = false;
  }

  function leave() {
    hall.close();
    sound.close();
    table?.destroy();
    viewport?.removeEventListener('resize', fit);
    viewport?.removeEventListener('scroll', fit);
    root.remove();
    onLeave();
  }

  function clearDraft() {
    draft = null;
    form.hidden = true;
    input.value = '';
  }

  function status(reason) {
    hideTable();
    form.hidden = true;
    board.replaceChildren(h('p', 'lead', t[reason]));
    if (reason === 'update') navigator.serviceWorker?.getRegistration().then(r => r?.update()).catch(() => {});
    if (reason === 'full') board.append(action(t.retry, () => hall.connect()));
    board.append(action(lang.setup.back, leave, 'quiet'));
  }

  async function unlock() {
    hall.send({ type: 'unlock', layout: await layout(unlocked) });
  }

  function receive(next) {
    if (enabled[next.mode] && ((next.event === 'join' && next.connected && state && !state.connected) ||
        (next.actor !== next.seat && ['play', 'reject'].includes(next.event)))) {
      sound.play(next.event === 'reject');
    }
    const g = next.game;
    if (draft && (!g || g.phase !== 'play' || g.theme !== state.game.theme ||
        !g.hand.some(c => c.id === draft.id))) clearDraft();
    const previous = state?.game;
    state = next;
    state.until = performance.now() + (g?.remaining || 0);
    if (next.event === 'join' && menu && g) hall.send({ type: 'pause', paused: true });
    if (unlocked && next.deck === lockedId && !next.unlocked) unlock();
    render(previous);
  }

  const hall = connectHall(deckId, receive, status);
  function move(type, data = {}) {
    hall.send({ type, revision: state.game.revision, ...data });
  }
  form.onsubmit = e => {
    e.preventDefault();
    if (draft && !submit.disabled) move('play', { card: draft.id, word: input.value });
  };

  function choose(card) {
    if (state.mode === 'voice') return move('play', { card: card.id });
    if (draft?.id !== card.id) input.value = card.letter;
    draft = card;
    form.hidden = false;
    input.lang = state.deck;
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function settings() {
    const deck = h('select', 'btn');
    const mode = h('select', 'btn');
    for (const d of decks) deck.add(new Option(d.name, d.id));
    deck.add(new Option('Argentina 🔒', lockedId));
    mode.add(new Option(t.voice, 'voice'));
    mode.add(new Option(t.text, 'text'));
    deck.value = state.deck;
    mode.value = state.mode;
    for (const [control, title] of [[deck, t.deck], [mode, t.mode]]) {
      const label = h('label', 'online-option', title);
      control.disabled = state.seat !== 0;
      control.onchange = () => hall.send({ type: 'settings', deck: deck.value, mode: mode.value });
      label.append(control);
      board.append(label);
    }
  }

  function setMenu(open) {
    menu = open;
    hall.send({ type: 'pause', paused: menu });
    render();
  }

  function pausedPanel() {
    const panel = menuPanel({
      lang, hint: t.leave, quitQuestion: t.quit,
      onResume: () => setMenu(false),
      onLeave: leave,
      onQuit: () => hall.send({ type: 'quit' }),
      onRules: () => {
        const rules = rulesScreen({ lang, typed: state.mode === 'text',
          onClose: () => rules.replaceWith(panel) });
        panel.replaceWith(rules);
        board.scrollTop = 0;
      },
    });
    return panel;
  }

  function render(previous) {
    const { seat, game: g, mode, connected, ready } = state;
    form.hidden = !draft || menu || !ready;
    if (!menu && ready && g?.phase === 'play') return renderDuel(g, previous);
    if (!field.hidden) hideTable();
    if (table && g?.phase !== 'play') {
      table.destroy();
      table = null;
    }
    const top = h('div', 'online-bar');
    const toggle = action(enabled[mode] ? t.sound : t.silent, () => {
      enabled[mode] = !enabled[mode];
      try { localStorage.setItem('offhand.sound.' + mode, String(enabled[mode])); } catch {}
      if (enabled[mode]) sound.resume();
      render();
    }, 'quiet small');
    toggle.setAttribute('aria-pressed', String(enabled[mode]));
    if (menu && g) {
      // Keep rules, scroll position and confirmation intact on peer updates.
      top.classList.add('paused');
      top.append(toggle);
      const current = board.querySelector('.online-bar.paused');
      if (current) current.replaceWith(top);
      else board.replaceChildren(top, pausedPanel());
      return;
    }
    top.append(g ? action(lang.game.menu, () => setMenu(true), 'quiet small')
      : action(lang.setup.back, leave, 'quiet small'), toggle);
    board.replaceChildren(top);
    if (!g) {
      board.append(h('h2', 'title', t.title), h('p', 'lead', connected ? t.ready : t.waiting));
      settings();
    }
    if (state.deck === lockedId && !unlocked) {
      board.append(action(t.unlock, () => requestDeck(deck => {
        unlocked = deck;
        unlock();
      })));
      return;
    }
    if (connected && !ready) board.append(h('p', 'lead', state.paused ? t.pause : t.locked));
    if (!g) {
      if (seat === 0) {
        const start = action(lang.setup.start, () => hall.send({ type: 'start', deck: state.deck, mode }), 'big');
        start.disabled = !ready;
        board.append(start);
      } else board.append(h('p', 'lead', t.host));
      return;
    }
    if (!connected) board.append(h('p', 'lead', t.paused), h('p', '', t.leave));
    if (!ready) return;

    const other = 1 - seat;
    board.append(stats('div', 'online-score', [
      [t.round, g.round], [t.you, g.scores[seat]], [t.other, g.scores[other]],
    ]));
    const end = g.phase === 'gameEnd';
    const result = end ? (g.winners.length > 1 ? lang.end.draw :
      g.winners.includes(seat) ? lang.end.win : lang.end.loss) :
      g.lastRound.winner === seat ? lang.round.won : lang.round.left;
    board.append(h('h2', 'title', result),
      stats('p', 'lead', [
        [t.you, '+' + g.lastRound.points[seat]], [t.other, '+' + g.lastRound.points[other]],
      ]),
      action(end ? lang.end.again : lang.round.next, () => move('next')));
    if (end) board.append(action(lang.end.home, () => hall.send({ type: 'quit' }), 'quiet'));
  }

  // Seat zero always faces this device. The server sends only the size of
  // the other hand, so no opponent letters are needed to draw the table.
  function renderDuel(g, previous) {
    const { seat, event } = state;
    const other = 1 - seat;
    const side = player => player === -1 ? -1 : player === seat ? 0 : 1;
    const deck = unlocked?.id === state.deck ? unlocked : decks.find(d => d.id === state.deck);
    const opts = {};
    if (field.hidden) {
      board.replaceChildren();
      board.hidden = true;
      field.hidden = false;
      previous = null;
    }
    if (!table) {
      table = createTable(field, {
        mode: 'duel', lang, answers, themeLang: state.deck,
        handlers: {
          menu: () => setMenu(true),
          pass: () => move('pass'),
          reject: () => { if (performance.now() < state.until) move('reject'); },
          tile: (_, id) => choose(state.game.hand.find(card => card.id === id)),
        },
      });
    } else if (previous) {
      opts.theme = previous.theme !== g.theme;
      if (event === 'play') {
        const play = g.played.at(-1);
        opts.fly = table.tileRect(play.card.id, play.player === other);
      } else if (event === 'reject') {
        opts.back = table.lastSlotRect();
        opts.returned = side(previous.pending);
      }
    }

    const owner = side(g.pending);
    const players = [
      { hand: g.hand, score: g.scores[seat], pass: g.passes[seat] },
      { count: g.opponentCount, score: g.scores[other], pass: g.passes[other] },
    ];
    const played = g.played.map(p => ({ ...p, player: side(p.player) }));
    table.update({ phase: g.phase, round: g.round, theme: deck.themes[g.theme], players, played },
      { owner, locked: g.locked }, opts);
    if (owner === 1) table.startDrain(owner, WINDOW_MS, WINDOW_MS - g.remaining, false);
    else table.clearDrain();

    const words = state.mode === 'text' ? played : [];
    const error = event === 'invalid' ? (draft ? t.error : t.stale) : '';
    if (error) {
      answers.replaceChildren(h('small', '', error));
    } else if (!previous || answers.childElementCount !== words.length || answers.firstElementChild?.matches('small')) {
      answers.replaceChildren(...words.map(play => {
        const row = h('div');
        row.append(h('small', '', play.player ? t.other : t.you), h('strong', '', play.word));
        return row;
      }));
    }
    submit.disabled = g.locked;
  }
}
