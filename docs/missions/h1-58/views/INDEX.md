# H1.58 view set

Every image is 1600 × 2000 px, plain background, shaded by
`models/lelu_render.py`. Each one was read before it was kept; the last column
records what is still wrong in it, so no image is presented as finished.

## Pendant (EEG pendant, 25 × 40 × 9.5 mm body, 500 mm chain)

| File | What it shows | What is still wrong |
|---|---|---|
| `pendant-01-front.png` | The teardrop frame face on: bezel ring, inset dark glass, the lit emblem with a soft falloff, bail and ring at the top, the board's connector pins glinting at the window's lower edge | No engraving; the pad and the module still break both silhouettes; the emblem's colour is saturated |
| `pendant-02-rear.png` | The copper back plate, the rear rim, the gasket land, the bail and the ring behind | Plain back plate; the module breaks the rear edge |
| `pendant-03-side.png` | The 9.5 mm profile: proud glass at the front, the frame wall, the module standing 2.4 mm proud, the back plate | The module's 12.5 mm width still overhangs the 9.5 mm body (contradiction 3, left open by Heru) |
| `pendant-04-three-quarter.png` | Frame, glass, bail and module together, the way the piece is worn | The bail's root is now buried but still reads as a change of section |
| `pendant-05-closeup-bezel-emblem.png` | The bezel, the glass dome, the glass seat and the lit emblem: cyan triangle, violet circle, violet bar, each with a halo | The close-up is tighter than the window, so the bezel is cut at the top |
| `pendant-06-closeup-bail-chain.png` | The strap bail, the 1.8 mm bore wall, the jumper ring threaded from the front, the eyelet | The eyelet ring behind the bail reads as a second hole |
| `pendant-07-human-scale.png` | The whole 500 mm necklace and the pendant at its true size | The loop is drawn as a free ellipse; on a neck it would hang narrower at the top |
| `pendant-08-exploded.png` | Glass, guide with the emblem, board with parts, cell with its tab, frame, gasket and back plate separated on two axes | The gasket reads as a thin wire loop |
| `pendant-09-internal.png` | The window with the cover glass, the light guide and the emblem left out: the board, its parts, the connector pins and the cell in the cavity | The cell fills most of the cavity, so the board is only partly visible |

## Vest (slime vest, 418 × 347 × 244 mm as built)

| File | What it shows | What is still wrong |
|---|---|---|
| `vest-01-front.png` | Rounded gel strands meeting at smooth crossings, twelve flat node pucks with bezel rings and two domed electrodes each, the sternum module with its LED, the harness conductors visible through the holes, closures at both seams | The 76 mm holes make the garment read as a net over a form, not as a skin; the straps still read as loops from the front |
| `vest-02-rear.png` | The back panel's strands, its six nodes, the binder, the straps joining it | No module and no harness on the back, so it reads plainer than the front |
| `vest-03-side.png` | The side seam, the webbing with stitch rows, the four-bar buckle and its keeper, the hinge plate and knuckles, the gel thickness, the straps over the shoulder | The module's bus and tail read as one dark strip down the front; a strand end pokes at the top left |
| `vest-04-three-quarter.png` | The garment as a whole, both shoulder joins, the closures, the module | The shoulder straps still stand off the form |
| `vest-05-closeup-sternum-module.png` | The module, its bus, the LED window, a node with its flat bezel and two domes | The module sits on the net rather than in it |
| `vest-06-closeup-node-and-seam.png` | A node, the rounded strand crossings, the seam lap at real width | The lap step between the two cast segments is visible as a ridge |
| `vest-07-human-scale.png` | The vest on a torso at 1:1, with the neck stub for scale | The form is a display aid, not a product part |
| `vest-08-exploded.png` | The front and back panels moved 62 mm apart on z and 18 mm on x, the module 118 mm forward and 30 mm across, the closures out 86 mm and 18 mm forward, the straps up 26 mm | The bus branches stretch between the moved parts |
| `vest-09-internal.png` | The front gel removed: liner, twelve node pucks, the harness with its spine, rows and stubs, the module and the closures from inside | The pucks look fixed to the liner; the harness ends at the pucks with no connector |

## Viewer checks

`viewer-check-pendant.png` and `viewer-check-vest.png` are screenshots of
`viewer/index.html` loading `models/pendant.glb` and `models/vest.glb` through
three.js. The page reports the real bounding size, the triangle count and the
part count for each file, and the model can be orbited and zoomed.
