# WP06 — Freebuff, browser auth wall, disconnect and recovery

**State: PASS for public Freebuff read, sign-in-wall pause and bridge-drop recovery; Neko BLOCKED (unconfigured); session expiry BLOCKED (no user session).**

## No-credential browser paths (cloud browser, real app)
- Opened the in-app Browser from the Command Palette (`evidence/wp06/00-browser-module-open.png`).
- `https://freebuff.com/` read in LÉLU's Reader without a session (`evidence/wp06/01-freebuff-public-reader.png`).
- `https://freebuff.com/account` returned the "Sign in to Freebuff" wall (`evidence/wp06/02-freebuff-signin-wall.png`).
- "Read for Lélu" detected `auth-required`, parked the read in the in-memory `AuthorizationQueue`, and showed the pause card. The CSS was changed to top-align the card and make the heading light. New picture after the fix: `evidence/wp06/04-freebuff-auth-pause-fixed.png` — heading "LÉLU needs you to sign in", reason, external sign-in link, retry and cancel are readable, not clipped.

## Bridge drop / interrupted read / recovery (real app)
- With the Browser open on `https://freebuff.com/`, the dev server (the browser bridge) was stopped mid-session (`HTTP:000 DOWN`).
- Clicking "Read for Lélu" stopped cleanly: no crash, the button returned from "Reading…" to idle, and the summary said: "Could not read the page directly (Failed to fetch), and my server-side reader is unavailable. The in-app browser can still open it for you."
- Before-picture of the failed read: `evidence/wp06/05-bridge-dropped-read-failed.png`.
- The dev server was restarted (`HTTP:200`) and the same read path is available for retry.
- Defect found during this probe: a pending sign-in pause stayed on screen after navigating to a new URL. Fixed in `GenesisBrowserPanel.tsx`: `setCurrent` now clears `pendingAccess` when the address changes.

## Code changes
- `src/core/browser/AuthGate.ts`: short 200 pages whose title says "Sign in / Log in" are `auth-required`.
- `src/app/scene/genesis/GenesisBrowserPanel.tsx`: `readForLelu` uses `assessAccess`; `auth-required` parks the read and renders `[data-lelu-auth-pause]`; navigation clears a stale pause.
- `src/app/scene/genesis/browser/browser.css`: pause-card styling, top-aligned, light heading.
- `tests/cosmos-infinite-browser-auth.test.ts`: 4/4 pass.

## BLOCKED / not verified
- **Neko**: `/api/neko/status` `configured:false, reachable:false`; needs reachable m1k1o/neko + UDP 52000–52100.
- **Freebuff authenticated session**: BLOCKED at `https://freebuff.com/account` step "Sign in to Freebuff" — the user must sign in. LÉLU cannot sign in.
- **Session expiry**: a user session never existed (sign-in is removed; no credentials are stored), so real session expiry cannot be exercised. The local tab record survived reload as a dormant "Kept from your last session" card (`evidence/wp04/04-window-before-drag.png`).
- **Interrupted continuous run recovery**: the loop module persists a snapshot after every cycle and supports `resumeFrom` (unit test), but no live interrupted-run recovery was exercised in the app in this window.

## Final contrast and stale-pause fixes (second gap window)
- Contrast: the pause card now uses a solid dark background (`#0b0820`), a light `!important` heading and inline light text. Live computed heading color: `rgb(245, 243, 255)`. New picture: `evidence/wp06/09-auth-pause-contrast.png` — "LÉLU needs you to sign in" and the reason line are clearly readable.
- Stale pause: `05-bridge-dropped-read-failed.png` showed a pause card left from the previous URL while the bar was `https://freebuff.com/`. It was stale. `setCurrent` clears `pendingAccess` on navigation; live check after navigating from the account wall to `https://freebuff.com/` returned `pauseStillVisible:false`.
- Bridge drop recaptured cleanly: stopped dev server (`HTTP:000`), clicked "Read for Lélu" at `https://freebuff.com/`; no pause card; summary shows "Could not read the page directly (Failed to fetch), and my server-side reader is unavailable." Picture: `evidence/wp06/10-bridge-dropped-no-stale-pause.png`.
- Post-restart recovery: restarted server (`HTTP:200`), reopened Browser on `https://freebuff.com/`, clicked "Read for Lélu"; it recovered and read the public page ("LÉLU READ IT · Freebuff: One free AI for everything …"). Picture: `evidence/wp06/11-bridge-recovered-read.png`.

## Last visual fixes (clean-head recapture)
- Fixed browser page overflow: `.lbr-page` now clips (`overflow: hidden`, `min-height: 80px`), `.lbr-auth-pause` and `.lbr-reader` fill the page box (`height: 100%`, `box-sizing: border-box`), `.lbr-idle` uses `place-content: safe center` with scroll, and `.lbr-summary` is capped at 22%.
- Pause card: heading "LÉLU needs you to sign in" no longer overlaps the pink "Sign in to Freebuff" line; the reader is clipped inside the page box and the pause panel covers it. Picture: `evidence/wp06/12-auth-pause-clean.png` (footer `LÉLU 0f12cc6`).
- Recovered read: the big title now sits below the toolbar row, not over it. Picture: `evidence/wp06/13-bridge-recovered-clean.png` (footer `LÉLU 0f12cc6`).
- Bounded work clean-head picture: `evidence/wp07/03-continuous-loop-clean.png` shows running cycle 2 with Stop button and footer `LÉLU 0f12cc6`.
