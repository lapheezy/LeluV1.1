---
date: 2026-12-31
title: Cut the heavy shell graph from the pre-ready path
by: Buffy (Codebuff)
commits: the commit that adds this file
playbooks:
  - h1-59-fast-cad-loop
---
# LÉLU — brain boot cut 7: shell graph off boot

**What was done.** Trace of cut 6 showed 231 JS chunks loaded before ready and
about 2.5 MB decoded. `APP_START` still fired at 6.6 s because the shell graph
(GenesisInterface, GenesisChat, EagleEyeOverlay, docks) evaluated before
Bootstrap. This cut removes non-first-frame shell work from that window:

- `EngineeringResolver.ts` no longer statically imports `SelfDevelopmentLoop`
  (114 KB) or `SelfTestRunner`; both load only when an engineering question
  asks for the last run/self-test state.
- New tiny `studioEvents.ts` / `atelierEvents.ts` hold the open-event names.
  `GenesisInterface` and `useStudio` import the names from there, not from
  `StudioTools` / `AtelierTools`, so the Studio and Atelier tool graphs no
  longer load with the first screen. `StudioTools` / `AtelierTools` re-export
  the same constants so every existing caller is unchanged.
- `GenesisScene.tsx` mounts `EagleEyeOverlay` one idle slice after
  `PROVIDER_READY` (`useBridgeStage(1)`), keeping architecture/aspects code
  behind readiness. Still Earth and Core and the first-frame tap are unchanged.
- `GenesisInterface.tsx`: `GenesisSelfEvolutionPanel`, `ZodiacTransitDock`,
  `CreativeObjectsDock`, `PresenceVoice` and `GenesisModuleHost` are lazy.
  Docks, presence voice and module host wait for provider-ready plus one idle
  slice (`useDocksReady`), so ephemeris, product objects, workspace bars and
  framer-motion do not load before readiness.
- `GenesisChat.tsx` and `GenesisCommandPalette.tsx` drop their framer-motion
  imports (plain button/div with the same styles). Chat opens without the
  opacity/scale tween; the palette opens without the spring tween.
- `src/core/runtime/idleWork.ts` and the cut-6 idle slicing stay in place.

**Why.** The first screen needs the Cosmos, the composer, the dock and the tap
to work. It does not need the Eagle Eye architecture overlay, Studio/Atelier
tool code, zodiac ephemeris, product objects or framer-motion at boot. Cutting
them from the pre-ready graph lets Bootstrap and StartupTelemetry evaluate
earlier without touching the Earth/Core visuals.

**Guard checks.** `tsc -b --force` passes.

**Measurements.** Marks: first UI 2534 ms, APP_START 4890 ms, PROVIDER_READY 5090 ms, BOOTSTRAP_DONE 5094 ms, longest >100 ms task 207 ms, 0 errors. Phone profile: cold first UI 2540 ms, TBT 1448 ms, last long task end 20188 ms, 31 long tasks, 233 JS / 2645 KB decoded, transfer 393 KB, 0 errors; warm TBT 727 ms, last long task end 7696 ms, fps 56.5.
