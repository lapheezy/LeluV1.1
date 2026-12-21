# Phone taps and Neko link — 2026-12-21 (run 2)

New public link: **https://23b8ceee74874f.app.lhr.life/**

Checked over the public link:
- `/` → HTTP 200
- `/neko/frame.jpg` → HTTP 200, `image/jpeg`
- `/api/neko/status` → `configured:true, reachable:true, httpStatus:200`
- Neko inspect: URL `https://freebuff.com/login`, title `Sign in to Freebuff`. No sign-in was done; same Chromium profile `/home/neko/.config/chromium`.

The old link `https://cf2d53072192b0.app.lhr.life/` said "No tunnel here". The tunnel was restarted to port 3002 and Vite was restarted with the new hostname in `LELU_ALLOWED_HOSTS`.

## Pictures (all 390x844, device scale factor 3, touch on, iPhone mobile flag)

1. `01-home-390x844.png` — first screen (home) after load. No tap.
2. `02-plus-sheet-390x844.png` — one real touch tap on the chat `+` button. The sheet shows Chat workspace, Chat Universe and the six chat variants (Raindrop, Liquid workspace, Ribbon thread, Live workspace, Chat + browser, Freestyle), all inside the 390 px width.
3. `03-chat-workspace-first-tap-390x844.png` — one real touch tap on "Chat workspace" in the sheet. The Thread workspace opened on the first tap (one module window, sheet closed), showing Chat / Thread / Research tabs and "Composing the thread...".

## Measured boxes and elementFromPoint (sheet at scrollTop 0)

Controls box: x 12, y 193, w 366, h 463 (bottom 656). Composer bar: x 12, y 664, w 366, h 56. Gap 8 px; the sheet ends above the composer.

| Tab | Box (x, y, w, h) | In screen | Hit test |
| --- | --- | --- | --- |
| Chat workspace | 26, 351, 118, 44 | yes | all 9 points hit the tab |
| Chat Universe | 150, 351, 106, 44 | yes | all 9 points hit the tab |
| Raindrop | 26, 574, 76, 44 | yes | all 9 points hit the tab |
| Liquid workspace | 108, 574, 126, 44 | yes | all 9 points hit the tab |
| Ribbon thread | 241, 574, 107, 44 | yes | all 9 points hit the tab |
| Live workspace | 26, 624, 114, 44 | yes | 6 points hit; bottom 3 points at y 657 hit `DIV.ccx` (z 515) |
| Chat + browser | 146, 624, 113, 44 | yes | 6 points hit; bottom 3 points at y 657 hit `DIV.ccx` (z 515) |
| Freestyle | 266, 624, 78, 44 | yes | 6 points hit; bottom 3 points at y 657 hit `DIV.ccx` (z 515) |

- No tab boxes overlap each other. No tab is wider than the screen. Every tab is at least 44 px tall.
- The sheet is scrollable (content 1472 px, visible 463 px). Rows below y 656 are outside the scroll clip: the weight row (Auto / Lightweight / Full weight, y 697) is hit at `FORM.ccx-bar` (z auto) or the canvas until the sheet is scrolled. The last visible row bottom 12 px (y 657) is clipped at the sheet edge, so `elementFromPoint` returns `DIV.ccx`. Taps on the centre of those tabs still hit the tab.
- Touch target sizes: every button in the sheet is 44 px tall (under touch emulation).

## What was verified with a real touch tap

- Tap `+` opens the chat controls sheet.
- One tap on Chat workspace opens the Thread workspace.

## What was NOT verified (stopped over the 5 minute clock)

- Each chat variant tapped (Raindrop, Liquid workspace, Ribbon thread, Live workspace, Chat + browser, Freestyle) and its thread list.
- A thread row tapped and its messages opened.
- Cosmos view and workspace view as separate states.
- Browser panel with the Neko live view by tap.
- End-to-end chat run of "open freebuff in neko" with the reply text and Browser panel picture. In the last run the cloud browser timed out before sending; the earlier run's navigation was verified by API call (`POST /api/neko/navigate` returned `ok:true`, "opened in Neko: Sign in to Freebuff" in 0.6 s), and `/api/neko/inspect` confirms `https://freebuff.com/login`.
- The reported user agent stayed the cloud browser's desktop Chrome; viewport 390x844, dpr 3 and touch were applied.

## Known fault still present

- The phone controls sheet is clipped at the bottom above the composer: rows below the fold are only reachable by scrolling, and the row at the fold is cut by 12 px. The weight row is not visible until scrolled. The fix was not applied or verified in this run.

