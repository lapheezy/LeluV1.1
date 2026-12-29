---
date: 2026-12-17
title: H1-59 D62 vest acceptance run — exports, gate, drawing sheet
by: Buffy
commits: []
playbooks: []
---
D62 accepts the D61 assembly (STL sha256 2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a; 31 closed bodies = 1 shell + 30 beads; 457,014 tris; watertight; genus 60) without rebuilding geometry. Exports: STEP 113,472,733 bytes AP214CD mm with 31 named products and 31 solids read back (`2b11027b...c61`, over 50 MB so kept out of git); GLB 8,227,544 bytes 31 named nodes (`a3f0f81c...8d6`); 3MF 6,064,658 bytes 31 named objects/build items (`c6e55b91...07b`). Export gate PASS exit 0 on the assembly with `expect_components:31`; REFUSE exit 2 on beads-d61.stl with reason `vest export gate refused exports/beads-d61.stl: component_count 30 (need 31)`. Gate code patched with optional `expect_components` and per-component checks. Drawing sheet A1 1:2 from the real assembly: DXF/SVG/PDF; DXF read-back width 468.0007 vs bbox 468.001, height 570.5011 vs 570.501, depth 230.7523 vs 230.752; HOLES 30, BEADS 30; D60 front 35,165.5 / back 33,479.1 present; BOM 1 gel shell green gel + 30 beads gold beads. Fixed drawing contour sharing bug, raster pinhole contours, hole/bead count selection, and label/BOM overlaps; inspected rasterized PDF. STEP read-back renders front + 3q done from STEP tessellation (31 solids, 45,908 tris), plus BOM/dimensions table picture. Acceptance report `docs/missions/h1-59/H1-59-VEST-ACCEPTANCE.md`. Not done: moulded one-piece vest, hardware rings, pendant.
