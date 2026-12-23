# Neko desktop Chromium and Cloudflare human check — 2026-12-20

## Result

The Cloudflare "Verify you are human" check on `https://freebuff.com/login` **passed** in Neko's Chromium after the launch was changed to normal desktop-browser settings. One tap through the input bridge (`POST /api/neko/input` at Neko screen pixel 509,292) changed the widget to a green check with the text **"Success!"**. The result was still "Success!" after waiting 20 seconds (frame captured 19:59:22 UTC).

Earlier, with the old flags (`--bwsi`, `--disable-gpu`, `--disable-software-rasterizer`, `--force-dark-mode`, `--disable-file-system`), the same tap produced "Verification failed. Retry".

Pictures:

- `neko-desktop-before-tap-2026-12-20.jpg` — sign-in page with the empty Cloudflare checkbox in the new desktop Chromium.
- `neko-desktop-after-tap-20s-2026-12-20.jpg` — same page 20 seconds after the tap, widget shows "Success!".
- `neko-app-browser-panel-login-2026-12-20.png` — LÉLU phone Browser panel showing the live Neko desktop view of the sign-in page.
- `neko-app-browser-panel-neko-live-2026-12-20.png` — LÉLU phone Browser panel in Reader view showing plain text of the same page (no Cloudflare box, not interactive).

## Chromium launch settings used

Written to `$HOME/neko-root/etc/neko/supervisord/chromium.conf` by `deploy/neko/rootless/desktop-chromium.sh`.

Environment added for the Chromium program:

- `TZ="America/New_York"`
- `LANG="en_US.UTF-8"`
- `LANGUAGE="en_US"`
- existing `HOME="/home/neko"`, `USER="neko"`, `DISPLAY=":99.0"`

Flags passed to `/usr/bin/chromium` (supervisord command, with the user agent quoted as one argument):

```text
--no-sandbox
--window-position=0,0
--display=:99.0
--user-data-dir=/home/neko/.config/chromium
--user-agent="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/155.0.0.0 Safari/537.36"
--lang=en-US
--accept-lang=en-US,en
--no-first-run
--no-default-browser-check
--start-maximized
--enable-gpu
--ignore-gpu-blocklist
--use-gl=angle
--use-angle=swiftshader
--enable-unsafe-swiftshader
--enable-webgl
--disable-dev-shm-usage
--hide-crash-restore-bubble
--remote-debugging-address=127.0.0.1
--remote-debugging-port=9222
--remote-allow-origins=*
```

Notes:

- The persistent profile directory is `/home/neko/.config/chromium` (inside the rootfs at `$HOME/neko-root/home/neko/.config/chromium`; about 153 MB with existing history/cookies). `--bwsi` was removed so the profile is not treated as a guest/browse-without-sign-in session.
- Removed old flags: `--bwsi`, `--force-dark-mode`, `--disable-file-system`, `--disable-gpu`, `--disable-software-rasterizer`.
- No automation flags: no `--enable-automation`, no `--headless`, no HeadlessChrome in the user agent, no `--mute-audio`. `--remote-debugging-port=9222` is kept only for LÉLU's localhost `/api/neko/inspect` and `/api/neko/navigate` bridge.
- Chromium version: `155.0.8059.79`. Output of `/json/version` confirmed `User-Agent` is the full desktop string above.
- Runtime check in a temporary Neko tab (closed afterwards): `navigator.userAgent` = the desktop string above, `navigator.webdriver` = `false`, `navigator.language` = `en-US`, `Intl` timezone = `America/New_York`, WebGL renderer = `ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)`.
- Neko's wrapper adds its own flags before these: `--show-component-extension-options --enable-gpu-rasterization --no-default-browser-check --disable-pings --media-router=0 --disable-dev-shm-usage --enable-remote-extensions --load-extension=` and then `--no-sandbox`.
- After editing `chromium.conf`, `supervisorctl reread` and `supervisorctl update chromium` were required; killing Chromium alone restarted it with the old cached flags (observed).

