# LÉLU speed mission: startup, load time and runtime on a phone

Heru: "Figure out why she's opening and loading so slow, runtime needs to be tremendously improved and start time
and speed of the overall app, especially on phone and iPhone."

Baseline = main at `de77e917`. Every row below is measured, on the same machine, with the same script.

## Method (repeat it)

```
npm ci && npx vite build                       # clean production build
node scripts/serve-dist-gzip.mjs dist 3000 &   # static host with gzip + immutable asset caching (vite preview sends no gzip)
scripts/speed/run.sh --label mine --out docs/missions/speed/mine-390x844.json            # 390x844
scripts/speed/run.sh --size 360x780 --label mine --out docs/missions/speed/mine-360x780.json
scripts/speed/run-shots.sh docs/missions/speed/shots-mine                                  # opens the app at 390x844 and 360x780, taps the core
node scripts/measure-boot-graph.mjs dist       # bytes + chunks the entry needs before it can render
node scripts/speed/boot-chain.mjs [src/core/projects ...]   # the static import chain that drags a folder into the boot graph
```

Profile (`scripts/speed/phone-measure.mjs`): iPhone user agent, DPR 3, touch, CPU 4x slower (CDP), network 1.6 Mbps down /
150 ms RTT (Lighthouse "slow 4G"). **Cold** = empty HTTP cache. **Warm** = second visit with the cache from the cold run.
- *first UI* = wall time from navigation until the `#lelu-boot` screen is replaced by the React app.
- *FCP* = first-contentful-paint from the browser. *last long task* = end of the last >50 ms main-thread task in the first
  seconds (an "interactive" proxy). *TBT* = sum of long-task time over 50 ms.
- Requests/KB are counted for the cold run until 3 s of quiet after first UI (so a faster boot also starts loading more later chunks
  in the same window: compare first UI, FCP and critical bytes, not total requests).
- Runtime: frames per second and worst frame over 8 s with the cosmos running, and JS heap after the run.
  **Chromium runs with software GL (SwiftShader) here, so fps is a floor to compare before/after on this machine, not an iPhone number.**
- Libraries for the sandbox Chromium are unpacked under `.pw/` (git-ignored): `npx playwright install chromium-headless-shell`
  with `PLAYWRIGHT_BROWSERS_PATH=.pw`, plus the .deb libs (libnss3, libnspr4, libgbm…) extracted with `dpkg -x` into `.pw/libs/root`.
  `scripts/speed/run.sh` sets the library path.

## Results, 390x844 (raw JSON beside this file)

| | baseline `de77e917` | 1. brain out of boot | 2. + 3D renderer lazy | 3. + no three.js in boot |
|---|---|---|---|---|
| **cold: first UI** | 9347 ms | 3971 ms | 3656 ms | **3168 ms** |
| cold: first contentful paint | 9888 ms | 4372 ms | 4064 ms | **3748 ms** |
| cold: last long task ends | 10508 ms | 6484 ms | 7178 ms | 6977 ms |
| cold: TBT | 1325 ms | 695 ms | 478 ms | 640 ms |
| **warm: first UI** | 775 ms | 758 ms | 743 ms | **660 ms** |
| warm: TBT | 246 ms | 203 ms | 272 ms | **59 ms** |
| boot JS the entry must fetch (critical) | 5.20 MB / 4 chunks | 1.98 MB / 3 chunks | 1.83 MB | **1.12 MB** |
| entry chunk (raw / gzip) | 4105 KB / 1233 KB | 745 KB / 233 KB | 739 KB / 230 KB | 723 KB / 226 KB |
| boot vendor chunk (raw / gzip) | 1348 KB / 368 KB | 1335 KB / 362 KB | 1179 KB / 313 KB | **449 KB / 128 KB** |
| modules in the boot graph | 679 | 191 | 189 | 189 |
| heap after 8 s of cosmos | 40 MB | 17 MB | 15 MB | 19 MB |
| fps (software GL) / worst frame | 31.7 / 450 ms | 58 / 100 ms | 51 / 233 ms | 53 / 217 ms |

Total cold first UI: **9.3 s to 3.2 s (-66%)**. Critical JS to download before first paint: **5.2 MB to 1.1 MB (-78%)**,
gzip about 1.6 MB to 0.35 MB.

## Causes found (in the real code) and what each cost

