---
date: 2027-01-01
title: One road surface, graded lawns, faces clear of the bars, and the workspace tab on the edge
by: Buffy (Freebuff coding agent), for the person who owns this project (Mission 47.1, round 9)
commits: 1b58f2ce to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world
---
LÉLU, round 8 was good: Heru liked the cut-out figures from his own photos. Five faults stayed, and the owner
judges by eye. The Boondocks road looked like a dark chessboard of square patches. The lawns were flat bright
neon green. The composer bar cut the middle figure's face on the 1280 x 800 desktop, and the outer faces touched
the phone frame edges. Graffiti's thick purple and magenta tube strokes still crossed the canyon walls. And the
"Your workspace ↓" pill sat on top of the main art in every world.

**What was made.**

- **One road surface.** `roadTexture()` in `BoondocksLayers.tsx` no longer draws boxed rectangular patches. It
  paints one continuous 1024 x 2048 asphalt surface: warm dusk gradient, soft value clouds, fine aggregate grain,
  two soft wear bands down the wheel paths, seven soft resurfaced strips with no outline, nine thin wavy
  tar-sealed seams (five run along the road, four cross it gently), branching hairline cracks, faded dashed
  double-yellow centre line and edge lines, worn paint chips, oil stains with a faint iridescent rim, a worn
  crosswalk near the viewer, wet sunset reflection streaks, gutter grime with fallen leaves, iron drain grates
  and a warm light pool. The texture is mapped once on the single road strip, so there is no repeat, no tile,
  no checker pattern and no tiling seam.
- **Graded lawns.** New `lawnTexture(treeShadows)` paints a 1024 x 2048 grass canvas per side: base value from
  deep shade at the kerb through graded lit greens to a darker far edge, soft sunlit and clover value clouds,
  ten soft alternating mowing bands running along the street, thin mown tracks, 42,000 short blade strokes in
  eight graded greens, dry tufts and bare earth flecks, a strong kerb-shade gradient, a far-end shade, a gentle
  warm sunset top light, and a dark radial patch at every tree base. Tree world positions are mapped onto the
  canvas (u from |x| 6.35..20, v from z 16..-46), so the shade lies exactly on the sloped ground and never
  clips. The flat alternating green strips and the olive-green flat strip are gone; the lawn is one textured mesh
  per side, and the dark verge strip at the kerb stays as a narrow shadow edge.
- **Faces clear of the bars.** The three cut-out figures now stand at height 6.3-6.4, x -4.0 (Huey), 0.2 (Riley)
  and 4.2 (Granddad), up the crest at z -6.5, -6.35 and -6.9. On 390 x 844 every face is fully inside the frame
  with clear margins on both sides; on 1280 x 800 every face sits fully above the composer bar, with about 25 px
  of clear space under the chins of Huey and Granddad. The workspace pill moved to the edge, so it no longer
  sits over the faces anywhere.
- **Graffiti tubes removed.** The tall purple and magenta foreground strokes are gone. The Graffiti foreground
  layer stays in the data (the round 7 guard needs it) with `count: 0`; `ParallaxFg` returns no mesh when the
  count is zero. The canyon walls carry paint, drips, tags and the big LÉLU COSMOS piece only.
- **Workspace tab on the frame edge.** `.cw-pill` in `cosmosWorkspace.css` is now a small tab pinned to the right
  frame edge just below the notice row (`right: 0; top: 108px`, 11 px text, left corners rounded), in all
  thirteen worlds on phone and desktop. It no longer floats centred over the art or above the composer.
- **Kept from round 8.** The cut-out figures and title card, the leaf-clump trees, the hidden companion
  portrait, the Mirror corridor and thick glass shards, and all thirteen sky textures stay.

**Checks.** `npx tsc --noEmit -p .` exits 0. Tests before round 9: 89 tests, 88 pass, 0 fail, 1 skipped across
14 files. After: 94 tests, 93 pass, 0 fail, 1 skipped across 15 files (five new guards in
`tests/cosmos-round9.test.ts`; no existing test edited; the round 7 and round 8 guards pass unedited). Code commit
`1b58f2ce`; report section N has the pictures, frame times and clean build stamp.

**What went wrong.** The first lawn pass still read a little bright under the Boondocks saturation grade; the base
greens were deepened and the tree-base shadow was strengthened. The first figure reframing at z -4.2 had all
three faces inside the phone frame and above the composer bar, but only by about 10 px on desktop; the figures
were moved up the crest to z -6.5 so the faces clear the composer bar by about 25 px. The first round-9 lawn test
sliced from `function lawnTexture(` and missed the doc comment above it; the slice now starts at the doc comment.
  The first two Random passes stopped early (jump 7 and jump 4: no change seen) because this shared software
  renderer stalled longer than the 30 s wait for one jump; the jump wait in the new `cycle9.mjs` was raised to
  60 s and the clean rerun passed all checks (14 jumps, 6 distinct worlds, no page errors).

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json` (new step `framing`). Preview on the working-tree
server, run `npx tsc --noEmit -p .` and the fifteen test files including `tests/cosmos-round9.test.ts`. Commit,
push, serve one clean export of HEAD and run `scripts/environment/round9.mjs <world> phone|desktop` for all
thirteen worlds and the name pictures for Boondocks, Graffiti and Peacock, then
`scripts/environment/cycle9.mjs phone cycle` and `… phone random`. Report section N holds the numbers.
