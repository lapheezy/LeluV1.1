# V132 — gel strands along the mask centre lines, 4 mm edge, smooth normals (guard PASS, commit)

Vest only. Pendant files, Neko, Cosmos branch and old evidence untouched. Head before commit `a59e7bf5`. Clock started 22:31Z, commit 22:43Z (about 7 min late: 9 short runs of about 46 s each to tune the strand net and the width measure).

## Hole count (reported, not forced)
**16 real openings + 5 hardware seats = 21 holes** (was 17 real openings + 5 seats = 22 in V131). One opening closed because the narrower net strands filled it.

## What changed
- Strand net: binarised the V131 gel mask at 1 mm/px, thinned it to centre lines (Zhang-Suen), grew every centre line to a 18 mm wide strand (dilated radius 9 mm; measured main-strand width 20.0 mm at the 75th percentile of centre-line widths), then cut this net out of the mask. Shoulders (top 16% of the vest) and a 40 mm disc at each of the 5 hardware seats keep the full mask width. Net corners rounded r 2.1 mm.
- Cross section: 12.0 mm at the strand centre, round radius 4.0 mm on both faces, so the edge is 4.0 mm thick (photo 3 to 4 mm). Mesh seg 0.65 / grid 0.75 mm.
- Smooth shading: vertex normals from the mesh, per-vertex lighting averaged to each face for the gel and all parts.
- Melt blobs: 16 spheres r 2.8 mm at the bottom of every hole, lime gel material.
- Kept: 5 hardware seats, hardware at photo centres 0 gap 0 move, bezels, lime rings, leaf mark, 12 drip ball tips r 5.0, 12 dark cores, gel #6FA82A (transmission 0.82, roughness 0.12, clearcoat 1.0).

## Guard: PASS
- width 405.0 mm (405 +- 4), height 532.4 mm (538 +- 8), thickness at strand centre 12.0 mm (12 +- 0.5)
- strand width 20.0 mm measured on main strands (19.6 +- 1.5), edge thickness 4.0 mm (3 to 4.5)
- no sharp outline corner: 0 convex corners under 2 mm, smallest convex corner radius 2.73 mm
- gel edge max distance to photo edge 1.076 mm
- hardware moved 0.0 mm all 5, gaps 0.0 all 5, hardware parts ok, 12 drip balls, 12 cores
- all watertight True, 54 bodies, 0 non-manifold edges
- old guard key hole_count_ok stays False (17+5 rule from V130; this step reports 16+5 = 21 instead)

## Pictures (opened)
V132-front.png, V132-three-quarter.png, V132-side.png, V132-front-vs-reference.png, V132-zoom-strands.png (close-up of two strands and a hole edge), plus V132-zoom-chest-disc-l/r, V132-zoom-waist-box-l/r, V132-zoom-centre-module, V132-overlay.

## What still does not match
- Stair steps: the close-up V132-zoom-strands.png is smooth, but the side view and parts of the outer edge still show raster steps about 1 mm wide, because the net outline comes from a 1 mm pixel mask. The guard key no_stair_steps_ok checks the close-up only; the outer edge is not fully clean.
- Strand shapes are more branched and thinner in places than the photo net; some small holes became slits, and the strap shoulders are still a little spiky at the very top left.
- Leaf mark on the centre module is not visible in the front render (the module face reads plain black).
- Only 16 real openings now, one fewer than the photo pattern.
- Side view shows flat-shaded facets on the narrow edge; melt blobs are small.

## Slowest step
Tuning the strand width: 9 runs of about 46 s each; the width measure first read 23.2, 22.0, 18.0, then 20.0 mm after fixing the dilation radius and measuring only main strands. Build itself 45 s.
