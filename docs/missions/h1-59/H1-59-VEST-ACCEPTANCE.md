# H1-59 Vest Acceptance — D67 (One-Piece Moulded Vest from Accepted D65 Assembly)

**Status:** D67 one-piece moulded vest complete: the accepted D65 shell + 30 beads (31 bodies) are united into ONE closed solid body. D60–D66 files and evidence are untouched.
**Date:** 2026-12-17
**Branch:** `mission/h1-59-universal-visual-engineering`
**D65 accepted commit:** `84941ff80c59d2403a17dc6b01e2543d777ee500` (parent `cccdce2b`)
**D66 re-export commit:** `e752d0b25d98955285987ce642b506d8972d6c07`
**D67 source assembly:** `docs/missions/h1-59/evidence/step8d65/vest-assembly-d65.stl` sha256 `11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2` (1 shell + 30 beads, 31 bodies, 669,458 tris)
**D67 output STL:** `docs/missions/h1-59/evidence/step8d67/vest-moulded-d67.stl` sha256 `bd237500e11c54b454116d7787670c9040ff996c06604bacd0d4e8facdc72c49` (11,169,984 bytes, 223,398 tris)

## 1. Accepted D65 source (unchanged)

| Item | Value |
|---|---|
| Source assembly | `docs/missions/h1-59/evidence/step8d65/vest-assembly-d65.stl` sha256 `11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2` |
| Shell | `vest-body-d65.stl` sha256 `356013d882fbe33a964c2441694d078a3374a1a36dcbd131795594941c8e9c55`, 639,322 tris, volume 406,271.322 mm3, genus 30 |
| Beads | `beads-d65.stl` sha256 `dd61e1bce20c9f23dc4928a2885c9f8b157d6b1a5538e1c8f963d489e7aed5ff`, 30 closed beads (15 front + 15 back), 30,136 tris, total volume 36,985.951 mm3 |
| Shell + beads volume | 443,257.272 mm3 |

## 2. D67 union method and diagnosis

Script: `docs/missions/h1-58/models/build_d67.py` (exit 0). Report: `docs/missions/h1-59/evidence/step8d67/moulded-d67-report.json`.

1. **First method (direct one boolean union of saved D65 STLs):** manifold3d `sm + bm` gave 1 component, 909,034 tris, volume 434,950.676 mm3, but **genus 32 instead of 30** and **10,010 near-zero faces** (area < 1e-9 mm2; 13,264 at float32 output). Cause: D65 bead STL rounding (4 decimals) breaks exact tangency with shell hole walls, and B07's bead axis is so oblique to the local gel that its buried base overlap splits into **2 disconnected blobs** (96.19 + 126.65 mm3) — two false handles.
2. **Second method (chosen, same run):** rebuild the 30 bead volumes from the accepted D65 loop polygons with the D61 `make_bead` construction in float64 (same top rings/outer walls; buried base 1.0 mm for 29 beads), extend **only B07's buried base from 1.0 to 1.70 mm** along the bead axis so its overlap with the gel is one closed ring, then do **ONE boolean union of shell + all 30 tubes together** (`sm + bm` where `bm` holds all 30 tubes). Result before simplification: 1 component, genus 30, 30 intersection components, intersection volume 8,438.399 mm3, union volume 435,025.705 mm3 (genus 30 achieved at B07 bury >= 1.70 mm). Then `manifold3d.simplify(0.015 mm)` (genus 30 preserved) and a manifold-preserving short-edge collapse (< 0.0005 mm, 161 edges) to remove STL-precision slivers. Saved STL volume 435,017.361 mm3.
3. **Shape preservation:** no rebuild of the accepted body shape. Shell and bead geometry come from the accepted D65 STL/loop data; the final union is simplified 0.015 mm with measured shape drift <= 0.003 mm. B07's hidden base is 0.70 mm deeper inside the gel/hole thickness (hidden tube 4.70 mm, exposed height still 3.0 mm); its outer wall and top are unchanged. A <= 0.2 mm inner-side lip at B07 was not visually checked.

