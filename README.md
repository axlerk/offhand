# Offhand

A word game for one phone: <https://offhand.onegoodman.studio>. A theme sits in the middle, every player holds
five letters; think of a word on the theme that starts with one of your letters, tap the letter and say the word.
The others can refuse it. First with no letters wins the round, the rest score the dots on what they still hold;
the game runs to 40 and the lowest score wins.

Two ways to sit: two players with the phone flat between them (the far side is drawn upside down), or a group of
two to seven looking from one side. Russian, Spanish and English, chosen on the cover. It installs to the iPhone
Home Screen and then works offline.

## Stack

Static files, vanilla JavaScript (ES modules) and CSS, system fonts. No framework, no dependencies, no backend:
the whole game is state on one device, the first load is about 32 KB compressed, and there is nothing to keep
updated. The game is saved in `localStorage` after every move and checked field by field when it is read back.
Use Save and exit in the game menu, then choose another language on the cover. Each deck keeps one
saved game shared by both modes. Select that deck again to resume. Argentina has its own save and
requires the password each time. Ending a game clears only the selected deck's game.
Each deck keeps its own shuffled theme order and position on the device across games and modes.
Even skipped themes count as seen. After a full pass, the last 20% of themes move into the second half
of the next shuffle. History stores indices only and resets if the deck size changes or site data is cleared.
A service worker caches every file for offline play; `scripts/build.js` copies `app/` to `dist/` and stamps the
worker with a content hash, so a changed file means a new cache.

```
app/js/core.js      rules of the game, no DOM; covered by test/core.test.js
app/js/decks/       one file per language of play: letter cards and themes
app/js/i18n/        one file per interface language
app/js/app.js       controller; table.js and screens.js draw, store.js saves
```

```bash
npm test
```

```bash
npm run build
```

To look at it locally, serve `app/` with any static server on `localhost`. There `?state=<name>` opens a review
state (`app/js/debug.js` lists them) and `?seed=<n>` fixes the shuffle; neither works on another host.

## Adding a language

A language is two files with the same `id`, and choosing it on the cover selects both.

1. `app/js/decks/<id>.js`: the letter cards (`letter`, `weight` 1 to 3, `count`, `vowel`) and the themes, 60
   characters at most. The easier a letter is to start a word with, the higher its weight and count. Add the file
   to `app/js/decks/index.js`.
2. `app/js/i18n/<id>.js`: copy `en.js`, translate it, add it to `app/js/i18n/index.js`.
3. `npm test` checks every listed deck and that every language has the same keys and a deck.

Themes are written for each language from its own everyday life, not translated from another deck.

## Deployment

A push to `main` deploys: Cloudflare Workers Builds is connected to this repository (build `npm run build:ci`,
deploy `npx wrangler deploy`, preview builds off). A failing test stops the build and production keeps the
previous version. By hand: `npm run deploy`. The Worker serves `dist/` as static assets on the custom domain only
(`wrangler.toml`); response headers, including the CSP, come from `app/_headers`.

Measurements and checks are recorded in [docs/audit.md](docs/audit.md).

## Argentine Spanish deck

Select Español and toggle Argentina 🔒 on the cover. Starting or restoring this deck requires
the password. The offline cache contains the encrypted file. Saves use theme indices, so keep
the theme order stable when updating the deck. Anyone can download the ciphertext and try
passwords offline. Use a long random password and keep a separate backup.

The local directory `private/` is ignored by Git. It holds the original TSV, converted
`es-ar.js` module and `password.txt`. Run `node scripts/pack-deck.js` after editing the
module or changing the password, then `npm run build:ci`. Only the encrypted
`app/js/decks/es-ar.bin` is needed for a normal build. Serve only app/ or dist/.
