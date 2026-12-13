# H1.58 view set

Every image is 1600 × 2000 px, plain background, shaded by
`models/lelu_render.py`. Each one was read before it was kept; the last column
records what is still wrong in it, so no image is presented as finished.

## Pendant (EEG pendant, 25 × 40 × 9.5 mm body, 500 mm chain)

| File | What it shows | What is still wrong |
|---|---|---|
| `pendant-01-front.png` | The teardrop frame face on: bezel ring, inset dark glass, lit emblem, bail and ring at the top | The glass-tinted emblem reads as a printed mark rather than a light; the seat under the window is a black band; the pad and module are flat ears at the silhouette |
| `pendant-02-rear.png` | The copper back plate, the rear rim, the gasket land, the bail and the ring behind | The module and its button break the rear silhouette; the back plate is a plain surface with no engraving |
| `pendant-03-side.png` | The 9.5 mm profile: proud glass at the front, the frame wall, the module standing proud, the back plate | The module's plate shows a faint hatch (shadow acne) on its upper half; the button and screw read as a disc and a dot |
| `pendant-04-three-quarter.png` | Frame, glass, bail and module together, the way the piece is worn | The bail's root still shows a step where the strap meets the shoulder |
| `pendant-05-closeup-bezel-emblem.png` | The bezel, the glass dome, the glass seat and the emblem: cyan triangle, violet circle, violet bar | The emblem has no bloom; the glass's top edge shows a small refraction displacement |
| `pendant-06-closeup-bail-chain.png` | The strap bail, the 1.8 mm bore wall, the jumper ring threaded from the front, the eyelet | The strap is faceted where its section changes; the eye plate reads as a pedestal under the strap |
| `pendant-07-human-scale.png` | The whole 500 mm necklace and the pendant at its true size | The loop is drawn as a free ellipse; on a neck it would hang narrower at the top |
| `pendant-08-exploded.png` | Glass, guide with the emblem, PCB, cell, gasket and back plate separated along z | The separation is one axis only; it is a stack, not a full assembly drawing |
| `pendant-09-internal.png` | The cavity with the back plate and cavity floor off: guide, emblem, PCB and cell in place | The cell and PCB are boxes; there is no wiring |

## Vest (slime vest, 418 × 347 × 244 mm as built)

| File | What it shows | What is still wrong |
|---|---|---|
| `vest-01-front.png` | The gel net, twelve nodes with electrode domes, the sternum module, the closures, the straps | The neckline is wide and low; the neck of the display form is a plain cylinder; the straps read as loops at the shoulder |
| `vest-02-rear.png` | The back panel's net, nodes and binder, with the straps joining it | The back nodes have no module or bus, as the sheet says, so the back reads plainer than the front |
| `vest-03-side.png` | The side seam, the closure webbing and buckle, the gel thickness, the form | The closure reads as a flat tab standing off the seam |
| `vest-04-three-quarter.png` | The garment as a whole, both panels and the shoulder joins | The straps still look like handles; the form's shoulder is visible above the neckline |
| `vest-05-closeup-sternum-module.png` | The module, its bus, the LED window, a node with its bezel and two domes | The module sits on the net rather than in it; the strand ends at the module are cut square |
| `vest-06-closeup-node-and-seam.png` | A node, the strand crossings and the seam lap at real width | The gel strands are prismatic, not rounded |
| `vest-07-human-scale.png` | The vest on a torso at 1:1, with the neck stub for scale | The form is a display aid, not a product part |
| `vest-08-exploded.png` | The front and back panels moved 62 mm apart, the module and bus 118 mm forward | The bus branches stretch between the moved parts, so it reads as a distortion, not a parts breakdown |
| `vest-09-internal.png` | The front gel removed: liner, node pucks, bus and module from inside | The pucks look fixed to the liner; there is no inner wiring to the bus |

## Viewer checks

`viewer-check-pendant.png` and `viewer-check-vest.png` are screenshots of
`viewer/index.html` loading `models/pendant.glb` and `models/vest.glb` through
three.js. The page reports the real bounding size, the triangle count and the
part count for each file, and the model can be orbited and zoomed.