## 3. D67 saved STL checks

| Check | Required | Measured | Result |
|---|---|---|---|
| Raw saved STL before welding | raw zero-area 0, raw edges >2 faces 0 | raw zero-area **0**, raw edges >2 faces **0**, raw boundary **0**, repeated-vertex faces **0** (223,398 faces, 111,641 welded vertices, min area 2.22e-9 mm2) | PASS |
| Boundary / non-manifold / zero-area | 0 / 0 / 0 | 0 / 0 / 0 (winding consistent true, `is_volume` true) | PASS |
| Component count | 1 | **1** | PASS |
| Watertight | true | **true** | PASS |
| Genus | 60 requested; **measured 30** | Euler V-E+F = -58 -> **genus 30**; manifold3d `No error`, genus **30**, 1 component | **CORRECTED: 30** (see below) |
| Hole loops | 30 (15 front + 15 back) | **30** (15 front + 15 back); all 3,767 D65 loop vertices lie on the D67 STL surface, max gap **0.003539 mm** | PASS |
| Fused bead rings | 30 (15+15) | 30 bead top rings verified on D67 STL surface, max gap **0.004938 mm** | PASS |
| Volume vs shell + 30 beads | close | **435,017.361 mm3** vs 443,257.272 mm3 = 0.9814 (buried-base overlap removed 8,239.912 mm3) | PASS |
| Wall / bead | 1.5 mm wall; bead tube 4 mm long with 1.5 mm wall | shell 1.5 mm wall (D65 unchanged); all 30 beads 1.5 mm wall, 3.0 mm exposed above surface, nominal tube 4.0 mm (1.0 mm buried); B07 hidden base 1.70 mm (hidden tube 4.70 mm) for fusion | PASS (B07 caveat disclosed) |
| Chest | 405 mm nominal | 405.0 mm nominal reference torso chest width (constant from D65 reference frame, not changed); D67 outer bbox width 468.000 mm (D65 468.002 mm) | PASS |

**Why genus is 30, not 60:** One closed orientable solid with 30 through-holes has boundary genus **30** (each through-hole is one handle; Euler characteristic 2 - 2*30 = -58). The D65 assembly had 31 disconnected bodies: shell genus 30 + 30 bead tori (genus 1 each); the sum of component genera is **60**, but after union each bead bore merges with its shell hole into one tunnel, so the single solid has genus **30**. Genus 60 would require 60 tunnels, which contradicts 30 through-holes. The independent checker agreed with this correction; 60 is not claimed.

### Shape numbers vs accepted D65 (tolerance 0.05 mm)

| Item | D65 | D67 | Drift | Pass |
|---|---:|---:|---:|---|
| Overall width | 468.002 mm | 468.000 mm | 0.0016 mm | true |
| Overall depth | 230.753 mm | 230.753 mm | 0.0002 mm | true |
| Overall height | 570.548 mm | 570.550 mm | 0.0022 mm | true |
| Collar half-width front | 105.100 mm | 105.100 mm | 0.0000 mm | true |
| Collar half-width back | 97.290 mm | 97.290 mm | 0.0000 mm | true |
| Shoulder top front L / R | 571.045 / 571.046 mm | 571.048 / 571.048 mm | 0.003 / 0.002 mm | true |
| Shoulder top back L / R | 571.029 / 571.029 mm | 571.029 / 571.028 mm | 0.000 / 0.001 mm | true |
| Left-right mirror | — | bounds mirror diff 0.0016 mm; front slice max 0.385 mm, back 0.013 mm | — | true |

Collar bottoms: front 457.109 mm, back 537.002 mm. D67 bbox: min [-233.999, -115.627, 0.499], max [234.001, 115.126, 571.049].

## 4. D67 exports (one named solid)

Script: `docs/missions/h1-58/models/export_d67.py` (exit 0). Report: `exports-d67.json`. Solid name: `LELU_VEST_MOULDED_D67`.

