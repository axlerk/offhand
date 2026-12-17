// Interface texts in Spanish. See ru.js for what each group is for.
export default {
  id: 'es',
  name: 'Español',
  title: 'Al vuelo',

  points: ['punto', 'puntos', 'puntos'],
  plural(n) {
    return n === 1 ? 0 : 1;
  },

  cover: {
    saved: 'hay una partida guardada',
    round: 'Ronda {n}',
    replace: '¿Empezar otra partida? Se perderá la partida guardada de esta baraja.',
    invalid: 'No se pudo abrir la partida guardada.',
    lead: 'Un tema para todos, letras distintas para cada uno. ¿Se te ocurre una palabra con una de las tuyas? Toca la letra y dila en voz alta.',
    resume: 'Seguir la partida',
    duel: 'Dos jugadores',
    duelHint: 'El teléfono queda entre los dos',
    party: 'En grupo',
    partyHint: 'De dos a siete, todos del mismo lado',
    rules: 'Cómo se juega',
    install: 'Para jugar a pantalla completa, pon el juego en la pantalla de inicio: toca «Compartir» y elige la opción de la pantalla de inicio.',
  },

  setup: {
    title: '¿Cuántos jugadores?',
    fewer: 'Menos',
    more: 'Más',
    start: 'Empezar',
    back: 'Atrás',
  },

  game: {
    player: 'Jugador {n}',
    pass: 'Sin ideas',
    passWaiting: 'Falta el rival',
    skip: 'Cambiar de tema',
    reject: 'No vale',
    rejected: 'No vale. La letra vuelve, y con ella otra más',
    menu: 'Menú',
  },

  menu: {
    leave: 'Guardar y salir',
    stale: 'Otra pestaña modificó la partida. Aquí podrás seguir jugando sin guardar.',
    unavailable: 'No se pudo guardar la partida en este dispositivo.',
    leaveAnyway: '¿Salir sin guardar los últimos cambios?',
    resume: 'Seguir',
    rules: 'Cómo se juega',
    quit: 'Terminar la partida',
    quitQuestion: '¿Terminar la partida? El marcador se perderá.',
    quitYes: 'Terminar',
    quitNo: 'Seguir jugando',
  },

  rules: {
    title: 'Cómo se juega',
    text: [
      'En el centro hay un tema. Cada uno tiene cinco letras.',
      'Piensa una palabra del tema que empiece por una de tus letras, toca esa letra y di la palabra enseguida.',
      'Puedes responder varias veces seguidas. Antes de jugar, acuerden si se permiten nombres propios y respuestas repetidas.',
      'Para rechazar una respuesta, toca «No vale» en cuatro segundos. Al jugar otra letra se acepta de inmediato la respuesta anterior, aunque juegue la misma persona.',
      'Si se rechaza la respuesta, la letra vuelve a la mano del jugador junto con una letra más.',
      'El tema cambia tras tres respuestas aceptadas. Para cambiarlo antes, en un duelo los dos deben tocar «Sin ideas». En grupo, toquen «Cambiar de tema».',
      'Gana la ronda quien se queda primero sin letras. Los demás suman los puntos de las letras que les quedan: cuanto más fácil es la letra, más puntos tiene.',
      'La partida termina cuando alguien alcanza o supera los 40 puntos. Gana quien tenga menos puntos. Si hay empate en el mínimo, se comparte la victoria.',
    ],
    close: 'Entendido',
  },

  round: {
    won: 'La ronda es tuya',
    wonHint: 'Te quedaste sin letras',
    left: 'Te quedaron letras',
    total: 'Total: tú {a}, tu rival {b}',
    partyWon: 'La ronda es del jugador {n}',
    partyTotal: 'total: {n}',
    next: 'Seguir',
  },

  end: {
    win: 'Victoria',
    loss: 'Derrota',
    draw: 'Empate',
    versus: '{a} a {b}',
    partyWin: 'Gana el jugador {n}',
    partyDraw: 'Ganan los jugadores {list}',
    again: 'Jugar otra vez',
    home: 'Al inicio',
  },
};
