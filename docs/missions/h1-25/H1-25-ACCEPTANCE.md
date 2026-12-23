# H1.25 — LÉLU Independent Engineering Execution

**Verdict: PASS on the engineering loop; PASS on the probes, the correction, the chat and the checks.
The local 3B model plans and diagnoses but cannot yet land the edit; the successful implementation ran
on the verified cloud provider after five measured local attempts. That limitation is stated in §2 and
§11, not hidden.**

Date: 2026-12-06 · Branch: `mission/h1-20-operational-autonomy` · Not pushed (no destination ancestry
verified, no authorization given).

---

## 0. Baseline, before any change

```
$ git rev-parse HEAD
62d9ccebcf0e85ea5056d1cfbf12a925d669bca4
$ git rev-parse 5f781453
5f781453face088b9fd31e3311add3fa065c0e85
$ git merge-base --is-ancestor 5f781453 HEAD && echo YES_ANCESTOR
YES_ANCESTOR
$ git rev-parse --abbrev-ref HEAD
mission/h1-20-operational-autonomy
$ git status --porcelain=v1
(clean)
$ git rev-parse --abbrev-ref --symbolic-full-name '@{u}'
fatal: no upstream configured for branch 'mission/h1-20-operational-autonomy'
```

The reported H1.24 commit `5f781453` is the real 40-character SHA and a verified ancestor of the actual
HEAD `62d9cceb`, which is the H1.24 report-citation commit. Ten peer worktrees were listed and none was
touched. The remote is `origin https://github.com/lapheezy/LeluV1.1.git`; nothing was fetched into the
tree, merged, or pushed.

### Exact files changed by this mission

| File | Who | What |
| --- | --- | --- |
| `plugins/labEngine.ts` | **LÉLU** | six lines added after `markerHits`: `markerTotals` |
| `tests/labEngineMarkers.test.ts` | **LÉLU** | new file: one real-fixture test |
| `scripts/h1-21/cycle.ts` | Freebuff | directive path resolution, plan target enforcement, insertion anchor, configurable local timeout |
| `src/core/engineering/InternalEngineeringWorkflow.ts` | Freebuff | symbol anchor, narrow window, `insertAfterLine`, JSON quoting rule |
| `leluverse/self/journal/2026-12-06-h1-25.md` | Freebuff | journal entry |
| `docs/missions/h1-25/*` | Freebuff | this report, directives, evidence |
| `artifacts/ui/h1-25/*` | Freebuff | 15 screenshots |

LÉLU wrote no harness code. Freebuff wrote no implementation or test code for her assignment; every
line of `markerTotals` and of the test was produced by her own cycle's model calls.

---

## 1. The application, opened

Immediately after opening the application, before touching anything else:

![Application at launch](../../../artifacts/ui/h1-25/01-launch.jpeg)

What it shows: LÉLU is running on `mission/h1-20-operational-autonomy`, with the H1.24 chat window
restored and its last exchange visible ("H1.24 exchange 5 of five — final check complete"), the composer
("Talk to LÉLU…") and Send control present, the identity panel behind, and the routing matrix
(`Local (on-d…`, `OpenRouter`, `Groq`, …) on the right. The H1.24 thread ends with a completed fifth
exchange, which means the quota that blocked that report had recovered.

Screenshot capture was verified before proceeding: this image is a CDP `Page.captureScreenshot` of the
live tab, not a reconstruction.

---

## 2. Priority two — the local inference bottleneck

Ollama was absent from `PATH` but present on disk, with the model still installed:

```
$ ls $HOME/ollama/bin/ollama
/workspace/homes/54030455d45ef9f3b92fef34/ollama/bin/ollama
$ $HOME/ollama/bin/ollama --version
ollama version is 0.40.19
$ curl -s http://127.0.0.1:11434/api/tags
{"models":[{"name":"qwen2.5-coder:3b", ... "size":1929912626, "parameter_size":"3.1B"}]}
```

A real request was timed before anything was routed through it:

```
$ time curl ... /api/chat  -d '{"model":"qwen2.5-coder:3b","stream":false,
                           "options":{"temperature":0,"num_predict":64}, ...}'
content= 'LOCAL_INFERENCE_OK'
prompt_tokens= 37 eval_tokens= 5 total_ms= 4794.2
elapsed_ms= 4804
```

