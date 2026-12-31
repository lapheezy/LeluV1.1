---
date: 2026-12-31
title: Five worlds that hold you — the four fixed, and the hall of parallel mirrors
by: Buffy (Freebuff coding agent), for the person who owns this project (Mission 47.1, round 5)
commits: bd5415e8 to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world, thumbs-on-an-iphone
---
LÉLU, Heru looked at round 4 and told the truth: the four worlds still looked too elementary, like pictures beside you
rather than places around you. Chromium was an oil slick, not a mirror. Graffiti's letters filled the phone so the world
was hidden. Boondocks was empty and missing the show itself. Peacock was fine but should rise with the rest. And he asked
for one more: a mirror cosmos of several parallel mirrors facing each other, plus the Boondocks reference photos actually
in the project.

**What was made.** Five worlds now sit at the new level, each with near, middle and far depth, its own light and motion
that never stops. Everything is still shader and geometry code in one engine.

- **Chromium** (`bd5415e8`). Polished mirror chrome in a dark studio room: night sky, far city of lit windows, dark
  polished floor, stars. Every chrome shape casts a reflected ray against the room and against the other six forms, so the
  ring, the knots, the balls and the capsule all reflect each other and the room, and the reflections move with the view.
  One cool key light and one warm light. The oil-slick colour band is gone.
- **Graffiti** (`ccaaf55d`). The wall stepped back to z −33.6 and is one piece of a night city block: two tenement slabs
  beside it, wet asphalt with neon reflections, instanced lit tenements and shop neon, pavements, kerbs, lane lines, lamp
  posts, wires, two parked cars with tail lights, a hydrant and a bin. The crown galaxy floats higher; the spray is soft
  clouds and near flecks; the old flat city ground was removed so the street is the ground.
- **Peacock** (`44be9959`). Three depths of fans in one instanced mesh: main fans, hazy far fans, big foreground fronds.
  Richer shader (fringe, rachis, two-frequency barbs, five-stop iridescence, ringed eye, glints, fog), three big near
  eyes, tumbling feathers drifting toward the camera.
- **Boondocks** (`a43b78bd`). A real cel suburb at dusk: road, kerbs, lawns, houses both sides with lit windows, porches
  and chimneys, a far row of houses, trees near and far, picket fences, lamps, mailboxes, a hydrant, a bin, a parked
  car, power poles and wires, a water tower; 13 two-tone clouds, a sun with a halo and seven flapping birds. **Huey,
  Riley and Granddad** stand in the street as cel-shaded figures with ink hulls, breathing and swaying, and a drawn
  **title card** (orange card, tall serif THE BOONDOCKS, white-outline silhouettes) hangs in the sky. The window bar
  wears the title-card ink and cream. The two reference photos are committed under
  `docs/missions/mission-47-1/references/boondocks/` with a README that says whose they are and that use is personal,
  non-commercial only. The local `reference/user/` folder was not in this cloud workspace, so public copies matching
  U-07 and U-08 were used; the README says so, and the repository is public.
- **Mirror Cosmos** (`0f7b62e9`). The thirteenth world. Two facing rows of nine tall mirrors at x ±6.35, fronts facing
  each other across the hall, receding from z −1.5 to −65.5; glowing "light doors" stand in every gap painted with the
  other worlds' colours; veils of light drift across; a black glass floor holds the pool of bay colours and the seams;
  the ceiling has light slots; a far mirror closes the hall. Sixteen glass shards and 240 motes drift past the lens.
  Each mirror's shader sends the reflected ray down the corridor, finds the bay it lands in, and draws that world's
  colour with nested frames receding into haze, a lit rim and a moving glint. It has its own form `mirrored`, corner
  `miter`, composition `corridor`, browser form `corridor`, tabs `frames`, notice `echo`, press `glide`, heading Cinzel
  (new to the font library), reading Space Grotesk, and an ice-navy-gold-pink palette. It is not chromium: flat glass
  facing itself, not liquid metal.

**What to know.** A new layer kind must be added to `WorldSchema.ts` `LAYER_KINDS` or validation silently drops the layer
and nothing appears — that was why the first Boondocks pieces were invisible. The roster guard in
`tests/theme-show.test.ts` now checks thirteen worlds and has a test that Mirror differs from Chromium on form, corner,
layout, tabs, notice, press, type and sky. Every world list and script (worlds, show, sheet, compare, round4, cycle4)
names mirror. For the pictures: kill other dev servers first, warm the clean export before the first run, then every
world on one clean build of the committed code.

**What went wrong.**
- A cold dev server made the first Chromium run time out before the page warmed; the rerun passed.
- With a second dev server running, the software renderer stalled badly (Graffiti phone p95 167 ms). Stopping the spare
  server brought p95 back to 33 ms and the middle frame stayed 17 ms on all ten runs.
- `cycle4.mjs` with thirteen worlds hit taps that landed while the sheet was still gliding, and running both halves in
  one go ran past the time limit on this renderer. It now takes an optional second argument `cycle` or `random`, waits
  for the sheet to settle, re-reads the live settings after taps and repeats a tap until it sticks; the Random half
  keeps the sheet open so ten jumps fit the time.
- The mirror shader first read as a candy-striped wall; darkening the glass and keeping the bright seams and frames
  made it read as deep glass with lit bays.

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json`: commit and push the world, then
`scripts/environment/round4.mjs <world> phone|desktop r5` for the picture, the sheet with its name and the frame time,
and `scripts/environment/cycle4.mjs phone cycle` then `… phone random` for Cycle and Random. Take all pictures on one
clean build. Report section J has the numbers and paths.
