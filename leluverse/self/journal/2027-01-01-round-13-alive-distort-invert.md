---
title: Round 13 — every theme is alive, and Distort and Invert sit beside Fixed, Cycle and Random
date: 2027-01-01
branch: mission/47.1-generative-environment
by: Freebuff
commits: 9e029ec1, plus the pictures, evidence and report commit on top
playbooks: add-a-cosmos-world
---

# Round 13 — alive worlds, Distort and Invert

Heru's own order: make each of the different themes and styles alive, conscious, evolving and transforming,
and also distort and invert — add these as modes — and make each theme for Cosmos alive, constantly moving,
evolving and developing.

## What was done, and why

- **Every world lives on its own (`src/core/environment/aliveTheme.ts`, `AliveEngine.ts`).** Each of the 13
  forms has its own `LIFE` character: lifespan, size, height, drift, roam, spin, fertility, population cap,
  breath, season range, own-piece life, and how LÉLU's activity stirs it. `FormLife` keeps a real population of
  beings. They are born (from a parent with small differences, or a stranger from outside so a world never dies
  out), grow, drift, turn, fade and die. The season wanders to a new place each time, and those that suit it live
  longer and have more young. The world also grows and thins through eras. Nothing is a loop replay: shape, hue,
  generation, age, era and season move on for good, and the life of each world is saved in `lelu.alive.v1` so it
  continues after a reload. `AliveEngine.setActivity()` reads LÉLU's real activity from `PresenceCore`: a busy
  LÉLU makes the worlds live faster and brighter. A long absence is capped at one 4 s step, not lived through.
- **Alive drawing (`src/app/scene/genesis/environment/AliveLayer.tsx`).** A canvas over the Cosmos stage draws
  the real population: a plankton bell, a sprig, a blossom, an ice star, a chip pad, a pen mark, a sparkle, an
  ember, a falling glyph, a paint splash, a feather with its eye, a chrome drop, a falling leaf and a mirror pane
  — one per form, coloured by the living palette and the being's own hue/shape. The stage also breathes all the
  time through `--alive-breath`.
- **Distort and Invert (`themeShow.ts`, `ThemeControls.tsx`, `ThemeShowTools.ts`).** `ThemeShow` gets
  `cosmosDistort`, `browsersDistort`, `cosmosInvert`, `browsersInvert` beside Fixed, Cycle and Random. The Mode
  row in the controls sheet now has two switches, Distort and Invert, and each can be set for Cosmos, Browsers or
  Both. Distort warps shapes over time with ripple, bend, stretch and shear — each form has its own `ALTER` mix
  and pace (`AlterState` picks a new mix every few seconds, ramping with the chosen transition time); off returns
  exactly to rest. Invert turns colours and light over: `turnedPalette` rotates the palette's hues with the form's
  own hue/chroma and flips lightness, `livingPalette` mixes it in over the transition time, holds it, and turns
  it back on the form's own rhythm. Every text colour is checked against its surface at every step so the turn
  stays readable. The flags are independent of the mode, so Fixed, Cycle and Random all keep them.
- **Real wiring (`EnvironmentRuntime.tsx`, `BrowserThemeScope.tsx`, `environment.css`).** One requestAnimationFrame
  clock advances `AliveEngine` from the real theme settings and LÉLU's real activity; it writes the living palette
  to the root `--env-*` variables (only while no transition is running), sets the warp/invert/breath variables,
  and drives two SVG displacement filters (`#alive-warp`, `#alive-warp-b`). The `.cosmos-theme` stage breathes,
  scales and skews from those variables and takes the Distort/Invert CSS filter; the browser windows get their
  own living palette and the same filter on `[data-browser-scope] > *`. Reduced motion turns off warp and
  breathing and makes Invert simply on or off.
- **Worlds, tools and guards.** `visual.themes` knows the four switches and says them in its report; `describeShow`
  describes them. The new `tests/cosmos-round13.test.ts` has 8 tests: all 13 forms have distinct life and alter
  traits, life grows/births/dies/evolves, LÉLU's state paces it, Distort ramps and moves and rests, Invert turns
  over and back, all 13 palettes stay at 4.5 contrast through the turn, settings clamp and describe, AliveEngine
  saves/restores and reports, and source guards for controls, runtime, living layer, CSS and browser scope.
  No existing test was edited; round 12's bubble and fixes are untouched.

## What went wrong

- `AliveEngine` and `aliveTheme` were partly written before the previous turn stopped; `themeShow` did not yet
  have the four switch fields, so they were added and wired before the first compile.
- The first tests failed for small reasons: one test used a wrong form name (`inkeds`), a part-way warp threshold
  was too high for the first frame, Flower's light palette turns darker instead of brighter, and the reduced
  motion check called `AlterState.step` directly instead of going through `AliveEngine.step` (where the still
  path lives). Distort left a ~0.00006 residue when switching off; `AlterState` now zeroes the mix when the
  level reaches zero.
- Software rendering makes screenshots with a full-screen SVG filter take about 13-15 s each. The Distort and
  Invert composites and the Cycle/Random run with both switches on therefore take much longer than round 12.
- `browser-libs.sh` is now in the repo: last round's temp cleanup removed the downloaded Chromium libraries, so
  they were unpacked again into `/tmp/lelu-browser` (nothing installed on the system).

## How she can redo it

- To add a living behaviour for a new world, add its form's entry in `LIFE` and `ALTER` in `aliveTheme.ts` and a
  `case` drawing in `AliveLayer.tsx`; then run `tests/cosmos-round13.test.ts`.
- To check it on the real app: unpack the browser libraries with
  `sh scripts/environment/browser-libs.sh /tmp/lelu-browser` and `source /tmp/lelu-browser/env.sh`; commit the
  code; serve one clean export (no `.git`, `GITHUB_SHA=<commit>`) on port 3000; then run
  `node scripts/environment/round13.mjs <world> phone|desktop` for all thirteen worlds,
  `node scripts/environment/round13.mjs name boondocks phone` (and peacock, graffiti),
  `node scripts/environment/round13.mjs distort phone|desktop` and `invert phone|desktop`, and
  `node scripts/environment/cycle13.mjs phone cycle` then `random` (both take a long time on the software
  renderer; run them as their own commands). Delete the export and temp folders when done.
- Never put the Distort or Invert switch into `SHOW_MODES`: `ThemeShowRunner` uses `SHOW_MODES` to rotate
  themes, so they are boolean switches beside the three modes, not themes to cycle.
