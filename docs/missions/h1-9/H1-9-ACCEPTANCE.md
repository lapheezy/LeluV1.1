# H1.9 — Continuous Autonomous Engineering & Provider-Independent Reasoning

**Mission:** H1.9
**Branch:** `mission/h1-9-provider-independent-reasoning`
**Started from:** `mission/h1-8-persistent-cross-system` @ `27f9dc7c68dc0c5afbff3c72bc756942ce6e0485`
**Evaluator:** Freebuff (independent). **Engineering agent:** LÉLU.

**Verdict: PARTIAL.** Provider-independent reasoning exists and is measured; the
cross-subsystem change, her autonomous tests and the chat→engineering integration
are **not achieved**, and the reason is measured rather than hidden: the only
reachable reasoning rung is a local CPU model whose anchoring ability is below
what a real edit requires.

---

## 1. Starting state (verified, not assumed)

| Check | Result |
| --- | --- |
| Branch | `mission/h1-8-persistent-cross-system` |
| HEAD | `27f9dc7c68dc0c5afbff3c72bc756942ce6e0485` |
| Local / remote parity | equal — `git ls-remote origin refs/heads/mission/h1-8-persistent-cross-system` = same SHA |
| Working tree | clean |
| H1.8 evidence | `docs/missions/h1-8/H1-8-ACCEPTANCE.md`, six evidence files, implementation commit `75f104db` present |
| Ollama runtime | **absent** — no binary on PATH, nothing listening on 11434. Installed from `ollama-linux-amd64.tar.zst` v0.40.19; models `qwen2.5-coder:1.5b`, `:3b`, `:7b` (+1.0/1.9/4.7 GB) |
| Provider registry | `AIProviderRegistry` + `LocalInferenceProvider` + `LocalLLMAdapter`; engineering seam (`InternalEngineeringReasoner.groqReasoner`) hardcoded to **one** provider |
| Baseline suite | **3,853 tests / 3,809 pass / 11 fail / 33 skipped** |
| H1.9 branch | created at `27f9dc7c…` |

## 2. Provider reality at mission time (measured)

| Rung | Result |
| --- | --- |
| Groq | every configured credential → HTTP 200 with body `{"error":{"message":"Invalid API Key"}}` |
| OpenRouter | all three credentials → `Rate limit exceeded: free-models-per-day` |
| Local (Ollama) | working, after installation |

Both cloud rungs were dead before any change was made. This is the condition
H1.9 exists for, and it is why the whole mission ran on the local rung.

## 3. What was built (evaluator-side tooling only)

| Change | Why (measured cause) |
| --- | --- |
| `LocalLLMAdapter` uses `setTimeout`/`clearTimeout`, not `window.*` | In Node the `window` reference threw, the catch swallowed it, and every backend read "not reachable" while Ollama answered |
| `InternalEngineeringReasoner` → `createCloudReasoner(id)` (+ `openRouterReasoner`) | the seam imported one provider; every failure now carries the registry's `classifyProviderFailure` |
| `ReasoningRouter` (new) | order `local → groq → openrouter`, availability from the real `AIProviderRegistry` (cooldowns + half-open + declared reset), bounded per-attempt deadlines, structured-output validation, stream-preserving local generation, full attempt ledger |
| `Endpoints.localInference`, `ProviderModels.local` | the local server is configured like every remote provider, and movable |
| `scripts/h1-9/session.ts` (from H1.8) | router reasoner, an `authorize` stage, a `tests` stage that refuses to call zero tests green, self-SIGKILL boundaries |
| `plugins/selfEngineeringApi.ts` | her own HTTP engineering surface now routes through the router instead of importing Groq |
| `scripts/h1-9/{bench-local,verify-provider-policy,interrupt}.ts` | measurement, induced-failure matrix, interruption matrix |

## 4. Work package verdicts

### WP01 — Local-first reasoning independence — **ACHIEVED for the pathway; capability measured, not assumed**

- Local inference works with **zero credentials** (`allowCloud=false`): model
  discovered by a real `GET /v1/models`, chosen deterministically, answered in
  **275 ms** warm.
- Routing goes through the production `AIProviderRegistry`; each rung's
  availability, cooldown and half-open recovery are the registry's own.
- Timeouts bounded (local 180 s, cloud 90 s, per-request override); failures
  classified; structured output parsed before being accepted; streamed content
  kept even when the connection dies.

Capability, by task, from `evidence/local-reasoning.json` (ground truth computed
from this repository, local rung only):

| Task | 1.5b | 3b | 7b |
| --- | --- | --- | --- |
| Name a real file's exported symbols | 1.00 | — | OOM-killed |
| Structured selection (valid id, ≥2 subsystems, rationale) | 1.00 | 1.00 | OOM-killed |
| Name a module's exact importers from the import lines | first run scored 0.00 on a **badly designed task** (paths only, no evidence); task fixed, re-run pending | — | — |
| Plan whose paths survive `groundPlan` | 1.00 | 1.00 | OOM-killed |

