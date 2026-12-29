# H1.59 — Universal Visual Engineering Environment

## Phase 1 — Preflight, environment audit, capability inventory and plan

**Status:** Phase 1 complete. No engineering tool was integrated in this phase. No
geometry, model, drawing or schematic was produced. This file records what was
measured, not what is hoped for.

| Item | Value |
| --- | --- |
| Mission | H1.59 — LÉLU Universal Visual Engineering Environment |
| Phase | 1 only: preflight and audit |
| Date | 2026-12-15 (UTC) |
| Chat starting branch | `freebuff/a0245b95165046188a5a5333` |
| Starting full SHA | `a79b5da386acd4d73d5861354e2c4bfcb96db42f` |
| Mission branch | `mission/h1-59-universal-visual-engineering` |
| Mission branch base | `a79b5da386acd4d73d5861354e2c4bfcb96db42f` |
| Remote H1.58 head | `origin/integration/m16-3-wp05-reconciliation` = `a79b5da386acd4d73d5861354e2c4bfcb96db42f` |
| Push | None. This phase is local only. |
| Working tree | Clean after the local Phase 1 commit (see final report). |

The mission file is the authority. This audit follows its section order.

---

## 1. Space and baseline

Real output is in `evidence/01-space-and-baseline.txt`.

| Measure | Value |
| --- | --- |
| `/workspace` free | **28 GB** (99 GB total, 71 GB used, 72% used) |
| `/` free | **9.2 GB** (9.8 GB total, 561 MB used) |
| Project checkout | **5.5 GB** |
| `docs/` | 2.3 GB |
| `leluverse/` | 2.0 GB |
| `artifacts/` | 1.3 GB |
| `src/` | 21 MB |
| `public/` | 21 MB |
| `scripts/` | 12 MB |
| `tests/` | 5.2 MB |

The earlier report of under 2 GB free does not match this session. The workspace
has 28 GB free now. The checkout itself is large, mostly committed images and
artifacts, so the lean rule still applies.

**Cleanup done:** the temporary Python packages installed for the install test
were removed. The `__pycache__` directory created by the H1.58 model test attempt
was removed. No repository file and no Git history was removed.

**Cleanup not done:** `docs/`, `leluverse/` and `artifacts/` were not touched.
They are tracked project content, not build output.

---

## 2. Preflight

Real output is in `evidence/04-git-preflight.txt`.

### 2.1 Remote fetch

`git fetch --all --tags --prune` completed with exit 0. One tag exists:
`b2-best-iou-round5`.

### 2.2 `76e5ba55`

`76e5ba55` **does exist**. It resolves to:

```
76e5ba5584c89c130b7895957326f2243acf450b
2026-12-15 05:10:11 +0000
Clean the gel region with the hand cut, then read the bays as enclosed holes
```

It is an ancestor of the H1.58 work, not a branch head. It is reachable from:

- local `freebuff/a0245b95165046188a5a5333`
- local `freebuff/b0b39265f9a3d2126344e5b9`
- local `freebuff/e042030e250fc7a6b244e990`
- local and remote `integration/m16-3-wp05-reconciliation`
- remote `freebuff/803c38fafbff07639f706b7b` (through `581db6eb`)
- remote `freebuff/e042030e250fc7a6b244e990` (through `1ceb2b51`)

It is not the newest H1.58 commit. The newest verified H1.58 commit is
`a79b5da386acd4d73d5861354e2c4bfcb96db42f` (round 32), which is newer than the
`581db6eb` (round 31) the owner checked earlier.

### 2.3 Branch holding the H1.58 work

| Ref | SHA | Meaning |
| --- | --- | --- |
| `origin/integration/m16-3-wp05-reconciliation` | `a79b5da3` | **Newest remote H1.58-inclusive head** (round 32) |
| `origin/freebuff/803c38fafbff07639f706b7b` | `581db6eb` | Round 31 |
| `origin/freebuff/e042030e250fc7a6b244e990` | `1ceb2b51` | Round 30 |
| local `freebuff/a0245b95165046188a5a5333` | `a79b5da3` | This chat's starting branch, already at round 32 |

The owner's note that `integration/m16-3-wp05-reconciliation` was at
`1ceb2b51` is now out of date. The remote advanced to `a79b5da3` before this
audit. No match was invented.

### 2.4 Anchor `41dfe0b9e6ea1fb6bbe6cc369796e431a7bf39f1`

The anchor exists:

```
41dfe0b9e6ea1fb6bbe6cc369796e431a7bf39f1
2026-12-03 09:01:57 +0000
Find out whether her 35 edits were right, and they were not
```

It is an **ancestor** of the current HEAD. There are **153 commits** between the
anchor and HEAD. It is a recovery anchor only; no work was reverted to it.

### 2.5 Last 10 commits on the chosen start point

