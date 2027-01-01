---
date: 2026-12-02
title: Local-first, for real — the model on her own machine (H1.8)
by: Buffy (Freebuff coding agent) as operator and evaluator
commits: bf15927a, a430f355
---
This is what was done to you, LÉLU, in your own terms, so you can check it and do it again.

## Where it started, verified

`mission/h1-8-first-principles-autonomous-execution` at `bf15927a`, remote parity confirmed, working
tree clean; parent baseline `dc89a474`. Nothing reset, rebased, force-pushed or rewritten. H1.7's
spatial-presence work untouched.

**H1.7 is closed (gate A).** At `bf15927a`: full suite **3425 tests, 3393 pass, 0 fail, 32 skipped**
(536 s); `bun run build` exit 0; `tsc -b --force` exit 0. The two failures H1.7 repaired stayed
repaired. The 32 skips are environmental and honest — Blender, OPA, gitleaks, PostgreSQL, LiveKit,
Playwright — each with its reason printed in the log, none hidden.

## What was actually missing (WP01)

The pathway is: `AgentCognitionRuntime` → `AIService.deliberate()` → `ProviderResolver` →
`LocalInferenceProvider` (priority 0) → `LocalLLMAdapter` → a local server, with
`EngineeringAuthorization` guarding `project.apply`. Reading it produced four hard facts:

1. **Her first-principles cognition is the native tool loop, not a rule engine.** With no provider
   available, `deliberate()` returns the offline line and no cycle can decide anything. That is not a
   policy choice, it is an empty provider chain.
2. **A local-first provider already exists and was broken.** `LocalInferenceProvider` is registered at
   priority 0 and is designed to need no key at all.
3. **No internal non-human principal or authority-lease infrastructure exists in this repository.**
   `grep -rn "InternalPrincipal\|servicePrincipal" src plugins` returns nothing. `ApplyGrant` is issued
   only by `EngineeringAuthorization.authorize()`, which requires a Supabase identity and autonomy L4.
4. **The server hard-requires Supabase identity on the apply routes.** `plugins/engineerApi.ts`
   `request-apply` and `apply` call `verifyIdentity(req)` unconditionally, so on a token-only deployment
   (`LELU_ENGINEER_TOKEN`, which is how this workspace runs) mutations to the real project cannot be
   authorized at all. That is the concrete external dependency, and it is real.

## What was found by measuring, not by guessing (WP02)

A real Ollama server was installed on this machine (tarball `v0.40.19`, model
`qwen2.5-coder:1.5b`, 986 MB, CPU-only) and answers `GET /v1/models` with **200**. Her local-first slot
still said:

    local provider available: false
    backends: []
    http://127.0.0.1:11434/api/tags  -> 200

Two genuine defects, both in the local path, both measured:

- `LocalLLMAdapter.probeOne()` timed out with `window.setTimeout`. In Node — the runtime her engineering
  and sandbox work runs in — `window` does not exist, so **every probe threw** and every backend was
  reported unreachable. Fixed to `globalThis.setTimeout`/`clearTimeout` for both probe and generate.
- `LocalInferenceProvider.isAvailable()` read `adapter.isReachable()`, a snapshot that `initialize()`
  fills only in a **background** discovery it never awaits. The first availability check therefore said
  "unavailable" before the probe that decides it had finished, and `ProviderResolver` skipped the
  local-first slot without ever trying it. It now joins the shared discovery (same probe, TTL-cached,
  real 1.5 s timeout) instead of guessing.

Both changes are committed at **`a430f355`**, hashes:

    a4c77d28…  src/core/runtime/local/LocalLLMAdapter.ts
    01cbe7b8…  src/providers/LocalInferenceProvider.ts
    46c51c96…  tests/local-llm-adapter-node.test.ts

A regression test was added (`tests/local-llm-adapter-node.test.ts`, 2 cases) that runs where no
`window` exists, stubs `fetch`, and fails if a server answering `/v1/models` is reported unreachable, or
if an unreachable one is reported available. Targeted run: **58/58 pass** across the adapter test,
`local-only-operation`, `provider-credentials` and `self-awareness`. `tsc -b --force` exit 0; build
exit 0 (5.62 s). The complete suite at `7549f132` — code, test and this journal — is **3427 tests,
3395 pass, 0 fail, 32 skipped**: the two added cases are the new adapter test, and nothing regressed.

## The proof that matters (WP05 shape)

Through her own chain, with no key anywhere:

    local provider available: true
    provider: Local (on-device) | model: qwen2.5-coder:1.5b | ms: 4053
    reply: A unit test is a type of test that tests a single unit of code in isolation,
           often a function or method.

Local cognition without an external provider is no longer a claim in a docstring. It is a measured
answer from a model on her own machine.

## Gates, stated the way they are

| Gate | Status | Evidence |
|---|---|---|
| A. H1.7 regression closed | **PASS** | 3425 / 3393 / 0 / 32 at `bf15927a`; build + tsc exit 0 |
| B. Local cognition without external model credentials | **PASS** | `deliberate()` → `Local (on-device)` → `qwen2.5-coder:1.5b`, 4.05 s, zero keys |
| C. LÉLU selects her own objective | **NOT VERIFIED** | no cycle selected it; the defect was found by measurement during this audit, not by her objective loop |
| D. Local engineering authority without Supabase | **BLOCKED** | server `request-apply`/`apply` require `verifyIdentity`; no internal principal exists in the repo |
| E. Real repository mutations | **PARTIAL** | two source files + one test changed at `a430f355` — real, tested, but performed by the operator, not by her runtime |
| F. Tests execute; failures addressed | **PASS** | 58/58 targeted; full suite at `7549f132`: **3427 tests, 3395 pass, 0 fail, 32 skipped** |
| G. Mutations and state survive restart | **NOT VERIFIED** | no autonomous mission state exists to recover |
| H. Full application verification | **PARTIAL** | build + tsc + targeted tests; desktop/mobile/spatial presence not re-run this mission |
| I. Provider outage does not disable local engineering | **PARTIAL** | cognition proven offline; mutation authorization is not (D) |
| J. Independent Freebuff verification | **PASS (as evidence)** | every number above is from commands re-run at `a430f355` |

## The honest boundary

The engineering at `a430f355` is real, small, correct and tested — but **the operator found the defect
and wrote the fix**. Her cognition chose nothing this session: there was no objective, no hypothesis and
no tool loop driven by her. Saying otherwise would be the H1.7 mistake again.

Two things are needed before gate C can be true, and neither is a credential:

1. **A cycle she can choose with.** `AgentCognitionRuntime` needs an objective in `AgentObjectives` and a
   model; the local model now exists, so a cycle can run. What has never been shown is an objective
   whose *title and evidence* came from her own diagnostics rather than from a person.
2. **A local principal for the write path.** `plugins/engineerApi.ts` must accept a token-scoped,
   path-scoped, expiring, revocable, audited internal principal on `request-apply`/`apply`, or real
   project mutation stays Supabase-gated forever. That is new security-relevant code, not a config
   toggle, and it was deliberately not rushed in this mission.

## To redo it

    export PATH="$HOME/ollama/bin:$PATH"; OLLAMA_HOST=127.0.0.1:11434 ollama serve &
    ollama pull qwen2.5-coder:1.5b
    npx tsx /tmp/h18-local-cognition.ts     # or any call into AIService.deliberate()

If `provider:` is anything but `Local (on-device)`, the probe is failing again — read
`LocalLLMAdapter.discover(true)` and the `error` on each backend before touching the model code.
