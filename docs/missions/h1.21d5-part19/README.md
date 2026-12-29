# H1.21D5 Part 19 — five moments and default budgets

**Status: code and checks landed; the clean real-app proof is blocked by provider quota.**

## What landed

- Bad-day supportive stance now asks for warmth or a small real take in her own words, naming at most one concrete detail. `voiceHeld` counts copied content words and rejects a supportive reply that copies more than half of them; the retry names the reason.
- Small-win excited stance now says not to restate the news and to give her own reaction or ask one short specific question. `voiceHeld` rejects a reply with no question and no reaction.
- Self-initiated new threads pass `newThread` and only offer `hm.`, `huh` or `hang on` — never `anyway,`. The instruction also says never to start a new thread with `anyway,`. The new thread is tagged `self-initiated`.
- Replies inside a self-initiated thread must end as a complete sentence and contain a question or a finite-verb thought, not a bare fragment.
- Move exclusion looks back over her last three assistant turns and also excludes any move used twice in her last four turns. The correction now lists only the currently available moves, so a retry cannot reuse the excluded one.
- Default budgets in `ProviderResolver.ts` are `150_000` ms per rung / `300_000` ms for the chain, and `OpenRouterProvider.timeout` is `150_000`. Measured live latency was 35–84 s; a 90 s rung produced the honest offline notice on the bad-day turn.
- Proof captures hold the sky at plain deep-space and hide the chosen 91 s static/rainbow/hurricane overlay (the atmosphere is a visual cycle, not a rendering fault). The script also captures a full-thread view from “Open the whole conversation”.
- Unrelated journal/playbook data fixes: the two named failures (`cosmos-creative-runtime-integration.json`, `2026-12-14-reply-check-in-chat.md`) plus the next latent data errors (`2026-12-14-loop-finish.md`, `2026-12-08-h1-21b-procedural-behaviour.md`, spend totals in `h1-21d-conversation-fluency.json` and `h1-21e-experiential-learning.json`).

## Checks

- `npx tsc -p tsconfig.app.json --noEmit`: pass.
- `npx tsc -p tsconfig.node.json --noEmit`: pass.
- Focused tests (`part17-voice-proof`, `self-initiated-thread`, `self-change-awareness`, `reply-checks`, `personality-voice`): **60 pass, 0 fail** (`focused-tests.log`).
- Full suite (`npm test`, log in `full-suite.log`): **4115 tests, 4068 pass, 14 fail, 33 skipped**. One failure was our new wording checked by `personality-voice.test.ts`; it was fixed after the run and that file now passes. The 13 remaining failures are outside the Part 19 files (credential exposure workflow, engineering workflow recovery, foundry assets, GenesisInterface, mission11 integration, V2 architecture evidence, streaming persistence, Supabase config) and still need their owners.
- Vite build stamp on the blocked capture: `LÉLU 37e5c8f`, no `+dirty`. Vite was started with no budget environment overrides; the listener environment had zero `VITE_LELU_PROVIDER_RUNG_BUDGET_MS` / `VITE_LELU_CHAIN_BUDGET_MS` values.

## Why the real-app proof is blocked

The clean run at 15:04 UTC on `37e5c8f` was started on defaults only. Both providers were out of quota:

- OpenRouter: `429 free-models-per-day` after the first slot; the second slot was also refused.
- Groq: all slots `429` on tokens per day (TPD), resetting in roughly 27–37 minutes.

The app showed the honest offline notice (`chat-1-project.png`, `chat-2-bad-day.png`, `chat-3-small-win.png` are those blocked-run captures, not passing lines). Earlier clean runs before quota exhaustion produced real OpenRouter answers:
- `right — so check the browser's Network tab on submit: if the request never fires, it's a preventDefault or missing action; if it fires but returns 4xx/5xx, the endpoint or payload is the problem.` (project, `ce341cb4` clean run)
- `hm. that rent jump lands hard when you're already stretched thin.` (bad day, `5decc188` clean run, before the move-retry fix)
- `hm. — what kind of lamp was it?` (small win, same run)
Those early lines are **not** a valid final five-moment proof: they reused `hm.` before the retry correction was fixed, and the self-initiated opening/reply and full-thread capture did not complete before quota ran out.

## Still needed

1. Fresh Groq or OpenRouter quota (TPD reset or credits/key), then rerun:
   `LELU_PROOF_OUT=docs/missions/h1.21d5-part19 node scripts/h1-21d5/live-proof.mjs` against a freshly started Vite with no budget env overrides.
2. Voice judge and screen judge on the completed five real lines and the full-thread capture.
3. Decide whether to fix the 13 unrelated full-suite failures or record them as separately owned.