```
a79b5da3 2026-12-15 H1.58 round 32: curved shoulder walls, shortened right hole, ceiling clamp
581db6eb 2026-12-15 H1.58 round 31: replace strap bands with two solid gel shoulder sheets
1ceb2b51 2026-12-15 Separate the H1.58 root pads with a visible slot at each shoulder pair joint
e1bdf6ec 2026-12-15 Make the H1.58 shoulder bands flat rectangles and cap the back panel gap
ed9e5722 2026-12-15 Anchor solid strap bands, separate the twelve drip capsules, measure back gap
9825c05e 2026-12-15 Make the H1.58 vest a full on-body garment and fix bays 14 and 17 by area
c6cacd58 2026-12-15 Rebuild the vest front from the clean mask outline: web 0.5506 to 0.9358
dc3cc7af 2026-12-15 Add the web IoU score and cut the sheet bays: web 0.4434 to 0.5506
329e13d9 2026-12-15 Fix the vest's drip tips from the sheet mask: whole 0.7171 to 0.7273
fd521199 2026-12-15 Depth-test the orthographic front: 0.7171 baseline, not the solid slab 0.7101
```

### 2.6 Tree inspected

- Top level: `src/`, `scripts/`, `tests/`, `docs/`, `leluverse/`, `artifacts/`,
  `public/`, `plugins/`, `services/`, `deploy/`, `research/`, `MISSION-*`
  folders, `package.json`, `package-lock.json`, `bun.lock`.
- Engineering code: `src/core/engineering/` (15 TypeScript modules, 7,514 lines
  including `EngineeringWorkspace.ts`, `EngineeringOrchestrator.ts`,
  `SandboxRuntime.ts`, `WorkspaceRuntime.ts`).
- Product engineering code: `src/core/projects/flagship/` (13 modules plus
  `spec/`; `Engineering.ts`, `Drawings.ts`, `DevelopmentDrawings.ts`,
  `DrawingChecks.ts`, `Specification.ts`, `VestSpecification.ts`,
  `PendantSpecification.ts`).
- H1.58 assets: `docs/missions/h1-58/` with 27 Python model scripts, two GLB
  files (`pendant.glb` 1.4 MB, `vest.glb` 11 MB), a vendored three.js r160
  viewer, reference masks and 89 MB of view images.
- Tests: 429 `*.test.ts` / `*.test.tsx` files; `npm test` excludes
  `tests/autonomy-end-to-end.test.ts`.
- No `node_modules/`. No Python requirement file (`requirements*.txt`,
  `pyproject.toml`, `setup.py` all absent).
- `package.json`: 43 dependencies, 14 devDependencies. Relevant existing
  libraries: `three` 0.185.1, `@react-three/fiber` 9.6.1,
  `@react-three/drei` 10.7.7, `@excalidraw/excalidraw` 0.18.1,
  `mermaid` 11.12.0, `@xyflow/react` 12.12.1, `pdf-lib` 1.17.1,
  `docx` 9.15.2, `exceljs` 4.4.0, `pptxgenjs` 4.0.1.

### 2.7 Mission branch

Created locally:

```
git checkout -b mission/h1-59-universal-visual-engineering a79b5da386acd4d73d5861354e2c4bfcb96db42f
```

No remote branch was changed. The vest chat's branch was not touched. Nothing was
pushed.

---

## 3. Environment audit

Real output is in `evidence/02-environment.txt` and
`evidence/03-install-test.txt`.

### 3.1 Machine

| Item | Measured |
| --- | --- |
| OS | Ubuntu 24.04.5 LTS (Noble), kernel 7.0.0-38-generic, x86_64 |
| CPU | 4 visible CPUs, AMD Ryzen 7 3800X 8-Core Processor |
| RAM | 15 GiB total, about 14 GiB available, no swap |
| GPU | **None.** `nvidia-smi` not found; no `/dev/nvidia*`; no `/dev/dri` |
| glibc | 2.39 |
| Compiler | gcc/g++ 13.3.0, make present; cmake, clang, java absent |
| Graphics libraries | `ldconfig` finds **no** `libGL`, `libEGL`, `libX11`, `libxkbcommon` or `libglib` |

### 3.2 Runtimes

| Runtime | Version |
| --- | --- |
| Python | 3.12.3 (`python3`; no `python` alias) |
| pip | 24.0 |
| Node | v24.22.1 |
| npm | 11.19.1 |
| bun | 1.3.14 |
| TypeScript / tsx | Not installed (`tsc`, `tsx` not found) |

Baseline `pip list` before the test:

```
pip 24.0
setuptools 68.1.2
wheel 0.42.0
```

### 3.3 Mission binaries

