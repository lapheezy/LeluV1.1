# H1.59 Phase 7 — Generalization

**Status:** Phase 7 complete. All four proofs have real files and pictures under
`docs/missions/h1-59/evidence/phase7/` (76 files, manifest `phase7-evidence-manifest.json`).
**Date:** 2026-12-17
**Branch:** `mission/h1-59-universal-visual-engineering`, base `07c4679b` (D62 accepted)
**Scope:** prove the shared environment works outside the vest. D60, D61, D62 and all earlier
evidence were not rebuilt or changed.

## 0. Final check result

`docs/missions/h1-59/evidence/phase7/checks/phase7-final-check.json`:

| Final check | Result |
|---|---|
| Own checks (20 checks, read-back of saved files) | **PASS** |
| Vest project untouched (653 files, same tree hash) | **PASS** |
| Critical D61/D62 evidence untouched | **PASS** |
| Persistence: clean and killed+resumed state hash identical | **PASS** |
| Persistence: resume matches checkpoint manifest | **PASS** |
| Registry probe: both test passes OK, all 5 workers healthy | **PASS** |
| Registry draw worker lists `schematic` | **PASS** |
| Every registry tool `health_status = ok` | **PASS** |

Working files: project `h1-59-phase7-bracket` in `.lelu-engineering/projects/h1-59-phase7-bracket/`
(runtime state, gitignored); scripts in `engineering/proofs/phase7_*.py`; worker changes in
`engineering/workers/{draw,render,cad}_worker.py`, `engineering/service/workspace.py`,
`engineering/capabilities/probe.py` and regenerated `engineering/capabilities/registry.json`.

---

## 1. Another product, not vest or pendant: bolted mounting bracket

Project: `h1-59-phase7-bracket` — **Phase 7 Bolted Mounting Bracket**, discipline mechanical.
Real B-rep CAD through `cad make_part` (build123d 0.14.0 / OCCT): 120 × 60 × 16 mm plate,
14 mm through bore, 5 mm fillet on the four vertical edges. One solid, 11 faces.

### CAD read-back

| Measurement (from saved files) | Value |
|---|---:|
| STEP volume | **112,393.628421 mm³** |
| Analytic volume (box − bore − fillets) | **112,393.628421 mm³** (exact match) |
| STEP bounding box | **120.0 × 60.0 × 16.0 mm** |
| STEP solids / faces / valid B-rep | **1 / 11 / true** |
| Bore diameter from cylindrical face | **14.000 mm**, axis `[0, 0, 1]` |
| STL volume | **112,394.144534 mm³** |
| STL triangles / vertices | 1,032 / 516 |
| STL watertight / winding / is_volume | **true / true / true** |
| STL components / boundary / non-manifold / zero-area | **1 / 0 / 0 / 0** |
| STL bounding box | **120.0 × 60.0 × 16.0 mm** |
| STL Euler number | 0 (one through tunnel) |
| CAD volume error vs analytic | 0.000000 mm³ |
| STL volume delta vs STEP | +0.516 mm³ (0.00046 %) |

Inputs: `product/cad-input.json`; CAD response: `product/cad-make-part.json`;
independent STEP re-read: `product/cad-measure-step.json`; STL health: `product/mesh-inspect.json`.

### Export gate

| Case | Input | Exit | Verdict / reason line |
|---|---|---:|---|
| PASS | `exports/bracket.stl` → `exports/bracket-gated.stl` | **0** | `PASS`, reasons `[]`; 1 component, 1,032 tris, watertight true, winding consistent true, volume true, 0 boundary, 0 non-manifold, 0 zero-area; teeth 16/16 spans deviation 0.000 mm, 0 reversals; dest sha256 `5b13c5bc3a9fce6203f7f487beeb31ffb8eaba16e3d4dfb20c895bdf5d855a26` equals source |
| REFUSE | `exports/bracket-bad.stl` (one triangle removed from bracket.stl) | **2** | `export_refused`: `vest export gate refused exports/bracket-bad.stl: watertight false; boundary_edges 3 (need 0); is_volume false` |

Bad export construction: 1,032 faces before, 1,031 after, face index 344 removed; watertight true → false.
Records: `product/gate-pass.json`, `product/gate-pass.exit.txt`, `product/gate-refuse.json`,
`product/gate-refuse.exit.txt`, `product/bad-export-build.json`.

### Drawing sheet and DXF read-back

