# Full app and workspace check — 2026-12-22

Branch checked: `freebuff/3152c9e69b75a305609bd265`, started from `mission/genesis-crash` (`d3c54ad6`).
Per-size browser numbers were taken on `d3c54ad6`. Then `freebuff/eagle-eye-core` (`08cb0988`) was merged forward, typecheck and build passed again (`cc4d5e1c`), and the mic/creative-dock and thread checks ran on that build.

Build underneath the test: `npm run build` (`vite build`, production `dist/`), served by `PORT=4173 bun run server.ts`.

## 1. Default branch truth

- `origin/main` = `f354012a` ("Merge the external HTTPS check for the voice deployment workflow"). It is an **ancestor** of `mission/genesis-crash` (`d3c54ad6`) and of `mission/vest-pendant-looks` (`a07d30bf`), so the voice branch and the pendant/vest work are already contained in both side branches.
- `mission/genesis-crash` is **597 commits ahead of main**. It holds: the P210–P222 pendant work, the vest D68–D77 work, the phone budget and Earth look fixes (`34b89303`, `50d27a29`, `efaaaed1`, `caeb6103`, `d3c54ad6`), and all the Mission 44.9 / WP20 / WP21 / Neko / capability work.
- 146 remote branches exist; **71 are not merged into main**. The full list with commits-ahead counts is in [unmerged-branches.txt](unmerged-branches.txt).
- Newest unmerged feature branch found: `freebuff/eagle-eye-core` (`08cb0988`, 1 commit over genesis-crash): Eagle Eye overlay with activity markers, now readout and filters on the Earth core. It was merged forward into this branch.
- Merged forward here: `freebuff/eagle-eye-core` only (one commit). The other 70 branches are older lines and were not merged; most are histories behind genesis-crash or experimental (`b2-*`, `experiment/*`, `claude/*`).

## 2. Build, typecheck, tests

| Check | Result | Number |
|---|---|---|
| Typecheck (`npm run typecheck`) before merge | exit 0 | — |
| Build (`npm run build`) before and after merge | exit 0 | built in 8.1 s / 10.3 s |
| Automated tests (`npm test`) on `d3c54ad6` | exit 1 | 4239 tests, 4189 pass, **17 fail**, 33 skipped, 831 s |
| Typecheck + build after merging eagle-eye-core | exit 0 | — |

Failing test files (17 tests): `credential-exposure` (1: workflow secret would be compiled into a client build), `foundry-m25c` (1: `bronze_lotus_bag` node missing), `foundry` (1: `lelu.glb` not found), `genesis-interface` (2: `document is not defined` in SSR render), `h1-4-internal-engineering` (1), `mission11-integration` (2: document handoff and expandable control tab), `neural-multiverse` (1: V2 evidence mismatch), `p7-product-workflow` (1: vest 11 stages), `p8-second-product` (1: pendant 11 stages), `self-change-awareness` (2: journal entries and playbook scripts), `streaming-persistence` (2), `supabase-config` (1), plus one more listed under failing tests (17 total).

## 3. Full app run on every size

Chromium (Playwright 1.62) with SwiftShader software GL, iPhone UA at DPR 3 for the three phones and 1024x659 DPR 1 for desktop. Raw numbers: [result-360x780.json](result-360x780.json), [result-390x844.json](result-390x844.json), [result-430x932.json](result-430x932.json), [result-1024x659.json](result-1024x659.json). Extra checks: [extras.json](extras.json), [threads.json](threads.json).

Every size booted (`#root` in 466–648 ms) and every main screen opened: home core, chat, Cosmos, Genesis Scene, Chat Universe, Thread workspace, Projects workspace, Neural Map, Eagle Eye (Earth panel, `data-lelu-eagle-eye`), Creative Objects dock.

