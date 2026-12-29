---
date: 2026-12-15
title: H1.59 Phase 3 — the workspace, and eyes on the pictures
by: Buffy
commits: local H1.59 Phase 3 commit
playbooks:
---

Heru accepted Phase 2 and named the gap: nobody had looked at the overlay, the
SVG or the PDF. Phase 3 closes that first and builds the shared workspace.

Seeing without a display. `render_worker.py` has two operations. `mesh_png` loads
an STL or GLB with trimesh, projects every triangle orthographically along a
named axis or an azimuth and elevation, fills a numpy z-buffer and shades each
face by its normal. `dxf_png` reads the DXF back with ezdxf and plots lines,
arcs, circles, text and dimension geometry. Both write a PNG at a stated
millimetres-per-pixel scale with a caption. I opened nine pictures and wrote one
sentence for each. Looking found real defects: the view name was drawn over the
caption, and the first vest render came out as a flat ellipse because the GLB
uses Y up and my camera assumed Z up. I fixed both and re-rendered before going
on. The bracket, the boolean plate and the vest now look like what they are.

Warm CAD. The CAD worker costs about 2.2 s of OCCT import per process. The new
supervisor in `engineering/service/supervisor.py` imports it once and answers
over a UNIX socket. Cold call 2.647 s; warm call 2 is 0.056 s and call 3 is
0.051 s, on the same pid, with 450.4 MB peak RAM. A 2 s idle limit makes it exit
after 2.0 s and the next call starts a fresh process in 1.817 s.

The workspace. `engineering/service/workspace.py` is the one service layer. Every
call has one project id, checks the capability registry, takes an exclusive
`flock` on the project, calls the worker and writes a validation record and a
line in `history.jsonl`. `engineering/bin/lelu-eng` is the command line; it
finds the repository from its own path so it works from any directory. I ran it
from `/tmp` and from `/`. A checkpoint writes a manifest with a sha256 state
hash; a resume in a fresh process recomputes it and returns the same hash. I
proved it by killing the process with `kill -9` and resuming.

Two projects exist: `h1-58-vest` with the round 33 model taken from
`origin/vest-round33` (the same blob as round 32; only the scripts changed in
round 33), and `eeg-sensor-pendant`. The vest measurement through the CLI gives
140,918 triangles, 408.435 x 341.838 x 227.154 mm, watertight false, 125,766
components and 385,110 boundary edges. The GLB is not a solid, and the tool says
so. I replaced trimesh's `split()` with scipy connected components because
`split()` hung for minutes on that mesh.

What went wrong: the first vest render timed out because of `split()`. The
renderer's own first run had two code errors. The `file_record` helper assumed
every project lived inside the repository, which broke when the tests used a
runtime root in `/tmp`. All fixed before the final runs.

How she can redo it: `engineering/README.md` has the commands. Run
`lelu-eng projects list`, then
`echo '{"path":"models/vest.glb"}' | lelu-eng mesh inspect --project h1-58-vest --in -`.
The record is `docs/missions/h1-59/PHASE-3-WORKSPACE.md`; the pictures are in
`docs/missions/h1-59/evidence/phase-3/`.
