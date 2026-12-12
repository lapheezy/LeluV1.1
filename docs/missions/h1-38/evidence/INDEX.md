# Evidence index — every image in H1.38 / H1.39, and what each one really is

Two kinds of picture live here, and they must never be confused:

- **Real render.** A raster produced by running an SVG through a rasteriser (`sharp`, librsvg).
  The pixels are what the file says. The SVG is kept beside the PNG.
- **Reconstruction.** A picture built from a text log by a script, because no browser could start.
  It shows text that a run produced. It is not a screenshot of anything, and its own footer says so.

## Assembly sheets, re-rendered for the packaging parts (H1.39b)

The packaging part is now installed in the last assembly step of each product, so both assembly
sheets changed. Both were re-rendered from the SVG source with `scripts/h1-38/rasterise-drawings.mts`
at 2000 px wide and opened.

| File | Pixels | What changed in it |
|---|---|---|
| `pendant-assembly-before.png` | 2000 × 1406 | step 22: `PN-01 PN-17`, "Mass 41.8 ±1.5 g" |
| `pendant-assembly-after.png` | 2000 × 1406 | step 22: `PN-01 PN-17 PN-33`, "Worn mass 46.4 ±1.5 g" |
| `vest-assembly-before.png` | 2000 × 1406 | final step: `V-27 V-09` |
| `vest-assembly-after.png` | 2000 × 1406 | final step: `V-27 V-09 V-38` |

Inspected: the labels render as text, the 22 pendant steps and 24 vest steps are all present, and
nothing but the two packaging steps differs between before and after. These are renders of the SVG
the generator writes, not screenshots of an application.

## The pendant drawing package (H1.40)

Ten sheets, all generated from the package data by `scripts/h1-38/render-sheets.mts` and
`scripts/h1-38/render-pendant-drawings.mts`, then rasterised from the SVG at 2000 px wide and opened.
Every sheet carries a dimension table read from section 2 and a callout table read from the sheet
model, so the rows are the leaders.

| Sheet | Pixels | What it proves |
|---|---|---|
| `pendant-dimensioned-front.png` | 2000 × 1678 | The teardrop path, the window, the two wall features and the bail, each dimension ending on a drawn feature |
| `pendant-elevation-side.png` | 2000 × 1333 | Depth 9.5, wall 1.1, pane 0.7, bezel 1.6, module proud 1.6, pad proud 1.2 (hidden line, far wall) |
| `pendant-elevation-rear.png` | 2000 × 1167 | Back plate, four screws, four contacts, gasket land, pad length and width |
| `pendant-section-band.png` | 2000 × 1267 | A–A through the pad line: wall, cavity, pane, pad and contact in section |
| `pendant-section-cavity.png` | 2000 × 1452 | B–B on the centre line: pane, gasket, cell, thermal pad, board, back plate, and the cavity depth drawn open with a question mark |
| `pendant-detail-point.png` | 2000 × 1385 | R8 point at 4:1 and the pad stack with its 3 mm contact disc |
| `pendant-detail-bail.png` | 2000 × 1636 | Bail 8.5, bore 1.8, ring Ø6, eyelet Ø4, first link 4, and the worst case that forced the bore change |
| `pendant-detail-button.png` | 2000 × 1000 | Section through the right module at 8:1: cap Ø6, travel 1.5, pocket 1.2, boot wall 0.6, and the port beside it |
| `pendant-exploded.png` | 2000 × 1297 | All 34 bill lines with quantity and mass; the table is the bill |
| `pendant-wiring.png` | 2000 × 1280 | Every block on its rail, every net, with a callout row per block part |
| `pendant-assembly.png` | 2000 × 1366 | 22 steps with parts, checks and the test id each step triggers; a callout row per part |

Inspected: labels render as text, leaders end on drawn features, nothing is clipped, and the
callout table on each sheet lists exactly the parts its leaders name. The vest keeps its three
sheets, now with callout tables; its drawing package is the next piece.

## The vest drawing package (H1.40b)

