# H1.58 view set

Every image is 1600 × 2000 px, plain background, shaded by `models/lelu_render.py`
from the same builders that write the `.glb` files. Each one was read before it
was kept; the last column records what is still wrong in it, so no image is
presented as finished.

Built to the three decisions of record (D5-1 module inside the body, D5-2 gel
skin with holes, D5-3 one module and a back spine); the decisions are written out
in `../PROGRESS.md`.

## Pendant (EEG pendant, 25 × 40 × 9.5 mm body, 500 mm chain)

| File | What it shows | What is still wrong |
|---|---|---|
| `pendant-01-front.png` | The teardrop face: bezel ring, dark inset glass, the lit emblem with a dim fringe around each element, the bail and jumper ring, the gold connector pins at the window's lower edge. The silhouette is a clean teardrop, because the module is inside | The emblem is saturated; the lower front face reads pale next to the frame |
| `pendant-02-rear.png` | The back plate with the flush module: a 12.5 × 11.2 mm service panel, a sealed button disc, two screw heads, and the engraved triangle and three rules below it | The button reads heavy; the plate is still mostly plain |
| `pendant-03-side.png` | The 9.5 mm profile, the proud glass, the bail, and no proud module | The glass edge shows the board through it as a thin green slot |
| `pendant-04-three-quarter.png` | The piece as it is worn, with the falloff on all three emblem elements | The bail's bead-like ring covers part of the bore from this angle |
| `pendant-05-closeup-bezel-emblem.png` | The bezel, the glass dome and the emblem, large: cyan triangle, violet circle and bar, each with a dimmer fringe | At this scale the fringe reads as a second, stepped shape, not a smooth falloff |
| `pendant-06-closeup-bail-chain.png` | The bail with its bore, the jumper ring threaded through it, the chain link above | The ring hangs in front of the bore, so the hole is partly hidden |
| `pendant-07-human-scale.png` | The 500 mm necklace and the pendant at true size | The loop is drawn as a free ellipse; on a neck it would hang narrower at the top |
| `pendant-08-exploded.png` | The module and its button 52 mm aside on the carrier, the glass, guide, board and cell fanned 74 mm to the side in a stack, the back plate and gasket dropped 86 mm clear, the chain spiral above; the service port, its steel bezel, the USB-C mouth and the green charge LED face the camera, 100 % unoccluded | The chain spiral reads as a flat roll; the four fanned layers are parallel plates with no joint between them |
| `pendant-09-internal.png` | Glass, guide and emblem left out: the board with five parts, its flex connector, four gold pins, and the pouch cell with its gold tab | The cell hides the lower board; the bail's back face hangs into the view |

## Vest (slime vest, 419 × 334 × 223 mm as built)

