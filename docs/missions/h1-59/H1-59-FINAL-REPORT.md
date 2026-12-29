# H1.59 — Universal Visual Engineering Environment — Final Report (Mission Section 15)

Date: 2026-12-17 (UTC). Branch: `mission/h1-59-universal-visual-engineering`.
Scope: final section 15 report. No feature was added and no accepted D60, D61, D62 or Phase 7
evidence was changed. Every number below is read from a committed file, git, or the current
test run recorded in section 13.

---

## 1. Starting branch and full starting SHA

Read from git and `docs/missions/h1-59/evidence/04-git-preflight.txt` and
`01-space-and-baseline.txt`:

- Starting branch: `freebuff/a0245b95165046188a5a5333`.
- Full starting SHA: `a79b5da386acd4d73d5861354e2c4bfcb96db42f`.
- The same commit was also the remote `refs/heads/integration/m16-3-wp05-reconciliation` at
  audit time.
- An earlier chat created `mission/h1-59-universal-visual-engineering` from this commit before
  this conversation started. Phase 1 evidence records `git checkout -b
  mission/h1-59-universal-visual-engineering a79b5da386acd4d73d5861354e2c4bfcb96db42f`;
  at Phase 1 HEAD was already the mission branch at `a79b5da386acd4d73d5861354e2c4bfcb96db42f`.
- First H1.59 commit: `7177d648136af8ebda018f3692acf4fa1a2a9abb` — "Audit the H1.59 engineering
  baseline before any tool integration" — parent `a79b5da386acd4d73d5861354e2c4bfcb96db42f`.
- From `7177d648136af8ebda018f3692acf4fa1a2a9abb^` to the accepted Phase 7 head
  `28bbc03ac04e3d611b9b0786cf351490072933c3`, git shows 81 commits that touch
  `docs/missions/h1-59`.

---

## 2. Final branch name and full SHA

- Final branch: `mission/h1-59-universal-visual-engineering`.
- Accepted Phase 7 head, already pushed ordinarily (fast-forward `07c4679b..28bbc03a`):
  `28bbc03ac04e3d611b9b0786cf351490072933c3`.
- This report is committed as the direct child of `28bbc03ac04e3d611b9b0786cf351490072933c3`.
  The exact final branch SHA after this report's ordinary push is reported in the chat reply,
  because a file cannot contain its own commit hash. `git rev-parse HEAD` on the branch is the
  final SHA.

---

## 3. Repo audit: present, added, rejected, deferred

**Present before H1.59 (measured in Phase 1):** TypeScript app in `src/`, tests in `tests/`,
H1.58 assets in `docs/missions/h1-58/` (27 Python model scripts, `vest.glb` 11 MB,
`pendant.glb` 1.4 MB, reference masks and view images), existing engineering modules in
`src/core/engineering/` and `src/core/projects/flagship/`. No Python requirements file, no
`node_modules`, no CAD kernel, no native engineering app, no GPU, no display, no root/apt.

**Added by H1.59:**
- `engineering/runtime/` — pinned Python runtime manifest (`requirements-engineering.txt`),
  `bootstrap.py` with hash-checked wheels and self-contained `.deb` sysroot for libGL/libX11.
- `engineering/workers/` — five headless JSON-in/JSON-out workers: `cad_worker.py`,
  `mesh_worker.py`, `vision_worker.py`, `draw_worker.py`, `render_worker.py`.
- `engineering/service/` — `workspace.py` (projects, locks, state hash, checkpoints, resume,
  history, registry gate), `observe.py` (records, pictures, checks, rollback),
  `supervisor.py` (warm CAD), `cli.py`, `seed_projects.py`.
- `engineering/bin/lelu-eng`, `engineering/capabilities/` (`probe.py`, `bench.py`,
  `registry.json` with 12 tool entries, 10 deferred, 2 rejected), `engineering/tests/`
  (`test_workers.py`, `test_observe.py`, `test_workspace.py`), `engineering/proofs/`
  (cut proof and Phase 7 proofs), `docs/missions/h1-59/` reports and evidence,
  `leluverse/self/journal/` journals.
- Project runtime under `.lelu-engineering/` (gitignored): shared venv/sysroot/registry and
  per-project folders including `h1-58-vest`, `eeg-sensor-pendant`, `h1-59-phase7-bracket`.

**Integrated tool set (current `engineering/capabilities/registry.json`,
generated `2026-12-17T07:00:01+00:00`, sha256
`461ded9536ada94672771022e9a1897c614b0ae99218ce22a108f8ff277918e1`):**
- build123d 0.14.0 on cadquery-ocp-novtk 8.0.1.1.0 (OCCT) — CAD worker.
- trimesh 5.2.5 + manifold3d 4.0.0 — mesh worker.
- opencv-python-headless 5.1.0.95 — vision worker (plus numpy/pillow/shapely).
- ezdxf 1.4.5, svgwrite 1.4.3, reportlab 5.1.3 — draw worker.
- Headless renderer 5.2.5 (trimesh + numpy z-buffer + ezdxf/pillow/pypdfium2/svglib) —
  render worker; ADR/evidence: Phase 3.
All five workers show `healthy: true` and registry tests `pass/OK`.

**Rejected or not integrated because native apps could not run here:** FreeCAD, Blender and
KiCad were not integrated: no root/apt, no Qt/OpenGL/X display stack at start, no proven
self-contained headless runtime. Phase 1 records FreeCAD, Blender, KiCad, QElectroTech as
**DEFER** (10 deferred tools total: FreeCAD, Blender, Open3D, PyMeshLab, SAM 2, COLMAP,
IfcOpenShell, Bonsai, KiCad, QElectroTech). Registry **REJECT** (2): Assimp (source-only
binding, needs native libassimp) and AliceVision/Meshroom (duplicate photogrammetry, no
runtime). CadQuery is ADAPTER ONLY (not installed; no second CAD stack). LibreCAD/drawio are
ADAPTER ONLY/external only (not installed). The OCCT wheel initially failed on
`libGL.so.1`/`libX11.so.6`; solved with the 3.2 MB self-contained sysroot, not root/apt.

**Deferred inside the mission:** one-piece moulded vest route (old 43-bead flat union), metal
hardware rings on the gel, EEG pendant acceptance, true KiCad schematic/PCB, native
FreeCAD/Blender paths.

---

## 4. License and dependency inventory

From `engineering/capabilities/registry.json` (installed metadata; versions match installed
distributions) and `engineering/runtime/requirements-engineering.txt`.

| Tool / library | Version | License recorded in registry | Source / note |
|---|---|---|---|
| build123d | 0.14.0 | Apache-2.0 | metadata License |
| cadquery-ocp-novtk | 8.0.1.1.0 | Apache-2.0 | wheel metadata; OCCT kernel inside is LGPL-2.1 with OCCT exception; redistribution terms need review |
| trimesh | 5.2.5 | MIT License | metadata classifier |
| manifold3d | 4.0.0 | Apache Software License | metadata classifier |
| opencv-python-headless | 5.1.0.95 | Apache 2.0 | metadata License |
| ezdxf | 1.4.5 | MIT License | metadata classifier |
| svgwrite | 1.4.3 | MIT License | metadata License |
| reportlab | 5.1.3 | BSD license | metadata License |
| numpy | 2.5.5 | BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0 | metadata License-Expression |
| pillow | 13.0.0 | MIT-CMU | metadata License-Expression |
| renderer (headless) | 5.2.5 | MIT License | trimesh renderer metadata classifier; uses numpy, ezdxf, pillow, OpenCV, svglib, pypdfium2 |
| shapely | 2.2.0 | BSD-3-Clause | metadata License-Expression |

**Dependency inventory.** The committed requirements file currently has **63**
`name==version` pins with sha256 hashes (Phase 2 reported 56 at that time; later renderer
dependencies were added). Direct pinned Python tools include build123d, cadquery-ocp-novtk,
trimesh, manifold3d, opencv-python-headless, ezdxf, svgwrite, reportlab, numpy, pillow and
shapely, plus renderer support (`svglib`, `pypdfium2`, and deps `lxml`, `cssselect2`,
`tinycss2`, `webencodings`, `rtree`). All 63 pinned versions:

```
anytree 2.13.0; asttokens 3.0.2; bd_materials 0.2.6; build123d 0.14.0;
cadquery-ocp-novtk 8.0.1.1.0; cadquery-ocp-proxy 8.0.1.1.0; certifi 2026.11.20;
charset-normalizer 3.5.3; dataclasses-json 0.6.7; Deprecated 3.0.1; executing 2.3.0;
ezdxf 1.4.5; fonttools 4.69.1; idna 3.22; ipython 9.19.1; ipython_pygments_lexers 1.2.0;
jedi 0.20.2; lib3mf 2.5.0; manifold3d 4.0.0; marshmallow 3.26.2;
matplotlib-inline 0.2.2; mypy_extensions 1.2.0; numpy 2.5.5; ocp_gordon 0.3.1;
ocpsvg 0.7.0; opencv-python-headless 5.1.0.95; packaging 26.4; parso 0.8.8;
pexpect 4.9.0; pillow 13.0.0; platformdirs 4.15.1; prompt_toolkit 3.0.53;
psutil 7.2.2; ptyprocess 0.7.0; pure_eval 0.2.4; pygltflib 1.16.5; Pygments 2.21.0;
pyparsing 3.3.3; reportlab 5.1.3; requests 2.34.2; scipy 1.18.1; shapely 2.2.0;
stack-data 0.6.3; svgelements 1.9.6; svgpathtools 1.8.0; svgwrite 1.4.3;
threejs-materials 1.2.5; traitlets 5.16.1; trianglesolver 1.2; trimesh 5.2.5;
typing-inspect 0.9.0; typing_extensions 4.16.0; urllib3 2.8.1; wcwidth 0.9.6;
webcolors 24.8.0; wrapt 2.5.2; cssselect2 0.10.1; lxml 6.2.1; pypdfium2 5.15.2;
svglib 2.5.0; tinycss2 1.5.1; webencodings 0.6.1; rtree 1.4.1
```

**Dependency/system note:** runtime needs Python 3.12.3 and 10 hash-checked Ubuntu 24.04
`.deb` libraries (3.2 MB) unpacked into `.lelu-engineering/shared/sysroot` for `libGL`,
`libX11`, `libEGL` and dependencies. Licenses of the transitive Python packages are not each
recorded in the registry; only the integrated tool rows above have recorded license values.

---

## 5. New integrations, proof tests, and CPU fallback

Run by `engineering/tests/test_workers.py` (19 tests, all pass, 17 s in Phase 2) and live
registry health probes (`registry.json` all `health_status: ok`, `test_status: pass`):

| Integration | Proof test(s) | Live health probe | CPU fallback |
|---|---|---|---|
| build123d / OCCT (`cad`) | `test_health_makes_a_real_solid`, `test_part_roundtrip_measures_from_the_exported_file`, `test_bad_parameters_are_refused`; Phase 7 bracket proof | 10 mm cube, valid, 1000.0 mm³, 11 sysroot libs loaded, 0 failed | Pure CPU B-rep; no GPU, no display; OCCT loads sysroot libs via `ctypes.CDLL`; warm supervisor keeps one process |
| trimesh + manifold3d (`mesh`) | `test_health_cube_is_watertight`, `test_boolean_is_a_real_watertight_difference` | 10 mm cube: 12 tris, 8 verts, 1000 mm³, watertight/manifold true | CPU only; manifold booleans in process |
| OpenCV headless (`vision`) | `test_health_finds_a_known_circle`, `test_contour_measures_in_millimetres`, `test_difference_reports_changed_pixels` | circle r=60 px: measured 11,120 px² vs expected 11,309.734 px² | `opencv-python-headless` wheel, no GUI/X |
| ezdxf + svgwrite + reportlab (`draw`) | `test_health_writes_and_reads_a_dxf`, `test_drawing_dimensions_match_the_model`, `test_wrong_scale_is_refused`, `test_wrong_dimension_is_refused`; Phase 7 schematic checks | 100×50 mm DXF reads back 4 dimensions, `$INSUNITS=4` | CPU only |
| Renderer headless (`render`) | Phase 3 picture checks (`bracket-front/3q`, `dxf_png`, PDF, SVG), Phase 7 four pictures, and registry health probe | 10 mm cube front at 0.5 mm/px, painted 400 pixels, 112×112 px | numpy z-buffer projection, no GPU; PNG via pillow; SVG/PDF raster via svglib/pypdfium2 |
| Electronic schematic (`draw schematic`, Phase 7) | Phase 7 own check: 6 components, 4 nets, 12 pins, all 8 checks true; netlist + SVG + PNG | registry draw operations include `schematic` | CPU only |

Failure paths tested: missing engine (shadowed import → `engine_missing`, exit 2), unknown
operation, path escape (`path_escape`), bad project id (`bad_project_id`), check failures.
`engineering/tests/test_observe.py` adds 14 tests and `test_workspace.py` 21 tests (54 total).

---

## 6. Workspace architecture

Code: `engineering/service/workspace.py`, `cli.py`, `supervisor.py`, `observe.py`;
wrapper `engineering/bin/lelu-eng`; runtime root `.lelu-engineering/`.

- **Per-project isolation.** Each project is a safe segment id under
  `.lelu-engineering/projects/<id>/` with `references/`, `specs/`, `constraints/`,
  `models/`, `geometry/`, `drawings/`, `schematics/`, `measurements/`, `validation/`,
  `observations/`, `exports/`, `notes/`, `checkpoints/`, `project.json`, `history.jsonl`.
  Every project path write/read goes through `project_path()`; after `realpath` it must stay
  inside that project root. `bad_project_id` and `path_escape` return exit 2. Every call takes
  an exclusive project lock; history and validation are per project. Phase 7 proof: new project
  has 0 Python files; path escape to `../h1-58-vest/exports/vest-assembly-d61.stl` exit 2
  `path_escape`; `project show --project ../h1-58-vest` exit 2 `bad_project_id`.
- **Shared workers.** One shared codebase and one shared venv/sysroot/registry serve every
  project. Phase 7 new project reused the same cad, mesh, draw and render workers for 41
  capability calls, all with registry checks. Warm CAD (`supervisor.py`) is a single process
  over a UNIX socket at `.lelu-engineering/shared/registry/cad.sock` with health/status, idle
  timeout and clean restart.
- **Registry gate.** `engineering/capabilities/registry.json` is generated by `probe.py` from
  installed versions/licenses, worker `--list`/`--health`, and the real test suite. The
  workspace refuses an unhealthy/missing tool with a clear error before running. Current
  probe log: two full suite passes OK; health cad/mesh/vision/draw/render all ok.
