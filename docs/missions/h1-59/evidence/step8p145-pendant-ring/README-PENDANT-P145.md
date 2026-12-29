# P145 — smaller ring, lower, bail hole fully clear (guard PASS)

Clock start 2026-12-20T17:00:34Z. Stop 17:04:34Z. Last edit 17:02Z, report 17:03Z. Branch `mission/vest-pendant-looks` from `81704fce`. Pendant only. Ring only changed; bail, neck, body outline, glass, emblem, side parts, depth and frame exactly P144.

## Guard: PASS
- Total 40.0 mm, bail width 4.4 mm (4.4 +-0.2): pass.
- Bail hole visible from the front: 100.0 % (covered fraction 0.000, limit 90 % or more): pass.
- Ring/bail intersection 0.0 mm3, z gap 0.4 mm (ring z 1.6..2.6, bail z -1.2..1.2): pass.
- Depth 9.5 mm (9.9 or less), frame 1.6 mm: pass.
- 10 bodies, all watertight, 0 open / 0 non-manifold / 0 zero-area faces, 1 shell each: pass. Ring is a separate closed body (part-jumper-ring).

## Ring change (step 1)
- Wire 1.0 mm (tube r 0.5), outer diameter 3.4 mm (centreline R 1.2), centre (0, 34.2, 2.1). z 1.6..2.6: 0.4 mm in front of the bail face z 1.2. Bounds: x -1.7..1.7, y 32.5..35.9. The ring now hangs below the hole (hole y 36.2..38.6) and below the bail base (y 35.0), over the neck.
- Covered fraction of the hole window measured by sampling a 37 x 45 grid over the bore (x -0.9..0.9, y 36.3..38.5, z 2.1) and testing the ring mesh: covered 0.000, visible 1.000.
- All six pictures opened: front, side, three-quarter, vs photo, overlay, zoom bail + ring (70 px/mm, x +-3.0, y 31.4..40.8).

## Checks (from the opened pictures)
- Is the hole clear now? Yes. The zoom shows the full oval hole open with the backdrop behind it; the ring sits below the hole and does not touch it. The front view shows the hole as a clean oval under the rounded bail top.
- Does the ring look like the photo? Yes, close: a small ring in front, hanging at the bail base with the hole above it. In the photo the ring outer diameter is about 0.8 of the bail width; the model ring is 3.4 mm against a 4.4 mm bail (0.77) - not too small. The photo ring also hangs a little further below the bail than the model ring does; in the model the ring overlaps the bail base and neck front and bottom is at y 32.5.
- The neck still shows the frame top V crease under the ring in the front view.

## What still does not match
- Photo ring hangs below the bail on a small loop; model ring overlaps the bail base/neck face and its bottom sits at y 32.5 (7 mm below the bail top face, 0.5 mm below the neck bottom y 33).
- Frame top V crease under the neck; frame kinks and spikes at the widest point (y ~11) remain.
- Module sits higher than the photo; no chain; side view emblem edge shows as a bright bar; text pocket stair-stepped.

## Slowest step
One run of 33 s (build plus six renders). No failed runs this turn.