| Size | Heap (idle→dock) | Triangles | Draw calls | raf fps (home / chat / Cosmos) | Contexts (home→dock) | Soak (s, switches, alive, lost) | Soak heap |
|---|---|---|---|---|---|---|---|
| 360x780 | 40.8 → 35.0 MB | not published* | not published* | 18.8 / 2.3 / 53.8 | 2 → 5 | 184 s, 21, alive, 0 | 45.8 MB |
| 390x844 | 38.7 → 37.3 MB | 4038 (one sample) | 16 (one sample) | 12.9 / 4.6 / 21.5 | 2 → 5 | 185 s, 21, alive, 0 | 46.3 MB |
| 430x932 | 38.2 → 34.7 MB | not published* | not published* | 21.8 / 6.5 / 37.9 | 2 → 5 | 186 s, 21, alive, 0 | 45.3 MB |
| 1024x659 | 37.9 → **330.9 MB** | not published* | not published* | **4.1** / 11.8 / 31.4 | 2 → 3 | 184 s, 20, alive, 0 | **337.8 MB** |

\* `window.__leluRenderStats` only published a value once (the 390x844 mic sample: 4038 triangles, 16 draw calls). On the other screens it stayed absent, so the ~20k triangle and draw-call parts of the phone budget could not be confirmed on this VM.

What this shows against the budget:
- Heap: phones stay at 35–46 MB, under the ~120 MB budget. **Desktop 1024x659 fails the budget: 330.9 MB heap and 337.8 MB after the soak**, 2–4 fps on home / Eagle Eye / Creative dock, and 43 s of long tasks in the soak.
- Triangles: one measured sample 4038 (under ~20k); not readable on the other screens.
- Contexts: home starts at 2 (budget met), but opening Genesis Scene, Thread workspace and Projects adds contexts (3, 4, 5), and the 3-minute soak opened **15 contexts (phones) / 9 (desktop)**, 0 lost. The 2-context budget is not held across scene switches.
- Crash: no page crash event in any of the 4 runs; every soak stayed alive. Console errors: 503 from `/api/engineer/status` and `/api/knowledge/relay` (backends without keys), connection refused to local LLM ports (11434, 8080, 1234, 8000), one 400 from open-meteo geocoding. No page error (JS exception) in the soak.
- Soak switch wall time (includes fixed 3 s settle + 1.5 s sample): 8.6–9.2 s.

## 4. Voice while busy

**The live voice tunnel is dead in this environment.** Measured:
- `/api/voice/status` → `configured:false`, `stt:false`; `/api/voice/vox/health` → `available:false`, worker `127.0.0.1:8788` `unreachable`.
- `/api/model/status` → every provider `UNCONFIGURED` (anthropic, groq, openrouter, cerebras, mistral, fireworks, gemini, githubModels). No chat reply can be generated.
- In the built app the mic button `Talk to LÉLU (cosmos-core)` exists on all four sizes; one tap changes it to `Retry microphone (cosmos-core)` and shows **"Lélu Voice — No microphone was found on this device."** (container has no audio device). Pictures: [360x780](360x780-voice-mic-on.png), [390x844](390x844-voice-mic-on.png), [430x932](430x932-voice-mic-on.png), [1024x659](1024x659-voice-mic-on.png).
- Closest real local check: the voice test files pass in `npm test` (voice-live-conversation, voice-natural-turns, voice-microphone-integration, voice-vox-routes, etc. are not in the 17 failures). Voice while workspace is busy (3 turns with task progress) was **not** possible to run.

## 5. Pendant and vest in the universe

**Not done. LÉLU cannot place them in the universe yet.**

