# H1-59 Vest Acceptance — D62 (Phase 6 Benchmark)

**Status:** D62 acceptance run complete on the accepted D61 assembly. Geometry was not rebuilt.
**Date:** 2026-12-17
**Branch:** `mission/h1-59-universal-visual-engineering`
**D61 acceptance commit:** `bbcc571a`

## 1. Accepted chain D60 -> D61 -> D62

| Step | What it is | Key numbers | Hash |
|---|---|---|---|
| D60 | One-piece vest shell: continuous front outline smoothing, fin removal, 30 traced holes, 15 front + 15 back, 30 tunnels, genus 30 | front gel area 35,165.5 mm2, back gel area 33,479.1 mm2, loops 30 traced / 30 total, tunnels 30, shell 426,974 tris, 213,429 verts, watertight, 0 boundary edges, 0 non-manifold edges, 0 zero-area, volume 400,079.2 mm3, area 611,050.2 mm2, bounds X [-234.0, 234.0], Y [-112.54, 111.93], Z [0.5, 571.0] | `vest-body-d60.stl` sha256 `08eabaef0a3338e671e677f33dfed0d342d92a643fcb7e9c1355b6dcbb14c3ff` |
| D61 | 30 closed annular beads, one per traced hole loop (F01..F15 front, B01..B15 back), on the D60 outer surface, 1.5 mm wall, 4.0 mm tube, 1.0 mm buried base (3.0 mm exposed), no shared vertices with shell | 31 separate closed bodies = 1 shell + 30 beads; assembly 457,014 tris = 426,974 shell + 30,040 beads; watertight, 0 open edges, 0 bad edges, genus 60; bead shell gaps min 0.000 / max 0.000 mm (target <= 0.05, 30/30); bead-bead min 11.57 mm, no pair < 1 mm; total bead volume 36,990.85 mm3 | `beads-d61.stl` sha256 `84a3feacb47198160b608eb1f31778548eb6af4f22c4ad9e99aa1e862c8f64e0`; `vest-assembly-d61.stl` sha256 `2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a` |
| D62 | Acceptance run: exports (STEP/GLB/3MF), export gate PASS/REFUSE, drawing sheet (DXF/SVG/PDF) with DXF read-back, STEP read-back render, acceptance report, pictures | See sections 2-6 | Source assembly sha256 `2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a` |

### D61 hash chain (accepted)

`shell 08eabaef...c3ff` -> `loops dbe6562368e200a350e0748fb496f4386b610de86664718e5de0b0e917800cde` -> `beads 84a3feac...f64e0` -> `assembly 2e3c0847...597a` -> `pictures manifest 841ace5a7ed440ae8b91ad30f73c57a258f084d563e67bea78c202b316e8c74c`.
The seven D61 picture hashes matched this chain; D61 was accepted at `bbcc571a`.

## 2. Exports from the accepted D61 assembly

Script: `docs/missions/h1-58/models/export_d62.py` (exit 0).
Evidence report: `docs/missions/h1-59/evidence/step8d62/exports-d62.json`.
Source: `vest-assembly-d61.stl` (sha256 `2e3c0847...597a`, 31 bodies, 457,014 tris).

| Export | File | Bytes | sha256 | Verification | In git |
|---|---|---:|---|---|---|
| STEP | `vest-assembly-d62.step` | 113,472,733 | `2b11027b428f5d0ef4619f40657f5b394494961e277f9a60f79a70ae8e300c61` | AP214CD, units mm in file, 31 named products in file: `GEL_SHELL`, `BEAD_F01..F15`, `BEAD_B01..B15`; read back 31 solids | **No** — file is 113.47 MB > 50 MB limit; kept local per instruction |
| GLB | `vest-assembly-d62.glb` | 8,227,544 | `a3f0f81c5fa1b26a61ef8c6be3e0db66b783811a0a3ad977e96378ad8af1a8d6` | 31 named nodes, 31 geometries, names match all 31 expected; Y-up metres `[x,z,-y]*0.001` | Yes |
| 3MF | `vest-assembly-d62.3mf` | 6,064,658 | `c6e55b918006a200b873e19a2699c445922c298a779197acf29ccb81dc13407b` | units millimeter, 31 named objects, 31 build items, names match all 31 expected | Yes |