## App Browser panel

- In Neko live mode, LÉLU's phone Browser panel shows the real Neko Chromium desktop with the Neko input bar (`Type here for Neko...`, Send/Tab/Backspace/Paste). The Cloudflare widget had not painted in the first captured frame right after opening, then appears in the live frame.
- In Reader view, the same panel shows only plain extracted text: "FREEBUFF.COM · READER VIEW Sign in to Freebuff ... Continue with Google Continue with GitHub or Email Continue". It has no Cloudflare checkbox and cannot pass the human check.
- Therefore the human check must be done in the live Neko view, not Reader view.
- The Neko Chromium profile is persistent on disk, so a Freebuff sign-in completed inside Neko survives Chromium restarts as long as the rootfs profile directory is kept. Signing in on Heru's own phone browser does not copy cookies into Neko's separate server-side Chromium. The practical order is: use Neko live for the Freebuff sign-in now that the check passes, keep that profile, and use Heru's own phone browser for sites that work fine there.

## Live view restored — 2026-12-20 21:18 UTC

- Neko's Chromium (same desktop flags and `/home/neko/.config/chromium` profile), the frame/input bridge, Neko on :8080 and Vite on :3002 were still running. The old localhost.run tunnel (`d2c8d39bf61359.app.lhr.life`) had stopped and answered 502.
- A new localhost.run tunnel was started: `ssh -R 80:127.0.0.1:3002 nokey@localhost.run`. New public URL: `https://b6c3adc04248ea.app.lhr.life/`.
- Vite on :3002 was restarted with the new tunnel hostname in `LELU_ALLOWED_HOSTS` (plus the preview hostnames). `GET /`, `/neko/`, `/neko/frame.jpg`, `/neko/stream.mjpeg`, `/api/neko/status`, `/api/neko/client` and `/api/neko/inspect` all answered 200 over the public URL.
- The page in Neko is `https://freebuff.com/login`, title "Sign in to Freebuff", with the Cloudflare "Verify you are human" checkbox visible in the live frame.

## Live view restored after the cloud session ended — 2026-12-21 15:18 UTC

- The cloud session had ended, so every process was gone (Neko proot, Chromium, frame bridge, Vite, tunnel). `$HOME/neko-root`, `$HOME/proot`, `$HOME/neko-secrets.env` and the profile at `$HOME/neko-root/home/neko/.config/chromium` were still on disk. `node_modules` was gone and was reinstalled with `npm ci` from the lockfile.
- Started Neko with `deploy/neko/rootless/run.sh`, then the frame/input bridge with `deploy/neko/rootless/frames.sh`, then Vite on :3002 with `deploy/neko/rootless/proxy.sh` and `LELU_ALLOWED_HOSTS` holding the new tunnel host and the preview hosts.
- Chromium's first start failed: the profile still had stale `SingletonLock -> u94ca7ulz1-9447` from the previous session and Chromium reported the profile in use. Fixed with `supervisorctl stop chromium`, `rm -f .../chromium/Singleton*`, `supervisorctl start chromium`. No flag or profile change. `/json/version` shows `Chrome/155.0.8059.79` and the full desktop user agent.
- New localhost.run tunnel to 127.0.0.1:3002: `https://c6720c32bac14a.app.lhr.life/`. The old `b6c3adc04248ea` link answers 502 and is dead.
- Opened `https://freebuff.com/login` in Neko's Chromium with `POST /api/neko/navigate` on loopback. No sign-in was done.
- Checks over the public URL: `/` 200, `/neko/` 200, `/neko/frame.jpg` 200 (JPEG 960x540, 18 KB), `/neko/stream.mjpeg` streaming, `/api/neko/status` 200 (`reachable:true`), `/api/neko/client` 200 (`autoJoin:true`, `frameFallback:true`), `/api/neko/inspect` 200 (`url:https://freebuff.com/login`, title "Sign in to Freebuff"). The public frame shows the sign-in page with the Cloudflare checkbox.
