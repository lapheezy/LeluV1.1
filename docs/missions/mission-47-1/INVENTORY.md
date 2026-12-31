# Mission 47.1 — Phase zero: what was really there (audited at `ce96ba8b`)

Read from the code, not from older reports. States: **Connected** (implemented and used), **Unused** (installed or written, not reached), **Partial**, **Missing**, **Blocked**, **Unnecessary**.

## 1.1 Rendering

| Capability | State | Where, and what was found |
|---|---|---|
| 3D engine | Connected | three.js through React Three Fiber. Cosmos `app/scene/genesis/GenesisScene.tsx`; worlds `app/scene/worlds/World3D.tsx`. One engine, no Babylon |
| World layers (sky, terrain, coral, particles…) | Connected | `core/worlds/WorldSchema.ts` LAYER_KINDS, drawn by `World3D.tsx` / `World2D.tsx` |
| Quality tiers | Partial | `WorldStage.tsx` measured the first 2.5 s only and never again |
| Turning one world into another | Missing | `CosmosTheme.tsx` remounted the stage (`key={world.id}`): a hard cut |
| WebGL capability | Connected, **being changed elsewhere** | `core/runtime/webglCapability.ts`. Not touched by this mission |
| Phone home's 3D-canvas gating | Connected, **being changed elsewhere** | render profile and gating in `GenesisScene.tsx` / `SceneRenderBudget.ts`. Not touched |
| Home Earth fallback | Connected, **being changed elsewhere** | Not touched |
| WebGPU | Unnecessary | Nothing needs it; never required |
| KTX2 / Draco / Meshopt | Unnecessary here | Environment geometry is generated, not downloaded |
| Post-processing | Unnecessary | Glow is in the materials; a second full-screen pass is the first thing a phone cannot afford |

## 1.2 Interface: four visual authorities, not one

| System | State | Finding |
|---|---|---|
| Interface tokens | Connected | `core/interface/InterfaceOrchestrator.ts`: propose, preview, approve, versions, undo, persistence. The only one with approval and history, so it became the authority |
| Window languages | Connected | `core/interface/CosmosLanguages.ts`, chosen by the **Home layout**, not by the theme |
| World themes | Connected | `core/worlds/WorldStore.ts`, its own storage and its own CSS (`themeChrome.css`) |
| Home, terminal and chat styles | Connected | `home/coreChat.css`, `cosmosWorkspace.css`: hardcoded purple. The before-pictures show it: the "underwater" sky with a purple chat box |
| Browser | Connected | `GenesisBrowserPanel.tsx`: real pages in tabs with history. Only the active tab's page was mounted, so changing tab reloaded it. Layout fixed per language |
| Notifications | Connected | `GenesisNotificationCenter.tsx`: one slide-in for everything, six seconds, no expand or minimise; history in `NotificationProvider` |
| Command palette, menus, dial | Connected | Hardcoded colours |

## 1.3 Storage and assets

| Capability | State | Where |
|---|---|---|
| Local image store | Connected | `app/scene/worlds/workspaceImages.ts` (IndexedDB `lelu-workspace-images`) |
| Picture into a reusable design | **Missing** | `makeWorkspace` put the picture **behind** the interface and read five colours from it |
| Local font files | **Missing** | `FontLibrary.ts` accepted only an https link |
| Versioned definitions | Partial | Interface versions existed; no environment document |

## 1.4 AI and creative

| Capability | State | Where |
|---|---|---|
| Image understanding by a model | **Blocked here** | `ai-vision` in `CapabilityManifest`: needs a provider key; this cloud has none. The pipeline therefore reads pixels itself, on the device |
| Tools, approval gate, learning stores | Connected | `ToolDispatcher.ts`, `AutonomyGate`, `ConceptMemory.ts`, `DevelopmentJournal.ts` |
| Her own environment design loop | **Missing** | `interface.propose` could change tokens; nothing designed, tested, measured or learned from a whole environment |

## 1.5 What this means

The pieces existed and did not agree with each other. The work is one document and one clock over them, not a fifth system beside them.
