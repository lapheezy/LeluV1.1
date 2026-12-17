# H1-59 Vest Acceptance — D66 (D65 Assembly Re-export Refresh)

**Status:** D66 acceptance refresh complete on the accepted D65 assembly. No shell or bead geometry was rebuilt; D60-D65 files and evidence are untouched.
**Date:** 2026-12-17
**Branch:** `mission/h1-59-universal-visual-engineering`
**D65 accepted commit:** `84941ff80c59d2403a17dc6b01e2543d777ee500` (parent `cccdce2b`)
**D66 scope:** re-export D65 assembly to STEP/GLB/3MF, regenerate drawing from D65 STLs, run export gate PASS/REFUSE, model-to-drawing consistency check, refresh acceptance report, D66 pictures, hash chain, journal.

## 1. Accepted D65 model

| Item | Value |
|---|---|
| Source assembly | `docs/missions/h1-59/evidence/step8d65/vest-assembly-d65.stl` |
| Shell sha256 | `356013d882fbe33a964c2441694d078a3374a1a36dcbd131795594941c8e9c55` (`vest-body-d65.stl`, 639,322 tris) |
| Bead set sha256 | `dd61e1bce20c9f23dc4928a2885c9f8b157d6b1a5538e1c8f963d489e7aed5ff` (`beads-d65.stl`, 30 closed beads) |
| Assembly sha256 | `11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2` (`vest-assembly-d65.stl`, 669,458 tris) |
| Bodies | 31 separate closed bodies = 1 shell + 30 beads (15 front + 15 back); every body watertight, 0 boundary, 0 non-manifold, 0 zero-area |
| Raw saved assembly | 669,458 faces; raw zero-area 0; raw edges >2 faces 0; raw repeated-vertex faces 0 |
| Shell topology | watertight, 1 component, 0 boundary, genus 30, 30 traced loops (15 front + 15 back) |
| Bead gaps | 30/30 gaps max 0.000 mm (target <= 0.05); bead-bead min 11.5637 mm |
| Collar half-width | 105.10 mm front / 97.29 mm back (D65 shell STL) |
| Shoulder tops | front 571.045 / 571.046 mm; back 571.029 / 571.029 mm |
| Collar bottom | 457.109 mm front / 537.002 mm back |
| Assembly bbox | width 468.002 mm x depth 230.753 mm x height 570.548 mm |

D65 was accepted at `84941ff80c59d2403a17dc6b01e2543d777ee500`: D60-D64 diff empty, all 32 D65 hash-chain hashes matched, gate PASS exit 0 (31 bodies, 30 gaps 0.000) and REFUSE exit 2, 6 D65 pictures inspected.

## 2. D66 exports from the D65 assembly

Script: `docs/missions/h1-58/models/export_d66.py` (exit 0). Report: `docs/missions/h1-59/evidence/step8d66/exports-d66.json`.

| Export | File | Bytes | sha256 | Verification | In git |
|---|---|---:|---|---|---|
| STEP | `step8d66/exports/vest-assembly-d66.step` | 129,909,759 | `822cd84e19cf197ad1919104cd6377b5a8a0037713063db7156cda7d58862015` | AP214CD, units mm in file, 31 named products (`GEL_SHELL`, `BEAD_F01..F15`, `BEAD_B01..B15`); read back **31 solids**, **52,423 faces total**, total volume **441,190.372 mm3** | **No** — 129,909,759 bytes > 100 MB; kept in workspace only per instruction |
| GLB | `step8d66/exports/vest-assembly-d66.glb` | 12,052,984 | `3265d072c7ff3ee9418c1c246749a4edac87883d8264df49b22fdd95266a1d6e` | 31 named nodes, 31 geometries, names match all 31 expected; Y-up metres | Yes |
| 3MF | `step8d66/exports/vest-assembly-d66.3mf` | 8,501,965 | `3f405290e617bde015ec9bfb56dd4df16b999cff7c602acb226efd7fec8a9d7a` | units millimeter, 31 named objects, 31 build items, names match all 31 expected | Yes |