Nine sheets, generated from the vest package data by `scripts/h1-38/render-vest-drawings.mts` and
`scripts/h1-38/render-sheets.mts`, rasterised from the SVG at 2000 px wide and opened. Each carries a
dimension table read from section 2 and a callout table read from the sheet model.

| Sheet | Pixels | What it proves |
|---|---|---|
| `vest-dimensioned-front.png` | 2000 × 1178 | Torso outline, six front nodes at 92 mm pitch, core module, chest 980, length 330, neck 170 |
| `vest-elevation-rear.png` | 2000 × 1178 | Six back nodes, core strap, buckle and webbing, armhole 240 |
| `vest-elevation-side.png` | 2000 × 1613 | Gel 3.5, doubled 7, core depth 14, protrusion 0.8, and the drape drawn open at `d-v-202` |
| `vest-section-gel.png` | 2000 × 1452 | A–A across one strand at 12:1: liner, gel, doubled crossing, dome, puck |
| `vest-detail-electrode.png` | 2000 × 1323 | Puck Ø34 × 11, dome Ø9, protrusion 0.8, stack height open at `d-v-204` |
| `vest-detail-connector.png` | 2000 × 1323 | Core 25 × 45 × 14, dock insert, pogo block, cable channel, buckle 38, webbing 20, buckle model open at `d-v-205` |
| `vest-exploded.png` | 2000 × 1365 | All 38 bill lines with quantity and mass; the table is the bill |
| `vest-wiring.png` | 2000 × 1320 | Every block on its rail, every net, a callout row per block part |
| `vest-assembly.png` | 2000 × 1391 | 24 steps with parts, checks and the test id each step triggers; a callout row per part |

Sheets relaid out after the first render: the front and rear elevations (tables moved below the
drawing), the side elevation (panel thickness exaggerated 5× and labelled), the gel section (12:1
instead of 4:1), the electrode detail (labels moved off the puck) and the connector detail (drawing
shifted right so the buckle label was not clipped).

The pendant assembly sheet was relaid out the same way in H1.41 to carry its test ids:
`pendant-assembly.png` is 2000 × 1366.

## The two galleries

| File | Pixels | What it shows |
|---|---|---|
| `gallery/pendant-sheets.png` | 2000 × 1845 | All 11 pendant sheets, in package order, each with its file name and title |
| `gallery/vest-sheets.png` | 2000 × 1433 | All 9 vest sheets, in package order, each with its file name and title |

Both are built by `scripts/h1-38/build-gallery.mts` from whatever the renderer last wrote, so a gallery
cannot show a sheet that no longer exists. Open the gallery first: it is the one picture that says
whether the package is complete.

## Why there are no browser screenshots (measured, not assumed)

`evidence/screens/run-0*.png` are reconstructions, not captures, for these reasons:

1. The Playwright headless shell in `.cache/ms-playwright` fails to start: `libglib-2.0` is missing
   and the sandbox has no root and no `sudo` (`no new privileges`).
2. The cloud browser refuses `http://127.0.0.1:*` and `file://` URLs, so it cannot open a local
   page or a local file.
3. `cloudflared` dies on its metrics port 7844 (`Error 1033`), so a tunnel to the local page cannot
   be raised either.
4. The preview host answers "This preview is private" for an unauthenticated fetch.

A reconstruction built from `run-log.jsonl` is the honest alternative: it reproduces the text the
run actually produced, and it is labelled as such in its footer and below.

## Frames from LÉLU's reproduction run (reconstructions)

Rendered by `scripts/h1-38/render-run-shots.mts` from `evidence/run/run-log.jsonl`, at 1440×900
(downsampled from 2880×1800). Each shows the stage's output text in the run console.

