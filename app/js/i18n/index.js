// Interface languages. To add one: copy ru.js, translate it and add it here.
// A language and the deck with the same id go together: choosing a language
// on the cover also chooses the deck people play with.
import ru from './ru.js';
import es from './es.js';
import en from './en.js';

export const languages = [ru, es, en];
const FALLBACK = 'en';

// Picks the interface language: the one chosen on the cover if there is one,
// otherwise the first match in the browser's list of preferred languages.
export function pickLanguage(preferred, chosen) {
  const stored = languages.find((language) => language.id === chosen);
  if (stored) return stored;
  for (const tag of preferred || []) {
    const base = String(tag).toLowerCase().split('-')[0];
    const match = languages.find((language) => language.id === base);
    if (match) return match;
  }
  return languages.find((language) => language.id === FALLBACK) || languages[0];
}

export function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
}

// "12 очков": the number with the right form of the word.
export function points(language, n) {
  return n + ' ' + language.points[language.plural(n)];
}