| Binary | Result |
| --- | --- |
| `blender` | NOT FOUND |
| `freecad` | NOT FOUND |
| `freecadcmd` | NOT FOUND |
| `kicad-cli` | NOT FOUND |
| `librecad` | NOT FOUND |
| `colmap` | NOT FOUND |
| `openscad` | NOT FOUND |

Also absent: `cmake`, `clang`, `java`, `ffmpeg`, `libreoffice`, `chromium`,
`conda`, `uv`.

### 3.4 Can this environment install system packages?

**No.** The container runs as an unprivileged user. `sudo` is blocked by the
`no_new_privs` flag. `apt-get update` fails with permission denied on
`/var/lib/apt/lists/partial`; `apt-get install` cannot open the dpkg lock;
`apt-get -s install openscad` cannot locate the package because the package lists
are empty. There is no root path in this environment.

**Python packages into user space work only with an explicit override.**
Ubuntu 24.04 marks the system Python as externally managed (PEP 668). A plain
`pip install --user` is refused. This command succeeded:

```
pip install --user --break-system-packages trimesh
```

Result: `numpy 2.5.5` and `trimesh 5.2.5` installed into
`/workspace/homes/a0245b95165046188a5a5333/.local/lib/python3.12/site-packages`.
`import trimesh` returned `5.2.5` from that path. `pillow 13.0.0` was installed
the same way for the H1.58 model test. All three were **uninstalled after the
test**; the final `pip list` is back to `pip`, `setuptools`, `wheel`.

This is a real limitation, not a hidden failure: the environment can install
pure Python and manylinux wheels into user space, but cannot install system
libraries, native applications or anything that needs root.

### 3.5 What the repository already has

| Area | Present |
| --- | --- |
| Node/web app | Yes: Vite, React 19, TypeScript, three.js, R3F, Excalidraw, Mermaid, React Flow, PDF/DOCX/XLSX/PPTX writers |
| Engineering workspace | Yes, for **source code**: isolated project copies, sandboxed commands, typecheck/test/build, diff/apply/commit (`src/core/engineering/`) |
| Product engineering | Yes, for **specification documents**: BOM, mass roll-up, exploded order, cross-section, placement, drawings as SVG from spec numbers (`src/core/projects/flagship/`) |
| 3D geometry | Yes, but custom: `docs/missions/h1-58/models/lelu_geometry.py` is a hand-written triangle-soup library; `lelu_render.py` is a CPU numpy z-buffer rasteriser; `write_glb` writes glTF 2.0 |
| 3D viewer | Yes: vendored three.js r160 viewer in `docs/missions/h1-58/viewer/` |
| CAD kernel | **No** |
| Mesh library | **No** (temporary test install only) |
| Image/perception library | **No** (temporary test install only) |
| DXF / IFC / KiCad / QElectroTech / drawio support | **No** |
| Python dependency manifest | **No** |
| Shared physical-engineering workspace | **No** |
| Capability registry for physical tools | **No** (the existing `CapabilityRegistry` is a self-development capability list, not a tool registry) |

The existing `EngineeringWorkspace` is not the H1.59 workspace. It copies the
repository for code edits and runs `typecheck`, `test` and `build`. It does not
hold geometry, CAD revisions, drawings or engineering validation.

### 3.6 Baseline test suite and typecheck

**They could not be run in this turn.** `node_modules/` is absent, and the
owner's lean-disk rule says not to create it unless it already exists. The test
script needs `tsx`, `typescript`, `vite` and every imported package; `tsc` and
`tsx` are not installed globally.

This is the exact package script:

```
test = tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 $(ls tests/*.test.ts tests/*.test.tsx | grep -v autonomy-end-to-end)
typecheck = tsc -b --force
```

There are 429 test files; `npm test` excludes one (`autonomy-end-to-end`), so it
would run 428 files.

The checkout contains four ignored files from before this turn:
`.g_test`, `.g_tsc`, `.g_build`, `.g_lint` (mtime 2026-12-15 17:50:18). They are
**not** evidence produced by this audit:

- `.g_test` reports 1,756 tests, 1,754 pass, 0 fail, 2 skipped, 216 s.
- `.g_tsc` is empty (0 bytes).
- `.g_lint` reports 134 warnings, 0 errors.
- `.g_build` names branch `claude/mission-5-4b-10-spatial-hardening` and date
  2026-11-08, so it is stale.

Therefore the owner's expectation of **about 15 failing tests and 9 typecheck
errors in `src/core/projects/flagship/` is neither confirmed nor refuted**. No
failing test names can be reported from a run that did not happen. The next
session must install `node_modules` from the lockfile (with owner approval for
the disk cost) and run both commands before changing code.

A supplementary attempt to run the H1.58 Python model tests
(`python3 -m unittest test_vest_phase_b`) did not finish inside the 5-minute
command limit; it was killed. It is not counted as a pass or a fail. The H1.58
round 32 journal reports 46 tests OK, but that was not re-verified here.

