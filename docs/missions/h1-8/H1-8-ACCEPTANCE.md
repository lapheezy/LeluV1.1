# H1.8 — Persistent Autonomous Engineering & Cross-System Intelligence

**Mission:** H1.8
**Branch:** `mission/h1-8-persistent-cross-system`
**Started from:** `mission/h1-7-independent-engineering-autonomy` @ `fac0aa162991985f2b2b31f4852654c4d00d61f3`
**Evaluator:** Freebuff (independent). **Engineering agent:** LÉLU.
**Verdict: PARTIAL — 4 of 8 work packages achieved, and the central one (a landed
cross-subsystem change) is not.**

This record is deliberately not a success report. It states what she did, what she
failed to do, what the evaluator changed to her tooling, and why the remaining gaps are
open.

---

## 1. Starting state (verified, not assumed)

| Check | Result |
| --- | --- |
| Branch | `mission/h1-7-independent-engineering-autonomy` |
| HEAD | `fac0aa162991985f2b2b31f4852654c4d00d61f3` |
| Local / remote parity | equal (`git rev-list --left-right --count origin/…HEAD` = 0 0) |
| Working tree | clean |
| H1.7 evidence | `docs/missions/h1-7/H1-7-ACCEPTANCE.md` and `docs/missions/h1-7/evidence/` present |
| H1.6 persistence | `.lelu-runtime/h1-6/memory-store.json`, 732 bytes, 2 entries readable |
| Baseline suite | 3,842 tests / 3,798 pass / 11 fail / 33 skipped |
| H1.8 branch created | `mission/h1-8-persistent-cross-system` at `fac0aa16` |

## 2. Final regression

| | Baseline (H1.7 HEAD) | Final (H1.8) |
| --- | --- | --- |
| Tests | 3,842 | **3,853** |
| Pass | 3,798 | **3,809** |
| Fail | 11 | **11** |
| Skipped | 33 | **33** |

The 11 new tests are `tests/h1-8-plan-grounding.test.ts`. The 11 failures are
**identical by name** to the H1.7 baseline (`diff` of the sorted failure lists is empty;
names in `.lelu-runtime/h1-8/fail-final.txt`). No test was removed, skipped, renamed or
weakened, and test discovery is unchanged. Log: `.lelu-runtime/h1-8/final-test.log`.

Build: `npm run build` (`tsc -b && vite build`) — see `.lelu-runtime/h1-8/build.log`.

## 3. Work package verdicts

### WP01 — Cross-subsystem engineering — **NOT ACHIEVED**

What is real: her detectors found 56 findings; her ranker kept 14; her shared-authority
analysis found one cluster — `src/core/persistence/MediatedStore.ts`, reached by 13
persistence findings across 29 sites and **7 subsystems**. Her reasoner selected
`persistence-bypass@src/app/scene/genesis/chat/thread/ThreadStage.tsx` with subsystems
`src/app/scene` + `src/core/persistence` and the shared authority named. Nothing in that
sentence was chosen by the evaluator.

What is missing: **no production change landed.** Five implementation attempts, all
recorded in `docs/missions/h1-8/evidence/runs.json`:

| Run | Status | Result |
| --- | --- | --- |
| `internal-mx6l9gg5-u4kje7` | failed | 3 revisions, TS6133 unused import; nothing applied |
| `internal-mx6lgwrz-xkbxzl` | failed | all edits anchored on invented lines; `files: []` |
| `internal-mx6ll59u-4znvmj` | failed | same, with the new nearest-line hints in the refusal |
| `internal-mx6lp1d6-zq96t6` | blocked | Groq **429**, daily tokens 197,923 / 200,000 |
| `internal-mx6lq4qd-gx7i68` | failed | `GROQ_MODEL=llama-3.1-8b-instant` → 404, no access |

`git diff --stat` on her target files is empty. **A change to zero modules is not a
cross-subsystem result.**

### WP02 — Source-grounded dependency intelligence — **ACHIEVED**

- `src/core/selfdev/PlanGrounding.ts` (new): every dependency in a plan is classified
  `existing-file | existing-export | proposed-new | unresolved`, with the resolving path,
  declared symbols, direct importer count and supporting lines recorded.
- `src/core/selfdev/RepositoryAnalyzers.ts`: alias-aware import graph
  (`DEFAULT_IMPORT_ALIASES = { "@og": "src/og" }`), `resolveModuleSpecifier`,
  `isAliasSpecifier`. **164 `@og/*` specifiers across 59 files** were previously
  invisible to every blast-radius number she computed.
