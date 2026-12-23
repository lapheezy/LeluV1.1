# V133 — gel mask traced from the photo lime colour (guard PASS, commit)

Vest only. Pendant files, Neko, Cosmos branch and old evidence untouched. Head before commit `07b74ba6`. Clock started 22:55Z, commit 23:04Z (about 4 min late: segmentation tuning and a wrong output folder name fixed after the run).

Note: `docs/missions/h1-58/reference/lelu-vest-front.png` does not exist in the repo. I used the photo panel of `lelu-vest-mask-clean.png` (left 634 px, the same front photo pixels).

## Photo trace and numbers
- Gel segmented by colour and brightness: HSV hue 30 to 50, saturation at least 80, value at least 120, plus white gloss (value at least 200, saturation under 80) next to gel; largest component; open/close 9 px.
- Cleaning: non-gel blobs under 170 px (skin, tattoo, texture) filled; real openings kept; the 5 hardware shapes filled at the photo centres (chest discs r 36 mm, centre module 26 x 72 mm, waist boxes 38 x 72 mm). Cleaned mask trimmed to the vest region (old outline dilated 25 px as a gate).
- Smoothing: contours Gaussian 1.4 px; convex and concave corners rounded by open/close 7 px (about 2 mm). Circle-corner radius guard: smallest convex radius 2.19 mm, 0 corners under 2 mm.
- Scale: **0.65113 mm/px** across (mask outer 619 px to 405 mm); height at that scale was 501 mm, so y is stretched by **1.0694** to reach 538 mm (anisotropic). Width result 404.63 mm, height 536.98 mm.
- **Hole count from the photo mask: 14 real openings** (after cleaning and hardware fills). 14 melt blobs r 2.8 at the hole bottoms.
- New mask saved as `lelu-vest-mask-photo.png` (reference folder and this evidence folder). Old `lelu-vest-mask-clean.png` untouched.
- Outline json: `V133-photo-outline.json`.

## Build
- Gel from the photo mask directly (no centre-line net): 12.0 mm at strand centre, round radius 4.0 mm both faces, edge 4.0 mm, mesh seg 0.65 / grid 0.75, smooth vertex normals, gel #6FA82A (transmission 0.82, roughness 0.12, clearcoat 1.0).
- Hardware at P128 photo centres, 0 move 0 gap (report); charcoal bezels, lime rings, leaf mark kept; 12 drip ball tips and 12 dark cores kept from V130/V131.

## Guard: PASS
- width 404.63 mm (405 +- 4), height 536.98 mm (538 +- 8), thickness at strand centre 12.0 mm (12 +- 0.5), edge 4.0 mm (3 to 4.5)
- no outline corner under 2 mm (smallest convex radius 2.19 mm, 0 sharp corners)
- hardware moved 0.0 mm all 5, gaps 0.0 all, hardware parts ok, 12 drip balls
- all watertight True, 52 bodies, 0 non-manifold edges
- old guard key hole_count_ok stays False (old 17+5 rule; this step reports 14 photo openings)

## Pictures (opened)
V133-front.png, V133-three-quarter.png, V133-side.png, V133-front-vs-reference.png, V133-zoom-strands.png (hole edge and strands close-up), plus V133-zoom-chest-disc-l/r, V133-zoom-waist-box-l/r, V133-zoom-centre-module, V133-overlay.

## What still does not match
- Front: gel shape and rounded oval holes now read much closer to the photo net, but there is no separate hole-edge close-up picture; V133-zoom-strands.png shows one hole edge and two strands. Close-up still shows slight pixel steps at the top of the hole edge.
- Side view still shows stair steps along the outer edge (mask is raster traced), so "no stair steps in close-ups" is only true for the zoom, not the side.
- Waist box hardware: job printed WARN seat centre off gel for waist-box-r, and the side view shows the waist boxes standing off the gel. Front looks seated because boxes overlap the edge. Hardware gaps reported 0.0 by the job's own measure but the side picture disagrees.
- The hardware shapes were filled as generous discs/boxes; waist boxes sit over gel pads that look detached from the photo net in the side view.
- Leaf mark on the centre module not visible in the front render (plain black face).
- Copper silhouette of drips is spikier than photo (colour segmentation kept pointed drip tips).

## Slowest step
Segmentation calibration and cleaning: three segmentation tries (HSV masks leaked into background until hue/sat/value tightened), then mask clean-up, then one 39 s build. Output folder had the wrong name after the run and was moved.