7B is unusable here: `llama-server process has terminated: signal: killed` in a
7.9 GiB workspace. Recorded, not worked around.

### WP02 — Provider failure and recovery — **ACHIEVED (A–I), J partial**

`scripts/h1-9/verify-provider-policy.ts` induces each condition against a real
HTTP stub and asserts on the router's own record: **9/9 scenarios** pass.

| # | Condition | Observed |
| --- | --- | --- |
| A | local up, cloud down | answered by local; local rung recorded |
| B | local down, cloud up | fell back to Groq; local failure recorded |
| C | both up | local chosen; no cloud rung spent |
| D | both down | `ok:false`, no text, every rung named |
| E | cloud rate limit | classified `server`; second cloud rung answered |
| F | daily quota | classified `quota-exhausted`; next request **skipped** the rung |
| G | connection timeout | failed in **1,502 ms** (bounded), classified `timeout` |
| H | malformed structured output | rejected, `structured.valid=false`, no prose returned as data |
| I | interruption mid-stream | partial answer kept (14 chars) + `streamInterrupted` |
| J | interruption during an engineering session | see WP05 — boundary evidence recorded; the session's own objective/plan survived on disk, but no completed run existed to resume |

### WP03 — Complete the cross-subsystem objective — **NOT ACHIEVED**

Genuine, independent work: discovery ran (57 findings, 14 ranked, 1
shared-authority cluster); the 3B local model **rejected its own first selection
for naming one subsystem, then chose** `persistence-bypass@…/ThreadStage.tsx`
with subsystems `src/app/scene` + `src/core/persistence` and
`MediatedStore.ts` as the shared authority; it then inspected real source and
produced a plan that `groundPlan` accepted — **2 existing files, 5 exports, 1
addition, 0 unresolved, 0 fabricated**.

Then it failed where H1.8's Groq runs also failed, but for a local reason: its
`edits[].search` anchors were **invented** (`matches 0 times`), and the runner
died mid-revision (`unexpected EOF`, retried once, then `signal: killed` at 7B).
`filesChanged: []`. **No production change landed, so WP03 is not achieved.**

### WP04 — Autonomous test engineering — **NOT ACHIEVED**

No test file reached the tree. The workflow's own check reports it honestly:
`"No relevant test file was identified or created — zero tests ran."` The
`tests` stage exists and refuses to report zero tests as green
(`"no test was written: this is not a green test run"`), but it had no run to
execute.

### WP05 — Complete interruption and recovery — **PARTIAL**

Real mechanism, incomplete coverage. `scripts/h1-9/interrupt.ts` starts a
session that **SIGKILLs itself** at a named boundary (marker written immediately
before `process.kill`), then resumes in a fresh process and checks disk, not
claims.

- `inspect` boundary: killed, fresh process **reconciled** the interrupted stage
  (`reconciled=true`), stage not left `running`, no duplicated mutation, no
  success claimed.
- `select` boundary: **not reached** — the stage's own 3B selection failed
  before the boundary (recorded as a failure, not smoothed over).
- `implement`/`apply`/`tests`/`test-run`/`verify`: **not reachable**, because no
  run reached `awaiting-approval`. H1.8's real implement-kill evidence still
  stands and is not re-claimed here.
- The harness's own kill detection was wrong at first (`signal === SIGKILL` on
  the tsx wrapper); it now accepts marker + unclean exit + stage still `running`.
  The evidence file was produced by the earlier build and says `killed=false`
  where a marker exists — stated here rather than edited afterwards.

### WP06 — Fresh reasoning after restart — **ACHIEVED (mechanically)**

The reasoner that produced selection and plan ran in fresh processes after
earlier stages had been killed: `evidence/selection.json` was written at
`22:37:43` by pid 21032 with a 2-turn transcript, minutes after the H1.8 run and
the 1.5b attempt, from persisted discovery evidence and a fresh repository
inspection. It is a new decision, not a replay: the first answer was rejected
and replaced. It is not "cached" — the model re-read the brief and re-answered.
What it is *not* is a high-quality decision; the model is a 3B CPU model.

### WP07 — Chat-to-engineering integration — **NOT ACHIEVED**

`plugins/selfEngineeringApi.ts` exposes `/api/self/engineering/run` with the
authorization chain (token / verified identity / loopback development identity),
but **nothing in `src/` posts to it from ChatPanel**: the chat UI has no path
into the engineering runtime, so the chat cannot yet carry an objective into it.
The evaluator did not build that product seam, because it is her engineering
work, not the runtime's.

### WP08 — L9 / L10 — **L9 not achieved; L10 partial**

- **L9** requires a completed, coordinated multi-subsystem change with her own
  tests. Discovery, selection, grounding and authorization are real; the change
  is not. Not claimed.
