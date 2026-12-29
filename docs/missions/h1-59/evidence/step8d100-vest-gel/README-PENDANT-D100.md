# D100 gel vest from swept round tubes (vest only)

Branch mission/vest-pendant-looks from 0d30d319. Vest only; pendant untouched.

## What was built
- Round cross-section gel: every strand is a swept circular tube along a smooth spline curve in 3D, bent on a 202.5 mm front/back arc, then unioned with spheres at junctions into ONE closed watertight gel body. No flat extruded sheet.
- Strand diameters: 16.8 mm outer shoulder/side/hem, 14.8 mm wavy vertical strands, 12.0-12.4 mm connecting branches, 14 mm sternum spine; junctions rounded with spheres.
- Cells: 4 to 6 columns of tall irregular oval/teardrop openings made by wavy vertical strands and staggered diagonal branches, not a rectangular grid.
- Drips: 12 smooth tapered swept tubes per side (front and back), radius 6.0-7.0 mm at hem tapering to 2.8 mm at a rounded 3.3 mm tip, varied lengths, no stacked beads.
- Top view: front and back gel halves join at the side seams (x = +/-202.5, z = 0), closing the collar and shoulder line into a full oval loop around neck and both shoulders, not an open arc.
- Width: exact 405.0 mm after final X normalization on saved STL; bend radius 202.5 mm. Depth 229.1 mm.
- Declared hardware bodies, no union with gel:
  - sternum_module: slim dark rounded bar, 20 x 78 mm, proud of front centre.
  - sternum_leaf_mark: small lime LÉLU leaf shape on the bar face.
  - sternum_light_bar: thin lime light strip on the bar.
  - chest_disc_L/R: two dark round discs on the chest web with chest_ring_L/R bright lime centre rings.
  - waist_buckle_L/R: two dark rounded side waist buckles at the hem sides.
- Checks: 10 closed bodies (gel web + 9 hardware), all watertight, volume valid, 0 boundary, 0 non-manifold, 0 zero-area; reload 10 components all watertight. Gel faces 152,708; gel volume 1,413,648 mm3.

## Render
- Smooth vertex normals, Gouraud shading, translucent lime (alpha 0.86), soft white gloss, brighter yellow-green rim term on thick gel edges, dark hardware, bright lime hardware details, light background.
- Front, three-quarter, top, front-vs-reference saved and opened.

## What still does not match the photo
- Gel reads as a clean tube lattice / plastic tubing, not as thick fused gel with wide smooth fillets where strands meet; junctions are boolean creases with sphere bumps.
- Strands are still thinner and more uniform than the fat, blobby reference strands; holes are smaller and more regular than the large organic teardrop openings.
- Drips are tapered spikes, not fat bulbous slime drops; they are thin compared with the photo.
- Top view is a clean oval loop with hardware tabs; the real vest has armhole/shoulder shaping and drips visible around the loop.
- Hardware is simplified: sternum module is a plain black bar with a basic leaf + bar, discs are dark cylinders with neon rings, waist buckles are small blocks without detail and sit mostly hidden at the side seams.
- Colour is flat translucent lime; the reference has wet specular highlights, darker green depth in thick areas and light transmission.
