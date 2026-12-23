# V127 — hardware on the gel + top-edge clean (guard PASS)

Vest only. Pendant files untouched. Head `fb30affe`. Clock started 20:04:40Z, stop 20:08:40Z, report 20:12Z (about 3 min late; 5 short runs, mesh+renders 10 s each).

## Guard: PASS
- Width 405.0 mm (405 +-2): pass. Hole count 20 = 20: pass.
- 5 hardware parts with 0.000 mm gap to the gel (base sunk 0.05 mm into the gel surface for contact): pass.
- All bodies watertight: True (11 bodies: gel + 2 disc faces + 2 rings + module + 2 waist boxes + 3 dots), 0 non-manifold edges: pass.

## Top edge clean
- Extra 2.5 mm gaussian on the top third of the outer contour only (blended 0.62H..0.72H, bottom and drip tips untouched). Top-third mean turning angle went from 16.68 deg (V126 outline) to 5.61 deg. Holes and drip tips unchanged; 20 holes kept.

## Hardware (all on top of the gel, +z normal, base at gel top - 0.05 mm)
- Chest discs, 2: black face d 52, thick 8; lime gel ring outer r 32, inner r 26, thick 8. Requested (+-120, 0.80H=430.0). Placed L (-120.0, 443.1), R (126.1, 439.2) - snapped to nearest gel point inside 10 mm of the edge, because the mask has holes at the requested spots.
- Centre module, 1: black rounded box 24 x 70 x 10, corner r 6, leaf mark 14 x 18 recessed 0.5 mm, 3 lime dots r 1.8 on the lower half. Placed (0.0, 333.3) = (0, 0.62H) exactly on gel.
- Waist boxes, 2: black boxes 34 x 66 x 12, corner r 5. Requested (+-168, 0.36H=193.5). Placed L (-147.7, 175.3), R (159.9, 231.0) - snapped to nearest gel inside 10 mm of the edge, because the vest outline is narrower than 168 mm at the waist.
- Gaps to gel: chest-disc-l 0.000, chest-disc-r 0.000, centre-module 0.000, waist-box-l 0.000, waist-box-r 0.000 mm (contact, base embedded 0.05 mm).

## Pictures (opened)
V127-front.png, V127-three-quarter.png, V127-side.png, V127-front-vs-reference.png, V127-zoom-chest-disc-l.png, V127-zoom-chest-disc-r.png, V127-zoom-centre-module.png, V127-zoom-waist-box-l.png, V127-zoom-waist-box-r.png, V127-overlay.png.

## Plain answer
- Are the parts in the photo's places: mostly. The centre module sits on the centre line at 0.62H where the photo has it. The two chest discs and two waist boxes sit near the photo places, but the mask gel there is thin or has holes, so each moved to the nearest solid gel (up to 24 mm for the left waist box, 37 mm up for the right waist box). They are in the right regions (upper chest left/right, lower sides), not exact photo coordinates.
- Is the top edge clean: yes, the shoulder spikes are smoothed out (jag 16.7 -> 5.6 deg). A few small ragged bits remain at the inner neckline where the mask had tiny notches.

## What still does not match
- Chest disc centres are about 9 to 13 mm from the asked positions; waist boxes up to 24 to 37 mm away because the traced mask has no gel at (+-168, 0.36H).
- Preview render only: the gel is not truly translucent; black hardware is matte-looking in this preview.
- Two small chest discs in the photo have no lime ring visible from the front, and the leaf mark is a simple filled leaf, not the photo's three-leaf logo.
- Dots are proud 0.5 mm cylinders, not flush inserts.

## Slowest step
Five job runs of about 10 s while fixing script bugs: contour resample length mismatch, 2D cross product in the module builder, and the paint order that hid 6 of 7 hardware bodies. Report about 3 min late.
