# Audit

Checked on 2026-12-16, before the first deploy. Local checks ran in headless Chrome (the one installed on the
Mac) over CDP with a device-metrics override, pages served from `app/` on `localhost`.

## Security

- **DOM**: every string reaches the page through `textContent` or an attribute setter. No `innerHTML`, `eval`,
  inline script, inline style or `style=` attribute (grep over `app/`), so the CSP needs no hashes.
- **Stored state**: the saved game (`localStorage`, key `offhand.v1`) is rebuilt through `createGame`, which checks
  every field against the deck and returns `null` on any mismatch; a bad entry is deleted. The chosen language
  (`offhand.lang`) is used only if it matches a listed language. Tests cover damaged snapshots.
- **URL parameters**: `?seed` and `?state` are read only on `localhost` / `127.0.0.1`.
- **Third parties**: none in the code. System fonts, no analytics script of its own. The zone adds Cloudflare Web
  Analytics, which is why the CSP allows `static.cloudflareinsights.com`.
- **Headers** (`app/_headers`): CSP with `default-src 'none'`, HSTS, `nosniff`, `Referrer-Policy: no-referrer`,
  `Permissions-Policy`, COOP and CORP `same-origin`, `X-Frame-Options: DENY`. Live values: see "Live" below.
- **Secrets**: none in the repository; the game has no backend.

## Speed

- **First load**, measured on `dist/`: 19 files (HTML, CSS, 17 modules), 99 906 bytes raw, 32 456 bytes with
  `gzip -9`. Icons load separately (four PNGs, 10 898 bytes in total). With one language it was 15 files,
  79 348 / 25 606 bytes; the three decks and three text files are loaded together so that a language switch
  works offline.
- **Main interaction** at its largest input: seven players, one of them holding nine letters, and the same for
  a duel hand of nine. A move redraws one hand and one slot; no number was taken because nothing in it scales
  beyond these sizes.

## Rendering

- **Phone width**: 33 frames at 375x667 and 390x844 in Russian, Spanish and English (cover, setup, rules, menu,
  both boards mid-round, round and game results). `scrollWidth` equals `innerWidth` in all of them. Frames were
  looked at one by one: no clipped or overlapping text. At seven players a nine-letter hand overlaps its tiles
  slightly, by design.
- **Light and dark**: the game has one look, a dark chalkboard, in both system themes.
- **Keyboard focus**: `:focus-visible` draws a 2 px outline on every control; buttons also answer a keyboard
  click. No `aria-live` regions.
- **Motion**: decorative animation is skipped under `prefers-reduced-motion` (in code; not looked at).

## Behaviour

Scripted with real pointer events: a duel (play, refuse, three answers lock the tiles and change the theme, both
passes change the theme, reload inside the refusal window, menu, quit) and a four-player group round; language
switch on the cover (Russian to Spanish to English, stored and applied); "Play again" after a duel deals five
letters a side; "Home" after a group game opens the cover. No console errors. `npm test`: 14 tests.

## Not checked

A real iPhone: safe-area insets, the Home Screen install, the wake lock, two people touching at once.

## Live

`curl -I https://offhand.onegoodman.studio/` after the first deploy (2026-12-16): HTTP 200 with
`content-security-policy` (as in `app/_headers`), `strict-transport-security: max-age=31536000`,
`x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `x-frame-options: DENY`,
`cross-origin-opener-policy` and `cross-origin-resource-policy: same-origin`, `permissions-policy`,
`cache-control: no-cache`. `/js/app.js`, `/sw.js`, `/manifest.webmanifest`, `/icons/icon-180.png` answer 200
with the right content types; `/_headers` answers 404. Not checked on the live site yet: the service worker
installing and the game opening offline.