STEP details: each body simplified with `manifold3d` at 0.30 mm tolerance preserving genus (shell genus 30, every bead genus 1), sewn to a solid and written with OCCT XCAF named solids. Read-back render from the STEP itself tessellated 31 solids, 45,908 triangles; bounds X [-234.021, 234.019], Y [-115.628, 115.179], Z [0.464, 570.998] mm (faceted STEP within tolerance of the exact STL bounds); shell volume 397,529.7 mm3 (STL 400,079.15), beads sum 37,008.4 mm3 (STL 36,990.85). Report field `surfacecurve_mode_set` is false (initialisation order only; file writes and reads back valid). STEP is a faceted B-rep; STL/GLB/3MF carry the exact D61 triangles.

## 3. Export gate results

Gate: `op_export_gate` in `engineering/workers/mesh_worker.py`, working copy `.lelu-engineering/projects/h1-58-vest/exports/`, project copies of the D61 files. Raw records in `evidence/step8d62/gate/`.

| Case | Input | Command param | Exit code | Reason / verdict |
|---|---|---|---:|---|
| PASS | `exports/vest-assembly-d61.stl` | `expect_components: 31` | **0** | verdict `PASS`, reasons `[]`; 31 components, 457,014 tris, watertight true, winding consistent true, is volume true, 0 boundary edges, 0 non-manifold edges, 0 zero-area triangles, bbox 468.000671 x 230.752304 x 570.501061 mm; exported dest sha256 `2e3c0847...597a` (unchanged) |
| REFUSE | `exports/beads-d61.stl` (beads alone, 30 bodies) | `expect_components: 31` | **2** | verdict `FAIL`, error code `export_refused`, message: `vest export gate refused exports/beads-d61.stl: component_count 30 (need 31)` |

Gate change: `op_export_gate` previously hardcoded `component_count == 1` and refused the 31-body assembly. Added optional `expect_components` parameter (default 1, backward compatible); when >1 and the count matches, components are split via scipy sparse graph and each body is checked for watertight / boundary edges / non-manifold edges / winding / is_volume / zero-area.

## 4. Drawing sheet and dimension check

Script: `docs/missions/h1-58/models/drawing_d62.py` (exit 0).
Evidence report: `docs/missions/h1-59/evidence/step8d62/drawing-d62.json` (pass true).
Sheet: A1 841 x 594 mm, scale 1:2, units mm, four orthographic views (front, back, side right, top) rendered from the real D61 assembly triangles, overall dimensions, counts, BOM, and D60/D61 notes.

| File | Bytes | sha256 |
|---|---:|---|
| `vest-acceptance-d62.dxf` | 326,650 | `6ce343de916f045dc44ebdf7c16548ff5438a6bf448e6a05bd5f93c244195fdf` |
| `vest-acceptance-d62.svg` | 158,305 | `c27514283ae0da7c540be97440dd37eaeffcacd2ee6d3e238fc6ddc94d7c223d` |
| `vest-acceptance-d62.pdf` | 57,757 | `eb88d4703fcbacf0b1718dd539bf07e4caec996bbee7a50724526bc1abce6116` |

### Dimension read-back table (DXF vs D61 assembly STL bbox)

| Dimension | STL bbox (mm) | DXF true measurement (mm) | Delta (mm) | Result |
|---|---:|---:|---:|---|
| Width X | 468.001 | 468.0007 (raw 234.0003 x dimlfac 2.0) | 0.0003 | PASS |
| Height Z | 570.501 | 570.5011 (raw 285.2505 x dimlfac 2.0) | 0.0001 | PASS |
| Depth Y | 230.752 | 230.7523 (raw 115.3762 x dimlfac 2.0) | 0.0003 | PASS |

