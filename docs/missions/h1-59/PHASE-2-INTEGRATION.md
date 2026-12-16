# H1.59 — Universal Visual Engineering Environment

## Phase 2 — Foundational tool integration, proven by running

**Status:** Phase 2 complete. Five tools are integrated and tested by execution.
Four real artifacts are saved under `docs/missions/h1-59/evidence/`. No GUI, no
browser, no display, no root, no apt, no GPU.

| Item | Value |
| --- | --- |
| Mission | H1.59 — LÉLU Universal Visual Engineering Environment |
| Phase | 2: foundational tool integration |
| Date | 2026-12-15 (UTC) |
| Chat starting branch | `freebuff/a0245b95165046188a5a5333` |
| Mission branch | `mission/h1-59-universal-visual-engineering` |
| Base commit | `a79b5da386acd4d73d5861354e2c4bfcb96db42f` (Phase 1) |
| Phase 1 commit | `7177d648136af8ebda018f3692acf4fa1a2a9abb` |
| Push | None. Local commit only. |

---

## 0. Owner corrections applied

1. **Round 33 is the vest tip, not round 32.** `git fetch` and `git ls-remote`
   on 2026-12-15 returned:

   | Ref | SHA |
   | --- | --- |
   | `origin/integration/m16-3-wp05-reconciliation` | `d92ec0c6b9cedf209b175d9b7c0549190faf9e92` |
   | `origin/freebuff/803c38fafbff07639f706b7b` | `7aaa8c9db74aa2cf34b6ed739a56dbce7c94747d` |

   `git diff --stat` between the two is empty: the trees are identical. Both were
   fetched to local refs `origin/vest-round33` and `origin/vest-round33-b`. They
   were **not merged**; the merge belongs before Phase 6 as the owner instructed.
   Nothing in this phase uses a round 32 number as the vest state.

2. **Headless only.** Every worker is a shell command with JSON in and JSON out.
   No browser, no GUI, no display. OpenCV is the `headless` wheel.

---

## 1. Pinned install

Files:

- `engineering/runtime/requirements-engineering.txt` — **56 wheels**, every line
  pinned to an exact version with a sha256 from the PyPI index.
- `engineering/runtime/bootstrap.py` — repeatable, idempotent install.

Measured (`evidence/14-install.txt`):

| Measure | Value |
| --- | --- |
| Clean install from empty venv, `--no-cache-dir`, `--require-hashes` | **28 s**, exit 0 |
| Installed venv size | **1.1 GB** |
| Self-contained system library prefix | **3.2 MB** (10 `.deb` files, 1,012 KB compressed) |
| `bootstrap.py` second run | 5.0 s, skipped the install, all four workers healthy |

Direct pins: `build123d 0.14.0`, `cadquery-ocp-novtk 8.0.1.1.0`,
`trimesh 5.2.5`, `manifold3d 4.0.0`, `opencv-python-headless 5.1.0.95`,
`numpy 2.5.5`, `pillow 13.0.0`, `shapely 2.2.0`, `ezdxf 1.4.5`,
`reportlab 5.1.3`, `svgwrite 1.4.3`. The other 45 lines are their transitive
dependencies, all pinned with hashes.

### The missing system library problem and the self-contained path

The OCCT wheel failed on import:

```
ImportError: libGL.so.1: cannot open shared object file: No such file or directory
```

`ldd` on the OCP shared object showed only two missing libraries across the whole
package: `libGL.so.1` and `libX11.so.6`. There is no root and no apt, so the
worker does not install them. `bootstrap.py` fetches ten Ubuntu 24.04 amd64
`.deb` files from the Ubuntu archive, checks each sha256, and unpacks them into
`.lelu-engineering/shared/sysroot`:

`libglvnd0`, `libgl1`, `libglx0`, `libegl1`, `libx11-6`, `libxcb1`, `libxau6`,
`libxdmcp6`, `libbsd0`, `libmd0`.

`engineering/workers/common.py` loads them in dependency order with
`ctypes.CDLL(..., RTLD_GLOBAL)` before `import OCP`. No display, no GL driver, no
root. Only the 2D B-rep maths is used.

---

## 2. Workers

Each worker is one process, one JSON request, one JSON response, one function per
operation. Entry points LÉLU can call directly.

