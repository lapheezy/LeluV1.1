---
title: Round 11 — whole figures above the composer bar, no chips on faces, cel-shaded bodies and a grass hill
date: 2027-01-01
branch: mission/47.1-generative-environment
---

# Round 11 — the five Boondocks faults Heru saw in the round 10 pictures

Heru said "Round 11" right after reviewing the round 10 pictures. Five faults, all five in Boondocks:

1. On `r10-boondocks-desktop.png` the "Talk to LÉLU..." composer bar cut the three figures at the waist.
2. The LÉLU, Leo, Virgo and Cancer star-sign chips sat on the Boondocks faces (LÉLU over Riley, Leo and Virgo
   over Granddad, Cancer near a tree).
3. The bodies looked like flat painted shapes next to the photo faces; the faces still looked soft at 3x zoom.
4. The lawn hill was one smooth ochre dome: no grass texture, no mowing bands following the contour, no
   patches, no walkway or kerb detail.
5. A yellow flame-like flare sat on the left tree on the desktop picture, as if the leaves were on fire.

Round 10's gains had to stay: no cut-out boxes, whole figures to the shoes with contact shadows, no bare
trunks, ochre/olive lawns, and Graffiti, Peacock and Mirror unchanged.

**What was made.**

- **Root cause of the "waist cut": the quad UV cropped the art.** `cutoutMaterial` in
  `src/app/scene/worlds/BoondocksLayers.tsx` mapped `vUv = (uv - 0.5) / CUT_PAD + 0.5`: padding the quad had
  been written as a zoom IN, so the top 4% (afro) and bottom 4% (shoe soles) were clipped and the figures
  were 9% too big. It is now `vUv = (uv - 0.5) * CUT_PAD + 0.5` — the transparent padding is drawn outside
  the art and the whole figure shows at exactly `height`, soles on `root.y`. No figure was shortened; the
  CAST heights stay 6.05-6.2.
- **Figures clear of the desktop composer bar.** With the full art showing, the figures stood just above the
  bar (y 458 on 1280 x 800). Camera `rotation.x` positive looks UP and moves the scene DOWN, so Boondocks
  now pitches 0.09 in `WorldStage.tsx` (`world.id === "env-boondocks" ? 0.09 : ... 0.13`), lifting the whole
  street ~31 px on desktop. The three figures now span y 282-407 on desktop with ~50 px clear space above the
  composer bar, and on the 390 x 844 phone they sit below the title card bottom (~y 249) and far above the
  chat bar top (y 664). The other twelve worlds keep pitch 0.13.
- **No star-sign chips on the faces.** Every zodiac label in `ZodiacSky.tsx` and the LÉLU core label in
  `CosmosLayer.tsx` now carries `data-cosmos-chip`. `BoondocksCharacters` runs a 240 ms guard that projects
  each figure's box through the live camera and hides every sign chip, the LÉLU chip and any other chip whose
  DOM rect overlaps a figure box (visibility hidden with `!important`), and restores them on unmount. Phone
  and desktop both clear; the guard only exists while Boondocks is mounted.
- **Cel-shaded bodies, show ink and palette.** `scripts/environment/boondocks-figures.mjs` now draws every
  garment with a clipping-path helper: flat base colour, clipped shadow side, clipped light side, highlights,
  ink fold strokes (creases at elbows, waist, knees) and the show's outer ink outline (15-16 px outer, 7-9 px
  folds at 1000 x 1600). Huey: olive jacket `#34432b`, black shirt `#1b1c19`, dark trousers `#2c2e27`, cream
  sneakers `#e9e1cd`. Riley: grey hoodie `#585d60` with a horizontal cream chest stripe `#e8e1ca`, jeans
  `#2a3247`, cream sneakers. Granddad: brown cardigan `#8f6547` with buttons, cream shirt `#efe7d2`, trousers
  `#3c3431`, brown loafers `#5c3a26`. Hands and necks are shaded on the shadow side and lit on the sun side.
- **Faces sharper by source treatment only.** The native u08 crop is now lifted with `modulate` and an unsharp
  mask at native resolution (`sigma 1.5`) before the existing Lanczos downscale, then a light second unsharp
  mask (`sigma 0.8`) after it. No upsample; every face box is still smaller than its crop.
