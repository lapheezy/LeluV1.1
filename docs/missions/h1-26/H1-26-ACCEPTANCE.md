# H1-26 — Local-First Autonomous Engineering Acceptance

**Verdict: FAIL on the central acceptance criterion** (a genuine implementation completed
through the local inference path). **The pathway was repaired and measured**, and the
failure is recorded below in her own outputs rather than described from memory.

| | |
|---|---|
| Branch | `mission/h1-20-operational-autonomy` |
| HEAD at start | `e943bb457246ee034efe3ecc04925c417f00b676` |
| Worktree at start | clean (`git status --porcelain` empty) |
| H1.25 commits present | `14fba57f`, `ee807373`, `58a22bae`, `e943bb45` |
| H1.24 ancestor | `5f781453` |
| Remote | `origin/mission/h1-20-operational-autonomy` = `378830a1` (13+ local commits unpushed, unchanged by this mission) |
| Model | `qwen2.5-coder:3b` (Ollama 1.93 GB, CPU, `OLLAMA_CONTEXT_LENGTH=8192`) |
| Provider for every LÉLU stage below | `H1_21_PROVIDER=local` — cloud rungs were **not** available to her cycle |

## 1. What she did, in her order

### 1.1 Discovery — refused twice, same reason (`h26a`, `h26b`)

`h26a` (before any intervention): one local call, **171.310 s**, 1,894 chars,
`finish_reason=stop`, JSON structurally valid. Her validator refused it:

```
discovery REFUSED: Only 0 candidate(s) survived evidence validation.
  - candidate "Incorrect Durability Flag Logic" cites 1 line(s) that are not in the
    evidence bundle: [5222e720-e1ef-4ced-bbe9-f807b9dcbdc3]
  - candidate "Inconsistent TODO/FIXME Detection Logic" cites 4 line(s) that are not in
    the evidence bundle: [5222e720-…, 7d61259b-…, d1bb53bc-…, c4c644fe-…]
```

`5222e720-e1ef-4ced-bbe9-f807b9dcbdc3` is a **lesson id** from the `lessonsOffered` block of
`docs/missions/h1-21/evidence/h26a/discovery.json`; it is not an evidence line. She reported
a lesson as a measurement.

