# H1-26 — Independent Engineering Autonomy Acceptance

**Verdict: NOT MET.** LÉLU ran her own engineering cycle end to end as far as her machinery
allows — she inspected her repository, chose a defect herself, wrote an objective with numeric
acceptance criteria, planned, edited real files in an isolated copy, ran her own checks and
revised — but **no attempt produced a change that passed her own checks**, so nothing was
authorized, applied, verified in the running application, or retained in her memory.

The limiting factor was inference capacity and the quality of the free rung that could serve her
prompt sizes, not her discovery, planning or verification machinery.

- Branch: `mission/h1-23-chat-reliability`
- HEAD: `131d52aa148e96c612fcda7c440185890c4bea85`
- H1-25 and its accepted commit preserved; no source file in her repository was modified by this
  mission (`git diff --stat` for `src/`, `tests/`, `scripts/`, `plugins/` is empty at the end).

---

## 1. Baseline — the live application before anything ran

![Baseline: LÉLU at 1024×768](evidence/06-baseline-ui-1024x768.png)

Captured from the running app after it was opened for this mission, at 1024×768, build stamp
`LÉLU 131d52a+dirty · mission/h1-23-chat-reliability · development`. The composer and the last
H1-25 exchange (`RESTORED2`) are the accepted state H1-25 left behind. (`dirty` is the mission's
own uncommitted evidence files, not source.)

---

## 2. What LÉLU discovered — her choice, not Freebuff's

She ran her own discovery stage (`scripts/h1-21/cycle.ts`, the H1-21 instrument) with no objective
supplied:

- **1,300 source files and 407 test files read; 56 findings produced.**
- **She selected:** `persistence-bypass@src/app/scene/genesis/chat/thread/ThreadStage.tsx`
  (5 direct `localStorage`/`sessionStorage` calls that bypass the owning layer).
- **Her objective, verbatim** (`evidence/11-cycle-objective.txt`):

  > Replace each direct call with the owning layer's read/write/remove: keep
  > `lelu.browser.pending-url`, `lelu.thread.immersive`, `lelu.thread.fx` exactly as written so
  > stored values are still read, and preserve the existing backend precedence (localStorage
  > first, sessionStorage as the in-tab fallback). Where a value is deliberately session-only,
  > say so explicitly at the call site.

- **Her measurable acceptance criteria:** direct storage calls in that file 5 → 0; a migration
  test exercising all five sites; typecheck exit 0; her own detector re-run 5 → 0.

Discovery itself is reproducible: the cycle state records the stage as complete with the counts
above (`evidence/10-cycle-state.json`).

---

## 3. What she decided and implemented

