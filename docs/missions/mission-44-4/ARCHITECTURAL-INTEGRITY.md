# Mission 44.4 — Architectural Integrity

The question: after the Mission 44.3 merge of the Cosmos/theme/Split-View line into the operational
reliability line, is the intended architecture still the one that runs — or did the merge create
duplicate systems, abandoned render paths or competing authorities?

Everything below was read from the tree at `e2b581e9` plus this mission's changes, and cross-checked
against the running app where the claim is behavioural.

## 1. The layers the mission names

| Layer | Where it actually lives | Status |
| --- | --- | --- |
| UI Universe — interface and workspace | `src/app/scene/genesis/GenesisInterface.tsx` (one root, `data-workspace="genesis-unified"`, 393 files under `src/app/scene/genesis`) | **VERIFIED** — one shell; every surface (chat, windows, dock, panels, Universe, lab) mounts inside it |
| LÉLU's World — spatial/dimensional layer | `src/app/scene/genesis/GenesisV2Scene3D.tsx`, `src/app/scene/worlds/`, `src/core/worlds/` (7 files) | **VERIFIED** — the scene renders behind the chrome; `CosmosTheme` draws the active world, `ThemeVars` publishes its palette |
| Chat Universe — conversational/connective | `src/app/scene/genesis/chat/` (40 files: `ChatUniverse`, `UniverseChatWindow`, `stage/`, `universe/`), `src/core/thread/`, `src/core/multichat/` | **VERIFIED** — one send path (`lelu-universe-send`) consumed by `GenesisChat`, one window host, one attachment pipeline |
| Cosmos — transformable environments | `src/core/worlds/ThemeFamilies.ts` (21 families), `WorldStore`, `cosmosTheme.ts` (44 lines, one state) | **VERIFIED** — one theme state; 21 themes applied in the app |
| Original experiences still reachable | `src/og` (85 files) + the “Original experiences (OG)” section in the chat's Controls | **VERIFIED** — present and switchable; not re-created |
| Agent/development systems integrated, not re-created | `src/core/agents`, `src/core/selfdev`, `src/core/asre`, `plugins/*Api.ts` | **VERIFIED** — the Laboratory is a module window over the existing engine; no second engine appeared in the diff |

## 2. Duplicate systems

| Suspect | Finding | Classification |
| --- | --- | --- |
| Two theme systems (chat variants vs Cosmos) | One: `cosmosTheme.setTheme()` writes `WorldStore`; chat variants read the same active world. `ThemeTools.theme.set` calls the same function | no duplicate |
| Two chat send paths | One event (`UNIVERSE_SEND_EVENT` / `lelu-universe-send`); `CoreChat`, `ChatUniverse` and `UniverseChatWindow` all dispatch it | no duplicate |
| Two layout stores | `ModuleLayoutStore` is the only persisted layout (`lelu.lelu.layout.v2`); `moduleLayout.ts` is its pure helper module | no duplicate |
| **Three authorities over window geometry** | `GenesisCore` module state (`moveModule`/`resizeModule`/`applyModuleLayout`), `ModuleLayoutStore` (persisted rects), `WorkspaceStewardStore` (mode/focus/stage). The host reads all three | **risk — see §4** |
| Two installer/dock systems | the dock moved into the unified shell; `tests/no-duplicate-systems.test.ts` and `tests/old-chat-panel-removed.test.ts` still pass | no duplicate found |

## 3. Abandoned paths and dead weight

* `src/app/scene/spatial/orbitLayout.ts` — the old orbit placement. It is now referenced by
  `src/core/selfdev/CapabilityEvidence.ts` (as evidence text) and by `tests/spatial-orbit.test.ts`. The
  **dial** (`home/dialMenu.ts`) is the layout authority the UI uses. So it is not abandoned, but it is
  test-and-evidence-only code living in `src/`. Flagged, not removed: removing it would delete the
  evidence the Capability Map cites for a capability it reports.
* `src/core/neural/multiverse/cognitiveArchitecture.generated.json` — a generated artifact that must be
  regenerated whenever `src/core` directories change; it had drifted by one subsystem (`experience`, added
  by the theme line). Regenerated here; the generator exists and is the intended maintenance path.
* No `import` of `langchain`, `langgraph` or a second agent framework anywhere in `src` or `package.json`.

## 4. Competing state authorities — the one real architectural risk

Three places can describe where a window is, and they can disagree:

* `GenesisCore` module state — the live presentation and last drag/resize;
* `ModuleLayoutStore` — the persisted rects (`lelu.lelu.layout.v2`, `manual` per entry);
* `WorkspaceStewardStore` — the mode (`split`, `tile`, …) and focus, whose geometry is computed.

Measured in this mission: after dragging a pane's resize grip in Split View, the **store** recorded
`660×666 → 720×634` (that window) and `454×277` (the other) while the **rendered** windows were still
`660×666` at x=96 and x=766. The persisted numbers were not what was on screen, and in one path both
panes ended at the same x (overlapping). See `SPLIT-VIEW-VALIDATION.md` §4.

This is not a merge artefact in the sense of duplicated files — it is the cost of the merge: the theme
line's steward (mode + computed geometry) and the operational line's persisted layout (manual rects)
both survived, and the host honours the steward when a mode is set. It is a **structural risk** to
schedule, not a defect this validation mission should redesign.

## 5. Dependencies and platform rules

| Rule | Finding |
| --- | --- |
| No LangChain/LangGraph | none in `package.json` or `src` |
| No Anthropic introduction | `@anthropic-ai/sdk ^0.123.0` **is** a dependency — pre-existing (it has been there through earlier missions and has its own test, `tests/anthropic-integration.test.ts`). This mission did not add it and did not remove it: removing a provider integration is a product decision, not a validation step |
| No paid API/account/credit-card dependency introduced | none added; the wardrobe/foundry paid paths were untouched |
| No existing agent recreated | the diff adds no agent; the Laboratory, Engineering, Forge and Foundry panels are the existing ones |
| No second Supabase project | one configuration in the repo, untouched (`BRANCH-AND-CUSTODY.md` §4) |
| Browser never gets a provider credential | still enforced by the (now correctly scoped) `tests/credential-exposure.test.ts` and by the runtime key bridge |
| Adaptive rendering preserved | `SceneRenderManager.paintsContinuousFrames()` and the capability signature survived the merge and are covered by `tests/render-manager.test.ts` (passing) |

## 6. A second real observation: runtime state lives in tracked asset files

The running application writes her live outfit into
`leluverse/assets/characters/lelu_character/manifests/character.json` and appends her life events to
`generation_logs/events.ndjson`. Both are tracked files. Measured consequence: with the dev server up, a
test that copies the manifest as a fixture inherits whatever she was wearing (this was failure #10), and
`git status` becomes dirty just because she lived.

That is local-first design working as intended, but it means **the repository is also her runtime
storage**. Any test that reads `leluverse/assets` must pin its own preconditions. `outfit-switching` now
does; `forge-*`/`foundry-*` tests use temporary roots or read-only assertions.

## 7. Verdict

| Check | Classification |
| --- | --- |
| One interface layer, one spatial layer, one chat layer, transformable Cosmos | **VERIFIED** |
| Original experiences remain reachable | **VERIFIED** |
| No duplicate chat/theme/layout store | **VERIFIED** |
| No recreated agents, no new framework, no new project | **VERIFIED** |
| Window geometry has one authority | **FAILED** — three authorities, measured disagreement (§4) |
| No test-only code in `src` | **PARTIALLY VERIFIED** — `orbitLayout.ts` is evidence/test-only |
