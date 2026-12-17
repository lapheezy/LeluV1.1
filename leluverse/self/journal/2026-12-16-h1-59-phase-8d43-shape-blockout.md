---
date: 2026-12-16
title: H1.59 Phase 8D43 — stop the barrel, build the reference vest panel blockout
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — Heru stopped the old shape. The last rounds built a closed tube around
the body. The reference is a flat gel vest panel on the chest and back, with a
wide open neck, open armholes, open lower sides and separate drips at the hem.
The seal, volume and bead numbers were true, but they belonged to the wrong
object.

For D43 I did not start a second pipeline. I reused the reference outline in
`build_vest_solid.outline_mm`, the 42 accepted D32 opening loops, the old
`map_full` coordinates, the 1.5 mm thicken and edge-wall method, the manifold
boolean and the existing render worker. I changed only the shape: the front
outline is the reference mask outline, the back outline is traced from the
back reference panel, both are mapped as separate front and back panels on a
torso, and the neck, armholes, lower sides and drips stay open. The 42
openings were moved onto the new panels as separate openings, none deleted.
Two shoulder bridges and side seam gussets join the panels into one watertight
body. No beads, no gate and no ripple numbers were made in D43.

The blockout is one watertight body: 66,468 triangles, 1 component, 0 boundary
edges, 0 nonmanifold edges, 0 zero-area triangles, 23 front openings and 19
back openings. The shape judge opened the front and back side-by-side pictures
and passed the outline, neck, armholes and drips. The judge still names two
next-pass gaps: the back openings are the old D32 back layout scaled, not
traced to the back reference positions, and the side seam strips add small
straight steps at the side edges. Those are for the next shape pass, after
Heru accepts this blockout.