Her cycle's engineer stage ran four full attempts. Every attempt used her own workflow
(`InternalEngineeringWorkflow`): her selection call, her implementation call, her edit applier
(whole-line search/replace, module-contract and duplicate-text refusals), her own check suite
(`syntax-check.mjs`, the repository's `node --test` files, `tsc -p tsconfig.app.json --noEmit`),
and her own bounded revision loop. Nothing in her repository was rewritten by Freebuff.

| run | revisions allowed | what happened |
| --- | --- | --- |
| `internal-mxe7hgl0-0arc5k` | 3 | Change applied to `ThreadStage.tsx`, a new `src/core/access/MediatedStore.ts` and a new test. Her own test died on `SyntaxError: Identifier 'readStore' has already been declared` — she had imported the same names twice. Three revision passes never removed the duplicate; the last two also broke typecheck. |
| `internal-mxe80ncj-nghwz0` | 3 | First pass **green** (syntax, test, typecheck all exit 0). Her revision loop kept revising anyway; passes 2 and 3 stayed green; the fourth pass corrupted the file (`ThreadStage.tsx:2:2 Expression expected`). |
| `internal-mxe86jwz-rfrit2` | 1 | First pass **green**. Her one revision added `import … from '../../../../../core/store/MediatedStore'`, a module that does not exist → `TS2307`. |
| `internal-mxe8d0gz-h1tmkk` | 0 | Implementation replied, but no edit applied (`filesChanged: []`) — "nothing staged cannot be green". |

Full ledger, including the two attempts that never reached a model response:
`evidence/09-run-ledger.txt`. Her first attempt's check trace and the exact failing test re-run:
`evidence/07-first-attempt-checks.txt`.

**What she did not correct.** In two of the four attempts her first pass was already green, and it
was her *own* revision that destroyed it. The revision loop does not protect a green state, and it
does not check that a module specifier it invents exists before writing it. That is the single
largest defect this acceptance run measured in her engineering system.

---

## 4. What required outside intervention (Freebuff), recorded separately

Freebuff did **not** choose the task, write the implementation, author the tests, or edit her
harness. It made five operational interventions, all of them inference/infrastructure selection:

1. **Rung selection.** Her cycle accepts `--rungs`. Measured, per rung, on her real prompt sizes:
   - Local (Ollama `qwen2.5-coder:3b`): her implementation call reserves 8,000 output tokens
     against an 8,192-token context, and the model could not finish inside her 600s deadline.
   - OpenRouter free pool: every responding free model spends the whole budget in hidden
     reasoning and returns no content text (measured on a real 7.8k-token prompt:
     `contentLen: null, reasoningLen: 4746, finish: "length"`). `google/gemma-4-*` and
     `particle-ai/particle-1` answered 429 on all three credentials.
   - Groq free tier: 8,000 tokens/minute org cap — a 20 KB prompt with 8,000 reserved output
     tokens is rejected with HTTP 413.
2. **A local context adapter** (`evidence/local-context-proxy.mjs`): the shared Ollama runner
   ignores `num_ctx` on its OpenAI-compatible endpoint and silently truncates prompts (measured:
   8,934-token native request → 4,098 tokens via `/v1`). The adapter forwards to Ollama's native
   API with `num_ctx: 32768`. It is outside her repository and changes none of her code.
3. **A preview-only Vite config** (`evidence/…`, `tmp/vite.h126.config.mjs`): her own config
   ignores `.lelu-sandbox` and `.lelu-runtime`, but not `.mission/h1-21/workspaces`; sixteen
   copied trees exhaust the inotify budget and the dev server dies with `ENOSPC`. The wrapper
   reuses her config unchanged and adds `**/.mission/**`.
4. **The rung order used for the real attempts:** `--rungs=groq,openrouter` with
   `OPENROUTER_MODEL=stealth/tinsel-alpha` ($0 prompt, $0 completion, verified from OpenRouter's
   model catalogue) — because Groq alone cannot serve the implementation-sized call.
5. **Evidence assembly and this report.**

No new credentials, no paid model, no Anthropic, no LangGraph/LangChain; every key used was
already in `.env.local`.

---

## 5. What tests prove

Her checks are the proof, and they are unambiguous: across four attempts, **twelve check rounds
produced nine green rounds and three red ones, and no attempt ended green**. The three red ones are
her own code failing her own suite:

```
tests/threadstage-import.test.ts  →  SyntaxError: Identifier 'readStore' has already been declared
ThreadStage.tsx:2:2               →  error TS1109: Expression expected
ThreadStage.tsx:23:31             →  error TS2307: Cannot find module '../../../../../core/store/MediatedStore'
```

No regression test against a reverted repair exists for this mission, because no repair was ever
applied — there is nothing to revert. Her pre-existing suites were never broken by this mission
because her change never left `.mission/h1-21/workspaces/`.

---

## 6. The live application after the runs

![The same app after four engineer attempts](evidence/08-app-after-three-runs.png)

Reloaded and captured at 1024×768 after the last attempt. The build stamp is still
`LÉLU 131d52a+dirty · mission/h1-23-chat-reliability`, and the storage sites in the served source
are still five: **her change was never authorized, so there is no UI delta to show.** The only
visual difference from the baseline is the scene the app chose to render on reload — the mission's
own code is byte-identical.

---

## 7. Retained learning

**None was retained.** Her cycle's `memory` stage never ran because the engineer stage never
reached `awaiting-approval`; `evidence/13-memory-before.json` is her memory as it was before this
mission, unchanged. She cannot yet be said to have learned from this run in her own persistent
record, which is part of why the acceptance verdict is negative.

Freebuff's review (not her memory): the two facts worth her keeping are (a) a green state must be
immutable to later revision passes; (b) an import specifier must be resolved against the files she
was shown before it is written.

---

## 8. Can she identify and initiate the next cycle?

**Partly.** Her discovery stage is intact and re-runnable: it produced 56 findings from a real
read of 1,300 source and 407 test files and selected its own top-ranked defect with numeric
criteria, twice over (the stage is deterministic in this configuration). What she cannot yet do is
carry an objective through implementation to a verified, applied, remembered result on the free
inference available here.

The next improvement opportunity her own evidence points at — stated by Freebuff, to be adopted by
her if she chooses — is her revision loop: it rewrote a verified-green change into a broken one in
two consecutive runs. That is a defect in her engineering system that this mission can prove with
her own check ledger.

---

## 9. Evidence index

| file | what it shows |
| --- | --- |
| `01-baseline-app.png` | the app at mission start (earlier capture, same commit) |
| `06-baseline-ui-1024x768.png` | baseline capture used above |
| `08-app-after-three-runs.png` | the unchanged app after all attempts |
| `09-run-ledger.txt` | every engineer run, its replies, files and check outcomes |
| `10-cycle-state.json` | her cycle state: discover complete, engineer blocked |
| `11-cycle-objective.txt` | the objective she wrote |
| `12-cycle-engineer.json` | the last engineer result as she recorded it |
| `13-memory-before.json` | her memory, unchanged |
| `02/03/04/05-…` | the inference measurements quoted in §4 |
| `07-first-attempt-checks.txt` | her first attempt's checks and the re-run failing test |
| `local-context-proxy.mjs` | the local context adapter (Freebuff infrastructure) |
