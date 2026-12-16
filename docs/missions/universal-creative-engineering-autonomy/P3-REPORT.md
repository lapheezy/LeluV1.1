# Universal Creative & Engineering Autonomy — P3 Report

**Status: P3 complete. Code, tests, evidence and journal are in commit `b3911cf9ad921eebf5da168262fc5f549ded938b`; this report is in the same pushed branch.**

## Base

- Branch: `mission/universal-creative-engineering-autonomy`
- Parent: `811c4952020c76610e4c612f09b4a09e22b50eb4` (accepted P2 head)

## What changed

1. **Project links through the existing stores (no second store)**
   - `StudioStore`: artifacts record optional `projectId`; `listForProject` and `list({ projectId })` filter by it.
   - `StudioLibrary`: studio projects record `projectId`; `listForProject` filters by it.
   - `StudioPipeline`: stage records and pipeline state record `projectId`; stages filter by project.
   - `CreativeObjects` (`src/core/couture/objects.ts`): every object records `projectId` (or `null` for legacy unscoped objects), `list({ projectId })` filters, `resolve` is project-aware, and `setName(id, name)` saves an edited name as the next revision.
   - `ProjectStore`: items record `projectId`, and `workflowRuns(projectId)` filters workflow items for one project.
   - `StudioTools` / `StudioToolExecutors` / `StudioModel` / `CreativeKitTools` / `CoutureTools` accept and validate `projectId` before saving.

2. **One product workflow run record — `src/core/projects/ProductWorkflow.ts`**
   - `ProductWorkflowRecord` holds `kind: "product-workflow-run"`, `id` (`wf_<8hex>`), `projectId`, tool, title, product, `startedAt`, `endedAt`, ordered `steps` (tool/engine, action, status, result, artifacts, reason), `artifacts`, final `status` (`succeeded`, `failed` or `stopped`) and `reason` when failed/refused.
   - `ProductWorkflowTracker.finish` saves exactly one `ProjectStore` item (`kind: "workflow"`, `projectId`, `data` = record); calling it again does not duplicate the run.
   - Product tools (`workshop.fashion.variation`, `workshop.jewellery.variation`, `flagship.product`, `flagship.variant`) require an existing project, record each real step (ProjectStore validation, design engine, render engine, filesystem write, CreativeObjects save), and finish with the real outcome.
   - Refused or invalid product tool calls record a `stopped` run with the reason on the existing project but write no file and leave no creative object. A missing/unknown project writes no file and no record. A filesystem failure records `failed` with the reason and leaves no creative object.

3. **Project-scoped variant outputs**
   - Default output root is now `artifacts/projects/<projectId>/product-variants`. Variant JSON files (`variant.json`, `spec.json`, `bom.json`, `mass.json`) include `projectId` and `workflowId`.
   - Browser runs use the new workspace file bridge `POST /api/product-variants/files` (`plugins/productWorkflowApi.ts`), restricted to `<cwd>/artifacts/`. Node tests/runtime still use real `node:fs` through `VariantFileIo.ts`.

4. **Projects UI design area**
   - `GenesisProjectsPanel.tsx` adds a design area for the selected project: real run buttons for fashion and jewellery variations, saved objects filtered by `projectId` with editable names and `Save object`, and run records filtered by `projectId`.

## Layer 4 proof — real browser

The real cloud browser ran the app on the chat preview URL (dev server port 3007). All steps below were executed in the real UI against real stores and tools:

