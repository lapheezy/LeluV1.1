# D124 — smooth gel silhouette from a 0.15 mm distance field (guard PASS)

Clock start 2026-12-20T15:07:28Z. Branch `mission/vest-pendant-looks` from `004986b7`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Guard: PASS
- 16 open holes (32 raw openings). Width 405.0 mm, height 519.6 mm. One watertight gel body (1 STL component). 11 parts all watertight, 0.0 mm2 overhang. Max relief thickness change within 2 mm (z span 12.8 mm on 12 mm nominal, 1.0 mm relief each side halved from D123). Run 278.8 s; report after 5 minutes.

## What was built
- Silhouette taken from the D121 gel STL top view on a 0.15 mm grid, signed distance field (inside minus outside), light Gaussian smoothing (sigma 0.15 mm), marching squares at level 0, loops stitched, 3 Chaikin passes each.
- 33 closed contours: 1 outer + 32 holes. Mask area 97,044.4 mm2. Rescaled to 405.0 mm.
- Hole widths (mm, sorted): 6.6, 6.6, 10.2, 10.2, 10.4, 10.5, 10.7, 10.7, 20.0, 20.1, 22.0, 22.0, 23.4, 23.5, 23.5, 23.5, 30.5, 30.6, 31.0, 31.1, 31.8, 31.8, 33.4, 33.4, 33.6, 33.6, 42.6, 42.6, 55.0, 55.1, 60.9, 60.9. 16 open at 25 mm or more.
- Mesh: boundary segmentized at 0.6 mm, interior grid 1.0 mm, Delaunay, 6 mm lip radius (RR 6), height = sqrt(36 - (6-d)^2), floor 0.3. Same relief field as D123 at half amplitude (noise 0.4 mm, 90 dimples 0.6 mm, faded 8 mm from edges) so top+bottom thickness change stays under 2 mm. 782,328 faces, debris 7,608 faces dropped, watertight.
- Surface check: wall vertices along a drip move smoothly, for example x 155.48, 155.51, 155.54, 155.57, 155.61 at y 3.35, 3.40, 3.44, 3.48, 3.52 mm. The 2D silhouette is smooth, no staircase.
- Same D123 material, shading, light, contact shadows and render settings (24 px/mm raster, box-downsample 3x to 8 px/mm). Same D123 parts copied unchanged (beveled, studs raised 2 mm, leaf 1 mm).

## Render
- Front 3368 x 4285 px, drip zoom 768 x 1056 px, junction zoom 900 x 900 px. Triangles 782,328 + parts. Front raster 99.9 s, zooms 17.4 s, mesh 10.8 s, total 278.8 s.
- Pictures: D124-vest-front.png, D124-vest-front-vs-reference.png, D124-zoom-drip.png, D124-zoom-band-junction.png; job-d124-report.json; vest-front-d124.stl; part-*.stl. Opened all three requested pictures.

## What still does not match
- In the drip and junction zooms the edge still shows a fine scalloped pattern. The geometry is smooth (vertex sequence above), so this is shading: the lip triangles between the 0.6 mm boundary points and the 1.0 mm interior grid are thin slivers, and their vertex normals alternate along the rim. A regular 0.6 mm ring of triangles along the lip, or area-weighted smooth normals computed on a finer rim, should remove it.
- Relief is still gentle on the 22 mm bands (8 mm fade). No refraction, no belt or straps.

## Slowest step
The 24 px/mm front raster, 99.9 s of the 278.8 s run (782k triangles). One run; the report came in about 7 minutes after the clock start.