LIVE LINK (fallback only): https://rrjvb-51-81-166-86.run.pinggy-free.link


---

# Run 3 — supervised tunnel and un-clipped chat sheet (2026-12-21 ~19:05–19:16 UTC)

LIVE LINK (fallback only): https://rrjvb-51-81-166-86.run.pinggy-free.link

The link above is live now. The tunnel supervisor is `deploy/neko/rootless/tunnel-supervisor.sh` (running in the background). It restarts the tunnel when it drops and writes the new URL to `/tmp/lelu-public-link.txt`, `live-link.txt` in this folder, and the LIVE LINK line in this README. The app exposes `GET /api/public-link` (reads that file), and the app page shows a "Live link" button at top left.

## Tunnel attempts
- cloudflared 2026.12.2 was installed and tried (quick tunnel, QUIC and `--protocol http2`). The Cloudflare edge is blocked from this VM: QUIC UDP fails and TCP 7844 gets `connection refused`; the public URL returns Cloudflare 530. Not usable.
- Pinggy free SSH tunnel connects, but every response is its own 15 KB warning/landing HTML page (even `/api/neko/status`), so the app and its API do not work through it. Not usable.
- localhost.run connects and serves the app. It drops after a few minutes, so it runs under the supervisor.
- Vite now allows the whole `.app.lhr.life` domain (`LELU_ALLOWED_HOSTS=.app.lhr.life,...`), so a rotated host is not rejected with 403.

## Outside link checks (every 30 s, 9 checks, 19:11:35–19:15:53 UTC)
- Checks: 9. Failed: 0. Longest time the checked URL stayed up: 4 min 18 s (all 9 checks returned HTTP 200 on `https://8f0e3bb6feca2b.app.lhr.life`).
- The first supervised URL (`6428684334f25e`) lasted from 19:02:14 to the 19:04:36 check (a 502 at 19:04:36); the supervisor started the next URL at 19:04:50. That host first got 403 because Vite did not allow it; fixed by the `.app.lhr.life` allow rule around 19:09. Since 19:04:50 this URL has stayed up (9/9 checks 200 and still up after the checks).
- The supervisor restarts a dropped tunnel within about 15–30 s and the new URL appears in `/api/public-link`, `live-link.txt` and this README. A fixed hostname is not possible on the free tunnels available here: the address changes when the supervisor restarts, so use the "Live link" button in the app or `GET /api/public-link`.

## Sheet fix (phone)
File: `src/app/scene/genesis/home/coreChat.css`. On phone width the chat sheet is taller (`max-height: calc(100dvh - 320px)`) and has 16 px bottom padding so the last row keeps a clear gap above the composer.

Pictures:
- `05-sheet-bottom-390x844.png` — chat sheet scrolled to its bottom at 390x844, dpr 3, touch emulation, touch on, `+` tapped. Last row "Chat Universe (original backdrop)" and the hint are fully visible; gap to composer 86 px; no partial row.
- `06-sheet-bottom-375x667.png` — same at 375x667. Last row fully visible; gap to composer 100 px; no partial row.

Layout at bottom:
- 390x844: controls box 12,104,366x552; composer bar 12,664,366x56; last visible button bottom 578; gap 86 px; partial rows at bottom: none.
- 375x667: controls box 12,104,351x375; composer bar 12,487,351x56; last visible button bottom 387; gap 100 px; partial rows at bottom: none.

## Hit table (elementFromPoint at centre + 8 points at 25%/75% inside each button)
Every one of the 48 sheet buttons was scrolled fully into view inside the sheet and tested at 9 points, at both sizes. All 48 hit themselves (or a child) at all 9 points, at 390x844 and at 375x667: 9/9, zero misses. Every button is 44 px tall on touch.

