# Part 21 — rerun the clean proof after the Groq daily reset

**Status: the proof is still blocked by provider quota. No new five lines, no new captures, no judges.**
The tiny Groq call passed, but the real app turn refused with a daily token (TPD) limit, and the limit did not reset at the expected time.

## 1. Provider probe (2026-12-17T16:32:05Z)

- Groq `openai/gpt-oss-120b`, tiny 4-token call (`max_tokens: 4`, "Reply with the single word: ok"):
  - Key 1: **HTTP 200**; per-minute `x-ratelimit-remaining-tokens: 7918`, `x-ratelimit-limit-tokens: 8000`, `x-ratelimit-remaining-requests: 37`.
  - Key 2: **HTTP 200**; remaining-tokens 7918, remaining-requests 79.
  - Key 3: **HTTP 200**; remaining-tokens 7918, remaining-requests 62.
- Those headers are the per-minute window. They do **not** show the daily TPD budget, and a tiny call fits under the few thousand tokens left per key.
- OpenRouter key 7 tiny call timed out after 45 s (HTTP 000, no bytes). Keys 1 and 2 were not re-probed (the task asked for one Groq probe); their free daily reset from Part 20 remains **2026-12-18T00:00:00Z**.
- Raw probe log: `provider-probe-p21.log`.

## 2. Clean default proof (started 16:32Z, stopped 16:35Z)

- Tree was clean at `b0c9ba5b`; Vite started with no `VITE_LELU_PROVIDER_RUNG_BUDGET_MS` / `VITE_LELU_CHAIN_BUDGET_MS` in its environment (listener environment checked).
- Build stamp: `LÉLU b0c9ba5 on freebuff/2d4eb23678b614abecb0a95e (development) at 2026-12-17T16:32:16.963Z` — no `+dirty`.
- `LELU_PROOF_OUT=docs/missions/h1.21d5-part19 node scripts/h1-21d5/live-proof.mjs` sent the three topics at 16:32:58Z, 16:33:21Z and 16:33:42Z.
- Every reply was the honest offline notice. The broker log (`vite-provider-blocked-p21.log`) shows why:
  - OpenRouter slot 1: `429 free-models-per-day` → refused.
  - Groq slot 1: `429` TPD, `Limit 200000, Used 194436, Requested 7044. Please try again in 10m39.3s`.
  - Groq slot 2: `429` TPD, `Limit 200000, Used 195210, Requested 6936. Please try again in 15m27.0s`.
  - Groq slot 3: `429` TPD, final refusal shows `Used 194989, Requested 7044` (the wait hint is cut off in the log; by the same decay it is about 14.6 min).
- I stopped the proof script as soon as the first three turns were clearly offline-notice replies. There was no retry loop.
- Result: **no real project-question, bad-day or small-win line; no self-initiated opening; no reply inside that thread; no full-thread capture; no five screenshots.** The three PNGs in this folder are still the Part 19 offline-notice captures and are **not** passing evidence. (The Part 21 blocked-run captures were discarded so they cannot be mistaken for proof.)

## 3. Why the "daily reset at 16:22Z" did not happen

- Part 20's `try again in 37m40s` at 15:44Z pointed at about 16:22Z. At 16:33Z, eleven minutes after that, the same keys still showed `Used 194436 / 195210 / 194989` of 200000. A fixed daily reset at 16:22Z would have left `Used` near zero.
- The numbers match a rolling token window: each key's usage frees at roughly 139 tokens/min (Groq's own hint), and the "try again in" time moves with the oldest tokens. Part 20 saw 37m40s; Part 21 sees 10m39s / 15m27s / ~14.6m.
- One ~7k-token chat turn re-locks a key for about 50 minutes (7000 / 139 ≈ 50). The three keys become usable one turn each around **16:44Z, 16:48Z and 16:49Z**. Between those times and the 45-minute report deadline (~17:10Z) they can serve about three real turns in total. The proof needs **five** provider turns (three chat turns, the self-initiated opening, and the reply inside that thread), and the later turns request more tokens than the first (more history), plus possible voice-check retries.
- Starting the proof now would fail after three turns and burn all remaining quota for the day. Per the playbook rule, I did not start it.

## 4. Checks

- `npx tsc -p tsconfig.app.json --noEmit`: pass (`tsc-app-p21.log`).
- `npx tsc -p tsconfig.node.json --noEmit`: pass (`tsc-node-p21.log`).
- `npm test`: **4115 tests, 4076 pass, 6 fail, 33 skipped** (duration 630.5 s, exit 1; log `full-suite-p21.log`). Same count as Part 20; no code changed in this round.

## 5. Remaining full-suite failures

Unchanged from Part 20; causes and owners are in `README-PART20.md`. The 6 failing cases:

| Failure | Owner |
| --- | --- |
| `foundry-m25c.test.ts` — the coat and catsuit handbags are their own nodes | Foundry/asset pipeline |
| `foundry.test.ts` — the three sources are ordered per component | Foundry/asset pipeline |
| `genesis-interface.test.tsx` — GenesisInterface renders interactive controls for the living scene | Interface/Genesis |
| `streaming-persistence.test.ts` — parent "streaming writes are coalesced, and a finished turn is durable" + subtests "the deltas do land, on their own, without anyone flushing" and "a finished turn is durable immediately, not in 250ms" | Persistence/DurableWriter |

No small quick fix was attempted this round; the task allowed leaving the owners list.

## 6. What is needed to finish

1. Fresh quota: OpenRouter free daily quota after **2026-12-18T00:00:00Z**, or OpenRouter credits/a working key; or new Groq keys/accounts; or wait until enough of the three Groq keys' rolling usage ages out to cover five turns (roughly 30k+ tokens across the run, not just one ~7k turn).
2. Rerun the clean default proof from a clean tree on defaults, then open the five captures and run the strict voice and screen judges.