| File | What it shows | Kind | Pixels | Proves |
|---|---|---|---|---|
| `screens/run-01-pendant-read.png` | Stage 1 output: the pendant reading, ratios and chain paragraph | reconstruction | 1440×900 | The text of `lelu/01-pendant-read.md` came out of the run, before the H1.39 corrections |
| `screens/run-02-pendant-dimensions.png` | Stage 2 output: the P01–P36 dimension table, including the original P27 row | reconstruction | 1440×900 | The pre-correction P27 text and P23 = 3.2 mm, as she wrote them |
| `screens/run-03-pendant-components.png` | Stage 3 output: components, BOM lines, assembly steps | reconstruction | 1440×900 | Her pendant component and cost reasoning |
| `screens/run-04-vest-read.png` | Stage 4 output: the vest reading | reconstruction | 1440×900 | Her vest reading, which calls the web light-only |
| `screens/run-05-vest-dimensions.png` | Stage 5 output: vest dimensions | reconstruction | 1440×900 | Her vest numbers and their labels |
| `screens/run-06-verdict.png` | Stage 9 output: keep / fix / lose lists | reconstruction | 1440×900 | Her verdict, including L1 "chain link wire ≥ 3 mm" as it was then labelled |

## Drawing sheets, rasterised before the H1.39 repair (real renders)

Produced by `scripts/h1-38/render-run-shots.mts` when it rasterised the six SVGs as they stood at
H1.38. They are the "before" record of the drawing package.

| File | What it shows | Kind | Pixels | Proves |
|---|---|---|---|---|
| `screens/sheet-pendant-dimensioned-front.png` | The old pendant elevation: a rounded box for a teardrop body | real render | 1400×1008 | The defect: a 1:1 outline drawn for a 0.63 aspect part |
| `screens/sheet-pendant-wiring.png` | Pendant wiring sheet | real render | 1400×967 | 9 blocks and 13 nets as drawn from §5 |
| `screens/sheet-pendant-assembly.png` | Pendant assembly sheet | real render | 1400×984 | 22 steps as drawn from §4 |
| `screens/sheet-vest-dimensioned-front.png` | Vest elevation | real render | 1400×1008 | Vest dimensional layout |
| `screens/sheet-vest-wiring.png` | Vest wiring sheet | real render | 1400×967 | 11 blocks, 15 nets |
| `screens/sheet-vest-assembly.png` | Vest assembly sheet | real render | 1400×984 | 24 steps |

## The repaired drawing (real renders, before and after)

Produced by `scripts/h1-38/rasterise-drawings.mts` at 2000 px wide. The SVG source sits beside each
PNG. Both were rendered on 2026-12-12, the "after" file at 18:51 UTC after the teardrop rewrite.

| File | What it shows | Kind | Pixels | Proves |
|---|---|---|---|---|
| `drawings/pendant-dimensioned-front-before.png` | The H1.38 elevation, rasterised from `git show HEAD:docs/missions/h1-38/sheets/pendant-dimensioned-front.svg` | real render | 2000×1440 | What the old sheet said: a circle-ish envelope, no dimension attached to a real feature |
| `drawings/pendant-dimensioned-front-after.png` | The repaired elevation: teardrop with dome, tangent sides and R8 point; dimensions on height, width, point radius, bail, window height, waist, band-line width, pad and module | real render | 2000×1356 | `EEG-PENDANT-SPEC.md` §2 as a drawing: 40, 25, R8, 8.5, 23.1, 21.8, 17.4, 16.8, 11.2 |
| `drawings/vest-dimensioned-front-after.png` | The vest elevation, regenerated in the same run | real render | 2000×1440 | The vest sheet still renders after the H1.39 data changes |

The `.svg` files of all three are in the same folder, so every PNG can be re-rendered from its
source with one command:

    FONTCONFIG_FILE=$PWD/tmp/fonts.conf ./node_modules/.bin/tsx --tsconfig tsconfig.test.json \
      scripts/h1-38/rasterise-drawings.mts docs/missions/h1-38/evidence/drawings/*.svg

## Not pictures, but evidence

| File | What it is |
|---|---|
| `chain-derivation.md` | The arithmetic behind the 1.2 mm chain: link geometry, mass, break load, and the four gauges compared |
| `standards-and-costs.md` | The standard titles and the catalogue prices the packages were routed to |
| `run/run-log.jsonl` | One line per stage: prompt, provider, duration, output length |
| `run/provider-hops.log` | Every provider failure and fallback during the run |
| `run/live.html`, `run/index.html` | The live console page the run wrote, and its index |