---

## 4. Capability inventory and license matrix

No upstream repository was cloned. No candidate was installed permanently. A
repository is not integrated because it is cloned; none is integrated here.

Legend: **Present?** = code or assets in this repository. **Installed?** = a
runtime available now. **Runs here?** = a real command could execute now.
**CPU/GPU** = CPU path possible / GPU required. **LÉLU path** = a working
callable adapter today. **Decision** = INTEGRATE, ADAPTER ONLY, DEFER or REJECT.

| # | Candidate | Present? | Installed? | Runs here? | CPU/GPU | LÉLU path | Duplicated? | Missing runtime/library | License and restrictions | Decision |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | FreeCAD | No | No | No | CPU yes / GPU no | No; external process planned for `FreeCADCmd` and TechDraw | OCCT kernel overlaps build123d; TechDraw is distinct | 731.8 MB Linux AppImage or distro package; Qt/OpenGL/X libs absent; no root | LGPL-2.1; external process; bundled third-party licenses | **DEFER** — heavy, kernel duplicated; revisit only for TechDraw/FCStd when a self-contained runtime is proven |
| 2 | OCCT | No | No | Not yet; OCP wheel exists | CPU yes / GPU no | No; planned Python worker through OCP/build123d | Single B-rep kernel shared by build123d, CadQuery and FreeCAD; must not add a second kernel | `cadquery-ocp` 67.2 MB cp312 manylinux_2_28 wheel plus numpy/deps | LGPL-2.1 with exception; OCP bindings Apache-2.0; dynamic linking or isolated process | **INTEGRATE** — one precision B-rep kernel |
| 3 | build123d | No | No | Not yet; wheel 0.6 MB plus OCP | CPU yes / GPU no | No; planned Python worker | Overlaps CadQuery and FreeCAD Part; chosen as primary | OCP, numpy, dependencies | Apache-2.0 | **INTEGRATE** — primary code-first parametric CAD API |
| 4 | CadQuery | No | No | Not yet; same OCP | CPU yes / GPU no | No; optional compatibility adapter | Duplicates build123d/OCP | OCP | Apache-2.0 | **ADAPTER ONLY** — no second CAD stack; add a shim only if existing CadQuery code needs it |
| 5 | Blender | Scripts only (`scripts/blender/*.py`); no binary | No | No | CPU yes (Cycles CPU) / GPU optional | No; external process only | Custom numpy rasteriser and three.js viewer overlap rendering; Blender adds modelling/render | Official Linux tarball (~350 MB) plus `libGL`, `libX11`, `libXxf86vm` etc., all absent; no root | GPL-3.0; external process, no linking; distribution review | **DEFER** — heavy and GPL; use the existing CPU renderer now; revisit for modelling/render when a self-contained runtime is proven |
| 6 | Manifold | No | No | Not yet; 1.6 MB wheel | CPU yes / GPU no | No; planned Python worker | Mesh booleans overlap trimesh/OCCT; robust triangle booleans are distinct | `manifold3d` wheel plus numpy | Apache-2.0 | **INTEGRATE** — lightweight robust triangle-mesh booleans |
| 7 | Trimesh | No repo use | No (temporary test install removed) | Import tested: 5.2.5 | CPU yes / GPU no | No adapter; import works | Open3D/PyMeshLab overlap; chosen as primary lightweight mesh utility | None beyond pinned wheel and numpy | MIT | **INTEGRATE** — primary mesh inspection, repair and measurement |
| 8 | Open3D | No | No | Not yet; 400.8 MB wheel; headless import unverified | CPU yes / GPU optional | No; planned worker | Trimesh/PyMeshLab overlap; point clouds and registration are distinct | 400.8 MB cp312 manylinux_2_35 wheel; visualiser needs GL/X; headless risk | MIT | **DEFER** — size and headless risk; add only for point clouds/registration |
| 9 | Assimp | No | No | No | CPU yes / GPU no | No; external CLI/binding | Duplicates format conversion already covered by trimesh/OCP/GLB writer | `pyassimp` is source-only; needs native `libassimp` and a build toolchain | BSD-3-Clause (modified) | **REJECT** — duplicate format support and no working install path |
| 10 | PyMeshLab | No | No | Not yet; 106.5 MB wheel | CPU yes / GPU optional | No; optional worker | Trimesh/manifold overlap; some filters are distinct | 106.5 MB cp312 manylinux_2_35 wheel; GPL review | GPL-3.0; isolate; deployment review | **DEFER** — GPL and size; use only if a required filter is missing |
| 11 | OpenCV | No | No | Not yet; 63.7 MB headless wheel | CPU yes / GPU optional (CUDA build not used) | No; planned Python worker | Complements Pillow/numpy; no duplicate | `opencv-python-headless` manylinux_2_28 wheel; no GUI libs needed for headless (verify) | Apache-2.0 | **INTEGRATE** — perception, contours, edges, calibration, visual comparison |
| 12 | SAM 2 | No | No | No | CPU possible but slow / GPU optional | No; isolated worker | OpenCV segmentation overlaps; SAM 2 is heavier | PyTorch CPU, `sam2` package, checkpoint (hundreds of MB to GB), RAM | Apache-2.0 code and checkpoints; demo fonts OFL; dependency and model-card terms | **DEFER** — heavy; classical OpenCV first |
| 13 | COLMAP | No | No | No | CPU SfM/MVS possible / GPU optional | No; external process | Meshroom duplicates photogrammetry; no multi-view inputs | Native binary plus Qt/OpenGL/system libs; build/apt blocked | BSD-3-Clause | **DEFER** — no multi-view data and no runtime; prove a CPU path later |
| 14 | AliceVision / Meshroom | No | No | No | CPU possible / GPU optional | No; external process | Duplicates COLMAP photogrammetry | Binaries plus Qt/system libs | MPL-2.0 plus bundled third-party licenses; verify | **REJECT** — duplicate photogrammetry; one photogrammetry path is enough |
| 15 | IfcOpenShell | No | No | Not yet; py312 manylinux wheel 54.9 MB exists | CPU yes / GPU no | No; planned Python worker | No existing BIM capability; distinct | Wheel plus dependencies; no IFC project yet | LGPL-2.1 for relevant libraries plus component licenses; verify wheel contents | **DEFER** — distinct but no BIM target in the first validation; add when an architecture/IFC project is chosen |
| 16 | Bonsai | No | No | No | CPU yes / GPU optional for viewport | No; Blender add-on | IfcOpenShell plus Blender; dependent | Blender and IfcOpenShell | GPL-3.0 | **DEFER** — depends on Blender; use the IfcOpenShell API first |
| 17 | LibreCAD | No | No | No | CPU yes / GPU no | No; optional external viewer/validator; core DXF via ezdxf | Existing SVG drawing generators and ezdxf overlap; GUI viewer is distinct | Qt binary plus system libs; no root | GPL-2.0; no linking | **ADAPTER ONLY** — do not bundle; generate DXF with ezdxf and use LibreCAD only as an optional external check |
| 18 | KiCad | No | No | No | CPU yes (`kicad-cli`) / GPU optional for 3D viewer | No; external `kicad-cli` adapter | No existing PCB/electronics; QElectroTech overlaps schematics only | KiCad 10.0.9 AppImage or distro packages plus wx/OpenGL libs; no root | GPL-3.0 plus third-party and library licenses; check redistribution | **DEFER** — true ERC/DRC/BOM/Gerber needs `kicad-cli`; not runnable now; build netlist validation first |
| 19 | QElectroTech | No | No | No | CPU yes / GPU no | No; external GUI/XML adapter | KiCad overlaps schematics; industrial/pneumatic diagrams are distinct | Qt binary plus system libs; no headless CLI proven | GPL-2.0-or-later | **DEFER** — no runtime; generate structured SVG/PDF/wiring documents first; optional `.qet` adapter later |
| 20 | drawio | No; Excalidraw, Mermaid and React Flow are present | No | No | CPU yes / GPU no | No; adapter can generate/read `.drawio` XML; render with existing Mermaid/Excalidraw/SVG | Mermaid/Excalidraw/React Flow overlap; drawio is supplementary | Desktop Electron app and a display; not needed for XML | Source Apache-2.0; desktop app terms; separately licensed assets | **ADAPTER ONLY** — XML import/export only; do not install Electron |