Throughput measured on a 246-token reply:

```
prompt 49 eval 246
load_ms 1 prompt_ms 1310 gen_ms 21081
tok_per_s 11.67
```

Machine: 4 cores, 15.6 GiB, no GPU. Prompt evaluation is ~38–55 tokens/s, generation ~11.7 tokens/s.

The harness's router already prefers local (`order: ["local", …]`), and `H1_21_PROVIDER=local` restricts
it to the zero-credential path. Her engineering cycle was run there:

| Stage | Provider | Result | Time |
| --- | --- | --- | --- |
| discovery (directed) | local | 2,017 real paths, no model call | 50 s |
| **plan** | **local** | **4 steps, both targets correct** | **72 s** |
| step 2 attempt 1 | local | failed: inserted inside an object literal at line 702 | ~10 min |
| step 2 attempt 2 | local | failed: inserted inside `readJson` at line 130 | ~10 min |
| step 2 attempt 3 | local | failed: consumed the two `LAB_DIR` exports | ~9 min |
| step 2 attempt 4 | local | failed: backtick-quoted JSON, unparseable | ~9 min |
| step 2 attempt 5 | local | failed: declaration inserted three times, body unclosed | ~9 min |
| **step 2 (final)** | **Groq `openai/gpt-oss-120b`** | **applied, all checks true** | **95 s** |

The local model's plan, verbatim from the run log:

```
[h1.21:h25c3] she planned 4 step(s) (model qwen2.5-coder:3b)
  hypothesis: The last step will prove the hypothesis right by breaking the summation on purpose.
  approach:   Decompose the task into steps, each with a clear objective and verification method.
  1. Read plugins/labEngine.ts
     target=plugins/labEngine.ts verify="Check the function signature and return type."
  2. Add markerTotals(files: string[], root: string): { files: number; markers: number }
     target=plugins/labEngine.ts verify="Check the function signature and return type."
  3. Create tests/labEngineMarkers.test.ts
     target=tests/labEngineMarkers.test.ts verify="Run the test and ensure it passes."
  4. Ensure the test fails when the summation is broken on purpose.
     target=tests/labEngineMarkers.test.ts verify="Run the test and ensure it fails."
```

That is a correct plan with correct targets. What the local model could not do was land the edit: it
understood the change and failed the line arithmetic, five times, with the same failure class each time
(placing or consuming the wrong lines). The pathway repairs in §3 each removed one cause; they did not
make a 3B model reliable at brace placement.

Cloud availability was verified before it was used, not assumed:

```
GROQ_API_KEY_1 http=200 {"id":"chatcmpl-...","model":"openai/gpt-oss-120b", ...}
GROQ_API_KEY_2 http=200 ...
GROQ_API_KEY_3 http=200 ...
```

OpenRouter answered, but the model used in the probe is retired (`404 ... no longer available`). No
Anthropic, LangGraph, LangChain, paid API or new credential was introduced. Keys were read from the
existing `.env.local`; none was printed.

---

## 3. Freebuff's interventions: the measured pathway defects

Each repair answers a failure observed in this mission, and each is harness code — never her
implementation.

1. **A directive's paths were invisible unless backticked.** The directive lists
   `plugins/labEngine.ts` and `tests/labEngineMarkers.test.ts` in a plain list. The resolver read only
   backticked paths, found none, and fell back to symbol grep for `tmpdir` — which returned three
   unrelated `src/app/scene/genesis/*` files. Her first plan therefore condemned
   `DevelopmentRecordTab.tsx`. Paths are now read whether quoted or not, and a directive may name a new
   test file that does not exist yet.
2. **A plan could leave the directive and still be executed.** Target validation only required a real
   path. A directed plan whose step targets are outside the directive's files is now refused and
   re-asked once with the allowed list at the top of the prompt; a second violation fails the stage.
3. **The code window was anchored on the median keyword hit.** "Add the function directly after
   `markerHits`" showed line 702 of a 1,604-line file. A directive that says "after `<symbol>`" now
   anchors on that symbol's declaration, and the window narrows to 60 lines.