DXF units `$INSUNITS = 4` (mm). Entity counts: `OUTLINE` 4, `HOLES` 30, `BEADS` 30, `BEADS_VIEW` 15, `DIMENSIONS` 4, `TEXT` 7, `BOM` 9.
Counts shown and checked: holes 30 (15 front + 15 back), beads 30 (15 front + 15 back).
D60 areas in drawing notes and checked present: front 35,165.5 mm2, back 33,479.1 mm2.
BOM: item 1 `GEL_SHELL` x1, green gel, 1.5 mm wall; item 2 `BEAD_F01..F15 / BEAD_B01..B15` x30, gold beads, 1.5 mm wall, 4 mm tube.
PDF was rasterized to `pics/step8d62-drawing-sheet.png` and inspected. Fixed text/layout faults: detached and overlapping view labels, overlapping BOM column text, and dimension text collisions.

## 5. D62 pictures (all titled D62)

| Picture | Bytes | sha256 |
|---|---:|---|
| `pics/step8d62-drawing-sheet.png` — PDF page rasterized, full drawing sheet | 675,112 | `ac77b664d0ead17797fc9b8362bd214aef323b7e8db406783bcfa15dc928fd49` |
| `pics/step8d62-step-readback-front.png` — STEP read-back front render, green shell + gold beads | 529,588 | `80fc6e7e7ebcb267953d8954888bd1b7012c95fe9c1f067b343a741bda8c10e5` |
| `pics/step8d62-step-readback-three-quarter.png` — STEP read-back 3q render, azimuth 35 deg, elevation 10 deg | 621,788 | `ede663fd927ed65b899f781a123e87fac5f7c7868148c2a00c691c3c987bca82` |
| `pics/step8d62-bom-dimensions.png` — dimensions/counts read-back table + BOM picture | 162,013 | `301d807b1ba69c9ae2d46253cacfa0e50d0ebf466de90ceb08091efd060b8a7d` |

STEP read-back render script: `docs/missions/h1-58/models/render_d62_step.py`; report `step-readback-render-d62.json` (sha256 `8adeb2943003c45f9c0bdd4149d404f99d628b584f2daa3fdb58e89cb3ae1ff8`). The render uses only the STEP file: the 31 solids are read back with OCCT, tessellated, and the largest solid is coloured green; no STL is used for the render.

## 6. Exported evidence files and hashes

All under `docs/missions/h1-59/evidence/step8d62/`:

| Path | Bytes | sha256 |
|---|---:|---|
| `vest-assembly-d62.step` | 113,472,733 | `2b11027b428f5d0ef4619f40657f5b394494961e277f9a60f79a70ae8e300c61` |
| `vest-assembly-d62.glb` | 8,227,544 | `a3f0f81c5fa1b26a61ef8c6be3e0db66b783811a0a3ad977e96378ad8af1a8d6` |
| `vest-assembly-d62.3mf` | 6,064,658 | `c6e55b918006a200b873e19a2699c445922c298a779197acf29ccb81dc13407b` |
| `vest-acceptance-d62.dxf` | 326,650 | `6ce343de916f045dc44ebdf7c16548ff5438a6bf448e6a05bd5f93c244195fdf` |
| `vest-acceptance-d62.svg` | 158,305 | `c27514283ae0da7c540be97440dd37eaeffcacd2ee6d3e238fc6ddc94d7c223d` |
| `vest-acceptance-d62.pdf` | 57,757 | `eb88d4703fcbacf0b1718dd539bf07e4caec996bbee7a50724526bc1abce6116` |
| `exports-d62.json` | 10,878 | `1784df65a3f34dfa553e96fc3aff82889e56a031cf469b7258b6e87bd5d519a3` |
| `drawing-d62.json` | 2,728 | `3da6ed89ca67d069352a6cb46490267b6fae485074b32f2e7ffc70d8df5b648d` |
| `step-readback-render-d62.json` | 650 | `8adeb2943003c45f9c0bdd4149d404f99d628b584f2daa3fdb58e89cb3ae1ff8` |
| `gate/gate-pass.input.json` | 145 | `d11ed122c1ee6063049960edb8cb86191a825fb177eea93d9defa870cda16113` |
| `gate/gate-pass.stdout.json` | 1,607 | `b13f79fd8b124faccb62279c86ba010547162be685545e914c66e70f72ab4994` |
| `gate/gate-pass.exit.txt` | 12 | `88eb7278b086632cf921b0911c631482be2efc154602cd85c43562f7bbca89d9` |
| `gate/gate-refuse.input.json` | 129 | `a0838003d62a7092afa8d3453fd54bf256bf0a7211467f014bec1ddc8177d58b` |
| `gate/gate-refuse.stdout.json` | 926 | `87aa7e5262fecaa5b750fe6a7f9e5e90fae14277f06e842afcadca623f620cb6` |
| `gate/gate-refuse.exit.txt` | 14 | `2f53954be39f4a3c206aec177df281c3cacfce52b332a9c9e1264d4096b9ef57` |
| `pics/step8d62-drawing-sheet.png` | 675,112 | `ac77b664d0ead17797fc9b8362bd214aef323b7e8db406783bcfa15dc928fd49` |
| `pics/step8d62-step-readback-front.png` | 529,588 | `80fc6e7e7ebcb267953d8954888bd1b7012c95fe9c1f067b343a741bda8c10e5` |
| `pics/step8d62-step-readback-three-quarter.png` | 621,788 | `ede663fd927ed65b899f781a123e87fac5f7c7868148c2a00c691c3c987bca82` |
| `pics/step8d62-bom-dimensions.png` | 162,013 | `301d807b1ba69c9ae2d46253cacfa0e50d0ebf466de90ceb08091efd060b8a7d` |