| Sheet button | Size | Hits 390x844 | Hits 375x667 |
| --- | --- | --- | --- |
| Photos & video | 129x44 | 9/9 | 9/9 |
| Camera | 85x44 | 9/9 | 9/9 |
| Documents | 107x44 | 9/9 | 9/9 |
| 3D file | 78x44 | 9/9 | 9/9 |
| Chat workspace | 118x44 | 9/9 | 9/9 |
| Chat Universe | 106x44 | 9/9 | 9/9 |
| Neural Map V1 knowledge | 183x44 | 9/9 | 9/9 |
| Neural Map V2 architecture | 192x44 | 9/9 | 9/9 |
| Neural Map V3 agents | 161x44 | 9/9 | 9/9 |
| Creative objects | 119x44 | 9/9 | 9/9 |
| Raindrop | 76x44 | 9/9 | 9/9 |
| Liquid workspace | 126x44 | 9/9 | 9/9 |
| Ribbon thread | 107x44 | 9/9 | 9/9 |
| Live workspace | 114x44 | 9/9 | 9/9 |
| Chat + browser | 113x44 | 9/9 | 9/9 |
| Freestyle | 78x44 | 9/9 | 9/9 |
| Auto (LÉLU decides) | 144x44 | 9/9 | 9/9 |
| Lightweight | 92x44 | 9/9 | 9/9 |
| Full weight | 87x44 | 9/9 | 9/9 |
| Primary Cosmos | 120x44 | 9/9 | 9/9 |
| Celestial astrology | 132x44 | 9/9 | 9/9 |
| Volcanic core | 103x44 | 9/9 | 9/9 |
| Hurricane / cyclone | 137x44 | 9/9 | 9/9 |
| Underwater bioluminescence | 195x44 | 9/9 | 9/9 |
| Valley / forest | 104x44 | 9/9 | 9/9 |
| Urban neon | 92x44 | 9/9 | 9/9 |
| Hand-drawn doodle | 140x44 | 9/9 | 9/9 |
| Liquid prism | 96x44 | 9/9 | 9/9 |
| Spring | 62x44 | 9/9 | 9/9 |
| Summer | 73x44 | 9/9 | 9/9 |
| Autumn | 69x44 | 9/9 | 9/9 |
| Winter | 63x44 | 9/9 | 9/9 |
| Aurora | 63x44 | 9/9 | 9/9 |
| Street comic / halftone | 157x44 | 9/9 | 9/9 |
| Kemet geometric | 124x44 | 9/9 | 9/9 |
| Quantum / science | 133x44 | 9/9 | 9/9 |
| Holographic HUD | 126x44 | 9/9 | 9/9 |
| Sacred geometry | 125x44 | 9/9 | 9/9 |
| Digital rain | 87x44 | 9/9 | 9/9 |
| Retro Terminal | 109x44 | 9/9 | 9/9 |
| Switch to the OG experience | 191x44 | 9/9 | 9/9 |
| Original LÉLU Core | 142x44 | 9/9 | 9/9 |
| Original LÉLU Inner Sky | 168x44 | 9/9 | 9/9 |
| LÉLU System UI | 117x44 | 9/9 | 9/9 |
| Neural Map (standalone) | 168x44 | 9/9 | 9/9 |
| LÉLU's Room | 102x44 | 9/9 | 9/9 |
| Dashboard Home | 126x44 | 9/9 | 9/9 |
| Chat Universe (original backdrop) | 221x44 | 9/9 | 9/9 |

## Checks
- `npx tsc -b --force` — exit 0.
- `tests/chat-surface.test.ts`, `tests/cosmos-infinite-neko-auth.test.ts` — 42 pass, 0 fail.
- Public link checks over the live link: `/` 200, `/neko/frame.jpg` 200 `image/jpeg`, `/api/neko/status` reachable true, `/api/public-link` returns the live URL. No sign-in was done; Chromium profile `/home/neko/.config/chromium` unchanged.


---

# Run 4 — Pinggy link (2026-12-21 from 19:32 UTC)

LIVE LINK (fallback only): https://rrjvb-51-81-166-86.run.pinggy-free.link

The link above is live now. It is served by Pinggy free through `deploy/neko/rootless/tunnel-supervisor.sh`. Vite allows the Pinggy hosts (`.run.pinggy-free.link`, `.free.pinggy.net`). The supervisor writes the live URL to `/tmp/lelu-public-link.txt`, `live-link.txt`, the LIVE LINK line in this README, and `GET /api/public-link`; the app shows a "Live link" button from it.

## Hosts tried in order
1. localtunnel fixed subdomain `lelu-heru-8f2c`: `localtunnel.me` returned 503 (no server), the CLI hung and never printed a URL. Not usable.
2. bore.pub: `getent hosts bore.pub` failed (cannot resolve host from this VM). Not usable.
   - tunnelmole: server `157.245.166.209:8083` refused the connection. Not usable.
   - serveo: permission denied (publickey). Not usable.
   - cloudflared and Pinggy screening were tested earlier; cloudflared edge blocked here.
3. Pinggy free SSH tunnel works and lasts 60 minutes (free limit). Chosen. When it expires or drops the supervisor starts a new one and publishes the new URL.