Created by `draw drawing` (ezdxf 1.4.5, svgwrite 1.4.3, reportlab 5.1.3) from the STEP read-back
numbers, scale 1:1, mm (`$INSUNITS = 4`), 4 dimensions, all matched within 0.01 mm.
The drawing sheet is a plan view of the plate (120 × 60 outline with the 14 mm bore).

| Dimension line | Model (mm) | Read back from DXF (mm) | Delta (mm) |
|---|---:|---:|---:|
| Overall length | 120.0 | 120.0 | 0.0 |
| Overall width / height | 60.0 | 60.0 | 0.0 |
| Hole centre from left edge | 60.0 | 60.0 | 0.0 |
| Hole diameter | 14.0 | 14.0 | 0.0 |

Worker `check_dxf` exit 0, `every_dimension_matches_model = true`; own independent DXF read-back
in `checks/phase7-own-check.json` matches all four. Files (`drawing/`):
`bracket.dxf` sha256 `d7f6a2ff49e897361cbe85d90014a545f1d8cb9e8479cd99806f8da9ade4fab1`,
`bracket.svg` sha256 `dcfa0f200dc99fedec1258027e26d175dfd48c7354e9516b2724012ff02dcede`,
`bracket.pdf` sha256 `c61a225a2f0839da08bf13768f37b75ff6fea760f3ea8e6b3a56b1f033ab4903`.

### Product files

| File | Bytes | sha256 |
|---|---:|---|
| `product/bracket.step` | 35,376 | `2becf9cdce6eac430a89aac46844b02864b61a1229d425163c7bfb64c39632c2` |
| `product/bracket.stl` | 51,684 | `5b13c5bc3a9fce6203f7f487beeb31ffb8eaba16e3d4dfb20c895bdf5d855a26` |
| `product/bracket-gated.stl` | 51,684 | `5b13c5bc3a9fce6203f7f487beeb31ffb8eaba16e3d4dfb20c895bdf5d855a26` |
| `product/bracket-bad.stl` | 51,634 | `0dc1eaee6181f171d49922d8265d1353c6dfc54f8ba70d8ad1999d2aee3c796d` |

### Pictures (all titled Phase 7)

| Picture | Bytes | sha256 | Title in image |
|---|---:|---|---|
| `pictures/phase7-bracket-front.png` | 20,487 | `d69dba86d014205650cab30134d158b51b2b2da0b7cf487ef86fdb3daf97c1dd` | `PHASE 7 - BOLTED MOUNTING BRACKET - FRONT` |
| `pictures/phase7-bracket-three-quarter.png` | 26,793 | `bd8de9f6ded6b7c8d6a91e2e9a6c70b1e7e94f15df45433352cd293917c0e992` | `PHASE 7 - BOLTED MOUNTING BRACKET - THREE-QUARTER` |
| `pictures/phase7-bracket-drawing-sheet.png` | 30,418 | `5483fca52e28f62d210c657a3a9e077c58624a0f805be17abade9a0da1b6279a` | `PHASE 7 - BOLTED MOUNTING BRACKET - DRAWING SHEET (PDF PAGE)` |
| `pictures/phase7-led-schematic.png` | 128,102 | `c95b074303569090f35ad9b1ccd4c8fea646cd95d674fb3fca879b00df07129c` | `PHASE 7 - LED INDICATOR BOARD SCHEMATIC (SVG RENDER)` |

I inspected all four pictures. The front view is the thin 120 × 16 mm edge elevation of the
plate; the three-quarter view shows the 14 mm bore and rounded corners. The PDF drawing page
shows 120.00 mm, 60.00 mm, 60.00 mm and HOLE DIA 14.00 mm with no overlapping text;
the schematic shows 6 component blocks, 12 pins and 4 colour-coded net tracks.

---

## 2. Another discipline: electronics schematic (non-3D)

Worker operation `draw schematic` added to the shared `draw_worker.py` (ezdxf/svgwrite worker;
registered in `probe.py` and the regenerated capability registry). Input is a JSON component list
and net list; the worker validates them, writes a structured netlist JSON and an SVG schematic;
`render svg_png` turns the SVG into PNG. Inputs: `schematic/schematic-input.json`.

Board: **LED indicator board**, title `PHASE 7 - LED INDICATOR BOARD SCHEMATIC`.