STEP details: each body simplified with `manifold3d` at 0.30 mm tolerance with genus preserved (shell genus 30, every bead genus 1), sewn to a solid and written with OCCT XCAF named solids. D65 shell simplification closed one tunnel; the loop prism for that tunnel was subtracted from the simplified shell (`loop_prisms_subtracted: 1`) to restore genus 30. Shell orig 639,322 tris -> STEP 37,944 tris; shell orig volume 406,271.32 -> STEP 404,205.45 mm3. Read-back per solid: 31 rows in `exports-d66.json` (`step.readback_per_solid`, faces and volume per solid). `surfacecurve_mode_set` is false (initialisation order only; file writes and reads back valid). STEP is a faceted B-rep; STL/GLB/3MF carry the exact D65 triangles.

## 3. Export gate results on D65 assembly

Gate: `op_export_gate` in `engineering/workers/mesh_worker.py`, working copies in `.lelu-engineering/projects/h1-58-vest/exports/` (D65 files, sha checked). Script: `docs/missions/h1-58/models/gate_d66.py` (exit 0). Raw records in `step8d66/gate/` and `gate-d66.json`.

| Case | Input | Command param | Exit code | Verdict / reason |
|---|---|---|---:|---|
| PASS | `exports/vest-assembly-d65.stl` | `expect_components: 31` | **0** (`PASS_EXIT:0`) | verdict `PASS`, reasons `[]`; 31 components/bodies, 669,458 tris, watertight true, winding consistent true, is_volume true, 0 boundary edges, 0 non-manifold edges, 0 zero-area triangles; raw zero-area 0 / raw edges >2 faces 0; all 30 gaps printed (max 0.000000 mm); all 31 body checks printed; exported dest sha256 `11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2` (unchanged) |
| REFUSE | `exports/beads-d65.stl` (beads alone, 30 bodies) | `expect_components: 31` | **2** (`REFUSE_EXIT:2`) | verdict `FAIL`, error code `export_refused`, message `vest export gate refused exports/beads-d65.stl: component_count 30 (need 31)`; nothing exported |

## 4. Drawing sheet and model-to-drawing consistency

Script: `docs/missions/h1-58/models/drawing_d66.py` (exit 0). Report: `drawing-d66.json` (pass true). Sheet: A1 841 x 594 mm, scale 1:2, units mm, four orthographic views (front, back, side right, top) from the real D65 assembly triangles, with D65-measured dimensions, counts, BOM, and notes.

| File | Bytes | sha256 |
|---|---:|---|
| `step8d66/vest-acceptance-d66.dxf` | 336,919 | `25976b1e1d79e1fa0136dfb7f9ca923987ee931d77e590dc5dce4ffc7232f693` |
| `step8d66/vest-acceptance-d66.svg` | 208,171 | `eb757efdc6b0efaeed56e8dfeb5ef551a7695091690198774a57adf9b4fc8f75` |
| `step8d66/vest-acceptance-d66.pdf` | 71,174 | `6c0ab2432dde0bb20b238138186be77ce3ec7bcdd92a977dd103997052d26365` |

DXF readback: `$INSUNITS = 4` (mm), 8 dimensions, layers `OUTLINE` 4, `HOLES` 30, `BEADS` 30, `BEADS_VIEW` 15, `DIMENSIONS` 8, `TEXT` 7, `BOM` 13. Counts shown and checked: holes 30 (15 front + 15 back), beads 30 (15 front + 15 back), 1 shell + 30 beads = 31 bodies. BOM: item 1 `GEL_SHELL` x1 (green gel, 1.5 mm wall); item 2 `BEAD_F01..F15 / BEAD_B01..B15` x30 (gold beads, 1.5 mm wall, 4 mm tube). Notes include D65 collar half-widths, shoulder tops, collar bottoms, gaps, bead-bead min, and D65 assembly/shell/beads sha256.