`h26b` (after the repair in §2.1): **two** local calls, **162.105 s / 2,144 chars** and
**61.765 s / 2,037 chars**, both `finish_reason=stop`, both refused identically — every
candidate cited a lesson id as its evidence. The rule was restated in the prompt in words
("Every entry in `evidence` must be copied VERBATIM from MEASURED EVIDENCE above. A lesson id
in brackets is not an evidence line.") and the model still cited lesson ids. **This is the
measured limit: the 3B can rank plausible defects but does not keep provenance.**

The candidates themselves are also ungrounded, which the validator's refusal happened to
catch for a different reason:

* "durability flag incorrectly tied to `this.lastPersist.ok`" — that defect is **already
  fixed** in `src/core/selfdev/DevelopmentJournal.ts:231`
  (`durable = serving?.durable === true && (this.writeAttempted ? this.lastPersist.ok : true)`).
  She restated a journal lesson as a present defect.
* "TODO/FIXME detection inconsistent" — `scripts/h1-21/evidence.ts:282` uses one
  `git grep -E` per marker consistently; no defect is present there either.

### 1.2 Plan (`h26c`, directed — see §2.2)

`plan` was refused before it existed: `plan` requires an accepted objective, and hers was
refused. With the operator directive in §2.2 the local model produced **6 steps, all on the
same file**, four of them duplicates:

```
1. Ensure that parseDiscovery handles empty investigationTargets gracefully.
   verify="Add a test … to verify that parseDiscovery returns an empty list when
           investigationTargets is empty."      <-- contradicts the directive (refuse)
2. … handles investigationTargets containing only invented paths.
3. … a mix of real and invented paths.
4. … only real paths.
5. (repeat of 3)
6. (repeat of 4)
```

Repetition and a verification that contradicts the objective.

### 1.3 Implementation (`step --index 1`) — an edit, three failed checks, no diagnosis

```
[h1.21:h26c] step1-a1: status=failed failure=checks-failed inspected=1 changed=1 revisions=2
[h1.21:h26c] step1-a1 checks: syntax=false test=false typecheck=false
[h1.21:h26c] her diagnosis was refused: Her reasoning could not run: every reasoning rung
             failed — Local (on-device) failed: structured output invalid (no JSON object found)
```

Her generated change, exactly as it left the local model (full diff in
`docs/missions/h1-26/evidence/local-implementation.diff`, captured from her isolated copy
`.lelu-runtime/h1-21/workspaces/internal-mxdui37o-sjbrzq`):

```diff
@@ -400,7 +400,7 @@
   const selected = ranked.find((candidate) => candidate.title === selectedTitle);
-  if (!selected) {
+if (!investigationTargets.length) return { ok: false, result: null, error: 'No investigation targets provided.', refusals };
     return {
@@ -464,7 +464,7 @@
   };
-}
+if (!investigationTargets.length) return { ok: false, result: null, error: 'No investigation targets provided.', refusals };
```

The **idea is right** and it is the defect I had to name for her; the **placement is not**.
`investigationTargets` is declared around line 450 and this statement lands at line 400 —
use-before-declaration — and again at module scope after the function closes. Both are
syntax/type errors, which is exactly what the checks reported. This is the same shape as
H1.25's five placement failures, now measured on a second, different task: **the 3B chooses
the correct change and the wrong anchor.**

So: no implementation was completed, and she could not diagnose her own failure. The
mission's fallback clause applies — record the exact failure, improve the pathway only where
evidence justifies it (§2.1) — and nothing was disguised as local success.

## 2. Freebuff interventions, recorded separately from her work

**F1 — the discovery repair loop was dead code (a real defect, fixed with a test).**
`IndependentEngineeringCycle.discover()` documented "the next attempt is asked with the
refusal quoted back" and then `return`ed on the first validation refusal, so `repairs` was
never spent. `decompose()` had been repaired for exactly this in H1.21 ("returned on the
FIRST reply, so the repair budget was never spent"); `discover()` still had it. `h26a`
proves the cost: one router record for a run that had a repair budget.
Fix: the loop continues, the retry is told the validator's own refusal plus the verbatim rule,
and the raw reply is kept in the refusal trail. Test:
`tests/h1-21-independent-cycle.test.ts` — "a refused discovery spends the repair budget and
quotes the refusal back" (fails on the old code, passes now: 12/12 in that file).

**F2 — directed objective.** Because her discovery was refused twice, there was no
self-selected objective to implement. Rather than skip the implementation stage,
`docs/missions/h1-26/directive-h26.md` was passed through the harness's own `--directive`
path, which stores `mode: directed` and records "she did not select this objective". The
objective is a defect I found by reading `parseDiscovery` — **it is not hers**, and no reader
should mistake it for a discovery.

**F3 — operational only, no repository behaviour.** `node_modules` was absent after the
sandbox restarted; reinstalled with `npm ci` from the existing lockfile. Deleted 42 stale
isolated workspaces (1.6 GB of `.lelu-runtime` scratch, gitignored) after the cloud runner
refused to save screenshots at 96 % disk. Restarted Ollama and Vite detached with `setsid`.
Clicks were dispatched through the DOM because Playwright's actionability wait hangs on this
continuously animating page.

No cloud model was used in any stage of her cycle (`H1_21_PROVIDER=local`), and no cloud model
wrote or repaired the implementation or the test.

## 3. Mutation test — the suite detects a reverted defect

```
cycle.ts probe --label h26p --file src/core/selfdev/IndependentEngineeringCycle.ts \
  --find "const unsupported = cited.filter((line) => !evidenceText.includes(normalize(line).slice(0, 120)));" \
  --replace "const unsupported = cited.filter((line) => false);" \
  --test tests/h1-21-independent-cycle.test.ts

[h1.21:h26p] probe …: test=tests/h1-21-independent-cycle.test.ts exit=1 restored=true caught=true
```

Reverting the citation guard makes the suite fail; the source was restored (sha256 checked by
the probe). Evidence: `docs/missions/h1-21/evidence/h26p/probe-1796683417395.json`.

## 4. Local inference request path, traced

Browser chat **cannot** reach the local Ollama endpoint, and it is deliberate:

* `src/core/Endpoints.ts:461` — `BROKERED_IN_BROWSER` omits `localInference`, with the comment
  "the local server is reachable from the machine the app runs on, and there is no server-side
  broker for it".
* `plugins/modelApi.ts:77` — `BROKERED` has `anthropic`, `groq`, `openrouter`, … and **no
  `local` entry**, so `/api/model/local/...` has nothing to route to.
* `src/core/runtime/local/LocalLLMAdapter.ts:92-95,156` — `endpointSpecs()` returns `[]`
  unless `location.hostname` is loopback, so a visitor's browser probes nothing.

Measured, not assumed (browser network log during a real exchange):

```
POST https://…freebuff.site/api/model/groq/chat/completions → 200
(no request to /api/model/local/*, and none to 127.0.0.1:11434)
```

The safe server-side shape already exists: the broker route resolves credentials server-side,
checks `crossOrigin()` and rate-limits. A `local` entry pointing at `http://127.0.0.1:11434/v1`
with no credential would give the page local inference without exposing loopback to the
browser. **Not implemented** — it is a routing change, not an acceptance repair, and the
mission forbids a general infrastructure redesign.

## 5. Chat and workspace regression (visually verified)

| Step | Evidence |
|---|---|
| Launch, conversation and composer present | `artifacts/ui/h1-26/01c-launch-ready.png` (also `01-launch.png`, `01b-…` mid-boot after sandbox restart) |
| Exchange 1 typed, then sent | `02-send-attempt-state.png`, `03-exchange1-sent.png` |
| Her answer to exchange 1 | `04-exchange1-reply.png`, `05-exchange1-answer.png` — "H1.26 exchange 1 of five — received." |
| Minimize Genesis | `06-genesis-minimized.png` — chip `Genesis ＋`, thread and composer still usable |
| **Expand Genesis** | `07-genesis-expanded.png` — **chat replaced by the CLOUD IDENTITY sign-in card; no composer, no conversation** |
| Dismiss the card | `08-after-expand-signin-dismissed.png` — chat surface **gone entirely** |
| Minimize again | `09-minimize-after-expand.png` — thread and composer return, history intact |
| Exchange 2 after restoration | `10-exchange2-sent.png`, `11-exchange2-answer.png` — "H1.26 exchange 2 of five — received." |

This is the H1.23 desktop repair (`131d52aa` "Give the composer back after Expand, and show her
the line she names") **absent from this branch**, reproduced on this exact commit. The
conversation state survives; only the expanded Genesis surface fails to render it.

### H1.23 ancestry and the separate integration plan (not executed)

* `git merge-base HEAD mission/h1-23-chat-reliability` = `95a5f4a76d4c2969ec50ecc68d252fea230f25d6`
  — older than both the H1.19 and the H1.20 forks, so the two branches are divergent siblings.
* `git diff --stat HEAD..mission/h1-23-chat-reliability` = **637 files, +29,236 / −104,737**.
  Merging it would overwrite this branch's work; it was left untouched, as were peer worktrees.
* Safe proposal: cut a new branch at this HEAD and **cherry-pick only** the chat-surface commit
  (`131d52aa`) onto it, then re-run the sequence above (minimize → Expand Genesis → exchange)
  and the two `GenesisInterface` suites. Do not merge the branch.

## 6. Full-suite comparison, by test identity

`npm test` (the project's own target, `--test-concurrency=1`, autonomy end-to-end excluded):

| | Baseline `docs/missions/h1-24/evidence/full-suite.log` | This run |
|---|---|---|
| tests | 3963 | **3965** (+2: H1.25's marker test and the new retry test) |
| pass | 3916 | **3918** |
| fail | 14 | **14** |
| skipped | 33 | **33** |

Failure **identity sets are identical** (`comm` on the sorted `✖` names is empty both ways):

```
GenesisInterface does not render the placeholder overlay UI
GenesisInterface renders interactive controls for the living scene
V2's committed evidence matches the source as it is now
a finished turn is durable immediately, not in 250ms
a model that chooses a path outside src/ or tests/ fails without writing anything
each chat window owns one expandable control tab
every playbook step is runnable or an explicit instruction, and its script exists
no workflow hands a provider credential to a build
skipping is a remembered, first-class answer
streaming writes are coalesced, and a finished turn is durable
the Universe composer passes documents to GenesisChat's real send path
the coat and catsuit handbags are their own nodes
the deltas do land, on their own, without anyone flushing
the three sources are ordered per component, not per source
```

No new failure, none fixed. `npm run typecheck` (`tsc -b --force`) exits 0.
(`tsc -p tsconfig.test.json` alone fails on a pre-existing TS 6 `baseUrl` deprecation in the
project config — untouched by this mission.)

## 7. Local inference measurements and remaining cloud dependencies

* Generation: one 3,861-token request took **66.6 s** (Ollama `print_timing`); discovery calls
  ran **171.3 s**, **162.1 s**, **61.8 s** for 1.9–2.1 k characters.
* Structured output: valid JSON from discovery (2/3 attempts); **no JSON at all** from the
  diagnosis prompt under time pressure.
* Provenance: 0/3 discovery replies kept lesson ids out of evidence citations.
* Placement: 2/2 inserted statements landed at invalid anchors.
* Still cloud-dependent: the browser chat itself (answered through
  `/api/model/groq/chat/completions`), and any implementation work that needs a correctly
  anchored edit. Ollama was started by hand (`setsid ollama serve`) — there is **no** evidence
  of 24/7 operation, and none is claimed.

## 8. Verdict

**FAIL.** No genuine implementation was completed through local inference; she could not
diagnose her own failed edit; her discovery was refused twice and its candidates were
grounded in a journal lesson rather than in the evidence. What did work: the cycle's
validators refused all of it honestly, the mutation probe proves the suite can catch a
reverted defect, the full suite is unchanged by identity, and one real pathway defect (the
dead repair loop in `discover()`) is now fixed, tested and measurable — it turned one local
attempt into two, and the second attempt then showed the model's actual ceiling.
