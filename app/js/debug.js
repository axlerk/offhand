// Review states, reached by driving the core. Only wired up on localhost.
import { createGame } from './core.js';

function playOut(game, seat) {
  while (game.phase === 'play' && game.players[seat].hand.length) {
    game.play(seat, game.players[seat].hand[0].id);
    game.settle();
  }
}

function fresh(api, mode, players) {
  const deck = api.decks.find((d) => d.id === api.lang.id) || api.decks[0];
  const game = createGame({ players, deck, rng: api.rng });
  api.begin(mode, players, deck, game);
  game.startRound();
  return game;
}

// A reject puts the letter back and adds one: the hand grows by one each time.
function growHand(game, seat, times) {
  for (let k = 0; k < times; k++) {
    game.play(seat, game.players[seat].hand[0].id);
    game.reject();
  }
}

function playToGameEnd(game, count) {
  let r = 0;
  while (game.phase !== 'gameEnd' && r < 60) {
    if (game.phase === 'roundEnd') game.startRound();
    playOut(game, r % 3 === 2 ? 0 : 1 + (r % (count - 1)));
    r++;
  }
}

// Two plays, the second still inside its challenge window, frozen.
function mid(api, mode, players) {
  const game = fresh(api, mode, players);
  game.play(0, game.players[0].hand[0].id);
  game.play(1, game.players[1].hand[0].id);
  api.show(null);
  api.startWindow(1, 1700, true);
  api.commit();
}

// Returns true when the name is a known state.
export function runDebugState(name, api) {
  const open = (game) => { api.show(null); api.commit(); return game; };
  switch (name) {
    case 'setup':
      api.openSetup();
      return true;
    case 'rules':
      api.openRules();
      return true;
    case 'menu':
      fresh(api, 'duel', 2);
      api.show(null);
      api.commit();
      api.openMenu();
      return true;
    case 'duel-mid':
      mid(api, 'duel', 2);
      return true;
    case 'party3-mid':
      mid(api, 'party', 3);
      return true;
    case 'party7-mid':
      mid(api, 'party', 7);
      return true;
    case 'duel-bighand': {
      const game = fresh(api, 'duel', 2);
      growHand(game, 0, 4);
      for (let k = 0; k < 3; k++) game.play(1, game.players[1].hand[0].id);
      game.settle();
      open(game);
      return true;
    }
    case 'party7-bighand': {
      const game = fresh(api, 'party', 7);
      growHand(game, 0, 4);
      open(game);
      return true;
    }
    case 'duel-roundEnd': {
      const game = fresh(api, 'duel', 2);
      playOut(game, 1);
      open(game);
      api.show('result');
      return true;
    }
    case 'duel-gameEnd': {
      const game = fresh(api, 'duel', 2);
      playToGameEnd(game, 2);
      open(game);
      api.show('result');
      return true;
    }
    case 'party-roundEnd': {
      const game = fresh(api, 'party', 4);
      playOut(game, 1);
      open(game);
      api.show('result');
      return true;
    }
    case 'party-gameEnd': {
      const game = fresh(api, 'party', 4);
      playToGameEnd(game, 4);
      open(game);
      api.show('result');
      return true;
    }
    default:
      return false;
  }
}
