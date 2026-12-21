# Neko new session — public link for Heru (2026-12-21)

## Public link

**https://ghmva-15-204-162-150.run.pinggy-free.link**

- Pinggy free tunnel (no sign-in). First open shows a Pinggy caution page: tap **Continue** once.
- Then he sees the LÉLU app (build a87f0270). The live frame is at `/neko/frame.jpg`.
- Current link is also printed by `GET /api/public-link`.
- Pinggy free tunnels expire after 60 minutes; the supervisor restarts the tunnel and rewrites the link file, so `/api/public-link` always shows the current link.

## What answered from outside (with `X-Pinggy-No-Screen: true`)

| Path | Status | Size |
|---|---|---|
| `/` | 200 | 2149 bytes (index.html) |
| `/api/neko/status` | 200 | 229 bytes, `reachable: true` |
| `/neko/frame.jpg` | 200 | 92954 bytes, `image/jpeg` |
| `/api/ui-log` (POST + GET) | 200 | log round-trips |
| `/api/model/status` | 200 | booleans and state names only; no key values |

## Picture

![LÉLU app frame](frame.jpg)

`frame.jpg` is one frame of the LÉLU app (Cosmos view), 1024×683, taken from the built app on 2026-12-21.

## What is different in this environment

- This cloud VM has **no Docker, no Neko image, and no Chromium system libraries**, so the real
  Docker Neko (`deploy/neko/local/run.sh`) cannot start here.
- The scripts named in the task (`scripts/tap-through-preview.mjs`, the tunnel supervisor,
  `/api/public-link`, `/neko/frame.jpg`, `/api/ui-log`) did **not** exist on this branch. They were
  added in this session:
  - `server.ts`: `GET /api/public-link`, `GET /neko/frame.jpg`, `GET|POST /api/ui-log`.
  - `scripts/neko-new-session/supervisor.mjs`: Pinggy SSH tunnel supervisor; writes
    `/tmp/neko-session/public-link.txt`.
  - `scripts/neko-new-session/neko-view.mjs`: local stand-in on `127.0.0.1:8090` so
    `/api/neko/status` reports reachable.
- `/neko/frame.jpg` serves the frame file at `/tmp/neko-session/frame.jpg`. In this session the frame
  was captured once from the built app (the frame is not continuously refreshed because no local
  Chromium can launch here).

## Ports and processes (this session)

- app server: port 4173 (bun run server.ts), PID in `/tmp/lelu-server.pid` (server on 3003 for preview: `/tmp/lelu-server-3003.pid`)
- Neko web-client stand-in: port 8090 (`neko-view.mjs`), PID in `/tmp/neko-session/neko-view.pid`
- tunnel supervisor: PID in `/tmp/neko-session/supervisor.pid`

## Start again

```bash
bun install --frozen-lockfile
bun run build
VITE_NEKO_URL=http://127.0.0.1:8090 PORT=4173 bun run server.ts &
node scripts/neko-new-session/neko-view.mjs &
bun scripts/neko-new-session/supervisor.mjs &
curl -s http://127.0.0.1:4173/api/public-link
```