| Worker | File | Operations | Engine |
| --- | --- | --- | --- |
| CAD | `engineering/workers/cad_worker.py` | `health`, `make_part`, `measure_step` | build123d 0.14.0 on OCCT |
| Mesh | `engineering/workers/mesh_worker.py` | `health`, `boolean`, `inspect` | trimesh 5.2.5 + manifold3d 4.0.0 |
| Vision | `engineering/workers/vision_worker.py` | `health`, `contour`, `difference` | OpenCV headless 5.1.0.95 |
| Draw | `engineering/workers/draw_worker.py` | `health`, `drawing`, `check_dxf` | ezdxf 1.4.5, svgwrite 1.4.3, reportlab 5.1.3 |

Success: `{"ok": true, "worker": ..., "result": {...}}`, exit 0.
Failure: `{"ok": false, "error": {"code", "message", "hint"}}`, exit 2.

Error codes proven by test: `engine_missing`, `bad_project_id`, `path_escape`,
`missing_input`, `missing_param`, `bad_param`, `unknown_operation`,
`check_failed`, `no_contour`, `size_mismatch`, `unreadable_image`, `unhandled`.

**Isolation.** Every write goes through `project_path(project_id, relative)`. The
id must be one safe path segment; the resolved path must stay inside
`.lelu-engineering/projects/<id>` after `realpath`. Read-only shared inputs use
`repo_path`, which refuses to leave the checkout.

---

## 3. Health probes and tests

Health probes execute the engine and check a computed result (a 10 mm cube is
1000 mm³ and valid; a circle of radius 60 px has the analytic area within 2%; a
100 × 50 mm DXF sheet reads back with 4 dimensions and `$INSUNITS = 4`).

`engineering/tests/test_workers.py` — **19 tests, all pass** (17 s):

- CAD: cube health, part roundtrip measured from the exported STEP and STL, bad
  parameters refused.
- Mesh: cube watertight, boolean watertight/manifold/single component/analytic
  volume, STL re-read.
- Vision: circle health, contour measured in millimetres with an overlay file,
  image difference changed-pixel count.
- Draw: DXF health, four dimensions match the model, **wrong scale refused**,
  **wrong dimension refused**.
- Failure paths: a missing `build123d`, `trimesh` or `cv2` (shadowed with a
  broken module) must return `engine_missing` and exit 2; unknown operation;
  path escape; bad project id.
- Registry: the generated registry matches the installed versions and the suite
  result the probe recorded.

---

## 4. The four artifacts

All saved by `engineering/tests/make_artifacts.py`, which calls the real workers.
Summary: `evidence/12-artifacts-summary.json`.

### 4.1 CAD — `evidence/08-cad/`

Part: 60 × 40 × 20 mm box, through hole 16 mm, vertical edges filleted 4 mm.

Measured **from the exported STEP file**, not from the input numbers:

| Measure | Value |
| --- | --- |
| Valid B-rep | `true` |
| Solids | 1 |
| Faces | 11 |
| Volume | **43,704.071053 mm³** |
| Surface area | 9,238.371579 mm² |
| Bounding box | 60 × 40 × 20 mm |
| Hole diameter from cylindrical face | **16.000 mm** |
| STL re-read | 43,705.333683 mm³, watertight, 1 body, 1,032 triangles |

Files: `bracket.step`, `bracket.stl`, `cad-measurements.json`.

### 4.2 Mesh — `evidence/09-mesh/`

Boolean: 60 × 40 × 20 mm box minus an 8 mm radius cylinder (128 sections),
engine `manifold`.

| Measure | Before | After |
| --- | --- | --- |
| Volume | 48,000 mm³ (box); 8,039.247762 mm³ (tool) | **43,980.376143 mm³** |
| Expected analytic volume | — | 43,978.761403 mm³ |
| Volume removed | — | 4,019.623857 mm³ |
| Watertight | true | **true** |
| Winding consistent | true | **true** |
| Components | 1 | **1** |
| Non-manifold edges | 0 | **0** |
| Boundary edges | 0 | **0** |
| Manifold | true | **true** |
| Euler number | — | 0 |
| Triangles | — | 528 |

The result was written to STL and read back: still watertight. This is a real
watertight boolean, not a stitched patch.

Files: `plate.stl`, `mesh-measurements.json`.

### 4.3 Vision — `evidence/10-vision/`

Image: `docs/missions/h1-58/reference/lelu-vest-mask-clean.png`, 1,264 × 825 px,
a real repository image. Scale: **0.7651 mm/px**, the value stated in
`docs/missions/h1-58/reference/lelu-vest-net.json` (`px_mm`).

| Measure | Value |
| --- | --- |
| Largest contour bounding box | 624 × 825 px = **477.422 × 631.207 mm** |
| Contour area | 281,682.5 px² = 164,890.741 mm² |
| Contour perimeter | 4,498.545 mm |
| Contour points | 5,615 |

