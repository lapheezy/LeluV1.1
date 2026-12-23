# H1-59 Vest Acceptance — D68 Fast Incremental Shoulder Fix from D67

**Status:** D68 complete under the fast engine: one-piece moulded vest, 30 holes (15 front + 15 back), symmetric top-view shoulder/side-wing outline built by cutting only the faulty region of the accepted D67 STL and replacing it from the saved symmetric shoulder part. Part A engine commit `9d30e29a`; base D67 commit `57595861`.
**Date:** 2026-12-17
**Branch:** `mission/h1-59-universal-visual-engineering`
**D68 output STL:** `docs/missions/h1-59/evidence/step8d68/vest-moulded-d68.stl`
sha256 `e89dd1850ac37728d2292e0b6d7a2f0da32b4e48408132b1102b27640e2a6d75`, 10,569,084 bytes, 211,380 triangles.

## 1. Fast engine rules (permanent, docs/missions/h1-59/engine)
- One parameter table: `params.json` (all sizes, views/camera, faulty region box, owners, rules).
- Parts library: `parts.py` + `parts/` (shoulder outline, collar, six rings, saved symmetric shoulder part `symmetric_shoulder_d68.npz`).
- Clock and timing: `engine.py` gives every step a visible 5-minute hard limit, logs `minutes` per step to `engine-clock.log`/`timings.json`, stops after two failures, reports the slowest step.
- Incremental edit: `job_d68.py` loads D67, cuts region `z <= 430/440` and replaces it; no full-model rebuild. Candidate build wall time 0.05 min for both in parallel.
- Top view first: 2 px/mm orthographic top view, left/right mirror overlay (`x -> -x`), mirror error number, reference-photo shoulder outline overlay (`refpack-07`), all before any full render.
- Cheap check before render: topology/bounds/zero-area check runs before pictures. Full gate runs once before commit (`gate_d68.py` PASS).
- One owner end to end: Builder (existing engineering executive). Shape judge: Designer+Fashion lane (strong free model helper), wrote `step8d68-fast/judge-pick.json`, picked candidate B (`B-full-patch-z440`).
- One approval: owner order in this chat before the job (fix top-view shoulders; keep chest 405 mm, one piece, 30 holes, collar/shoulder heights); no mid-job questions.

## 2. D68 method and change
D67 had a blocky left side wing (top-view block x -211..-149, y 1.6..87, mostly z300-400) and a missing right notch; top-view mirror error was 48.303 mm max. `engine/job_d68.py` cut the faulty shoulder/side-wing region from D67 (keeping D67 above z=430/440 and the accepted collar/shoulder crown) and inserted the saved symmetric shoulder part. Two candidates ran in parallel: A region z<=430, B region z<=440. Judge picked B. `engine/finalize_d68.py` ran the accepted manifold-preserving short-edge cleanup and 4-decimal STL precision pass, then verified 30 D65 loop vertices on the final STL surface (max gap 0.003405 mm) and 30 bead top rings (max gap 0.004911 mm), one component, genus 30, raw zero-area 0, raw edges >2 faces 0, raw boundary 0.

