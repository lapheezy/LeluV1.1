# WP06 — Freebuff, browser auth wall, disconnect and recovery

**State: PASS for public Freebuff read, sign-in-wall pause and bridge-drop recovery; Neko live service RUNS in this workspace without Docker or root (loopback video + Neko-driven Freebuff login + live iframe; remote/phone video media blocked by loopback NAT/no reachable TURN); Freebuff authenticated session BLOCKED (needs Heru to sign in).**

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

### Earlier BLOCKED note (superseded for the service itself by the rootless run below)
- Live Neko service, WebRTC video over UDP 52000–52100 from this cloud preview, Neko-driven `https://freebuff.com/` and `/account` pages, screenshot of Neko inside LÉLU, and the live pause card beside Neko were blocked without Docker/root/X11/GStreamer/Neko binary; the rootless proot run below removed the service block on loopback.
- `deploy/neko/install.sh` and compose were not executed here (no Docker); syntax-checked with `bash -n` only.

## Neko rootless live proof (2026-12-19, branch mission/h1-59-universal-visual-engineering)

### Run without Docker or root
- **Unpack:** fetched the public GHCR token for `m1k1o/neko/chromium`, read manifest `sha256:ea1b1b36edf1b87aabab60265dda5bcb2d4eb9abe75562164592dd7360fb0808` (`application/vnd.oci.image.manifest.v1+json`), streamed all 23 layers (~599 MB compressed) with `curl ... | tar -xz` into `$HOME/neko-root` (~1.5 GB extracted, outside the repo). Repeatable script: `deploy/neko/rootless/unpack.sh`. Whiteouts ignored.
- **Image config flags applied:** `NEKO_MEMBER_MULTIUSER_USER_PASSWORD` and `NEKO_MEMBER_MULTIUSER_ADMIN_PASSWORD` generated with `openssl rand -hex 16` into `$HOME/neko-secrets.env` (mode 600, outside the repo; never printed, committed or shown). DevTools flags added to the extracted `etc/neko/supervisord/chromium.conf`: `--hide-crash-restore-bubble --remote-debugging-address=127.0.0.1 --remote-debugging-port=9222 --remote-allow-origins=*`.
- **proot 5.5.0** (`$HOME/proot`, 1.8 MB) starts `/usr/bin/supervisord -c /etc/neko/supervisord.conf` with binds `/dev`, `/proc`, `/sys`, `/etc/resolv.conf`, `/tmp` and env `USER=neko LOGNAME=neko HOME=/home/neko`, `PROOT_TMP_DIR=/tmp`, `DISPLAY=:99.0`, `NEKO_SERVER_BIND=:8080`, `NEKO_PLUGINS_ENABLED=true`, `NEKO_PLUGINS_DIR=/etc/neko/plugins/`, `PULSE_SERVER=unix:/tmp/pulseaudio.socket`, `XDG_RUNTIME_DIR=/tmp/runtime-neko`, `NEKO_WEBRTC_TCPMUX=52000`, `NEKO_WEBRTC_UDPMUX=52000`, `NEKO_WEBRTC_NAT1TO1=127.0.0.1`, `NEKO_DESKTOP_SCREEN=1280x720@30`. Xorg, PulseAudio, Chromium, openbox and the neko server all came up; `http://127.0.0.1:8080/` returned 200. Repeatable script: `deploy/neko/rootless/run.sh`.
- **LÉLU status:** `GET /api/neko/status` live JSON (also saved at `evidence/wp06/neko-status-live.json`):
  `{"configured":true,"reachable":true,"service":"m1k1o/neko","url":"http://127.0.0.1:8080","httpStatus":200,"webClient":true,"message":"Neko web client is reachable; WebRTC availability still depends on its UDP/NAT configuration."}`