- **Persistent state.** Filesystem is truth: `project.json`, `history.jsonl`,
  `models/revisions/`, and content-addressed `checkpoints/` (`checkpoints/blobs/<sha256>` plus
  manifests with state hash). `checkpoint`, `resume`, `rollback`, and state hashes are tested
  in `test_workspace.py` (including checkpoint/resume in a fresh process, resume after killed
  process, lock release after process death, concurrent writes). Phase 7 persistence proof:
  clean build state hash `9b7e4d31680a62b1c8ad36c47b7ee863a5d21f3477063321e6c205c2db8b55c8`
  (44 files) equals killed+resumed hash; killed during `cad make_part` (pid 20667, SIGKILL
  process group, return code −9), resume `start` matched manifest
  `4784b8303ec670557fc2f0a4fc02fee0c47567ed74b547b61b635fba70a8830b`; all 44 file hashes
  identical, `differences: []`.

---

## 7. Observation architecture

Code: `engineering/service/observe.py`; records in each project's `validation/<op-id>/`.

- **Measured per operation.** `validation.json` records `input_hashes` (sha256 of sorted params
  and existing input files), `tool` and `tool_version`, measured numbers, per-check results
  (`name`, `measured`, `limit`, `ok`/null plus `reason`), output existence, pictures, verdict
  `PASS` / `FAIL` / `UNKNOWN` (UNKNOWN if any check cannot be measured; never silently PASS),
  failed check reasons, revision. `operation_ok` fails a refused/failed worker call. History
  and a regenerated `validation/report.md` list revisions, state hash, last 15 failed
  operations, picture index and latest key numbers.
- **Pictures.** Mesh/geometry calls auto-render `front` and `3q` plus `diff-vs-previous.png`
  when a previous revision exists; files live under `observations/`/validation. Drawing and
  rendering outputs produce PNG/PDF/SVG checks. Phase 4 measured auto-render at 21.9 s for the
  vest; `mesh inspect` with renders and record 25.5 s. Phase 7 excluded timestamped `obs-*`
  scratch previews from `state_hash()` so preview timestamps do not break deterministic
  checkpoints/resume equality; artifact/history/checkpoint state remains hashed.
- **Defect detection.** `mesh defects` checks watertight, boundary edges, non-manifold edges,
  components, zero-area triangles, self-intersections, thin wall, small feature and small
  holes, each against a limit. `mesh ragged_edge` (teeth detector) fits a polynomial to a view
  boundary and reports max/RMS deviation and reversals. `mesh compare`, `silhouette`, and
  `revision_diff` measure geometry drift and IoU. Capped checks return UNKNOWN with a reason:
  on the 140,918-triangle old vest, self-intersections (cap 2,000 faces) and thin-wall
  (cap 50,000 faces) are UNKNOWN.
- **Refusal.** `mesh export_gate` checks watertight, single/expected component count, zero
  boundary edges, zero non-manifold edges, winding, volume, zero-area triangles and optional
  teeth spans; on failure it refuses with exit 2 and a concrete reason line, and writes no
  accepted export. D62 added optional `expect_components` (default 1); per-component checks
  when >1.
- **Rollback.** `lelu-eng rollback --project <id> [--to <rev>]` restores the last PASS revision
  (or named revision), removes files not in that revision, writes `validation/rollback-*/
  rollback.json` with reason, target/before/after hashes and before/after pictures, and
  regenerates the report. Phase 4 proof: clean rev-1 hash
  `30ffad27c82e00198935a7ce56367f580d1afca352d6d9537c1ae8b4616ef677`; broken edit (40 faces
  removed) rev-2 hash `67e10219479229ba16122462d8fe10c1693ccbd0bf85efc95db398c8f5a7f04e`;
  rollback restored rev-1 hash exactly (`restored: true` in `phase-4/rollback.json`).

---

## 8. Screenshots (committed pictures and sha256)

Every committed PNG under `docs/missions/h1-59/evidence/` is listed below: **369** files,
grouped by phase and accepted benchmark. H1.58 legacy reference/view PNGs (223 files under
`docs/missions/h1-58/`) are pre-mission inputs and not listed here. Hashes were computed from
the files in git at `28bbc03ac04e3d611b9b0786cf351490072933c3` (matching Phase 7 manifest and
D62 report where they overlap).

**Rejected / superseded attempt pictures:** Phase 5C steps 4-6 prototypes (6 pictures) and
Phase 8 development attempts D8A-D59 (301 pictures) are **not accepted deliverables**. They
include D4/D4full pictures of the rejected full-vest attempt (reference checkers found torn
opening edges, missing back beads; finished solid gate refused and teeth branch failed), and
intermediate beads/rins/panel experiments; all are kept as history only. Phase 3/4
`vest-round33-*`, `obs-vest-*`, `rollback-before.png`, etc. show the old broken or deliberately
broken test model, not accepted geometry. The first broken SVG font render is not kept as a
file (described in `PHASE-4-OBSERVATION.md`); `phase-3/bracket-svg.png` is the fixed
re-render. Accepted pictures: D60 (step8d60/pics), D61 (step8d61/pics), D62 (step8d62/pics),
and Phase 7 (phase7/pictures); D60 also includes two `ref/` reference crops.

### Phase 2 vision evidence — 2 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/10-vision/vest-mask-mask.png` | `d51b72bf8374d1bdd2659d303cc28a5c125a9b1001207a8a7d61cf557447b238` |
| 2 | `docs/missions/h1-59/evidence/10-vision/vest-mask-overlay.png` | `42a1b4fbb8560a4b7476cbe944fc20215c66b75b6e91fce76a2d4bd241515031` |

### Phase 3 renderer and workspace — 10 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/phase-3/bracket-3q.png` | `d51a826c01860fc30b9f0a93104868c6fc609acff6e008697e21b99376003ae4` |
| 2 | `docs/missions/h1-59/evidence/phase-3/bracket-dxf.png` | `a7fa4126600a2cce0f16a22fc41f0392287fc17248ca874b1b9bc1a7f9d4a22d` |
| 3 | `docs/missions/h1-59/evidence/phase-3/bracket-front.png` | `6979027666d5bf48fc1ce6ac8def8b787cd48f5e2b588211a103cef2ff5cae05` |
| 4 | `docs/missions/h1-59/evidence/phase-3/bracket-pdf.png` | `0fbed3113516b6e02d0cdacbcfc871baad6059c89e08465e8eabcaee65bbe1db` |
| 5 | `docs/missions/h1-59/evidence/phase-3/bracket-svg.png` | `a0965d56d89b356016c83f4d752a8da882e2d3f681836c20f4468ca395411c1e` |
| 6 | `docs/missions/h1-59/evidence/phase-3/plate-3q.png` | `4ac5e8bdabf22172112f355d93a6cd8e3910e63ab18612b0263e9d9257ca2736` |
| 7 | `docs/missions/h1-59/evidence/phase-3/plate-top.png` | `bab48fcc575b3037c6d37f94cf74d314e9f034d3180e94286a9038416b160cc7` |
| 8 | `docs/missions/h1-59/evidence/phase-3/vest-round33-3q.png` | `3934664d3d83d93d3e9ff5e65d8db9ff9083908844bd40d22e08cbe78d0217e7` |
| 9 | `docs/missions/h1-59/evidence/phase-3/vest-round33-front.png` | `66eab635a2c3b6665077952c0e3bc91dd2527fbe8d25f8f48ded732223abc9bb` |
| 10 | `docs/missions/h1-59/evidence/phase-3/vision-overlay.png` | `42a1b4fbb8560a4b7476cbe944fc20215c66b75b6e91fce76a2d4bd241515031` |

### Phase 4 observation — 9 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/phase-4/cylinder-top-edge.png` | `195298660f6669a7b3c9bb212a80f6bc8ba271b66b29a539c5be633731e2ad49` |
| 2 | `docs/missions/h1-59/evidence/phase-4/obs-vest-3q.png` | `47856916d9a8a5af02602c533a7a8fc4e5a9e59d28d38643d358761f6e3322e0` |
| 3 | `docs/missions/h1-59/evidence/phase-4/obs-vest-diff.png` | `b73c43475944f58baff133569bb0a9acb0a53cd4bbe43837304abd1342cafcda` |
| 4 | `docs/missions/h1-59/evidence/phase-4/obs-vest-front.png` | `612bc9e7176c8b2216cc426606daf9b28ff8ca08dda1c194818501c02322b326` |
| 5 | `docs/missions/h1-59/evidence/phase-4/r31-vs-r33-front-diff.png` | `5b4676cf3bf0e6c91c293277159cbc09a68d5e53f316071c985c236972f4d50b` |
| 6 | `docs/missions/h1-59/evidence/phase-4/rollback-after.png` | `c9fd4ebeda928dca6159c1854d1792d7e102956743b9f14c9f0e7757e98e5150` |
| 7 | `docs/missions/h1-59/evidence/phase-4/rollback-before.png` | `c9fd4ebeda928dca6159c1854d1792d7e102956743b9f14c9f0e7757e98e5150` |
| 8 | `docs/missions/h1-59/evidence/phase-4/vest-defects.png` | `78300f815fb5f49820eb87ebdef9708d8f4dcf2b6f3b4bbdfd6af743632166d9` |
| 9 | `docs/missions/h1-59/evidence/phase-4/vest-shoulder-edge.png` | `89dcdc9c4367004ced6ce31c1da7f3a0f6189b5f33a324ebab59ab7a8d7f0556` |

### Phase 5A vest diagnosis — 16 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/phase-5a/components-3q.png` | `ca6930ba1ba8a9d9246332334b945df7e01dde4ff6843c6589a131bb73ea7b77` |
| 2 | `docs/missions/h1-59/evidence/phase-5a/components-front.png` | `00aec1dc8dd28e755378eb32ed7829ba3223f6201f13eb59dc5c2e549b68d8b5` |
| 3 | `docs/missions/h1-59/evidence/phase-5a/diag-3q.png` | `3934664d3d83d93d3e9ff5e65d8db9ff9083908844bd40d22e08cbe78d0217e7` |
| 4 | `docs/missions/h1-59/evidence/phase-5a/diag-back.png` | `eebd910f17f6d8a55bcb6784caa2bf18ac93d7e7bafb63b6d99a3d8f049ac7f4` |
| 5 | `docs/missions/h1-59/evidence/phase-5a/diag-front.png` | `66eab635a2c3b6665077952c0e3bc91dd2527fbe8d25f8f48ded732223abc9bb` |
| 6 | `docs/missions/h1-59/evidence/phase-5a/diag-right.png` | `40bb8c8cb5c50f85d8b06afa08b581ef9e1ab0c058de2cb81f53903562c34075` |
| 7 | `docs/missions/h1-59/evidence/phase-5a/diag-top.png` | `011a50416d045cbf9b71036234078a0a32396a0bffff01a457078a180c61bf74` |
| 8 | `docs/missions/h1-59/evidence/phase-5a/edge-back-top.png` | `42abf18067308aeff4b1272326ec2f3eadea95cd2cecd83ed802fb88f1360384` |
| 9 | `docs/missions/h1-59/evidence/phase-5a/edge-chest-top.png` | `9cfe28ce8f05dad2fab7a86637658e88493bb3720c6ef7109f8bebcbb56350fe` |
| 10 | `docs/missions/h1-59/evidence/phase-5a/edge-neckline-front.png` | `f7f00c31ab3392559c57e54374119a843dddcd44391e59e10000dbc8d0477447` |
| 11 | `docs/missions/h1-59/evidence/phase-5a/edge-shoulder-left.png` | `c4b59727c0a9d5f6e6f6b0825bb5cf98588aede433d7f75fcbe522e190b5ca95` |
| 12 | `docs/missions/h1-59/evidence/phase-5a/edge-shoulder-right.png` | `4bb19d946ed9d4cd942aa5e0b5418e1e554e93cf83c7bfbf603977c50a6fbd77` |
| 13 | `docs/missions/h1-59/evidence/phase-5a/proof-cut-panel-edge.png` | `8ccb137e4159bdca3737744bb1ad31e217395e04ef03277304769e972f01e4fc` |
| 14 | `docs/missions/h1-59/evidence/phase-5a/proof-cut-panel-front.png` | `4a406c0e75ac3b77ea0d668d05fa3a89cffb4575a0673cfaf4e57ac029ac581d` |
| 15 | `docs/missions/h1-59/evidence/phase-5a/proof-welded-3q.png` | `61eeddf7017a7edcb00c88cb1d66727f1410275d9f97ce2ab02a72ba58c181ed` |
| 16 | `docs/missions/h1-59/evidence/phase-5a/proof-welded-front.png` | `eb525246577e96fc37363347634e01c0324f4f5aa83ded5cab45e4cdbd8d85bc` |

### Phase 5C steps 4-6 prototypes (not accepted) — 6 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/step4/step4-gel-solid-3q.png` | `9489e9af2c0e473cef59591b53f9b9a8e82d786ef7d3640d703d3047de0808b3` |
| 2 | `docs/missions/h1-59/evidence/step4/step4-gel-solid-front.png` | `d4ae26402303b62bb94cdd81becdc2b06befd050fc3ae71036396e3ed09ffa2f` |
| 3 | `docs/missions/h1-59/evidence/step5/step5-gel-bead-walls-3q.png` | `7fdb99f7f4e648bcc24c3c56d2d2cf413ec7b10dad494fa72f74a1a17669a96f` |
| 4 | `docs/missions/h1-59/evidence/step5/step5-gel-bead-walls-front.png` | `5ad81cbd90f5140f2f5583c91da942f56ca9fa7327a21575ac14c14a2cd91be0` |
| 5 | `docs/missions/h1-59/evidence/step6/step6-hardware-rings-3q.png` | `d32eda45ca03ab79fabb8c588e2a068d18c7e7c818bef34ab00d6446b4928d90` |
| 6 | `docs/missions/h1-59/evidence/step6/step6-hardware-rings-front.png` | `5d14855650be3842903324a1f181babb0c3315ed651cec665d3ea0aff88a5ee4` |

