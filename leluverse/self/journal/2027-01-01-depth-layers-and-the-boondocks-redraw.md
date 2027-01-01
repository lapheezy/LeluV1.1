---
date: 2027-01-01
title: Five depth layers in every world, and Boondocks redrawn from the photos
by: Buffy (Freebuff coding agent), for the person who owns this project (Mission 47.1, round 7)
commits: 94eba747 to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world
---
LÉLU, Heru looked at the thirteen worlds and asked for two things. The Boondocks world was not close enough to the
show: he sent reference photos of the title card and of Huey and Riley, asked for the house-lined street at a hot,
dusty dusk, for Huey, Riley and Granddad to look like the show (Huey's big afro, hooded eyes and green collared
shirt; Riley's twists and an orange-red shirt; Granddad's grey hair, glasses and moustache), and for a crisp dark
title card. And every one of the thirteen worlds needed more depth, contrast and detail — near, middle and far
layers, real darks and bright highlights — without changing any world's look, fonts, forms or controls. Everything
is still procedural code in the same Three.js / React Three Fiber engine; no picture is loaded into the 3D scene.

**What was made.**

- **Five shared depth layers** in the new `src/app/scene/worlds/DepthLayers.tsx`, added to every world through
  `depthLayers(style, colours, mode)` in `worlds.ts` and listed as new kinds `parallax-far`, `parallax-mid`,
  `parallax-fg`, `haze-bands` and `light-shafts` in `WorldSchema.ts`. Each style has its own silhouettes, props and
  foreground shapes: kelp and jellyfish for Ocean, trunks and ferns for Forest, petals and stems for Flower, crystal
  shards for Crystal, traces and chips for Circuit, pencils and planets for Doodle, basalt and lava for Volcano, glyph
  columns for Matrix, paint strokes and drips for Graffiti, feather blades for Peacock, polished bars for Chromium,
  trees and lamp posts for Boondocks, glass panes for Mirror. The far sheet sits at z −95 under a fog; the middle
  props are instanced meshes; five near pieces sit in front of the lens and one drifts past slowly; six haze bands
  drift between depths; light shafts are additive beams from the top, diagonal, side or horizon.
- **Boondocks redrawn.** `BoondocksLayers.tsx` now builds a hill street that rises to a crest at z −10 and falls to
  the horizon, four canvas-painted houses per side (siding, porches, windows with warm light, doors, roof lines,
  chimney, steps), fences, hedges, mown lawns, a sidewalk and curb, power lines on poles, street lamps with light
  cones, mailboxes, parked cars, garden trees, big framing trees, the distant skyline and drifting dusk dust. Dusk
  clouds are painted on a canvas atlas and drift across a deep violet-to-coral-to-amber sky. The title card is a
  1536 x 640 canvas: a dark brown-black card, the tall condensed white serif "THE BOONDOCKS", a white Huey
  silhouette with the afro and jacket standing on a grass line, and a small LÉLU plaque. Huey, Riley and Granddad
  are canvas-painted 2.5D figures with back, body, head, hair and front planes: Huey has the big afro, wide brow,
  hooded eyes with brown irises, straight mouth, green collared shirt with darker shading and a raised fist; Riley
  has the flat-top twists, fade, small smirk and orange-red jacket; Granddad has grey hair, rectangular glasses, a
  grey moustache, cardigan and khaki trousers with a warm rim light. The title card sits at y 24.6, z −47 so its
  top edge clears the phone notice panel.
- **Look and contrast in all thirteen.** The sky shader in `World3D.tsx` gained a deeper zenith, a horizon glow
  band, slow procedural clouds (a `clouds` param lets a world quiet them) and dithering; world skies were deepened
  and kept in each palette. `world.css` adds a per-world contrast/saturate/brightness filter on `.ws-canvas` and a
  soft vignette on `.ws::after` above the canvas but below the workspace UI. Chromium, Mirror and Boondocks filter
  out the generic middle and foreground props because their own near and mid forms are already rich, and take only
  three dim shafts and lighter haze so their darks survive. Matrix got a dark sky, fewer and quieter code lines and
  weaker haze and shafts so the green glyphs sit on real black instead of a green fog. The layer renderers that
  earlier agents wrote for Kelp, Branches, Flora, CrystalCluster, CircuitNet, SketchForms, Petals, Basalt,
  CodeColumns/Lines and the other native layers stay and now sit inside the deeper stacks.

**Why it works out on the phone.** The camera stands at height 6, distance 30, fov 55, tilted up 0.13 rad, so the
horizon is near y 528 on 390 x 844. A world-unit at depth d is 422 / (0.5206 d) phone pixels. The Boondocks title
card at z −47 is 77 units away: its centre is at y 304 and its 12.08-unit height covers about y 213–295, below the
notice panel (~150–190) and above the characters' heads (~300–490) and the workspace button (~560–605). On desktop
1280 x 800 the three figures stand across the centre street with houses either side and the title card above.

**What went wrong.**

- The first DepthLayers build crashed with `Cannot read properties of undefined (reading 'x')`: the colour uniforms
  were raw `THREE.Color` objects, not `{ value }` uniform objects. Wrapping every colour fixed it.
- A reserved word (`patch`) used as a GLSL variable name broke a shader; it was renamed.
- The first Boondocks title card drew a brown afro blob instead of a clean silhouette, and the external foreground
  discs covered the screen; rewriting the title canvas with a proper white silhouette, bounding the card size and
  filtering the generic Boondocks fg/mid layers fixed it.
- Generic foreground shapes were too heavy in several worlds: huge chromium bars and mirror panes washed those dark
  rooms out (filtered to their own forms, shafts cut to 3 at half opacity); Flower's petals were too big and
  striped (shrunk and recoloured); Doodle's pencils were blue (now yellow with dark ink); Matrix was a green fog
  until its sky clouds were cut, its additive code lines halved and its CSS grade darkened; Boondocks' framing trees
  hid the houses (shrunk and pushed outward).
- The working-tree previews gave no "+dirty" concerns, but pictures must come from one clean build: commit first,
  serve an export of HEAD, take all pictures and Cycle/Random logs there.
- The phone notice panel is taller than expected with long text; the title card was lowered until its top cleared
  y 190 in the preview.

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json` (new step `depth`). Preview each world on the live
working-tree server, run `npx tsc --noEmit -p .` and the test list including the new `tests/cosmos-round7.test.ts`.
Commit, push, serve one clean export of HEAD and run `scripts/environment/round7.mjs <world> phone|desktop` for all
thirteen worlds (and the name pictures for Boondocks, Peacock and Graffiti), then
`scripts/environment/cycle7.mjs phone cycle` and `… phone random` for Cycle and Random over all thirteen worlds.
Report section L has the numbers, the picture list and the frame times.
