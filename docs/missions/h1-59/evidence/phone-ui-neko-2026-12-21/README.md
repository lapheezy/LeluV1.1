# Phone tabs and chat-to-Neko — 2026-12-21

Reported by Heru at 13:20 ET from the Freebuff iPhone app: tabs overlap on iPhone, a tap on a thread does not open it, and LÉLU says she opens Freebuff in Neko but nothing opens.

## What was measured at 390x844 before the fix (real browser, signed-in preview)

Home / first screen buttons (x, y, w, h):

- Chat controls `+`: 18, 672, 40x40 — under 44 px
- Send: 306, 672, 66x40 — height under 44 px
- Spatial button: 0, 377, 24x91 — width under 44 px
- Minimize Genesis: 116, 16, 34x34 — under 44 px
- Enter fullscreen: 340, 16, 34x34 — under 44 px
- Command Palette: 158, 18, 174x30 — height under 44 px
- Sign in: 276, 803, 67x25 — under 44 px
- Dismiss sign-in: 347, 803, 26x23 — under 44 px
- "Your workspace ↓" pill: 124, 570, 142x28 — height under 44 px

Chat controls sheet (opened with `+`), chips rendered in a wrapped grid with no box overlap in this sheet, but each chip was about 35-40 px tall (under 44 px):
"Chat workspace", "Chat Universe", Neural Map V1/V2/V3, "Creative objects", Raindrop, Liquid workspace, Ribbon thread, Live workspace, Chat + browser, Freestyle, Auto, Lightweight.

The browser run could not complete tap-by-tap screenshots of chat, thread open, cosmos, workspace and browser at 390x844: the cloud browser session timed out on the page. The picture saved here is the first screen with the chat controls sheet open, after the fix.

## What changed

Phone tap targets and tab rows (CSS / menu):

- `src/app/scene/genesis/home/homeComposition.css`: grouped module tabs `.hc-tabs` wrap, stay inside the screen and scroll sideways if needed; buttons are at least 44x44.
- `src/app/scene/genesis/layout/workspaceBar.css`: window tabs `.lws-tab` are 44 px tall and at least 44 px wide and use `touch-action: manipulation`.
- `src/app/scene/genesis/chat/thread/thread.css`: thread variant tabs `.tx-variants` stay on one scrollable row; each variant button is at least 44x44.
- `src/app/scene/genesis/GenesisMobileMenu.tsx`: the close button is 44x44.

Chat action "open <site> in neko":

- `src/core/router/SurfaceResolver.ts`: before ordinary surface commands, a command with Neko and an open/visit verb (for example "open freebuff in neko") now resolves a real URL (Freebuff, Google, YouTube, Wikipedia, GitHub, or a domain/URL in the text), calls `POST /api/neko/navigate`, and only if that returns `ok: true` opens the Browser panel (`open_panel` through `UIActionBus` plus `genesis-show-surface`) and sends the URL to the panel (`genesis-browser-goto`). The reply says "Opened <site> in Neko — the page loaded and the Browser panel is open." only on success. On failure it says "I couldn't open <site> in Neko — <reason>."
- `plugins/nekoApi.ts`: `nekoNavigateNow` now waits for the new page to load (reads the real title and URL through DevTools, rejects a Chromium error page, 12 s limit). It returns `opened in Neko: <title>` only after the page loaded.

## Checks run

- `npx tsc -b --force` — exit 0, no errors.
- `tests/chat-surface.test.ts` and `tests/cosmos-infinite-neko-auth.test.ts` — 42 pass, 0 fail.
- `POST /api/neko/navigate {"url":"https://freebuff.com/login"}` — `{"ok":true,"detail":"opened in Neko: Sign in to Freebuff","url":"https://freebuff.com/login"}` in about 0.6 s (after Vite restart). `/api/neko/inspect` shows URL `https://freebuff.com/login`, title `Sign in to Freebuff`.
- No sign-in was done. Chromium profile `/home/neko/.config/chromium` is unchanged.

## What is not verified

- No real tap-through screenshots of chat, an opened thread, Cosmos, workspace, and browser at 390x844 or 375x667 / 360x780.
- No real chat typing run of "open freebuff in neko" with a picture of the Browser panel showing the Freebuff page and the reply text. The server navigation and the reply path logic are implemented and navigation was verified by direct API call, but the full chat UI run was not captured.
- The overlap Heru sees on iPhone was not reproduced as overlapping boxes in the cloud browser; the fixes cover the tab rows above and the tap-target sizes.

## Picture

`after-home-390x844.png` — first screen after the fix at 390x844, chat controls sheet open.