### Phase 8 earlier development attempts D8A-D59 (rejected / superseded) — 301 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-3q-rear.png` | `4f7a435daa3a754a5e673a939160c6c4574912f7fbbc7984d5b83f5c240c9c7a` |
| 2 | `docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-3q.png` | `9ea2487c68485cdb6ecc1ffdc8b699dcd118b58247154346196017a05a1c3912` |
| 3 | `docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-back.png` | `a1d3dd86bfae28b58e061a7edef9fae90b3d96bc4fceefbbbde74b457cb26bf2` |
| 4 | `docs/missions/h1-59/evidence/step8a/step8a-wrapped-back-front.png` | `d42358af2b2099253acb6e25a0d11ce196925f1a5263bcd0fc6768794460b726` |
| 5 | `docs/missions/h1-59/evidence/step8a2/step8a2-back-opening-rim-closeup.png` | `638d8481fe399942d947777cc194377cfef23b770e6be6b67d23a3d00cc4abfa` |
| 6 | `docs/missions/h1-59/evidence/step8a2/step8a2-hem-edge-closeup.png` | `03c1c79d316fe342fe828a3bff16752d21d6e1942fd59fa11eaac4265a3a380c` |
| 7 | `docs/missions/h1-59/evidence/step8a2/step8a2-shoulder-edge-closeup.png` | `60d36533cfdb8ff6853fccb78838caf794f99bb31627d3f77b784b7605240459` |
| 8 | `docs/missions/h1-59/evidence/step8b/step8b-fixed-3q.png` | `2adb112cc54dfd7c1c630099a92504574aac4dfb6a92db03c092681ff1f6cb77` |
| 9 | `docs/missions/h1-59/evidence/step8b/step8b-fixed-front.png` | `fbd9e2632a14ef388c782ea686c86d72ee55a80fc69f0c7163bdd40d203d5f0e` |
| 10 | `docs/missions/h1-59/evidence/step8c/step8c-rings-3q-rear.png` | `8249f2e2c811a3cfaf42a7bc650da7bc9cd64f735206879a9f8d55397070b822` |
| 11 | `docs/missions/h1-59/evidence/step8c/step8c-rings-3q.png` | `c2234c5c44e6020a9a6c04bccd104b35476eca5eceae34d8bd37c46117bdeabb` |
| 12 | `docs/missions/h1-59/evidence/step8c/step8c-rings-front.png` | `986ffab0487bcce469a4629637189d10713540e37eebccd4d80de0a5ec0e5ca9` |
| 13 | `docs/missions/h1-59/evidence/step8d/step8d-back-opening-2-rim-closeup.png` | `b577b2df59053f18ad0de9fcdb6a0448beeae3aa12ee294160508f6c0d7bef35` |
| 14 | `docs/missions/h1-59/evidence/step8d/step8d-back-opening-4-rim-closeup.png` | `102eb96efbe1fc4fd898d85863e1b95f12fb701cee91e3ada5a413c7ffdc9000` |
| 15 | `docs/missions/h1-59/evidence/step8d/step8d-hem-edge-closeup.png` | `a8692f7ddf6445901cf1892660134bc927837e03386f9b5597eb381f9cc9e66b` |
| 16 | `docs/missions/h1-59/evidence/step8d/step8d-shoulder-edge-closeup.png` | `f228d2267010e3d689bba0386a88b86d08dcc6dc540f5146f688fc79a4007041` |
| 17 | `docs/missions/h1-59/evidence/step8d10/pics/step8d10-3q.png` | `3ee75d16a695318395e281d6e2082237d93a35c31a0c48d53d6e0845f4bde15c` |
| 18 | `docs/missions/h1-59/evidence/step8d10/pics/step8d10-back.png` | `1d83137ae944bb6b6ada556c7cfd348226708ff55e9839c02b0525e5932d85d2` |
| 19 | `docs/missions/h1-59/evidence/step8d10/pics/step8d10-front.png` | `02f22e54e57d4cbcb299c6378dc6984bbfe365c9ea0d480e13301c45bc3e7468` |
| 20 | `docs/missions/h1-59/evidence/step8d10/pics/step8d10-opening-2-closeup.png` | `e0122280f5937cb8698a819e1dde5f1a0bcee15c36a23f48dc82624a112a67a1` |
| 21 | `docs/missions/h1-59/evidence/step8d10/pics/step8d10-opening-4-closeup.png` | `6e0009f59ce8c931e7249fba1696c4b9f02f825ac23882743ba9918a8b3460dd` |
| 22 | `docs/missions/h1-59/evidence/step8d10/pics/step8d10-opening-8-closeup.png` | `38ef371cd52d0d5bd062cc44bb927d1ff5131657a3a2102008328e2658f08500` |
| 23 | `docs/missions/h1-59/evidence/step8d12/pics/step8d12-3q.png` | `e8bd91fc46c369b096d43d1009838ae504e96c45cbf640c62388a0c6c5e84355` |
| 24 | `docs/missions/h1-59/evidence/step8d12/pics/step8d12-back.png` | `ef06839922731aa1d9d856bc3c36b0cac30a7269a72e0e0413f82b6c53548d90` |
| 25 | `docs/missions/h1-59/evidence/step8d12/pics/step8d12-front.png` | `94290d92aeb529ab126931787a3679b7e6b255285a4bafb85ea9bb6522f2f477` |
| 26 | `docs/missions/h1-59/evidence/step8d12/pics/step8d12-opening-2-closeup.png` | `452103af7481f254e44693749ff1cc5ad8941e9d5158631099c10a742f62392b` |
| 27 | `docs/missions/h1-59/evidence/step8d12/pics/step8d12-opening-4-closeup.png` | `f39655e56b13e000322da38e4e910d7917a23335ce6600a2aaafd2ffd3aae306` |
| 28 | `docs/missions/h1-59/evidence/step8d12/pics/step8d12-opening-8-closeup.png` | `86fea6048c58b5f3f0607d6416d789c91dfd1e40279aabd73947e4260a971fb1` |
| 29 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-3q.png` | `9ce90f7448829a7308674fc25ffa8533a2ceb1c0c0699e1e3b3e37b58f84ff1f` |
| 30 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-back.png` | `b5a0bda80927688d5d5f86483f361662608286575e362580469c8aab7e16d618` |
| 31 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-front-bay-closeup.png` | `8add09cd3cc33278ce4c50f8bb8ffda59c8430a529982d3acd9358caa64e9e3d` |
| 32 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-front.png` | `afc5e189bf8a635edd8c64a83ca94f1558944c256d8670897383e48c93af8d40` |
| 33 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-opening-2-closeup.png` | `bfaac30dce34336630dbce3340b76b5f86a860fbe4172b46c9e5475b754c4e67` |
| 34 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-opening-4-closeup.png` | `403417cbd17576401b8fb3f907918c00e96d7de94e8fceb4781a8256fed6270c` |
| 35 | `docs/missions/h1-59/evidence/step8d14/pics/step8d14-opening-8-closeup.png` | `0c5ca185923ac4f19ec5bdca40b4992fc7c73adb769132298557f82ad521f1cd` |
| 36 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-3q.png` | `1a76b1059de738010694754aa0bea6534be37e3ff0df3606bb9f4ac17177c1df` |
| 37 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-back.png` | `303d15b1851223c2b6cef96626b8156762ec1d83b0cada2fc0fdd8d47281d91b` |
| 38 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-front-bay-closeup.png` | `c33e37af10e914c5f9896a2f6ae0e7daa3c6f08d4f6e1137c5b01bea00d7b171` |
| 39 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-front.png` | `a7c9198bd55d32a35219fb524af627f7424f880ddea6c65d92f8fb5d09e28a00` |
| 40 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-opening-2-closeup.png` | `860f7b07f26a29c5ba3b87d8bd69f7adf53b19515e1bd78fe7bf91f8fc802625` |
| 41 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-opening-4-closeup.png` | `6990f13b28b991b29d3fcf0689a40202a752821b7056fbb54dda7a12c2b00ba5` |
| 42 | `docs/missions/h1-59/evidence/step8d15/pics/step8d15-opening-8-closeup.png` | `14579e80851caad92ef15430ef2d57ad750588377d82941792f31971aea2c7c1` |
| 43 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-3q.png` | `6220ca6979da13de7b107a84a1e9d792bc13ae8c61c8d5fa4e26cc6de8980447` |
| 44 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-back.png` | `a96425b16df179e46097f5df107f39d16ca8b8dce76e2aefc35b60da0703fcd8` |
| 45 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-front-bay-closeup.png` | `ec1aa9e47b1e6edb33f6da47867fcdfd1e57c6c9c8ebcf9a338d25fa9b8b7d91` |
| 46 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-front.png` | `374b9db5a217bb03a8fa196559fb3fdbf4b96caa33dd633b53820d355329d5ad` |
| 47 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-opening-2-closeup.png` | `32f8a96a58f6725885f6cc41c1d68940b4e091152b29a3a34cf25efb7468a238` |
| 48 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-opening-4-closeup.png` | `9d44324a8ecffbad07c5a91e473b3fc6847fe089d2aa94303db2870fd60416f5` |
| 49 | `docs/missions/h1-59/evidence/step8d16/pics/step8d16-opening-8-closeup.png` | `5e90a307daaa3f7d4072e011d4290f7cdbcdf55ecf458b40025d9fc22250c9fb` |
| 50 | `docs/missions/h1-59/evidence/step8d17/pics/step8d17-3q.png` | `dc408d722b1925e22d3ea46c27064a03c654e765d1c04162407f40faaa8dacc7` |
| 51 | `docs/missions/h1-59/evidence/step8d17/pics/step8d17-back.png` | `5f30f604aff483e22c1ac3f44d3561ee8dca1340941080ae7076906bcf0e25d9` |
| 52 | `docs/missions/h1-59/evidence/step8d17/pics/step8d17-front.png` | `5ef6e206005d32fb4721f6b51ecd351c45637fcc14807471dce8596c50ba7079` |
| 53 | `docs/missions/h1-59/evidence/step8d17/pics/step8d17-opening-2-closeup.png` | `4aa4e0e4c8338779df2422e258217c556ecc1023ed33f6c9f2ef6e7e0519d654` |
| 54 | `docs/missions/h1-59/evidence/step8d18/pics/step8d18-3q.png` | `8d824d8573a951810cad2a05181bd85f5d42de08e0bfbfb2b54d1bf69c272728` |
| 55 | `docs/missions/h1-59/evidence/step8d18/pics/step8d18-back.png` | `875c33e6df8ba947c84747badf738914ad82ee6c5f1b0bb6bd97854b06921f02` |
| 56 | `docs/missions/h1-59/evidence/step8d18/pics/step8d18-front.png` | `0f39800cece71d1b368d6b517f509a0b44d8811724673522db4897861b979e70` |
| 57 | `docs/missions/h1-59/evidence/step8d18/pics/step8d18-opening-2-closeup.png` | `05bc016fd50f95503e3213d118f063f4a16ee2aacc155fa2913a6534375e18dd` |
| 58 | `docs/missions/h1-59/evidence/step8d19/pics/step8d19-assembly-3q.png` | `8d824d8573a951810cad2a05181bd85f5d42de08e0bfbfb2b54d1bf69c272728` |
| 59 | `docs/missions/h1-59/evidence/step8d19/pics/step8d19-assembly-back.png` | `875c33e6df8ba947c84747badf738914ad82ee6c5f1b0bb6bd97854b06921f02` |
| 60 | `docs/missions/h1-59/evidence/step8d19/pics/step8d19-assembly-front.png` | `0f39800cece71d1b368d6b517f509a0b44d8811724673522db4897861b979e70` |
| 61 | `docs/missions/h1-59/evidence/step8d19/pics/step8d19-opening-2-closeup.png` | `15072dea528dbb5c67b4e03fa4124fd4d16c59eb40c879b9d84976b085e92c94` |
| 62 | `docs/missions/h1-59/evidence/step8d19/pics/step8d19-opening-4-closeup.png` | `5702b62ede94ef9b572d66c6cf59a9ea7155feba8fe10530069738fefa351864` |
| 63 | `docs/missions/h1-59/evidence/step8d19/pics/step8d19-opening-8-closeup.png` | `1cccfd0e969bdfc2a461eba967c123537ce8b234a13d7a5a00815322cfef03ef` |
| 64 | `docs/missions/h1-59/evidence/step8d20/pics/step8d20-assembly-3q.png` | `7695f3394406fa394fc69875387a7eee185db34fd5a08a9d0cd3a3b65926d5be` |
| 65 | `docs/missions/h1-59/evidence/step8d20/pics/step8d20-assembly-back.png` | `1b9a064ccfe829207817184fcaa2f2f92cf0623e4c94f48c7b5ec5719453c0cb` |
| 66 | `docs/missions/h1-59/evidence/step8d20/pics/step8d20-assembly-front.png` | `23be6065cabde54932f84cc6abc06bc01022741a06472897bb5ae7f29651ca2d` |
| 67 | `docs/missions/h1-59/evidence/step8d20/pics/step8d20-beads-4px.png` | `ed957cdd7d60efa9d0c97b1d9208f13b21ae0ae809c6f4119a9ecf3b4bd29089` |
| 68 | `docs/missions/h1-59/evidence/step8d20/pics/step8d20-opening-2-closeup.png` | `242527ce1bd0647cdd55dc5a42ead557b4346a502a86fca16f935c5782134c8b` |
| 69 | `docs/missions/h1-59/evidence/step8d21/pics/step8d21-assembly-3q.png` | `4cadc4527976ce5f3b0f9c260ee2ccf2dae71f01ca18afb0ced2f4852e13e450` |
| 70 | `docs/missions/h1-59/evidence/step8d21/pics/step8d21-assembly-back.png` | `91faaa6045cc1962a8d8a7d378064013d13817deb5200faae442a77e7c63b556` |
| 71 | `docs/missions/h1-59/evidence/step8d21/pics/step8d21-assembly-front.png` | `994eb1296d511493e9ba1aaef18dfb18ce21161f81475efb3717883c486d26d8` |
| 72 | `docs/missions/h1-59/evidence/step8d21/pics/step8d21-beads-4px.png` | `c78cdd9f1cf3d4169e68a48b1cd6fbf172b700809f579eff9f25bc39b6705fe3` |
| 73 | `docs/missions/h1-59/evidence/step8d21/pics/step8d21-opening-2-closeup.png` | `0ad2c8b64197f5aea1c8be8e899e2b3a8a089131a479cce51b7d15a873b0949f` |
| 74 | `docs/missions/h1-59/evidence/step8d22/pics/step8d22-assembly-3q.png` | `46910252ce5119618857e2c64224a5668f2d1f720d1d018da28f5e2a95e749cf` |
| 75 | `docs/missions/h1-59/evidence/step8d22/pics/step8d22-assembly-back.png` | `7db584d56961021baf66c4f2742d559ef5b7bfd88c9f7feaecc69e494dade89e` |
| 76 | `docs/missions/h1-59/evidence/step8d22/pics/step8d22-assembly-front.png` | `306f337242cd902c6930b51900f0180cc2ea9268282c951fc886da0785e5b6f9` |
| 77 | `docs/missions/h1-59/evidence/step8d22/pics/step8d22-beads-4px.png` | `b14cd5cff360fdec8907b0c5d842740e72a9ed9a29ada35c4dc72bba71ba7110` |
| 78 | `docs/missions/h1-59/evidence/step8d22/pics/step8d22-opening-2-closeup.png` | `696157dc6e65dde06d286549572472fa74df82711e2b2eefc566f9b883daa3f0` |
| 79 | `docs/missions/h1-59/evidence/step8d23/pics/step8d22-assembly-3q.png` | `46910252ce5119618857e2c64224a5668f2d1f720d1d018da28f5e2a95e749cf` |
| 80 | `docs/missions/h1-59/evidence/step8d23/pics/step8d22-assembly-back.png` | `7db584d56961021baf66c4f2742d559ef5b7bfd88c9f7feaecc69e494dade89e` |
| 81 | `docs/missions/h1-59/evidence/step8d23/pics/step8d22-assembly-front.png` | `306f337242cd902c6930b51900f0180cc2ea9268282c951fc886da0785e5b6f9` |
| 82 | `docs/missions/h1-59/evidence/step8d23/pics/step8d22-beads-4px.png` | `b14cd5cff360fdec8907b0c5d842740e72a9ed9a29ada35c4dc72bba71ba7110` |
| 83 | `docs/missions/h1-59/evidence/step8d23/pics/step8d22-opening-2-closeup.png` | `696157dc6e65dde06d286549572472fa74df82711e2b2eefc566f9b883daa3f0` |
| 84 | `docs/missions/h1-59/evidence/step8d24/maps/cover-C.png` | `9d42054709c6082ee96430f2fd294257d5937ea524fc11f097e4d81356c549f3` |
| 85 | `docs/missions/h1-59/evidence/step8d24/maps/depth-R.png` | `3014d0707e1f7a1ce61b0ffc73450afc3bcb733921de6d76243c9673a9602d9d` |
| 86 | `docs/missions/h1-59/evidence/step8d25/pics/step8d25-assembly-3q.png` | `3b7868801f64b82da7f592bd824aec309765b7ac16cc773ca8c42421fbc88ce8` |
| 87 | `docs/missions/h1-59/evidence/step8d25/pics/step8d25-assembly-back.png` | `5145fffdd97545b8e9582b5125ab4f181751aa0fbf6821b45defcd390b931344` |
| 88 | `docs/missions/h1-59/evidence/step8d25/pics/step8d25-assembly-front.png` | `13011debffee521f68ca5687bcf49c7cade31d3385e0996f96dce50823ec301a` |
| 89 | `docs/missions/h1-59/evidence/step8d25/pics/step8d25-beads-4px.png` | `4c2242f9db42a37375636ab855e330a7f1d57b2f090fa7e530acdf0f50e261dc` |
| 90 | `docs/missions/h1-59/evidence/step8d25/pics/step8d25-opening-2-closeup.png` | `a01fa2b802ba66988e84f1b28392ed68226e695218c825a6d7840025373e1573` |
| 91 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-front-bay-02.png` | `8b76572f8692eeadf843065268b3f072ba729a09e1c95c441a47b1c4c7779dbd` |
| 92 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-front-bay-08.png` | `f91dde3324400dbfe4826b63d4addeda918e7c415ff2d348085165798125839b` |
| 93 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-front-bay-12.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 94 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-front-bay-15.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 95 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-opening-12.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 96 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-opening-5.png` | `a45737a4d59ee0e628e9cb85e2f88eab7509df37bc49244808e4b4158f8c9064` |
| 97 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-opening-8.png` | `9163a87143edbaae8b854cfd99fef208edebb5f881a78033181d8cd7e5b98b72` |
| 98 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-shoulder-01-back.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 99 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-shoulder-01-front.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 100 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-shoulder-03-front.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 101 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-unnamed-u147-z494.png` | `5a0f722fc4595315f8b54e095179261d9b5fe5b9b59d55a64b689f075e8756f6` |
| 102 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-unnamed-u391-z28.png` | `5e662ad6a74deb24750a293703c6ffb4b633497ea42455a999003d501d89d533` |
| 103 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-unnamed-u516-z394.png` | `bf54ab6bf4f514bdf5fee483aed693aa56f319274eed28266c964bba7b278522` |
| 104 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-unnamed-u590-z28.png` | `80baabbbfa4063765a73ec6c0bcab7464d756ee683ecc615a8b1c93b4c7b6b24` |
| 105 | `docs/missions/h1-59/evidence/step8d25/snap/pics/step8d25-unnamed-u613-z312.png` | `b549581813181cbff2607c5d99cbab699695dcc96047b57772b89381b29931e6` |
| 106 | `docs/missions/h1-59/evidence/step8d26/maps/cover-C.png` | `1b1cd83e174fe9e15c8fda6a3d08f3e6d3dbb360dc3ff503df79eb054ff940cb` |
| 107 | `docs/missions/h1-59/evidence/step8d26/maps/depth-R.png` | `c4fc69c76a851cbfc96b45c22a08c03d759672134e96505a7a591dad43249403` |
| 108 | `docs/missions/h1-59/evidence/step8d27/maps/cover-C.png` | `9e47b574718d4c107fcb7bd156882ef6643a3526f7fe21d5b6dcbfcdac5f8156` |
| 109 | `docs/missions/h1-59/evidence/step8d27/maps/depth-R.png` | `45293b6d75e08344f5ec22280e3fb53b31629a9e25cea75ad7deed71b6089c9d` |
| 110 | `docs/missions/h1-59/evidence/step8d29/maps/cover-C.png` | `b655dae00c8dc3641783771a9f4243e7b280d35532eac9d4926c962f127b102b` |
| 111 | `docs/missions/h1-59/evidence/step8d29/maps/depth-R.png` | `f2a1961eda23f912918a7cd2051352c0c7fb4e0de6a305bb43d9b866e2fb72f9` |
| 112 | `docs/missions/h1-59/evidence/step8d30/mask-d30.png` | `1cb3011a42875bbc43fd1626fc82dad1db7ef420719a599203d574f42607e86d` |
| 113 | `docs/missions/h1-59/evidence/step8d31/mask-d31.png` | `70f4c7ca7f5f00a50b03b600d7219f211727a605a293621e3416ed8d5ea27ca1` |
| 114 | `docs/missions/h1-59/evidence/step8d32/mask-d32.png` | `06a54941ffbc784af200c8c1d47b8b4c10f9ecfc2fd5a0d09d9182791bac894b` |
| 115 | `docs/missions/h1-59/evidence/step8d34/pics/shell-d34-back.png` | `66454834219336b0fc0f71c695f9f23710c17bd164639ed90926abc0871fc1a4` |
| 116 | `docs/missions/h1-59/evidence/step8d34/pics/shell-d34-front.png` | `1b7fdbff0da270b9d767fc607155b2efe2ff40c3a1d82edf94974a7cf7f819e2` |
| 117 | `docs/missions/h1-59/evidence/step8d36/pics/step8d36-assembly-3q.png` | `56d1bfdd44ed0a2a9c379638de2c85874a5cd2041aed5e813d614921fb6bd432` |
| 118 | `docs/missions/h1-59/evidence/step8d36/pics/step8d36-assembly-back.png` | `a08c1081c6b7c78524b87e7829296f7151d3031e18414258c2487d69be3cd619` |
| 119 | `docs/missions/h1-59/evidence/step8d36/pics/step8d36-assembly-front.png` | `c9864f186ff70993942175a648423dbb5dafefe6a9387f0bf2e77bb3fdddcd22` |
| 120 | `docs/missions/h1-59/evidence/step8d36/pics/step8d36-bead-set.png` | `45d3ac3b6edba269b00f766f3847783885955a1e5ed99d8ac89feb5e2de1752d` |
| 121 | `docs/missions/h1-59/evidence/step8d37/pics/step8d37-assembly-3q.png` | `49187efcfdbbd9cc0f39073c34c60c8321e76f2c2daaf2745640ec07d6a2af8f` |
| 122 | `docs/missions/h1-59/evidence/step8d37/pics/step8d37-assembly-back.png` | `575422e41169692d2a514527953a637a060f427c89f5affe76bb85442e754cf1` |
| 123 | `docs/missions/h1-59/evidence/step8d37/pics/step8d37-assembly-front.png` | `910d8def7f12cce78f6250582975f7f73047c664df67fed4ff8c202bfd909919` |
| 124 | `docs/missions/h1-59/evidence/step8d37/pics/step8d37-bead-set.png` | `d7b9041283f9e2e1c058f02bb6f316fb3c57e5fb9d66eea03ebd270817ab0eb4` |
| 125 | `docs/missions/h1-59/evidence/step8d38/pics/step8d38-assembly-3q.png` | `3e22961443595e79695777dd20d100238d45c2430ece8bee41147364f74cbfea` |
| 126 | `docs/missions/h1-59/evidence/step8d38/pics/step8d38-assembly-back.png` | `7395ac10f21db738889a6563658bf4b606878d6c0b62e4679e0b659b2b1d510b` |
| 127 | `docs/missions/h1-59/evidence/step8d38/pics/step8d38-assembly-front.png` | `1b1ae9a40f5bb8adff17436af206c70d1c9f312d5ea83763c3b6cac17838df94` |
| 128 | `docs/missions/h1-59/evidence/step8d38/pics/step8d38-bead-set.png` | `d7b9041283f9e2e1c058f02bb6f316fb3c57e5fb9d66eea03ebd270817ab0eb4` |
| 129 | `docs/missions/h1-59/evidence/step8d38/step8d38-hem.png` | `1f1d67f289a5879ee0b32d7a485e50f9378ad92fd53800bb4078dea587bdec55` |
| 130 | `docs/missions/h1-59/evidence/step8d38/step8d38-left-shoulder.png` | `6b2a974e1e29470902728cb3ffb8b68172790348cecdf2d7c53801dd366caee2` |
| 131 | `docs/missions/h1-59/evidence/step8d39/pics/step8d39-assembly-3q.png` | `eb74776e64e183bb753e2808a2e04090cb76417e06bc482df4b87a071ef07a94` |
| 132 | `docs/missions/h1-59/evidence/step8d39/pics/step8d39-assembly-back.png` | `ddc2bae9373e20964476b2c4e792b02eeda4064590c61d790575b92f64289efc` |
| 133 | `docs/missions/h1-59/evidence/step8d39/pics/step8d39-assembly-front.png` | `deea1ad84e62764f66437493f89cee31f7075a7f622eeab86b9f038f6f9847d7` |
| 134 | `docs/missions/h1-59/evidence/step8d39/pics/step8d39-bead-set.png` | `6c757130b91e5706d322820b20b9fb03be5cf73c0a22be8e32512f2d08a0ed3c` |
| 135 | `docs/missions/h1-59/evidence/step8d39/pics/step8d39-hem.png` | `f795f06abcc788d33edb606e11571b3a78034a71692cd2660d5af55f3686444f` |
| 136 | `docs/missions/h1-59/evidence/step8d39/pics/step8d39-left-shoulder.png` | `3c8d3deb9d7e2dcbd33775ecc9ecfc6f9b8c7c7e97e0f1e447a362f94985af85` |
| 137 | `docs/missions/h1-59/evidence/step8d4/step8d4-opening-2-closeup.png` | `b8cb379e730ae115edd3d041f7f46adc30ae90ac65257ba7efa970ffcd7503b4` |
| 138 | `docs/missions/h1-59/evidence/step8d4/step8d4-opening-4-closeup.png` | `1705a371c38efef2a5340c8fed0d4a21058d6855132f293656e3d3c0e8438cc2` |
| 139 | `docs/missions/h1-59/evidence/step8d4/step8d4-opening-8-closeup.png` | `341d34b12806a250cb1ebf5b55eeb1cb3d06da7a748e0b13c52c6ccabc51152b` |
| 140 | `docs/missions/h1-59/evidence/step8d40/mask-d40.png` | `06a54941ffbc784af200c8c1d47b8b4c10f9ecfc2fd5a0d09d9182791bac894b` |
| 141 | `docs/missions/h1-59/evidence/step8d40/pics/step8d40-assembly-3q.png` | `e9f0b8eb0b159b5a779e921a4b52c5e66b570ce629c90319602c0701c46ca1a0` |
| 142 | `docs/missions/h1-59/evidence/step8d40/pics/step8d40-assembly-back.png` | `503a46a1f9414badbab7214f25236b2bca384965a57214d12ec0dc83dbaaee93` |
| 143 | `docs/missions/h1-59/evidence/step8d40/pics/step8d40-assembly-front.png` | `c072ce760f5567eca2b38ede1545996e3cc450c70b6dba21884265c42bdd708e` |
| 144 | `docs/missions/h1-59/evidence/step8d40/pics/step8d40-bead-set.png` | `690f641b811dcde30d20ca27d3a3aee78b94cda86c956b2ca5f09a8dba1cde31` |
| 145 | `docs/missions/h1-59/evidence/step8d40/pics/step8d40-hem.png` | `8e6b20d840be785024f43157904794b5d6ecc54384fe583da352703666f0e3c3` |
| 146 | `docs/missions/h1-59/evidence/step8d40/pics/step8d40-left-shoulder.png` | `87bca6475cb3d313254e3370c73bf035a57216ecc992203381a794040194e635` |
| 147 | `docs/missions/h1-59/evidence/step8d41/pics/step8d41-left-side-lower.png` | `d1451786839ff97136e70a3e2ecd9e386474475f034d66fd5a33ef3c39a1fdef` |
| 148 | `docs/missions/h1-59/evidence/step8d42/pics/step8d42-assembly-3q.png` | `caa3cdf46d807cd87ee5d244d32b46b9f844c4bddfb17fa1a0b9bdc12629f1c3` |
| 149 | `docs/missions/h1-59/evidence/step8d42/pics/step8d42-assembly-back.png` | `deababdf37c8b0230381fb53427531989e4144520207e96c1dea89cb2a556341` |
| 150 | `docs/missions/h1-59/evidence/step8d42/pics/step8d42-assembly-front.png` | `a2bc2c4be6bd20793f08d633ecf8ae50227c33f51bc420d0b6fadae551c45449` |
| 151 | `docs/missions/h1-59/evidence/step8d42/pics/step8d42-bead-set.png` | `1e35ca5fa21c9b7478fc9e73d412adef9caacaf6956d1cb8544e60c087203917` |
| 152 | `docs/missions/h1-59/evidence/step8d42/pics/step8d42-hem.png` | `8986b95e440cc76f11d2c15d44af7fc901580117ab6a4b614b410e7a611a019f` |
| 153 | `docs/missions/h1-59/evidence/step8d43/pics/step8d43-compare-back.png` | `976eef4da042963313cdacd21c6b8662ef97683bc577f97ec931009268e0c581` |
| 154 | `docs/missions/h1-59/evidence/step8d43/pics/step8d43-compare-front.png` | `fda1f5e0c27f565fe629cbc7570eece55a489b1acbd672784b7ef55b0f2cdef2` |
| 155 | `docs/missions/h1-59/evidence/step8d43/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 156 | `docs/missions/h1-59/evidence/step8d43/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 157 | `docs/missions/h1-59/evidence/step8d44/pics/step8d44-compare-back.png` | `77f6a177d8ab075ac9f1a9b21d67a63115fc69c1f738049ebf6c983e3172227d` |
| 158 | `docs/missions/h1-59/evidence/step8d44/pics/step8d44-compare-front.png` | `e19836750e65c2a8c804fae788952efdf48771d5d9bdbd628ad46645f3485ec3` |
| 159 | `docs/missions/h1-59/evidence/step8d44/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 160 | `docs/missions/h1-59/evidence/step8d44/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 161 | `docs/missions/h1-59/evidence/step8d45/pics/step8d45-body-back.png` | `d07f4c1065af8e4ef6a333a674a6d81d16eee07da0eb5c5c0abe21f580c2f14a` |
| 162 | `docs/missions/h1-59/evidence/step8d45/pics/step8d45-body-front.png` | `a4929b2e881f0907e8b6cf067e2dcbf4010ef343bd2e6f13db32bf012177e854` |
| 163 | `docs/missions/h1-59/evidence/step8d45/pics/step8d45-body-three-quarter.png` | `6990911bef46f71d3814369e7954e10f5937f65e8d413134ee9724cd033b0695` |
| 164 | `docs/missions/h1-59/evidence/step8d45/pics/step8d45-compare-back.png` | `73044cdb4b8d8d9e5a0c2303bbfb6c4cdc553681480823d8fbabce11e9435a43` |
| 165 | `docs/missions/h1-59/evidence/step8d45/pics/step8d45-compare-front.png` | `31ac026d825cd55f154624f52a2c319b4845b57502d7d22aeacbecfa581cf8d7` |
| 166 | `docs/missions/h1-59/evidence/step8d45/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 167 | `docs/missions/h1-59/evidence/step8d45/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 168 | `docs/missions/h1-59/evidence/step8d46/pics/step8d46-body-back.png` | `d0b678d29ad73bec99326e31f182b93dbf46d967be0410dd92e3dc89bc615fff` |
| 169 | `docs/missions/h1-59/evidence/step8d46/pics/step8d46-body-front.png` | `0b781554e08aab44525c62d2bda0ecc28c825a8e065271b82d2902f152ada476` |
| 170 | `docs/missions/h1-59/evidence/step8d46/pics/step8d46-body-three-quarter.png` | `c02d18e3b7b1853945670c0ffd21026a155b329ac1f453dc8180c5eb30a50067` |
| 171 | `docs/missions/h1-59/evidence/step8d46/pics/step8d46-compare-back.png` | `26a79ea438440026dc67b1a34f31a3229088631e6e6a7d6ea851a6c9079a29e9` |
| 172 | `docs/missions/h1-59/evidence/step8d46/pics/step8d46-compare-front.png` | `33f4191afa48eebb9d307f97ec8eff5ab71b85637fb8824f3880c6d91147d1ee` |
| 173 | `docs/missions/h1-59/evidence/step8d46/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 174 | `docs/missions/h1-59/evidence/step8d46/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 175 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-body-back.png` | `b67fbe92d340102d3c264de0e4eb45ba7e040258a4f4d6839cb7cb71c20c802f` |
| 176 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-body-front.png` | `58ffef60c4b91229f109dc471695617c1db53e08fb0a53e9ec7ecc3f4a39f8bc` |
| 177 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-body-three-quarter.png` | `230155607f5b0196e73a2daba7168303adcd59e0a1c30947727caa8414781706` |
| 178 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-compare-back.png` | `adac8e002cb4b9c672689e4371581ba5b134b5f8676dbe14f4d8300989540392` |
| 179 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-compare-front.png` | `a6c0acfda5a0ea53ca255bf6d56b1abfc13171d3c474fd7ff6a3031e50a22bc3` |
| 180 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-shoulders-back.png` | `8f92bba4caad4aa56805cafd054624d79ec0aea55c12a93a5154d17cad7f4d6e` |
| 181 | `docs/missions/h1-59/evidence/step8d47/pics/step8d47-shoulders-front.png` | `03b97c287d6f6aab7e7d285172987624d24cc24704a43fa67af7a96e09a45890` |
| 182 | `docs/missions/h1-59/evidence/step8d47/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 183 | `docs/missions/h1-59/evidence/step8d47/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 184 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-body-back.png` | `f5c0497178cb2890b5e934230340fc5f07743b9a4af09cb811dda995933bcb0f` |
| 185 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-body-front.png` | `c241324b14555ef01ac74a1689d291470d58c31b3bb0f3df957d6257063f2f23` |
| 186 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-body-three-quarter.png` | `e2c295bd58fb30893f899c5c963b6c6b968465e0f1a1d5a526057c2b51eec25a` |
| 187 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-compare-back.png` | `05e5b057021ff36583627d69485a7e94309a7a648981c384c43d00949eee0d16` |
| 188 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-compare-front.png` | `48dd70008b3afccac454314ea52d1fe4150230fbb5ffd50d12992ec6a3dbd0e0` |
| 189 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-shoulders-back.png` | `84b6818b744b8f896b77f77b58929c118fdbbde22f8c91889b10577a399496a9` |
| 190 | `docs/missions/h1-59/evidence/step8d48/pics/step8d48-shoulders-front.png` | `dbfc3accd26d442fffbf3da4816fba9c428d061ac9384d7a1591f5def0eb2955` |
| 191 | `docs/missions/h1-59/evidence/step8d48/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 192 | `docs/missions/h1-59/evidence/step8d48/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 193 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-body-back.png` | `5e8e49703913a3c5b8b63e77cad82a49434e06ff20e8e77cd425871b0461a270` |
| 194 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-body-front.png` | `44a5ed4d0692382f4b1d3a6f5f7b29f774f49d017f959dcb594b76bc82cbe264` |
| 195 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-body-three-quarter.png` | `aad0f5b94baf6cf9e9db88eb296e67c3b500443f8e4f51452608c97abdf20bde` |
| 196 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-compare-back.png` | `a1d96d26d19cb4c549597f3d376cd681edf0283d0eaebddf97deb273eb7435cd` |
| 197 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-compare-front.png` | `4088abf133a51fc6532ada75fd644fef63cbc4283358cb50350c9ac8fca1d1f4` |
| 198 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-shoulders-back.png` | `7856294da3f26dcbcfec354746baaacac227a947f29518b99ee41402d50f6933` |
| 199 | `docs/missions/h1-59/evidence/step8d49/pics/step8d49-shoulders-front.png` | `29ad1adbb8fdf9783ef90854f18da61bd770c6952fbbeaf27d4174cb115e30da` |
| 200 | `docs/missions/h1-59/evidence/step8d49/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 201 | `docs/missions/h1-59/evidence/step8d49/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 202 | `docs/missions/h1-59/evidence/step8d4full/step8d4full-3q-rear.png` | `b9e89cb12da84a0d732739590fe2692ae2710fadde10a7257cd0fdb46da16627` |
| 203 | `docs/missions/h1-59/evidence/step8d4full/step8d4full-3q.png` | `d3dc01cd6cd88125c6ed58167896e6858a2daa77a3e34227193adf1e3963e00d` |
| 204 | `docs/missions/h1-59/evidence/step8d4full/step8d4full-back-opening-2-closeup.png` | `378d80343bb9de983f2b2bea85cd4a6b35dd1a0f3302aeea0575b71889660fdd` |
| 205 | `docs/missions/h1-59/evidence/step8d4full/step8d4full-back.png` | `12badf1cd8fa05c41f997d964749a83e90b888fb02495e36809b7a21d18df2cd` |
| 206 | `docs/missions/h1-59/evidence/step8d4full/step8d4full-front.png` | `8364a7680f528bed09bf94af7743c1965617765799dc63d7a7150cb6d5d158c8` |
| 207 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-body-back.png` | `0234841376d96ce82acf1acafddcdacf3297c1c7ed27c45d54366a669690b78a` |
| 208 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-body-front.png` | `7515f74008a8e9f80a0af7d27a3d5b82c1bf18a2bf92bdad7d6f5375fee55da1` |
| 209 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-body-three-quarter.png` | `22fbf873598785db902fba6540c426a06e5398c5f0e9f881e6de0d30f72bc8cd` |
| 210 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-compare-back.png` | `e6c42d0ef2a6db179b0989b49d33f9dc5283abb0c7da41ab23f0a240c23b790e` |
| 211 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-compare-front.png` | `1401ba5643def7195ad61b815ccdc8a58f098eaa1dad6d31a3b6367388c13cd8` |
| 212 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-shoulders-back.png` | `a6280c4bc82e99a334e70a837d61a4d46c4faacec66264bdd885ed5ebe427ced` |
| 213 | `docs/missions/h1-59/evidence/step8d50/pics/step8d50-shoulders-front.png` | `907eaf28be2f3a036ec5952dc7d5ff0a042fe3b4344737eb7e7aebe8278dba56` |
| 214 | `docs/missions/h1-59/evidence/step8d50/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 215 | `docs/missions/h1-59/evidence/step8d50/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 216 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-body-back.png` | `20e1bd778bcb5e2ac6b639f169eaab52af7a7cfdd0e1bba61da4e4438549c006` |
| 217 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-body-front.png` | `d12075363538dc2ca3ed2d1d9bbf9d5a4677ca90fb01ac220bc8fda8f4074dc4` |
| 218 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-body-three-quarter.png` | `4b8d206702a22a61914e78d12d3c242910baebe6ded1fb0960b6b2f2919627c6` |
| 219 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-compare-back.png` | `779206a67b73405e603cdbd03d0b938297e5159a3b8a41c4cb7697747b956df3` |
| 220 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-compare-front.png` | `4af7067acbed5df81b9646d63b1b67e14c72ebf7820b704b820d083054c881a4` |
| 221 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-shoulders-back.png` | `39e3db120087bfa6cffd96341ee707186d32499ee597a69252c505c4ca187bbe` |
| 222 | `docs/missions/h1-59/evidence/step8d51/pics/step8d51-shoulders-front.png` | `c915c2403bda0d8fc85a4d01325a7b7a6152493830e065fa56bee9dca36d59f6` |
| 223 | `docs/missions/h1-59/evidence/step8d51/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 224 | `docs/missions/h1-59/evidence/step8d51/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 225 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-body-back.png` | `bb0cff5aebb926481c882db2ac6a065dc1495126052a9fc0d3ea31fb5d40934c` |
| 226 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-body-front.png` | `6f537b114c763f55a424d217dc2126d4487577921514b10f77d371e4f40d8c7d` |
| 227 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-body-three-quarter.png` | `c43d68a6a7a13a65bff97571923e85986c7a0094c0bd13315d5989f118d46ac1` |
| 228 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-compare-back.png` | `2060ed7c934c9f8e28ee7b044ccf63da186149bd74a9b4321f7ec0e239ba4812` |
| 229 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-compare-front.png` | `bf09a23b4f7683e077cec78ee03317a7065eeb463595d0f3f68638508278339f` |
| 230 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-shoulders-back.png` | `6a4a24cda90038f2d9e8e340a2bc067b1979029acdeff5ac665b04176cdcd309` |
| 231 | `docs/missions/h1-59/evidence/step8d52/pics/step8d52-shoulders-front.png` | `d71a5fa1dde423daab9d1f1da0ecbeff2f924c7a1a4edec68c2699ab12d381a2` |
| 232 | `docs/missions/h1-59/evidence/step8d52/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 233 | `docs/missions/h1-59/evidence/step8d52/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 234 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-body-back.png` | `d116d6fee2abccea6a03cc808a047b22816450c558a04b7dff38e4c065def0f2` |
| 235 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-body-front.png` | `e56c469654d4631fc0ba107d7d09d786f4288e958d3b6725624a084c9c5716e9` |
| 236 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-body-three-quarter.png` | `6027396bcd79aa1ffd02447516ec4836c2582257391cc8baebfcf74b8a994029` |
| 237 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-compare-back.png` | `40bbd3f65968dbcd14847c746e320df0406ba817c990f446c53842dfde77cc26` |
| 238 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-compare-front.png` | `bd2b590100ad3d7f9fcf65610b35ab63ef421ebbc0d77036670098dd6c7e2e77` |
| 239 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-shoulders-back.png` | `b5c32222d50ad1f848f01f1ff4ffccd4cfc05ef4d066dc54d8c66ed5d1bc3e43` |
| 240 | `docs/missions/h1-59/evidence/step8d53/pics/step8d53-shoulders-front.png` | `ce9e967f9555382cb062928d5c4d4e70f72ae187a800b31015bc3e1b47b26c71` |
| 241 | `docs/missions/h1-59/evidence/step8d53/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 242 | `docs/missions/h1-59/evidence/step8d53/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 243 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-body-back.png` | `ebb6da39d1470c2320b6fba63e58ffb3be9b5a2048f1b5a9839dd747ce7939cf` |
| 244 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-body-front.png` | `18ee67d3ac4db4b4dc63f0eb04bcb2402fbc9d7fdf85b71367ba39341545582a` |
| 245 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-body-three-quarter.png` | `ab5accfddb92bdc1ee948da442ea5846b4436b960c4c9560119a840dc37ce770` |
| 246 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-compare-back.png` | `5522c6e768310b2650137256de062bd3cba851a981efb302335b076873ba9f46` |
| 247 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-compare-front.png` | `6c8a0d4ac1e44189c1582347ad4316e3432e801f81011e4dbbc44cfe0fbd9475` |
| 248 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-shoulders-back.png` | `df4e7af7c107007285e820a00ecd9edb231afae50af6fa041fc8afe6f4c6fd49` |
| 249 | `docs/missions/h1-59/evidence/step8d54/pics/step8d54-shoulders-front.png` | `ba5b8c665fe779691a06ee7d70edfa86d5c97dbf9f0f843bb232e5defd02960a` |
| 250 | `docs/missions/h1-59/evidence/step8d54/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 251 | `docs/missions/h1-59/evidence/step8d54/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 252 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-body-back.png` | `9ebdf1dea2fb38a93c76faa69f3769f081b58ef0e1c3076a86993c7d3188de25` |
| 253 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-body-front.png` | `62426968c5a6e7236dcb3f325db19c036d16437947a754e840b705f770323231` |
| 254 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-body-three-quarter.png` | `998e10c13d57a7992d7d324d19bca748f74b2bff622b6ee7364c9dd01629de38` |
| 255 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-compare-back.png` | `81ce0f598a87f620b5557d5e7cf90d08fcaefed53cbc92e40b3f4c4ce4faf55f` |
| 256 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-compare-front.png` | `bcc9a96c215c82f95dcdc33f342d367b3acf4344260a9166c10e4f76f00777fd` |
| 257 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-shoulders-back.png` | `713af33d22cd8bb9ecafc09f29a4469e77796a6f2c24a0ac7e1a23c80cad7f30` |
| 258 | `docs/missions/h1-59/evidence/step8d55/pics/step8d55-shoulders-front.png` | `8a382f8567f645e5c4b1fb214dd1b26ca226c5b427f8788da8be8ee3dbe14d68` |
| 259 | `docs/missions/h1-59/evidence/step8d55/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 260 | `docs/missions/h1-59/evidence/step8d55/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 261 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-back-dot-16px.png` | `21d76f9baac4a124452f7d729ee9fe421edf09b9a9baeb7e670629251ebc9a4f` |
| 262 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-body-back.png` | `9ebdf1dea2fb38a93c76faa69f3769f081b58ef0e1c3076a86993c7d3188de25` |
| 263 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-body-front.png` | `62426968c5a6e7236dcb3f325db19c036d16437947a754e840b705f770323231` |
| 264 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-body-three-quarter.png` | `998e10c13d57a7992d7d324d19bca748f74b2bff622b6ee7364c9dd01629de38` |
| 265 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-compare-back.png` | `81ce0f598a87f620b5557d5e7cf90d08fcaefed53cbc92e40b3f4c4ce4faf55f` |
| 266 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-compare-front.png` | `bcc9a96c215c82f95dcdc33f342d367b3acf4344260a9166c10e4f76f00777fd` |
| 267 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-shoulders-back.png` | `713af33d22cd8bb9ecafc09f29a4469e77796a6f2c24a0ac7e1a23c80cad7f30` |
| 268 | `docs/missions/h1-59/evidence/step8d56/pics/step8d56-shoulders-front.png` | `8a382f8567f645e5c4b1fb214dd1b26ca226c5b427f8788da8be8ee3dbe14d68` |
| 269 | `docs/missions/h1-59/evidence/step8d56/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 270 | `docs/missions/h1-59/evidence/step8d56/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 271 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-back-dot-16px.png` | `9b91a56558ca652799aca9d07546301aefd97c60cd8b00596381c41875ae0935` |
| 272 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-body-back.png` | `366da59b4d2435af4bc20fea838e657dc1497e900d8e16c85d4eba5f162c0b88` |
| 273 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-body-front.png` | `6e2d5f2c55a873d0776da6a0ef90bb9b3bebd060d4dac308c3e58b4f08a2cba5` |
| 274 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-body-three-quarter.png` | `c80384130b3b47648b5e7892a9c8b496d5d5ba724b9138919be81fcfb3a82259` |
| 275 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-compare-back.png` | `b6be2c093257d8a6fb6e6644535847623bb77553e0cd5e889a2e0a8a7ba69241` |
| 276 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-compare-front.png` | `34121f6c60c1139729ccb1eba0e57757933d0c44259ce42503d0caa56aaa8699` |
| 277 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-shoulders-back.png` | `4ff6e5860b574737fbefba2f9b3773c5c73099391af24641ad89bd9d7a3fd481` |
| 278 | `docs/missions/h1-59/evidence/step8d57/pics/step8d57-shoulders-front.png` | `e56217588c7dc4053ffec441bd0eefdeddb4027a05d3656d3d51dd03bf730079` |
| 279 | `docs/missions/h1-59/evidence/step8d57/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 280 | `docs/missions/h1-59/evidence/step8d57/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 281 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-back-dot-16px.png` | `e5c6ae52139afa838e811359d94bacddb621ac819015ed614a659fce8deb4e85` |
| 282 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-body-back.png` | `78243db2b54c7fea69200097f948df59539cf2b2712779ae5a9304b1d8f91fa0` |
| 283 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-body-front.png` | `7339aecdc22d298725f8676f4403f3e62cf5df15c35c9bdd6b3dc4af0845e040` |
| 284 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-body-three-quarter.png` | `9a387f2735f98b5c753b9c2c64ac123a9efdca6038aa30d453b62554ff349b58` |
| 285 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-compare-back.png` | `3c9bd6d37dcf9227c25a8aeea850e54e867e6b4fd6445380c5c5e94912982c9f` |
| 286 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-compare-front.png` | `490a0dd24826e753ca70c8127d6c6aadd9ff7e5478e315049e2c0215a16756be` |
| 287 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-shoulders-back.png` | `e04c4a61fe20b8c2f837d5fad13883c1aeb528404c0f58040170e1714effbaa3` |
| 288 | `docs/missions/h1-59/evidence/step8d58/pics/step8d58-shoulders-front.png` | `44ae39c85d682620378b19f9a12187c24bd5a14ef201f150ec2024a632643d4f` |
| 289 | `docs/missions/h1-59/evidence/step8d58/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 290 | `docs/missions/h1-59/evidence/step8d58/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |
| 291 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-back-dot-16px.png` | `02069acdd7a50007cd416a0d137665d35ef549d885ae17cf8ba6fdf78bd6b3bc` |
| 292 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-body-back.png` | `74b67adb788f2b2ff8bc68acc6785b11de225dd665874ded21d3b0e64459f241` |
| 293 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-body-front.png` | `896373125120c95d5adbb21a12a2386b0590287ed3ad906d3fa8554a4df406f7` |
| 294 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-body-three-quarter.png` | `65710f34666bed6742a721ea442f49f7a4e55c989eccd66b28cdd992d1f4a9ed` |
| 295 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-compare-back.png` | `4e8a7993b581c1717ae669418dba1d2c5cd2a999a34625131e8665b90dfd4618` |
| 296 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-compare-front.png` | `2ff11abaa6e0a754129d3553fc48f9d60aa13e55a4819f9fa85b5c9a1610fea7` |
| 297 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-f8-closeup-8px.png` | `ada5685ba2fc8fa6e641c7b0b5aec1c6a0dec842aa6784fed03799e44556aad2` |
| 298 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-shoulders-back.png` | `af67a48fa7e24fa87c798afd720a7d4d01c3c8fb18cfa0f24e8cf9e3b2d93890` |
| 299 | `docs/missions/h1-59/evidence/step8d59/pics/step8d59-shoulders-front.png` | `9a66819a24652832c9bf88469a764023e8fc40f7cddca0660ed99e7a9b738d96` |
| 300 | `docs/missions/h1-59/evidence/step8d59/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 301 | `docs/missions/h1-59/evidence/step8d59/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |

### D60 accepted shell — 10 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-body-back.png` | `54a15fa6319723ecc01eead00b325d2abaf4c6cde203f04dd9a2bb23840ba3c0` |
| 2 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-body-front.png` | `459a179a3575c8bc36850d4c60b30d7365ec3ffb1f0bf4505cd377e9f6f2dbbc` |
| 3 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-body-three-quarter.png` | `3bc8323195954c8d66cb7885d97ac45a7c042632bd3d0c14d67a0a31a47f2f6b` |
| 4 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-compare-back.png` | `6816e53edb909c8155e9090221b426953aff1e7a555c9e2110acfec376cf942c` |
| 5 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-compare-front.png` | `339d97251b4cd0f6cb4d221f8a2c7b4fe3f40b68ca8bd14679a5d02519156cec` |
| 6 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-f8-closeup-8px.png` | `1aae4a48399f2f189867772c98caaf5282766a497048e298c9e1f7b1187b166a` |
| 7 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-shoulders-back.png` | `8a0d453d8ce0ea777caf19a4221cab98ecdb06d9ddbb6ebc9b163e2da262359b` |
| 8 | `docs/missions/h1-59/evidence/step8d60/pics/step8d60-shoulders-front.png` | `59268743e1de3ee230d66f2729fca4007a76d4a004fefd9bcc9cb15dd79bc01a` |
| 9 | `docs/missions/h1-59/evidence/step8d60/ref/back-crop.png` | `3c937792332d0d07f4cd64c136779148336db88c15e787b20295c5a1e4432873` |
| 10 | `docs/missions/h1-59/evidence/step8d60/ref/front-crop.png` | `721f729e19f98b774c5432e49e3383470c19cea5e3fe2e4725e9488fd9b9ffcf` |

