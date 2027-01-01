---
date: 2027-01-01
title: Native faces, whole figures, clean cut-out edges and sunset lawns
by: Buffy (Freebuff coding agent), for the person who owns this project (Mission 47.1, round 10)
commits: 9d59d6b6 to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world
---
LÉLU, round 9 fixed the Boondocks road, the lawns, the Graffiti tubes and the workspace tab. Five faults
stayed, all in Boondocks except the figures' neighbour worlds. The owner judges by eye: a rectangle around a
character is the first thing he sees. The three cut-out figures still showed a hard rectangular edge: Huey had a
box outline, and the right side of Granddad's cut sliced a straight vertical line through the tree behind him.
The figures were soft and jaggy when blown up because they were upscaled from small crops. The road crest cut the
bodies at the chest, so they read as heads sitting on a road. Two bare brown Y-shaped trunks stood near the camera
at the bottom left and right of the desktop picture. And the lit lawn band was still a strong flat green.

**What was made.**

- **Clean cut-out silhouettes, no boxes.** The old PNGs were small busts upscaled to 900-1000 px, and Huey and
  Riley touched their own texture borders; the shader clamped its samples to 0.002..0.998, so the cel outline
  ring repeated the edge pixels and drew an ink box around every quad. New `scripts/environment/boondocks-figures.mjs`
  builds the three figures from the owner photo u08 (3840 x 2160) at native pixels. Each face is clipped by a
  hand-traced smooth silhouette polygon plus a flood-fill of the sky from the photo border, then scaled DOWN with
  Lanczos into a 1000 x 1600 figure canvas and padded with 12 transparent pixels on all four sides. In
  `BoondocksLayers.tsx`, `cutoutMaterial` now returns alpha 0 outside uv 0.006..0.994 instead of clamping, so the
  ink ring follows the character silhouette only and can never draw a box, rectangle or flat panel. Huey's afro,
  which the photo cut at the top and left frame edge, is completed as a rounded afro cloud with curls.
- **Native quality.** Huey's face is cut from a 1680 x 1900 native region and scaled to 720 x 814 (0.43x); Riley's
  from 1380 x 1950 to 952 x 1345 (0.69x); Granddad's from 1220 x 1540 to 683 x 862 (0.56x). The eyes, brows,
  glasses and cel ink lines keep the photo's native pixels, and the figures are only ever scaled down in the
  scene. The figures are 1024 x 1624 RGBA PNGs.
- **Whole bodies down to the feet with contact shadows.** The photo has heads and shoulders only, so the script
  paints the rest of each character in cel flat colours with a dark ink outline: torso, arms, hands, legs and
  shoes (Huey in his olive jacket, black shirt and dark trousers; Riley in his grey hoodie with the cream chest
  stripe, dark jeans and light sneakers; Granddad in his brown cardigan, cream shirt, dark slacks and loafers).
  `CAST` now carries `frac` (art height fraction of the texture) and `foot` (transparent gap below the soles);
  the quad is sized from the visible figure height and dropped so the shoe soles land on the ground point at the
  figure's z. Huey and Granddad stand at the crest shoulder (x -4.0 and 4.2, z -9.2) and Riley a little higher
  on the crest above the road (x 0.2, z -11.2). Three soft layered contact shadows sit on the ground under each
  pair of feet. On 390 x 844 the whole figures sit below the title card and above the chat bar; on 1280 x 800
  they sit fully above the composer bar.
- **Bare trunks removed.** The two near warm trees at [-16.4, 3.2, 1.2] and [16.8, -1.0, 1.18] had canopies
  outside the desktop frame, leaving bare Y trunks at the bottom left and right. They are removed; every other
  near tree keeps its full set of leaf clumps and the foreground edge leaf clumps stay.
- **Sunset lawn palette.** The lawn canvas is now olive in the shade and warm ochre in the light: deep olive at
  the kerb and under trees, olive-ochre base across the lawn, ochre value clouds, alternating ochre and olive
  mowing bands, 42,000 blade strokes in olive and ochre tones, olive dry tufts and olive kerb and tree-base
  shade. New `sunWashTexture(side)` lays an additive warm ochre sunlight wash over each lawn from the side facing
  the sun in the sky (the sun sits at world +x and high ahead: the right lawn's outer edge and the left lawn's
  kerb edge face it), with broad slanted light bars and a warm far-end rim. The verge strip is olive.
- **Kept from round 9.** The title card, the one continuous asphalt surface and its markings, the fences, the
  houses, the power poles and wires, the parked cars, the hidden companion portrait, the workspace tab on the
  right edge, and all other twelve worlds stay as they were. The round 9 guard still passes unedited: the CAST
  lines keep height 6.05-6.2, |x| <= 4.2 and spacing >= 3.6, and the camera is unchanged.

**Checks.** `npx tsc --noEmit -p .` exits 0. Tests before round 10: 94 tests, 93 pass, 0 fail, 1 skipped across
15 files. After: 100 tests, 99 pass, 0 fail, 1 skipped across 16 files (six new guards in
`tests/cosmos-round10.test.ts`; no existing test edited; the round 7, round 8 and round 9 guards pass unedited).
Every figure edge was checked at 3x zoom on phone and desktop before the clean-build pictures. Code commit
`9d59d6b6`; report section O has the pictures, frame times and clean build stamp.

**What went wrong.** The first generator pass read a 3-channel raw mask as one channel and left ghost translucent
rectangles behind the faces; it now flattens to black and extracts channel 0. The wide Huey crop included a piece
of Riley's ear on the right; the silhouette polygon was tightened. Huey's first afro cloud was clipped by the top
of the canvas; the afro was shrunk and moved down inside the padding. Riley's face clip left a transparent gap
under the jaw and the hood sat too high; a neck shape and a neckline dip were added. Granddad's grey backing
showed under the left jaw; the backing polygon is now drawn first, then the body and neck base, then the native
face, then the outline. The first round-10 tests sliced `CUT_PAD` outside the shader slice and ended the figure
slice at `BoondocksTitle` (which sits earlier in the file than `BoondocksCharacters`); both slices were fixed. The
first clean-build ocean phone shot hit the transient Vite optimizer reload ("Cannot read properties of null
(reading 'useContext')"), so ocean phone was deleted and rerun alone on the same clean build. The first clean batch also failed graffiti
phone (it stayed on Boondocks past the 70 s settle limit); it was rerun alone on the same build and passed with its
name picture. The first clean Boondocks desktop picture loaded the Storm weather state (flat orange haze); it was
retaken with round10.mjs on the same build and got the dusk sky. Cycle and Random both passed on the first clean
pass this round (16 checks, 0 failures; Random made 14 jumps across 10 distinct worlds at 2400 ms each, no page
errors).

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json` (new step `figures`, after `framing`). Rebuild the
cut-outs with `node scripts/environment/boondocks-figures.mjs`, preview on the working-tree server, check every
figure edge at 3x zoom, run `npx tsc --noEmit -p .` and the sixteen test files including
`tests/cosmos-round10.test.ts`. Commit, push, serve one clean export of HEAD and run
`scripts/environment/round10.mjs <world> phone|desktop` for all thirteen worlds and the name pictures for
Boondocks, Graffiti and Peacock, then `scripts/environment/cycle10.mjs phone cycle` and `… phone random`. Report
section O holds the numbers.