## Pinggy screening page
- A phone browser sees a one-time Pinggy page ("Caution ... Enter site") the first time it opens the link in that browser. It needs one tap on "Enter site"; the page then sets a cookie and reloads the app. After that the browser goes straight to the app.
- The page also says to set a `X-Pinggy-No-Screen` header to any value, or use a non-standard User-Agent, to skip the page. A phone browser cannot send that header on the first visit, so the one tap is needed once.
- Clicking "Enter site" in the preview browser led to the app: title LÉLU, Live link badge = the Pinggy URL, `+` sheet opens.

## 30-second outside checks (started 19:32:53 UTC, every 30 s for 10 minutes)
At the time of writing: 6 checks passed (HTTP 200), 0 failed, all on `https://tludb-51-81-166-86.run.pinggy-free.link`. The check loop keeps running in the background until about 19:43 UTC; the full table is appended below the rows at commit time.

| Time (UTC) | HTTP | URL |
| --- | --- | --- |
| 2026-12-21T19:32:53Z | 200 | `https://tludb-51-81-166-86.run.pinggy-free.link` |
| 2026-12-21T19:33:23Z | 200 | `https://tludb-51-81-166-86.run.pinggy-free.link` |
| 2026-12-21T19:33:54Z | 200 | `https://tludb-51-81-166-86.run.pinggy-free.link` |
| 2026-12-21T19:34:24Z | 200 | `https://tludb-51-81-166-86.run.pinggy-free.link` |
| 2026-12-21T19:34:55Z | 200 | `https://tludb-51-81-166-86.run.pinggy-free.link` |
| 2026-12-21T19:35:25Z | 200 | `https://tludb-51-81-166-86.run.pinggy-free.link` |

## Endpoint checks over the final link
- `/` → 200 `text/html` (app page, served with the screening bypass header)
- `/neko/frame.jpg` → 200 `image/jpeg`
- `/api/neko/status` → `configured:true, reachable:true, httpStatus:200`
- `/api/public-link` → returns `https://tludb-51-81-166-86.run.pinggy-free.link`

## Phone picture on this link
- `07-sheet-pinggy-link-390x844.png` — the app opened on `https://tludb-51-81-166-86.run.pinggy-free.link` at 390x844, dpr 3, after the one-time "Enter site" tap, then `+` tapped. Shows the app, the Live link badge, and the chat sheet with Chat workspace, Chat Universe and all six chat variants.

## Not yet proven
- The full 10-minute run of 30-second checks is still in progress at the 5 minute report time (6 of ~21 planned checks done so far, 0 failed). Do not treat the host as proven stable for 10 minutes until the loop finishes.


---

# Run 5 — loading state, manifest, Pinggy phone pass (2026-12-21 ~19:42–19:48 UTC)

LIVE LINK (fallback only): https://rrjvb-51-81-166-86.run.pinggy-free.link

## Loading state (fixed)
`index.html` now ships an inline dark loading screen (spinner + "LÉLU is loading…") inside `#root` with its own `<style>` in `<head>`, so it shows from the first HTML byte until React replaces it on the first draw. Verified during a Vite restart: the HTML returned while Vite was compiling contains `lelu-boot` and "LÉLU is loading". Verified over the Pinggy link: the served HTML contains the same loader.

## Manifest (valid)
`GET /manifest.webmanifest` over the Pinggy link returns:
- `HTTP/1.1 200 OK`
- `Content-Type: application/manifest+json`
- `Content-Length: 1156`
- body is valid JSON: `name` "LÉLU", 3 icons, `display` standalone.

The manifest file `public/manifest.webmanifest` was already valid; the index.html link to it is unchanged.

## Phone pass over the Pinggy link (390x844, dpr 3, touch on)
Pictures saved:
- `08-home-pinggy-390x844.png` — the app opened on the Pinggy link after the one-time "Enter site" tap. Home draws with the Live link badge.
- `09-plus-sheet-bottom-pinggy-390x844.png` — `+` tapped for real and the chat sheet scrolled to the bottom. Last row and hint fully visible with gap above the composer.

## What did NOT get proven in this run (stopped at the 5 minute clock)
- The browser script timed out on the heavy workspace screen after the two pictures above. Not captured this run: Chat workspace / Chat Universe / a chat variant with thread lists, one thread opened with messages, Cosmos, workspace, Browser panel with Neko live, back to chat.
- The 9-point elementFromPoint table over this Pinggy link for those views and thread rows is not in this run. The earlier sheet hit table (Run 3, 48/48 at 9/9 on both 390x844 and 375x667) still stands; the sheet was not changed.
- Chat run "open freebuff in neko" with the reply text and Browser panel picture was not captured this run.
- Right-hand provider rail at 1024 wide: I could not reproduce an overflow at 1024x768 (`document.documentElement.scrollWidth` = 1024; only off-screen decorative divs with no text). No fix applied.