### D61 accepted assembly — 7 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-assembly-back.png` | `a69033041486d6b525de197c6e242c4c3865e27ff5801f8f35d81bcce9772838` |
| 2 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-assembly-front.png` | `5d49c3a7e382e4c1ca7ea0088383827d7bf0e7da632e78afd114e9be3015d23a` |
| 3 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-assembly-three-quarter.png` | `a44261540cbd0017e844d7676f4db05bf152f061141a298ced20f7536faef5e9` |
| 4 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-bead-set-back.png` | `489dacd238f7b62a652306c8343086ef6b069aabee4b0fdb83e3c92e372ac8b3` |
| 5 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-bead-set-front.png` | `830b12edd25debb5c7fefe77134c6cb05be7b6f22d50bf823e22185ad200cf8b` |
| 6 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-closeup-back-B08.png` | `874ede2fee4422c1b63a9923429783859d5534788fcd7090bb983b7d5aa707d7` |
| 7 | `docs/missions/h1-59/evidence/step8d61/pics/step8d61-closeup-front-F07.png` | `1874609633e0f2ddf08e221c3ad3df6a2c79fbab2fef20772b35468b2b1be8a9` |

### D62 acceptance run — 4 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/step8d62/pics/step8d62-bom-dimensions.png` | `301d807b1ba69c9ae2d46253cacfa0e50d0ebf466de90ceb08091efd060b8a7d` |
| 2 | `docs/missions/h1-59/evidence/step8d62/pics/step8d62-drawing-sheet.png` | `ac77b664d0ead17797fc9b8362bd214aef323b7e8db406783bcfa15dc928fd49` |
| 3 | `docs/missions/h1-59/evidence/step8d62/pics/step8d62-step-readback-front.png` | `80fc6e7e7ebcb267953d8954888bd1b7012c95fe9c1f067b343a741bda8c10e5` |
| 4 | `docs/missions/h1-59/evidence/step8d62/pics/step8d62-step-readback-three-quarter.png` | `ede663fd927ed65b899f781a123e87fac5f7c7868148c2a00c691c3c987bca82` |

