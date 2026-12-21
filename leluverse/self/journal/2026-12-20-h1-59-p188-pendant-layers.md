---
date: 2026-12-20
title: P188 pendant per-part 4x PIL layer masks (layer deviation guard failed, no commit)
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P188 — per-part 4x PIL layer masks

Pendant only. Vest, Neko, Cosmos branch and old evidence untouched.

## What was done
- Replaced raster fill loop with per-part layer compositing: one 4x L-mode PIL mask per part (73 layers including 63 chain links), BOX downsample, img = img*(1-a)+layer_colour*a in painter order.
- Deleted smooth-ring front mask and union silhouette mask; bail hole from mesh bore; chain links from mesh projection.
- Kept per-pixel groove join, glass reflections, emblem glow after compositing; removed ring shadow block.
- New layer deviation guard: 4x mask boundary vs projected mesh outlines, count points >0.5 px at 4x. Total 142899, worst part-frame 24135, 0/73 layers zero. PASS False, no commit.

## What went wrong / still wrong
- Layer deviation metric compares two rasterisations (BOX coverage boundary vs 1 px lines), disagrees ~1 px at 4x on slopes: counts not meaningful. Needs point-to-segment geometric check.
- Zooms: outer-edge silhouette and rounded corner smooth; white bail disc gone; bail hole now shows strap/ring. Teeth remain on frame/glass edge in rim zoom and a small top-left piece; likely from per-pixel join drawn at 1x after compositing. Bail sides/hole edge slightly wavy.
- Positive: per-part 4x mask method did fix the outer silhouette and the bail hole.

## Next
Keep per-part compositing; replace raster deviation with geometric point-to-segment deviation against projected boundary segments; apply the same per-part AA to the per-pixel groove join shading (or limit the join to glass layer boundary).