Files: `vest-mask-overlay.png` (contour and bounding box drawn on the image),
`vest-mask-mask.png`, `vision-measurements.json`.

### 4.4 Drawing — `evidence/11-drawing/`

Dimensions come from the STEP readback in 4.1, not typed by hand.
Units: millimetres (`$INSUNITS = 4`). Scale: 1:1 (`$DIMSCALE = 1.0`).

| Dimension line | Model (mm) | Read back from DXF (mm) | Delta |
| --- | --- | --- | --- |
| Overall length | 60.0 | 60.0 | 0.0 |
| Overall height | 20.0 | 20.0 | 0.0 |
| Hole centre from left edge | 30.0 | 30.0 | 0.0 |
| Hole diameter | 16.0 | 16.0 | 0.0 |

The checker fails on a wrong scale (`scale_is_one_to_one`) and on a wrong
dimension (`every_dimension_matches_model`); both are covered by tests.

Files: `bracket.dxf`, `bracket.svg`, `bracket.pdf`, `drawing-check.json`.

---

## 5. Registry

`engineering/capabilities/registry.json`, generated by
`engineering/capabilities/probe.py`:

- versions and licences from the installed distribution metadata,
- operations from each worker's `--list`,
- health from each worker's `--health`,
- test status from the real suite.

Eleven tools are listed (the five INTEGRATE tools and their direct libraries),
plus the deferred and rejected lists from Phase 1. Example rows:

| Tool | Version | Licence (source) | Health | Test |
| --- | --- | --- | --- | --- |
| build123d | 0.14.0 | Apache-2.0 (metadata) | ok | pass |
| cadquery-ocp-novtk | 8.0.1.1.0 | Apache-2.0 (metadata); **note: OCCT kernel inside is LGPL-2.1 with exception** | ok | pass |
| trimesh | 5.2.5 | MIT (metadata) | ok | pass |
| manifold3d | 4.0.0 | Apache Software License (metadata) | ok | pass |
| opencv-python-headless | 5.1.0.95 | Apache 2.0 (metadata) | ok | pass |
| ezdxf | 1.4.5 | MIT (metadata) | ok | pass |
| svgwrite | 1.4.3 | MIT (metadata) | ok | pass |
| reportlab | 5.1.3 | BSD (metadata) | ok | pass |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib (metadata) | ok | pass |
| pillow | 13.0.0 | MIT-CMU (metadata) | ok | pass |
| shapely | 2.2.0 | BSD-3-Clause (metadata) | ok | pass |

---

## 6. JavaScript regression baseline

`node_modules` was installed from the lockfile with `npm ci` (exit 0, 1,002 MB).
Real output in `evidence/15-baseline-js.txt`.

| Check | Result | Time |
| --- | --- | --- |
| `npm test` | 4,186 tests: **4,138 pass, 15 fail, 33 skipped** | 737 s |
| `npm run typecheck` | **9 errors**, exit 2 | 45 s |

All 9 typecheck errors are in `src/core/projects/flagship/`:
`Specification.ts` (1), `TestChecks.ts` (7), `spec/PendantSpecification.ts` (1).
This **confirms** the owner's expectation of about 15 failing tests and 9
typecheck errors.

The runner lists 14 failing tests by name and reports `fail 15`; the difference is
one nested subtest. The 14 named failures are in `credential-exposure`,
`foundry-m25c`, `foundry`, `genesis-interface` (2), `h1-4-internal-engineering`,
`mission11-integration` (2), `neural-multiverse`, `self-change-awareness` (2),
`streaming-persistence` (2) and `supabase-config`. None is in
`src/core/projects/flagship/`.

---

## 7. Measured performance

`engineering/capabilities/bench.py` — output in `evidence/13-performance.json`
and `evidence/13-performance.txt`. Each row is one worker process; cold start
includes the interpreter and the engine import; peak RAM is sampled every 4 ms.

| Worker | Operation | Wall ms | CPU ms | Peak RAM MB | Every edit? |
| --- | --- | --- | --- | --- | --- |
| cad | cold start (`health`) | 2,469.6 | 2,906.4 | 399.4 | **no** |
| mesh | cold start (`health`) | 838.1 | 1,201.8 | 106.0 | yes |
| vision | cold start (`health`) | 255.7 | 493.2 | 79.6 | yes |
| draw | cold start (`health`) | 682.8 | 893.7 | 67.7 | yes |
| cad | `make_part` (boolean + fillet + STEP + STL + measure) | 2,309.6 | 2,723.5 | 446.8 | **no** |
| mesh | `boolean` | 825.7 | 1,280.2 | 109.2 | yes |
| vision | `difference` (round31 vs round32 front view) | 320.6 | 837.2 | 107.1 | yes |
| draw | `drawing` (DXF + SVG + PDF + check) | 660.2 | 927.1 | 68.4 | yes |

