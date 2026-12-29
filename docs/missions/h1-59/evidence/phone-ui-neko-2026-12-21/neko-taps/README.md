# Neko tap-through on the Pinggy link (2026-12-21 ~20:14–20:18 UTC)

Browser used: Neko's own Chromium, driven with `/api/neko/input` and read with `/neko/frame.jpg` and `/api/neko/inspect`.
The preview host needs Heru's signed session, so Neko used the Pinggy fallback link: https://rrjvb-51-81-166-86.run.pinggy-free.link/ (after it rotated at 19:56 UTC). Neko's window is its normal desktop size (1280x720, frames are 960x540), not 390x844.
The Neko page DevTools socket did not answer Runtime.evaluate or Page.captureScreenshot, so hit tables (elementFromPoint) and DOM rects could not be read; proof is the frames before and after each tap.

## Frames and taps
| Frame | What it shows | Tap that produced it |
|---|---|---|
| `00-pinggy-caution-frame.jpg` | Pinggy "Caution … Enter site" screen inside Neko | Before any tap |
| `01-after-enter-site-frame.jpg` | LÉLU first-byte loading screen ("LÉLU is loading…") while modules compile | Click "Enter site" at Neko x=570 y=437 (image 427,327) |
| `02-home-or-boot-frame.jpg` | Home drawn inside Neko on Pinggy: Live link badge, composer with +, Send, Spatial; no boot screen | None (page finished loading) |
| `03-plus-tap-frame.jpg` | Corrupted stream frame (noise) after the + tap | Click + at Neko x=372 y=488 (image 279,366) |
| `04-plus-tap-frame-retry.jpg` | + changed to × and the "Add to the message / Open inside the Cosmos" sheet is open; stream has noise but sheet is readable | Same single + click, retry frame 1 s later |

## Proven
- App opens inside Neko on the Pinggy link after one "Enter site" tap.
- Loading screen shows first, then home draws.
- `+` sheet opens on the first tap (frames 02 before → 04 after).

## Not done yet (stopped at the 5 minute clock)
- Chat workspace, thread list, opened thread, Chat Universe, chat variant, Cosmos, workspace, Browser panel, back to chat, and the chat run `open freebuff in neko`.
- 9-point elementFromPoint table and per-row hit results: not possible through the Neko page socket here; the input bridge has no DOM read.
- No frame after home was clean without stream noise; the frame stream needs a clean capture.


---

# Run 8 — UI event log (2026-12-21 ~20:18–20:24 UTC)

## What was added
- Client hook `src/core/UiEventLog.ts`, started from `src/main.tsx`: logs a tap on any button/tab/thread row (label + route), route changes (`from`, `to`, ms), views that fail to mount (`mount_error`, component name + error, from `GenesisErrorBoundary`), and uncaught errors/rejected promises. Each entry has `ts`, `vw`, `vh`, `dpr`. Posts in batches every 2 s; a tap is never blocked. No message text, audio, or secrets.
- Server side in `plugins/nekoApi.ts`: `POST /api/ui-log` appends JSON lines to `/tmp/lelu-ui-log.jsonl` (rotates at 2 MB to `.1`); `GET /api/ui-log` returns the last 200 entries as JSON. Typecheck passes.

## Proof in Neko (Pinggy fallback link, Neko desktop window 1280x633 dpr 1)
- `05-ui-log-home-frame.jpg`, `06-ui-log-home-ready-frame.jpg` — app opened in Neko; route entry logged.
- Tap `+`: `07-ui-log-plus-sheet-frame.jpg` — tap logged as `Chat controls`.
- Tap `Chat workspace`: `08-ui-log-chat-workspace-frame.jpg` — tap logged as `Chat workspace`; the sheet stayed open (only the hint changed to "Conversation") and no view/route entry followed. The log shows the failed tap as a tap entry with no change after it.
- `09-ui-log-json-picture.png` — picture of `GET /api/ui-log` JSON returned through the preview host.
- `ui-log-from-neko.json` — the exact 3 entries from this run.

| # | type | label/to | route | ts | viewport |
|---|---|---|---|---|---|
| 1 | route | to `/` | `/` | 2026-12-21T20:21:53.491Z | 1280x633 dpr 1 |
| 2 | tap | Chat controls | `/` | 2026-12-21T20:22:23.347Z | 1280x633 dpr 1 |
| 3 | tap | Chat workspace | `/` | 2026-12-21T20:22:34.866Z | 1280x633 dpr 1 |

## How to report a broken tap
1. Use the app on your phone and notice the tap that did not work.
2. Tell me the time and the button you tapped.
3. I read `GET /api/ui-log` and match the tap entry with the route or error that follows it (or does not).

## Not done yet (5 minute clock)
- Chat variant and thread tap in Neko were not done after Chat workspace showed no change.
- Pinggy fallback link: https://rrjvb-51-81-166-86.run.pinggy-free.link (rotated 19:56 UTC; check `/api/public-link` for a newer one).