1. Created project A (`P3 Project A - Fashion`, id `586adbfe-6d06-4a4b-9b1b-2a964384a6a3`) and project B (`P3 Project B - Jewellery`, id `f2f81025-e989-471d-adc5-e48d0e76f34c`).
2. Ran `workshop.fashion.variation` in A: saved `obj-garment-1` (garment, `Modular winter coat, Mk 1 · fashion-586adbfe-mxqfw8bl`, revision 1) and `wf_58719276` (`succeeded`, 5 steps, 5 artefacts).
3. Ran `workshop.jewellery.variation` in B: saved `obj-jewelry-2` (jewelry, `Coiled bail pendant, Mk 2 · jewellery-f2f81025-mxqfyf7b`, revision 1) and `wf_88c2e57b` (`succeeded`, 5 steps, 5 artefacts).
4. Isolation check: A shows objects 1 / runs 1 and only `obj-garment-1` / `wf_58719276`; B shows objects 1 / runs 1 and only `obj-jewelry-2` / `wf_88c2e57b`. No foreign id appears in either project.
5. Minimized the design area (Projects window). Restored it from the WorkspaceBar minimized `projects` tab (opened Engineering sandbox so the bar was visible, clicked the projects tab, selected project A): design area returned with objects 1 / runs 1.
6. Reloaded the page: both projects remained with 1 item each. Reopened A and B separately; both showed their own saved object and run after reload.
7. Edited `obj-jewelry-2` in B to `Coiled bail pendant, Mk 2 - P3 edited and saved` and clicked Save object: stored as revision 2 with project id B. Reloaded again and reopened B: edited name and revision 2 returned.
8. Opened the saved disk files: `variant.json`, `spec.json`, `bom.json` and `mass.json` for both variants hold the matching `projectId` and `workflowId`. `drawing.svg` is the visual SVG asset and carries no JSON metadata field.

Evidence is under `docs/missions/universal-creative-engineering-autonomy/evidence/p3/`:

- `layer4-evidence.json` — ids, counts, step results and saved-file checks.
- `run-records/project-A-wf_58719276.json`, `run-records/project-B-wf_88c2e57b.json` — full run records exported from the ProjectStore items.
- `shots/01` … `shots/11` — one screenshot per step, named by content.
- `logs/` — typecheck and test logs.

## Checks

`npm run typecheck` (`tsc -b --force`): **exit 0**.

| Group | Test files | Tests | Pass | Fail | Skipped | Exit |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Studio | studio, studio-unified-model, studio-graph-drawing, integration-studios, creation-studio, creation-studio-tools | 86 | 86 | 0 | 0 | 0 |
| Project | project-edit, project-interpretation, p3-project-design-runs, p2-product-variants, p1-capability-scope | 30 | 30 | 0 | 0 | 0 |
| Creative | creative-kit, creative-placement, creative-autonomy, creative-build, creative-continuity, creative-correction, creative-framing, couture-objects, couture-scene-transform | 96 | 96 | 0 | 0 | 0 |
| Workshop | h1-32-workshop, h1-34-visual-workshop | 21 | 21 | 0 | 0 | 0 |
| Flagship | h1-36-flagship | 14 | 14 | 0 | 0 | 0 |
| Agent | agent-bounds, agent-cognition, agentic-execution, agentic-live, asre-agent-tools, deploy-pull-agent, engineering-agent, live-agent, workforce-registration-integrity | 133 | 132 | 0 | 1 | 0 |

**New failures: 0.** The 15 pre-existing P0 failures were not touched.

`tests/p3-project-design-runs.test.ts` (5 tests, exit 0) proves with the real dispatcher and real engines: A/B object, run and file isolation; one workflow item per run; filesystem failed status; refused/invalid runs leave no file or object and record the reason; missing project writes nothing; store links for StudioStore, StudioLibrary, StudioPipeline, ProjectStore and CreativeObjects; `studio.create` project link and refusal.

## Remaining / notes for P4

- Vest values and the H1-59 model remain untouched (as required); no vest benchmark values were run or changed.
- The 15 pre-existing P0 failures remain for the final report.
- Existing app behaviour observed during proof: when the Projects window is the only open window and is minimized, the WorkspaceBar is not rendered until another window is open; restoring the minimized Projects tab works once the bar is visible.
- `drawing.svg` is a rendered SVG asset without a JSON `projectId` field; the JSON documents in each variant folder hold it.