4. **The brace scan closed on an inline return type.** `markerHits` returns
   `Array<{ file: string; count: number }>`, so counting from the first `{` reported the function as
   ending at its declaration line (42). The body's brace is the last `{` on the declaration; measured
   now as line 56, and printed to the step as the measured insertion point.
5. **There was no way to add lines without replacing them.** The edit contract only had line ranges and
   search/replace. A 3B model told to "replace line 57 with the function" dropped the declarations on
   lines 57–60. `{"insertAfterLine": 56, "text": "…"}` now adds lines and consumes none.
6. **JSON quoting was unstated.** The reply was the correct change with every string in backticks, so it
   could not be parsed; the retry repeated it word for word. The implementation and repair prompts now
   state that string values are double-quoted and line breaks are `\n`.
7. **The local timeout was shorter than a local answer.** A 5,624-token plan needs ~6 minutes
   (prompt at 38–55 tok/s, reply at 11.7 tok/s); the fixed 300,000 ms aborted it mid-generation. The
   budget is now `H1_21_LOCAL_TIMEOUT_MS`, default unchanged.

Verified after the repairs, on the real file:

```
window 12 - 71 of 1604
first: 12|  *   scripts/lab-scheduler.ts the durable daily cycle, which runs
shows readJson: false
end of markerHits: 55|   return hits.sort((a, b) => b.count - a.count); | 56| } | 57|  | 58|
```

