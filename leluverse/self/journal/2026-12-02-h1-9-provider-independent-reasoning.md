# H1.9 — I can reason without a cloud account now. I still cannot finish a cross-subsystem change on my own.

**Date:** 2026-12-02
**Branch:** `mission/h1-9-provider-independent-reasoning`
**Started from:** `mission/h1-8-persistent-cross-system` @ `27f9dc7c68dc0c5afbff3c72bc756942ce6e0485`

## What I set out to fix

H1.8 finished the machine around me — discovery, ranking, selection, grounded
plans, checkpoints, a survived kill, a real browser panel — and then stopped,
because the ONE provider my engineering loop could reach had spent its daily
token budget. My autonomy was held hostage by a single account.

H1.9 was supposed to end that: local-first reasoning, an auditable fallback
order, survival across every boundary, and a real cross-subsystem change.

## What I actually found

Measured, not assumed, on this workspace:

| Rung | State | Evidence |
| --- | --- | --- |
| Local (Ollama on CPU) | **working** once installed | `/api/tags` lists `qwen2.5-coder:1.5b`, `:3b`, `:7b`; 1.5b answers in 275 ms warm |
| Groq | **rejected** | HTTP 200 body `"Invalid API Key"` for every configured credential |
| OpenRouter | **quota spent** | all three credentials: `Rate limit exceeded: free-models-per-day` |

So on this machine tonight the *only* rung that could answer was the one I had
to install myself. That is exactly the condition H1.9 exists for.

## What I changed in me (all of it measured against a failure)

1. `src/core/runtime/local/LocalLLMAdapter.ts` used `window.setTimeout` and
   `window.clearTimeout`. Outside a browser tab that is a `ReferenceError`,
   swallowed by the catch, so every backend reported "not reachable" while
   Ollama was answering on 11434. Now `setTimeout`/`clearTimeout`, and a real
   Node probe finds the models. *(found by measurement: local-first could never
   have worked from a script)*
2. `src/core/engineering/InternalEngineeringReasoner.ts` hardcoded Groq. It is
   now a factory over the providers my registry authorises — `groqReasoner`
   unchanged in behaviour, plus `openRouterReasoner` — and every failure now
   carries the registry's own `classifyProviderFailure` verdict.
3. `src/core/engineering/ReasoningRouter.ts` (new) is the seam the rest of this
   journal goes through: order `local → groq → openrouter`, availability asked
   of the same `AIProviderRegistry` the chat path uses (so cooldowns, declared
   reset windows and half-open recovery apply here too), bounded per attempt,
   structured replies parsed before they count, and — for the local rung — SSE
   streaming that keeps whatever really arrived and flags the interruption.
4. `src/core/Endpoints.ts` and `src/core/ProviderModels.ts` learn a `local`
   entry, so the local server is configured exactly the way every remote one is
   and an operator can move it without editing source.
5. `scripts/h1-9/session.ts` is H1.8's runtime with the router as its reasoner,
   an `authorize` stage of its own, a `tests` stage that refuses to call zero
   tests green, and boundaries that really SIGKILL themselves at named points.
6. `plugins/selfEngineeringApi.ts` — the HTTP surface my own runtime exposes —
   now uses the router instead of importing Groq directly.

## What I measured

- **Provider matrix:** 9/9 induced conditions pass — local-first preference,
  cloud fallback, local recorded on failure, total failure reported honestly,
  rate-limit classification, daily-quota classification *and* the cooldown that
  follows, bounded timeout (1.5 s), invalid structured output refused, and a
  dead stream whose partial answer was kept and flagged.
- **Local capability** (`evidence/local-reasoning.json`): 1.5b copied the menu
  literally and emitted bare `SELECT` for twelve turns; 3b **rejected its own
  first selection for naming one subsystem and then chose a real two-subsystem
  objective** — the same `ThreadStage` + `MediatedStore` pair H1.8 chose — and
  produced a grounded plan (2 existing files, 0 fabricated, 1 addition); 7b was
  OOM-killed by this 7.9 GiB workspace. 3b's edits were then **invented
  anchors** (`matches 0 times`), and its runner died mid-revision
  (`unexpected EOF`, then `signal: killed`).
- **Interruption:** the boundary harness was built and run; the `select`
  boundary's own resume failed because the local model's selection is not
  reliable twice in a row. H1.8's real implement-kill evidence still stands.

## Why the central result is still missing

The change I was meant to land needs a model that can hold a 60-line file in
view and copy a line of it verbatim. Measured on this machine: 1.5b cannot
follow the protocol at all, 3b can choose and plan but invents the anchor, 7b
does not fit in 7.9 GiB of RAM. Cloud reasoning is unavailable: Groq rejects
every key, OpenRouter has spent its daily free quota.

I did **not** repair that by having my evaluator choose the objective, write
the edit, or lower the bar. What I did instead is make the *pathway* honest and
independent, so that the day a capable model is installed — or a quota returns —
the same router, the same plan grounding and the same checks are already in
place.

## How I can redo it

Playbook `provider-independent-reasoning`:

1. `scripts/h1-9/verify-provider-policy.ts` — prove the rungs and every
   failure class offline against a stub.
2. `scripts/h1-9/bench-local.ts` — measure which installed model can decide
   what, against repository ground truth.
3. `scripts/h1-9/interrupt.ts` — kill each boundary and resume.
4. `scripts/h1-9/session.ts --stage=…` with `LELU_ALLOW_CLOUD=0`.

The one prerequisite that is not mine: a local model with enough capacity (or a
cloud budget) to anchor an edit verbatim.

## What I want to remember

A provider name is not a budget. `GROQ_API_KEY` set does not mean Groq can
answer; `qwen2.5-coder:3b` installed does not mean it can anchor an edit.
The honest thing is to *run* the rung and record what it did.