---

# Run 6 — boot error screen, preview-host checks, first taps on preview host (2026-12-21 ~19:55–20:01 UTC)

## How Heru opens the app from the Freebuff app
1. Open this chat in the Freebuff iPhone app.
2. Open the Browser / preview panel in the chat and open the preview app. It uses the owner's signed session, so the app, `/api/*` and the Neko frame all use the preview host's same origin.
3. If it says the preview is private: open it from the Browser panel inside Freebuff while signed in as the project owner. Do not paste the preview URL into Safari or open it elsewhere; those have no signed session.

The Pinggy link is only a fallback. It rotated at 19:56:03 UTC to https://rrjvb-51-81-166-86.run.pinggy-free.link and can drop again.

## Fix 1 — boot screen no longer hangs (proven)
`index.html` now watches the entry module and has a 12 second timer. If `/src/main.tsx` fails, it retries the module twice, then shows "LÉLU could not start. Check the connection." with a Reload button. `src/main.tsx` clears the timer and removes the boot screen after the first render.

Proof on the preview host, 390x844, dpr 3:
- `10-boot-error-preview-390x844.png` — `/src/main.tsx` blocked: error text shown, Reload button present (box 97x44 at 146,435).
- `11-app-after-reload-preview-390x844.png` — module unblocked and page reloaded: app drawn and `#lelu-boot` removed.

## Fix 2 — preview host works same origin
Checked against Vite on :3002 with the preview host as `Host` header:
- `/` → 200 text/html
- `/api/neko/status` → 200, reachable true, Neko web client true
- `/api/public-link` → 200 JSON (fallback link only)
- `/neko/frame.jpg` → 200 image/jpeg
- `POST /api/neko/navigate` `{"url":"https://freebuff.com/login"}` → 200 `{"ok":true,"detail":"opened in Neko: Sign in to Freebuff"}`
- `/manifest.webmanifest` → 200 application/manifest+json

Also loaded the app through `https://pv-da78e39ad7f1-agent37-a59285ba-3186-4631-8940-dfa889987e37.freebuff.site/` in the signed Browser panel: 200, title "LÉLU".

## Fix 3 — taps on preview host (390x844, dpr 3, touch on)
- `12-plus-sheet-bottom-preview-390x844.png` — `+` tapped for real and sheet scrolled to bottom on the preview host.
- Sheet 9-point elementFromPoint table on the preview host: 48 buttons, all 48 hit at 9/9 (no misses).
- `13-chat-workspace-preview-390x844.png` — saved after tapping Chat workspace, but the follow-up inspection timed out; not verified as the workspace.

## Not proven in this run (stopped at the 5 minute clock)
- Chat workspace, Chat Universe, one chat variant with its thread list, an opened thread, Cosmos, workspace, Browser panel with Neko live, back to chat: no confirmed pictures.
- 9-point table for the workspace tabs and thread rows: not done. Only the 48-button sheet table is done on the preview host.
- Chat run "open freebuff in neko" with the reply text and Browser panel picture: not done this run.


---

# Run 7 — background tap-through script (2026-12-21 ~20:05–20:20 UTC)

## What exists
- Standalone script `scripts/tap-through-preview.mjs`: Playwright, 390x844, dpr 3, touch on, reduced motion, CSS animations and transitions disabled. It has a 240 s total budget, a 20 s marker wait per step, writes each picture as it happens, and writes `tap-through.json` after every step with one row per step (step name, clicked selector, ms waited, picture, pass, 9-point elementFromPoint results for tabs and thread rows).
- Steps: home, + sheet at bottom, Chat workspace, thread list, one thread opened, Chat Universe, one chat variant with its thread list, Cosmos, workspace, Browser panel with Neko live, back to chat, chat run "open freebuff in neko" with reply text, Browser panel picture and `/api/neko/inspect`.
- Script and partial JSON/log are in this folder.

## Status: 0 of 12 steps done
- The script did not start its taps. Headless Chromium could not launch in this VM: the Playwright browser needs system libraries that are not on the host, and the Neko-root libraries crash it (stack smashing). Playwright could not attach to Neko's running Chromium on :9222 either.
- `tap-through.json` is partial with zero rows; `tap-through.log` has the launch error.
- Still proven from earlier runs on the preview host: the `+` sheet at the bottom picture (`12-plus-sheet-bottom-preview-390x844.png`) and its 48/48 sheet button 9-point table.
