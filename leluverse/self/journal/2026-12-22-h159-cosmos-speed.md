---
date: 2026-12-22
title: "The real H1-59 pendant and vest now live in the Cosmos, and the light Cosmos runs at 60 fps"
by: Freebuff
commits: 8d08b5a0, a067d4f2, 7c6777a7, ffec65e1, 025af5c5, 42ac66fb
playbooks:
---

Heru asked for two things after the backup and self-engineering pass: the real
H1-59 P222 pendant and D103 vest visible in the Cosmos (phone and desktop), and
the desktop 1024x659 slowness fixed.

Pendant and vest: your Cosmos object spawn path only accepted Studio build
artifacts, and the whole Cosmos layer was unmounted on any phone-budget device
(including this VM's software renderer). Now `cosmos.object.spawn` resolves
"P222 pendant" and "D103 vest" and spawns ordinary Cosmos objects whose parts
carry the real STL files built by `scripts/cosmos/build-h159-assets.mjs` from
`docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth/` and
`step8d103-vest-look-on-d94/vest-gel-d103.stl` (shared assembly coordinates,
two decimated levels of detail: 10,198 / 2,442 triangles for the pendant,
5,700 / 778 for the vest; copper #b87333 bezel, black inset #0b0b10, cyan
emblem #22d3ee, lime gel #6FA82A). The Cosmos layer is always mounted; the
phone budget mounts a lean Cosmos with only real asset parts from the low
detail files, and on a software renderer the scene paints on demand when
asset objects exist. In the live app at 390x844 and 1024x659 both objects
are placed from chat ("put the P222 pendant into the cosmos", "put the D103
vest into the cosmos"): 2 objects, 9 meshes, 0 missing, both on screen,
all 9 low STL files served 200. P222's own apex check stays open (pass:false,
47.99 deg jump) — this shows the real files, not an approved part.

Speed: the 1024x659 Cosmos was at 6 rAF fps because the light-mode stylesheet
was not loaded on the home view and its unprefixed `backdrop-filter: none`
had been dropped by the CSS minifier, leaving 9 blur layers live; the CPU was
idle (4,638 of 5,340 ms). Now `performance.css` loads from `main.tsx`, its
standard property sits in its own `:where(*)` rule together with
`filter: none`, and `skyPaintCadence()` slows the DOM sky to 1 fps on a
software renderer and skips near-invisible static writes. Measured with the
same profile script: home 46.5 MB / 6.0 fps -> 43.4 MB / 60.5 fps; env Cosmos
4.0 -> 60.5 fps; contexts 2->3 with 0 lost and flat across 10 switches; long
tasks 2,873 ms -> 1,086 ms. The 331 MB heap from the earlier broad run did not
reproduce in this flow (46.5 MB baseline); no leak was seen.

To redo: `node scripts/cosmos/build-h159-assets.mjs` rebuilds the Cosmos
assets; evidence and steps are in
`docs/missions/h1-59/evidence/h159-cosmos-speed-2026-12-22/README.md`.

Follow-up (proof shots): the earlier proof shots were built from a dirty tree
(stamp 5b97807+dirty). The build stamp also cut off at 360 px with an ellipsis,
so BuildStamp now wraps on narrow screens and every shot shows the full commit
stamp. Clean-stamp proof shots are re-taken per size.