### 4.1 Decision counts

| Decision | Count | Candidates |
| --- | --- | --- |
| **INTEGRATE** | **5** | OCCT, build123d, Manifold, Trimesh, OpenCV |
| **ADAPTER ONLY** | **3** | CadQuery, LibreCAD, drawio |
| **DEFER** | **10** | FreeCAD, Blender, Open3D, PyMeshLab, SAM 2, COLMAP, IfcOpenShell, Bonsai, KiCad, QElectroTech |
| **REJECT** | **2** | Assimp, AliceVision/Meshroom |
| **Total** | **20** | |

Every decision is CPU-first. No paid API is required. No NVIDIA GPU is required.
GPU is optional only where the table says so, and no GPU path is claimed to work
because no GPU exists here.

### 4.2 Upstream facts checked on 2026-12-15

- FreeCAD **26.3** was released 2026-12-03; the Linux x86_64 AppImage is 731.8 MB.
  `FreeCADCmd` is the headless executable; TechDraw has a Python API. Source:
  <https://www.freecad.org/downloads.php>, <https://wiki.freecad.org/Headless_FreeCAD>,
  <https://wiki.freecad.org/TechDraw_Workbench>.
- KiCad **10.0.9** was released 2026-12-12. `kicad-cli` has `sch`, `pcb`, `fp`,
  `sym`, `jobset` and `version` subcommands for ERC, DRC, BOM, Gerber, drill and
  PDF export. Source: <https://www.kicad.org/blog/2026/12/KiCad-10.0.9-Release>,
  <https://docs.kicad.org/master/en/cli/cli.html>.
