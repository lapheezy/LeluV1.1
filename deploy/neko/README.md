# Neko live browser for LÉLU — server setup

Neko (m1k1o/neko) is the real Chromium that LÉLU drives for sites that refuse to be embedded or read directly (Freebuff account, Google, ChatGPT). This folder is the complete kit:

- `docker-compose.yml` — Neko Chromium + a persistent profile volume + Caddy (HTTPS) in front.
- `Caddyfile` — HTTPS certificate and WebSocket proxy for `NEKO_DOMAIN`.
- `install.sh` — one-command setup. Generates the passwords on the server, writes `.env` (mode 600), starts everything.
- `.env.example` — the values the installer writes.

**Passwords are generated on the server and typed on the server. Never paste them in chat and never commit `.env`.**

## No Docker, no root (proot route, verified live in this workspace)

The official `ghcr.io/m1k1o/neko/chromium` image (manifest `sha256:ea1b1b36edf1b87aabab60265dda5bcb2d4eb9abe75562164592dd7360fb0808`, 23 layers, ~599 MB compressed, ~1.5 GB extracted) runs as a normal user with proot 5.5.0. Scripts are in `deploy/neko/rootless/`:

```bash
bash deploy/neko/rootless/unpack.sh   # downloads public GHCR layers into $HOME/neko-root, adds DevTools flags to chromium.conf
bash deploy/neko/rootless/run.sh      # generates $HOME/neko-secrets.env (mode 600) if missing; starts supervisord under proot; waits for :8080
bash deploy/neko/rootless/desktop-chromium.sh  # optional on an existing rootfs: normal desktop Chromium flags + reload
bash deploy/neko/rootless/frames.sh   # phone stream + input bridge: capture Xvfb up to 20 fps, encode 960x540 JPEG q55, start the XTest input daemon
bash deploy/neko/rootless/proxy.sh    # starts LÉLU's Vite server on :3002 with the Neko bridge and /neko/ reverse proxy
```

- `unpack.sh` needs `curl`, `python3`, `tar`; no Docker, no root. Whiteouts are ignored. It also runs `desktop-chromium.sh`, which writes the Chromium launch flags: `--user-data-dir=/home/neko/.config/chromium`, a normal desktop `--user-agent` (Chrome/155, no Neko/HeadlessChrome), `--lang=en-US --accept-lang=en-US,en`, `TZ=America/New_York`, `--enable-gpu --use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --enable-webgl`, and no `--bwsi`, `--disable-gpu`, `--force-dark-mode`, `--enable-automation` or `--headless`. The DevTools port `9222` stays because LÉLU's inspect/navigate bridge uses it.
- `run.sh` installs `proot` 5.5.0 into `$HOME/proot` if missing. It sets `USER=neko LOGNAME=neko HOME=/home/neko`, `PROOT_TMP_DIR=/tmp`, `DISPLAY=:99.0`, `NEKO_SERVER_BIND=:8080`, `NEKO_PLUGINS_ENABLED=true`, `NEKO_PLUGINS_DIR=/etc/neko/plugins/`, `PULSE_SERVER=unix:/tmp/pulseaudio.socket`, `XDG_RUNTIME_DIR=/tmp/runtime-neko`, `NEKO_WEBRTC_TCPMUX=52000`, `NEKO_WEBRTC_UDPMUX=52000`, `NEKO_WEBRTC_NAT1TO1=${NEKO_WEBRTC_NAT1TO1:-127.0.0.1}` and `NEKO_DESKTOP_SCREEN=1280x720@30`. Passwords stay in `$HOME/neko-secrets.env` (mode 600, outside the repo) and are never printed. Logs: `$HOME/neko-proot.log` and `$HOME/neko-root/var/log/neko/`.
- `plugins/nekoApi.ts` serves Neko under **`/neko/`** on LÉLU's own origin: HTTP requests are proxied to `NEKO_PROXY_TARGET` (default `http://127.0.0.1:8080`) and websocket upgrades for `/neko//api/ws` are tunnelled too. Neko's SPA derives its API and websocket base from `location.pathname`, and its assets are relative (`./assets/...`), so the path prefix works without rewriting the SPA.
- `proxy.sh` sets `NEKO_PUBLIC_URL=/neko` (the client URL returned by `/api/neko/client` becomes `/neko/?usr=lelu&pwd=...`), `NEKO_PROXY_TARGET=http://127.0.0.1:8080`, `NEKO_CDP_URL=http://127.0.0.1:9222`, `NEKO_ALLOW_PUBLIC_JOIN=true` and the two passwords from `$HOME/neko-secrets.env`. `NEKO_ALLOW_PUBLIC_JOIN=true` lets the gated preview iframe auto-join as the non-admin `lelu` user from a phone; the admin password is never returned. Set it to `false` to require the Neko password on every remote client.
- `/api/neko/status` stays `configured:true, reachable:true` (`httpStatus:200`). `/api/neko/navigate` opens pages in Neko's Chromium via CDP on `127.0.0.1:9222`; `/api/neko/inspect` reads the active page from Neko's target list (`/json/list` title/url) and falls back to a server-side text fetch when page-level `Runtime.evaluate` does not answer.
- **TURN attempt:** `run.sh` maps `NEKO_WEBRTC_ICESERVERS_JSON` (or its default TURN+STUN JSON) to Neko v3's `NEKO_WEBRTC_ICESERVERS_FRONTEND` and `NEKO_WEBRTC_ICESERVERS_BACKEND`, removes `NEKO_WEBRTC_NAT1TO1=127.0.0.1`, and keeps TCPMUX/UDPMUX 52000. `global.relay.metered.ca` resolves and accepts TCP 80/443 (443 requires `turns:` TLS), but the public `openrelayproject` credential is rejected with a Chromium `400 TURN allocate error` and no relay candidate. No remote WebRTC media path exists without real Metered TURN credentials (set `NEKO_WEBRTC_ICESERVERS_JSON`) or a public UDP port.
- **Frame fallback and phone input (updated 2026-12-19, third window):** `frames.sh` starts `frames-capture.py` (rootfs libX11 `XGetImage` on `:99.0`, up to 20 captures/s, fast CRC32 skip when the screen is unchanged), `frames-publish.mjs` (sharp: swap R/B, resize to 960x540, JPEG quality 55) and `input.sh` (XTest bridge). LÉLU serves the newest frame at **`/neko/frame.jpg`** and as a multipart MJPEG stream at **`/neko/stream.mjpeg`** (`X-Neko-Frame: fallback-stream`). `NekoFrameView.tsx` shows the stream and puts a real input layer over it: taps map from the displayed frame to Neko's 1280x720 screen and go to **`POST /api/neko/input`** (`move`, `down`, `up`, `click`, `scroll`, `key`, `type`), which the server forwards to the XTest daemon on `/tmp/neko-input.sock`. Drags send move events, wheel sends scroll buttons, and the keyboard bar under the frame sends typed text, Enter, Tab, Backspace and paste. The text field clears immediately after sending; LÉLU does not store or read it. Neko v3's own web client uses its WebRTC data channel for input, so XTest on Neko's display is what makes input work when WebRTC cannot reach the phone. Measured in a phone-sized touch browser: 15.6 fps, tap-to-frame-change 167 ms, input round trip 11.9 ms, frame 960x540 JPEG q55 about 19.7 KB.

