# WP06 — Freebuff, browser auth wall, disconnect and recovery

**State: PASS for public Freebuff read, sign-in-wall pause and bridge-drop recovery; Neko live service BLOCKED in this workspace (code + deployment kit complete, not run live); Freebuff authenticated session BLOCKED (needs Heru to sign in).**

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

## Neko live attempt and complete Neko workflow (2026-12-19)

### Step 1 — try to run a real Neko service in this workspace: BLOCKED
- `docker info` → `docker: command not found`; `dockerd` → `dockerd: command not found`; `CapEff: 0000000000000000`; `sudo -n true` → `no new privileges flag is set`.
- Neko GitHub releases v3.2.0, v3.1.6, v3.1.5, v3.1.0, v3.0.0 have **no binary assets**, so the "release binary + local Chromium/Xvfb" route has no binary to download.
- No local Chromium, Xvfb, Java or GStreamer (`command -v` → not found); `apt-get -s install xvfb` → `E: Unable to locate package xvfb`. Only Playwright `chromium_headless_shell` and `ffmpeg` are present.
- Exact commands and output: `evidence/wp06/neko-live-attempt.txt`.
- Live `/api/neko/status`: `{"configured":false,"reachable":false,"service":"m1k1o/neko",...}` — saved as `evidence/wp06/neko-status.json`.
- Therefore nothing was written to `.env.local` (no real Neko URL or password exists here), the dev server was not pointed at Neko, and **no Neko screenshot exists**. The Neko live view, Neko-driven Freebuff navigation, WebRTC video and the live pause-beside-Neko picture stay **BLOCKED** until Neko runs on a server that can reach it.\n- The only new picture is `evidence/wp06/14-real-app-neko-code-ready.png`: the real app reloaded on clean head `5fde813` (footer `LÉLU 5fde813 · mission/h1-59-universal-visual-engineering · development · built 2026-12-19 16:07Z`) after the Neko code change; it does not show Neko because Neko is not configured here.

### Step 3 — Neko workflow complete in code (verified by tests, not live)
- `plugins/nekoApi.ts`: new `GET /api/neko/inspect` reads the current page in Neko's Chromium through `NEKO_CDP_URL` (default `http://127.0.0.1:9222`) and returns `{ok,url,title,text}`; loopback only (403 otherwise); never returns cookies or passwords.
- `src/core/browser/NekoSignInGate.ts`: `assessNekoAccess` reuses `AuthGate.assessAccess` on a Neko snapshot; `confirmNekoSession` confirms a signed-in page or keeps the pause; `nekoSessionExpired` detects "session expired / signed out". No credential type exists.
- `GenesisBrowserPanel.tsx`: after `/api/neko/navigate` succeeds, LÉLU inspects Neko's page. If it is a sign-in wall (Freebuff account, expired session), she parks the read in `AuthorizationQueue` and shows the pause card **"LÉLU needs you to sign in"** beside the live Neko view (`.lbr-neko-stage` + `.lbr-auth-pause-side`), so Heru signs in himself inside Neko. **"I've signed in — retry"** reads Neko's page again; only a readable non-wall page confirms the session ("Signed in — session confirmed in Neko.").
- `src/app/scene/genesis/browser/browser.css`: side-by-side Neko stage and pause card layout; the live Neko iframe stays visible.
- Deployment kit `deploy/neko/`: `docker-compose.yml` now runs `ghcr.io/m1k1o/neko/chromium:latest`, attaches named volume `neko-chromium-profile` at `/home/neko/.config/chromium` (fixed owner via `neko-profile-init`), publishes UDP 52000–52100, binds HTTP and DevTools to localhost, sets `NEKO_WEBRTC_NAT1TO1`, and puts Caddy HTTPS in front. `Caddyfile`, `.env.example`, `install.sh` (one command, generates passwords on the server, mode 600, never prints them) and `README.md` (VPS steps, env values, exact `VITE_NEKO_URL=https://<NEKO_DOMAIN>`, handoff, troubleshooting).
- Tests `tests/cosmos-infinite-neko-auth.test.ts` 7/7: detect wall, pause holds no credential, confirm signed-in page, retry-before-sign-in keeps pause, session expiry returns to pause, unreadable page is not signed in, `/api/neko/inspect` loopback guard. Focused run with `cosmos-infinite-browser-auth` and `auth-gate`: 21/21 pass.

### What Heru does (Heru's sign-in rule: he types his username and password in the browser window)
1. Run the Neko server command from `deploy/neko/README.md` on a Docker server (for example the Contabo VPS): `NEKO_DOMAIN=neko.your-domain.example NEKO_ACME_EMAIL=you@example.com bash install.sh`. The Neko passwords are generated on that server in `.env`; never paste them in chat.
2. Set `VITE_NEKO_URL=https://<NEKO_DOMAIN>` (plus `NEKO_PASSWORD`, `NEKO_ADMIN_PASSWORD`, and `NEKO_CDP_URL=http://127.0.0.1:9222` on the same host) in LÉLU's server env, restart, and confirm `/api/neko/status` shows `configured:true, reachable:true`.
3. Open the Browser in the project on `https://freebuff.com/account`. When LÉLU pauses, the card says: **"Type your username and password in the browser window. LÉLU never sees or stores them."** Press **"Open the Browser window to sign in"** (it raises the Browser window on the sign-in page).
4. **Type your Freebuff username and password in that page** (the live Neko view, or the in-app page beside the card) — never in chat.
5. Press **"I've signed in — retry"** so LÉLU confirms the session by reading the signed-in page (in Neko through `/api/neko/inspect`), then check the active project and branch on that page.