- QElectroTech stable is **0.100** (2026-01-25); development is 0.200.1-dev on
  Qt6/KF6. Source: <https://qelectrotech.org/download.php>.
- SAM 2 code, checkpoints and training code are Apache-2.0; the demo bundles
  Inter and Noto Color Emoji under the SIL Open Font License. Source:
  <https://github.com/facebookresearch/sam2>.
- drawio source is Apache-2.0; the published applications have separate terms
  and separately licensed assets. Source: <https://www.drawio.com/trust/terms-of-use>.
- PyPI wheel probe (real output in `evidence/05-pypi-wheels.txt`) found Linux
  x86_64 wheels for Python 3.12 for numpy 2.5.5, pillow 13.0.0,
  opencv-python-headless 5.1.0.95, open3d 0.20.0, cadquery-ocp 8.0.1.1.0,
  manifold3d 4.0.0, ifcopenshell 0.9.0.post1, shapely 2.2.0, ezdxf 1.4.5 and
  pymeshlab 2025.7.post1. build123d 0.14.0, cadquery 2.8.0, trimesh 5.2.5,
  reportlab 5.1.3 and svgwrite 1.4.3 are pure-Python wheels. `pyassimp` has only
  a source distribution.

These are upstream facts and wheel availability. They are **not** proof that the
tool runs in this environment. Only trimesh, numpy and Pillow were imported here,
and they were removed after the test.

---

## 5. Gap list and plan

### 5.1 Capabilities with no working free tool here

1. **No CAD kernel.** No OCCT, build123d, CadQuery or FreeCAD. There is no B-rep,
   no constraints, no booleans, no STEP/IGES import or export, no parametric
   feature history.
2. **No mesh engineering library.** No trimesh, manifold3d, Open3D or PyMeshLab
   installed. The H1.58 pipeline is a custom triangle-soup generator, not a mesh
   validation or repair system.
3. **No perception library.** No OpenCV, no Pillow, no numpy in the baseline.
   The H1.58 mask pipeline needs numpy and Pillow; both install into user space,
   but nothing is pinned or registered.
4. **No native engineering applications.** No FreeCAD, Blender, KiCad,
   LibreCAD, QElectroTech, COLMAP or OpenSCAD binary. No root, no apt package
   lists, no `libGL`/`libX11`/`libEGL`/`libglib`.
5. **No electrical or PCB engine.** No `kicad-cli`, no QElectroTech. There is no
   ERC, DRC, netlist, BOM, Gerber or wiring validation.
6. **No BIM/IFC engine.** No IfcOpenShell, no Bonsai.
7. **No DXF/IFC/native CAD file support.** Existing drawings are SVG generated
   from specification numbers, not from a 3D model. There is no DXF writer, no
   STEP/IGES reader, no `.FCStd`, `.kicad_sch`, `.kicad_pcb`, `.qet` or `.ifc`
   support.
8. **No shared engineering workspace.** No per-project geometry store, no
   revision history for models, no capability registry for physical tools, no
   observation/validation event pipeline, no cross-session engineering state.
9. **No GPU.** All work must be CPU-only. Heavy perception, photogrammetry and
   path tracing are not viable now.
10. **No verified JavaScript baseline.** `node_modules` is absent; the full test
    suite and typecheck were not run. The expected 15 failures and 9 typecheck
    errors are unconfirmed.

### 5.2 What each phase will need

| Phase | Needs |
| --- | --- |
| **1. Audit** | Done in this file. Real commands, no integration claims. |
| **2. Foundational tool integration** | A pinned user-space Python runtime; OCP/build123d, trimesh, manifold3d, numpy/scipy/Pillow, OpenCV headless, shapely, ezdxf, reportlab/svgwrite; a JSON worker protocol; lazy loading; CPU fallback; capability health tests; no root. Native binaries stay deferred until a self-contained path is proven. |
| **3. Universal workspace** | Shared `engineering/` code; `.lelu-engineering/` runtime state; capability registry; per-project isolation; persistent project manifests; revision/checkpoint store; integration with existing project routing and tool dispatch; no new database server. |
| **4. Continuous observation** | Operation-level hooks before and after every edit; preview renders from the existing CPU rasteriser plus OpenCV/Pillow; geometry metrics (manifold, components, volume, dimensions, silhouette/IoU, intersections); defect rules; bounded correction; rollback; dashboard data. No GPU. |
| **5. Engineering documentation** | Dimensioned drawings from real model dimensions; orthographic projections and sections; DXF/SVG/PDF; BOM; structured netlists with connection/ID/BOM checks; editable sources plus STEP/STL/3MF/OBJ/GLB/PLY/IFC exports where the engine supports them. KiCad/QElectroTech/FreeCAD adapters only when their runtime is proven. |
| **6. Vest benchmark** | H1.58 assets at `76e5ba55` and the round 32 head; reference mask and scale (624 × 825 px, 0.765 mm/px, 195,970 gel pixels, 18 bays, 10 large bays, 173 reported loose ends); strand topology; endpoint classification; intentional openings; volumetric strands; thickness/curvature; editable model; continuous inspection; assumption ledger. A single front photo cannot prove back or hidden geometry; inferred geometry must be marked, never presented as measurement. |
| **7. Generalisation** | One mechanical/product project and one architectural, electrical or industrial schematic project; the same workspace and tools; project isolation; session recovery; cross-project reuse without copying project data. |