## 3. D68 final checks
| Check | Required | Measured | Result |
|---|---|---|---|
| STL sha256 / bytes / triangles | one solid | `e89dd185...a6d75` / 10,569,084 / 211,380 | PASS |
| Raw saved STL | zero-area 0, edges >2 0 | 0 / 0; boundary 0; repeated-vertex faces 0 | PASS |
| Watertight / boundary / non-manifold | true / 0 / 0 | true / 0 / 0 | PASS |
| Components / genus | 1 / 30 | 1 / 30 (Euler and manifold3d) | PASS |
| Holes | 30 (15 front + 15 back) | 30 (15 + 15), max surface gap 0.003405 mm | PASS |
| Bead rings | 30 (15 + 15) | 30 (15 + 15), max surface gap 0.004911 mm | PASS |
| Chest width | 405 mm nominal | 405.0 mm nominal torso chest unchanged; outer width 468.0001 mm | PASS |
| Collar half-width front/back | 105.10 / 97.29 mm | 105.1000 / 97.2900 mm | PASS |
| Shoulder top front L/R | 571.048 / 571.048 mm | 571.0480 / 571.0480 mm | PASS |
| Shoulder top back L/R | 571.029 / 571.028 mm | 571.0290 / 571.0280 mm | PASS |
| Depth / height | 230.75 / 570.55 mm | 230.7532 / 570.5464 mm | PASS |
| Gate | PASS exit 0, REFUSE exit 2 on 30-body control | PASS: 1 body, 30 holes, raw 0/0; control refused exit 2 | PASS |
| Consistency | all 17 rows | all 17 pass; max count diff 0; max length diff 0.0036 mm <= 0.05 | PASS |

## 4. Mirror error before and after
| Metric | D67 before | D68 after |
|---|---:|---:|
| Outline mirror error max | **48.303 mm** | **8.898 mm** |
| Outline mirror error mean | 6.036 mm | 1.274 mm |
| Row extent mirror max | 307.0 mm | 15.0 mm |
| Material IoU left/right | 0.6885 | 0.7904 |

The outer left/right shoulder lines now run full length and mirror around x=0; the remaining 8.898 mm is from the asymmetric hole/bead pattern kept from the accepted 15+15 holes (top/bottom outer hole notches), not from the shoulder outline. Seam is now one centre seam at x=0 (before: seam bar at x=-100 only).

## 5. Exports and drawing
- GLB `step8d68/exports/vest-moulded-d68.glb` 3,804,944 bytes sha256 `d66d8ef825778f173a397c9f1ef98e5da6f36e41dde3fe23f23c10b95aec4129`, 1 node/1 geometry `LELU_VEST_MOULDED_D68`.
- 3MF `step8d68/exports/vest-moulded-d68.3mf` 2,673,096 bytes sha256 `45118f689d5bdd32b82e4592d2cb284dd7a26e2bb7281d96ec4bcff3f18a7e80`, 1 object/build item, mm.
- STEP `step8d68/exports/vest-moulded-d68.step` 193,383,780 bytes sha256 `8307ee38277f19c0daad3205a77290ae1e2e1c2e5385b9de7cb417cd48e13c09`, AP214CD mm, 1 named solid, genus 30 preserved at 0.15 mm simplify (0.30 mm changed genus 30->27 on incremental mesh). Workspace-only >100 MB, not staged.
- Drawing `vest-acceptance-d68.dxf/.svg/.pdf` + `pics/step8d68-drawing-sheet.png`: A1 1:2, 8 dimensions, 30 holes, BOM 1 moulded vest.

## 6. Timings (Part B fast job)
| Step | Minutes | Limit |
|---|---:|---:|
| Before: D67 top view + mirror overlay + blocky region | 0.22 | 5.0 |
| Two candidates in parallel: cut D67 region + insert saved shoulder part | 0.05 | 5.0 |
| Candidates A/B: top views + mirror overlays + reference overlays | 0.27 | 5.0 |
| Timing table + slowest step | 0.00 | 5.0 |
| **Total fast job** | **0.55** | slowest: candidates pictures 0.27 min |
Finalize cleanup/STL verify: 7.04 s. Part B full wall time from 15:24:38 UTC to commit/push about 20 min (under 30 min).

## 7. What still fails / caveats
- Mirror error is 8.898 mm max, not zero: outer shoulder lines mirror, but hole/bead positions remain asymmetric from accepted D65 loops (15+15 holes kept).
- Full 4.0 px/mm render set (`render_d68.py`) was not run before the owner sees and approves the top view; only quick top views, mirror overlays and reference overlays are shown first, per permanent rule 2.
- STEP is workspace-only (>100 MB); sha256/size recorded.
- A very small lid/lip area near hole edges is not visually inspected in this fast pass.