| Export | File | Bytes | sha256 | Verification | In git |
|---|---|---:|---|---|---|
| STEP | `step8d67/exports/vest-moulded-d67.step` | 152,899,131 | `027df0db1217b70d61efaa9dab0701f57a1d2d17ea41ff6a660bdce1e05d5d20` | AP214CD, units mm, 1 named product `LELU_VEST_MOULDED_D67`; read back **1 solid**, **61,552 faces**, volume **434,557.004 mm3**, genus 30 preserved; 0.30 mm simplify, 223,398 -> 61,552 tris | **No — workspace only** (152.9 MB > 100 MB; sha/size recorded) |
| GLB | `step8d67/exports/vest-moulded-d67.glb` | 4,021,264 | `39521c1fdd6d04deeab81fdc213650632aed134d19361cfa7a8a422c12f65f1a` | 1 named node / 1 geometry `LELU_VEST_MOULDED_D67`; Y-up metres | Yes |
| 3MF | `step8d67/exports/vest-moulded-d67.3mf` | 3,034,467 | `7c98e022ad18d280ace603ffdaa87626b9c644765f0b98bdad6576d140c84edb` | units millimeter, 1 named object / 1 build item `LELU_VEST_MOULDED_D67` | Yes |

## 5. D67 export gate results

Script: `docs/missions/h1-58/models/gate_d67.py` (exit 0). Worker CLI `mesh export_gate --project h1-58-vest` on working copies in `.lelu-engineering/projects/h1-58-vest/exports/`. Raw records in `step8d67/gate/` and `gate-d67.json`.

| Case | Input | Param | Exit code | Verdict / reason |
|---|---|---|---:|---|
| PASS | `exports/vest-moulded-d67.stl` | `expect_components: 1` | **0** (`PASS_EXIT:0`) | verdict `PASS`, reasons `[]`; 1 component, 223,398 tris, watertight true, winding consistent true, is_volume true, 0 boundary, 0 non-manifold, 0 zero-area, genus 30, raw zero-area 0 / raw edges >2 faces 0; 30 holes (15 front + 15 back) printed; exported copy sha256 = `bd237500...72c49` (unchanged) |
| REFUSE | `exports/beads-d65.stl` (beads alone, 30 bodies) | `expect_components: 1` | **2** (`REFUSE_EXIT:2`) | `FAIL`, error code `export_refused`, `component_count 30 (need 1)`; nothing exported |

## 6. D67 drawing and model-to-drawing consistency

Script: `docs/missions/h1-58/models/drawing_d67.py` (exit 0). Sheet `vest-acceptance-d67.dxf/.svg/.pdf`: A1 841 x 594 mm, scale 1:2, units mm; front/back/side/top views from the D67 STL; 8 dimensions from the D67 STL; 30 hole loops (15 front + 15 back); BOM `ITEM 1 MOULDED_VEST x1 — one closed solid: gel shell + 30 fused beads`; D67 title and STL sha in notes.

| File | Bytes | sha256 |
|---|---:|---|
| `step8d67/vest-acceptance-d67.dxf` | 235,679 | `c22be63acc4cdcfc8ed1593742d5457f341d8d18a6119cc28287165b2ae4e671` |
| `step8d67/vest-acceptance-d67.svg` | 74,343 | `045fa97ab53a797191b4687bc896a0eeba67d3f084a6e902161a25a8b5b4467b` |
| `step8d67/vest-acceptance-d67.pdf` | 31,734 | `cdc1cb203c929da810c6a68c6af2a0c34cf47c301c9a31a3508e63fa6ffbe68d` |

DXF readback: `$INSUNITS = 4` (mm), layers `OUTLINE` 4, `HOLES` 30, `DIMENSIONS` 8, `TEXT` 7, `BOM` 11; all 8 dimensions within 0.05 mm of D67 measurements; checks pass true.

