# Audit

## Shared online duel table, 2026-12-17

- Online and local play use the same table, card flights, challenge animation and
  rejection feedback. Only the opponent's hand size is sent. Both clients map
  their own seat to the bottom of the table.
- The browser suite checks the host and guest perspectives, card backs, both
  directions of play and rejection, typed drafts, opponent passes and the
  identity of the hand after closing the pause menu.
- Checked two Chrome profiles against a local Worker in Russian, Spanish and
  English. Tested an incoming reply during typing, a simulated 180px keyboard
  viewport, a full spoken round and the next deal. Also checked rejection on
  a shared device in duel and group modes. Physical iOS keyboards remain untested.

## Responsive sizing, 2026-12-17

- Local play, dialogs and online play share a fluid root font size capped at
  145%. Only the hand count comes from game state for card sizing. A resize
  observer fits long prompts when the prompt or its available space changes.
- Compared 13 states before and after in Chrome at nine viewport sizes from
  320 × 568 to 1180 × 820. Narrow action buttons now fit at 320px. On wider
  covers the logo extends beyond the button column and remains on screen.
- Rotated active duels and seven-player games, including penalty hands.
  Checked a long Russian prompt at 568 × 320. The browser checks in
  `test/layout.html` replace the deleted tests for JavaScript stage scaling.
- Used two local clients with Russian, English and Spanish UI to check the
  lobby, match, draft and menu, including a simulated short keyboard viewport.
  Physical iPad text sharpness and WebKit keyboard behavior remain unverified.
- Follow-up clean-up: one landscape block instead of four, one short-board
  breakpoint instead of 740/739 px, one compact cover for small portrait and
  short landscape windows, board sizes in container units instead of `dvh`/`vw`.
  The wordmark now fits its own column, so it no longer passes the buttons.
  `npm run test:layout` runs `test/layout.html` in headless Chrome: it passed,
  and of 100 screenshots (10 states, five sizes, Russian and English) 77 were
  byte-identical before and after; the 23 that changed were the cover wordmark,
  duel prompts and hands (container instead of viewport units) and group slots
  in landscape. Online play was not rechecked: it needs the Worker.

## Landscape layouts, 2026-12-17

- The manifest allows either orientation. The stage now follows the viewport axes.
  Only the far player's hand, theme and results turn 180 degrees. The group layout
  places the prompt and played cards to the left of the player rows.
- Checked 13 local states in Chrome, including 568 × 320, 667 × 375, 844 × 390,
  852 × 393, 900 × 700, 1024 × 768 and 1180 × 820. A first pass cut off the
  seventh player. Fixed the grid tracks and rechecked the last row. Portrait
  geometry at 393 × 852 and 440 × 956 matched the previous measurements.
- Resized active duel and seven-player tables through both orientations with
  regular and penalty hands. Checked the theme, letters and restored card sizes.
  Also exercised long prompts with simulated side and bottom insets.
- Tested online play in two Chrome profiles in Russian, Spanish and English.
  Rotated with a draft open and checked the compact layout with a simulated
  180-pixel visible viewport. Real iOS keyboard behaviour, installed app
  rotation and physical device safe areas still need device testing.

## Adaptive tablet sizing, 2026-12-17

- The interface grows up to 45% when the short side exceeds 480 CSS pixels and the
  long side exceeds 810. The shared board keeps its portrait coordinates in either
  orientation. Card flights convert screen distances back to board coordinates.
- Compared 13 local states before and after in Chrome at 393 × 852, 440 × 956 and
  852 × 393. Visible element bounds matched. Also checked 600 × 980, 700 × 810,
  768 × 1024, 820 × 1180, 1024 × 1366 and 1180 × 820. The Russian cover wordmark
  extends past the panel on wide screens but stays within the viewport.
- At 820 × 1180, duel cards measured about 125 × 158 CSS pixels. Party cards
  measured 111 × 139 with three players and 80 × 101 with seven. Online cards
  measured 119 pixels wide. Checked the online lobby, hands, typed draft and
  pause menu in Russian, English and Spanish in two isolated browser profiles.
- Local build passed 42 tests. Physical iPad checks for standalone safe areas,
  text sharpness, the software keyboard and touch interactions remain outstanding.

## Online duel review, 2026-12-17

### Access, data and lifecycle

