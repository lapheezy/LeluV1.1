# H1.21G images — index

Every file below is a real screenshot from Chromium at the stated pixel size.
None is a reconstruction. All live in this mission folder.

## WP05 — signed-in-state live click, 1440×900 (this turn)

Harness: `repair/wp05-signed-click.mjs`. Measurements and stored state:
`repair/wp05-1440x900.json`, `repair/wp05-state-*.json`.

| file | what it shows | kind | pixels | proves |
| --- | --- | --- | --- | --- |
| `repair/wp05-00-app-before-click.png` | the app at rest, before anything is seeded; the sign-in card is on screen because the browser has no session (recorded in `repair/wp05-SIGNIN-BLOCK.md`) | real screenshot, 2026-12-12T19:40:23Z | 1440×900 | the viewport is a true 1440×900 and no restore offer exists yet |
| `repair/wp05-01-before-click.png` | "Previous work available" panel at the bottom right with her model's opening line, "No, Not now" and "Yes, Restore"; the press centre (1363, 859) resolves to the button itself | real screenshot, 2026-12-12T19:40:36Z | 1440×900 | the offer is on screen and its buttons are not clipped; panel rect 340×196 at (1092, 696), right 1432, bottom 892, `fits: true`, horizontal overflow 0 |
| `repair/wp05-02-after-click.png` | after a real mouse click on "Yes, Restore": the conversation opens and her continuation bubble is present under the user's turn. Background renders as noise in this software-rendered browser; the conversation text is legible, so the frame is kept and labelled | real screenshot, 2026-12-12T19:41:02Z | 1440×900 | the click reaches the panel and appends ONE continuation; store 1 → 2 messages, event `alreadyPresent: false`, id `h121f-cont-f120b78c-…-u-1797104426493` |
| `repair/wp05-03-after-reload.png` | the same conversation after a full page reload: still exactly one user turn and one continuation, background clean | real screenshot, 2026-12-12T19:41:16Z | 1440×900 | the continuation survives the reload, once: localStorage snapshot and live store both hold 2 messages, journal drained from 4 entries to 0 |
| `repair/wp05-04-second-offer-1440x900.png` | the panel offered again after standing on the other conversation and reloading; it says "Composing her opening…" because the record changed | real screenshot, 2026-12-12T19:41:28Z | 1440×900 | a repeat offer is really made, so the second restore below is a real click, not a scripted call |
| `repair/wp05-05-after-second-restore.png` | after the SECOND real click on "Yes, Restore": still one user turn and one continuation, no second bubble | real screenshot, 2026-12-12T19:41:43Z | 1440×900 | the repeat does not speak twice: event `alreadyPresent: true` with the same message id, counts 2 → 2, `h121f-cont-` messages still 1 |

## WP03 — viewport blocker, 1440×900 (earlier turn, captured and viewed then)

| file | what it shows | kind | pixels | proves |
| --- | --- | --- | --- | --- |
| `repair/wp03-00-baseline-1440x900.png` | app baseline before the panel | real screenshot, 2026-12-11T21:56:54Z | 1440×900 | the browser holds 1440×900 |
| `repair/wp03-01-panel-1440x900.png` | the panel at 1440×900 | real screenshot, 2026-12-11T21:57:11Z | 1440×900 | panel on screen, buttons 89/110/110 px, not clipped |
| `repair/wp03-02-after-first-restore-1440x900.png` | after the first restore | real screenshot, 2026-12-11T21:57:19Z | 1440×900 | first continuation appended |
| `repair/wp03-03-after-repeat-1440x900.png` | after the repeat | real screenshot, 2026-12-11T21:57:31Z | 1440×900 | the repeat added nothing |
| `repair/wp03-04-panel-closeup.png` | close-up crop of the panel | real screenshot crop, 2026-12-11T21:28:18Z | 340×196 | panel contents legible at 1440×900 |
| `repair/wp03-baseline-1440x900.png` | earlier baseline frame | real screenshot, 2026-12-11T21:22:55Z | 1440×900 | viewport proof before the panel work |
| `evidence/wp03-01-real-viewport-1024x768.png` | the first real-viewport attempt | real screenshot, 2026-12-11T20:32:24Z | 1024×768 | the Cloud Browser could not hold 1440×900, which is why a local Chromium was used |

## Frames not used

`wp05-02-after-click.png` keeps a noisy background from the software renderer.
It was not thrown away because the conversation text and the new bubble are
legible and it is the only frame of that instant. The clean equivalent is
`wp05-03-after-reload.png`.
