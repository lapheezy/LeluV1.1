---
date: 2026-12-26
title: "The brain and the app bridges now load when the browser goes idle, not during first paint"
by: Freebuff (Buffy)
commits:
playbooks: speed-measure
---

Heru: she opens slow, loads slow and runs slow on his phone. Rounds 1 and 2 cut cold first UI from 9.3 s to about 2.4 s
and the critical JavaScript from 5.2 MB to 0.91 MB. The next measured cost was ~230 JS chunks loading in the first
seconds after first paint because the app-level bridges all mounted at once and started the AI brain.

Heru's decision for round 3: defer the AI brain and those bridges, and load them when the browser goes idle right after
first paint (`requestIdleCallback` with a short timeout), not on first send. Chat, voice and tools must be ready before
he taps them: a send that arrives before the brain is up waits for it and still works, and no control shows a dead
button.

What I did:

- `chat/brainLoader.ts` (new) holds one memoised dynamic `loadBrain()` for `AIService`, `Orchestrator` and
  `ProactiveCore`, `warmBrainWhenIdle()` (`requestIdleCallback` timeout 800 ms, `setTimeout` fallback) and
  `whenBrainLoaded()`.
- `GenesisChat.tsx`: no static brain imports; the send path awaits `loadBrain()` after the user's message is stored and
  shown; proactive questions subscribe via `whenBrainLoaded()`; stop/steer and spend/capability consent load on demand.
- `universeEvents.ts`: a send that reaches the shared composer before the send engine mounts is queued in
  `pendingSends` and drained on mount, so the first-screen composer cannot drop early words.
- `GenesisScene.tsx`: `useIdleReady()` (timeout 800 ms) gates the eight app bridges and `EngineTick`, and
  `warmBrainWhenIdle()` starts the brain at the same idle point. The shell, composer and Canvas stay immediate.
- I also broke the static chains that still pulled the brain into the interface chunk: `CognitiveLoop` and
  `AvatarPresenceBridge` load after the brain in `GenesisInterface`; `ContinuationRuntime`, `CosmosStore`,
  `NotificationRouting` and `SupabasePersistence` load brain modules dynamically on use; `HomeIcon` moved to
  `home/HomeIcon.tsx` so `SpatialNav`, `HomeSheets`, `dialMenu`, `LibraryInterfaces` and `CosmosObjectsDock` stop
  importing `CosmosHome`; `CosmosHome` and `GenesisCosmosPanel` are lazy. The `GenesisInterface` static closure fell
  from 818 to 419 modules and no longer reaches `AIService`, `Orchestrator`, `ProactiveCore`, `CognitiveLoop` or
  `ToolDispatcher`.

Measured on the same phone profile (390x844 / 360x780, raw JSON and full tables in `docs/missions/speed/README.md`):
cold TBT fell 5061 → 2105 ms and 9350 → 1869 ms; the last long task ends 29.6 → 17.6 s and 25.8 → 13.9 s; cold first
UI 2462 → 2322 ms and 2419 → 2310 ms; FCP 2888 → 2632 ms and 2848 → 2656 ms; critical JS 0.91 → 0.90 MB; cosmos fps
(software GL floor) 18.3 / 31.7 → 60.2 / 59.2. Total JS in the first 5 s stayed about the same (~3.5-3.9 MB) because
the browser is idle almost at once on this VM, so the brain still arrives inside the 5 s window; the win is
main-thread time, not removed bytes.

Verified on the clean production build `44651ea`: send before the brain is up (brain chunks delayed 8 s; the brain
finished 5.5-6.0 s after the send) is accepted, waits for the brain and is answered; voice starts (`phase: listening`,
mic stream active); 3 canvases; a core tap opens the Cosmos (Chat Universe); no page errors. A real tool
(`project_manage`, action list) ran through `ToolDispatcher` with `ok: true` on the dev server. `tsc -b --force`
passes and the targeted tests pass. Screenshots in `docs/missions/speed/shots-r3/` show the clean stamp
`LÉLU 44651ea · … · production`; headless Chromium needed `fonts-dejavu-core` plus `FONTCONFIG_FILE` to render text at all.

What went wrong on the way: the interface closure still dragged the brain through `CosmosHome` via `HomeIcon` imports
in `SpatialNav`/`HomeSheets`/`dialMenu`/`LibraryInterfaces`, and through `AvatarPresenceBridge`, `CognitiveLoop`,
`ContinuationRuntime`, `NotificationRouting` and `SupabasePersistence`; I followed the static chain until each was
cut. A `pkill -f serve-dist-gzip` in the same command line killed the shell itself; use `fuser -k 3000/tcp` instead.
The first verification run waited for the composer under heavy throttling (8.8 s), so it did not actually test an
early send; I reran it with the brain chunks delayed to force the real race.

How you redo it: run the `speed-measure` playbook, plus `scripts/speed/first5s.mjs` and `scripts/speed/verify-idle.mjs`
on the production build and `scripts/speed/verify-tool.mjs` on a dev server. Never call the round done from the build
alone: check the screenshots (`shots-r3/`) for a clean production stamp and no overlap over the composer.
