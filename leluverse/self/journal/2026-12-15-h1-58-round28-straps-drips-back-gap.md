# H1.58 round 28 — solid anchored shoulder bands, separate drip capsules, back-panel gap

Date: 2026-12-15

## What changed

- `build_vest.py` strap builder (`strap_band_x`): each of the four 2.0 mm solid
  bands now starts on the measured outer-face top edge of the front panel and
  ends on the measured outer-face top edge of the back panel, with a root
  collar ellipsoid at both joints. `gel_rope` accepts a `width_axis` so the
  flat width stays across x and cannot twist on near-vertical paths. The left
  pair moved to x = -81.5 and -77.0 mm so both bands meet the back panel top
  edge at nearly the same height (265–266 mm), and follow the narrow mask tab
  with 4.2 mm width and 0.3 mm gap; the right pair stays at x = 91/95 mm,
  4.0 mm wide (widest pair inside the narrow right tab).
- `STRAP_STATS` records per band: length along body, width, thickness, front
  and back joint gap, max stand-off from the body, and edge positions.
  `STRAP_GAP` now stores the joint clearance (0.0 mm, test limit < 2 mm);
  `STRAP_FLOAT` stays the old chord float (max 26.84 mm > 20 mm).
- `new_drip_capsules`: twelve smooth capsules, one per disjoint span from
  `drip_table.find_drips`, each with a smooth centreline, a rounded capsule
  width profile clipped inside the solid front panel lobe with 0.90 mm bay
  clearance, its own root bulb on the hem and a rounded tip. `gel_rope` uses
  `width_axis=(1,0,0)` for drips and bands so the cross-section never twists.
  Touching pairs below the hem: 0.
- Back-panel gap now measured in `build_vest.build` over the 33,966 unique
  `V-02 back panel web back` inner-face points using the same inset-1.0 mm
  body rule: min 0.062 / median 1.802 / max 3.088 mm, 2 points > 3 mm.

## Guards and tests

- `test_vest_phase_b`: 42 tests, OK. No test file or assertion changed.
- Filled-silhouette outline IoU: 0.9706 (guard ≥ 0.968).
- Web pattern IoU: 0.9501 (guard ≥ 0.945).
- Bays 18/18; bay 14 area ratio 1.003 centre 0.5 mm; bay 17 ratio 1.000
  centre 0.6 mm (within 2 mm).
- Front gap inner-to-body: 1.142 / 1.745 / 2.171 mm (max ≤ 3 mm).
- Whole mesh with display form: 515,578 triangles.

## Pictures opened before citing numbers

- `round28-01-front-ortho.png`: green filled front mask, 623 x 824 px,
  18 open bays, pendant dock at centre, drip fingers along the hem.
- `round28-02-diff.png`: grey overlap with thin red/blue rims, small red
  clusters at some drip roots and shoulder caps, blue sliver at an upper bay.
- `round28-03-back-ortho.png`: grey body with green back panel (14 openings,
  rim beads, lit nodes), black side buckles, two pairs of strap ends above the
  shoulder crown.
- `round28-04-side-ortho.png`: grey torso, green front/back wrap, black
  webbing and buckles, strap profile edge-on at top, drips below.
- `round28-05-side-body-hidden.png`: same side without body form, separate
  green shells, black hardware gap, strap pair arching between panel top edges.
- `round28-06-left-shoulder-back-closeup.png`: back-left shoulder close-up,
  two parallel green bands from back panel top edge to front panel top edge,
  flared root pads at both joins.
- `round28-07-left-strap-side-closeup.png`: front-left oblique side close-up,
  two solid bands across the grey shoulder with root pads at panel joins.
- `round28-08-left-shoulder-above-hidden-body.png`: body-hidden above-shoulder
  view, two parallel bands spanning the top with collars at both panel edges,
  no body-form mesh.
- `round28-09-hem-front-closeup.png`: front hem 3.1x close-up, twelve separate
  smooth hanging capsules with own root bulbs, rounded tips, no tangle/crossing.

## Limits

- The shoulder tabs are narrow: left tab 8.9 mm at y = 292 mm, right tab about
  7.5–8.9 mm; two bands per shoulder therefore cannot reach 6 mm each while
  staying inside the silhouette and keeping a pair gap on the left. Left bands
  are 4.2 mm and right bands 4.0 mm wide.
- Back-panel max gap is 3.088 mm with 2 cut-edge points over 3 mm; the front
  gap guard is unchanged and satisfied. The two back points are at the bottom
  back cut edge, y ~38 mm.
- Drip capsules are smooth but some follow the solid lobe width closely and
  show slight waist/waviness; drip 8 is a 2 mm stub on the mask hem.
- Silhouette margin is now 0.0026 above the 0.968 guard.