Consistency script: `docs/missions/h1-58/models/consistency_d66.py` (exit 0). It re-measures every printed length and count from the D65 STLs (assembly bbox, fresh D65 shell silhouette measurements, body split, 30 loop polygons verified on D65 shell vertices with max gap 0.000000 mm) and compares with `drawing-d66.json` sheet values and DXF readback. Result: **max count diff = 0; max length diff = 0.0032 mm <= 0.05 mm; ALL CHECKS PASS True**. DXF HOLES 30, BEADS 30 match; 8 dimensions pass.

| Item | Kind | Printed on sheet | Measured from D65 STL | Abs diff | Tolerance | Pass |
|---|---|---:|---:|---:|---:|---|
| `overall_width_mm` | length | 468.000 mm | 468.0019 mm | 0.0019 mm | 0.05 mm | True |
| `overall_height_mm` | length | 570.550 mm | 570.5483 mm | 0.0017 mm | 0.05 mm | True |
| `overall_depth_mm` | length | 230.750 mm | 230.7532 mm | 0.0032 mm | 0.05 mm | True |
| `collar_half_width_front_mm` | length | 105.100 mm | 105.1000 mm | 0.0000 mm | 0.05 mm | True |
| `collar_half_width_back_mm` | length | 97.290 mm | 97.2900 mm | 0.0000 mm | 0.05 mm | True |
| `shoulder_top_front_left_mm` | length | 571.045 mm | 571.0450 mm | 0.0000 mm | 0.05 mm | True |
| `shoulder_top_front_right_mm` | length | 571.046 mm | 571.0460 mm | 0.0000 mm | 0.05 mm | True |
| `shoulder_top_back_left_mm` | length | 571.029 mm | 571.0290 mm | 0.0000 mm | 0.05 mm | True |
| `shoulder_top_back_right_mm` | length | 571.029 mm | 571.0290 mm | 0.0000 mm | 0.05 mm | True |
| `hole_count_total` | count | 30 | 30 | 0.0000 | 0.00 | True |
| `hole_count_front` | count | 15 | 15 | 0.0000 | 0.00 | True |
| `hole_count_back` | count | 15 | 15 | 0.0000 | 0.00 | True |
| `bead_count_total` | count | 30 | 30 | 0.0000 | 0.00 | True |
| `bead_count_front` | count | 15 | 15 | 0.0000 | 0.00 | True |
| `bead_count_back` | count | 15 | 15 | 0.0000 | 0.00 | True |
| `shell_count` | count | 1 | 1 | 0.0000 | 0.00 | True |
| `body_count_total` | count | 31 | 31 | 0.0000 | 0.00 | True |

## 5. D66 pictures

All pictures have fresh D66 titles and show the D65 assembly with its beads; D65 model front/back/3q rendered from D65 shell + 30 beads at 4.0 px/mm.

| Picture | Bytes | sha256 |
|---|---:|---|
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-drawing-sheet.png` | 801,946 | `c287e8c67df1ed35299fe6f756f4b58bd972c6170b1d08008851c2e0882c74d9` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-model-front.png` | 1,052,901 | `13219d23c586d4384b5c9747aec0496b2fb3d20ddb88f9ef6e93487cd6ad0994` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-model-back.png` | 1,009,609 | `498a63d0e78315dc41f8a831a591995229da6e42201ad2397a6726fc3ace5101` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-model-three-quarter.png` | 1,145,810 | `a773d497d7ebcd30cd30813586098aef35518588a9511bf7e1b5eb24aadae0e6` |

Drawing sheet rasterized from SVG/PDF and inspected (D66 title, front/back/side/top views, 30 holes 15+15, 30 beads, dimensions, BOM, limits text).

## 6. D66 scripts, evidence files and hashes