### Phase 7 generalization — 4 pictures

| # | Repo path | sha256 |
|---:|---|---|
| 1 | `docs/missions/h1-59/evidence/phase7/pictures/phase7-bracket-drawing-sheet.png` | `5483fca52e28f62d210c657a3a9e077c58624a0f805be17abade9a0da1b6279a` |
| 2 | `docs/missions/h1-59/evidence/phase7/pictures/phase7-bracket-front.png` | `d69dba86d014205650cab30134d158b51b2b2da0b7cf487ef86fdb3daf97c1dd` |
| 3 | `docs/missions/h1-59/evidence/phase7/pictures/phase7-bracket-three-quarter.png` | `bd8de9f6ded6b7c8d6a91e2e9a6c70b1e7e94f15df45433352cd293917c0e992` |
| 4 | `docs/missions/h1-59/evidence/phase7/pictures/phase7-led-schematic.png` | `c95b074303569090f35ad9b1ccd4c8fea646cd95d674fb3fca879b00df07129c` |

---

## 9. Before and after geometry comparison

**Old broken shipped vest** (`h1-58-vest/models/vest.glb`, sha256
`705455e2ce2c009cb5a8f4eac917875d24dff62fc3d71433d9f293dfa13a2169`; Phase 4 defects and
Phase 5A trace; step7 gate refusal):

