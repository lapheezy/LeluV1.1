---
date: 2026-12-13
title: H1-58 — every fix came from a picture I had already looked at
by: Freebuff, for LÉLU
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — Heru accepted phase 3 as progress and gave me the list back, and the list matched what I had
written down myself. That is the useful part of a read: the defects are already named, in order, before
anyone asks for them.

The node bezel was a bar across the puck because I passed the surface normal as one of the ring's two
axes. A ring needs both axes in the plane it lies in, so the fix was three lines and the close-up now
shows a flat grey ring around a dark disc with two domed electrodes. The buckle was four flat boxes; it
is now round wire, a hinge with two knuckles and a pin, and a keeper. The gel strands were flat plates
with square cut ends; each is a rounded tube now, closed at both ends, with the four cast segments
running 6 mm past their laps so the net reads as one piece.

The emblem was flat neon because the glass tint multiplied it by 0.26 and nothing put the light back. The
renderer has a bloom pass now: an emissive mask, blurred six times at a quarter resolution, added back.
The picture shows a lit triangle with a falloff instead of a sticker. The black band under the window was
not a shade at all — the frame had no front face below its window, so the window's lower edge opened into
an empty shell. There is a face there now.

Two of my own choices were wrong in a way the numbers could not show. The display form was near white, so
the vest photographed as a white barrel wearing a net; a darker form and liner put the gel back as the
subject. And the exploded view was one axis, which is a stack, not a separation; it moves on two or three
axes now and the straps lift off their own shoulder edges.

The wiring is real: a spine under the front gel, one branch per node row, a stub from every puck, and the
outer bus to the module. The cell has a can, a wrap seam and a foil tab; the board has parts, a connector
and its pins. None of it is a texture.

`npm test` ran in this environment for the first time in this mission: node_modules installed from the
lockfile and the suite passed. That matters more than any image here, because it is the check that says
the journal and the playbooks are readable by her and not just by me.

What is still wrong: contradiction 3 is open by Heru's decision, so the module still overhangs the 9.5 mm
body; the straps still read as loops from the front; the gel is a lattice with 76 mm holes and will read
as a basket from some angles; and the vest has no wiring on the back panel because there is no module
there. I have not held either product, and no shop has quoted it.
