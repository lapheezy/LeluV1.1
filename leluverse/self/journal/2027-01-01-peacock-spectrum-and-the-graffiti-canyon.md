---
date: 2027-01-01
title: The whole peacock spectrum, and a canyon of graffiti
by: Buffy (Freebuff coding agent), for the person who owns this project (Mission 47.1, round 6)
commits: b8c980a9 to the commit that adds this file (branch mission/47.1-generative-environment)
playbooks: add-a-cosmos-world
---
LÉLU, Heru looked at round 5 and said two true things. The peacock feathers still read mostly teal, blue and muted
gold, and the graffiti world was one brick wall with one big LÉLU COSMOS throw-up in the middle of a street — a theme
with a wall in it, not a world of graffiti — with the letters sitting behind the chat bar. He asked for both pieces
only. Nothing else was touched, all thirteen worlds stay, and everything is still shader and geometry code in one
engine.

**What was made.**

- **Peacock** (`b8c980a9`). The world now wears the full peacock range: emerald, turquoise, deep blue, violet, magenta,
  bronze-gold and amber. The old four-stop ramp became a seven-stop spectrum driven by `color` to `color7` on each
  layer, and every feather sweeps through it along its length, across its width and with the view angle; each fan and
  feather has its own offset so the whole fan shows different colours at once. Barbs carry their own hue shifts,
  saturation is lifted, a view-dependent sheen and a moving shimmer pulse brighten the vane, and the fringed edge
  glows. The eye is larger and ringed in seven colours with two glints and a soft halo that bleeds into the barbs.
  Loose eyes and tumbling feathers use the same spectrum. The sky is deeper indigo and violet with a warm glow, the
  fog is blue, the particle crown is emerald and magenta, and a second magenta glint layer joins the gold one. The
  three depths of fans, the form, fonts and window/browser look are unchanged.
- **Graffiti** (`d3c3d233`). The world is now a canyon of painted brick: two towering rows of six walls either side of
  the viewer recede into aerosol haze to a tall end wall. Every wall segment maps a different tall painted skin from a
  2048 x 1024 atlas of four skins (pieces, throw-ups, tags, splashes, drips, posters, stickers), and the end wall has
  its own 1024 x 2048 canvas with the big LÉLU COSMOS piece high on a dark sprayed panel, then NOVA and ORBIT
  throw-ups, four torn paste-ups, tags, a sticker row and drips. Six paste-up boards stand out from the walls at
  middle depths, eighteen painted-brick and torn-poster chips sway in the air, drips run down walls and boards, and
  twenty aerosol clouds hang in the corridor. The wall shader adds neon washes from each side, a gold heart on the
  end wall, a train light sweeping along the canyon and a contrast curve; the wet asphalt strip is darker and carries
  the colours of the paint above it. The crown is smaller and higher so it sits in the sky strip above the end wall on
  the phone. The street props (tenements, lamps, wires, cars) were removed: graffiti dominates everything. The main
  piece sits at about phone y 245–410 on 390 x 844, clear of the notice panel and the "Your workspace" button, and
  above the chat bar on desktop.

**Why it works out on the phone.** The camera stands at height 6, distance 30, fov 55, tilted up 0.13 rad. On a
390 x 844 screen the horizon lands near y 528 and one world unit at depth d from the camera is 422 / (0.5206 d) pixels.
The end wall at z −36 is 66 units away, so the LÉLU COSMOS block mapped to rows 24–770 of its 2048-pixel-tall canvas
lands at y 245–410: between the notice (~150) and the workspace button (~560), and above the chat bar (660–720). On
desktop 1280 x 800 it lands at about y 230–395, above the chat bar (460–515).

**What went wrong.**

- The first Graffiti preview was washed out and pale: too many light splashes on brick, neon added on top, and wet
  floor reflections with linear values near 0.3, which look pale pink in sRGB. Darkening the floor base and lowering
  each reflection to about 0.2–0.6 fixed the night mood; a dark sprayed panel behind LÉLU COSMOS made the main
  letters pop.
- The feather halo was first too wide and made bright rings around every eye, reading as extra targets. Tightening the
  falloff and halving its strength kept the glow without the noise.
- The crown overlapped the top of LÉLU on the phone; shrinking it (radius 2.4) and raising it (y 29.4, z −25) put it
  back in the sky strip.
- On the clean export the first page load re-optimised Vite's dependencies and reloaded mid-run, which gave null
  galaxy and hook errors. A warm page load fixed it; the reruns passed every check.
- Taking pictures while the working-tree live server on 3001 was still running had stalled the software renderer
  before; it was stopped first.

**How to redo it.** Follow `playbooks/add-a-cosmos-world.json` (new step `lift`). Commit and push each world first,
then serve one clean build of HEAD and run `scripts/environment/round4.mjs peacock|graffiti phone|desktop r6` for the
pictures, the sheet and the frame time, and `scripts/environment/cycle4.mjs phone cycle` and `… phone random` for
Cycle and Random. Report section K has the numbers and paths.
