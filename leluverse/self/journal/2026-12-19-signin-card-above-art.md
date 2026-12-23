---
date: 2026-12-19
title: Sign-in card sits above every decoration and beside the live view
by: Buffy (Freebuff)
commits: [e31bbb73, 8aa659a3]
playbooks: []
---
# Sign-in card above artwork

Continued on `mission/h1-59-universal-visual-engineering` from `fd9d96c0`.

## What was done
- Found why the crystal hologram covered the side card in picture 16: the LÉLU companion (`data-testid="lelu-companion"`) is `position: fixed; z-index: 145`, above the Browser module window at z 101. Setting the module's `zIndex` via `applyModuleLayout` did not lift the module host (still 101).
- Fix: the side sign-in card now renders in a React portal on `document.body` at `z-index: 2147483000`, fixed at the right edge of the stage measured by `getBoundingClientRect` and kept in sync with `ResizeObserver`/`resize`. The stage reserves `card width + gap` as right padding, so the page/video iframe ends before the card: the card sits beside the live video or page, never over it, and never under art.
- Real-app check on clean head `8aa659a3`: side card `x 642 w 320 z 2147483000`, companion z 145, iframe right edge 632; `document.elementFromPoint` hits the card text at card points, `BUTTON:I've signed in — retry` at Retry and `BUTTON:Cancel` at Cancel; LÉLU password inputs 0.
- Picture `docs/missions/cosmos-infinite/evidence/wp06/16-browser-opened-on-signin-page.png` recaptured with footer `LÉLU 8aa659a`; card fully readable, no art over it.
- Typecheck exit 0; focused tests 23/23.

## What went wrong / limits
- First attempt (zIndex via `applyModuleLayout`) did not change the window's computed stacking (module host stayed z 101); `raiseModule`/`applyModuleLayout` z-index is not the host stacking level. Portal solved it.
- The first check after the portal rendered too early (`cardBox` not set yet); the card appears once the effect measures the stage.
- Picture 16's in-app iframe is still blank because freebuff.com refuses embedding. The typeable Freebuff sign-in page needs the live Neko path, still blocked here (no Docker/root/X11/Neko binary).

## How she can redo it
Follow WP06. Open Browser on freebuff.com/account, click Read for Lélu, press "Open the Browser window to sign in", type details in the browser window, press "I've signed in — retry".