- **Lawn hill.** `lawnTexture` is repainted at 2048 x 2048 with stronger dark/light value clouds, two crossed
  sets of mowing bands (soft lanes plus 15 contour-following curved bands with a mown edge), 30 irregular dry
  and clover patches, 110,000 blade strokes (longer and stronger toward the near edge), 520 grass tufts, 110
  clover and wildflower specks, worn dirt and gravel where grass meets the kerb, and anisotropy 16. The street
  gains joint ticks on the kerb stones and slab joints on the garden paths. Two foreground flagstone walkways
  (8 jointed slabs each, lit top edge, shaded lower edge, ink joint) run from the kerb into the left and right
  lawns at the visible mid-slope (z 5.4 and 1.4).
- **Flare removed.** The flame on the left tree was the Boondocks `form-galaxy` layer: an "inked" brush cluster,
  4200 points, radius 7.6, at world (-11.5, 15.5, -20) — right over the left tree. Round 7's test needs that
  layer to keep `form: "inked"`, so it stays but is now a small soft golden sun-dust cluster (900 points,
  radius 2.1, colours `#ffe7bd`/`#ffcf94`, opacity 0.3) high in the sky by the sun at (11, 27.5, -70).
- **Also repaired (pre-existing type breaks blocking tsc exit 0).** `ArrangePanel.tsx` two label maps missing
  `};` (commit `2cdc6763`), missing `softTexture()` helper in `World3D.tsx` (used by `Clouds`), `HazeBands`
  missing its `scale` prop, `MirrorLayers.tsx` uniform type, one unused `BLUE` in `GraffitiLayers.tsx` and an
  unused local in `BoondocksLayers.tsx`.

**Checks.** `./node_modules/.bin/tsc -b --force` exits 0. Tests before round 11: 100 tests, 99 pass, 0 fail,
1 skipped across 16 files. After: 106 tests, 105 pass, 0 fail, 1 skipped across 17 files; the new file is
`tests/cosmos-round11.test.ts` (six guards: UV expansion and unshortened CAST; Boondocks-only pitch 0.09;
marked chips and the Boondocks hide/restore guard; cel shading, ink weight, palette, native sharpen and
asset sizes; 2048 lawn, contour bands, patches, tufts, flowers, kerb dirt, walkways and kerb joints; sun-dust
galaxy with the old flare transform gone). No existing test was edited; round 7, 8, 9 and 10 guards pass
unedited. All 29 round 11 pictures (13 phone, 13 desktop, 3 name-phone) were taken on one clean export of
`20bd2612` (stamp `LÉLU 20bd261 … development … built 2027-01-01 15:50Z`, no `+dirty`). Phone frames are
mostly 17 ms with occasional software stalls (boondocks p95 50 ms, one 683 ms frame); `round11-frames.txt`
holds the per-world lines. Cycle (13 worlds in order, back to Ocean) and Random (14 jumps, 8 distinct worlds,
never repeating, Natural 2.4 s) both passed on the same clean build.

**What went wrong.** The first pitch fix went the wrong way (0.16 instead of 0.09), because positive
`rotation.x` looks up and moves the scene DOWN; the desktop crop caught it. The first lawn patch pass replaced
round 10's palette literals, which the round 10 test reads in the lawn slice; the exact hex/rgba tokens were
put back with stronger alphas. Riley's first hoodie stripe ran diagonally like a sash and his right sleeve
shadow was accidentally blue (`#41478a`); the stripe is now horizontal and the sleeve shadow grey. Three clean
runs failed transiently on the software renderer and were rerun alone on the same build: doodle phone (stayed
on flower past the 70 s settle limit), flower desktop (same), boondocks desktop (60 s screenshot timeout), and
the boondocks desktop retake replaced a Storm-weather shot with a Rainbow-weather one. One Cycle run hit the
timeout just before the loop returned to Ocean; the rerun passed all 13 changes.

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json` (new step `faults11`, after `figures`). Rebuild
the cut-outs with `node scripts/environment/boondocks-figures.mjs`, preview on the working-tree server, check
figures and faces at 3x zoom, run `./node_modules/.bin/tsc -b --force` and the 17 test files including
`tests/cosmos-round11.test.ts`. Commit, push, serve one clean export of HEAD and run
`scripts/environment/round11.mjs <world> phone|desktop` for all thirteen worlds plus the name pictures for
Boondocks, Graffiti and Peacock, then `scripts/environment/cycle11.mjs phone cycle` and `… phone random`.
Report section P holds the numbers and commit SHAs.