Consistency script: `docs/missions/h1-58/models/consistency_d67.py` (exit 0). Re-measures every printed length/count from the saved D67 STL (bbox, fresh silhouette, body split, 30 hole loops and 30 bead top rings verified on the D67 surface). Result: **max count diff = 0; max length diff = 0.0032 mm <= 0.05 mm; ALL CHECKS PASS True** (`consistency-d67.json/.txt`). Table (17 rows):

| Item | Kind | Printed | Measured D67 STL | Diff | Pass |
|---|---|---:|---:|---:|---|
| overall_width_mm | length | 468.000 | 468.0004 | 0.0004 | true |
| overall_height_mm | length | 570.550 | 570.5502 | 0.0002 | true |
| overall_depth_mm | length | 230.750 | 230.7532 | 0.0032 | true |
| collar_half_width_front_mm | length | 105.100 | 105.1000 | 0.0000 | true |
| collar_half_width_back_mm | length | 97.290 | 97.2900 | 0.0000 | true |
| shoulder_top_front_left_mm | length | 571.048 | 571.0480 | 0.0000 | true |
| shoulder_top_front_right_mm | length | 571.048 | 571.0480 | 0.0000 | true |
| shoulder_top_back_left_mm | length | 571.029 | 571.0290 | 0.0000 | true |
| shoulder_top_back_right_mm | length | 571.028 | 571.0280 | 0.0000 | true |
| hole_count_total / front / back | count | 30 / 15 / 15 | 30 / 15 / 15 | 0 | true |
| bead_count_total / front / back | count | 30 / 15 / 15 | 30 / 15 / 15 | 0 | true |
| body_count_total | count | 1 | 1 | 0 | true |
| moulded_vest_count | count | 1 | 1 | 0 | true |

## 7. D67 pictures (viewed)

All pictures have fresh D67 titles and show the single moulded body with 30 fused beads; rendered at 4.0 px/mm.

| Picture | Bytes | sha256 | What it shows |
|---|---:|---|---|
| `pics/step8d67-model-front.png` | 1,076,847 | `d574bb3b258a37401a71b9c848acfa16167c07af7358e16ac36274bc739c4b16` | Front view: one continuous green vest body with the accepted D65 silhouette, scoop collar, shoulders, armholes, drip hem; 15 front holes with raised gold/orange bead rims; title "D67 ONE-PIECE MOULDED VEST — front". |
| `pics/step8d67-model-back.png` | 1,044,041 | `3ae7ebbd6b46368fcc89dde504f5ca05d52ddfc5345777b2710a1cb114083cec` | Back view: same one-piece body, 15 back holes with raised bead rims, same collar/back opening/shoulder silhouette as D65; title D67 back. |
| `pics/step8d67-model-three-quarter.png` | 1,160,536 | `75ae73775f714ed64fc691838a16963371717b2c00844620ab63afc1eb967422` | Three-quarter view: wrap-around monocoque body, no seam or separate-body edge, bead rims in relief on both panels; title D67 three-quarter. |
| `pics/step8d67-closeup-f07-merged.png` | 331,460 | `291597125f5aeae1c64ed046211135003f60b483f12a3e92b69ed8297844a2d2` | 4.0 px/mm close-up of front hole F07: raised gold bead lip runs continuously out of the green gel wall around the dark opening with no seam/gap (the green strip across the lower opening is the far back panel seen obliquely). Sub-line clipped at right edge (cosmetic). |
| `pics/step8d67-drawing-sheet.png` | 563,254 | `949da86993cf11cca396cd2b793a5e2cf32d9124529f21a1901d3bf21f582164` | Drawing sheet PNG: D67 title, FRONT/BACK/SIDE(RIGHT)/TOP views, 30 hole loops, 8 dimensions, BOM 1 moulded vest, counts and D67 STL sha notes. |

Cosmetic notes (shape judge + checker): gold bead tint is patchy on full views; close-up sub-line is clipped after "z 324."; the D67 render has no brown body behind the vest, so holes show the green interior/far panel (D65 pictures had a brown body behind the shell).