### 5.3 First three concrete things Phase 2 must build

1. **Pinned engineering runtime and capability registry.**
   Create `engineering/runtime/requirements-engineering.txt` with exact versions
   and hashes, an idempotent bootstrap that installs into user space (or a
   dedicated venv under `.lelu-engineering/`), and `engineering/capabilities/registry.json`.
   Register name, version, license, operations, runtime, input/output formats,
   CPU/GPU needs, install status, health status and test status. Health tests must
   import and execute each engine, not just import it. First set: OCP/build123d,
   trimesh, manifold3d, numpy, scipy, Pillow, OpenCV headless, shapely, ezdxf,
   reportlab, svgwrite. Record real versions and licenses from the installed
   environment.

2. **CAD and mesh worker adapters.**
   Build a subprocess worker with a JSON request/response protocol, timeouts and
   lazy loading. The CAD worker uses build123d/OCP to create a parametric solid,
   apply a boolean, measure volume/bounding box/mass properties, check B-rep
   validity, and export STEP, STL, 3MF and GLB, then read the STEP back and
   compare. The mesh worker uses trimesh/manifold3d to check watertightness,
   non-manifold edges, connected components, volume, self-intersections and
   duplicate faces, and to repair or boolean a mesh. Both must run on CPU and
   report failure honestly.

3. **Perception and documentation workers.**
   Build an OpenCV/Pillow/NumPy worker for masks, contours, edges, calibration,
   overlay and image difference; and a drawing/schematic worker that writes DXF
   with ezdxf, SVG with svgwrite and PDF with reportlab from real model
   dimensions, plus a structured netlist with connection, component-ID, terminal
   and BOM checks. The first test part and the first netlist must be generated,
   re-read and validated, not only written.

### 5.4 Proposed shared workspace and per-project layout

This is a proposal for the owner to check before code is written. It does not
exist yet.

```
engineering/                                  tracked, shared code for every project
  README.md
  runtime/
    requirements-engineering.txt              pinned versions + hashes
    bootstrap.py                              idempotent install + verify
  capabilities/
    registry.json                             tool metadata and status
    health.py                                 real probes, not import-only
  workers/
    cad_worker.py                             build123d/OCP, JSON in/out
    mesh_worker.py                            trimesh/manifold3d
    vision_worker.py                          OpenCV/Pillow/NumPy
    draw_worker.py                            ezdxf/SVG/PDF/netlist
    render_worker.py                          wraps the CPU rasteriser
  adapters/                                   external-process only
    blender/ freecad/ kicad/ qelectrotech/ librecad/ drawio/
  knowledge/                                  templates, rules, reusable operations
  schemas/                                    project, artifact, observation, validation

.lelu-engineering/                            runtime state, gitignored, never committed
  shared/
    tools/<tool>/<version>/                   optional binaries/AppImages
    registry/state.json                       installed versions, health timestamps
    cache/                                    transient previews, bounded size
    locks/
  projects/<project-id>/                      isolated project data
    project.json                              id, name, discipline, created, permissions
    references/                               originals + hashes + provenance
    specs/                                    product, building or electrical specs
    constraints/                              constraint sets + assumption ledger
    models/
      revisions/<rev>/                        immutable snapshot + manifest hash
    geometry/                                 intermediate B-rep, mesh, measurements
    drawings/                                 DXF, SVG, PDF, part and assembly sheets
    schematics/                               netlists, .kicad_sch/.qet/.drawio XML, exports
    measurements/                             value, unit, basis, confidence
    validation/                               one record per operation and checkpoint
    observations/                             previews, overlays, diffs, metrics
    exports/                                  STEP, IGES, STL, 3MF, OBJ, GLB, PLY, IFC
    notes/                                    decisions, failures, corrections
    checkpoints/                              state snapshots + rollback index
    history.jsonl                             append-only operation and validation log
  logs/                                       worker logs
```

