# H1.59 — Universal Visual Engineering Environment

## Phase 3 — The universal workspace, and eyes on the output

**Status:** Phase 3 complete. A headless renderer and a DXF plotter are working
and every picture was opened and checked. A warm CAD process serves repeat calls
in about 56 ms. One service layer, one command line, checkpoints, resume, a
runtime registry gate and project locks are in place. Two real projects exist.

| Item | Value |
| --- | --- |
| Mission | H1.59 — LÉLU Universal Visual Engineering Environment |
| Phase | 3: workspace and visual check |
| Date | 2026-12-15 (UTC) |
| Mission branch | `mission/h1-59-universal-visual-engineering` |
| Base | `089b73e6dc87406d4ffaf42f625b243059c39709` (Phase 2) |
| Push | None. Local commit only. |

---

## A. See what you made

### `render/mesh_png`

`engineering/workers/render_worker.py`, operation `mesh_png`. It loads an STL or
GLB with trimesh, projects every triangle with an orthographic camera, fills a
numpy z-buffer, shades each face by its normal against a headlight, and writes a
PNG at a stated millimetres-per-pixel scale with a caption.

- Views: `axis` = front, back, left, right, top, bottom, or `azimuth` + `elevation`.
- Up axis: `z` for CAD files (STL), `y` for glTF files (GLB). It is chosen from
  the file extension and can be set with `up`.
- The caption states the view, the triangle count, the model size and the scale.

### `draw/dxf_png`

Operation `dxf_png`. It reads the DXF back with ezdxf and plots lines,
polylines, circles, arcs, text and dimension geometry to a PNG at the same scale
rule. The output has a caption with the primitive count, the extent in
millimetres and the scale.

### Pictures, opened and checked

All under `docs/missions/h1-59/evidence/phase-3/`. I opened every one.

| Picture | What I see |
| --- | --- |
| `bracket-front.png` | A smooth grey 60 × 20 mm rectangle at 0.2 mm/px; the 16 mm hole runs along Z so it is hidden from the front, and the fillets show only as faint shading at the left and right ends. |
| `bracket-3q.png` | A rectangular block seen from azimuth 35° and elevation 25°, with a clear round hole on the top face and rounded vertical edges; shading separates the top from the sides. |
| `plate-top.png` | The mesh boolean result from above: a 60 × 40 mm rectangle with a clean dark circle in the middle (the 16 mm hole through the plate). |
| `plate-3q.png` | The same plate from azimuth −40° and elevation 30°, showing the top face with its hole and two shaded side faces. |
| `bracket-dxf.png` | The DXF plotted back: a 60 × 20 rectangle, a circle, dimension lines above (30.00), left (20.00) and below (60.00), and a diameter line across the circle (Ø16.00) in red text. |
| `vision-overlay.png` | The H1.58 photo of the green slime vest on the left; on the right the white mask with a green contour around the gel web, a red bounding box, and the label 477.4 × 631.2 mm. |
| `vest-round33-front.png` | The round 33 vest from the front: a sleeveless gel top with organic bays, round nodes on the chest and drip tips at the hem, 408 × 227 mm in view at 1.0 mm/px. |
| `vest-round33-3q.png` | The same vest from azimuth 30° and elevation 15°: the torso curvature, the straps over the shoulders and the front bays with their holes. |

**Defects found by looking, and fixed before moving on**

1. The first `mesh_png` runs drew the view name on top of the first caption
   line, so the words overlapped. Fixed: the view name is part of the caption.
2. The first vest render came out as a flat ellipse ring. Cause: the GLB uses
   **Y up** (glTF convention) and the renderer assumed Z up, so "front" showed
   the plan view. Fixed: the renderer picks the up axis from the file type.
3. Before that, two code errors stopped the renderer: a wrong depth index in the
   rasteriser and a bad list concatenation in the DXF plotter. Both fixed.

No picture was empty and no picture had a wrong scale after these fixes.

---

## B. Warm CAD

`engineering/service/supervisor.py` starts one CAD process that imports the CAD
worker once and answers JSON requests over a UNIX socket at
`.lelu-engineering/shared/registry/cad.sock`. It has a `health` call, a `status`
call, an idle timeout (default 120 s) and a clean exit: the socket and pid file
are removed, and the next request starts a fresh process.

Measured by `engineering/tests/bench_warm_cad.py`, real output in
`evidence/phase-3/warm-cad.txt`:

