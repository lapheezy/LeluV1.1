# D123 — wet gel surface, Blinn-Phong shading, part bevels, 8 px/mm with 3x supersampling

Clock start 2026-12-20T14:58:01Z. Branch `mission/vest-pendant-looks` from `c54b7d74`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Guard: PASS
- Width 405.0 mm, height 519.5 mm, one watertight gel body (1 STL component), 11 parts all watertight, 16 open holes (inherited, 2D outline unchanged), 0.0 mm2 overhang (inherited; part bases unchanged).
- Max relief displacement 1.883 mm, under the 2.0 mm thickness limit.

## Surface relief
- Gel top and bottom faces displaced along their vertex normals: smooth noise 0.8 mm amplitude, wavelengths 30, 24, 18 mm; 90 random dimples 1.2 mm deep, radius 4 to 7 mm, on vertices farther than 9 mm from an edge.
- Relief fades to zero within 8 mm of every lip and edge (smoothstep over the next 8 mm). Wall vertices stay put, lips stay clean.
- STL: vest-front-d123.stl (same topology, watertight).

## Shading
- Blinn-Phong from the displaced normals: wide sheen shininess 12 strength 0.25, tight hot spot shininess 90 strength 0.9, ambient 0.06, key 0.85 from upper front left, fill 0.25 from the right, rim 0.35 on turning edges.
- Thick gel #2f6a06, thin gel (within 14 mm of an edge) #a8d92a. Occlusion 0.35 within 5 mm of edges, so hole walls and band joins darken.
- Contact shadows under module, studs, leaf, discs, rings and buckles: footprints shifted along the key direction, 3 mm soft edge, strength 0.15.
- Parts: charcoal #1c1c1e, roughness 0.35; top rims beveled 1.5 mm; studs raised 2 mm, leaf raised 1 mm; rings stay lime.

## Render
- 8 px/mm final, rendered at 24 px/mm (3x supersampling) and box-downsampled 3x.
- Front 3368 x 4284 px, drip zoom 768 x 1056 px, band junction zoom 900 x 900 px. 218k triangles, front raster 52.7 s, zooms 7.0 s, whole run 67.6 s.
- Pictures: D123-vest-front.png, D123-vest-front-vs-reference.png, D123-zoom-drip.png, D123-zoom-band-junction.png; job-d123-report.json; vest-front-d123.stl; part-*.stl. Opened all three requested pictures.

## What still does not match
- Relief is gentle (max 1.88 mm, and only 0.3 mm on the 22 mm bands because of the 8 mm edge fade), so bands still look mostly smooth; the photo has stronger lumpy thickness.
- The drip and junction zooms show soft bright sheen and hot spots, but the silhouette still shows small steps on steep edges in the drip zoom.
- Bulge and pads still read flatter than the photo gel; no true refraction or thickness-based transmission, no belt or straps.

## Slowest step
The 24 px/mm front raster, 52.7 s of the 67.6 s run. Three runs (STL soup vertex merge, boundary distance, wall-based boundary) pushed the report past 5 minutes.
