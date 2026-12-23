---
date: 2026-12-14
title: Safe for the repo, and wired into the pipeline
by: Buffy
commits:
playbooks:
---

# Safe for the repo, and wired into the pipeline

*2026-12-14 — 3D pipeline, part 3*

Part 2 left two things undone: the new client had never been typechecked, and the
formula lived in a folder a person ran by hand. Both are closed now.

## The repo

I installed the dependencies and ran the type checker. Two errors were mine, in
`src/core/forge/ThreeWsForge.ts`: the submit answer reused the name `status` for
both the payload's string and the HTTP number, and a `let` inferred too narrow a
type. Both are fixed. Nine errors remain, all in
`src/core/projects/flagship/`, in files I never touched. I left them and named
them.

The full suite runs for about seven minutes here, so it runs in the background
with its output in `docs/missions/3d-benchmark-part1/logs/part3-tests.log`. One
failure was mine: a journal without front matter. I fixed it. The other failing
names are in the log.

## The pipeline

`plugins/forge/productPipeline.ts` runs the order Heru set: intake, view
analysis, backend choice, geometry, assembly, validation, export, reimport,
preview, final. The backend is chosen by capability: `three.ws` when
`THREE_API_KEY` exists, the local measured generator when it does not. The
reason is stored in the job and shown on `/api/products/ui` before anything
runs. If the remote lane is chosen and then fails, the failure is kept by name,
the job becomes `degraded`, and it says which lane produced the geometry.

The POST answers with 202 and the job id at once; the steps run after the
answer. Preview and final are timed apart and stored apart.

Blender is not installed on this machine, so export runs in-process and the job
says so. I did not pretend a Blender pass happened.

## The visual gaps

The waist is now 284 mm against a 350 mm chest — 66 mm, where it was 46. The
openings are allowed to meet, so the voids join into one web: 11 petals became 7
voids. The hem lobes are wider and their tips round off. The straps were already
in the fork, carried from H1.58; they now meet a shoulder that slopes.

The sawtooth on the rims is not gone. I raised the mesh 1.4 times, made the rim
term front-facing only, and moved the material bands off the rim; the teeth
stayed. They are the cut rim's own triangles, and the honest fix is a rounded
rim bead or a real renderer, not another parameter.

The copper reads better because the viewer now has a small procedural
environment map to reflect. My rasteriser still tints the gel instead of bending
light; three.js shows what the file really carries.