- Tested the local Wrangler endpoint. An ordinary GET to `/online` returned 426. A WebSocket
  upgrade with a foreign Origin returned 403. Origin checks protect browser callers only.
  A non-browser client can set its own Origin. The public lobby has no authentication or
  per-IP rate limit. Two people can still occupy it deliberately.
- Reviewed socket parsing, move ownership and output. The server limits messages to 4096
  UTF-16 code units, accepts text answers up to 64 and sends a separate view to each player.
  The UI inserts words as text. A seat token in localStorage grants access to that seat.
  The server retains random tokens, hands, scores and current-theme words for resumption.
- When both players disconnect, the table is archived for 24 hours under both tokens.
  The next pair gets a fresh table. A single connected player can still wait for their partner.
  The original pair can return in either order. Quitting deletes the active table.
- The join digest covers the protocol revision and the public decks. Old clients without
  a version receive the legacy game-ended code to stop automatic retries. Reopen the app
  to get the new client. New clients receive an update prompt on a digest mismatch.
- Both Argentina clients send a layout and prompt digest after local decryption.
  The server checks a pinned digest. This is a consistency check, not proof of a password.
  The layout is held with the game. The previously published commit `a540f97` exposed
  the old distribution. Removing a commit from main does not guarantee that copies or
  direct links disappear. Prompt text and the password are excluded from the protocol.