Verdict for Phase 4: **vision, draw and mesh are fast enough to run at every
edit** (all under 1 s). **CAD is not**: about 2.3 s per process, of which about
2.2 s is the OCCT import. Phase 4 must keep one CAD worker process warm and send
it several operations, instead of starting a new process for every edit.

---

## 8. What blocks Phase 3

1. **CAD cold start.** A persistent worker process is required before the CAD
   worker can run at every edit. The current worker is stateless per process.
2. **No electrical or BIM engine.** KiCad, QElectroTech, IfcOpenShell and Bonsai
   are still deferred: no root, no wx/OpenGL system libraries, no headless path
   proven. Netlist and schematic validation must start as structured JSON plus
   SVG/PDF, not as KiCad files.
3. **No 3D preview render.** The Phase 2 workers do not render a solid to an
   image; Phase 4 needs the existing CPU rasteriser or a headless mesh render
   wired to the new workers.
4. **Vest tip merge.** `origin/vest-round33` (`d92ec0c6`) must be merged into the
   mission branch before Phase 6. Round 32 numbers are rejected.
5. **The 15 failing tests and 9 typecheck errors** are pre-existing on this base
   and must not be treated as regressions; fix them deliberately or record them
   as accepted.
6. **Single front photograph.** Hidden vest geometry still cannot be measured.
   Phase 6 needs an assumption ledger.

Not blocking: disk. `/workspace` has about 26 GB free after the venv (1.1 GB)
and `node_modules` (1.0 GB).

---

## 9. Tool status

| Tool | Status | Version | Reason |
| --- | --- | --- | --- |
| build123d | **INTEGRATED** | 0.14.0 | CAD worker, STEP/STL roundtrip tested |
| OCCT (`cadquery-ocp-novtk`) | **INTEGRATED** | 8.0.1.1.0 | kernel; needs the self-contained libGL/libX11 sysroot |
| manifold3d | **INTEGRATED** | 4.0.0 | real watertight boolean tested |
| trimesh | **INTEGRATED** | 5.2.5 | mesh health and STL readback tested |
| OpenCV (`opencv-python-headless`) | **INTEGRATED** | 5.1.0.95 | contour, mm measurement, overlay, diff tested |
| ezdxf | **INTEGRATED** | 1.4.5 | DXF write and readback check tested |
| svgwrite | **INTEGRATED** | 1.4.3 | SVG output tested |
| reportlab | **INTEGRATED** | 5.1.3 | PDF output tested |
| numpy, pillow, shapely | **INTEGRATED** | 2.5.5, 13.0.0, 2.2.0 | dependencies, imported and exercised |
| CadQuery | ADAPTER ONLY | — | not installed; no second CAD stack |
| LibreCAD, drawio | ADAPTER ONLY | — | not installed; external only |
| FreeCAD, Blender, Open3D, PyMeshLab, SAM 2, COLMAP, IfcOpenShell, Bonsai, KiCad, QElectroTech | DEFERRED | — | no root, no system libraries, no GPU, or no proven headless path |
| Assimp, AliceVision/Meshroom | REJECTED | — | duplicate capability and no install path |

---

## 10. Evidence files

| File | Contents |
| --- | --- |
| `08-cad/` | `bracket.step`, `bracket.stl`, `cad-measurements.json` |
| `09-mesh/` | `plate.stl`, `mesh-measurements.json` |
| `10-vision/` | `vest-mask-overlay.png`, `vest-mask-mask.png`, `vision-measurements.json` |
| `11-drawing/` | `bracket.dxf`, `bracket.svg`, `bracket.pdf`, `drawing-check.json` |
| `12-artifacts-summary.json` | all four artifacts in one record |
| `13-performance.json`, `13-performance.txt` | measured timings, CPU and RAM |
| `14-install.txt` | install size and time, pip freeze, sysroot hashes |
| `15-baseline-js.txt` | npm ci, npm test and typecheck baseline |
| `01`–`07` | Phase 1 evidence, unchanged |

Code: `engineering/` (README, runtime, capabilities, workers, tests).
Runtime state, gitignored: `.lelu-engineering/`.
