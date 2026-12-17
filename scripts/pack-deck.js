import { digest, layout } from '../app/js/protocol.js';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { validateDeck } from '../app/js/core.js';
import { deckKey } from '../app/js/locked.js';
import deck from '../private/es-ar.js';

const problems = validateDeck(deck);
if (problems.length) throw new Error(problems.join('\n'));
const password = readFileSync('private/password.txt', 'utf8').trim();
if (!password) throw new Error('Missing password');
const salt = randomBytes(16);
const iv = randomBytes(12);
const key = await deckKey(password, salt);
const encrypted = await crypto.subtle.encrypt(
  { name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(deck)));
writeFileSync('app/js/decks/es-ar.bin', Buffer.concat([salt, iv, Buffer.from(encrypted)]));
writeFileSync('worker/layout-hash.js',
  'export const layoutHash = ' + JSON.stringify(await digest(await layout(deck))) + ';\n');
