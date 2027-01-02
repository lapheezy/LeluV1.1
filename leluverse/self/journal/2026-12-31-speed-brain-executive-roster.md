---
date: 2026-12-31
title: Split the executive roster from ExecutiveBoard to keep ArchitectureMap off boot
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 14: 181 KB ArchitectureMap off the boot graph

**What was done.** Cut 13 trace showed `ArchitectureMap` (181 KB), `SelfModel`
and `AutonomyGate` loading before provider-ready. The chain was
`CosmosStore` → `import { EXECUTIVES } from ExecutiveBoard` → `ArchitectureMap`.
`CosmosStore` only needed the executive's `cosmosType` string.

- New tiny `src/core/executive/executiveRoster.ts` holds `ExecutiveId`,
  `ExecutiveDef`, `EXECUTIVES` and `executiveCosmosType(id)`. It imports only
  a type.
- `ExecutiveBoard` imports and re-exports those names; its behaviour is
  unchanged.
- `CosmosStore` uses `executiveCosmosType(owner)` from the roster instead of
  importing `ExecutiveBoard`.
- Also kept from cut 13: `GenesisChat` and `ThemeVars` lazy after dock stages
  1/2, and the notification routing waits 3 s before wiring `ProactiveCore`.

**Measurements.** Marks: first UI 2655 ms, APP_START 4644 ms, PROVIDER_READY 4968 ms, BOOTSTRAP_DONE 4990 ms, longest >100 ms task 363 ms, 7 long tasks, 0 errors; trace: APP_START 4092 ms, PROVIDER_READY 4359 ms. No separate phone run. `ArchitectureMap` (181 KB) gone; the 114 KB shared `SelfDevelopmentLoop`/`CognitiveLoop` chunk appeared pre-ready via `CosmosStore`.