- The Creative Objects dock (opened from Chat controls → Creative objects / `Expand creative objects`) shows **"0 in cosmos"** with only three generic build buttons: Gown, Pendant, Chair. Pictures: [390x844-creative-dock.png](390x844-creative-dock.png) and one per size.
- Exact failing step: `cosmos.object.spawn` (`src/core/cosmos/objects/CosmosObjectTools.ts:173`) needs a Studio build artifact (`buildOf(artifactId)`, a `BuildProgram`). No source module builds or imports the H1-59 reference files. `CreativeObjectsDock.tsx:131` builds only `buildProduct("pendant", { discDiameter: 26, stoneDiameter: 11, bezelWall: 1.4 })` — the generic "Bezel-set pendant" template from `src/core/couture/product.ts:633` — and the gown/chair templates. The reference pendant parts (P222 STL ×12) and the reference vest (D77 GLB) exist only under `docs/missions/h1-59/evidence/` and nothing in `src/` or `scripts/` loads them into the Cosmos store. `localStorage` has no `lelu.creative.objects.v1` and no cosmos objects.
- The reference geometry itself is also not finished: P222's own job report (`job-p222-report.json`) says `pass: false`, `features_ok: false`, `bail_ok: false`, apex outline angle jump 47.99° vs limit 8°, render-vs-photo IoU 0.4299. The vest D77 is the latest moulded solid (GLB in `step8d77/exports/`).
- Reference renders (not from the universe): pendant [front](reference/pendant-P222-front.png), [bail 3/4](reference/pendant-P222-bail-3q.png), [emblem close](reference/pendant-P222-emblem-zoom.png); vest [front vs reference](reference/vest-D103-front-vs-reference.png), [3/4](reference/vest-D103-three-quarter.png), [top](reference/vest-D68-top.png).

## 6. Many threads and workspaces

Measured on the merged build (`cc4d5e1c`) at 390x844. Raw data: [threads.json](threads.json); pictures [threads-1-chat.png](threads-1-chat.png), [threads-2-chat.png](threads-2-chat.png), [threads-switch-end.png](threads-switch-end.png), [workspace-WORKSPACE-RED-11.png](workspace-WORKSPACE-RED-11.png), [workspace-WORKSPACE-BLUE-22.png](workspace-WORKSPACE-BLUE-22.png).

- Chat Universe: 2 chats at open. First tap on **New chat** made 3 chats; typing `ALPHA-ONE-7731` sent and the card title changed to that text. LÉLU replied: "I'm in offline mode right now — all AI providers are unreachable or unconfigured…". A second and third **New chat** tap did not create a new chat or move the target (chat count stayed 3, header stayed `ALPHA-ONE-7731`), so `BRAVO-TWO-8842` and `CHARLIE-THREE-9953` were sent into the same conversation. **Isolation across several live chat threads was NOT verified** — the test could not open a second writable chat from this button.
- Card/window switching: 14 clicks, 358–413 ms from click to composer visible (+350 ms settle wait), median 368 ms. Every click showed the same single conversation; no separate thread state could be compared.
- Projects workspace: **Create project** worked twice — `WORKSPACE-RED-11` and `WORKSPACE-BLUE-22` both appear in the Projects list (Projects · 3, with Fashion and Jewelry).
- Workspace actions in two workspaces at once: **not run**. `/api/engineer/status` answers 503 (`LELU_ENGINEER_TOKEN` not set, engineering API disabled) and every model provider is UNCONFIGURED, so no background task or agent action can start. Projects show "0 runs".

## How to reproduce

```bash
bash scripts/setup-browser-libs.sh            # Chromium libs + DejaVu fonts (private, no sudo)
npm ci
npm run build
PORT=4173 bun run server.ts &
eval "$(bash scripts/setup-browser-libs.sh --env)"
node docs/missions/h1-59/evidence/full-app-check-2026-12-22/verify.mjs --soak=180
node docs/missions/h1-59/evidence/full-app-check-2026-12-22/extras.mjs
node docs/missions/h1-59/evidence/full-app-check-2026-12-22/threads.mjs
```

## Clock

The check ran far past the 5-minute rule because the test suite alone took 831 s and four 3-minute soaks took ~25 min. Slowest step: the automated test suite (831 s), then the per-size soak (≈5 min each).