| Measure | Old shipped GLB | Old round-33 in-memory build | Accepted D60 shell | Accepted D61 assembly | Accepted D62 exports |
|---|---:|---:|---:|---:|---:|
| Triangles | 140,918 | 523,626 | 426,974 | 457,014 (426,974 + 30,040 bead) | source D61 STL same 457,014 |
| Vertices | 388,780 | 1,161,424 | 213,429 | 228,449 | — |
| Components / bodies | 125,766 | 326,142 | 1 | 31 = 1 shell + 30 beads | 31 named solids/nodes/objects |
| Watertight | **false** | **false** | **true** | **true** (all 31 bodies) | gate PASS true |
| Boundary edges | 385,110 | 1,146,938 | 0 | 0 | 0 |
| Non-manifold edges | 0 | 0 | 0 | 0 | 0 |
| Zero-area tris | 54 | — | 0 | 0 | 0 |
| Volume mm³ | 1,829,555.375707 | 435,992.2 | 400,079.2 | 437,070.00594 (gate health) | STEP readback shell 397,529.7 + beads 37,008.4 |
| Bounding box mm | 408.435 × 341.838 × 227.154 | 335.167 × 412.000 × 194.164 | 468.0 × 224.47 × 570.5 (X [-234,234], Y [-112.54,111.93], Z [0.5,571.0]) | 468.000671 × 230.752304 × 570.501061 | same D61 bbox (drawing target 468.001 × 230.752 × 570.501) |
| Holes / loops / tunnels | open 125,766-component shell | open 326,142-component shell | 30 traced loops (15 front + 15 back), 30 tunnels, genus 30 | 30 beads on 30 loops, total genus 60 | DXF readback **30 holes, 30 beads** |
| Bead/rim gap | — | — | — | 30/30 **0.000 mm** (min 0 max 0, limit 0.05) | same D61 geometry |

**Verified path:**
1. Phase 4 measured the shipped GLB FAIL: not watertight, 125,766 components (120,360
   single-face), 385,110 boundary edges, 54 zero-area triangles, volume 1,829,555.4 mm³; front
   shoulder teeth max deviation 5.819 mm, 42 reversals. Phase 4 repair experiments failed
   drift limits: manifold clean “Not manifold”; voxel remesh 4 mm drift 9.537 mm (limit
   0.3 mm), volume +174.98%, not shipped.
2. Phase 5A traced that `vest.glb` blob was stale (same 11,138,488-byte blob since Dec 13),
   while in-memory round 33 differed: symmetric Hausdorff **92.289 mm**, volume −76.17 %.
   A cut/overlap proof passed teeth 0.0127 mm, 0 reversals, edge 0.0 mm.
3. Phase 5B built the solid from the clean front mask (scale 0.6923076923 mm/px, chest
   405.0 mm, height 571.154 mm), 3.5 mm skin; Phase 5C/8x refined walls to 1.5 mm, back wrap,
   holes and beads.
4. **D60**: one gel shell, accepted hash `08eabaef...c3ff`; watertight, 1 component, 0
   boundary/non-manifold/zero-area, genus 30, 30 traced loops/tunnels, shell volume
   400,079.2 mm³; front/back hole area 35,165.5 / 33,479.1 mm²; fit 0.139–0.269 mm, band face
   angle 2.73°; shoulder/rim metrics: smallest rim radius 4.75 mm, 19 corners under 8 mm,
   largest rim turn 101.7° (D60 rim reference recorded in D61 gate).
5. **D61**: 30 closed annular beads F01–F15 / B01–B15 on the D60 outer surface, 1.5 mm wall,
   4.0 mm tube, 1.0 mm buried base (3.0 mm exposed), no shared vertices with shell; all 31
   bodies watertight, 0 boundary/non-manifold/zero-area; bead-shell gaps 30/30 0.000 mm; bead
   volumes 339.14–3560.69 mm³, total 36,990.84 mm³; bead-bead min 11.57 mm; assembly hash
   `2e3c0847...597a`.
6. **D62**: accepted D61 assembly was exported without rebuilding. STEP/GLB/3MF, DXF/SVG/PDF
   sheet, gate PASS/REFUSE, STEP readback, and four D62 pictures; DXF true measurements
   468.0007 / 570.5011 / 230.7523 mm with 0.0 mm delta to targets.

---

## 10. Generated CAD and schematic artifacts

All paths under `docs/missions/h1-59/evidence/` unless noted. Hashes are sha256.