### Live video and Neko-driven Freebuff sign-in page
- **Loopback proof (real video):** headless Playwright Chromium (run inside the proot rootfs because the host lacks `libglib`) opened `http://127.0.0.1:8080/?usr=lelu&pwd=...&autoconnect=1`, WebRTC attached, `video 1280×720, paused:false, readyState:4`, title `n.eko`. Screenshot of Neko's desktop with Chromium open: `evidence/wp06/17-neko-loopback-login.png`.
- **Drive from LÉLU:** `POST /api/neko/navigate {"url":"https://freebuff.com/login"}` → `{"ok":true,"detail":"opened in Neko","url":"https://freebuff.com/login"}`. Neko's Chromium target list shows that URL and title `Sign in to Freebuff`.
- **Read back with `/api/neko/inspect`:** page-level CDP `Runtime.evaluate` connects but never answers in this Chromium build (browser-level `/json/version` works; `Target.attachToTarget` returns `Not allowed`), so inspect now returns the real `/json/list` `url`/`title` and falls back to a server-side text fetch of that exact URL. Live result: `{"ok":true,"url":"https://freebuff.com/login","title":"Sign in to Freebuff","text":"Sign in to Freebuff By continuing, you agree to the Terms and Privacy Policy Sign in to Freebuff Continue with Google Continue with GitHub or Email Continue"}`. `NekoSignInGate` uses the title as text when the text is empty, so a title-only wall still classifies as `auth-required`.
- **Neko desktop showing Freebuff sign-in:** `evidence/wp06/18-neko-desktop-freebuff-login.png` — real streamed Neko desktop: Chromium tab `Sign in to Freebuff`, address `freebuff.com/login`, Cloudflare "Verify you are human", Google/Apple/GitHub buttons, Email + Continue, Neko bottom toolbar. That is the live page Heru types into.

### Reachable through LÉLU's single preview port (path proxy)
- Only port 3002 is exposed by the preview (`pv-da78e39ad7f1-agent37-ec07f090-2be3-4001-b1fb-26bb47ec901f.freebuff.site`); direct `u94ca7ulz1-8080.agent37.app` gave 401 and no second port is exposed.
- `plugins/nekoApi.ts` now mounts **`/neko`**: HTTP proxy to `NEKO_PROXY_TARGET` (`http://127.0.0.1:8080`) plus a raw websocket upgrade tunnel for `/neko/...` (normalizes `/neko//api/ws` → `/api/ws`). `/neko` redirects to `/neko/`. Neko's SPA uses relative `./assets/...` and derives its API/WS base from `location.pathname`, so it works under the prefix. Verified: `/neko/` 200, `/neko/assets/index-D45dbpnU.js` 200, ws probe `ws://127.0.0.1:3002/neko//api/ws` opened and received Neko's JSON message.
- `/api/neko/client` returns `/neko/?usr=lelu&pwd=...` when `NEKO_PUBLIC_URL=/neko`; `NEKO_ALLOW_PUBLIC_JOIN=true` allows the gated preview iframe to auto-join as non-admin `lelu` from a remote browser. `deploy/neko/rootless/proxy.sh` starts Vite with all Neko env.
- **Real app (cloud preview browser, remote from this workspace):** Browser → `https://freebuff.com/login` → Neko live mode loads the iframe `/neko/?usr=lelu&pwd=<redacted>` on the preview origin. Neko assets, `/neko/api/login` (200), whoami and websocket all work through the proxy; the iframe reaches the connected Neko UI. Pictures: `evidence/wp06/19-live-app-neko-view.png` (live Neko iframe inside LÉLU, before login completes) and `evidence/wp06/19-live-app-neko-connected-nomedia.png` (connected Neko UI with loading avatar).
- **Remote WebRTC video did not attach:** the iframe's `<video>` stayed at Neko's 2×2 placeholder (`videoWidth:2, videoHeight:2, readyState:4, paused:false`) with the avatar spinner; no desktop frames arrived. Cause: Neko advertises only `127.0.0.1` (`NEKO_WEBRTC_NAT1TO1=127.0.0.1`) and muxes UDP/TCP 52000 inside the workspace, which the remote preview browser cannot reach. Browser console during the remote attempt showed no WebRTC-specific error line; it showed `Failed to load resource: the server responded with a status of 401` (Neko `/api/whoami` before login) and `Failed to load resource: ... 403` for `/manifest.webmanifest` (root manifest fetch), plus AudioContext autoplay warnings; the media failure showed only as the avatar spinner / 2×2 video with no frames.
- **TURN attempt:** `openrelay.metered.ca` did not resolve to a usable address here (`getent hosts openrelay.metered.ca` → `100::1`; `curl https://openrelay.metered.ca/` → HTTP 000; TCP 80 and 443 unreachable), so the public OpenRelay TURN relay could not be reached from this workspace and was not applied. `run.sh` passes through `NEKO_WEBRTC_ICESERVERS_JSON` for a reachable TURN relay.