All paths below are relative to the repository root. `hash-chain-d66.json` covers every D66 script, source STL, export, picture, gate output and report file (the STEP entry is included with workspace-only flag and its sha256/size).

| File | Bytes | sha256 |
|---|---:|---|
| `docs/missions/h1-58/models/export_d66.py` | 15,015 | `d200f431607e1784e751be5e04525596b1d55db4b0fa1d87f16c939f6e8508c3` |
| `docs/missions/h1-58/models/drawing_d66.py` | 27,699 | `585188f581f5c97d9d3ebdf13b969b813a302dd2289f0bad7c2faab40368ea4f` |
| `docs/missions/h1-58/models/gate_d66.py` | 7,585 | `a11cb0d904b3209f9397f75dee04bd46466944b0c809f5c1b5fec683df1a8c0a` |
| `docs/missions/h1-58/models/consistency_d66.py` | 9,077 | `db97541112ba14af767743132c87ff0e0721d70b2e99c99c8361085e3d6a68ef` |
| `docs/missions/h1-58/models/render_d66.py` | 4,438 | `e407f33b2ceff749b9dd649b8a455dbcdb2ab4e96f5021e7b05ac2f4ba6336bf` |
| `docs/missions/h1-59/evidence/step8d66/exports-d66.json` | 15,079 | `a652ef72168fd4288f0a72bf1c52fb59cba34e800a56b217b41f3a90f3294e10` |
| `docs/missions/h1-59/evidence/step8d66/exports/vest-assembly-d66.step` | 129,909,759 | `822cd84e19cf197ad1919104cd6377b5a8a0037713063db7156cda7d58862015` |
| `docs/missions/h1-59/evidence/step8d66/exports/vest-assembly-d66.glb` | 12,052,984 | `3265d072c7ff3ee9418c1c246749a4edac87883d8264df49b22fdd95266a1d6e` |
| `docs/missions/h1-59/evidence/step8d66/exports/vest-assembly-d66.3mf` | 8,501,965 | `3f405290e617bde015ec9bfb56dd4df16b999cff7c602acb226efd7fec8a9d7a` |
| `docs/missions/h1-59/evidence/step8d66/vest-acceptance-d66.dxf` | 336,919 | `25976b1e1d79e1fa0136dfb7f9ca923987ee931d77e590dc5dce4ffc7232f693` |
| `docs/missions/h1-59/evidence/step8d66/vest-acceptance-d66.svg` | 208,171 | `eb757efdc6b0efaeed56e8dfeb5ef551a7695091690198774a57adf9b4fc8f75` |
| `docs/missions/h1-59/evidence/step8d66/vest-acceptance-d66.pdf` | 71,174 | `6c0ab2432dde0bb20b238138186be77ce3ec7bcdd92a977dd103997052d26365` |
| `docs/missions/h1-59/evidence/step8d66/drawing-d66.json` | 6,272 | `a58a44a8661cc3170ef3152bb93229b8f32b5b71c91ffac956a134e47ab14fe9` |
| `docs/missions/h1-59/evidence/step8d66/consistency-d66.json` | 6,763 | `2c7bf1b824fdbb3ed472d8038a454dcea7e4b60a187bfa86e978da50041521bd` |
| `docs/missions/h1-59/evidence/step8d66/consistency-d66.txt` | 2,404 | `fd2b5bde67073bf7cb0e74be7085ff92397f02965881d8657957af2e728abe83` |
| `docs/missions/h1-59/evidence/step8d66/gate-d66.json` | 13,669 | `557e8c1d08bf66afc643eefe42c872285933466810a9e4a1c6279c57dd47be28` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-pass.input.json` | 159 | `017f1cc7c9a9baa803fcddd8a0eacf466dc80f3abcc4a8fc39e63c7570f2330d` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-pass.summary.txt` | 4,357 | `c34c1e7c137cd35b586774aee3c00007a1a98db82fe58f7e78f3cb9a69b5b896` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-pass.exit.txt` | 12 | `88eb7278b086632cf921b0911c631482be2efc154602cd85c43562f7bbca89d9` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-pass.stdout.json` | 1,914 | `0965dce0bc92fbfb5deac0b1416a17092b06725bdda9a11ce60a0d5c66f3d2be` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-refuse.input.json` | 143 | `e0b592afccd928128ae3cfbb94cd8308ca033c725f251d0cff6907d8e8636aba` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-refuse.summary.txt` | 181 | `43482be835ba8b50a4023cfefdf352c58ffdc8419d5699b20a0927c1a444c20f` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-refuse.exit.txt` | 14 | `2f53954be39f4a3c206aec177df281c3cacfce52b332a9c9e1264d4096b9ef57` |
| `docs/missions/h1-59/evidence/step8d66/gate/gate-refuse.stdout.json` | 926 | `3b67a755141fb2a5deb0fa09b2d875926ef3605414853f98dfb91a376851d69d` |
| `docs/missions/h1-59/evidence/step8d66/render-d66.json` | 1,803 | `2c596594a1c64403c789a3cab183986c3dbd2d5146228136a5406deebb210c0e` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-drawing-sheet.png` | 801,946 | `c287e8c67df1ed35299fe6f756f4b58bd972c6170b1d08008851c2e0882c74d9` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-model-front.png` | 1,052,901 | `13219d23c586d4384b5c9747aec0496b2fb3d20ddb88f9ef6e93487cd6ad0994` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-model-back.png` | 1,009,609 | `498a63d0e78315dc41f8a831a591995229da6e42201ad2397a6726fc3ace5101` |
| `docs/missions/h1-59/evidence/step8d66/pics/step8d66-model-three-quarter.png` | 1,145,810 | `a773d497d7ebcd30cd30813586098aef35518588a9511bf7e1b5eb24aadae0e6` |