**Vest**
| Artifact | Path | Bytes | sha256 |
|---|---|---:|---|
| D60 shell STL | `step8d60/vest-body-d60.stl` | 21,348,784 | `08eabaef0a3338e671e677f33dfed0d342d92a643fcb7e9c1355b6dcbb14c3ff` |
| D61 beads STL | `step8d61/beads-d61.stl` | 1,502,084 | `84a3feacb47198160b608eb1f31778548eb6af4f22c4ad9e99aa1e862c8f64e0` |
| D61 full assembly STL | `step8d61/vest-assembly-d61.stl` | 22,850,784 | `2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a` |
| D62 STEP | `step8d62/vest-assembly-d62.step` | 113,472,733 | `2b11027b428f5d0ef4619f40657f5b394494961e277f9a60f79a70ae8e300c61` |
| D62 GLB | `step8d62/vest-assembly-d62.glb` | 8,227,544 | `a3f0f81c5fa1b26a61ef8c6be3e0db66b783811a0a3ad977e96378ad8af1a8d6` |
| D62 3MF | `step8d62/vest-assembly-d62.3mf` | 6,064,658 | `c6e55b918006a200b873e19a2699c445922c298a779197acf29ccb81dc13407b` |
| D62 drawing DXF | `step8d62/vest-acceptance-d62.dxf` | 326,650 | `6ce343de916f045dc44ebdf7c16548ff5438a6bf448e6a05bd5f93c244195fdf` |
| D62 drawing SVG | `step8d62/vest-acceptance-d62.svg` | 158,305 | `c27514283ae0da7c540be97440dd37eaeffcacd2ee6d3e238fc6ddc94d7c223d` |
| D62 drawing PDF | `step8d62/vest-acceptance-d62.pdf` | 57,757 | `eb88d4703fcbacf0b1718dd539bf07e4caec996bbee7a50724526bc1abce6116` |

**STEP note:** the 113.47 MB STEP file exceeds GitHub's 100 MB file limit and the mission
50 MB git limit; it is **not in git** (`kept_out_of_git: true` in `exports-d62.json`). It stays
in the cloud workspace at `docs/missions/h1-59/evidence/step8d62/vest-assembly-d62.step`
(hash above). Exact geometry is carried in committed STL/GLB/3MF.

**Bracket (Phase 7)**
| Artifact | Path | Bytes | sha256 |
|---|---|---:|---|
| Bracket STEP | `phase7/product/bracket.step` | 35,376 | `2becf9cdce6eac430a89aac46844b02864b61a1229d425163c7bfb64c39632c2` |
| Bracket STL | `phase7/product/bracket.stl` | 51,684 | `5b13c5bc3a9fce6203f7f487beeb31ffb8eaba16e3d4dfb20c895bdf5d855a26` |
| Gated copy | `phase7/product/bracket-gated.stl` | 51,684 | `5b13c5bc3a9fce6203f7f487beeb31ffb8eaba16e3d4dfb20c895bdf5d855a26` |
| Drawing DXF | `phase7/drawing/bracket.dxf` | 42,413 | `d7f6a2ff49e897361cbe85d90014a545f1d8cb9e8479cd99806f8da9ade4fab1` |
| Drawing SVG | `phase7/drawing/bracket.svg` | 1,066 | `dcfa0f200dc99fedec1258027e26d175dfd48c7354e9516b2724012ff02dcede` |
| Drawing PDF | `phase7/drawing/bracket.pdf` | 1,635 | `c61a225a2f0839da08bf13768f37b75ff6fea760f3ea8e6b3a56b1f033ab4903` |

**LED indicator schematic (Phase 7)**
| Artifact | Path | Bytes | sha256 |
|---|---|---:|---|
| Netlist JSON | `phase7/schematic/led-indicator-netlist.json` | 2,047 | `98d0aeb173f20a93ce4f62dded1b9f9611fde09df166e33e25f982ece0193e12` |
| Schematic SVG | `phase7/schematic/led-indicator.svg` | 9,742 | `002de1fc861949b6c60ccb631244663198e20780fb383411199f74985d49cb3d` |
| Schematic PNG | `phase7/pictures/phase7-led-schematic.png` | 128,102 | `c95b074303569090f35ad9b1ccd4c8fea646cd95d674fb3fca879b00df07129c` |

Also saved: `phase7/product/bracket-bad.stl` (one face removed, sha256
`0dc1eaee6181f171d49922d8265d1353c6dfc54f8ba70d8ad1999d2aee3c796d`) used for REFUSE proof.
The Phase 2 CAD artifact (`evidence/08-cad/bracket.step`, 60×40×20 box, 8 mm hole) is earlier
tool evidence, distinct from the Phase 7 120×60×16 mounting bracket.

---

## 11. Validation results

### 11.1 Every gate run with its recorded exit code

Pass/refusal records are in the committed JSON/exit files; intermediate dev gate pass exits 1
are failed custom gate checks (not export-gate refusals). No failed check is hidden.

| Stage / input | Pass/export exit | Refuse exit | Record / result |
|---|---:|---:|---|
| Step 7 shipped `models/vest.glb` | — | **2** | `watertight false; component_count 125766 (need 1); boundary_edges 385110 (need 0); is_volume false; zero_area_triangles 54 (need 0)` |
| Step 7 `exports/vest-step2-shell.stl` | — | **2** | `component_count 2 (need 1)` |
| Step 7 `exports/vest-hardware.stl` | — | **2** | `component_count 6 (need 1)` |
| D12 gate (`vest-whole-grid-d12.stl`) | **0** | **2** | pass stdout PASS; refuse on `vest-hardware-full.stl` `component_count 6` |
| D14 gate | **0** | **2** | pass stdout; refuse hardware 6 |
| D15 gate | **1** | **2** | pass gate JSON `pass:false`; refuse 2 |
| D16 gate | **1** | **2** | pass gate JSON fails; refuse 2 |
| D18 gate | **1** | **2** | `gate-d18.json` fails; refuse 2 |
| D19 gate | **1** | **2** | `pass:false`, rims_all_pass false; refuse 2 |
| D20 gate | **1** | **2** | `pass:false`, exit 1; refuse `component_count 6` exit 2 |
| D21 gate | **1** | **2** | `pass:false`, exit 1; refuse 2 |
| D22 gate | **1** | **2** | `pass:false`, exit 1; refuse 2 |
| D23 gate | **1** | **2** | `pass:false`, exit 1; refuse 2 |
| D25 gate | **1** | **2** | pass exit 1; refuse 2 |
| D36 gate | **1** | — | `gate-d36.json pass:false`, exit 1 |
| D40 intermediate gate | **0** | — | `gate-d40.json pass:true`, 43 bodies / 42 beads, min gap 0.0666 mm |
| D61 bead/assembly gate | **0** | — | `step8d61/gate-d61.json pass:true`, 11/11 checks true |
| D62 accepted assembly `vest-assembly-d61.stl` (`expect_components:31`) | **0** | — | verdict PASS, reasons `[]`, 31 components, 457,014 tris, watertight, bbox 468.000671×230.752304×570.501061; dest sha `2e3c...597a`; **note:** generic observation layer still recorded `_observation.verdict FAIL` reason `mesh.single_component` because it applies the old single-component check to a 31-body gate PASS |
| D62 beads-only `beads-d61.stl` (`expect_components:31`) | — | **2** | `component_count 30 (need 31)` |
| Step 8E back panel `back-panel-holes.stl` | **0** | — | PASS, 1 component, 22,720 tris; explicitly “gate mechanism on panel, not finished vest” |
| Step 8E finished `vest-full-d4.stl` | — | **2** | `watertight false; component_count 211 (need 1); nonmanifold_edges 246 (need 0); is_volume false` |
| Step 8E hardware `vest-hardware-full.stl` | — | **2** | `component_count 6 (need 1)` |
| Step 8E2 finished solid health (teeth disabled) | **0** | — | PASS, 624,268 tris, 1 component, volume 865,720.24 mm³; explicitly health-only |
| Step 8E2 hardware | — | **2** | `component_count 6 (need 1)` |
| Phase 7 bracket `bracket.stl` | **0** | — | PASS, reasons `[]`, dest sha `5b13...5a26`, 16/16 teeth spans deviation 0, rev 0 |
| Phase 7 bad bracket `bracket-bad.stl` | — | **2** | `watertight false; boundary_edges 3 (need 0); is_volume false` |

### 11.2 Teeth detector and rim measurements

- Old shipped vest round 33, front/top span 0.05–0.35: **FAIL** — max deviation
  **5.8189 mm**, RMS 2.321 mm, **42 reversals** (`phase-4/ragged-vest.json`). Smooth test
  cylinder: **PASS** — max 0.0 mm, RMS 0.0 mm, 0 reversals (`ragged-cylinder.json`).
- Cut proof: teeth **PASS** — max 0.0127 mm, RMS 0.0072 mm, 0 reversals, 4,616 columns at
  0.025 mm/px; cut edge vs curve 0.0 mm (962 vertices); welded proof watertight 1 component
  (`phase-5a/cut-proof.json`).
- Step 8A2 and Step 8D rim teeth: back opening rims **STEPPED**, shoulder edges, hem edge and
  shoulder hole rims **SMOOTH** (rejected intermediate, recorded in JSON).
- D61 rim teeth: **true** — 30 loops, inner rings match stored loops; wall 1.5 mm, tube height
  4.0 mm, buried base depth 1.0 mm; D60 rim reference smallest radius 4.75 mm, 19 corners
  under 8 mm, largest rim turn 101.7° at 2.0 mm resample.
- Step 8E/8E2 finished silhouette teeth branch: **FAIL** — max deviation **322.1844 mm**,
  RMS 62.2921 mm, **84 reversals**; this finished D4 solid was never accepted.
- Phase 7 bracket gate: **16/16 PASS** teeth spans, max deviation 0.0 mm, 0 reversals.
- D60/D61 30-loop per-rim measurements: 30 loops traced / 30 total; 15 front + 15 back; D60
  front hole area 35,165.5 mm², back 33,479.1 mm²; D61 30 beads each watertight with 0
  boundary/non-manifold/zero-area edges, base-ring-to-shell gap **0.0 mm for all 30**,
  min/max 0.0/0.0 (limit 0.05), bead-bead min 11.5696 mm; bead volume min 339.14 / max
  3560.69 / total 36,990.84 mm³. Per-bead fields for F01–F15 (front) and B01–B15 (back),
  all 30: buried base depth 1.0 mm, tube height 4.0 mm, exposed height 3.0 mm, wall 1.5 mm,
  watertight true, winding consistent true, 0 boundary edges, 0 edges with >2 faces, 0
  zero-area triangles; triangle faces per bead range 360–2,984. D62 DXF contains 30 hole
  entities and 30 bead entities.
- Rejected D4/D4full per-rim check for history: 14 panel rims passed in `(u,z)` space (max
  step 0.0258 mm, 0 reversals, max residual 0.01998 mm per independent checker) but the full
  solid failed visual check (torn-looking opening edges, missing back beads) and teeth branch,
  so it was not accepted.

### 11.3 Checker and acceptance results

- **D60 weld/rim check:** saved STL is 2-manifold at 4- and 5-decimal vertex match; Euler 60,
  genus 30; 30 loops traced; no extra weld applied (0.001 mm grid collapses real vertices).
- **D61 gate:** 11/11 checks true, hash chain tail `841ace5a7ed440ae8b91ad30f73c57a258f084d563e67bea78c202b316e8c74c`;
  31 bodies, 30 beads, gap summary 30 min 0 max 0.
- **D62 acceptance run:** exports exit 0, elapsed 59.5 s; STEP readback 31 solids / 31 named
  products, 45,908 tessellated triangles, bounds [-234.021, 234.019] × [-115.628, 115.179] ×
  [0.464, 570.998]; gate PASS 0 / REFUSE 2; drawing checks all 10 true (DXF `$INSUNITS=4`,
  dimensions match 0.0 mm delta, holes 30, beads 30, D60 areas present, BOM present); four
  pictures present and inspected; report `H1-59-VEST-ACCEPTANCE.md`.
- **Phase 7 own check:** `checks/phase7-own-check.json` `pass: true`, **20/20 checks true**.
- **Phase 7 final check:** `checks/phase7-final-check.json` `pass: true`, **9/9 final checks
  true** (own checks, vest untouched, critical evidence untouched, persistence identical,
  resume manifest, registry both passes, all workers ok, registry has schematic, health tools
  ok). Evidence manifest 76 files.
- **Independent checker agent (Phase 7, read-only):** re-read saved files, re-hashed, inspected
  all four pictures, compared report: **PASS on all 9 items**, no mismatches and no false
  claims. It noted the manifest lists 76 files excluding itself, and reuse/isolation/persistence
  have JSON/log records rather than pictures.
- **Earlier independent checker (D4/D4full, rejected):** found torn-looking opening edges and
  missing back beads; led to rejection, not hidden.
- **Vest untouched (Phase 7):** 653 files before/after, tree sha256
  `6a8c23a519d2ec1f16813a13b7d0737fe210dbffaba9850fca1bcd1161f363b0` identical; critical
  D61/D62 evidence hashes identical.

---

## 12. Performance measurements actually recorded

**Phase 2 (`evidence/13-performance.json`; one worker process per row, cold includes import,
peak RSS sampled every 4 ms; budget marked 2,000 ms per edit in that bench):**

| Worker | Operation | Wall ms | CPU ms | Peak RSS MB | Every edit? |
|---|---|---:|---:|---:|---|
| cad | cold start (`health`) | 2,469.6 | 2,906.4 | 399.4 | no |
| mesh | cold start (`health`) | 838.1 | 1,201.8 | 106.0 | yes |
| vision | cold start (`health`) | 255.7 | 493.2 | 79.6 | yes |
| draw | cold start (`health`) | 682.8 | 893.7 | 67.7 | yes |
| cad | `make_part` (boolean + fillet + STEP + STL + measure) | 2,309.6 | 2,723.5 | 446.8 | no |
| mesh | `boolean` | 825.7 | 1,280.2 | 109.2 | yes |
| vision | `difference` | 320.6 | 837.2 | 107.1 | yes |
| draw | `drawing` (DXF + SVG + PDF + check) | 660.2 | 927.1 | 68.4 | yes |

**Phase 3 warm CAD (`evidence/phase-3/warm-cad.json`):** cold call **2.647 s**; warm call 1
**1.981 s** (starts supervisor), warm call 2 **0.056 s**, warm call 3 **0.051 s**, same pid
true, peak RSS **450.4 MB**; idle timeout 2.0 s exited at 2.0 s; restart `health` ok in
**1.817 s**. Phase 3 report notes warm call 2 is 47× faster than cold.

**Phase 4 observation:** automatic front+3q render pair **21.9 s**; whole `mesh inspect`
including renders + record **25.5 s**; ragged-edge call 8,448.59 ms; cylinder ragged call
288.67 ms.

