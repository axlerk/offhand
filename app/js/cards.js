// Letter cards: cardboard, letter in the vowel or consonant colour, weight as dots.
import { h } from './dom.js';
import { points } from './i18n/index.js';

const VOWELS = /[аеёиоуыэюяaeiou]/i;

export function isVowel(deck, ch) {
  const entry = deck && deck.letters.find((l) => l.letter === ch);
  return entry ? !!entry.vowel : VOWELS.test(ch);
}

export function cardLabel(lang, card) {
  return card.letter + ', ' + points(lang, card.weight);
}

export function fillCard(lang, el, card) {
  el.classList.add(card.vowel ? 'v' : 'c');
  const dots = h('span', 'dots');
  dots.setAttribute('aria-hidden', 'true');
  for (let k = 0; k < card.weight; k++) dots.appendChild(h('i'));
  el.append(h('span', 'ch', card.letter), dots);
  el.setAttribute('aria-label', cardLabel(lang, card));
  return el;
}

export function staticCard(lang, card) {
  const el = h('div', 'tile');
  el.setAttribute('role', 'img');
  return fillCard(lang, el, card);
}

// A plain letter card (cover title): no weight.
export function letterCard(ch, vowel) {
  const el = h('div', 'tile ' + (vowel ? 'v' : 'c'));
  el.setAttribute('aria-hidden', 'true');
  el.append(h('span', 'ch', ch));
  return el;
}