| Case | Wall time |
| --- | --- |
| Cold call (fresh worker process: interpreter + OCCT import + `make_part`) | **2.647 s** |
| Warm call 1 (starts the supervisor) | 1.981 s |
| Warm call 2 | **0.056 s** |
| Warm call 3 | **0.051 s** |
| Same process for all three warm calls | true |
| Warm process peak RAM | **450.4 MB** |
| Idle timeout (limit 2 s) | exited 2.0 s after the last call |
| Clean restart after the idle exit | new pid, `health` ok in 1.817 s |

Warm call 2 is 47× faster than a cold call. The supervisor serves `cad` only.

---

## C. The universal workspace

Code: `engineering/service/workspace.py`, `cli.py`, `supervisor.py`, and the
wrapper `engineering/bin/lelu-eng`.

### Service layer

`workspace.call(project_id, group, operation, params, runner=None)` is the one
entry point. In order it:

1. checks the project id is one safe path segment,
2. creates the project layout under `.lelu-engineering/projects/<id>/`
   (`references`, `specs`, `constraints`, `models`, `geometry`, `drawings`,
   `schematics`, `measurements`, `validation`, `observations`, `exports`,
   `notes`, `checkpoints`, `project.json`, `history.jsonl`),
3. reads the capability registry and refuses an unhealthy tool,
4. takes an exclusive lock on the project,
5. calls the worker as a process (or through the warm supervisor),
6. appends `history.jsonl` and writes one record in `validation/`.

### Command line

```
lelu-eng <group> <operation> --project <id> [--in file.json] [--out file.json]
                               [--warm] [--probe] [--idle SECONDS]
lelu-eng checkpoint --project <id> --name NAME
lelu-eng resume     --project <id> --name NAME
lelu-eng project create|show --project <id>
lelu-eng projects list
```

Groups: `cad`, `mesh`, `vision`, `draw`, `render`. The wrapper finds the
repository from its own path, so it works from any working directory. I ran it
from `/tmp` and from `/`.

### Persistence and resume

