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

LIVE LINK: https://8f0e3bb6feca2b.app.lhr.life
