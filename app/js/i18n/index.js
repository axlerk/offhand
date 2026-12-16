// Interface languages. To add one: copy ru.js, translate it and add it here.
// The first entry is the fallback.
import ru from './ru.js';

export const languages = [ru];

// Picks the interface language from the browser's list of preferred ones.
export function pickLanguage(preferred) {
  for (const tag of preferred || []) {
    const base = String(tag).toLowerCase().split('-')[0];
    const match = languages.find((language) => language.id === base);
    if (match) return match;
  }
  return languages[0];
}

export function fill(text, values) {
  return text.replace(/\{(\w+)\}/g, (whole, key) => (key in values ? String(values[key]) : whole));
}

// "12 очков": the number with the right form of the word.
export function points(language, n) {
  return n + ' ' + language.points[language.plural(n)];
}
