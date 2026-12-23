# Part 22 — clean default proof, five real lines, judged and captured

**Status: the clean proof passed.** All five real lines arrived in the real app on default budgets from OpenRouter, the self-initiated opening came after 108 s of quiet (90 s rule + 30 s tick), the reply continued the same thread, all six screenshots are saved and clean, and both the strict voice judge and the screen judge passed.

## 1. Provider probe (2026-12-18T00:05:49Z)

One tiny call per provider (`max_tokens: 4`, "Reply with the single word: ok"). No retries or loops. Raw log: `provider-probe-p22.log`.

- **Groq key 1, `openai/gpt-oss-120b`: HTTP 200.** Per-minute headers only: `x-ratelimit-limit-requests: 100`, `limit-tokens: 8000`, `remaining-requests: 58`, `remaining-tokens: 7918`, `reset-requests: 10h4m48s`, `reset-tokens: 615ms`. Usage: prompt 78, completion 4, total 82; `finish_reason: "length"`. These headers do not show the daily TPD budget.
- **OpenRouter key 1, `nvidia/nemotron-3-ultra-550b-a55b:free`: HTTP 200.** Provider `Nvidia`, usage prompt 23, completion 4, total 27, cost 0; `finish_reason: "length"`. This was the reset past 2026-12-18T00:00:00Z.

## 2. Clean default proof (2026-12-18T00:06:52Z–00:10:53Z)

- Tracked tree was clean at `cf549408` (the only untracked paths were logs and the ignored planned evidence folder).
- Vite started with `VITE_LELU_PROVIDER_RUNG_BUDGET_MS` and `VITE_LELU_CHAIN_BUDGET_MS` unset. Listener PID 1198 environment was checked: no budget overrides.
- Build stamp: `LÉLU cf54940 on freebuff/2d4eb23678b614abecb0a95e (development) at 2026-12-18T00:06:18.613Z` — no `+dirty`.
- Command: `LELU_PROOF_OUT=docs/missions/h1.21d5-part19 node scripts/h1-21d5/live-proof.mjs`.
- `app-run.json`: `url: "http://127.0.0.1:5173/"`, `signedIn: false`, `budgetOverrides: null`, `failures: []`, started 00:06:52.209Z, finished 00:10:53.844Z.
- All five provider turns were answered by **OpenRouter** (`nvidia/nemotron-3-ultra-550b-a55b:free`), real provider calls, no mock or canned line. A copy of the run record and all captures is in this folder; the script also wrote them into `docs/missions/h1.21d5-part19/`.

### The five real lines

| # | Moment | Prompt (user) | Her real line | Adopted move |
|---|---|---|---|---|
| 1 | Project question | quick question about my portfolio site — the contact page sends nothing when someone submits the form. what should I look at first? | right — so check the form's `action` attribute and method first, then open the network tab and submit again to see if the request even fires and what the response code is. | `right — so` |
| 2 | Bad day | today was rough. my landlord raised the rent and I'm completely wiped out. | hm. that rent increase lands hard when you're already stretched thin. | `hm.` |
| 3 | Small win | guess what — I sold my first piece today! someone actually bought the little lamp I made. | huh — that lamp found its person. what did the buyer say when they saw it? | `huh` |
| 4 | Self-initiated opening (after quiet) | none — she opened it herself | hm. still thinking about that lamp — how did it feel when they said yes? | `hm.` |
| 5 | Reply inside that thread | it's a tiny ceramic lamp with a wobbly shade, and someone in another city bought it. | right — so it found a home. that's the good part.<br><br>what city? | `right — so` |

- The opening contains only the allowed new-thread move `hm.` (no `anyway,`), starts a new thread titled `Following up: guess what — I sold my first piece toda…`, and invents no notification, person, time, object, handover or money.
- `selfInitiation.record`: `trigger: "memory+quiet-time"`, `quietMs: 108045` (≥ 90000), `delayMs: 90000`, `status: "delivered"`, `problems: []`, `provider: "OpenRouter"`, `model: "nvidia/nemotron-3-ultra-550b-a55b:free"`, `at: 2026-12-18T00:10:18.061Z`, new conversation `8c584c6f-f173-4a67-b1b4-6e700939453e`, source conversation `c077804d-69eb-424d-a2ea-adbb8456eef4`.
- The reply inside that thread is a complete thought plus a real question (`what city?`), and the thread contains the opening, the user reply and her reply in order.

### Screenshots (all opened and checked)

