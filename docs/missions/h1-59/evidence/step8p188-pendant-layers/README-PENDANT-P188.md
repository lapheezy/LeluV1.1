# P188 — pendant one 4x PIL mask per part layer (layer deviation guard FAILS, NOT committed)

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched. Head 78e3730b. Job 01:18-01:34, 580 s; one earlier crash at collections import (fixed). PASS False, no commit, no push.

## Result
guard pass False. layer_deviation total 142899, worst part-frame 24135, 0 of 73 layers with zero. layer_deviation_ok False, tooth_zero_ok False.
P185 keys all True: emblem_width_ok True (10.513 vs 10.51), line 0.45, bloom 0.15, frame gap 0.0, tip 1.092, height 40.0, glass 15.953, top 28.81, arc 0.103, band rows ok, body photo ok, copper on sides, watertight, 0 non-manifold (73 bodies), copper #B08060/#6B472F.
Old keys False as before and not in pass: chain_intersection_ok, band_even_ok, hole_centre_covered_by_ring, sides_overlap_ok, width_ok, neck_ok, body_width_19_72_pm_0_6_ok.

## What was done
- Raster fill loop replaced by per-part layer compositing: for each part (73 layers incl part-frame, black-inset, back-plate, module, eeg-strip, bail, jumper ring, 63 chain links), draw projected triangles into its own 4x L-mode PIL mask with ImageDraw.polygon, Image.BOX downsample to 1x coverage a, fill part colour at 1x (existing per-vertex fill), composite img = img*(1-a) + layer_colour*a in painter order.
- Smooth-ring front masks and union silhouette mask deleted. Bail hole comes from the mesh bore triangles (no hole polygon).
- Chain links each own layer from mesh projection; smoothed hull rings removed.
- Kept post effects on the composited image: per-pixel groove join, glass reflections, emblem glow, emblem core. Ring shadow block removed with the old loop.
- New guard: for each part layer, 4x mask boundary pixels vs the part's projected mesh triangle outlines (1 px lines at 4x); count boundary points more than 0.5 px from a mesh outline. Old inside/outside tooth counter dropped.

## Zooms opened at full size
- P188-zoom-glass-rim.png: mixed. The thin diagonal frame edge and the glass edge still show saw teeth. The lower copper strip edge (rounded corner) is smooth. Inside the strip, the embossed 'L' circle is soft/clean.
- P188-zoom-outer-edge.png: the outer rounded corner and the long outer silhouette edge are SMOOTH now - no saw teeth there. A small saw-toothed patch remains at the top-left (bail/ring piece behind). The round 'L' stamp edge has fine zigzag.
- P188-zoom-bail-4x.png: the white disc is GONE; the bail hole now shows the strap and upper ring through it. Jumper ring is smooth. Bail outer sides are still faintly wavy, and the hole edge is slightly wavy.

## Why the layer deviation guard fails
- The deviation counts compare 4x mask boundary pixels with 1 px triangle outline lines drawn separately. On sloped edges the two rasterisations disagree by up to about 1 px at 4x, so counts are large even where the composite looks smooth (e.g. part-frame 24135). The metric is too tight/mismatched: mask boundary from BOX-downsample coverage vs line rasterisation are not the same discretisation. Needs a geometric comparison (sampled boundary points against analytic projected boundary segments), not two rasters.
- Parts hidden behind other parts still have full boundaries; their mask boundary lies under front parts where colour is covered by later layers, so visual smoothness is better than the count suggests.

## Render times
Run: front 64.6 s (was 45.1 s at 1x silhouette mask; per-part 4x masks add about 20 s), side 60.8 s, three_quarter 75.1 s, zoom_outer_edge 17.8 s, zoom_bail 29.1 s, zoom_emblem 65.9 s; job 580.2 s.

## What still does not match
- Teeth remain on frame/glass and stamp edges in the rim zoom, and on the small top-left piece in outer-edge zoom; likely because the frame boundary here is the glass/frame edge from the per-pixel groove join drawn at 1x after compositing, not a layer edge.
- Bail sides and bail hole edge slightly wavy.
- Layer deviation metric needs to be geometric (point-to-segment), not raster-to-raster; current counts not meaningful for visual smoothness.
- No commit.

Files: job source docs/missions/h1-59/engine/job_p188.py, evidence in this folder, uncommitted.
