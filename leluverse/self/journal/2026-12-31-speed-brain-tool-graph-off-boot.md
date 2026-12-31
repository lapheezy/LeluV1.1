---
date: 2026-12-31
title: Take the tool catalogue and router graph off the brain boot path
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 1: router and tool catalogue load on first use

**What was done.** The brain load (`AIService` → `AIRuntime` → `Bootstrap`) no
longer downloads and evaluates the whole tool executor catalogue, the router
resolvers, the cognitive-context builder, the engineering workspace and the
neural-map steward before PROVIDER_READY.

- `AIRuntime` now loads `AIRouter`, `BrainResolver`, `ResearchResolver` and
  `ProviderResolver` on the first `process()`/`reason()` call (`ensureRouter` /
  `ensureProviderResolver`), not in its constructor. Providers, Brain, AICore
  and the knowledge registry still initialize exactly as before.
- `AIRuntime` no longer builds `cognitiveContext` for process/reason/toolContext.
  No resolver or caller reads that optional field; AIService builds the chat
  prompt context itself. This removes the whole `CognitiveContext` static graph
  (EngineeringWorkspace/SourceAccess/ArchitectureMap/ToolRegistry/ExecutiveRuntime).
- `AIService` loads `CognitiveContext` on the first chat turn and first agent
  delegation, `Shaman` on the first delegation, `ExecutiveBoard` on the first
  executive consult, `CuriosityEngine` on the first user message, and native
  capabilities after readiness. EngineeringWorkspace availability sync also
  runs after readiness.
- `AIRuntime` starts `ProjectScheduler` and `ExecutiveRuntime` in the
  background after readiness (their graphs pull self-development/engineering
  and neural-map/tool code).
- Executor registration moved to the small `ToolExecutorTable.ts` module so
  `NeuralMapSteward` can register tools synchronously without importing all of
  `ToolDispatcher` (and with it every tool family and three.js).

**Why.** `PROVIDER_READY` was 13.0 s and `BOOTSTRAP_DONE` 13.3 s on the 4x
cloud profile because the 448 KB `AIService` chunk was only the tip: its static
import graph was about 5.3 MB across 447 chunks and included three.js and every
tool family. Boot was paying for code the first screen and first reply do not
need.

**Guard checks.** `tsc -b --force` passes. `workforce-registration-integrity`
and `development-loop` tests pass (48/48), including the registrar coverage
probe and synchronous `registerStewardTools()` registration.

**Measurements.** Filled in the evidence commit for clean build of this change.