- `checkpoint` writes `checkpoints/<name>.json` with a `state_hash` (sha256 over
  every state file's path and sha256), the file list, the sizes and the last
  20 history events. It is written to a temporary file and moved into place, so
  a reader never sees a half-written manifest.
- `resume` re-hashes every state file, reports missing, changed or new files,
  and returns the same `state_hash`.
- State excludes `.lock`, `history.jsonl`, `validation/` and `checkpoints/`,
  because those change on every call.

**Killed and resumed** (`evidence/phase-3/resume-after-kill.txt`): a process
checkpointed `killed-mid-run` and was killed with `kill -9`. A fresh
`lelu-eng resume` returned
`state_hash 0a091f0894e47cd006e304b91586aa9adb068d4c71af57488198cacb97454fc1`,
`matches_manifest: true`, 4 files checked — the same hash as the checkpoint.

### Registry gate

`check_registry(group)` reads `engineering/capabilities/registry.json` at run
time. It refuses when no tool serves the group, when a tool is marked
`health_status != "ok"`, or when a live `--health` probe of the worker fails.
Probe results are cached in `.lelu-engineering/shared/registry/probe-state.json`
for a TTL of 600 s (`LELU_ENG_PROBE_TTL`), and `--probe` forces a fresh probe.
The error message names the tool and the registry state, for example:

```
the registry marks trimesh+manifold3d as health_status='failed'; refusing a mesh operation
```

### Locks

Two writes to one project cannot corrupt it. Each call takes an exclusive
`fcntl.flock` on `.lelu-engineering/projects/<id>/.lock` for the whole write
(worker call, validation record, history append). The kernel releases the lock
when the process exits, even after a crash, so a dead writer cannot block the
project. Multi-file state is written through a temporary file and `os.replace`.
Tested: a CAD write and a render write started at the same time both succeeded,
every line of `history.jsonl` stayed valid JSON, `project.json` stayed valid,
and a checkpoint after both still verified. A killed lock holder does not block
the next call.

---

## D. Two real projects

Created by `engineering/service/seed_projects.py`.

| Project id | Name | Model | Notes |
| --- | --- | --- | --- |
| `h1-58-vest` | H1.58 Slime Vest | `models/vest.glb` from `origin/vest-round33` (tip `d92ec0c6`), git blob `5dcfca21…`, sha256 `705455e2…` | references: clean vest mask, vest sheet; constraints: `lelu-vest-net.json`, `reference-reading.json`; scale 0.7651 mm/px |
| `eeg-sensor-pendant` | EEG Sensor Pendant | `models/pendant.glb`, sha256 `c6dc8a7d…` | reference: pendant front; constraints: EEG pendant reading, H1.36 spec |

Both were created through the workspace API. The pendant project has its own
directory and cannot be reached from the vest project (tested).

**Vest measurement through the command line, from `/tmp`:**

```
$ echo '{"path":"models/vest.glb"}' | lelu-eng mesh inspect --project h1-58-vest --in -
```

Result (`evidence/phase-3/vest-measurement.txt`): 388,780 vertices, 140,918
triangles, bounding box 408.435 × 341.838 × 227.154 mm, volume 1,829,555 mm³,
watertight false, 125,766 components, 385,110 boundary edges, 0 non-manifold
edges, manifold false. The GLB is a set of separate shell pieces, and the
measurement says so.

The same project also rendered `vest-round33-front.png` and
`vest-round33-3q.png` at 1.0 mm/px.

---

## E. Isolation and safety tests

`engineering/tests/test_workspace.py`: **21 new tests**, all pass; the whole
suite is now **40 tests, all pass** (`evidence/phase-3/isolation-tests.txt`).

| Test | What it proves |
| --- | --- |
| `test_parent_traversal_input_is_refused` | `../beta/...` as input is refused with `path_escape` |
| `test_absolute_input_path_is_refused` | `/etc/passwd` is refused with `path_escape` |
| `test_symlink_escape_is_refused` | a symlink inside the project that points outside is refused |
| `test_parent_traversal_output_is_refused` | `name: "../../outside"` writes nothing outside |
| `test_absolute_output_name_is_refused` | `name: "/tmp/lelu-escape"` is refused |
| `test_bad_project_id_is_refused` | `../escape`, `a/b`, `.hidden` are refused |
| `test_read_of_other_project_is_refused` | project `beta` cannot read `../alpha/exports/...` |
| `test_healthy_tool_runs_and_probe_is_recorded` | a healthy call runs and writes the probe record and history |
| `test_unhealthy_tool_is_refused_with_a_clear_message` | a registry with `health_status: failed` is refused |
| `test_broken_engine_fails_the_live_probe` | a broken `cv2` makes the live probe fail with `tool_unhealthy` |
| `test_unknown_group_is_refused` | an unknown group is refused clearly |
| `test_checkpoint_then_resume_in_a_fresh_process` | same state hash in a new process |
| `test_resume_detects_a_changed_file` | a changed file makes `matches_manifest` false |
| `test_resume_after_a_killed_process` | `kill -9` then resume gives the same hash |
| `test_checkpoint_manifest_has_files_and_hash` | the manifest lists the real files |
| `test_two_concurrent_writes_do_not_corrupt_the_project` | two writers, valid history and manifest |
| `test_lock_is_released_after_a_process_dies` | a killed lock holder does not block the project |
| `test_works_from_any_directory` | `lelu-eng` runs from `/` |
| `test_history_and_validation_are_written` | one validation record per call |
| `test_project_layout_has_every_directory` | the full project layout exists |
| `test_warm_cad_answers_and_tracks_requests` | the warm supervisor answers and counts calls |

---

## F. Evidence

All under `docs/missions/h1-59/evidence/phase-3/`:

| File | Contents |
| --- | --- |
| `bracket-front.png`, `bracket-3q.png`, `plate-top.png`, `plate-3q.png` | mesh renders of the Phase 2 artifacts |
| `bracket-dxf.png` | DXF plot of the Phase 2 drawing |
| `vision-overlay.png` | the Phase 2 vision overlay, opened for the first time |
| `vest-round33-front.png`, `vest-round33-3q.png` | renders of the round 33 vest model |
| `warm-cad.txt`, `warm-cad.json` | cold, warm and idle-timeout measurements |
| `vest-measurement.txt`, `cli-transcript.txt` | real command output from `/tmp` |
| `projects.txt` | project list and the pendant project manifest |
| `resume-after-kill.txt` | checkpoint, `kill -9`, resume |
| `isolation-tests.txt` | the full 40-test run |

---

## What blocks Phase 4

1. **Preview at every edit.** Vision (0.26 s), draw (0.68 s), mesh (0.84 s) and
   warm CAD (0.06 s) are fast enough. Cold CAD (2.6 s) is not; use the
   supervisor.
2. **No 3D shading beyond flat faces.** The renderer has no shadows, no edges
   and no transparency, so it is good for shape checks, not for presentation.
3. **Vest GLB is not watertight.** 125,766 components and 385,110 boundary
   edges. Phase 4 repair or Phase 6 rebuild must not treat it as a solid.
4. **No electrical or BIM engine.** Unchanged from Phase 2.
5. **The round 33 tip is still not merged.** Merge `origin/vest-round33`
   (`d92ec0c6`) before Phase 6.
