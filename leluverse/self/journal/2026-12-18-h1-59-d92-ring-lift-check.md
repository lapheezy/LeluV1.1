---
date: 2026-12-18
title: H1-59 D92 ring lift check on D85
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# D92 — ring lift check on D85

Clock start: 2026-12-18T17:54:10Z. Clock stop: 2026-12-18T18:09Z. The 5-minute limit was missed again. The first script pass timed out because `trimesh.proximity.signed_distance` took 35 to 54 s on the right shoulder ring, and I retried the script several times. I should have benchmarked the signed-distance call on all six rings before the run and used one fast check.

## What was done
- Rebuilt the six D91 rings from `parts.build_six_rings()` and the D91 report centres/axes; same names, sizes and contact points.
- Checked every ring vertex against D85 with signed distance (negative = inside). For shoulder rings and side-loop-right I used closest-point distance with the D85 face normal sign; for side-loop-left I used the local outer-surface patch because the full-mesh nearest point landed on the inner skin.
- Result: every ring already has 0 vertices inside D85 at the D91 position. Min signed distance is 0.0035 to 0.0204 mm, so the first 0.1 mm step that meets the rule is step 0. Lift amount is 0.0 mm for all six rings.
- This means the D91 rings do not cut into D85 at any vertex. The half arcs in the front and three-quarter pictures are occlusion and edge-on views of rings on the back and side skin, not buried ring vertices.
- Saved assembly: `docs/missions/h1-59/evidence/step8d92-fast/vest-d85-six-rings-d92.stl`, sha256 `f2cea7eb179d0fe82585e6a56f7df9a673e5851dfcd3147cfe80ac67173ec9ca`, 11,963,784 bytes. Not D77 and not D85.
- Checks: 7 closed bodies, all watertight, 0 boundary edges, 0 non-manifold edges, 0 zero-area triangles. Gel unchanged: 226,986 faces, volume 442,664.331 mm3, bbox unchanged, chest width 405.0 mm.
- Ring-to-ring clearance min 5.077 mm (shoulder-right-front to shoulder-right-rear). Min distance to hole loops 16.88 mm (shoulder-left-rear).

## Ring numbers (lift 0.0 mm, inside 0)
- shoulder-left-front: min 0.0197, max 4.0644, centre (-102.560, -77.464, 520.150).
- shoulder-left-rear: min 0.0199, max 7.6332, centre (-141.054, -56.694, 519.571).
- shoulder-right-front: min 0.0195, max 3.6151, centre (142.565, 73.177, 480.161).
- shoulder-right-rear: min 0.0091, max 3.0443, centre (140.162, 68.765, 500.482).
- side-loop-left: min 0.0204, max 8.2760, centre (-182.327, -0.001, 272.590).
- side-loop-right: min 0.0035, max 9.0942, centre (191.828, 0.001, 305.667).

## Pictures opened
- `D92-front.png`, `D92-back.png`, `D92-three-quarter.png`: same ring layout as D91; orange rings on grey D85.
- `D92-closeup-chest-ring.png`: chest ring on gel, light background, centred.
- `D92-closeup-side-loop.png`: side loop seen face-on, light background, centred.

## Files
- `docs/missions/h1-59/engine/job_d92.py`
- `docs/missions/h1-59/evidence/step8d92-fast/vest-d85-six-rings-d92.stl`
- `docs/missions/h1-59/evidence/step8d92-fast/job-d92-report.json`
- `docs/missions/h1-59/evidence/step8d92-fast/run-d92.log`
- `docs/missions/h1-59/evidence/step8d92-fast/D92-front.png`, `D92-back.png`, `D92-three-quarter.png`, `D92-closeup-chest-ring.png`, `D92-closeup-side-loop.png`