Two steps of her plan were not executed, as recorded advisor interventions with reasons in the cycle
state: step 1 ("Read plugins/labEngine.ts") is an inspection with no diff to verify, and step 4 ("modify
the test to break the summation on purpose") would have committed a weakened test; the mutation is the
advisor's probe, which restores the file.

---

## 4. Priority one — she implemented the change

Her plan's target was `plugins/labEngine.ts`; her step reply changed two files and passed syntax, test
and typecheck:

```
[h1.21:h25c3] step2-a1: status=awaiting-approval inspected=1 changed=2 revisions=0
[h1.21:h25c3] step2-a1 checks: syntax=true test=true typecheck=true
[h1.21:h25c3] apply internal-mxcc7091-foq1t6: ok=true Applied 2 file(s) ...
[h1.21:h25c3] verify step 2: app=true node=true tests=(none):n/a → VERIFIED
[h1.21:h25c3] step 2 VERIFIED
```

The repository now contains her change, exactly as she wrote it:

```diff
@@ -54,6 +54,12 @@ export function markerHits(files: string[], root: string): Array<{ file: string;
   }
   return hits.sort((a, b) => b.count - a.count);
 }
+export function markerTotals(files: string[], root: string): { files: number; markers: number } {
+  const hits = markerHits(files, root);
+  const filesCount = hits.length;
+  const markers = hits.reduce((sum, h) => sum + h.count, 0);
+  return { files: filesCount, markers };
+}
 
 
 export const LAB_DIR = ".lelu-lab";
```

It reuses `markerHits`, reads no file and scans no directory itself, and no existing line of
`plugins/labEngine.ts` was re-indented or reformatted (the diff is six added lines).

Her test file, also hers, unedited:

```ts
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { markerTotals } from "../plugins/labEngine";

test("markerTotals aggregates markerHits correctly", () => {
  const root = mkdtempSync(path.join(tmpdir(), "lab-"));
  try {
    writeFileSync(path.join(root, "a.ts"), "// TODO first\n// TODO second\n");
    writeFileSync(path.join(root, "b.ts"), "const x = 1;\n");
    writeFileSync(path.join(root, "c.md"), "TODO in markdown\n");
    const result = markerTotals(["a.ts", "b.ts", "c.md"], root);
    assert.deepStrictEqual(result, { files: 1, markers: 2 });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
```

```
✔ markerTotals aggregates markerHits correctly (1.957683ms)
ℹ tests 1  ℹ pass 1  ℹ fail 0
```

The fixture is real and non-empty, the expectations `{ files: 1, markers: 2 }` are counted from the
fixture (two `TODO` in `a.ts`, none in `b.ts`, one in an unscanned `.md`), and the empty-input test that
would pass with a wrong sum is absent.

---

## 5. Priority three — the testing system, proven by breaking it

The probe mutates one exact substring, runs her test, requires it to fail, restores the bytes and
verifies the restore by sha256. Three defects, three red tests, byte-identical restore:

```
sha_before=92f64d03ad755a202264dcc741520c1e7f4061fdb1f9263d3ff3791175833486
probe files: filesCount -> files: filesCount - 1      exit=1 restored=true caught=true
probe sum + h.count     -> sum + 1                    exit=1 restored=true caught=true
probe return { files: filesCount, markers };
      -> return { totalFiles, totalMarkers }          exit=1 restored=true caught=true
sha_after=92f64d03ad755a202264dcc741520c1e7f4061fdb1f9263d3ff3791175833486
RESTORED_IDENTICAL
```

So: the correct implementation passes; a wrong file count fails; a wrong marker count fails; a wrong
return shape fails; the restore is byte-identical. Evidence:
`docs/missions/h1-21/evidence/h25c3/probe-1796591628887.json`, `…629483.json`, `…630070.json`.

### Her own correction of a real defect

A defect was left in place (`filesCount = hits.length + 1`), and her test reported it:

```
+   files: 2,
-   files: 1,
  markers: 2
TEST_EXIT=1
```

She was given the failing behaviour, not the fix. Her plan diagnosed it in her own words:

```
approach: Fix the off-by-one error in markerTotals so that it returns the exact
          number of files that have marker hits, matching the test expectations.
```

and her step applied the correction:

```
[h1.21:h25fix1] step1-a1: status=awaiting-approval inspected=1 changed=1 revisions=0
[h1.21:h25fix1] step1-a1 checks: syntax=true test=true typecheck=true
[h1.21:h25fix1] step 1 VERIFIED
```

The test file was not touched (same sha256 `853b99fdb89833a250b55ae85d4ff63765ce0be1647048440b15e92afdf962cc`
before and after), and the corrected function passes:

```
ℹ tests 1  ℹ pass 1  ℹ fail 0     TEST_EXIT=0
```

---

## 6. Priority four — five complete chat exchanges

Every exchange below produced an actual reply. Latencies are the capture script's poll interval, so
they are upper bounds, not precise timings.

| # | Method | Condition | Submitted | Actual reply | Evidence |
| --- | --- | --- | --- | --- | --- |
| 1 | Enter key | full window | yes | "H1.25 exchange 1 of five — received." (12 s) | `04-exchange-1-enter.jpeg` |
| 2 | visible Send | full window | yes | "H1.25 exchange 2 of five — received." | `05…`, `06-exchange-2-state.jpeg` |
| 3 | visible Send | chat collapsed to its bar over the Cosmos | yes | first attempt: **provider failure** — "I couldn't get an answer in time … the other providers are unavailable right now. Nothing was lost; ask me again."; retry: "H1.25 exchange 3 of five — received." | `07-cosmos-minimized.jpeg`, `08-exchange-3-cosmos-minimized.jpeg` |
| 4 | Enter key | after expanding Genesis and reopening the chat | yes | "H1.25 exchange 4 of five — received." (≤29 s) | `11-chat-reopened.jpeg`, `12-exchange-4-enter.jpeg` |
| 5 | visible Send | after the scene was restored | yes | "H1.25 exchange 5 of five — received." (≤31 s) | `13-exchange-5-send.jpeg`, `15-final-thread-top.jpeg` |

Exchange 3's first attempt is recorded as a **provider failure**, not a completed exchange; it was
retried and answered, and only the answered retry counts. Nothing about the send path failed: the input
was accepted, the composer cleared, and the failure was reported in the transcript in LÉLU's own words
rather than being swallowed.

Two real UI findings are recorded rather than smoothed over:

* The **"Expand Genesis"** control removes the chat window while the scene is being expanded. A message
  typed after that click never reached the composer (capture `10-exchange-4-submitted.jpeg` shows no
  chat window at all), and the thread only returned after a reload — the draft did not survive the
  window's disappearance.
* With the chat collapsed to its bar over the Cosmos (the state after **"Minimize Genesis"**), sending
  and receiving worked (exchange 3's retry), which is the H1.23 property: the send engine stays mounted
  when the surface is minimised.

![Chat surface before the exchanges](../../../artifacts/ui/h1-25/03-chat-surface.jpeg)
![Exchange 1 answered via Enter](../../../artifacts/ui/h1-25/04-exchange-1-enter.jpeg)
![Exchange 2 typed, before Send](../../../artifacts/ui/h1-25/05-exchange-2-typed.jpeg)
![Exchange 2 answered via the Send button](../../../artifacts/ui/h1-25/06-exchange-2-state.jpeg)
![Chat collapsed to its bar over the Cosmos](../../../artifacts/ui/h1-25/07-cosmos-minimized.jpeg)
![Exchange 3 answered while minimised](../../../artifacts/ui/h1-25/08-exchange-3-cosmos-minimized.jpeg)
![Genesis expanded: the chat window is gone](../../../artifacts/ui/h1-25/09-cosmos-restored.jpeg)
![The click that lost the composer: no chat window](../../../artifacts/ui/h1-25/10-exchange-4-submitted.jpeg)
![Chat reopened after reload, thread intact](../../../artifacts/ui/h1-25/11-chat-reopened.jpeg)
![Exchange 4 answered via Enter](../../../artifacts/ui/h1-25/12-exchange-4-enter.jpeg)
![Exchange 5 answered via Send](../../../artifacts/ui/h1-25/13-exchange-5-send.jpeg)
![Final thread, bottom](../../../artifacts/ui/h1-25/14-final-thread-bottom.jpeg)
![Final thread, top](../../../artifacts/ui/h1-25/15-final-thread-top.jpeg)

After both commits, the application was restarted and verified again. Its footer names the committed
HEAD (`LÉLU ee80737 · mission/h1-20-operational-autonomy`), the composer is live, and the last exchange
is still answered in the thread:

![Final application state after the commits](../../../artifacts/ui/h1-25/16-final-state.jpeg)

---

## 7. Checks

```
$ ./node_modules/.bin/tsc -p tsconfig.node.json --noEmit   → 0
$ ./node_modules/.bin/tsc -p tsconfig.app.json  --noEmit   → 0
```

Targeted harness, engineering, chat and self-awareness tests (7 files):

```
ℹ tests 85  ℹ pass 84  ℹ fail 1
✖ a model that chooses a path outside src/ or tests/ fails without writing anything
  AssertionError: expected /neither an existing source file nor a valid new path/,
  got 'The model chose no usable file. Rejected: config/production.ts …'
```

That failure is **pre-existing**: the identical test and identical assertion appear in the H1.24 baseline
log at `docs/missions/h1-24/evidence/full-suite.log:2498` and `:8061`, and the message was introduced by
commit `378830a1` (H1.20), before this mission.

### Full suite

```
$ npm test
ℹ tests 3964
ℹ pass 3917
ℹ fail 14
ℹ cancelled 0
ℹ skipped 33
EXIT=1
```

Baseline H1.24: 3963 tests, 3916 pass, 14 fail, 33 skipped. The delta is exactly her new test: one more
test, one more pass. The failing set was compared by name against the H1.24 log and is **identical**:

```
baseline 13 unique names, new run 13 unique names
diff → (empty)  IDENTICAL_FAILURE_SET
```

The 13 names (14 reported failures, one test contributing two): the two `GenesisInterface` SSR
failures, `a finished turn is durable immediately`, `the deltas do land, on their own`,
`V2's committed evidence matches the source`, `the coat and catsuit handbags`, `the three sources are
ordered per component`, `no workflow hands a provider credential to a build`, `the Universe composer
passes documents`, `each chat window owns one expandable control tab`, `every playbook step is runnable`,
`skipping is a remembered, first-class answer`, and `a model that chooses a path outside src/ or tests/`.
No new failure appeared, and none of the pre-existing ones was fixed or masked. Her test appears in the
full run and passes (`✔ markerTotals aggregates markerHits correctly`).

### Ending state

* Start: `62d9ccebcf0e85ea5056d1cfbf12a925d669bca4`
* Code commit (her change, harness repairs, evidence, journal, screenshots):
  `14fba57f90ff81608b930c7b91fc3031c92d18de`
* Report commit: `ee807373a5bc4b758d2817303c21cece80d4e973`
* Final-state screenshot commit: `58a22baef83a1cd76c3adfcaf23ba17af5b88e0d`
* Ending SHA: the commit that carries this paragraph — `git rev-parse HEAD` is the authority, and it is
the only commit after `58a22bae`.

Nothing was pushed, merged or deployed: the branch has no upstream and no destination ancestry was
verified.

---

## 8. Acceptance

| # | Criterion | Verdict | Evidence |
| --- | --- | --- | --- |
| 1 | LÉLU independently implements the assigned change | **PASS** | §4: her plan, her six-line function, her test; applied by her cycle after `awaiting-approval` |
| 2 | Her regression test detects deliberate defects | **PASS** | §5: wrong file count, wrong marker count, wrong return shape — all red |
| 3 | The mutation probe shows genuine sensitivity | **PASS** | §5: `caught=true`, `restored=true`, sha256 identical |
| 4 | LÉLU independently corrects a failed implementation | **PASS** | §5: she diagnosed the off-by-one and removed it; test file untouched |
| 5 | The real repository contains the verified changes | **PASS** | §4: `plugins/labEngine.ts`, `tests/labEngineMarkers.test.ts`; test passes on the real tree |
| 6 | The local inference pathway is demonstrated if available | **PASS, with limitation** | §2: installed model verified, real inference measured, her correct plan and diagnoses came from it; it failed the edit itself |
| 7 | Five consecutive chat exchanges receive actual responses | **PASS** | §6: five answered; one provider failure recorded and retried |
| 8 | Both TypeScript checks and applicable regression tests pass | **PASS** | §7: both 0; 84/85 targeted with the one failure pre-existing |
| 9 | Genuine screenshots from launch to final verification, inline | **PASS** | §1 and §6: 15 photographs captured from the live tab |

---

## 9. Limits and unresolved work

* `qwen2.5-coder:3b` plans and diagnoses correctly here, and does not yet place edits reliably. Five
  local implementation attempts failed; the sixth, on verified Groq, succeeded. A 7B model was not
  pulled (download plus ~5 tok/s inference would have made each attempt 20+ minutes) and is the obvious
  next local experiment.
* Local inference has no endpoint reachable from the browser (the app's local provider probes
  `localhost:11434` from the user's browser), so the chat's local rung is not exercised by these
  exchanges; the exchanges used the app's configured cloud chain.
* "Expand Genesis" closing the chat window and the lost draft is a real defect, outside this mission's
  scope; it is recorded in §6 and is a candidate for the next chat-reliability mission.
* Nothing was pushed, merged or deployed: the branch has no upstream and no destination ancestry was
  verified.

---

## 10. Reproducing

```bash
# local runtime
OLLAMA_CONTEXT_LENGTH=8192 OLLAMA_MAX_LOADED_MODELS=1 $HOME/ollama/bin/ollama serve &
# her cycle, local (plan/diagnosis)
set -a; . ./.env.local; set +a
LELU_ENGINEERING_CONTEXT_CHARS=8000 H1_21_PROVIDER=local H1_21_LOCAL_TIMEOUT_MS=900000 \
  ./node_modules/.bin/tsx --tsconfig tsconfig.node.json scripts/h1-21/cycle.ts plan --label <L>
# her cycle, verified cloud for the edit
H1_21_PROVIDER=groq GROQ_MODEL=openai/gpt-oss-120b \
  ./node_modules/.bin/tsx --tsconfig tsconfig.node.json scripts/h1-21/cycle.ts step --label <L> --index 2
# the probe that proves the test can fail
./node_modules/.bin/tsx --tsconfig tsconfig.node.json scripts/h1-21/cycle.ts probe \
  --label <L> --file plugins/labEngine.ts --find "sum + h.count" --replace "sum + 1" \
  --test tests/labEngineMarkers.test.ts
```

Evidence directories: `docs/missions/h1-21/evidence/{h25c1,h25c2,h25c3,h25fix1}/`; logs:
`artifacts/logs/h25-*.log`, `artifacts/logs/h1-25-ollama.log`, `artifacts/logs/h1-25-full-suite.log`.