### Heru's sign-in rule — built and verified in the real app (in-app path, 2026-12-19)
- Both paths (in-app browser and Neko live) use the same card: heading **"LÉLU needs you to sign in"**, the plain rule **"Type your username and password in the browser window. LÉLU never sees or stores them."**, one clear primary button **"Open the Browser window to sign in"** (`[data-signin-open-browser]`), **"I've signed in — retry"** and Cancel.
- Pressing the button raises the Browser window (growing a small inline window without remounting, so the pause state is kept) and shows the sign-in page beside the card (`[data-signin-stage]`). The Neko path shows the live Neko iframe beside the card; the in-app path shows the browser page iframe beside the card.
- Real-app pictures on clean head `9e33c3cd`: `evidence/wp06/15-signin-card-browser-button.png` (card with the rule text and the visible button, footer `LÉLU 9e33c3c`), `evidence/wp06/16-browser-opened-on-signin-page.png` (button pressed: Browser window raised to 902×556 on `https://freebuff.com/login?callbackUrl=%2F%3Fsettings%3Dusage`, side card with rule + retry, footer `LÉLU 9e33c3c`, LÉLU password inputs = 0). In picture 16 the in-app iframe is blank because freebuff.com refuses embedding (`X-Frame-Options`); the Browser window is on the sign-in URL and shows LÉLU's reader result, and for a real typeable sign-in page the Neko live path is the one that renders Freebuff (still blocked here until Neko runs).
- Credential-field grep of auth and Neko paths: `evidence/wp06/auth-paths-no-credential-fields.txt` — zero password/email/username/login `<form>` fields; the only `<input>` is the Browser address bar; zero credential storage in `AuthGate.ts`, `NekoSignInGate.ts`, `nekoApi.ts`.
- Session persistence (testable part): `tests/cosmos-infinite-neko-auth.test.ts` asserts `deploy/neko/docker-compose.yml` mounts the named volume `neko-chromium-profile` at `/home/neko/.config/chromium` (no tmpfs), generates passwords on the server with `openssl rand -hex 16`, `.env` is mode 600, and `.env.local` is git-ignored. LÉLU reload or dev-server restart cannot touch Neko's profile because it lives in Neko's separate container volume. **Needs the live Neko server to prove:** that a Freebuff sign-in typed in Neko survives `docker compose restart neko` / redeploy.

### Sign-in card above artwork (2026-12-19, head `8aa659a3`)
- Defect: in picture 16 the LÉLU companion hologram (`data-testid="lelu-companion"`, fixed z 145) painted over the side card because the Browser module window sits at z 101. Plain `applyModuleLayout` z-index did not lift the module host, so the side card now renders in a React portal on `document.body` at fixed z 2147483000, anchored to the right edge of the stage; the stage reserves that width, so the page/video iframe ends at x=632 and the card starts at x=642 — beside the live video/page, never over it, and above every decoration. Two effects were needed: the portal waits for `cardBox` (the screenshot after the first fix showed the card only after ResizeObserver set the box; the final picture shows it fully).
- Live check: `sideZ 2147483000`, companion `z 145`, `iframeRight 632`, card `x 642 w 320`, `document.elementFromPoint` at card text returns the card, at Retry returns `BUTTON:I've signed in — retry`, at Cancel returns `BUTTON:Cancel`. LÉLU password inputs = 0.
- New picture: `evidence/wp06/16-browser-opened-on-signin-page.png` (overwritten on clean head `8aa659a`, footer `LÉLU 8aa659a · mission/h1-59-universal-visual-engineering · development · built 2026-12-19 16:37Z`): raised Browser window on the freebuff sign-in URL, card fully readable with heading, rule text, retry and Cancel; no artwork over it. In-app iframe still blank because freebuff refuses embedding (not faked).

### Still BLOCKED / not verified live
- Live Neko service, WebRTC video over UDP 52000–52100 from this cloud preview, Neko-driven `https://freebuff.com/` and `/account` pages, screenshot of Neko inside LÉLU, and the live pause card beside Neko: **BLOCKED** by the workspace limits above (no Docker/root/X11/GStreamer/Neko binary; no Neko service to connect to).
- Freebuff authenticated session and session expiry: **BLOCKED** — needs Heru's sign-in inside Neko once Neko runs.
- `deploy/neko/install.sh` and compose were not executed here (no Docker); syntax-checked with `bash -n` only.
