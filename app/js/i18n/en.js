// Interface texts in English. See ru.js for what each group is for.
export default {
  id: 'en',
  name: 'English',
  title: 'Offhand',

  points: ['point', 'points', 'points'],
  plural(n) {
    return n === 1 ? 0 : 1;
  },

  cover: {
    saved: 'saved game available',
    round: 'Round {n}',
    replace: 'Start a new game? This will replace the saved game for this deck.',
    invalid: 'Could not open this saved game.',
    lead: 'One theme, your own letters. Got a word for one of them? Tap the letter and say it out loud.',
    resume: 'Continue the game',
    duel: 'Two players',
    duelHint: 'The phone lies between you',
    party: 'A group',
    partyHint: 'Two to seven, everyone on the same side',
    rules: 'How to play',
    install: 'To play full screen, add the game to your Home Screen: Share, then Add to Home Screen.',
  },

  setup: {
    title: 'How many of you?',
    fewer: 'Fewer',
    more: 'More',
    start: 'Start',
    back: 'Back',
  },

  game: {
    player: 'Player {n}',
    pass: 'No ideas',
    passWaiting: 'Waiting for them',
    skip: 'New theme',
    reject: 'Doesn’t count',
    rejected: 'Doesn’t count. The letter is back, with one more',
    menu: 'Menu',
  },

  menu: {
    leave: 'Save and exit',
    stale: 'Another tab changed this game. Play here will continue without saving.',
    unavailable: 'Could not save this game on your device.',
    leaveAnyway: 'Leave without saving the latest changes?',
    resume: 'Resume',
    rules: 'How to play',
    quit: 'End the game',
    quitQuestion: 'End the game? The score will be lost.',
    quitYes: 'End it',
    quitNo: 'Keep playing',
  },

  rules: {
    title: 'How to play',
    text: [
      'A theme sits in the middle. Everyone holds five letters.',
      'Think of a word that fits the theme and starts with one of your letters, tap that letter and say the word right away.',
      'You can answer several times in a row. Before playing, agree on whether to allow proper names and repeated answers.',
      'To challenge an answer, tap “Doesn’t count” within four seconds. Playing another letter accepts the previous answer immediately, even if the same person plays it.',
      'If an answer is rejected, the player takes back the letter and draws one extra.',
      'The theme changes after three accepted answers. To move on sooner, both players tap “No ideas” in a duel. In a group, tap “New theme”.',
      'Whoever runs out of letters first wins the round. The rest score the dots on the letters they still hold: the easier the letter, the more dots.',
      'The game ends when someone reaches 40 points or more. The lowest score wins. Players tied for the lowest score share the win.',
    ],
    close: 'Got it',
  },

  round: {
    won: 'Your round',
    wonHint: 'All your letters are gone',
    left: 'Letters left',
    total: 'Total: you {a}, opponent {b}',
    partyWon: 'Player {n} takes the round',
    partyTotal: 'total {n}',
    next: 'Next',
  },

  end: {
    win: 'You win',
    loss: 'You lose',
    draw: 'A draw',
    versus: '{a} to {b}',
    partyWin: 'Player {n} wins',
    partyDraw: 'Players {list} win',
    again: 'Play again',
    home: 'Home',
  },
};
