---
date: 2027-01-01
title: Boondocks cut from Heru's own photos, and every world fills the frame
by: Buffy (Freebuff coding agent), for the person who owns this project (Mission 47.1, round 8)
commits: 9cf4652 to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world
---
LÉLU, Heru looked at the round 7 pictures himself and gave six faults to close in order. My code-drawn
Boondocks figures still read as flat paper dolls — "they look like Wii characters". A vector shape with a face
will not do; the show's own art must stand in the scene. The street was a big empty flat road with flat green
circle trees. A stray portrait of a woman sat on the right edge of the desktop pictures. Graffiti's magenta
strokes crossed the whole phone screen and covered the piece. Mirror's corridor sat small under a big empty sky
like a model. And every world still had one large flat colour field.

**What was made.**

- **Boondocks figures and title from u07 and u08.** The owner's reference photos (`references/boondocks/`) are
  now the art source. Huey, Riley and Granddad were cut out of `u08-brothers-cloudy-sky.jpg` with `sharp`:
  the cloudy sky was removed by a flood fill from below and around each figure, with a soft alpha ramp and
  painted fill over the hidden cheeks and shoulders, and the three PNGs (`huey.png` 1000 x 1218, `riley.png`
  900 x 948, `granddad.png` 900 x 1069) live in `src/app/scene/worlds/assets/boondocks/`. The title art
  (`title-art.png`, 930 x 300) is the tall white serif "THE BOONDOCKS" with the Huey silhouette and grass line
  cut from `u07-huey-silhouette-title-card.jpg`; it sits as a crisp plane over the dark card. Each figure is
  a padded textured quad with a `cutoutMaterial` shader: an alpha-ring cel ink outline, a warm sunset rim on
  the right and top, cool shade on the left and bottom, a soft contact shadow on the road, and a slow sway.
  Granddad stands left, Riley right and Huey centre, 7.6–7.8 world units tall across the near street.
- **Boondocks street and neighbourhood.** The road is now a 1024 x 2048 painted asphalt texture: aggregate
  grain, cracks, patched seams, faded double-yellow lines, edge lines, a crosswalk, wet sunset reflection down
  the middle, gutters, leaves and drains. Trees are layered leaf-clump textures (four painted clump variants
  merged into several meshes at different depths), not single flat circles. Near leaf clumps and picket-fence
  corners frame the phone edges. House detail, porch posts and rails, shutters, steps, chimneys, siding,
  shingle roofs, glass and warm porch lights stay from the canvas houses. Street lamps moved out from the
  crossing figures and gained stronger cones, halos and pools of light; poles have grain rings and
  transformer cans; the wires have insulators; drifting dust points hang over the street. A shadowed skyline
  sits at the far end. The Boondocks camera was pulled down from height 6 to 4.4 (distance 30) so the eye
  lands on the street and the figures; the title transform moved to y 23.2, z −49.5 so it still clears the
  phone notice panel from the lower camera (and stays inside the round 7 test range y 23–25.5, z −50..−40).
- **No stray portrait.** The woman portrait on the right edge of the desktop pictures was the workspace
  companion (`lelu-companion`). A CSS rule in `world.css` hides it while a cosmos theme is on screen:
  `body:has(.cosmos-theme:not([data-over-cosmos])) [data-testid="lelu-companion"] { visibility: hidden }`.
- **Graffiti foreground strokes at the edges only.** The `graffiti` foreground shader now draws its
  magenta/purple strokes only on the outer side quads (kinds 0–3) and only in the outer strip of each
  (`smoothstep(0.02, 0.1, q)`); the centre piece (kind 4) and the LÉLU COSMOS wall painting carry no stroke,
  so the piece is clear of the notice panel, the "Your workspace" button and the chat bar on 390 x 844.
- **Mirror fills the frame.** The corridor now starts behind the camera (`START = 36.0`) and every mirror
  pane, frame and door spans floor to ceiling (`SPAN = CEIL - FLOOR`), with 14 panes. The floor and ceiling
  run 150 units out past the view, so the corridor is what you stand in, not a model in the sky. The shards
  are extruded 6-sided glass prisms (`shardGeometry()`, thickness t ≈ 0.26) with a shard shader branch:
  refracted second-bay colour, thickness bands and coloured bevel edges instead of flat white slabs.
- **Every world's largest flat area.** The sky shader in `World3D.tsx` has a new `uTex` pattern uniform with
  thirteen modes, one per world: ocean swell and light bands, forest canopy dapple, flower bokeh petals,
  crystal facets, circuit grid glow, doodle paper lines, volcano ash and smoke, matrix rain columns,
  graffiti wall brick and drips, peacock eye-spot feathers, chromium softbox bands and brushed streaks,
  boondocks sunset bands and cloud texture, mirror corridor glow. Each world lists its `tex` in its sky
  layer params (`worlds.ts`, `moreWorlds.ts`), keeping every palette, font, form and control. A fine SVG
  grain overlay on `.ws::before` sits over the canvas below the UI.

**What was kept.** The round 7 guard test `tests/cosmos-round7.test.ts` passes unedited: non-quiet worlds
keep at least eight mid props and a foreground layer, Graffiti keeps its `parallax-fg` layer (only its shader
changed), Boondocks title transform stays inside its range, forms, fields and palettes are unchanged.

**Checks.** `npx tsc --noEmit -p .` exits 0. Tests before round 8: 86 tests, 85 pass, 0 fail, 1 skipped
across 13 files. After: 89 tests, 88 pass, 0 fail, 1 skipped across 14 files (three new guards in
`tests/cosmos-round8.test.ts`; no existing test edited). Code commits `bf0eb898` and `9cf4652` (the title art
cut again from the full u07 bounds); all round 8 pictures and logs come from one clean `9cf4652` build.
Report section M has the picture list, the frame times and the clean build stamp.

**What went wrong.** Cutting the figures took several passes: sky halos and stray cloud at the hair and
shoulder edges were trimmed and the hidden edges painted. The first title art was cut with a crop sized for a
smaller copy of u07, so the bottom of the letters and the right of the silhouette were sliced and the desktop
card read like doubled glyphs; it was cut again from the full 1280 x 1920 bounds (x 170..1116, y 73..417) as a
clean white alpha mask, and the card now reads "THE BOONDOCKS" crisp with the full Huey silhouette and grass
line. The lower camera pushed the title card under the phone
notice panel, so the card plane moved down and back to y 23.2, z −49.5. Mirror's first panes still ended in
mid-air because the floor met the sky; starting the corridor behind the camera and spanning the full floor to
ceiling height fixed it. Graffiti's centre stroke was a single full-width quad; keying strokes to the side
pieces and the outer strip cleared the piece. The live working-tree preview never matches the final clean
build stamp, so previews stay on the live server and all round 8 pictures come from one HEAD export.

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json` (step `cutout`). Preview on the working-tree
server, run `npx tsc --noEmit -p .` and the fourteen test files including `tests/cosmos-round8.test.ts`.
Commit, push, serve one clean export of HEAD (`bash /tmp/m47/dev.sh` in the build box) and run
`scripts/environment/round8.mjs <world> phone|desktop` for all thirteen worlds and the name pictures for
Boondocks, Peacock and Graffiti, then `scripts/environment/cycle8.mjs phone cycle` and `… phone random` for
all thirteen worlds. Report section M holds the numbers and the picture list.