- The runtime handles heartbeat replies. A durable alarm settles challenges, detects missed
  heartbeats and cleans up saves. The socket attachments retain pause and unlock state.
  Production duration and alarm latency remain unmeasured. See Cloudflare's
  [pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and
  [hibernation guidance](https://developers.cloudflare.com/durable-objects/best-practices/websockets/).

### Build and browser checks

- Local `npm run build:ci` passed 40 tests. Room tests use simulated sockets, storage and
  time for admission, replacement, pause, reconstruction, challenge deadlines, quit,
  release, expiry, reverse-order recovery and invalid private layouts.
- Reproduced a race in which settling a challenge closed a one-second-old connection
  awaiting its join message. The regression test reconstructs the room, completes the
  join and checks that an unauthenticated ping cannot extend the 60-second join deadline.
- Initial HTML, CSS and 21 JavaScript files in `dist/` total 145,884 bytes,
  or 49,151 bytes gzipped separately at level 9 with Node zlib. This excludes icons,
  manifest, service worker and the encrypted deck. These are asset sizes, not network timings.
- Checked 30 Chrome viewport captures across Russian, Spanish and English at 320 × 568
  and 393 × 852. Each run covered the cover, host lobby, table, typed draft during a
  challenge and pause menu. Automated bounds checks found no overflow in the sampled
  controls. Visual review of the small-screen lobbies and drafts showed five cards in
  one row and enough room for the challenge and send buttons. The Russian score label
  uses the informal singular. These samples used short answers and no virtual keyboard.
- Exercised text entry and rejection, pause, return, spoken play, both private unlocks
  and denial of a third profile in local Chrome with 393 × 852 and 820 × 1180 viewports.
  A stale visible theme initially masked an incomplete socket close. After fixing the
  close handshake the test observed a new join and both clients received game end.
- No physical two-phone test was performed. Still to verify on iOS are keyboard and safe
  area behaviour, audible volume, background recovery and the installed app update path.

## Per-deck saves and background updates, 2026-12-16

The current build uses localStorage key `offhand.deck.v2.<deck id>` for each game and its
theme history. The legacy `offhand.v1` entry stays in place until the corresponding deck
is saved successfully. The Argentina deck requires a password to resume. Every deck stores
its themes as indices. The service worker caches the encrypted file for offline play.

Run `npm run build:ci` to check the game logic, save migration, stale writes and theme cycles.
The local run passed all 27 tests (Node 26.14.0). The TSV comparison skips in a checkout
without private files.

### Code review, 2026-12-16

- **Reworded themes.** The open decks stored theme text, so a reworded theme made the saved
  game unreadable: on the Russian deck, with one theme changed, `openSlot` returned
  `saved = null` while the history survived, and a new game then replaced the save without
  asking. Every deck now stores indices; saves written with text still open. Two tests cover it.
- **Wake lock.** Restoring a game on its result screen calls `show()` twice in a row, and each
  call requested a wake lock before the first answered; the first sentinel was never released.
  Found by reading `app.js`, not reproduced on a device. `wake()` now makes one request at a time
  and releases a lock that arrives after the table is left.
- **Corrections to the sections below.** `locked.js` builds the password dialog with
  `innerHTML` from a constant string; no stored or user text reaches it. Two `aria-live`
  regions exist: the theme (changes with the theme) and the player count on the setup screen.
- **First load** before online play, measured on `dist/`: 20 files (HTML, CSS, 18 modules), 113 593 bytes raw,
  37 374 bytes with gzip level 9. Not in that number: the encrypted deck (8 488 bytes,
  precached by the worker and fetched when the deck is opened) and the icons (four PNGs,
  10 898 bytes, and a 721-byte SVG).
- **Not checked**: the password dialog under touch. Cover buttons act on `pointerdown` and the
  dialog listens for `click`, so the same tap may reach the dialog; it also sits outside the
  rotated stage in landscape.

### Browser checks

Tested in an isolated Chrome profile with the built files served locally.

- Played a Spanish duel, saved and exited, played in Russian, then resumed both games.
  Compared saved hands, scores, themes and pending answers before and after the switch.
- Checked immediate challenges after a penalty in both modes, cancelled a replacement,
  restored round two after reload and ended one game without clearing the other saves.
- Unlocked and resumed Argentina independently. Registered the built worker manually on
  localhost, switched Chrome offline, reloaded and reopened the protected game.
- Checked the cover at 320×568, 375×667, 393×793 and 820×1180 with saved games.
  Both ends of the rules were reachable in all three languages at 320×568.
- Measured card animation start positions on both sides at 844×390 and 390×844.
  They matched the source card centres within one CSS pixel, including returned cards.

These checks emulate viewport sizes. Native iOS gestures, simultaneous touches and wake
lock behaviour still need device testing. The user verified the background on iPad in both
orientations before this update.

## Initial deployment checks (historical)

Checked on 2026-12-16, before the first deploy. Local checks ran in headless Chrome (the one installed on the
Mac) over CDP with a device-metrics override, pages served from `app/` on `localhost`.

### Security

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
- **Secrets**: none in the repository; the online duel uses a Cloudflare Durable Object. See the README for online storage and access.

### Speed

- **First load** before online play, measured on `dist/`: 19 files (HTML, CSS, 17 modules), 99 906 bytes raw, 32 456 bytes with
  `gzip -9`. Icons load separately (four PNGs, 10 898 bytes in total). With one language it was 15 files,
  79 348 / 25 606 bytes; the three decks and three text files are loaded together so that a language switch
  works offline.
- **Main interaction** at its largest input: seven players, one of them holding nine letters, and the same for
  a duel hand of nine. A move redraws one hand and one slot; no number was taken because nothing in it scales
  beyond these sizes.

### Rendering

- **Phone width**: 33 frames at 375x667 and 390x844 in Russian, Spanish and English (cover, setup, rules, menu,
  both boards mid-round, round and game results). `scrollWidth` equals `innerWidth` in all of them. Frames were
  looked at one by one: no clipped or overlapping text. At seven players a nine-letter hand overlaps its tiles
  slightly, by design.
- **Light and dark**: the game has one look, a dark chalkboard, in both system themes.
- **Keyboard focus**: `:focus-visible` draws a 2 px outline on every control; buttons also answer a keyboard
  click. No `aria-live` regions.
- **Motion**: decorative animation is skipped under `prefers-reduced-motion` (in code; not looked at).

### Behaviour

Scripted with real pointer events: a duel (play, refuse, three answers lock the tiles and change the theme, both
passes change the theme, reload inside the refusal window, menu, quit) and a four-player group round; language
switch on the cover (Russian to Spanish to English, stored and applied); "Play again" after a duel deals five
letters a side; "Home" after a group game opens the cover. No console errors. `npm test`: 14 tests.

### Not checked

A real iPhone: safe-area insets, the Home Screen install, the wake lock, two people touching at once.

### Live

`curl -I https://offhand.onegoodman.studio/` after the first deploy (2026-12-16): HTTP 200 with
`content-security-policy` (as in `app/_headers`), `strict-transport-security: max-age=31536000`,
`x-content-type-options: nosniff`, `referrer-policy: no-referrer`, `x-frame-options: DENY`,
`cross-origin-opener-policy` and `cross-origin-resource-policy: same-origin`, `permissions-policy`,
`cache-control: no-cache`. `/js/app.js`, `/sw.js`, `/manifest.webmanifest`, `/icons/icon-180.png` answer 200
with the right content types; `/_headers` answers 404. Not checked on the live site yet: the service worker
installing and the game opening offline.
