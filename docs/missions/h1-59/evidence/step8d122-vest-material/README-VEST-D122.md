# D122 — wet gel material and light on the D121 meshes (geometry unchanged)

Clock start 2026-12-20T14:50:55Z. Branch `mission/vest-pendant-looks` from `d10cf5e0`. Vest front only; Neko, pendant, Cosmos branch and old evidence untouched.

## Geometry
- Loaded the D121 STLs as they are (vest-front-d121.stl, 11 part-*.stl) and copied them unchanged into this folder. No resize, no rebuild.
- Same 32 raw holes / 16 open, outline, width 405.0 mm, height 519.5 mm, part positions, 0.0 mm2 overhang.

## Material and light (as coded)
- Gel: base #8ec81a, thick gel and hole walls #2f6a06, thin-gel glow #d6ec4a (thin = within 9 mm of an edge), roughness 0.15, broad sheen (pow 12) + tight hot highlight (pow 110), Fresnel rim (pow 3 and 6), fill specular.
- Parts: charcoal #1c1c1e, roughness 0.35, soft specular (pow 26). Rings stay lime #8ecb12.
- Light: key from upper front left (dir -0.50, 0.58, 0.64), fill from right (0.75, 0.05, 0.55), dark grey backdrop #222427, contact shadows from part footprints shifted along the key direction with a 3 mm soft edge.
- Render: 4.0 px/mm front (2x D121's 2.0), module zoom 9.0 px/mm, drip zoom 10.0 px/mm. Front 1685 x 2143 px, module 1459 x 1477 px, drip 601 x 801 px, 218,312 triangles. Front render 18.7 s, module 5.7 s, drip 1.8 s, total 32 s.

## What still does not match (honest)
- The gel still reads as flat bright lime. The top faces of the mesh are flat (normal straight up), so the diffuse, sheen and rim terms are constant over 95% of the visible surface; only the lips and walls show variation.
- No dark green in the thick areas is visible: the thin-glow term plus the key light lift the colour to about (190, 245, 60), brighter than #8ec81a.
- Contact shadows are coded but too weak to see under the module and discs.
- The drip zoom shows the mesh facets (1.5 mm grid) and a flat lime face, not a wet highlight.
- Next step: add normal noise / gloss streaks on the top surface, lower key to about 0.85 and ambient to 0.06, darken thick gel, and strengthen the shadow factor to about 0.15.

## Pictures
- D122-vest-front.png, D122-vest-front-vs-reference.png, D122-zoom-module.png, D122-zoom-drip.png; job-d122-report.json; copied STLs. Opened the front-vs-reference and drip pictures; the module zoom was opened in the first run and not re-opened after the second tweak.

## Slowest step
The front raster at 4 px/mm, 18.7 s of the 32 s run.