## 7. Faults found and fixed in D62

1. **Export gate refused multi-body assembly.** Existing `op_export_gate` required `component_count == 1`. Added optional `expect_components` (default 1) and per-component watertight/boundary/non-manifold/winding/volume/zero-area checks; gate now PASSes the 31-body assembly and REFUSEs with the exact `component_count 30 (need 31)` reason on beads alone.
2. **STEP export name/statics order.** OCCT XCAF writer needed names enabled (`SetNameMode(True)`) and statics preparation before writer construction; read-back confirmed 31 named products and 31 solids. `surfacecurve_mode_set` remains false but does not affect validity.
3. **Drawing silhouette raster cracks.** Triangle-fill mask left pinhole contour fragments (76 holes, 199 bead contours in first run). Sealed mask with 3x3 morphological close and raised contour area threshold.
4. **Drawing contour transform bug.** First implementation mapped each contour using its own bounding box, stacking all features at the same origin. Replaced with shared per-view bounds and the same mirror/orientation transform for shell, holes, beads, dimensions, and SVG.
5. **Drawing hole/bead counts.** Projected mask holes included view artifacts (28 holes front/back vs 15 traced) and side/top internals. Front/back `HOLES` now come directly from the 30 D61 traced loop polygons (15 + 15); `BEADS` counts one outer contour per front/back bead (15 + 15 = 30). READ-back now exact: `HOLES` 30, `BEADS` 30, pass true.
6. **Drawing sheet layout.** Fixed detached/overlapping view labels, overlapping BOM column text, and dimension text collisions; re-rasterized and inspected PDF page.
7. **STEP render API.** Corrected OCP solid/face cast names and added `TopLoc_Location` import; read-back produced 31 tessellated solids and both renders.

## 8. NOT done / honest limits

- **Moulded one-piece vest:** NOT done. The model is a separate-body assembly: 1 gel shell + 30 beads as separate closed solids (31 bodies). It is not a single moulded/boolean-unified vest.
- **Hardware rings:** NOT done. No metal hardware rings, eyelets, or findings are modelled; the 30 gold-coloured beads are annular bead geometry on the rims, not hardware parts.
- **Pendant:** NOT done. No pendant is part of this vest assembly or acceptance run.
- **STEP fidelity:** STEP is a faceted B-rep with 0.30 mm genus-preserving simplification per body; it is not the exact 457,014-triangle STL geometry, and its read-back bounds/volumes differ slightly as reported above. The exact geometry is in the STL/GLB/3MF.
- **STEP file size:** 113.47 MB, above the 50 MB git limit, so it is not committed. It exists in the working evidence folder and its sha256 is recorded here and in `exports-d62.json`.
- **Drawing views:** Orthographic views are orthographic silhouette projections of the real model (front/back show the 30 traced holes and front/back bead rings; side/top are projected outlines with beads). They are presentation/check drawings, not manufacturing detail drawings with tolerances or section views.
- **No production hardware, materials, stitching, or moulding checks** were performed; "green gel" and "gold beads" are colour/material notes only, not validated manufacturing specifications.
