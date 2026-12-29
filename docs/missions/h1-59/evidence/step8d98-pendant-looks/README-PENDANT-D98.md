# D98 look-first EEG copper pendant (corrected brief, no crystals)

Built from reference `docs/missions/h1-58/reference/lelu-pendant-front.png` and spec `docs/missions/h1-38/EEG-PENDANT-SPEC.md` PN-01..PN-34. Branch mission/vest-pendant-looks from 15fc94c7, pendant only, vest untouched.

## Declared assembly (18 closed bodies, no whole-pendant union)
- copper_frame: teardrop 40 x 25 x 9.5 mm, bezel 1.6 mm, wall 1.1 mm, back plate 1.1 mm, front pocket for glass. Watertight, 0 boundary/non-manifold/zero-area.
- black_inset: glossy near-black glass pane in pocket, 0.32 mm below rim.
- sensor_strip: copper left wall strip 6.5 x 16.8 mm, proud of left wall.
- module_block: copper right block 5.7 x 11.2 mm, lower than left strip; two separate copper fasteners.
- bail_ring: copper ring 8.5 mm wide, true 1.8 mm bore, overlaps top of frame 0.8 mm. Bore ray clear.
- jumper_ring and 6 chain links: copper torus bodies.
- 4 back pads: separate closed cylinders, 3.0 mm diameter, 7.5 mm spacing, 0.6 mm proud, 0.6 mm overlap.
- Saved STL: 18 components, all watertight; bbox 32.12 x 55.52 x 12.15 mm including side parts, bail and chain. Frame itself 25 x 40 x 9.5 mm.

## Render
- Smooth vertex-normal Gouraud renderer, transparent glass overlay emblem drawn on inset in cyan-blue with glow, "EEG SENSOR" text attempted on strip, light background.
- Front, back, side, front-vs-reference saved and opened.

## What still does not match the photo
- Emblem glow reads cyan/light blue; the cyan-to-violet gradient to the base is too weak, and the inner arc shape is a simple smile.
- Copper is matte brown-orange; reference is warmer, brighter satin copper with bright bevel edges and dark crevice line. Bevel on rim is flat, not stepped/raised.
- Left sensor strip is a plain block in the render; the "EEG SENSOR" engraving text did not land visibly on it.
- Right module is a plain rounded block with two plain dots; no USB-C pocket, chamfers or recessed button detail.
- Bail is a rounded square ring with small round bore; reference bail is a thicker oval strap loop with a separate visible jumper ring.
- Chain links render as separate pill shapes, not interlocked oval links, and do not pass through the bail bore.
- Side view is wrong: the renderer projected the wrong axis, so it looks like another front/back view instead of an edge-on depth view. Back view is correct with 4 pads.
- Reference photo comparison crops black bars; labels from the photo remain.