Source D65 STLs (read-only inputs in hash chain): `docs/missions/h1-59/evidence/step8d65/vest-body-d65.stl` sha256 `356013d882fbe33a964c2441694d078a3374a1a36dcbd131795594941c8e9c55`; `beads-d65.stl` sha256 `dd61e1bce20c9f23dc4928a2885c9f8b157d6b1a5538e1c8f963d489e7aed5ff`; `vest-assembly-d65.stl` sha256 `11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2`.

## 7. NOT done / honest limits

- **Two-part separate-body assembly, not moulded one-piece:** the accepted D65 model is 1 gel shell + 30 beads as 31 separate closed solids (31 bodies). It is not a single boolean-unified/moulded vest; one-piece moulding is NOT done.
- **Hardware rings:** NOT accepted and NOT modelled. No metal hardware rings, eyelets, or findings are part of the model; the 30 gold-coloured beads are annular bead geometry on the rims, not hardware parts.
- **Pendant:** NOT accepted and NOT modelled. No pendant is part of this vest assembly or acceptance run.
- **STEP fidelity:** STEP is a faceted B-rep with 0.30 mm genus-preserving simplification per body; the shell has one loop prism subtracted to restore the one tunnel closed by simplification. It is not the exact 669,458-triangle STL geometry; exact geometry is in STL/GLB/3MF. STEP readback solids/faces/volumes are reported in `exports-d66.json`.
- **STEP file size:** 129,909,759 bytes (124 MB), over GitHub's 100 MB limit; not committed. It exists in the workspace `step8d66/exports/` and its sha256/size are recorded here, in `exports-d66.json`, and in `hash-chain-d66.json` with `workspace_only: true`.
- **Drawing views:** Orthographic silhouette projections of the real D65 model (front/back show the 30 traced holes and front/back bead rings; side/top are projected outlines with beads). Presentation/check drawing, not a manufacturing detail drawing with tolerances or sections.
- **No production hardware, materials, stitching or moulding checks** were performed; "green gel" and "gold beads" are colour/material notes only, not validated manufacturing specifications.