- Her ThreadStage plan re-grounds independently: **2 existing files, 5 existing explicit
  exports, 1 explicit addition, 0 unresolved, 0 fabricated** —
  `scripts/h1-8/verify-source-grounding.ts` recomputes this from `git ls-files` (it does
  not read the stored verdict). `tests/h1-8-plan-grounding.test.ts` includes a test that
  feeds it the exact H1.7 invention (`src/og/lib/persistence.ts`) and requires it to be
  flagged; 11/11 pass.

### WP03 — Mid-execution interruption and recovery — **PARTIAL (1 of 7 boundaries)**

Captured with real process termination, not simulation:

- `tsx` wrapper PID **29280** and its child **29292** were `SIGKILL`ed at 20:38:47 while
  the implement stage was waiting on the provider.
- A **fresh process** resumed. It read the checkpoint, refused to trust it, inspected the
  workspace, found no run record and recorded:
  `{"stage":"implement","runFilePresent":false,"decision":"no run record; implementation must be re-run"}`,
  then re-ran the stage through apply and verification.
- Verification did not accept the previous run's success claim: it re-ran her detector,
  found **5 direct storage calls still present**, and recorded
  `NOT resolved: finding still present, 5 direct call(s)`. A run that reports success
  after an interrupted operation therefore fails acceptance here — by construction.

Not captured: kills **after selection, during source inspection, after planning, after a
partial mutation, during testing, before verification**. The first boundary (during
implementation) is genuine; the other six are not, and are not claimed.

### WP04 — Independent reasoning after restart — **NOT ACHIEVED**

The prerequisite is a completed engineering cycle; WP01 did not complete, and by the time
the loop was repaired the provider's **daily** token budget was exhausted (197,923 /
200,000, three credentials tried, all on the same organisation) and the only other model
the account could name was refused with 404. No fresh reasoned selection was produced.
The discovery evidence, the ranked candidates and her earlier selection are persisted and
recoverable (`evidence/discovery.json`, `evidence/selection.json`,
`.lelu-runtime/h1-8/session.json`), so the step is replayable the moment quota returns:

```
set -a; . ./.env.local; set +a; ./node_modules/.bin/tsx scripts/h1-8/session.ts --stage=select --fresh
```

### WP05 — ChatPanel real browser activation — **ACHIEVED (with stated limits)**

Real browser (full mode) against the running dev server on port 3010 through the preview
hostname; evidence in `docs/missions/h1-8/evidence/browser-activation.json`.

| Requirement | Result |
| --- | --- |
| Reach the real ChatPanel | `/og/chat/h1-8-thread` — `src/App.tsx` mounts OG at `/og/*`; `src/og/OgRoutes.tsx` `chat/:threadId` → `src/og/routes/chat.$threadId.tsx` → `ChatPanel` |
| Component mounts | yes: `.og-root` present, `ChatPanel.tsx` fetched 200, its own empty state ("Speak. I'm listening from the horizon.") and composer ("say something to the sun…") rendered |
| Persistence initializes | yes: draft written as `lelu.persistence.lelu.draft.h1-8-thread` (mediated namespace), not raw `localStorage` |
| Thread creation and recovery | yes: a real send persisted `lelu.persistence.lelu:thread:h1-8-thread`; the message and its outcome were still rendered after two reloads |
| Draft persistence | yes: typed draft restored into the composer after reload |
| Checkpoint persistence | **partially verified**: `lelu.persistence.lelu:checkpoint:h17-eval:0` exists from the earlier thread and the write path is the mediated one, but the 5-message boundary was not newly crossed in this session |
| No direct storage bypasses | yes: `ChatPanel.tsx` contains no `localStorage`/`sessionStorage` call — only one comment |
| Actual chat interaction | yes: a reply began streaming, then the provider-timeout message was rendered and persisted with the thread |
| Console / network | only preview-host asset **403** (`manifest.webmanifest`, static assets), preview-host **401**s and a provider **429**; **no application exception** |

Limitations, stated rather than hidden: Vite rejects the preview hostname unless
`__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS` is set (403 for every request otherwise), and the
composer only updates React state from real per-character input — assigning `value`
programmatically leaves Send disabled.

The H1.7 gap is closed only in the sense that the panel is now proven to mount and persist
in a browser; the chat turn itself could not complete because the provider budget was gone.

### WP06 — Autonomous engineering quality — **ACHIEVED (5 measured repairs)**

Every item below was traced to a specific observed failure, never to a wish list:

| Measured defect | Repair |
| --- | --- |
| Alias imports invisible (164 specifiers / 59 files) | alias-aware `buildImportGraph` + `resolveModuleSpecifier` |
| Plan dependencies invented from memory (H1.7) | `PlanGrounding.ts`, 11 tests, exact H1.7 case reproduced |
| Anchor refusal said only "matches 0 times", so she repeated the guess | refusal now quotes the closest real lines (`nearestSourceLines`); verified on `window.localStorage.getItem(...)` → real `localStorage` lines |
| A stale, unrelated test passed and the run reported green while the production file was untouched | an existing test counts only when it references a changed module; the run now reports `zero tests ran` plus a `test.excluded` record |
| The lines she was asked to edit were never in the prompt (file ~520 lines, budget 4,600 chars, storage sites after line 450) | excerpts now include windows around the lines the objective is about |

### WP07 — L9 / L10 — **L9 NOT ACHIEVED, L10 PARTIAL**

- **L9** requires a coordinated multi-subsystem result. Discovery, ranking, selection and
  a grounded plan exist; the implementation does not. Not claimed.
- **L10** requires a multi-stage mission that survives real interruption, restarts,
  reinspects and resumes autonomously. Shown: the SIGKILL, the fresh-process resume, the
  refusal to trust the checkpoint, the filesystem reconciliation, and the refusal of a
  previous success claim. Not shown: a completed engineering result after that resume.
  **Partial.**

### WP08 — Evaluator independence — **HELD**, interventions listed in §4.

## 4. Every evaluator (Freebuff) intervention

The evaluator wrote no part of her objective, plan, implementation or tests. It did:

1. Add alias support to `RepositoryAnalyzers.ts` (tooling: her graph could not see
   `@og/*`; measured, 164 specifiers).
2. Add `PlanGrounding.ts` and `tests/h1-8-plan-grounding.test.ts` (tooling: verify plans;
   the tests assert her *tool* classifies correctly, they are not her engineering tests).
3. Add `scripts/h1-8/session.ts` + `lib/session-state.ts` (the staged, resumable runtime
   used to interrupt and resume her; it drives her stages, it does not decide them).
4. In `InternalEngineeringWorkflow.ts`: quote the nearest real lines in a 0-match refusal;
   exclude unrelated tests from the test check; include objective-relevant file regions in
   the prompt. All three are prompt/validation plumbing.
5. `GROQ_MODEL` was set once to `llama-3.1-8b-instant` to look for a second budget; it
   returned 404 and was not used again. No permanent configuration change.
6. Start the dev server and drive a browser; write evidence, journal, playbook and this
   record.

It did **not** edit `ThreadStage.tsx`, `MediatedStore.ts` or any file in her objective, and
it did not write a test she was supposed to write.

## 5. Autonomy gate ledger

| Gate | State | Evidence |
| --- | --- | --- |
| L1 independent detection | held (H1.7) | `evidence/discovery.json`, 56 findings |
| L2 ranking | held | 14 ranked, criteria recorded |
| L3 autonomous selection | held | `evidence/selection.json` |
| L4 source-grounded plan | **held (new)** | `evidence/plan.json` + independent re-grounding, 0 unresolved |
| L5 single-module mutation | held (H1.6/H1.7) | earlier missions |
| L6 test creation for own change | not reached this mission | failed runs record `zero tests ran` honestly |
| L7 cross-subsystem mutation | **open** | no diff |
| L8 grounded dependency planning | **closed (new)** | WP02 |
| L9 complex engineering end-to-end | **open** | §3 WP01 |
| L10 interruption survival | **partial** | §3 WP03 |
| Local-first cognition, zero-credential inference, scoped authority, operator-only consequential approval | preserved | no Anthropic, no LangGraph/LangChain, no mandatory Supabase added |

## 6. Remaining blockers

1. **Provider budget (hard, external).** Groq `openai/gpt-oss-120b`: 200,000 tokens/day,
   197,923 used, all three configured credentials on the same organisation. The account
   has no access to `llama-3.1-8b-instant`.
2. **Her anchoring is still weak** even with the real lines quoted (4 attempts). The next
   repair target, measured rather than guessed, is narrower objectives with fewer edit
   sites per run.
3. **Six of seven interruption boundaries** remain to be exercised.

## 7. Reproduction

```
# her stages (resume from the checkpoint)
set -a; . ./.env.local; set +a
./node_modules/.bin/tsx scripts/h1-8/session.ts --resume
./node_modules/.bin/tsx scripts/h1-8/session.ts --stage=implement

# independent re-grounding of the stored plan
./node_modules/.bin/tsx scripts/h1-8/verify-source-grounding.ts

# browser
__VITE_ADDITIONAL_SERVER_ALLOWED_HOSTS=<preview-host> ./node_modules/.bin/vite --port 3010 --host 0.0.0.0
# then open https://<preview-host>/og/chat/h1-8-thread
```