| BOM / component | Value | Footprint | Pins |
|---|---|---|---:|
| J1 | 5V INPUT | CONN-2 | 2 |
| R1 | 220R | RES-0805 | 2 |
| D1 | LED RED | LED-0805 | 2 |
| C1 | 100nF | CAP-0603 | 2 |
| R2 | 10k | RES-0603 | 2 |
| C2 | 10uF | CAP-0805 | 2 |

Nets:

| Net | Pins |
|---|---|
| `+5V` | J1.1, R1.1, C1.1, R2.1 |
| `GND` | J1.2, D1.K, C1.2, C2.2 |
| `LED_A` | R1.2, D1.A |
| `N_RC` | R2.2, C2.1 |

Counts: **6 components, 4 nets, 12 pins**. Worker checks all true:
`component_refs_unique`, `pins_defined_unique`, `net_names_unique_nonempty`,
`every_net_pin_references_defined_pin`, `no_duplicate_pin_in_net`,
`every_net_has_at_least_two_pins`, `each_pin_in_exactly_one_net`,
`all_component_pins_connected`; every one of the 12 pins maps to exactly one net.

Files: `schematic/led-indicator-netlist.json` (sha256 `98d0aeb173f20a93ce4f62dded1b9f9611fde09df166e33e25f982ece0193e12`),
`schematic/led-indicator.svg` (sha256 `002de1fc861949b6c60ccb631244663198e20780fb383411199f74985d49cb3d`),
PNG above. Worker responses: `schematic/schematic.json`, `schematic/render-svg.json`.
This is a validated structured netlist plus SVG/PNG presentation, not KiCad ERC/DRC or a PCB layout.

---

## 3. Cross-project reuse and project isolation

### Shared code, registry and buffers reused (no code copied into the new project)

The new project folder contains only artifacts; **0 Python files** exist in
`.lelu-engineering/projects/h1-59-phase7-bracket`. Calls in the new project reused the same
shared workers and runtime buffers under `engineering/workers/` and `.lelu-engineering/shared/`:

| Capability group | Shared worker | Tools used in new project | Registry entry used |
|---|---|---|---|
| cad | `engineering/workers/cad_worker.py` | `cad make_part`, `cad measure_step` | build123d 0.14.0, cadquery-ocp-novtk 8.0.1.1.0 |
| mesh | `engineering/workers/mesh_worker.py` | `mesh inspect`, `mesh export_gate` | trimesh 5.2.5, manifold3d 4.0.0 |
| draw | `engineering/workers/draw_worker.py` | `draw drawing`, `draw check_dxf`, `draw schematic` | ezdxf 1.4.5, svgwrite 1.4.3, reportlab 5.1.3 |
| render | `engineering/workers/render_worker.py` | `render mesh_png`, `render pdf_png`, `render svg_png` | trimesh 5.2.5 + OpenCV 5.1.0.95 + ezdxf 1.4.5 |

41 capability calls were recorded for the new project, all with registry checks. Shared buffers:
`.lelu-engineering/shared/venv/bin/python` and `.lelu-engineering/shared/sysroot` (libGL/libX11
for OCCT), plus the shared registry `.lelu-engineering/shared/registry/probe-state.json`.
Evidence: `reuse/cross-project-reuse.json`, `reuse/history-bracket.jsonl`,
`reuse/probe-call.json` (`--probe` call exit 0), `reuse/registry-after.json`.

### Registry probe

Run: `.lelu-engineering/shared/venv/bin/python engineering/capabilities/probe.py`
(log `reuse/registry-probe.stdout`):

```
wrote engineering/capabilities/registry.json
tests pass 1: pass (OK)
tests pass 2: pass (OK)
health cad: ok
health mesh: ok
health vision: ok
health draw: ok
health render: ok
```

Registry sha256 after regeneration: `461ded9536ada94672771022e9a1897c614b0ae99218ce22a108f8ff277918e1`.
Probe ran two full engineering suites (about 7 minutes) in the background because it exceeds one
5-minute foreground terminal command; it completed with both passes OK.
Targeted re-checks after the workspace state change: `test_observe.py` **14 tests OK** and
`test_workspace.py` **21 tests OK**.

### Project folder isolation

| Check | Result |
|---|---|
| Bracket project root realpath | `/workspace/chats/a0245b95165046188a5a5333/.lelu-engineering/projects/h1-59-phase7-bracket` |
| Vest project root realpath | `/workspace/chats/a0245b95165046188a5a5333/.lelu-engineering/projects/h1-58-vest` |
| `mesh inspect` with path `../h1-58-vest/exports/vest-assembly-d61.stl` | **exit 2**, code `path_escape`, message `'../h1-58-vest/exports/vest-assembly-d61.stl' resolves outside project 'h1-59-phase7-bracket'` |
| `project show --project ../h1-58-vest` | **exit 2**, code `bad_project_id`, message `project_id '../h1-58-vest' is not a single safe path segment` |
| Python files copied into new project | **0** |

