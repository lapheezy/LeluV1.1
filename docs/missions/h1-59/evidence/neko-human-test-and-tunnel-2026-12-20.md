# Neko human check and public tunnel — 2026-12-20 (17:31–17:51 UTC)

## What the "human test" is

No file, button, panel or code path in the repository or the live app is named
"human test" / "Human Test" / "human-test" / "humantest" (case-insensitive search
over the whole repo, and live DOM/localStorage search). The only human check
Heru can tap is the **Cloudflare Turnstile widget "Verify you are human"** on
`https://freebuff.com/login` inside Neko's Chromium.

- The tap was sent through the live bridge `POST /api/neko/input`
  (`move`, `down`, `up` at screen pixel 494,296 = the checkbox).
- Result frame: `neko-human-check-tap-result-2026-12-20.jpg` — the widget is
  replaced by the message **"Verification failed. Retry"**.
- What the test wants: a browser/network environment Cloudflare Turnstile
  trusts as a real human browser.
- What the setup gives: Chromium 155 inside rootless proot Neko on a shared
  cloud VM, launched with `--no-sandbox --disable-gpu
  --disable-software-rasterizer --force-dark-mode`, remote X display `:99.0`,
  no public WebRTC media path (UDP/TURN unavailable), and a datacenter IP.
  Turnstile cannot be made to pass from this environment by app code without
  weakening or bypassing the check; it was not weakened or skipped.

## VPS

TCP 22, 443 and 8080 to 157.173.116.95 all timed out (short timeout). No deploy.

## Public tunnel

- Cloudflare quick tunnel failed: QUIC UDP blocked; HTTP/2 fallback could not
  reach edge port 7844 (`connection refused`).
- localhost.run SSH reverse tunnel worked:
  `ssh -R 80:127.0.0.1:3002 nokey@localhost.run`
  URL: `https://d2c8d39bf61359.app.lhr.life/`
- Vite restarted on port 3002 with that hostname allowed in
  `LELU_ALLOWED_HOSTS` (plus the preview hostname).
- Plain `curl` from the shell (outside the preview session):
  - `GET /` → HTTP 200, `text/html; charset=utf-8`, 1778 bytes
  - `GET /neko/frame.jpg` → HTTP 200, `image/jpeg`, 18622 bytes, 960×540 JPEG
    saved as `neko-public-tunnel-frame-2026-12-20.jpg`
  - `GET /api/neko/status` → HTTP 200
- The tunneled page did not finish rendering in the preview browser (blank
  body after 15 s) while the same app renders on the preview host and the
  frame endpoint works over the tunnel.

## What survives the end of the turn

- The Neko process, the XTest frame/input bridge, Vite on :3002 and the
  localhost.run SSH tunnel all run inside this chat's cloud session.
- They work while the session runs. They do NOT survive the session ending:
  Neko stops, and the tunnel URL stops with it.