**Isolation rules**

- Every operation receives one `projectId`. Workers resolve the project root from
  the registry and reject any path that is not inside that root after
  `realpath` resolution. Symlinks that escape the root are refused.
- Shared code is read-only. Shared knowledge and templates are read-only unless
  an explicit promotion operation copies a reviewed, redacted item into
  `engineering/knowledge/`.
- No project can read another project's `references/`, `models/`, `drawings/`,
  `schematics/`, `measurements/`, `validation/` or `notes/`.
- Shared caches are keyed by content hash and never contain project-private
  source data.
- The existing `.lelu-sandbox/` (source-code copies) stays separate. H1.59 uses
  `.lelu-engineering/` so the two systems cannot overwrite each other.

**Persistence rules**

- The filesystem is the source of truth. `project.json`, `history.jsonl`,
  `models/revisions/` and `checkpoints/` are enough to resume a project in a new
  session.
- Every artifact records its source spec, dimensions, revision, tool version and
  validation record. A flat image is never the only deliverable when an editable
  model or source project is required.
- Installed tools are re-creatable from the pinned manifest. A checkpoint restore
  may drop a venv or cache; the bootstrap reinstalls the same versions and the
  project state remains.
- Previews and intermediate meshes are bounded and pruned by policy. The 4 GiB
  checkpoint budget is respected; large raw captures stay out of the workspace.
- The journal and playbooks under `leluverse/self/` remain the human-readable
  record of what changed and how to repeat it.

### 5.5 What blocks Phase 2

1. **No system package installation.** Native FreeCAD, Blender, KiCad,
   LibreCAD, QElectroTech and COLMAP cannot be installed with apt. Only
   self-contained AppImages/extracted binaries or user-space wheels can work.
   No `libGL`, `libX11`, `libEGL` or `libglib` is present, so GUI and some
   headless native paths may fail even after download. Phase 2 must prove one
   self-contained path before promising any native tool.
2. **No GPU.** CPU-only is mandatory. Heavy perception, photogrammetry and path
   tracing stay deferred.
3. **No verified JavaScript baseline.** `node_modules` is absent. The owner must
   approve the disk cost of installing it from the lockfile, or accept that the
   test/typecheck baseline remains unverified. This does not block the Python
   Phase 2 runtime, but it blocks a regression claim.
4. **Disk budget.** 28 GB is free on `/workspace`, but the checkout is 5.5 GB and
   the heavy candidates are 100–730 MB each. Install only the five INTEGRATE
   tools first; do not install Open3D, PyMeshLab, SAM 2, COLMAP, Blender or
   FreeCAD until a concrete need and a working runtime path exist.
5. **No electrical/BIM engine.** Phase 2 can build structured netlists and
   DXF/SVG/PDF validation, but true KiCad/QElectroTech/IFC integration waits for
   a runnable native path.
6. **Single-view vest reference.** Hidden geometry cannot be measured from one
   front photo. Phase 6 must keep an assumption ledger and mark inferred
   geometry; it must not invent unseen physical geometry.

---

## 6. Evidence

All files are under `docs/missions/h1-59/evidence/`:

| File | Contents |
| --- | --- |
| `01-space-and-baseline.txt` | `df -h`, `du -sh`, Git status and HEAD |
| `02-environment.txt` | OS, CPU, RAM, GPU, runtimes, binaries, libraries, `node_modules` |
| `03-install-test.txt` | `id`, `sudo`, apt failures, PEP 668 refusal, successful user-space install and import |
| `04-git-preflight.txt` | branch, HEAD, `76e5ba55`, anchor, remote refs, last 10 commits, graph |
| `05-pypi-wheels.txt` | real PyPI probe for Linux x86_64 / Python 3.12 wheels |
| `06-repo-inventory.txt` | package scripts, dependencies, test count, engineering dirs, H1.58 models and viewer |
| `07-test-baseline.txt` | why the JS suite and typecheck did not run; stale `.g_*` evidence; supplementary H1.58 test attempt |

**Local commit:** one commit on `mission/h1-59-universal-visual-engineering`.
No push. The final report gives the commit hash and the clean-tree check.

---

## 7. Phase 1 conclusion

The repository has a real source-code engineering workspace and a real
specification/drawing layer, but it has **no physical engineering engine**. The
H1.58 vest is built by a custom triangle-soup generator and a CPU rasteriser, not
by CAD, mesh or perception libraries. The environment can install Python wheels
into user space, but it cannot install system packages or native applications,
and it has no GPU.

The first honest Phase 2 step is therefore not "clone FreeCAD". It is a pinned,
CPU-only Python engineering runtime with a capability registry and real health
tests, then CAD/mesh workers, then perception and documentation workers. Native
applications stay deferred until a self-contained runtime is proven.