| File | What it shows | What is still wrong |
|---|---|---|
| `vest-01-front.png` | One cast gel sheet with 22 mm holes on a 46 mm pitch, 16 mm ribs raised 1.6 mm, twelve flat node pucks with bezel rings and two electrodes each, the sternum module with its LED, the two webbing straps with rounded sewn ends, the closures at both seams | The neckline binder reads as a 16 mm pale collar at 1:1; the ribs are tangent ridges now and read faintly at 1:1 |
| `vest-02-rear.png` | The back: the same sheet and ribs, six nodes, the spine bus and the two seam bridge connectors at the shoulders, no module | A pale fin stands at the neckline centre; one perforation sits in it |
| `vest-03-side.png` | The seam and the profile: 0.90 x 0.86 at the waist against 1.0 x 1.0 at the chest, one continuous skin across the seam, the soft hem bead, the straps over the shoulder | A pixel probe at this camera names the outline: the shoulder strap at the chest, the node bezel at the waist (V-01 node 337,90 and V-02 node 245,90). It narrows 6.8 %, not the section's 13.7 %. The closure already follows the taper; the proud bezels and the module cover hold the outline out |
| `vest-04-three-quarter.png` | The garment as a whole, both shoulder joins, the closures, the module, the holes seen at an angle | The straps still read as ears from this angle |
| `vest-05-closeup-sternum-module.png` | The module, its LED, the 26 mm tether above it, the bus jogging in from the side, a node with its flat bezel and two electrodes | The tether's strip cap makes a bow-tie shape |
| `vest-06-closeup-node-and-rims.png` | A node on the sheet at 3x: the bezel ring, two electrodes, the 48-point hole rims with their 3.5 mm walls, plain even skin between the holes, one rib crossing as a soft lens | The rim wall shows its 48 facets at 3x; the name was `closeup-node-and-seam` until phase 11c, when the file was renamed to what it shows |
| `vest-07-human-scale.png` | The vest at 1:1 with no display form | No body for scale; the form is gone from every product view by decision |
| `vest-08-exploded.png` | The panels 62 mm apart on z and 18 mm on x, the module 118 mm forward and 30 mm across, the closures 86 mm out, the straps 26 mm up; the harness and the liner inside | The bus branches stretch between the moved parts |
| `vest-10-high-front.png` | The front from above at 22 deg: the shoulder slope, the neck scoop, the clavicle nodes and the sternum module between them, the closures at both seams | A high front view. The name was `back-three-quarter` until phase 11c, which framed the front from above |
| `vest-09-internal.png` | The front gel removed: the liner with its 13 mm basket weave (0.62 mm ripple in the liner's own surface), twelve pucks, the harness with its spine, rows and stubs, the module from behind, the closures from inside | The harness ends at the pucks with no connector; the liner is one surface, so the harness shadows read through it from inside |

## Viewer checks

`viewer-check-pendant.png` and `viewer-check-vest.png` are screenshots of
`viewer/index.html` loading the current exports through three.js. The page
reports the real bounding size, the triangle count and the part count, and the
model can be orbited and zoomed:

- pendant: 119.0 × 262.5 × 11.1 mm, 35,661 triangles, 328 parts
- vest: 417.9 × 280.9 × 217.1 mm, 183,500 triangles, 434 parts

The pendant's 11.1 mm depth is 10.9 mm of body plus the 0.2 mm the service port
bezel stands proud of the rear plate; it is still the proof of D5-1, because the
module does not set the depth. The vest is 281.9 mm tall, not 333.9: phase 10
removed the 58 mm of strap that stood above the shoulder, so the envelope is the
crown of the strap, 6 mm above the neckline.

## Phase 7 — probe, cause and fix

- `pendant-03-side.png`: the wall is continuous and the window edge sits inside
  the body. The slot is gone.
- `debug-side-before-*.png` / `debug-side-after-*.png`: the probe views. In
  `-frame` the right edge is missing a 3.1 x 9.5 mm quad before the fix and is
  whole after it.
- `vest-02-rear.png`, `vest-10-high-front.png` (then named back-three-quarter): the back sheet now has
  its perforations: 22 mm holes on a 46 mm pitch, 60 on the front and 60 on the back.
- `vest-01-front.png`, `vest-03-side.png`: straps are 1.7 mm webbing now, not
  2.6 mm.
- `vest-05-closeup-sternum-module.png`: a straight webbing tether with a buckle.

## Phase 8 — the five defects

Every item has a before copy at `views/debug-before-<name>.png`.

- `vest-02-rear.png`, `vest-04-three-quarter.png`, `vest-10-high-front.png` (then named
  back-three-quarter),
  `vest-07-human-scale.png`: the back neckline is a scoop, 268 mm at the crowns
  and 252 mm at its lowest. No peak.
- `pendant-02-rear.png`, `pendant-03-side.png`: the rear plate sits inside the
  body. Body ±12.49 mm, plate ±11.50 mm (23.00 mm wide).
- `pendant-08-exploded.png`: the chain and the ring are off the plate; the
  gasket travels with it. No part passes through another.
- `pendant-09-internal.png`: the bail seats on the top wall with a root pad.
- `pendant-05-closeup-bezel-emblem.png`: 16 concentric halo bands, smooth.

## Phase A baselines — 2026-12-13, at `594ea37f`

Twelve images, `baseline-<product>-<view>.png`, 1200 × 1500 px, ss 2, from
`models/render_baseline.py`. One rig per product: same target, distance, 30° lens
and frame for all six views, so a front and a rear can be compared without
rescaling. Front is +Z. Left means the camera stands at −X, the side the
pendant's pad is on; right is +X, the side its module should be on. Top looks
down −Y with +Z up in the frame. The pendant rig frames the whole necklace, so
its body is small in the frame.

These images are the phase A record of the products **before** any fidelity
work. They are not a reference and they are not a pass.

### Pendant

| File | What it shows | What is still wrong |
|---|---|---|
| `baseline-pendant-01-front.png` | The whole necklace: closed chain loop, teardrop body, cyan triangle over a violet circle and bar, bail and jumper ring | The chain's lowest link is 18.08 mm above the bail, so the necklace is two pieces; the emblem is saturated |
| `baseline-pendant-02-rear.png` | The back plate, the flush module with its port slot and charge LED, the engraved triangle and three rules | The plate reads wider than the front body; the port is on the rear, not a right-wall module |
| `baseline-pendant-03-left.png` | The 11.1 mm profile | The pad is not readable: one gold dot, no raised pad, no engraving; the chain is a straight line, detached |
| `baseline-pendant-04-right.png` | The mirror profile | There is no module on this wall at all, so the right elevation shows nothing the reference shows |
| `baseline-pendant-05-three-quarter.png` | Silhouette and emblem read clearly | The chain-to-bail gap is in plain view |
| `baseline-pendant-06-top.png` | The body from above, chain crossing the top | The chain crosses the bail instead of hanging from it; the loop is not a closed necklace |

### Vest

| File | What it shows | What is still wrong |
|---|---|---|
| `baseline-vest-01-front.png` | Pale lime shell, regular round holes, six node pucks, two shoulder straps, sternum module and its tether | It reads as a punched plastic barrel: uniform holes, opaque gel, pucks on a grid, strap ends as handles, the tether a black stick above the collar |
| `baseline-vest-02-rear.png` | The back: same sheet, six nodes, spine bus, harness shadow | The holes show the dark liner, so the gel reads opaque; the harness shows through the skin as a faint triangle |
| `baseline-vest-03-left.png` | The side: full-height closure band and buckle, module at the front edge | The closure reads as a belt; the side is a barrel; the waist narrowing is not visible at this size |
| `baseline-vest-04-right.png` | The mirror side | A pale plate (the module dock) stands outside the silhouette at the top |
| `baseline-vest-05-three-quarter.png` | The garment as a whole, liner and harness visible through the neck | A thin line loops outside the right edge; the straps read as ears; the open top shows there are no shoulders |
| `baseline-vest-06-top.png` | The garment from above | One open oval, two straps across it, harness strips floating inside; neckline and armholes are not distinct, so the body is a tube |

## Phase B — the vest rebuilt from the sheet, one item at a time

Every phase B file is 1200 × 1500 px at 2× supersampling, from one fixed rig
(`models/render_phaseb.py`: target (0, 150, 8), distance 1150, 30° lens), so
item N can be compared with item N-1 and with the phase A baselines. Files are
named `phaseb-<item>-<view>.png`; the item number is the item of the owner's
list that the set was rendered for, and each set was read before the next item
started.

| Set | What it shows | What is still wrong in it |
|---|---|---|
| `phaseb-1-*` | Item 1, the organic web: nine irregular openings on the front (66–190 mm across) and six larger ones on the back (108–147 mm), strands that widen at the crown and thin at a rim, a rounded gel rim, no lattice, no circle, no rib | The opening rims are cut on a 2.3 × 2.9 mm grid, so at 3× they read as 2 mm sawtooth steps; the phase A hardware is still in place (grey straps, grey box, wire buckles, pucks on a grid) |
| `phaseb-2-*` | Item 2, the cropped hem: five fat drips on the front and three shallower ones on the back, widest and longest at centre front (88 mm wide, 66 mm deep), a hem line that rises to the hip at the sides, no even hem, no 1.6 mm rib | The two flanking drips close to a narrow tip and read as claws at 5×; the drip edges carry the same grid steps as the rims; the hem is bare of hardware, as the sheet shows, so the drip is judged on shape alone |
| `phaseb-3-*` | Item 3, the wet neon gel: one saturated gel colour (0.10, 0.96, 0.16) at roughness 0.10 with a slight emissive term, alpha 0.78/0.85 written to the GLB as `alphaMode: BLEND`, and `views/viewer-check-vest-phaseb.png`: `viewer/index.html` loading `models/vest.glb` at 136,380 triangles with the grey board visible through the gel | Gloss is smooth-shaded only: there is no refraction and no thickness-dependent colour, so the sheet's "bright where thin, jade where thick" is carried by shading, not by the material; the two-tone material was tried first and printed hard vertical bands, so it was dropped |
| `phaseb-4-*` | Item 4, body conformity: the same vest on a neutral grey torso form whose shoulder shelf is at the H1.38 shoulder crown (268 mm), so the web sits on the chest and waist, follows the waist taper and does not float; the form shows through every opening | The form is a display stand, not an H1.38 row: its depth is the proposed 0.5 chest ratio; the neck cylinder is an invention; the straps leave the shoulder at the crown, not over a deltoid |
| `phaseb-5-*` | Item 5, the hardware at three tight framings: the black oval pod on its two-arm bracket with the green emblem, a sensor (black ring, green lit centre), and a square side-release buckle on the black webbing at rib height | The bracket arms are 10 mm wide and read as one stick at 1:1; the node positions are chosen by eye, not at measured junctions; the buckle is a frame and a latch tongue, with no spring bar |

## Round 24 — openings and drip tips (orthographic)

These are masks at 0.5 mm per pixel from the straight-on orthographic camera
(`models/ortho_measure.py`), not shaded perspective views.

| File | What it shows | What is still wrong |
|---|---|---|
| `round24-01-front-ortho.png` | Final front gel mask: the 17 small ovals remain, the drips now reach the mask's tips on all twelve fingers including the long right finger | The sheet's 18 bays are not cut into the web (all reverted by the measure); the hem is still a flat line between drips |
| `round24-02-diff.png` | Final difference to the hand-cut sheet mask in the 624 x 825 box: red 81,750 px (was 91,561), blue 51,541 px (was 44,248), grey 233,892 px | Blue grew: the longer, wider drips and the flat hem still miss the sheet's wide drip roots and curved hem |
| `round24-03-largest-bay-trial-cut.png` | 3x close-up of the trial cut of bay 1 (largest sheet bay, 24,440 px) through the gel, showing a real opening | Trial only and reverted: the cut merged with an existing oval and left its rim bead standing inside the opening; the whole fell 0.7171 to 0.7168 |

## Round 25 — web score, sheet bays, built-tree close-up

| File | What it shows | What is still wrong |
|---|---|---|
| `round25-01-front-ortho.png` | Final front gel mask, 601 x 824 px at 0.5 mm/px: solid front web with the 10 kept sheet bays cut through it (large ragged vertical opening left of centre, larger ovals right and right-centre, tiny slit/pinhole bays), shoulder straps, neck scoop, long drip fingers; old 17 small ovals are gone; black pendant lozenge remains at centre; small round black sensor-node holes remain outside bays | Bay openings at the right edge/hem of the sheet (bays 5, 6, 8 etc.) are not cut because the silhouette guard rejected them; the bay 1 hole touches the unchanged pendant dock at its right edge; hardware holes are visible in the gel mask |
| `round25-02-diff.png` | Difference against the sheet's clean gel mask with every hole kept, 624 x 825: grey both 159,922 px, red model-only 94,495 px, blue sheet-only 36,048 px, white neither | Red and blue remain around the body sides, hem and drips; kept bays are mostly grey inside with thin red/blue rims, and unkept sheet bays stay blue |
| `round25-03-largest-bay-3x.png` | 3x close-up of bay 1 (largest kept sheet bay, 24,440 px) in the final built tree, cropped from the final front mask; ragged sheet opening in green gel; its measured model hole is 27,708 px because it touches the unchanged black pendant dock on the right | No rim bead is swept around the bay (front old petal rim is gone); the hole merges with the pendant dock, so its area is 13 % over the sheet bay (still inside the 15 % tolerance) |

## Round 26 — clean-mask outline front, all 18 bays, side wrap

| File | What it shows | What is still wrong |
|---|---|---|
| `round26-01-front-ortho.png` | Final front gel mask, 623 x 824 px at 0.5 mm/px: outer silhouette follows the clean mask's own contour with its long drip tips, all 18 sheet bays open through the curved 1.5 mm panel, black pendant dock untouched, small black node holes remain | Bays 14 and 17 miss the area tolerance (hole too small/large); thin red edge overfill remains along parts of the contour and around the pendant dock |
| `round26-02-diff.png` | Difference against the clean gel mask, 624 x 825: grey both 193,934 px, red model-only 11,274 px, blue sheet-only 2,036 px, white neither | Red is mostly a thin rim around the outer contour, bay rims and drip tips; small red cluster remains in the pendant dock |
| `round26-03-side-wrap.png` | Shaded side/three-quarter view (az -72, el 4, 900 x 1100): grey torso in profile, curved green gel panel wrapping around the front and right side, open bays visible side-on, shoulder straps over the shoulder, black buckle on the left, nodes glowing cyan, drip fingers hanging below the hem | The panel is a single 1.5 mm curved skin; straps and old drips are trimmed to the same silhouette; no close-up rim bead |
| `round26-04-closeup-bays-14-17.png` | 5x side-by-side close-up from the final front mask: left bay 14 is a ragged opening, right bay 17 is a narrow vertical slit in green gel | Bay 14 is 23 % too small (centre 1.0 mm), bay 17 is 19 % too large (centre 0.8 mm); neither is displaced, both miss only the area tolerance |

## Round 27 — full vest on the body, solid straps, bays 14 and 17 fixed

| File | What it shows | What is still wrong |
|---|---|---|
| `round27-01-front-ortho.png` | Final front gel mask, 623 x 824 px at 0.5 mm/px, 200,084 gel px: clean-mask outline with all 18 bays open through the 1.5 mm curved front panel, pendant dock at centre, narrow solid shoulder-strap bands at both top tabs, twelve drip fingers down the hem | Outline IoU 0.9681 is only 0.0001 above the 0.968 guard; the narrow sheet shoulder tabs limit strap widths to 5 mm (left pair) and 4 mm (right pair); bay 17 shape IoU 0.706 because its 232 px slit is quantised on the 2 px grid even though its area and centre match |
| `round27-02-diff.png` | Difference against the sheet clean gel mask, 624 x 825: grey both 192,746 px, red model-only 7,872 px, blue sheet-only 3,224 px, white neither | Red and blue remain as a thin rim along parts of the contour, bay edges, pendant dock and drip tips; the right shoulder cap and a few drip tips are the largest red patches |
| `round27-03-side-ortho.png` | Shaded near-orthographic side view from -X (0.50 deg lens at 60,000 mm, 900 x 1125) with the body form shown: grey torso side and underarm, green front panel wrapping on the right (+Z) with sensor nodes and holes, green back panel on the left (-Z) with its openings, black webbing and two buckles down the seam, shoulder straps in profile at the top, drips below the hem; the front panel sits on the body with a narrow gap and no gap visible at this scale | The grey body shoulder crown is still visible above the back panel at the top; the straps show only their 2 mm thickness edge-on; the body form bottom is a simple capped cylinder |
| `round27-04-back-ortho.png` | Shaded near-orthographic back view from +Z (0.50 deg lens at 60,000 mm, 900 x 1125) on the body form: green back panel on the torso with 14 real through-openings and swept rim beads, 10 sensor nodes with lit rings/lilies and gel collars, two pairs of solid shoulder bands over the top, grey body neck/upper shoulders and lower torso visible around the cropped gel back panel, black side buckles | The back panel top edge ends below the shoulder crown so grey shoulders and neck show above the gel; the sheet's back panel is cropped in the same way; straps read as narrow vertical tabs from straight behind |
| `round27-05-bay14-closeup.png` | 4x crop of the aligned final front mask around bay 14: a ragged triangular opening in green gel, model hole 1,520 px against sheet 1,515 px (ratio 1.003, centre 0.5 mm, IoU 0.942) | Edge pixels are quantised on the 0.5 mm ortho pixel grid; the opening is slightly rounder than the sheet's jagged edge |
| `round27-06-bay17-closeup.png` | 4x crop of the aligned final front mask around bay 17: a narrow vertical slit in green gel, model hole 232 px against sheet 232 px (ratio 1.000, centre 0.6 mm, IoU 0.706) | The slit is only 232 px on the 2 px panel grid, so its outline is stepped and its shape IoU is low even though area and centre match |
| `round27-07-side-body-hidden.png` | Same near-orthographic side camera from -X with the display form removed: the front panel is a separate curved green shell on the right, the back panel a separate curved shell on the left, open underarm space between them, the solid strap bands arching over the top, the 12 drips below the front hem, and the black side webbing/pod/back mounts visible where the body used to be because they attach to the gel | The two shells are open at the sides by design (front and back panels only); floating hardware in this view is attached to the panels, not floating in the assembly; straps are seen edge-on at 2 mm thickness |

## Round 28 — anchored shoulder bands, separate drip capsules, back-panel gap

| File | What it shows | What is still wrong |
|---|---|---|
| `round28-01-front-ortho.png` | Final front gel mask, 623 x 824 px at 0.5 mm/px: green filled silhouette with 18 open bays, pendant dock, long drip fingers, 12 drips and shoulder bands (same gel colour, so only the silhouette top/side shows the bands) | Front ortho is a flat gel mask, so the shoulder bands blend into the fill; small red/blue differences remain at the contour and hem |
| `round28-02-diff.png` | Difference against the clean sheet gel mask: mostly grey overlap, thin red/blue rims along the outer contour/bays/hem, red clusters at some drip roots and top shoulders, blue sliver inside one upper-left bay edge | Remaining differences are sub-pixel edge/rim effects and small clusters around drip root collars and shoulder caps |
| `round28-03-back-ortho.png` | Near-orthographic back view on the body form: grey neck/upper shoulders and lower torso, green back panel with 14 real openings and rim beads, lit sensor nodes, two pairs of green strap ends rising above the shoulder crown, black side buckles | Straps on the back panel are the same gel colour as the panel and are only visible where they rise above the top edge; grey body shows above the cropped back panel as on the sheet |
| `round28-04-side-ortho.png` | Near-orthographic side view from -X on the body: grey torso, green front panel wrapping right with nodes/holes, green back panel left, black webbing and two buckles, small strap arch at the top, drips below | Pure side projection shows only the 2 mm band thickness edge-on; body crown and lower torso are plain grey form |
| `round28-05-side-body-hidden.png` | Same side camera with the body form removed: separate green front panel and back panel, black webbing/buckles/pod visible in the open space where the body was, strap arch linking the two panel top edges | Bands are seen edge-on as thin arches; hardware floats in the gap because it attaches to the removed body side/seams, as before |
| `round28-06-left-shoulder-back-closeup.png` | Back-left close-up on the left shoulder: grey shoulder/neck, two parallel solid green bands spanning from the back-panel top edge (upper right) to the front-panel top edge (lower left), with flared root pads meeting both green edges | Bands are still narrow (4.2 mm) because the mask tab is 8.9 mm at its top; the flat width is foreshortened at this oblique angle |
| `round28-07-left-strap-side-closeup.png` | Front-left oblique side close-up on the left shoulder: two parallel solid green bands crossing the grey shoulder, each end meeting a panel top edge with a rounded root pad | Same 4.2 mm width limit; the view is oblique rather than pure profile so the width and root pads stay visible |
| `round28-08-left-shoulder-above-hidden-body.png` | Body-hidden view from above-left of the shoulder: two parallel green bands lying across the shoulder top from the front-panel edge to the back-panel edge, with collars at both joins and no body-form mesh | Background/shadow and the body-hidden view make the surrounding gel read as a cut sheet; the pair is narrow because of the tab limit |
| `round28-09-hem-front-closeup.png` | Front hem close-up at 3.1x zoom (2100 x 840, 136 mm vertical frame): twelve separate smooth green hanging capsules below the hem, each with its own root bulb on the hem band, rounded tips, clear gaps between neighbours | Some capsules are wavy or pinched where they follow the solid lobe width; drip 8 is a short 2 mm stub and drip 3/4/5 are thinner than the widest drops |

## Round 29 — flat rectangular bands and back gap capped

| File | What it proves |
|---|---|
| `round29-01-shoulder-top-flat.png` | Straight down on the left shoulder: two flat 4.2 mm top faces with straight edges and crisp corners; 134 px across the left band at rows 180, 450, 720 = 4.169 mm each (0.031111 mm/px), matching mesh 4.20 mm within 0.031 mm. |
| `round29-02-band-meets-panel.png` | Close on the left pair's back ends: flat face, square side edge with 0.25 mm fillet and root pads seated on the back panel top edge; joint gap 0.0 mm. |
| `round29-03-back-bottom-edge.png` | Lower back panel cut edge around y = 38 mm with grey body behind; the two >3 mm points were pulled in 0.095 mm max, new gap min/median/max 0.062 / 1.802 / 2.993 mm, over 3 mm = 0. |
| `round28-01-front-ortho.png` | Updated from final tree: 623 x 824 front gel mask, 18 bays open, 12 drip fingers. |
| `round28-02-diff.png` | Updated from final tree: sheet difference mostly grey overlap, thin red/blue rims, pattern IoU 0.9501. |
| `round28-03-back-ortho.png` | Updated from final tree: back panel with 14 openings/nodes on body, both strap pairs at the shoulder top. |
| `round28-04-side-ortho.png` | Updated from final tree: side view on body with grey torso, webbing/buckles, gel wrap and thin strap profile. |
| `round28-05-side-body-hidden.png` | Updated from final tree: side view without body, separate shells, hardware in gap and flat strap pair joining panel top edges. |
| `round28-09-hem-front-closeup.png` | Updated from final tree: 3.1x front hem with twelve separate smooth capsules, own roots, zero touching pairs. |

## Round 30 — separate root pads with a slot at each pair joint

| File | What it proves |
|---|---|
| `round30-01-left-pair-joint.png` | Close on the left pair back joint: two distinct oval root pads with a visible slot (0.5 mm in x) and flat band ends; minimum pad clearance 1.003 mm, overlap 0.000 mm3. |
| `round30-02-right-pair-joint.png` | Close on the right pair back joint: two separate flat band ends and root pads with a visible slot; minimum pad clearance 1.099 mm, overlap 0.000 mm3. |
| `round28-01-front-ortho.png` | Updated from final tree: 623 x 824 front gel mask, 18 bays open, 12 drip fingers. |
| `round28-02-diff.png` | Updated from final tree: sheet difference mostly grey overlap with thin red/blue rims, pattern IoU 0.9501. |
| `round28-03-back-ortho.png` | Updated from final tree: back panel with 14 openings/nodes on body and both strap pairs at the shoulder top. |
| `round28-04-side-ortho.png` | Updated from final tree: side view on body with grey torso, webbing/buckles and gel wrap. |
| `round28-09-hem-front-closeup.png` | Updated from final tree: 3.1x front hem with twelve separate smooth capsules and own roots, zero touching pairs. |

## Round 31 — two solid gel shoulder sheets

| File | What it proves |
|---|---|
| `round31-front.png` | Front view on the form: two solid gel shoulders sit over both shoulder tops with open holes and no straps. |
| `round31-back.png` | Back view: the sheets join the back-panel top edges with holes visible and a shallow back neckline. |
| `round31-3q.png` | Three-quarter view: both shoulder sheets, holes, seams and buckles together; neckline corners still look wavy. |
| `round31-shoulder-left-top.png` | Top-down left close-up: smooth gel cap, three oval through-holes, sheet thickness. |
| `round31-shoulder-right-top.png` | Top-down right close-up: two oval through-holes and panel joins touching the sheet edges. |
| `round31-shoulder-left-above-hidden.png` | Body-hidden above-left view: continuous curved sheet band with three holes. |
| `round31-shoulder-right-above-hidden.png` | Body-hidden above-right view: continuous curved band with two holes and clean joins. |
| `round31-top-all.png` | Top view of the full vest: both sheets on the shoulder line, open holes, open neck gap. |
| `round31-ref-left.png` | Reference left shoulder photo crop at mask scale (0.4994 mm/px). |
| `round31-compare-left.png` | Same-scale side-by-side: reference left shoulder crop (left) against model front gel mask crop (right). |
| `round31-ref-right.png` | Reference right shoulder photo crop at mask scale. |
| `round31-compare-right.png` | Same-scale side-by-side: reference right shoulder crop (left) against model front gel mask crop (right). |
| `round31-front-ortho.png` | Final front orthographic gel mask, 623 x 824 px at 0.5 mm/px, 18 bays open. |
| `round31-diff.png` | Difference to the clean sheet mask: mostly grey overlap with red/blue rims at shoulders and contours. |


## Round 33

- `round33-front.png`: front; guards-shape shoulders with ragged front edge teeth.
- `round33-back.png`: back; shoulder top edges still ragged.
- `round33-3q.png`: three-quarter; shoulder sheets show ragged edge teeth.
- `round33-shoulder-left-top.png`: left top close-up; teeth along front edge.
- `round33-shoulder-right-top.png`: right top close-up; teeth along front edge.
- `round33-shoulder-left-above-hidden.png`: left hidden-body; teeth visible.
- `round33-shoulder-right-above-hidden.png`: right hidden-body; teeth visible.
- `round33-hole-rim.png`: hole rim close-up; rim smooth, front edge teeth remain.
- `round33-ref-left.png`: reference left crop.
- `round33-compare-left.png`: reference vs model left compare.
- `round33-ref-right.png`: reference right crop.
- `round33-compare-right.png`: reference vs model right compare.
- `round33-front-ortho.png`: ortho mask; shoulder top edges still notched.
- `round33-diff.png`: diff; red/blue rims remain at shoulder tops.