**Phase 7 saved call timings (`elapsed_ms` from committed JSON):** bracket `cad make_part`
**159.64 ms** worker time, `cad measure_step` **18.53 ms**, `mesh inspect` **7.57 ms**,
`mesh export_gate` PASS **921.94 ms**, REFUSE **6.88 ms**, `draw check_dxf` **14.47 ms**,
`draw schematic` **6.95 ms**; registry `--probe` call 7.61 ms server time (wall includes
process). Persistence logs show individual operation `elapsed_ms` (clean steps 4,769.1;
2,735.8; 2,391.5; 1,417.5; 1,283.2 ms) and resumed steps (2,429.0; 1,840.2; 1,182.0; 659.0;
1,337.0 ms); kill occurred 0.35 s into `cad make_part` after the `CadStart` marker.

**D62:** exports all three formats **59.5 s**; STEP readback render **30.4 s**; export gate
PASS elapsed **7,235.45 ms**, REFUSE **119.36 ms**; STEP readback render 30.4 s.

**Registry probe (Phase 7):** ran two full engineering suites and five health probes; log
shows both passes OK and all healthy. Exact wall time was not saved in the log; the Phase 7
report records “about 7 minutes” and that it exceeded one 5-minute foreground command, so this
is approximate, not a precise benchmark.

**Not measured (explicitly):** total D60 and D61 build wall times are not recorded in their
saved JSON reports; registry probe exact duration is not recorded; Phase 7 persistence total
wall time is not recorded (only individual step times above); memory use after Phase 3 was not
recorded for later phases; JS test baseline time was measured (737 s) and typecheck baseline
45 s; current typecheck/test run times are in section 13.

---

## 13. Regression results

### 13.1 JavaScript (full repository) baseline and current

Saved baseline `docs/missions/h1-59/evidence/15-baseline-js.txt`, measured at
`7177d648136af8ebda018f3692acf4fa1a2a9abb` after `npm ci` (exit 0, 1,002 MB):

| Check | Baseline at `7177d648` | Current run at `28bbc03a` |
|---|---|---|
| `npm test` | 4,186 tests: **4,138 pass, 15 fail, 33 skipped**, exit 1, 737 s | 4,239 tests: **4,191 pass, 15 fail, 33 skipped**, exit 1, 802.9 s |
| `npm run typecheck` | **9 errors**, exit 2, 45 s, all in `src/core/projects/flagship/` (`Specification.ts` 1, `TestChecks.ts` 7, `spec/PendantSpecification.ts` 1) | **0 errors, exit 0** (TSC_EXIT=0) |

Baseline failing test names (runner lists 14 named tests plus 1 nested subtest; total `fail 15`):
`credential-exposure` (provider credential in workflow), `foundry-m25c` (handbags nodes),
`foundry` (source order), `genesis-interface` ×2 (placeholder overlay / interactive controls),
`h1-4-internal-engineering` (path outside src/tests), `mission11-integration` ×2 (composer
documents / control tab), `neural-multiverse` (V2 evidence matches source),
`self-change-awareness` ×2 (journal format/playbooks), `streaming-persistence` ×2 (delta
flush / durable turn), `supabase-config` (remembered skip). None is in the Python engineering
workers. Phase 1 attempted tests before `node_modules` existed and recorded NOT RUN; the
later `15-baseline-js.txt` is the confirmed measured baseline.

Current run note: this current full `npm test` and `npm run typecheck` were started from
`28bbc03ac04e3d611b9b0786cf351490072933c3` with the present `node_modules`; raw logs were
read back for the counts above and below. (See section 13.2 for exact current summary.)

Current full run from `28bbc03ac04e3d611b9b0786cf351490072933c3` finished with exit 1: **4,239 tests, 4,191 pass, 15 fail, 33 skipped, 0 cancelled, 0 todo**, duration **802,914.88 ms (802.9 s)**, suites 45. The 14 named failure locations are the same set as baseline (`credential-exposure`, `foundry-m25c`, `foundry`, `genesis-interface` x2, `h1-4-internal-engineering`, `mission11-integration` x2, `neural-multiverse`, `self-change-awareness` x2, `streaming-persistence`, `supabase-config`); the additional nested subtest gives `fail 15`. No new failing test location appeared. The current tree has 53 more test cases than the 4,186 baseline. Current `npm run typecheck` (`tsc -b --force`) finished exit 0 with **0** `error TS` lines.

### 13.2 Engineering Python tests (current)

- Total engineering test files: `test_workers.py` (19 tests), `test_observe.py` (14 tests),
  `test_workspace.py` (21 tests) = **54 tests**.
- Phase 2: `test_workers.py` 19 tests all pass, 17 s.
- Phase 3: isolation/workspace run `isolation-tests.txt`: **Ran 40 tests in 107.401 s, OK,
  exit 0** (before Phase 4 observation tests were added).
- Phase 7 registry probe: two full engineering suites: `tests pass 1: pass (OK)`,
  `tests pass 2: pass (OK)`; all five worker health probes ok (`registry-probe.stdout`).
- Targeted re-check after workspace `obs-*` state fix: `test_observe.py` **14 tests OK**;
  `test_workspace.py` **21 tests OK**.
- No engineering test failure is recorded in the saved final evidence.

---

## 14. Known limitations, honest and complete

1. **Vest is not one moulded piece.** D61/D62 is a 2-part assembly of 31 separate closed
   bodies: 1 gel shell + 30 annular beads. The 43-bead one-piece flat route was explored
   (Phase 5C/8B) and is **deferred / not accepted**; the wrapped D60/D61 30-bead route is the
   accepted benchmark.
2. **Hardware rings not part of vest acceptance.** Six torus rings were explored separately
   (Phase 5C/8C) on the gel but are **not** in the D61/D62 31-body assembly; no metal hardware,
   eyelets or findings are modelled/accepted.
3. **EEG pendant not part of vest acceptance.** The `eeg-sensor-pendant` workspace project
   exists as a seeded reference, but no pendant acceptance run is included here.
4. **Vest STEP is faceted.** D62 STEP is a 0.30 mm genus-preserving simplified B-rep per body,
   not exact STL geometry; readback volumes/bounds differ slightly (shell 397,529.7 vs STL
   400,079.15 mm³; beads 37,008.4 vs 36,990.85 mm³). Readback 45,908 triangles vs exact
   457,014. `surfacecurve_mode_set` is false (file still writes/reads valid 31 solids).
5. **STEP file not in git.** 113,472,733 bytes exceeds GitHub's 100 MB limit and the mission
   50 MB limit; it stays in the cloud workspace only. Exact geometry is in STL/GLB/3MF.
6. **GLB is untextured.** It carries 31 named nodes/geometries and exact geometry, Y-up
   metres, but no materials/textures; “green gel”/“gold beads” are colour notes, not validated
   manufacturing materials.
7. **Bracket is a single solid with one bore.** Phase 7 bracket is 120×60×16 mm, one 14 mm
   through bore, four 5 mm vertical fillets, no bolts/nuts/second part; front render is a thin
   120×16 edge elevation.
8. **Schematic is not KiCad.** The LED indicator is a validated structured netlist (6
   components, 4 nets, 12 pins, 8 checks) plus SVG/PNG presentation; no KiCad ERC/DRC, PCB
   layout, footprint library validation or native schematic file.
9. **Bracket drawing has one plan view** with four dimensions; no detail/section/tolerance
   manufacturing drawing. D62 vest drawing has four orthographic silhouette views, BOM and
   dimensions, but is a presentation/check sheet, not a manufacturing detail drawing with
   tolerances/sections.
10. **15 pre-existing JS test failures and 9 pre-existing typecheck errors were on baseline.**
    Current typecheck now exits 0 with 0 errors; current JS suite result is in section 13.1
    (pre-existing failures are not fixed by H1.59 if still present).
11. **Rim corners remain under the 8 mm reference target.** D62 saved check records D60 rim
    smallest radius 4.75 mm, 19 corners under 8 mm, largest turn 101.7°; accepted D61 beads
    follow the stored loops. This is an honest geometry measurement, not a hidden pass.
12. **Observation limits.** Self-intersection and thin-wall checks are capped (2,000 and
    50,000 faces) and return UNKNOWN on large meshes; hole detection only sees boundary loops
    on open shells, not drilled holes in a closed solid; auto-render of the old vest took
    21.9 s; repair attempts failed drift limits (9.537 mm vs 0.3 mm) and were not shipped.
13. **D62 gate pass observation mismatch.** The 31-body D62 gate result PASS is correct for
    `expect_components:31`, but the generic observation layer recorded `mesh.single_component`
    FAIL (`_observation.verdict FAIL`) because it still checks for one component by default.
    This is visible in `step8d62/gate/gate-pass.stdout.json` and is not hidden.
14. **Native FreeCAD, Blender and KiCad remain deferred.** No headless/self-contained path
    was proven in this environment; Phase 2–7 used Python/OCP, headless renderer and
    structured netlist. True native `.FCStd`, Blender, KiCad/QElectroTech, IFC and BIM
    integrations are not done.
15. **Single front reference for the vest.** Hidden geometry cannot be measured from one
    front photo; D60/D61/D62 use the accepted front-mask scale and documented assumptions,
    not multi-view photogrammetry. No production hardware, stitching, moulding or material
    checks were performed.
16. **Phase 7 persistence proof scope.** Only a kill during `cad make_part` was tested; other
    stages were not separately killed. Resume hash equality excludes auto-observation `obs-*`
    scratch previews (timestamped) from `state_hash()` while hashing artifacts, history and
    checkpoints. The probe total time was approximate (~7 min), not precisely instrumented.

---

## 15. Remaining work

- **One-piece moulded vest route:** the old flat 43-bead / one-component route is deferred; if
  the product must be a single moulded piece, unify or redesign the beads and shell and rerun
  the full gate, teeth, rim and visual acceptance. Current accepted vest is 31 separate
  bodies.
- **Hardware rings on the gel:** place/validate the six rings on the accepted wrapped gel and
  decide whether they belong in the product or BOM; they are not in D61/D62 acceptance.
- **EEG pendant acceptance:** run a pendant product acceptance (own geometry, exports, gate,
  drawings, pictures) before claiming the mission covers the pendant.
- **Pre-existing JS/test hygiene:** if the current suite still has the pre-existing 15
  failures, fix or formally accept them; current typecheck is 0 errors (baseline had 9).
- **Observation scalability:** replace capped self-intersection and thin-wall checks with
  spatial-index/BVH checks for large meshes; improve repair (watertight wrap + projection);
  cache or coarsen auto-observation renders for interactive edits; detect drilled small holes
  in closed solids.
- **Rim/corner and manufacturing fidelity:** if 8 mm rim corners or manufacturing tolerances
  are required, refine the D60/D61 loops and produce a detail drawing; current sheet is a
  check/presentation sheet.
- **High-fidelity STEP and native adapters:** if an exact/tolerance-controlled STEP is needed
  beyond the 0.30 mm faceted B-rep, build it separately and keep the 113 MB file outside git;
  native FreeCAD/TechDraw, Blender, KiCad/QElectroTech and IFC remain future integrations.
- **D62 observation check cleanup:** make the generic observation layer understand
  `expect_components` so the 31-body PASS no longer also records a `mesh.single_component`
  FAIL.
- **Final report follow-through:** commit/push this section 15 report, record its full SHA,
  and close the mission journal.

---

## Section 14 definition-of-done checklist (honest)

The mission section 14 items evidenced by the phase reports; “done” means the committed
evidence supports it, “not done” means it is explicitly not achieved.

| # | Definition-of-done item | Mark |
|---:|---|---|
| 1 | Baseline audit, environment limits, starting branch/SHA, tool/license matrix recorded | **Done** |
| 2 | Pinned CPU-only runtime; build123d/OCP, trimesh/manifold3d, OpenCV headless, ezdxf/svgwrite/reportlab and headless renderer integrated and tested | **Done** |
| 3 | Per-project workspace isolation, shared workers, capability registry, checkpoints/resume/rollback and persistence | **Done** (Phase 7 kill/resume proof passes) |
| 4 | Observation per operation: measured numbers, pictures, defect/teeth detection, refusal gate, rollback report | **Done** (with capped UNKNOWN checks documented) |
| 5 | Engineering drawings/netlist/schematic from real model dimensions; DXF/SVG/PDF/PNG evidence | **Done** (structured netlist + SVG/PNG; not native KiCad) |
| 6 | Vest rebuilt from broken shipped export to D60 one shell: watertight, 1 component, genus 30, 30 traced loops/tunnels | **Done** |
| 7 | D61 30 beads as closed bodies on the D60 shell; 30/30 gaps 0.000 mm; 31 bodies watertight | **Done** |
| 8 | D62 acceptance: STEP/GLB/3MF exports, export gate PASS exit 0 and REFUSE exit 2, drawing sheet with DXF readback, pictures and report | **Done** (with STEP kept outside git and faceted/GLB untextured limits noted) |
| 9 | D60, D61, D62 pictures with paths and sha256, inspected; rejected attempts marked | **Done** |
| 10 | Phase 7 generalization: bracket CAD + gate PASS/REFUSE + drawing + pictures; LED schematic; cross-project reuse/isolation; vest untouched | **Done** |
| 11 | Phase 7 independent read-back checker pass and final checks | **Done** (9/9 checker items PASS; 20/20 own checks; 9/9 final checks) |
| 12 | Regression baseline and current evidence: engineering tests 54 OK; JS baseline 4,138 pass / 15 fail / 9 typecheck errors; current run 4,191 pass / 15 fail and typecheck 0 errors | **Done for measurement; full JS suite is still not clean (15 pre-existing failures remain)** |
| 13 | One-piece moulded vest route (43-bead flat route) accepted | **Not done** (deferred; accepted vest is 1 shell + 30 separate beads) |
| 14 | Metal hardware rings on the gel and EEG pendant accepted | **Not done** (rings explored separately, not in D61/D62; pendant only seeded reference) |
| 15 | Pre-existing JS test failures fixed | **Not done** (baseline 15 fail, current 15 fail; not fixed by H1.59) |
| 16 | Section 15 final report written from committed evidence and pushed | **Done in this file; final push SHA reported in chat** |

---

### Reproduce the evidence

- `docs/missions/h1-59/PHASE-1-AUDIT.md` … `PHASE-8D6-WHOLE-GRID.md`,
  `PHASE-7-GENERALIZATION.md`, `H1-59-VEST-ACCEPTANCE.md`.
- Evidence tree `docs/missions/h1-59/evidence/` (including `phase7/phase7-evidence-manifest.json`,
  `step8d60/`, `step8d61/`, `step8d62/`).
- Engineering proofs and tests under `engineering/proofs/` and `engineering/tests/`;
  runtime manifest `engineering/runtime/requirements-engineering.txt`; registry
  `engineering/capabilities/registry.json`.
- D62 STEP file is intentionally absent from git; see section 10.
