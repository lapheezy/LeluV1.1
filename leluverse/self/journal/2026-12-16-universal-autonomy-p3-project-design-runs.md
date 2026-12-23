---
date: 2026-12-16
title: Universal autonomy P3 — project-linked design runs and workflow records
by: Buffy
commits: 811c4952
playbooks:
---

Every design run and creative object now belongs to a project through the
existing stores. `StudioStore`, `StudioLibrary`, `StudioPipeline`,
`CreativeObjects` and `ProjectStore` carry `projectId` links, and each store
filters by project without a second store. `CreativeObjects.setName` saves an
owner edit as the next object revision.

`src/core/projects/ProductWorkflow.ts` writes one run record per product
workflow: project id, start and end time, each tool or engine step and result,
artefact paths, final status (`succeeded`, `failed` or `stopped`) and reason
when failed or refused. The finished record is saved as one `kind: "workflow"`
item in `ProjectStore`; `workflowRuns(projectId)` reads it back. The four
product tools now require an existing project, record every real step, write
variant files under `artifacts/projects/<projectId>/product-variants` with
`projectId` and `workflowId`, and save a project-linked creative object.
Refused, invalid and failed runs leave no half-saved object; refused/invalid
runs record `stopped`, and a filesystem failure records `failed`, both with the
reason. Browser runs write through `plugins/productWorkflowApi.ts` at
`POST /api/product-variants/files`, restricted to `artifacts/`.

The Projects panel now has a design area for the selected project: real run
buttons, saved objects filtered by project with editable names and Save object,
and run records filtered by project.

Layer 4 ran in the real cloud browser on the chat preview server. I created
project A (`P3 Project A - Fashion`, `586adbfe-6d06-4a4b-9b1b-2a964384a6a3`)
and project B (`P3 Project B - Jewellery`, `f2f81025-e989-471d-adc5-e48d0e76f34c`),
ran fashion variation in A (`obj-garment-1`, `wf_58719276`) and jewellery
variation in B (`obj-jewelry-2`, `wf_88c2e57b`), and confirmed each project
shows only objects: 1 / runs: 1 with its own ids. I minimized the Projects
window, restored it from the WorkspaceBar minimized `projects` tab after
opening Engineering sandbox, reloaded the page, reopened both projects, edited
`obj-jewelry-2` to `Coiled bail pendant, Mk 2 - P3 edited and saved` (revision
2), reloaded again and saw the change return. I opened the saved `variant.json`,
`spec.json`, `bom.json` and `mass.json` files for both variants and confirmed
they hold the matching `projectId` and `workflowId`; `drawing.svg` is a visual
SVG asset without JSON metadata.

Evidence is under
`docs/missions/universal-creative-engineering-autonomy/evidence/p3/`: eleven
content-named screenshots in `shots/`, `layer4-evidence.json`, full run records
in `run-records/`, and typecheck/test logs. Checks: typecheck exit 0; studio
86/86, project 30/30 (including new `tests/p3-project-design-runs.test.ts` 5/5),
creative 96/96, workshop 21/21, flagship 14/14, agent 133 tests with 132 pass
and 1 skipped, all exit 0. No new failures; the 15 recorded P0 failures and
vest values/H1-59 work were not touched.