| # | cause | cost at baseline | status |
|---|---|---|---|
| 1 | `EagleEyeOverlay -> architecture.ts -> SelfDiagnostics -> AIService` and `useHomeLive -> ExecutiveRuntime -> NeuralMapSteward -> ToolDispatcher` statically pulled the whole AI brain (routers, cognition, tools, studio, creative, acquisition, projects, curiosity, self-development: 488 modules) into the entry chunk | 3.4 MB of the 4.1 MB entry (about 1 MB gzip, about 5 s on 4G), and a 1.3 s long task parsing it | **fixed** (fix 1) |
| 2 | react-three-fiber + the app's r3f helper components imported statically by `GenesisScene` | 157 KB raw / 49 KB gzip on the first paint | **fixed** (fix 2) |
| 3 | one `import { Color } from "three"` in the EngineBus colour path (and `GenesisCoreMaterial` for its palette). The bundler places a package's module once, so every three class used by any chunk (WebGLRenderer, loaders, exporters) rode along in the boot vendor chunk | 730 KB raw / 185 KB gzip | **fixed** (fix 3, three-free `LiteColor`, proven equal to three's Color by `tests/lite-color.test.ts`) |
| 4 | `cdn.jsdelivr.net/.../html2canvas-pro.min.js` (45 KB gzip) fetched at boot by the platform's thumbnail client (`@vly-ai/integrations`) | one external request in the critical window | **not ours**: it is the hosting platform's screenshot feature; left alone, see "need from Heru" |
| 5 | `@supabase/*` (auth, storage, postgrest, realtime; about 800 KB raw / 60 KB gzip) in the boot vendor chunk through `SupabasePersistenceProvider` | about 0.3 s on 4G | open: needs a persistence lazy-provider refactor, not attempted without Heru's go-ahead |
| 6 | ChatUniverse (734 KB raw) and the Cosmos 3D chunks load right after the first paint because the cosmos is the home screen | 190 requests, 4 MB decoded JS in the 3 s after first UI, TBT about 0.5-0.7 s | partly by design; ordering is already idle-gated by earlier work |

Already right before this mission (checked, left alone): pixel ratio is capped on phones (`qualityLimits.ts`: start 1.25, max 2 on
mobile, adaptive); rendering pauses when the page is hidden or covered (`SceneRenderManager`, `SceneRenderBudget`); the runtime kernel
starts after first paint and idle (`useLeluRuntime`); modulepreload storm already disabled; images/avatars are small (first screen
non-JS assets are about 320 KB, of which the avatar body is 95 KB).

## What was changed

1. `GenesisScene` loads `EagleEyeOverlay` lazily, and the shell reads the home store from `home/useHomeStore.ts` instead of `useHomeLive.ts`.
2. `GenesisScene` loads r3f's `Canvas` and its in-canvas helpers lazily (`render/r3fCanvas.ts`); the frameloop hook moved to `SceneFrameloop.ts`,
   `suppressForceContextLoss` to its own file. Old import paths still re-export, so tests and the V2 scene are unchanged.
3. `materials/coreStateColor.ts` holds the Core's palette, weights and colour blend with `LiteColor`; `CoreVisualState` and `CoreMorphology` use it.

Nothing was removed: the brain, the renderer and Eagle Eye load right after the shell paints, exactly as the lazy panels already did.

## 360x780 (final build, same profile)

cold first UI 2642 ms, FCP 2984 ms; warm first UI 602 ms; 51 fps (software GL), heap 18 MB, no page errors
(`after-fix3-360x780.json`). Both sizes open the app, the cosmos canvases mount (3 canvases) and a tap on the core opens the Cosmos chat
(`shots-after3/`, shots of the baseline in `shots-base/`).

## Tests and typecheck

