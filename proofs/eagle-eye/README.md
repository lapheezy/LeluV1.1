# Eagle Eye Core — evidence

Branch: `freebuff/eagle-eye-core` (from `mission/genesis-crash`)

The `/` Genesis v1 Earth Core is now the Eagle Eye Core. The core body, orbital rings, emission, memory veins and OrbitControls camera are the existing ones. Eagle Eye adds five architecture layers around it inside the same canvas plus a DOM inspection layer.

## Files
- `eagle-core-<size>-1-nodes.png` — core with 3D architecture nodes/rings/pathways and activity markers
- `eagle-core-<size>-2-layers.png` — Eagle Eye Core panel open (layer chips, counts, node list)
- `eagle-core-<size>-3-inspect.png` — a node selected with its real facts and subsystem actions
- `eagle-core-1024x659-4-open-agents.png` — real Agents window opened from SHAMAN; overlay hidden
- `eagle-core-1024x659-2-rotated.png` — after drag + wheel (camera still works)
- `eagle-core-390x844-4-diagnostics.png` — Diagnostics node with a real SelfDiagnostics report
- `eagle-eye-*-*.png` — the earlier activity overlay proofs (still valid; readout is now also the Core button)

## Measured (live DOM, same runs as pictures)

| Size | Node markers (layers) | Activity markers | Canvases | Readout y | Filter y | Panel y → bottom | Composer input top | Manual text behind buttons / composer |
|---|---:|---:|---:|---|---|---|---|---|
| 390×844 | 12 (5/5) | 4 | 3 | 62→102 | 62→102 | 110→464 | 675 | 0 / 0 |
| 360×780 | 12 (5/5) | 4 | 3 | 62→102 | 62→102 | 110→438 | 611 | 0 / 0 |
| 430×932 | 13 (5/5) | 4 | 3 | 62→102 | 62→102 | 110→501 | 763 | 0 / 0 |
| 1024×659 | 28 (open-panel sample) | 7 | 3 | 62→102 | 62→102 | 110→369 | 398 | 0 / 0 (fixed UI) |

Node counts above exclude markers suppressed over fixed chrome (header, composer, mic bar, workspace pill). The model has 33 nodes: Nucleus 4, Cognitive 6, Operational 10, Observation 7, External 6. Counts in the open panel: 21 live · 7 idle · 4 unavailable · 1 history (varies with runtime).

## Verified behaviours
- Layer chip "Cognitive" off → 0 cognitive node markers, 14 total; on again restores.
- SHAMAN detail: agents 11, runnable 11, routing 0; measured V2 module 7 files / 2,145 lines / 23 imports.
- AI providers: "Unavailable · 0/8 configured" with the real missing credential names (groq, openrouter, cerebras, mistral, fireworks, gemini, anthropic, github-models).
- Open agents → real module window `data-lelu-module-window="agents"` (914×425); Eagle Eye overlay hides while open.
- Diagnostics → SelfDiagnostics report: 8 ok · 6 info · 0 warn · 0 error.
- Camera drag + wheel → projected node transforms changed (`-2-rotated.png`).

## Automated checks
- `npx tsc -b --force` → exit 0
- `npx tsx --tsconfig tsconfig.test.json --test tests/eagle-eye-architecture.test.ts tests/self-awareness.test.ts` → 14 pass, 0 fail

## Performance (cloud VM, Intel UHD via ANGLE, dev build)
- 390×844 `window.__leluRenderStats`: 38 draw calls, 15,520 triangles, 18 fps, DPR 1, profile balanced.
- 1024×659: 136 draw calls, 111,634 triangles, 1 fps.
- Chrome JS heap at 390: 541 MB from the dev build + tooling (not an isolated app heap; the ~120 MB phone budget is not proven by this number).
- Eagle Eye addition: 5 rings (960 tris) + 33 instanced octahedra (264 tris) = 1,224 triangles, 8 draw calls, 0 new WebGL contexts.