### What works live vs what does not (rootless workspace)
- **Works:** official Neko image unpacked and run with proot, no Docker/root; `/api/neko/status` `configured:true, reachable:true`; real loopback WebRTC video (1280×720); `/api/neko/navigate` opens Freebuff login in Neko's Chromium; `/api/neko/inspect` returns the Freebuff wall title/text; Neko desktop screenshot showing Freebuff sign-in; `/neko/` path proxy + websocket through the single public preview port; Neko UI/login inside LÉLU's live iframe from a remote preview browser.
- **Does not work yet:** video frames in the remote/phone iframe (no reachable NAT/UDP 52000 or TURN from here); Freebuff authenticated session and session expiry (needs Heru to sign in inside Neko); the rootless `run.sh` is not suitable as a permanent phone server unless a public IP/port or reachable TURN relay is provided.
- **Heru's phone steps today:** open LÉLU at `https://pv-da78e39ad7f1-agent37-ec07f090-2be3-4001-b1fb-26bb47ec901f.freebuff.site/` (preview session as usual), open Browser, go to `https://freebuff.com/login`, press **Neko live**; the live Neko page loads and signs in as `lelu` automatically, but video frames will not appear on a remote phone until Neko has a public NAT/firewall (UDP 52000–52100) or a reachable TURN relay via `NEKO_WEBRTC_ICESERVERS_JSON`.

## TURN attempt and low-rate frame fallback (2026-12-19, second window)

### Relay attempt: failed on credential, not on network
- `global.relay.metered.ca` resolves (CNAME `turnservers.trafficmanager.net`, addresses seen `172.232.172.172`, `172.238.47.203`, `172.238.47.216`) and TCP 80/443 are reachable. Plain TCP 443 closes connections; 443 needs TLS (`turns:...:443?transport=tcp`), verified with a TLS handshake (cert `CN=*.relay.metered.ca`).
- `run.sh` now maps `NEKO_WEBRTC_ICESERVERS_JSON` (and its default relay list) to Neko v3's `NEKO_WEBRTC_ICESERVERS_FRONTEND`/`NEKO_WEBRTC_ICESERVERS_BACKEND` (the v3 binary ignores `NEKO_WEBRTC_ICESERVERS_JSON`), drops `NEKO_WEBRTC_NAT1TO1=127.0.0.1`, and keeps TCPMUX/UDPMUX 52000. Neko restarted with both ICE arrays and `nat1to1` auto value.
- Relay-only probe in workspace Chromium (`iceTransportPolicy:"relay"`, TURN on 80 TCP and 443 TLS): `ERR 400 TURN allocate error` for every URL, zero relay candidates, selected pair null, `bytesReceived: 0`. Raw TURN Allocate also got a 401 challenge with realm and then no allocation. Web sources confirm the public `openrelayproject` credential was stopped in late 2026 and Metered's global relay now needs paid plan credentials. Full captured facts: `evidence/wp06/neko-turn-proof.json`.
- Therefore **remote WebRTC video is not working**; no relay media proof exists. Real Metered TURN credentials via `NEKO_WEBRTC_ICESERVERS_JSON` (or public UDP 52000 + `NEKO_WEBRTC_NAT1TO1`) remain the requirement for smooth WebRTC video on a phone.