- **L10** requires a full mission surviving termination at every stage with
  fresh post-restart reasoning. Fresh post-restart reasoning is shown; recovery
  is shown at one boundary; completion is not. Partial.

## 5. Regression

| | Baseline | Final |
| --- | --- | --- |
| Tests | 3,853 | **3,852** |
| Pass | 3,809 | **3,807** |
| Fail | 11 | **12** |
| Skipped | 33 | **33** |

`npm run build` (`tsc -b && vite build`): **ok** (`✓ built in 5.36s`).

**The final run is not equal to the baseline, and this record says so.** The
extra failure is a file-level timeout on `tests/asre-temporal-creation.test.ts`
(77 s) reported instead of its individual cases, with one test not completing
(3,852 vs 3,853). Run **alone afterwards, that file passes (2/2, exit 0, 0
fail)**. The most likely cause is load: the full suite ran while the
interruption harness was driving llama-server on the same 4 cores. It is
**unverified** until a clean re-run without concurrent work; the 11 baseline
failure identities are otherwise present and unchanged, and no test was removed,
renamed, skipped or weakened.

## 6. Every evaluator intervention

Freebuff wrote **no** part of her objective, plan, implementation or tests. It:

1. Installed Ollama + three models (no code, environment only) and set
   `OLLAMA_MAX_LOADED_MODELS=1` after measuring an OOM between models.
2. Fixed `LocalLLMAdapter`'s browser-only timers (tooling defect, measured).
3. Generalized the reasoning seam to multiple providers and added the router,
   the `local` endpoint/model entries, and the plugin's routing (tooling).
4. Built the H1.9 session runtime, the capability benchmark, the induced-failure
   matrix and the interruption driver (measurement harness).
5. Fixed two defects in its own harness after they produced false readings
   (single-behaviour stub; skipped rungs missing from the ledger; kill detection
   on a wrapper process) and re-ran instead of keeping the first result.
6. Ran the suite and build; wrote the evidence, journal, playbook and this record.

It did **not** edit `ThreadStage.tsx`, `MediatedStore.ts`, any file in her
objective, or write a test she was supposed to write.

## 7. Gate ledger

| Gate | State | Evidence |
| --- | --- | --- |
| L1 independent detection | held (H1.8, re-run here) | 57 findings, `evidence/discovery.json` |
| L2 ranking | held | 14 ranked |
| L3 autonomous selection | held, **locally** | `selection.json`, 3B, self-rejected once |
| L4 source-grounded plan | held, **locally** | `plan.json`, 0 fabricated |
| L5 authorization boundary | **new** | `authorization.json` (leases, capabilities, preflight) |
| L6 test creation for own change | open | zero tests; reported as such |
| L7 cross-subsystem mutation | **open** | `filesChanged: []` |
| L8 provider-independent reasoning | **closed** | `provider-policy.json` 9/9, `local-reasoning.json` |
| L9 complex engineering end-to-end | **open** | WP03 |
| L10 interruption survival | partial | `interruption.json` (one boundary reconciled) |
| Governance preserved | yes | no Anthropic, no LangGraph/LangChain, no mandatory Supabase, leases + operator approval intact |

## 8. Remaining blockers

1. **Local model capacity (hard, measured).** The change needs a model that
   copies a line verbatim. 1.5B cannot follow the protocol; 3B selects and plans
   but invents anchors and its runner died twice; 7B is OOM-killed in 7.9 GiB.
2. **Cloud reasoning (hard, external).** Groq rejects every key; OpenRouter's
   free daily quota is spent.
3. **Full-suite equality** needs one clean run without the harness competing for
   CPU.

## 9. Reproduction

```
# install (once; models are re-pullable and live outside the repo)
curl -fL -o ollama.tar.zst https://github.com/ollama/ollama/releases/download/v0.40.19/ollama-linux-amd64.tar.zst
tar --zstd -xf ollama.tar.zst -C ~/ollama
OLLAMA_MODELS=/tmp/ollama-models OLLAMA_MAX_LOADED_MODELS=1 ~/ollama/bin/ollama serve &
~/ollama/bin/ollama pull qwen2.5-coder:3b

# the reasoning pathway, offline
./node_modules/.bin/tsx scripts/h1-9/verify-provider-policy.ts
./node_modules/.bin/tsx scripts/h1-9/bench-local.ts

# her stages, zero credentials
LELU_ALLOW_CLOUD=0 LELU_LOCAL_MODEL=qwen2.5-coder:3b LELU_REASON_THROTTLE_MS=0 \
  ./node_modules/.bin/tsx scripts/h1-9/session.ts --stage=discover
# … =select, =plan, =authorize, =implement, =apply, =tests, =verify

# interruption boundaries
LELU_ALLOW_CLOUD=0 LELU_LOCAL_MODEL=qwen2.5-coder:3b ./node_modules/.bin/tsx scripts/h1-9/interrupt.ts
```
