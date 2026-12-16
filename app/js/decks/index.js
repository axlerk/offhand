// Every deck the game offers. To add one: put its file next to this one and
// add it to the list. `npm test` checks each deck in the list.
import ru from './ru.js';
import es from './es.js';
import en from './en.js';

export const decks = [ru, es, en];

export function deckById(id) {
  return decks.find((deck) => deck.id === id) || decks[0];
}