Pictures from the live rootless run: `docs/missions/cosmos-infinite/evidence/wp06/17-neko-loopback-login.png` (real Neko video in loopback Chromium), `18-neko-desktop-freebuff-login.png` (Neko's desktop showing `https://freebuff.com/login`), `19-live-app-neko-view.png` and `19-live-app-neko-connected-nomedia.png` (live Neko iframe inside LÉLU through `/neko/`), `20-neko-frame-fallback.jpg` (one captured Neko desktop JPEG on the Freebuff sign-in page), `21-app-neko-frame-fallback.png` (remote preview browser: LÉLU Browser Neko live view showing that JPEG stream). Stats: `neko-turn-proof.json` (relay failure) and `neko-frame-fallback.json`.

**Phone use today:** open LÉLU in the phone browser, open Browser, go to `https://freebuff.com/login`, press **Neko live**. The live Neko desktop fills the Browser panel (cover crop on phones) and auto-joins as `lelu`. Tap the screen to click, drag to move, and scroll to scroll. To type a username or email, tap the **Type here for Neko…** field under the frame and press Enter/Send: the text goes to Neko as real key events and the field clears at once. Buttons under the field send Enter, Tab, Backspace and Paste. For smooth WebRTC video instead, supply real Metered TURN credentials in `NEKO_WEBRTC_ICESERVERS_JSON` (or expose UDP 52000 and set `NEKO_WEBRTC_NAT1TO1` to the public IP).

## What you need first

1. A Linux VPS with Docker and the Docker Compose plugin (for example the Contabo VPS in `docs/deploy/CONTABO_RUNBOOK.md`: `ssh root@157.173.116.95`).
2. A DNS **A record** for a name such as `neko.your-domain.example` that points at the VPS public IP.
3. These ports open on the VPS firewall / provider firewall:
   - TCP 80 and TCP 443 (Caddy / HTTPS)
   - UDP 443 (HTTP/3, optional)
   - **UDP 52000–52100** (WebRTC video, required for the live view)
4. `NEKO_DOMAIN`, `NEKO_ACME_EMAIL` (for Let's Encrypt), and the server's public IP (`NEKO_NAT1TO1`; the installer detects it, or pass it).

Check DNS first (must print the VPS address):
```bash
dig +short A neko.your-domain.example
```

## One-command setup on the VPS

```bash
ssh root@157.173.116.95
git clone --branch mission/h1-59-universal-visual-engineering https://github.com/lapheezy/LeluV1.1.git /root/lelu-src
cd /root/lelu-src/deploy/neko
NEKO_DOMAIN=neko.your-domain.example NEKO_ACME_EMAIL=you@example.com bash install.sh
```

`install.sh`:
- generates `NEKO_USER_PASSWORD` and `NEKO_ADMIN_PASSWORD` with `openssl rand -hex 16` into `./.env` (mode 600), without printing them;
- starts `neko`, `neko-profile-init` and `caddy` (`docker compose up -d`);
- allows the ports through `ufw` when `ufw` is present.

Check it is up:
```bash
docker compose ps
docker compose logs -f caddy      # wait for the certificate line
curl -I https://neko.your-domain.example
```

Open `https://neko.your-domain.example` in a browser: the Neko login screen must appear. Log in as `lelu` with `NEKO_USER_PASSWORD` (read from `./.env` on the server).

## Values to change

Edit `/root/lelu-src/deploy/neko/.env` (on the server only):

| Value | What to put |
|---|---|
| `NEKO_DOMAIN` | Your DNS name, e.g. `neko.your-domain.example` |
| `NEKO_ACME_EMAIL` | Your email for Let's Encrypt |
| `NEKO_WEBRTC_NAT1TO1` | The VPS public IP (auto-detected on first install; override with `NEKO_NAT1TO1=1.2.3.4`) |
| `NEKO_WEBRTC_EPR` | `52000-52100` (must match the UDP range published and opened) |
| `NEKO_WEBRTC_PORT_RANGE` | `52000-52100` |
| `NEKO_DESKTOP_SCREEN` | `1920x1080@30` |
| `NEKO_USER_PASSWORD` / `NEKO_ADMIN_PASSWORD` | Generated by `install.sh`; read them with `grep NEKO_ ./env` on the server only |

After changing `.env`, run `docker compose up -d` in the same folder.

## Exact `VITE_NEKO_URL` value for the app

In LÉLU's **server** environment (for Contabo: `/etc/lelu/lelu.env`, mode 600; for local development: `.env.local`, git-ignored):

```dotenv
VITE_NEKO_URL=https://neko.your-domain.example
NEKO_PASSWORD=<NEKO_USER_PASSWORD from deploy/neko/.env on the server>
NEKO_ADMIN_PASSWORD=<NEKO_ADMIN_PASSWORD from deploy/neko/.env on the server>
NEKO_CDP_URL=http://127.0.0.1:9222
```

- `VITE_NEKO_URL` is the HTTPS origin only — no trailing slash, no password in the URL.
- `NEKO_PASSWORD` / `NEKO_ADMIN_PASSWORD` are read by the server only (`/api/neko/client` hands the join URL to loopback requests; it never returns passwords to remote clients).
- `NEKO_CDP_URL` is how LÉLU drives Neko's Chromium (`/api/neko/navigate`, `/api/neko/inspect`). It works when LÉLU runs on the same server as Neko. The compose file publishes DevTools on `127.0.0.1:9222` only — never expose port 9222 to the internet.
- Restart LÉLU after editing the env. Then open `https://<lelu-host>/api/neko/status`: it must show `"configured": true, "reachable": true` with `httpStatus: 200`.

## Persistent Freebuff sign-in

Chromium's profile is stored in the named Docker volume `neko-chromium-profile` at `/home/neko/.config/chromium` (owned by uid 1000 by `neko-profile-init`). A Freebuff sign-in done by Heru inside the Neko view survives `docker compose restart neko`, `docker compose up -d --force-recreate`, and image updates as long as the volume is kept. To wipe it deliberately: `docker compose down && docker volume rm deploy_neko-chromium-profile`.

## Signing in to Freebuff (what Heru does)

1. In LÉLU's Browser, open `https://freebuff.com/account` and let LÉLU switch to **Neko live** (or press **Neko live browser**).
2. LÉLU reads the page through Neko's DevTools endpoint (`/api/neko/inspect`). When it is the "Sign in to Freebuff" wall, she shows the pause card **"LÉLU needs you to sign in"** beside the live Neko view.
3. **Heru signs in himself inside the live Neko view** (the iframe on the right of the pause card): type the Freebuff email/code or password there. LÉLU never asks for, types or stores it.
4. After the signed-in Freebuff page shows, press **"I've signed in — retry"** in the pause card. LÉLU reads Neko's page again and confirms the session ("Signed in — session confirmed in Neko."). The pause closes.
5. Confirm the active project and branch on the signed-in Freebuff page in Neko. If the session later expires, the page says "session expired" and LÉLU returns to the same pause card automatically on the next navigate.

## Troubleshooting

| Symptom | Check |
|---|---|
| `/api/neko/status` `reachable:false` | `docker compose ps`; DNS; `curl -I https://neko.your-domain.example`; Caddy logs |
| Neko page loads but video stays black | UDP 52000–52100 blocked (provider firewall too); `NEKO_WEBRTC_NAT1TO1` must be the public IP; `NEKO_WEBRTC_EPR` must match the published range |
| `/api/neko/navigate` fails | `curl http://127.0.0.1:9222/json/list` on the VPS; `NEKO_CDP_URL` must point to the published DevTools port; LÉLU and Neko must be on the same host (or tunnel 9222 over SSH) |
| Login loop in Neko | Cookies are per HTTPS origin; always use the `https://` URL, not the IP or port 8080 |