Records: `isolation/isolation.json`, `isolation/path-escape.json`,
`isolation/path-escape.exit.txt`, `isolation/bad-project-id.json`, `isolation/projects-list.json`,
`isolation/project-show.json`.

### Vest files untouched

Full recursive sha256 manifest of `.lelu-engineering/projects/h1-58-vest` before any Phase 7 work
and after all Phase 7 work (including the persistence proof):

| Measure | Before | After |
|---|---:|---:|
| Files | 653 | 653 |
| Tree sha256 | `6a8c23a519d2ec1f16813a13b7d0737fe210dbffaba9850fca1bcd1161f363b0` | `6a8c23a519d2ec1f16813a13b7d0737fe210dbffaba9850fca1bcd1161f363b0` |

Identical file-for-file. Critical accepted evidence also hashed before and after with no change
(`reuse/critical-evidence-before.json` / `reuse/critical-evidence-after.json`):
`step8d61/vest-assembly-d61.stl` sha256 `2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a`,
`step8d62/vest-acceptance-d62.dxf` `6ce343de916f045dc44ebdf7c16548ff5438a6bf448e6a05bd5f93c244195fdf`,
`step8d62/vest-assembly-d62.glb` `a3f0f81c5fa1b26a61ef8c6be3e0db66b783811a0a3ad977e96378ad8af1a8d6`,
`step8d62/vest-assembly-d62.3mf` `c6e55b918006a200b873e19a2699c445922c298a779197acf29ccb81dc13407b`.
Full record: `reuse/vest-hash-before.json`, `reuse/vest-hash-after.json`, `reuse/vest-untouched.json`.

---

## 4. Session persistence: kill mid-build, resume, compare to clean run

Runtime used for this proof only: `.lelu-engineering/phase7-persistence/` (scratch, gitignored).
Scripts: `engineering/proofs/phase7_build.py`, `engineering/proofs/phase7_persistence.py`.

Build stages (all real service-layer calls): project create → checkpoint `start` → `cad make_part`
(120 × 60 × 16, 14 mm bore, 5 mm fillets, deterministic STEP timestamp) → `mesh export_gate`
→ `render mesh_png` front → `draw schematic` → `render svg_png` → checkpoint `done`.

1. **Clean run:** completed all stages; checkpoint `done` state hash
   `9b7e4d31680a62b1c8ad36c47b7ee863a5d21f3477063321e6c205c2db8b55c8`, **44 state files**.
   Project moved to `.lelu-engineering/phase7-persistence/clean-project-snapshot` after
   copying its manifest to evidence.
2. **Killed run:** same project id, same runtime path, fresh start. The runner waited for the
   `BUILD_STEP:CadStart` marker, waited 0.35 s into `cad make_part`, then sent **SIGKILL to the
   whole process group** (pid 20,667, return code −9). At kill time no bracket STEP or STL existed
   (`bracket_step_exists_after_kill: false`, `bracket_stl_exists_after_kill: false`). Files left:
   `.lock`, `project.json`, `history.jsonl`, `checkpoints/start.json` and its blob.
3. **Resume:** fresh `lelu-eng resume --project killbuild --name start` exit 0:
   `state_hash 4784b8303ec670557fc2f0a4fc02fee0c47567ed74b547b61b635fba70a8830b`,
   `matches_manifest: true`, `manifest_state_hash` identical, files checked 1, problems `[]`.
4. **Continue:** fresh process with `--resume-start` repeated the remaining stages. Final
   checkpoint `done` state hash:
   `9b7e4d31680a62b1c8ad36c47b7ee863a5d21f3477063321e6c205c2db8b55c8` — **identical to the clean run**;
   44 files, all path/sha256/bytes identical, `differences: []`.

Evidence: `persistence/clean-done.json`, `persistence/clean-build.log`, `persistence/clean-done-manifest.json`,
`persistence/killed-mid-run.json`, `persistence/killed-build.log`, `persistence/killed-done.json`,
`persistence/resume-after-kill.json`, `persistence/resumed-build.log`,
`persistence/killed-done-manifest.json`, `persistence/persistence-compare.json`.

---