**Shape judge:** `shape-judge-d67.txt` — **PASS**. Side-by-side with D65 assembly pictures and reference photos: same silhouette, collar, shoulders, drip hem, 15+15 holes with raised rims; close-up shows bead merged into gel wall; one closed body; titles D67. Known limits: hardware rings/pendant not modelled; stylised reconstruction, not a photo match.
**Independent checker:** `checker-d67.txt` — geometry/topology/gate/exports/drawing/consistency/pictures **PASS**; independently re-measured saved STL (raw 0/0, 1 component, watertight, genus 30, 30 loops, volume), confirmed D60–D66 untouched, gate exits 0/2, exports, drawing/consistency and all five pictures. Corrected the requested genus 60 to measured 30 and disclosed the B07 hidden-base repair.

## 8. D67 files and hashes

All paths are relative to the repository root. `docs/missions/h1-59/evidence/step8d67/hash-chain-d67.json` covers every D67 script, STL, export, picture, gate output, report, shape judge, checker, journal and this acceptance file. The STEP entry is included with `workspace_only: true` and its sha256/size. D60–D66 files/evidence and D62/D65/D66 scripts are unchanged.

| File | Bytes | sha256 |
|---|---:|---|
| `docs/missions/h1-58/models/build_d67.py` | 22,350 | `f251a11c0add1155c6722430b17025a9107fae0422edc9abced6801adc3ded2f` |
| `docs/missions/h1-58/models/export_d67.py` | 11,068 | `d13bdc2fe6e69d53b8f52077b6f918ff99aa17fd8c996f02ba0d4c149d5011d9` |
| `docs/missions/h1-58/models/drawing_d67.py` | 22,711 | `50de54be60a6b6423cc8c28971a809ff4904961507f907f868b2906f65e40044` |
| `docs/missions/h1-58/models/gate_d67.py` | 10,372 | `e78aae99b4e0612d0a0cf2a07b75b8bd20b10044c9db5e5471a6e4a4d16b33ed` |
| `docs/missions/h1-58/models/consistency_d67.py` | 9,323 | `da0857d2dab92fe3030e9100981ffe25aa81d2ada896a567a81154b612370314` |
| `docs/missions/h1-58/models/render_d67.py` | 6,938 | `7393fdded4fd7090834ded85c4e5c9531c18f34bd4baf3b347a46349184482eb` |
| `docs/missions/h1-59/evidence/step8d67/vest-moulded-d67.stl` | 11,169,984 | `bd237500e11c54b454116d7787670c9040ff996c06604bacd0d4e8facdc72c49` |
| `docs/missions/h1-59/evidence/step8d67/exports/vest-moulded-d67.step` | 152,899,131 | `027df0db1217b70d61efaa9dab0701f57a1d2d17ea41ff6a660bdce1e05d5d20` |
| `docs/missions/h1-59/evidence/step8d67/exports/vest-moulded-d67.glb` | 4,021,264 | `39521c1fdd6d04deeab81fdc213650632aed134d19361cfa7a8a422c12f65f1a` |
| `docs/missions/h1-59/evidence/step8d67/exports/vest-moulded-d67.3mf` | 3,034,467 | `7c98e022ad18d280ace603ffdaa87626b9c644765f0b98bdad6576d140c84edb` |
| `docs/missions/h1-59/evidence/step8d67/exports-d67.json` | 2,286 | `6cb69a569c98a4415e5f180b8cedddb7ca9ce54a76c3e23e75e8190479acd09e` |
| `docs/missions/h1-59/evidence/step8d67/moulded-d67-report.json` | 23,702 | `6470c238726abfda7d4b7b6e64a632a7d8ce2d8bda041552ff3729989ac4467b` |
| `docs/missions/h1-59/evidence/step8d67/loops-d67.json` | 379,545 | `aa9b3c2e100788afade99e032b5b5ba3846ce8ef256ec8278d14f6dd884440af` |
| `docs/missions/h1-59/evidence/step8d67/vest-acceptance-d67.dxf` | 235,679 | `c22be63acc4cdcfc8ed1593742d5457f341d8d18a6119cc28287165b2ae4e671` |
| `docs/missions/h1-59/evidence/step8d67/vest-acceptance-d67.svg` | 74,343 | `045fa97ab53a797191b4687bc896a0eeba67d3f084a6e902161a25a8b5b4467b` |
| `docs/missions/h1-59/evidence/step8d67/vest-acceptance-d67.pdf` | 31,734 | `cdc1cb203c929da810c6a68c6af2a0c34cf47c301c9a31a3508e63fa6ffbe68d` |
| `docs/missions/h1-59/evidence/step8d67/drawing-d67.json` | 5,871 | `5ec4dd0c3d25d9123fa1c78384b342157ef91952c26f6094b9f52dbb2de4c656` |
| `docs/missions/h1-59/evidence/step8d67/consistency-d67.json` | 6,705 | `c94ce2848d5bf9668b91482266eb2e966abc4cc67ad76ab90c85f8c9a8201565` |
| `docs/missions/h1-59/evidence/step8d67/consistency-d67.txt` | 2,278 | `ef60c88ca2655e3060e92b7d0a3e7c64d8624b568e6484c1a897242d9e791c79` |
| `docs/missions/h1-59/evidence/step8d67/gate-d67.json` | 5,355 | `19f6f6d9f13ae31ba13a5e037ff02f5bc312fab7b6467b6589d8352e39180cee` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-pass.input.json` | 152 | `78aa8ca4b1a3c9ed6ea6d7d88cc8cddd0800e1b525b645a5a93bbf64cd623825` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-pass.stdout.json` | 1,829 | `99f5c8eec09f0860b443c4dc4e4259ff796fbe2c8457a0bf70fe6a14700c18fb` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-pass.summary.txt` | 761 | `cba88fd07d909ebb48a5becc78ebda47689b149727c5ffa36257d8d20258c811` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-pass.exit.txt` | 12 | `88eb7278b086632cf921b0911c631482be2efc154602cd85c43562f7bbca89d9` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-refuse.input.json` | 138 | `83a06a6a87b2a2bd0009903244854558e51e72565f41c790b9a628603098d0bc` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-refuse.stdout.json` | 925 | `980d58523a0b5f4a81d53f3c2477acae6ccc5128fd0e7eae6f5edb00a4631100` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-refuse.summary.txt` | 315 | `49b464aaa4d384c1657507c7a44fb8506ea4629e9c29f5f9b75bfa0f616d7784` |
| `docs/missions/h1-59/evidence/step8d67/gate/gate-refuse.exit.txt` | 14 | `2f53954be39f4a3c206aec177df281c3cacfce52b332a9c9e1264d4096b9ef57` |
| `docs/missions/h1-59/evidence/step8d67/render-d67.json` | 2,826 | `a1faa42ff1a0578b47b9081d002902ea510694e25141980eafe83e050033f456` |
| `docs/missions/h1-59/evidence/step8d67/pics/step8d67-model-front.png` | 1,076,847 | `d574bb3b258a37401a71b9c848acfa16167c07af7358e16ac36274bc739c4b16` |
| `docs/missions/h1-59/evidence/step8d67/pics/step8d67-model-back.png` | 1,044,041 | `3ae7ebbd6b46368fcc89dde504f5ca05d52ddfc5345777b2710a1cb114083cec` |
| `docs/missions/h1-59/evidence/step8d67/pics/step8d67-model-three-quarter.png` | 1,160,536 | `75ae73775f714ed64fc691838a16963371717b2c00844620ab63afc1eb967422` |
| `docs/missions/h1-59/evidence/step8d67/pics/step8d67-closeup-f07-merged.png` | 331,460 | `291597125f5aeae1c64ed046211135003f60b483f12a3e92b69ed8297844a2d2` |
| `docs/missions/h1-59/evidence/step8d67/pics/step8d67-drawing-sheet.png` | 563,254 | `949da86993cf11cca396cd2b793a5e2cf32d9124529f21a1901d3bf21f582164` |
| `docs/missions/h1-59/evidence/step8d67/shape-judge-d67.txt` | 5,746 | `db4658393174026d2b26e100e5caa9572d87270d438c98040db4a9d3bd77cb27` |
| `docs/missions/h1-59/evidence/step8d67/checker-d67.txt` | 5,500 | `4fced6618a4997f675000c613c7603d23957f6c26a4eac42cdc6705a2fa8e492` |
| `docs/missions/h1-59/H1-59-VEST-ACCEPTANCE.md` | — | refreshed D67 (this file) |
| `leluverse/self/journal/2026-12-17-h1-59-phase-8d67-one-piece.md` | — | D67 journal entry |
| `docs/missions/h1-59/evidence/step8d67/hash-chain-d67.json` | — | hash chain (covers all D67 files) |

Source D65 input files (read-only, unchanged): `step8d65/vest-body-d65.stl`, `step8d65/beads-d65.stl`, `step8d65/vest-assembly-d65.stl`, `step8d65/loops-d65.json`, `step8d65/beads-d65-report.json`; also `step8d64/body-d64.json` (opening table) and `step8d75` is not used.

## 9. NOT done / honest limits

- **One-piece moulded body:** DONE. D67 is one closed solid body (1 component, watertight, genus 30, 30 through-holes) with all 30 bead rims fused into the gel wall. This replaces the D65/D66 31-body separate assembly for acceptance.
- **Genus 60 requested vs measured 30:** corrected and documented above. Measured topology is genus 30, which is the correct genus for one closed solid with 30 through-holes; 60 is the sum of the source component genera before merging.
- **B07 hidden base repair:** B07's buried bead base was extended from 1.0 to 1.70 mm along the bead axis so its oblique overlap with the gel is one closed ring (union genus 30). External shape is unchanged (top +3.0 mm, outer wall 1.5 mm, exposed height 3.0 mm; drift <= 0.003 mm). Hidden tube length for B07 is 4.70 mm instead of nominal 4.0 mm; a <= 0.2 mm inner-side lip at B07 was not visually checked. Direct union of the saved D65 STLs without this repair gave genus 32 and near-zero faces.
- **Hole loops source:** the 30 hole outlines are the accepted D65 loop polygons, verified on the D67 STL surface (all 3,767 vertices within 0.003539 mm). They were not freshly re-traced from the simplified D67 mesh.
- **Hardware rings:** NOT accepted and NOT modelled. No metal hardware rings, eyelets or findings are part of the model; the gold bead rims are moulded bead geometry.
- **Pendant:** NOT accepted and NOT modelled.
- **STEP fidelity:** STEP is a faceted B-rep simplified at 0.30 mm with genus 30 preserved (223,398 -> 61,552 tris; volume 435,017.36 -> 434,556.99 mm3; readback 434,557.004 mm3). It is not the exact 223,398-triangle STL geometry; exact geometry is in STL/GLB/3MF. STEP is 152,899,131 bytes (146 MB) and over GitHub's 100 MB limit: kept in workspace only, not committed; sha256/size recorded in the report, `exports-d67.json`, `hash-chain-d67.json` and here.
- **Pictures:** cosmetic limits: gold bead tint is patchy on full views; close-up sub-line is clipped; no brown body behind the vest in D67 renders (D65 pictures had one), so holes show the green interior/far panel.
- **Shape vs reference photos:** the shape judge PASSED D67 as the same accepted D65 vest shape (silhouette, collar, shoulders, 15+15 holes with raised bead rims, drip hem). It remains the accepted stylised reconstruction and not a photo match; reference hardware rings, chest modules, buckles, zip and pendant are not modelled.
- **No production hardware, materials, stitching or moulding checks** were performed; "green gel" and "gold beads" are colour/material notes only, not validated manufacturing specifications.
