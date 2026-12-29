---
date: 2026-12-17
title: H1-59 D71 narrow side wings to chest 405 and deepen neckline from D69
by: Buffy
commits: []
playbooks: [h1-59-fast-cad-loop]
---
D71 starts from accepted D69 STL `docs/missions/h1-59/evidence/step8d69/vest-moulded-d69.stl` (sha256 `ae6861698968fe715c8794afefb801faf6fb3a11af16d914b5e81479eb7ac07c`, commit `08641df1`). D69 top view was accepted; D71 narrows the side wings to chest 405 mm and deepens the neckline. Nothing outside `docs/missions/h1-59/` was edited.

What changed: smooth vertex transform on the D69 mesh, loops and bead rings. X is scaled by 405/468 = 0.86538, so overall width goes from 468.0 mm to 405.0 mm and chest is 405 mm. Back collar top is lowered by 20 mm smoothly near x=0 (y>0, z>480), so neckline depth goes from 34.0 mm to 54.0 mm. Topology is unchanged: 1 body, genus 30, watertight, 30 holes (15 front + 15 back), raw zero-area 0 / raw edges >2 faces 0 / raw boundary 0. Collar and shoulder heights stay: front shoulder top 571.047 mm, back 570.416 mm, overall height 570.55 mm, depth 230.75 mm.

Two candidates ran in parallel: A (chest 405, neck 54 mm) and B (chest 405, neck 49 mm). Both have front/back width 405.0 mm and aspect 0.710. The shape judge picked A because its neckline 54 mm matches the back reference 54.4 mm and is close to the front reference 49.6 mm. The back reference is 378.9 mm wide because it is worn on a body with sleeves and perspective; the standalone front reference is 404.3 mm and the fixed chest 405 mm rule sets the width. Orthographic front and back silhouettes of one closed solid are the same projection, so front and back cannot have different widths in orthographic view.

Final STL `docs/missions/h1-59/evidence/step8d71/vest-moulded-d71.stl`: sha256 `6f34b001f018a6b47b9eea6b1d9f921dcfb25311fc31c0f91925aa244f310202`, 11,349,384 bytes, 226,986 faces, 113,435 vertices, volume 424,762.31 mm3. Front outline error before 67.5 mm max / 21.5 mm mean, after 58.5 mm max / 18.6 mm mean. Back outline error before 255.0 mm max / 30.5 mm mean, after 220.5 mm max / 26.4 mm mean (back reference is narrower because worn on a body). Top-view mirror row error at 8 px/mm is 0.125 mm, left equals right, smooth outline; top width is now 405 mm. Loops max surface gap 0.003714 mm; bead top rings max gap 0.0019 mm.

Gate (`gate_d71.py`): PASS exit 0, 1 body, 30 holes (15+15), raw 0/0, watertight, genus 30; REFUSE exit 2 on beads-d65.stl. Consistency (`consistency_d71.py`): all 17 rows pass, max count diff 0, max length diff 0.0036 mm <= 0.05 mm, DXF holes 30. Drawing (`drawing_d71.py`): DXF/SVG/PDF/PNG, 30 holes, 8 dimensions, width 405.00 mm. Exports (`export_d71_fast.py`): GLB 4,085,852 bytes and 3MF 2,866,175 bytes, both single named solid; STEP skipped to fit the 10-minute clock.

Clock: start 21:20:40, stop 21:29:50, total 9.17 min. Slowest step: finalize chosen candidate 0.49 min (job total 1.10 min); gate/drawing/consistency/export about 2 min. What still fails: front outline error is still 58.5 mm max / 18.6 mm mean because D71 only scales width and deepens neckline; the side-wing/armhole and lower hem shapes still differ from the reference. Back outline error is 220.5 mm max / 26.4 mm mean because the back reference is 378.9 mm wide (worn on a body) while orthographic back silhouette is 405 mm. STEP was not exported.
