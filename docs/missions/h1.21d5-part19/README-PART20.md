# Part 20 — rerun the clean default proof, then judge it

**Status: the proof is still blocked on provider quota. No new five lines, no new captures, no judges.**
Unrelated full-suite failures were triaged; eight of thirteen were fixed or brought in line with current behaviour, six failing cases remain (five distinct causes).

## 1. Provider check (2026-12-17T15:42Z–15:45Z)

- Groq `openai/gpt-oss-120b` key 1, tiny 4-token call: HTTP 200 (per-minute tokens available).
- OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free` key 1 and key 2: HTTP 429 `free-models-per-day`; key 7 timed out. Reset: `x-ratelimit-reset` = 1797552000000 = **2026-12-18T00:00:00Z**.
- The real app turn at 15:44Z on default Vite (clean build stamp `LÉLU 7418b9d`, no budget env overrides) got:
  - OpenRouter slot 1 and 2: 429 `free-models-per-day` → refused.
  - Groq slots 1–3: 429 TPD, `Limit 200000`, `Used 197956 / 197952 / 199446`, `Requested 7276`, try again in **37m40s / 37m38s** → **about 16:22Z (11:22 ET)**.
  - The app showed the honest offline notice on the project-question turn. The proof script was stopped; there was no retry loop.
- The tiny Groq 200 was misleading: each key had only about 550 tokens left for the day and a real chat turn asks for about 7.3k. Logs: `provider-probe-p20.log`, `vite-provider-blocked-p20.log`, `live-proof-blocked-p20.log`.

## 2. Clean default proof

Not completed. Vite started from clean tree `7418b9dc` with no `VITE_LELU_PROVIDER_RUNG_BUDGET_MS` / `VITE_LELU_CHAIN_BUDGET_MS` in its environment; build stamp `LÉLU 7418b9d on freebuff/2d4eb23678b614abecb0a95e (development) at 2026-12-17T15:43:27.146Z`, no `+dirty`. The first real turn was refused, so there are no real five lines, no self-initiated opening/reply, and no full-thread capture. The three PNGs in this folder are still the Part 19 offline-notice captures and are **not** passing evidence.

Judges are blocked too: see `judge-notes-p20.md`.

## 3. Full suite triage (run at 15:52Z, log `full-suite-p20.log`)

- `npx tsc -p tsconfig.app.json --noEmit`: pass.
- `npx tsc -p tsconfig.node.json --noEmit`: pass.
- `npm test`: **4115 tests, 4076 pass, 6 fail, 33 skipped** (was 14 fail in Part 19).

Fixed in this branch:

| Failure | Cause | Fix |
| --- | --- | --- |
| `credential-exposure.test.ts` — contabo workflow secret | The test treated every workflow env secret as a client-build input; the two `contabo-*` workflows only SSH to the VPS and never build a client. | Exempted `contabo-*` workflows with a guard that they contain no client build step. |
| `engineering-workflow-recovery.test.ts` — create new file | The repo's pre-read create-overwrite guard (commit `b23ce418`, 2026-12-14) reads the target first; the test's fake copy returned test source for *any* `tests/` path, so the promised new `tests/brand.test.ts` looked existing and the create was refused. | Fake copy now returns the test stub only for the one test it lists; a new test reads as absent. |
| `genesis-interface.test.tsx` — placeholder overlay test | `CoreChat` and `CosmosWorkspace` called `createPortal(..., document.body)` during render, so server-side render threw `document is not defined`. | Both components return `null` when `document` is undefined. |
| `mission11-integration.test.ts` — composer documents | Stale source regex: preview moved to `universe/attachments.ts` with `.slice(0, 800)`. | Test now checks the preview in `attachments.ts` and `prepareAttachments(files)` in `ChatUniverse.tsx`. |
| `mission11-integration.test.ts` — window controls | Stale regex `/ContextMenu/`: the window now renders its own `role="menu"` row beside `CircularControl`. | Check `CircularControl` and `role="menu"` instead. |
| `neural-multiverse.test.ts` — V2 committed evidence | Committed architecture graph drifted from the source. | Regenerated with `npx tsx scripts/neural/build-cognitive-architecture.ts`. |
| `supabase-config.test.ts` — skipping remembered | Stale test for the removed full-screen "Continue without an account" dialog; the gate is now a non-blocking positioned card and persists nothing when disabled. | Replaced with a test for the current card contract. |

Also fixed in Part 19 and confirmed green here: `personality-voice.test.ts` anti-catchphrase wording, and the two named journal/playbook data files.

Remaining failures (recorded with cause and owner):

| Failure | Cause | Owner |
| --- | --- | --- |
| `foundry-m25c.test.ts` — coat/catsuit handbags are their own nodes | The `bronze_velocity` look GLB has no `bronze_lotus_bag` node; the asset was not regenerated/imported. | Foundry/asset pipeline (needs an asset rebuild; paid Meshy only with owner approval). |
| `foundry.test.ts` — three sources ordered per component | Missing committed file `leluverse/assets/characters/lelu_character/rig/v005_faceshapes_mvwaqbim/lelu.glb`. | Foundry/asset pipeline. |
| `genesis-interface.test.tsx` — interactive controls for the living scene | Still expects the old `data-lelu-home` / Infinite Library / Notifications markup in server-rendered HTML; the first screen is now the CoreChat Cosmos, whose portals need a DOM. | Interface/Genesis owner (decide whether to update the test to the CoreChat-first screen or add a DOM-based test). |
| `streaming-persistence.test.ts` (parent + 2 subtests) | Stale expectations from the removed 250 ms timer: new messages are now journaled immediately and streamed growth waits for the turn's flush; `flush()` reports 3 workspace-key writes instead of 1. | Persistence/DurableWriter owner (update the test to the journal + flush contract). |

## 4. What is needed to finish Part 20

1. Wait until after **2026-12-18T00:00:00Z** for OpenRouter's daily free quota, or add credits/key; Or Groq after **~16:22Z** (verify with the broker log that `Requested` fits under the remaining daily tokens, not just a tiny probe).
2. Start Vite clean on defaults, rerun `LELU_PROOF_OUT=docs/missions/h1.21d5-part19 node scripts/h1-21d5/live-proof.mjs`, then run the voice and screen judges and replace the pictures with the real five captures.