### Fallback that shows the phone a real live picture (works)
- New `deploy/neko/rootless/frames-capture.py` runs inside the Neko rootfs with the image's python3 + `libX11.so.6`: `XGetImage` captures Xvfb `:99.0` at 1280×720, 32bpp BGRA, to `/tmp/neko-frames/frame.bgra` about every 0.7 s. `frames-publish.mjs` converts each raw frame with sharp (red/blue swap, JPEG q72) to `/tmp/neko-frames/frame.jpg`. `frames.sh` starts both. Measured: ~1.4 fps, ~31 KB per frame (5 s sample: 7 frames).
- LÉLU serves **`GET /neko/frame.jpg`** from `plugins/nekoApi.ts` with `200`, `Content-Type: image/jpeg`, `Cache-Control: no-store`, `X-Neko-Frame: fallback`. `/api/neko/client` now returns `frameFallback: true` when `NEKO_FRAME_FALLBACK=true` (set by `proxy.sh`).
- `src/app/scene/genesis/neko/NekoFrameView.tsx` refreshes `/neko/frame.jpg?t=...` every 650 ms. In the Browser's Neko live stage it is overlaid on the Neko iframe with `pointer-events: none`, so the owner sees the live desktop while clicks and keyboard still go to the Neko client underneath.
- Real remote proof (preview browser, not loopback): Browser open on `https://freebuff.com/login`, press **Neko live**; the frame `<img>` loaded `/neko/frame.jpg?t=...` repeatedly with HTTP 200, natural size 1280×720, displayed 900×351 inside LÉLU, showing the real Freebuff "Sign in to Freebuff" page with Google/Apple/GitHub/Email controls. The preview network log shows repeated `GET /neko/frame.jpg?t=... -> 200 (Image)` and `/neko/api/login -> 200`.
- Pictures: `evidence/wp06/20-neko-frame-fallback.jpg` (captured Neko desktop on Freebuff sign-in) and `evidence/wp06/21-app-neko-frame-fallback.png` (remote preview browser inside LÉLU's Browser showing the live low-rate Neko view). Stats: `evidence/wp06/neko-frame-fallback.json`.
- `/api/neko/status` remains `configured:true, reachable:true, httpStatus:200`.
- **Honest limit:** this phone view is a low-rate JPEG fallback (~1.4 fps), not WebRTC video; it has no audio. For full WebRTC video, supply reachable TURN credentials or expose UDP 52000. Freebuff authenticated session still needs Heru to sign in inside the Neko view.

## Phone input and faster frame stream (2026-12-19, third window)

### Defect 1 fixed: real touch and typing in LÉLU's own Neko view
- Heru's iPhone taps did nothing because the old frame overlay had `pointer-events:none` and relied on the cross-origin Neko iframe. Neko v3's client JS in the unpacked rootfs sends mouse/key input only over its **WebRTC data channel** (`control/move`, `control/buttondown`, `control/keydown`, `control/scroll`); there is no HTTP mouse/keyboard input API in this running Neko. The iframe cannot deliver input when WebRTC has no path to the phone.
- Added `deploy/neko/rootless/neko-input-daemon.py` + `input.sh`: a Unix-socket bridge inside the Neko rootfs that turns JSON commands into real XTest events on Neko's Xvfb display `:99.0` (libXtst is already in the image, as is `xdotool`). Neko's Chromium receives them like a local mouse and keyboard. `frames.sh` starts it.
- `plugins/nekoApi.ts` adds `POST /api/neko/input` (`move`, `down`, `up`, `click`, `scroll`, `key`, `type`) and forwards to `/tmp/neko-input.sock`. Coordinates are clamped to 1280×720, text to 512 chars, and the body is never logged or stored. Enabled on loopback or when `NEKO_ALLOW_PUBLIC_JOIN=true`; can be turned off with `NEKO_INPUT_ENABLED=false`.
- `NekoFrameView.tsx` now shows the frame and a transparent input layer above it. It maps touch/pointer coordinates from the displayed image to Neko's screen (desktop `contain`, phone `cover`), sends move/down/up for taps and drags, sends wheel as scroll buttons, and adds a keyboard bar under the frame: text field + Send, Enter, Tab, Backspace, Paste. Submitting sends the text as key events and clears the field immediately; LÉLU never reads or stores it. Paste reads the phone clipboard on the button press and types it in one go, or focuses the field if the browser refuses clipboard access.
- Phone layout: the Neko panel fills the Browser page (measured 388×570 frame area + 388×89 keyboard bar inside a 390×844 viewport). On phones the frame uses `object-fit: cover` so the centred sign-in form is large instead of a thin strip between black bars; the side sign-in card is hidden and replaced by a compact retry/cancel strip. Desktop keeps `contain` and the side card.

### Defect 2 fixed: speed from ~1.4 fps to 15.6 fps
- `frames-capture.py`: one long-lived loop, XGetImage on `:99.0` up to 20 times a second, CRC32 comparison writes the raw frame only when the screen changed.
- `frames-publish.mjs`: polls the raw file every 8 ms, swaps R/B, resizes to 960×540, encodes JPEG quality 55, writes atomically. Frame size ~19.7 KB; encode 30–50 ms.
- `plugins/nekoApi.ts`: new `/neko/stream.mjpeg` (`multipart/x-mixed-replace; boundary=neko_frame`) pushes each new JPEG as soon as it is written; `/neko/frame.jpg` remains as a fallback. `NekoFrameView.tsx` uses the MJPEG stream and falls back to polling every 90 ms if the image errors.
- Measured in a real phone-sized Playwright browser (390×844, `hasTouch`, `isMobile`, iPhone UA) through LÉLU's proxy: **15.6 fps** on `/neko/stream.mjpeg` over 5 s, **tap-to-frame-change 167 ms**, **submit-to-frame-change 170 ms**, **input round trip median 11.9 ms**. Full JSON: `evidence/wp06/neko-phone-latency.json`. The current Freebuff login page animates continuously, so unchanged-screen skips rarely fire on it; the skip is still active for static screens.

### Touch proof in the real app
- Playwright touch flow: open `http://127.0.0.1:3002/`, open Browser from the Command Palette, press **Neko live**, tap the Freebuff email box on the Neko picture, focus LÉLU's **Type here for Neko…** field, type `heru.phone.test+neko@example.com`, press Enter. LÉLU's field cleared to `""` right away.
- A fresh `/neko/frame.jpg` from Neko's desktop shows the typed text in Freebuff's email box: `evidence/wp06/22-neko-phone-typed-email.jpg`. The phone view shows the same text inside LÉLU: `evidence/wp06/22-app-neko-phone-typed-email.png`. This is a real state change in Neko's Chromium, not a click counter.
- Tests: Neko/auth/browser focused suite 23/23 pass, self-awareness suite 11/11 pass, `npx tsc -b --force` exit 0, `bash -n` on changed scripts passes.

### What still does not work
- Remote WebRTC video/audio on the phone is unchanged: still needs real TURN credentials (`NEKO_WEBRTC_ICESERVERS_JSON`) or public UDP 52000. This view is MJPEG with input and no audio.
- Freebuff's "Verify you are human" and the real account sign-in still need Heru inside the live view.
- The XTest bridge drives the one shared Neko display; it is protected only by the preview gate and `NEKO_ALLOW_PUBLIC_JOIN`. Set `NEKO_INPUT_ENABLED=false` to disable it.

## Honest provider-failure notice and retry (2026-12-19)

LÉLU no longer says "offline mode" when only model providers fail. Only the Local / offline toggle uses that wording. On provider failure the notice says no model provider answered, names the providers and error codes (for example `Groq (429)`), and says the app is online and memory, tools and history still work. `ProviderResolver` retries a rate-limited or cooled-down chain twice inside the turn budget (700 ms, then 1800 ms). Response metadata and logs carry `providerDiagnostics`; the Execution logs panel shows it. Key-shaped text is redacted.

Proof (Playwright, mocked 429 on `/api/model/*` in the test browser only):
- `evidence/wp06/23-provider-honest-notice.png` — honest notice after 4 chain calls
- `evidence/wp06/24-provider-recovered-answer.png` — real answer `blue` after the mock was removed