## 5. Faults found and fixed in this run

1. **Schematic net lines missing.** `_write_schematic_svg` treated net pins as pairs after the
   netlist was converted to `"REF.PIN"` strings, so every net track was skipped. It now accepts
   both strings and pairs; the regenerated PNG shows all 4 colour-coded net tracks and pins.
2. **Long picture title clipped.** The render worker title bar used a fixed font size, so the
   drawing-sheet title ran off the right edge. `_title_bar` now measures the text with
   `cv2.getTextSize` and shrinks the font until it fits; the fixed PNG shows the full title.
3. **Own-check bore lookup wrong.** The first check read `cylindrical_faces[0]`, which was a
   fillet cylinder (diameter 10 mm), not the 14 mm bore. The check now selects the 14 mm cylinder
   with Z axis; the STEP itself was correct all along (the 14 mm face is present with area 703.717 mm²).
4. **Timestamped observation scratch files broke state-hash equality.** Auto-observation renders
   write `measurements/obs-*` and `observations/obs-*` previews with timestamped operation ids.
   They were included in `Workspace.state_hash`, so two identical clean/killed builds never matched
   (54 files vs 54, 10 differing timestamped paths). `Workspace.state_files` now excludes `obs-*`
   scratch previews (their audit record stays in excluded `validation/`). After this fix clean and
   resumed builds match exactly (44 files, same hash). Targeted tests `test_observe.py` 14 OK and
   `test_workspace.py` 21 OK.
5. **STEP export timestamp nondeterminism.** OCCT writes the current time into `FILE_NAME`; repeat
   CAD builds gave different STEP hashes. Added optional `deterministic_step: true` to `cad make_part`
   (default false, existing behaviour unchanged) which normalises only that timestamp before
   re-import. Verified two builds one second apart give byte-identical STEP and STL.
6. **Probe over 5-minute foreground limit.** The probe runs the whole engineering suite twice
   (about 7 minutes). It was run in the background and completed with both passes OK; the first
   foreground attempt was killed at 295 s before the second pass wrote its output.

---

## 6. Honest limits

- **Product scope:** the bracket is a single closed CAD solid (plate with one through bore and four
  rounded vertical corners). It has no bolt, nut, washer, slot or second part; it is not a two-part
  clamp or a full bolted joint assembly. It is a small mechanical bracket product made through the
  shared CAD worker.
- **Schematic scope:** electronics output is a validated structured netlist plus SVG/PNG schematic.
  KiCad/QElectroTech/ERC/DRC/PCB layout are still deferred and not done.
- **Drawing scope:** the worker drawing sheet has one plan view with four dimensions; it has no
  section view, tolerance block or third-angle projection of all sides. The three-quarter view
  picture shows the bore; the front render is the thin edge elevation (120 × 16 mm).
- **Persistence proof scope:** the deterministic build excludes the timestamped PDF drawing and
  observation preview scratch files from state comparison; the state hash covers 44 real build
  files (CAD STEP/STL, gate copy, render, schematic SVG/netlist, reports). The clean project snapshot
  stays in the gitignored runtime root; evidence contains its hash and manifest.
- **Final report:** the required mission final report (section 15) was not written in this phase,
  as instructed.

## 7. Independent checker

A separate read-only checker agent re-read the saved files, re-hashed them, inspected all four
pictures and compared the report with the JSON records. Its result: **PASS on all 9 items**
(product, drawing, schematic, pictures, reuse/isolation, vest untouched, persistence, image review,
git scope); no false claims and no mismatches found. It noted that the manifest lists 76 files
excluding the manifest itself, and that reuse, isolation and persistence proofs are JSON/log
records rather than pictures.

## 8. Evidence layout

```
docs/missions/h1-59/evidence/phase7/
  phase7-evidence-manifest.json       76 files with sha256
  checks/phase7-own-check.json        20 own checks, pass true
  checks/phase7-final-check.json      combined final checks, pass true
  product/                            project meta, CAD input/response, STEP/STL, gated STL, bad STL, gate records
  drawing/                            drawing input, DXF/SVG/PDF, worker response, DXF check, PDF render record
  schematic/                          schematic input, netlist JSON, SVG, worker responses
  pictures/                           four titled PNGs + render records
  reuse/                              registry probe, registry snapshot, probe call, history, shared info, vest before/after hashes
  isolation/                          isolation record, path-escape, bad project id, project list/show
  persistence/                        clean/killed/resume/compare records and logs
```