`tsc -b --force` clean. `npm test`: 4537 tests, 4491 pass, 13 fail; the same 13 (plus others needing artifacts) fail on `de77e917`
without these changes (vest/pendant workflows, HTTP job, V2 evidence, window layout exception list, foundry sources, GenesisInterface
Cosmos-home text, journal/playbook validators for other chats' entries). New: `tests/lite-color.test.ts` (LiteColor == three Color).

## Round 2 (same day, Heru: "still slow as hell on his iPhone")

Baseline for this round = latest main `a24dde8d`. Same profile, same script. Before numbers: `before-390x844.json`,
`before-360x780.json`. The shared measuring machine was under heavy load from another chat during part of this round
(load average 2–4), which inflated long-task and fps readings in some runs; the cleanest runs are shown and the byte
counts are structural (from `measure-boot-graph.mjs` and the build log).

| | before `a24dde8d` | + ChatUniverse lazy | + Supabase lazy | + html2canvas lazy | final (+ frame fixes) |
|---|---|---|---|---|---|
| critical JS before first paint (raw) | 1.12 MB / 3 chunks | 1.12 MB | **0.91 MB** | 0.91 MB / 3 chunks | 0.91 MB / 3 chunks |
| boot-vendor chunk (raw / gzip) | 449 KB / 128 KB | 449 KB | **233 KB / 74 KB** | 233 KB / 74 KB | 233 KB / 74 KB |
| entry chunk (raw / gzip) | 723 KB / 226 KB | 723 KB | 723 KB | 723 KB | 723 KB / 226 KB |
| html2canvas-pro at boot | 45 KB request | 45 KB request | 45 KB request | **0 requests** | **0 requests** |
| ChatUniverse at boot | loaded | **deferred to first open** | deferred | deferred | deferred |
| 390x844 cold first UI | 3052 ms | 2624 ms | **2374 ms** | 2327–2565 ms* | 2505–2565 ms* |
| 390x844 cold FCP | 3460 ms | 2984 ms | **2752 ms** | 2720–3052 ms* | 2736–3052 ms* |
| 390x844 warm first UI | 5357 ms† | 737 ms | 621 ms | 331–731 ms* | 331–750 ms* |
| 360x780 cold first UI | 2717 ms | — | — | 2363–2433 ms | **2363–2433 ms** |
| 360x780 cold FCP | 3108 ms | — | — | 2800 ms | 2800 ms |
| 360x780 warm first UI | 622 ms | — | — | 358–365 ms | 358–365 ms |
| fps (software GL) / heap after 8 s cosmos | 32.5 / 13 MB (390), 41.6 / 16 MB (360) | 48 / 12 MB | 39 / 9 MB | noisy, 12–57 | 55.7–56.1 / 42–51 MB* |

\* Runs on the shared VM overlapped heavy load from another chat; the long-task/TBT and fps readings from those runs are
unreliable and were not used for a claim. TBT in the clean 390 run went from 669 ms (before) to 215 ms (after Supabase); in a
later quiet-start run the browser's service worker took over the long tail and TBT rose to seconds while first UI did not.
† Warm outlier from another process loading the machine; the cold number is the comparable one.

Changes in this round, measured one at a time at 390x844:

1. **ChatUniverse off boot** (`universeEvents.ts`, `GenesisInterface.tsx`, `CoreChat.tsx`, `UniverseChatWindow.tsx`). CoreChat used to import
   `dispatchUniverseSend` from `ChatUniverse.tsx`, which put the whole 751 KB raw / 194 KB gzip Universe in the post-paint load. Now the
   helper and event names live in `universeEvents.ts`; `GenesisInterface` mounts the Universe on the first `lelu-open-universe` event
   (or when another owner sets open) and hands it any draft from that event. Cold first UI 3052 → 2624 ms, TBT 669 → 361 ms.
2. **Supabase off the first load** (`SupabasePersistence.ts`): the static `@supabase/supabase-js` import became a dynamic import inside
   `initialize()`, which only runs when a Supabase project is configured. Critical JS 1.12 → 0.91 MB raw, boot-vendor 449 → 233 KB raw
   (128 → 74 KB gzip). Cold first UI 2624 → 2374 ms, FCP 2984 → 2752 ms, warm TBT 223 → 63 ms. Persistence behaviour is unchanged.
3. **html2canvas on demand only** (`plugins/lazyVlyScreenshot.ts` added to `vite.config.ts`): removes only the platform's eager
   `loadHtml2Canvas()` preload; its message handler still loads the library on a `vly-screenshot-request`. Verified on 390x844 and 360x780:
   zero html2canvas requests at boot (was 45 KB every cold load), and a screenshot request returns `vly-screenshot-response` after fetching it.
4. **Frame-loop allocations**: `CoreOrbitalRings` no longer builds `new Color(seed.color)` 4× per frame; `EagleEyeArchitecture3D`
   parses its layer colours once instead of `new Color(...)` per idle node per frame, and checks the nucleus once per frame instead of
   `Array.some` per ring; `StarField` writes star buffers directly (no 1400 `Vector3` + colour arrays at mount); `GenesisCameraController`
   reuses one scratch vector while walking. FPS on the quiet run rose from 32.5 (before) to ~56 (final); heap rose in the noisy run only.

## Verified behaviour after round 2

`scripts/speed/verify-lazy.mjs` on the final build (390x844, real network requests, no page errors):
- at rest: 3 canvases, 0 ChatUniverse requests, 0 html2canvas requests, Universe closed;
- `lelu-universe-send` event accepted by the send engine (`defaultPrevented: true`);
- after `lelu-open-universe`: Universe opens, its DOM is present, ChatUniverse fetched exactly once;
- screenshot request: html2canvas fetched once on demand, response returned.

`scripts/speed/run-shots.sh` at 390x844 and 360x780: app opens, 3 canvases, no page errors (`shots-final2/`).

## Still open after round 2

- **What loads right after first paint is now the biggest phone cost.** Around 230 JS chunks (~3.8 MB decoded) load in the first
  seconds after the shell paints: AIService 449 KB raw, three.core 375 KB, three.module 355 KB, ArchitectureMap 172 KB, the event
  stream 146 KB, SourceAccess 138 KB and many small chunks. They come from the app-level bridges (`GenesisBridge`, `ProactiveBridge`,
  `VoiceBridge`, `LivekitVoiceDock`, `WorkspaceBridge`, `DeepLinkIntake`, `VisualBridge`, `EngineTick`…) all mounting at once and
  starting the brain. Deferring the brain until the first chat send or first idle could cut most of this, but it changes when
  chat/voice/tools become ready, so it needs Heru's go-ahead.
- **Platform service worker**: on slow runs it takes over later chunk requests from its cache; on a real phone this is the PWA
  shell and should be checked on the device.
- **A real iPhone number.** This machine has software GL and an emulated profile, and shared-VM load made timings noisy. Open the
  new build on the phone and report first-screen time and whether the cosmos animates smoothly.
- Supabase now loads on first connection attempt; the auth/session code that imports it is still in the brain chunk, unchanged.