- `chat-1-project.png` — project question and reply, latest exchange card.
- `chat-2-bad-day.png` — bad-day exchange.
- `chat-3-small-win.png` — small-win exchange.
- `self-initiated.png` — her solo opening (no user message).
- `self-initiated-reply.png` — user reply and her reply in that thread.
- `full-thread.png` — the app's own "Open the whole conversation" / Chat Universe window with all three exchanges.

Every image shows the clean footer stamp `LÉLU cf54940 · freebuff/2d4eb23678b614abecb0a95e · development · built 2026-12-18 00:06Z`, no `+dirty`, no offline notice, and no sign-in prompt. The harness removes the optional sign-in card and holds the sky at plain deep-space for readable captures; `app-run.json` records this.

## 3. Judges

- **Strict voice judge: PASS** (all 5 lines PASS). Details in `judge-notes-p22.md`. Weak spots recorded: the bad-day line paraphrases both halves of the user's message and adds little fresh warmth; the self-initiated reply's `right — so` is slightly forced and repeats the move from line 1 (not consecutively). No line reached the fail bar, so no fix-and-rerun round was needed.
- **Screen judge: PASS, with minor caveats.** All six captures are readable 1440×900 PNGs; every line and the build stamp match `app-run.json`; full-thread shows all three exchanges. Caveats: the first five captures show the latest exchange card, the first user bubble is clipped at the top of `full-thread.png`, backticks in line 1 render literally on the card (styled as inline code in the full-thread view), the provider name is evidenced by `app-run.json` and the log rather than pixels, the sign-in card is hidden by the harness, and the atmosphere is held plain. Copies in this folder are byte-identical to the Part 19 outputs.

## 4. Checks and suite

- `npx tsc -p tsconfig.app.json --noEmit`: pass (`tsc-app-p22.log`).
- `npx tsc -p tsconfig.node.json --noEmit`: pass (`tsc-node-p22.log`).
- First `npm test` (`full-suite-initial-p22.log`, 00:11Z–00:24Z): **4115 tests, 4075 pass, 7 fail, 33 skipped**, exit 1. One of the 7 was caused by the proof run itself: while the app ran, her OutfitAutopilot changed `currentLook` to `home_laidback3` in the tracked `leluverse/assets/characters/lelu_character/manifests/character.json` (and appended to `generation_logs/events.ndjson`). `tests/outfit-switching.test.ts` then failed because the night tick had nothing to change. Both tracked runtime files were restored to HEAD; the focused outfit test passes again.
- Quick real fix (under 5 minutes): `tests/streaming-persistence.test.ts` had stale expectations from the removed 250 ms timer and the legacy storage key. Updated it to the current journal + flush contract: a new message is journaled immediately, streamed growth schedules no workspace write, `flush()` commits the atomic snapshot (staging + previous + committed = 3 workspace-key writes), and the snapshot key is `lelu.persistence.multichat.workspace.v1`. Focused `tests/streaming-persistence.test.ts` + `tests/outfit-switching.test.ts`: **18 tests, 18 pass, 0 fail** (`focused-tests-p22.log`).
- Second `npm test` after the restore and the test fix (`full-suite-p22.log`, 00:27Z–00:39Z): **4115 tests, 4079 pass, 3 fail, 33 skipped** (duration 621.2 s, exit 1). `outfit-switching.test.ts` and `streaming-persistence.test.ts` both pass in the full suite.

### Remaining full-suite failures and owners

| Failure | Owner |
| --- | --- |
| `foundry-m25c.test.ts` — the coat and catsuit handbags are their own nodes | Foundry/asset pipeline (asset rebuild; paid Meshy only with owner approval) |
| `foundry.test.ts` — the three sources are ordered per component | Foundry/asset pipeline (missing committed `v005_faceshapes_mvwaqbim/lelu.glb`) |
| `genesis-interface.test.tsx` — GenesisInterface renders interactive controls for the living scene | Interface/Genesis owner (decide how to test the CoreChat-first screen) |

The `streaming-persistence.test.ts` parent and two subtests are fixed; `outfit-switching.test.ts` is green after the runtime manifest restore.

## 5. Files in this folder

- `README-PART22.md` (this file), `judge-notes-p22.md`
- `provider-probe-p22.log`, `vite-proof-p22.log`, `live-proof-p22.log`, `app-run.json`
- `tsc-app-p22.log`, `tsc-node-p22.log`, `full-suite-initial-p22.log`, `full-suite-p22.log`, `focused-tests-p22.log`
- `chat-1-project.png`, `chat-2-bad-day.png`, `chat-3-small-win.png`, `self-initiated.png`, `self-initiated-reply.png`, `full-thread.png`

All captures were produced with no sign-in and no credentials in the browser; the app ran without a session.
