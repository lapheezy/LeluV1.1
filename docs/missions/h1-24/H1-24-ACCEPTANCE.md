# H1.24 — Independent Engineering Correction and Verification

**Branch:** `mission/h1-20-operational-autonomy`
**Worktree:** `/workspace/chats/54030455d45ef9f3b92fef34` (this chat's own worktree; no other branch checked out)
**Starting commit:** `2b2025441c16509325be5387ae4fe668ba5f51df`
**Recorded ending commit from H1.23, resolved:** `b9c550082946739d8088e4bace224bdc994fbfe1` — verified an **ancestor** of HEAD (`git merge-base --is-ancestor` → true); HEAD is the report-fill commit on top of it.
**Ending commit:** `5f781453face088b9fd31e3311add3fa065c0e85` (this commit; the SHA fill is the only change after it)
**Pushed / merged:** no. The branch has no upstream and no destination ancestry was verified.

---

## 0. Baseline

| Check | Result |
| --- | --- |
| `git rev-parse --abbrev-ref HEAD` | `mission/h1-20-operational-autonomy` |
| `git rev-parse HEAD` | `2b2025441c16509325be5387ae4fe668ba5f51df` |
| `b9c55008` | `b9c550082946739d8088e4bace224bdc994fbfe1`, ancestor of HEAD |
| Worktree | clean before any change |
| Upstream | none configured |
| Worktrees | 10 peers under `/workspace/chats/…`; none touched |
| Runtime | the project's own Vite server, already listening on `0.0.0.0:3010` (pid 3207), `/` → 200 with the preview host |

Application at launch (captured immediately after opening, before any change):

![Application at launch](../../../artifacts/ui/h1-24/01-launch.jpeg)

The H1.23 conversation is intact — her card still shows "Exchange 5 of five — back on the core chat, confirmed." — so the previous mission's work survived the restart.

**Capture method (disclosed).** CDP `Page.captureScreenshot({ fromSurface: false })`, ~9 s per frame; surface-level capture and `page.screenshot` both time out under this VM's software WebGL. Every photograph below is a genuine frame of the running application taken at the moment of the action.

---

## 1. Why she failed in H1.23 — four causes, each measured

| Symptom | Cause found in the code | Where |
| --- | --- | --- |
| Wrong return shape (`{ totalFiles, totalMarkers }`) | The implementation prompt carried only **her paraphrase** of the step. `stepContext()` included the objective title, her hypothesis and her approach — never the mission's directive, which is where `{ files, markers }` was written. The exact contract never reached the model that wrote the code. | `scripts/h1-21/cycle.ts` `stepContext()` |
| Empty-input tests that cannot fail | Nothing in the cycle ever asked for, or checked, whether a test *could* fail. "Tests passed" was accepted as the whole proof. There was no mutation step and no probe command. | `cycle.ts` `applyAndVerify` / `verifyMode` |
| Same mistake after feedback | The planner's retry re-sent **the identical prompt with the identical budget** (2,400 tokens), so a reply cut off by the provider was cut off again; and a plan refused by validation returned the refusal but the next attempt was unchanged. | `IndependentEngineeringCycle.decompose` |
| No validation against a meaningful result | Her plan invented targets — `src/plugins/labEngine.ts`, `src/tests/…` — because the planner was handed the file inventory and **silently dropped it**: `decompose(objective, …, inventory)` accepted the inventory and `buildPlanningPrompt(objective, discovered, files, lessons)` never used it. Every target was unverifiable, so no check could ever bind. | `IndependentEngineeringCycle.decompose` → `buildPlanningPrompt` |

---

## 2. Harness repairs (Freebuff's work in this mission)

All three keep the H1.22/H1.23 safety guards: `extractJson` still refuses an object that never closes (so **a truncated plan is never executed**), the path validator still refuses targets outside the code roots, and nothing bypasses the apply/verify gate.

### 2.1 The contract now reaches the implementation

`scripts/h1-21/cycle.ts`, `stepContext()`:

```ts
state.directive?.text
  ? `THE MISSION'S DIRECTIVE, VERBATIM — THIS IS THE CONTRACT YOU MUST MATCH EXACTLY:\n${state.directive.text}`
  : "",
```

Every step prompt now contains the directive word for word, ahead of her own paraphrase and the step's acceptance line.

### 2.2 A cut-off reply is recovered, never half-executed

`src/core/selfdev/IndependentEngineeringCycle.ts`:

- new exported `cutOff(text)` distinguishes "the reply ran out of budget" (unbalanced braces) from "the reply is not JSON", because the remedies differ;
- `decompose` builds a different prompt on retries — it quotes the refusal, forbids prose, caps every string at 120 characters and asks for at most three steps when the last reply was cut off — and **raises the budget from 2,400 to 3,600**;
- a reply that is still truncated fails the stage with the words "the reply was cut off before the JSON object closed". It is never parsed as a partial plan.

### 2.3 The planner can name a real file

`buildPlanningPrompt` takes the real paths and prints them under a new section:

```
REAL PATHS IN THIS REPOSITORY
A step's `target` must be copied from this list character for character. A new file is allowed only under tests/ and must end .test.ts.
```

`decompose` supplies the files she chose plus the files sharing their directories (capped at 60), so `plugins/` and `tests/` are visible without pasting 2,017 paths.

### 2.4 Mutation probe — the harness can now ask "could this test ever fail?"

New `probe` command:

```
cycle.ts probe --label L --file F --find "…" --replace "…" --test tests/x.test.ts
```

It mutates exactly one substring, runs the test she wrote, requires it to fail, restores the original bytes, verifies the restore by sha256, and writes the result beside her run evidence. Exercised for real in §4.

Verified after the edits: `tsc -p tsconfig.node.json` → 0, `tsc -p tsconfig.app.json` → 0, `tests/h1-21-independent-cycle.test.ts` → **11/11 pass**.

---

## 3. LÉLU's own attempts this mission — **blocked by provider quota**

Every call below is hers, through her own harness.

**h24c1 — first run.** Discovery: 56 signals, 2,017 real paths, head `2b202544`. Plan: her JSON completed (no truncation), but every `target` was invented (`src/plugins/labEngine.ts`, `src/tests/…`, `N/A (command line)`); the validator refused all six steps and the stage produced no plan. The retry then died on Groq: `429 … tokens per minute (TPM): Limit 8000, Used 5410, Requested 5792`.

This is the exact failure the real-paths fix addresses, and the validator did its job: nothing was executed against a path that does not exist.

**h24c2 — after the fixes.** Discovery re-run with the corrected directive; **plan accepted, 2 steps, with the real targets** `plugins/labEngine.ts` and `tests/labEngineMarkers.test.ts`. Steps 1 and 2 could not run: Groq's daily budget was exhausted

```
429 … tokens per day (TPD): Limit 200000, Used 199414, Requested 1194
```

and the fallback provider, OpenRouter, answered "returned no usable text" on the implementation call (her diagnosis on that run still ran, and was correct: "No implementation was provided — only a selection/plan was given but no actual code changes were made").

**Result: no implementation, no test, from her.** Her planning improved to the point of naming the right files, which is a real change from H1.23, but the code step was never reached. This is recorded as **FAIL (blocked)**, not as a partial success.

Her evidence: `docs/missions/h1-21/evidence/h24c1/**`, `docs/missions/h1-21/evidence/h24c2/**`.

---

## 4. Mutation proof — the tooling works, her test does not exist

The probe was exercised on real code with a real test, so the mechanism is not merely declared:

```
[h1.21:h24c2] probe src/core/utils/technicalDebt.ts:
  test=tests/technicalDebt.test.ts exit=1 restored=true caught=true
```

- mutation: `return count;` → `return count + 1;`
- the existing test went **red** (exit 1) — `caught=true`;
- the file was restored and the restore verified byte-for-byte (`restored=true`); `git status` for that file is empty afterwards.

Evidence: `docs/missions/h1-21/evidence/h24c2/probe-1796572723181.json`.

Because she produced no test this mission, the criterion "her tests catch deliberately introduced defects" cannot be met: there is no test of hers to mutate. The same proof against **her** test was performed in H1.23 and is kept at `docs/missions/h1-23/evidence/lelu/vacuous-test.log` (her test passed with the summation broken).

---

## 5. Chat regression — H1.23 intact

Instrumented on the live page (a wrapper over `window.dispatchEvent` recording every `lelu-universe-send` and whether the engine accepted it).

| # | Message | Submitted by | Engine accepted | Response |
| --- | --- | --- | --- | --- |
| 1 | H1.24 exchange 1 of five. | Enter | yes | "H1.24 exchange 1 of five — acknowledged." |
| 2 | H1.24 exchange 2 of five — sent with the Send button. | mouse click on `Send` (`elementFromPoint` = `ccx-send`) | yes | explicit provider failure: "I couldn't get an answer in time — the model provider took too long… Nothing was lost" |
| 3 | H1.24 exchange 3 of five — Enter again. | Enter | yes | none rendered (pending) |
| 4 | H1.24 exchange 4 of five — Send button again. | mouse click on `Send` | yes | "H1.24 exchange 4 of five — Send button received." |
| 5 | H1.24 exchange 5 of five — final check. | Enter | yes | none rendered (pending) |

**Submission: 5/5. Response generation: 2/5**, the remainder being provider exhaustion during this session — which the mission asks to be distinguished, and which the application reports rather than hides.

Exchange 1 (typed → sent → answered):

![Exchange 1 typed](../../../artifacts/ui/h1-24/02-exchange1-typed.jpeg)
![Exchange 1 sent](../../../artifacts/ui/h1-24/03-exchange1-sent.jpeg)
![Exchange 1 reply](../../../artifacts/ui/h1-24/04-exchange1-reply.jpeg)

Exchange 2 (visible Send button; provider failure reported explicitly, nothing lost):

![Exchange 2 typed](../../../artifacts/ui/h1-24/05-exchange2-typed.jpeg)
![Exchange 2 after clicking Send](../../../artifacts/ui/h1-24/06-exchange2-sent.jpeg)
![Exchange 2 explicit failure](../../../artifacts/ui/h1-24/07-exchange2-reply.jpeg)

Exchange 3 (Enter):

![Exchange 3 typed](../../../artifacts/ui/h1-24/08-exchange3-typed.jpeg)
![Exchange 3 sent](../../../artifacts/ui/h1-24/09-exchange3-sent.jpeg)
![Exchange 3 state](../../../artifacts/ui/h1-24/10-exchange3-reply.jpeg)

Exchange 4 (visible Send button, answered):

![Exchange 4 typed](../../../artifacts/ui/h1-24/11-exchange4-typed.jpeg)
![Exchange 4 after clicking Send](../../../artifacts/ui/h1-24/12-exchange4-sent.jpeg)
![Exchange 4 reply](../../../artifacts/ui/h1-24/13-exchange4-reply.jpeg)

Exchange 5 (Enter) and the final state:

![Exchange 5 typed](../../../artifacts/ui/h1-24/14-exchange5-typed.jpeg)
![Exchange 5 sent](../../../artifacts/ui/h1-24/15-exchange5-sent.jpeg)
![Exchange 5 state](../../../artifacts/ui/h1-24/16-exchange5-reply.jpeg)
![Final application state](../../../artifacts/ui/h1-24/17-final-state.jpeg)
![Final conversation](../../../artifacts/ui/h1-24/18-final-conversation.jpeg)

The final transcript confirms correct routing to conversation `ac2096ee…` and that a failed generation is shown as a failure, not as a sent-and-answered turn.

---

## 6. Full validation

| Check | Command | Result |
| --- | --- | --- |
| TypeScript (node) | `tsc -p tsconfig.node.json --noEmit` | **0 errors** |
| TypeScript (app) | `tsc -p tsconfig.app.json --noEmit` | **0 errors** |
| Harness cycle | `tests/h1-21-independent-cycle.test.ts` | **11/11 pass** |
| Chat + harness targeted | chat-surface, cosmos-chat-experience, old-chat-panel-removed, voice-microphone-integration, h1-21-independent-cycle | **64/64 pass** |
| Full suite | `npm test` → `evidence/full-suite.log` | **3963 tests, 3916 pass, 14 fail, 33 skipped, 0 cancelled, exit 1** |

**Each of the 14 failures compared individually against the baseline**, by name, with the H1.23 log as the baseline:

```
baseline unique failure names: 15      (14 tests + the "failing tests:" header)
current  unique failure names: 15
only in current  (new regressions): (none)
only in baseline (fixed/absent):    (none)
```

So: no new regression, and none of the reported failures vanished. They are the same 14 tests, unchanged in identity and count, including the three durability tests, the two `GenesisInterface` SSR renders (`ReferenceError: document is not defined` from `CoreChat`'s `createPortal`), `mission11-integration`'s stale assertion, and the remembered-skip test.

---

## 7. Scorecard

| # | Criterion | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | LÉLU independently implements a correct engineering change | **FAIL** | Plan accepted with correct targets; both implementation attempts blocked by Groq TPD exhaustion (199,414/200,000) and OpenRouter returning no usable text. No code produced. |
| 2 | Her tests catch deliberately introduced defects | **FAIL (not reached)** | She wrote no test. The probe that would prove it is implemented and was exercised on an existing test (`caught=true`, `restored=true`). |
| 3 | She corrects an actual failed attempt without Freebuff implementing it | **FAIL (not reached)** | Her diagnosis was correct and specific, but the repair step never ran. |
| 4 | Harness handles truncated plans and provider limits safely | **PASS** | Cut-off detection, changed retry prompt, higher budget, refusal instead of partial execution; real-path context; validator unchanged; 11/11 harness tests. |
| 5 | H1.23 chat intact | **PASS** | Minimise-path fix untouched; `chat-surface` 32/32; five submissions accepted; failure path reports explicitly. |
| 6 | Five complete exchanges | **PARTIAL** | Submission 5/5 with screenshots at every stage; only 2 of 5 produced responses, the rest blocked by provider quota during this session. |
| 7 | Both typechecks and applicable regression tests pass | **PASS** | §6; 64/64 targeted; full suite unchanged versus baseline, compared name by name. |
| 8 | Genuine screenshots inline from launch to verification | **PASS** | 18 photographs, one per meaningful action, embedded above. |
| — | Boundaries | **PASS** | No Supabase, no redesign, no LangGraph/LangChain, no Anthropic, no new service, guards preserved, nothing pushed or merged. |

**Overall: PARTIAL.** The harness defects that made her fail in H1.23 are fixed and proven; the chat works and is evidenced; but the mission's central objective — LÉLU independently producing correct code and proving it with a test that can fail — was **not achieved**, because her provider ran out of quota mid-run. It is reported as a failure with the exact error text rather than dressed up.

---

## 8. Files changed (Freebuff)

```
scripts/h1-21/cycle.ts                                (contract in stepContext; probe command; dispatch)
src/core/selfdev/IndependentEngineeringCycle.ts        (cutOff; recoverable decompose; real paths)
docs/missions/h1-24/directive-lelu-1.txt
docs/missions/h1-24/advice…  (none needed this mission)
docs/missions/h1-21/evidence/h24c1/**, h24c2/**        (her cycle state, plan, probes)
docs/missions/h1-24/evidence/full-suite.log
artifacts/ui/h1-24/*                                   (18 photographs)
leluverse/self/journal/2026-12-06-h1-24.md
```

LÉLU: planning only (2 accepted steps, no file written).

---

## 9. Left open

1. **Provider ceiling.** Groq's 200k TPD is exhausted and OpenRouter returns no usable text; her engineering step cannot run until quota resets or a working rung exists. The harness now says so plainly instead of looping.
2. **The probe must be run against her test** the moment she writes one; the command and its evidence format are ready.
3. **14 pre-existing failures**, unchanged and now compared by name against the recorded baseline.
4. **The sign-in card still overlaps the chat surface** (visible in 17–18): cosmetic, measured not to intercept presses, and out of this mission's scope.
