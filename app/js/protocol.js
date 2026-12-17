import { decks } from './decks/index.js';

export async function digest(value) {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}

// Include the actual loaded modules, even if a service worker served an older release.
export const protocol = () => digest([2, decks]);

export async function layout(deck) {
  return { letters: deck.letters, count: deck.themes.length, version: await digest(deck.themes) };
}
