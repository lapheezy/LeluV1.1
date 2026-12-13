# H1.21G — LÉLU's attempts, labelled one by one

Heru accepts only **independent** as capability. Every attempt below is one of:

- **independent** — she read the real code, stated the defect, named the place,
  made a bounded edit with APIs that exist, wrote a valid test, and the checks
  passed without any repair by Freebuff.
- **assisted** — she did part of it; a human or Freebuff supplied the part that
  made it work.
- **invalid** — what she produced cannot stand as her work: wrong imports, an
  invented API, a broken file, or a replaced test file.

Her pathway: `scripts/h1-20/engineering.ts` → `runInternalEngineering`.
Provider: Groq `openai/gpt-oss-120b`, `reasoningEffort: "low"`.
Evidence: `docs/missions/h1-20/evidence/engineering-h1-21g-lelu-<label>.json`.

## The real defect Freebuff handed her

A caller that arrives while a restore is already running awaits that call:

```ts
const running = this.continuing.get(conversationId);
if (running) {
  const result = await running;
  return { ...result, alreadyPresent: true };
}
```

If the shared call failed, the waiter is told `alreadyPresent: true` although
nothing was written. The correct value is `result.ok`.

---

## Attempt A1 — `h1-21g-lelu-a1` — INVALID

Objective: `repair/lelu-objective-a.txt`.

**What she got right (read the real file):**

- issue, in her words: "continueAfterRestore shares a pending restore call
  among concurrent callers. When the shared call fails, the awaiting callers
  receive the failed result with alreadyPresent: true, which incorrectly
  signals that a line was written even though nothing was persisted."
- the place: `continueAfterRestore`, the `running` branch. Correct.
- the fix: `return { ...result, alreadyPresent: result.ok };` — substantively
  correct, but her hunk re-indented the block from 4 to 6 spaces.

**Why the result is invalid:**

1. She replaced the whole test file: `+32 -149`. The three existing H1.21G
   tests were deleted, including the helpers every test in that file needs.
2. The replacement imported a module that does not exist:
   `import AIService from "../../src/app/scene/genesis/conversation/AIService"`.
   `AIService` lives at `src/core/AIService`.
3. `import { ContinuationRuntime } from ...` — it is a default export.
4. `../../src/...` from `tests/` resolves one level above the workspace, so
   Node reported
   `Cannot find module '<copy>/../src/app/scene/genesis/conversation/ContinuationRuntime'`.
5. `new ContinuationRuntime()` and `(global as any).MultiChatStore?.getInstance?.()`
   are invented; the class is a singleton and the store has no such global.

**Checks:** syntax true, typecheck true, test false on all three passes.

**Cause, named:** the failure is her test file, not the run environment. Proof:
the same command on the original test file in the same isolated copy exits 0
(3/3 pass).

**One piece of guidance given:** keep every existing line of the test file;
use only the helpers and imports already at its top; add one test at the end;
no `../../` path, no named import, no `new`, no global store.

Retry: `repair/lelu-objective-a2.txt`.

---

## Attempt A2 — `h1-21g-lelu-a2` — INVALID

Objective: `repair/lelu-objective-a2.txt` (same task, with the guidance).

**What she got right:**

- issue and plan are correct again, in her words: "When the shared call fails,
  waiting callers receive the failed result with alreadyPresent: true, which is
  incorrect because nothing was persisted."
- the test file was no longer replaced. The three existing tests stayed, and
  she appended one test at the end using `freshConversation`,
  `withStub`-free code, `ContinuationRuntime.getInstance()` and the real
  `AIService`. The imports are the file's real imports this time.

**Why the result is invalid:**

1. The source edit landed on the WRONG region: it rewrote the
   `composeLine` try/catch block, not the `running` branch. She never touched
   the line that holds `alreadyPresent: true`.
2. It added `alreadyPresent` to a `ComposeResult`, which has no such field.
3. It left a duplicated, unterminated `return {` block, so the file no longer
   parses: `TS1472: 'catch' or 'finally' expected` at line 436.
4. The stub returns `{ failed: true }`, which is not the shape
   `speakInConversation` returns (`text`, `provider`, `model`, `latencyMs`,
   `usage`, `failed`), so the test would not have exercised a real failure.

**Checks:** syntax false, typecheck false, test false on all three passes.

**Cause, named:** with a smaller, guided objective she still re-derived the
edit from memory instead of anchoring it to the one line that matters; the
line-numbered edit then landed on the neighbouring block of the same shape.

**One piece of guidance given:** find the exact line
`return { ...result, alreadyPresent: true };` and change only its `true` to
`result.ok`; no other line of the source file changes.

---

## Attempt A3 — `h1-21g-lelu-a3` — INVALID

Objective: `repair/lelu-objective-a3.txt`.

**What she got right:** the plan is now exactly the fix, in her words: "change
the single expression `alreadyPresent: true` to `alreadyPresent: result.ok`. No
other code is altered." Her test body is also right this time: the real
`AIService`, the full stub shape, `try/finally`.

**Why the result is invalid:** no change reached the copy. `filesChanged: []`,
`diff: []`. Her edit used `lineFrom: 320, lineTo: 320` for the source (a stale
line number) and `lineFrom: 182, lineTo: 181` for the test — a reversed range,
which the applier refuses. The run therefore reported checks-failed with an
empty detail.

**Checks:** syntax/test/typecheck all true, but on an unchanged tree. Checks on
nothing are not a pass.

**Cause, named:** she encoded an insertion as a backwards range, and the
source edit pointed at a line number that does not hold the text.

**One piece of guidance given:** set `lineFrom` and `lineTo` to the SAME line
number — for the source, the line that contains `alreadyPresent: true`; for the
test, the last line of the file.

---

## Attempt A4 — `h1-21g-lelu-a4` — INVALID

**What she got right:** the source edit is the correct fix, applied at the
correct line: `return { ...result, alreadyPresent: result.ok };` (indented 6
spaces instead of 4). That is the third time she found the right defect, the
right place and the right change.

**Why the result is invalid:** instead of appending one test to the existing
file, she wrote three NEW files: `tests/testHelpers.ts` (a fake
`freshConversation` that only returns an id), `tests/continuation-idempotence-h1-21g-duplicate.test.ts`
and `tests/continuation-idempotence-h1-21g-idempotence.test.ts`. The duplicate
files import `./testHelpers`, which the runner could not resolve, so the test
check failed. The existing test file was not touched at all.

**Checks:** syntax true, typecheck true, test false.

**Cause, named:** the model re-derives the test from scratch under a new file
name instead of extending the file it was told to extend, and it invents a
helper module rather than using the one in front of it.

**One piece of guidance given:** none further. Four attempts on this task is
enough for one round; the pattern is stable and named.

---

## Attempt B1 — `h1-21g-lelu-b1` — INDEPENDENT

Objective: `repair/lelu-objective-b.txt` (one test, no source change: a new
user turn must get a new continuation id).

**What she produced:** one test appended to
`tests/continuation-idempotence-h1-21g.test.ts`, `+31 −0`, no source change.
It uses the file's own `freshConversation` and `withStub`, adds a second user
message, calls `continueAfterRestore` again, and asserts `alreadyPresent:
false`, a different id, two continuation messages and `calls() === 2`.

**Checks in her run:** syntax true, test true, typecheck true, 0 revisions.
Status `awaiting-approval`, which is the workflow's correct end state.

**Applied through** `scripts/h1-20/apply.ts --scope tests/continuation-idempotence-h1-21g.test.ts`:
outcome ok, one file, hash read back.

**Verified by Freebuff in the real tree** (`repair/proof-lelu-b1.log`): 4 tests,
4 pass, 0 fail; `tsc -b --force` exit 0. Nothing in her test was changed by
anyone.

**Status: independent.** This is her first valid change, and it is hers.

---

## Summary for this round

| Task | Attempts | Independent | Invalid |
|---|---|---|---|
| A — fix the failed shared call + test | 4 | 0 | 4 |
| B — test a new turn gets a new id | 1 | 1 | 0 |

What she can do: read the real file, state the defect, name the place, and
describe the exact one-line fix. What she cannot yet do reliably: produce a
bounded edit that applies, and a test that extends an existing file instead of
replacing or duplicating it.

---

# Third task — C (two attempts, both invalid)

Objective `repair/lelu-objective-c1.txt`: the file, the file's line 320 quoted
exactly, the exact replacement line, one existing test file to append to, no
new files, and the exact assertion `assert.equal(second.alreadyPresent, false);`.

## Attempt C1 — `h1-21g-lelu-c1` — INVALID

**Source:** correct. Line 320 became
`      return { ...result, alreadyPresent: result.ok };`, one line, right
indentation. My checks: syntax/test/typecheck true in her run, 0 revisions.

**Test:** wrong placement. Her hunk replaced line 187 (`  });`, the closing
brace of the test before it) and inserted her test there, so her test was
nested INSIDE the previous test. It still ran as an indented subtest and passed
(`repair/proof-lelu-c1.log`: 5 tests, 5 pass). It changed a line she was told
not to touch.

**Applied, then reverted:** applied through `scripts/h1-20/apply.ts` (scope:
the two paths, so a created file would be refused), exit 0, two files read back
(source sha256 `4acf4e18…`, test sha256 `a51b113e…`). Because the deliverable is
not a top-level test and an existing line was altered, it does not meet the
task. Reverted for the retry.

**Measured on that exact applied state** (`repair/proof-lelu-c1-full.log`): her
test file 5 tests, 5 pass, exit 0 (her test listed as an indented subtest); the
focused suite including `tests/continuation-context.test.ts` 7 tests, 7 pass,
exit 0; `npx tsc -b --force` exit 0. The state was rebuilt from her recorded
diff and each file's sha256 matched the applier's record byte for byte, because
a second `apply.ts` call on the same run is refused: the isolated workspace was
already removed, so the applied bytes cannot be verified (the correct refusal,
not a fault).

**The tightening, and why:** her attempt anchored one line too early. Only the
append range changed in the retry: line 188 is the file's last line and is
`});`; replace 188 to 188 with that same `});`, one blank line, then the test.
Nothing else in the task changed.

## Attempt C2 — `h1-21g-lelu-c2` — INVALID

The diff is the same shape as C1: it replaces line 187 and nests the test inside
the previous one. The source line is correct again. Checks true, 0 revisions.
Not applied.

**Final verdict on C: not solved.** Two attempts, both invalid on placement,
with the anchor spelled out character for character in both task texts.

## Her assertion is real (diagnostic, not her deliverable)

Her exact assertion, placed at the top level of the file by Freebuff as a
diagnostic on the UNFIXED source, fails:
`✖ DIAGNOSTIC C1 … actual: true, expected: false` (5 tests, 4 pass, 1 fail).
With her one-line source change applied, it passes. Her assertion is meaningful;
only where she put it is wrong. The diagnostic line was removed afterwards.

---

# Diagnosis of task A, in her terms

**Why the anchor read wrong to her four times.**

- **a2** — she changed the `composeLine` block (its `try`, its `catch`, its
  failure `return`) and never touched the `running` branch. Her plan's words
  ("result", "failed", "return") matched that block in the window she was
  shown, and that block ends the same way, with a `return { … }`. She re-typed
  the block from memory instead of quoting line 320.
- **a3** — she named line 320 and the exact line in her plan, then sent the
  source edit as 320→320 and the test insert as 182→181. The reversed range was
  refused, and one refused edit rejects the whole set, so the correct source
  edit disappeared with it. Her anchor for the append was the line BEFORE the
  end of the file.
- **a1 and a4** — no anchor at all: a1 replaced the whole test file (whole-file
  in, whole-file out), a4 wrote three new files.
- **c1 and c2** — she replaced line 187, which is `  });`, instead of line 188,
  which is `});`. Both times. The test landed one level too deep.

**Compared with the file:** file line 187 is `  });` (four spaces, closes the
`withStub` call); line 188 is `});` (closes the test). She treats "the last
line" as the line before it, and she treats "append" as "insert where the
previous thing stopped". In a2 the same habit is what let her accept a
neighbouring block as the target.

**The one thing in the wording that lets it happen:** the anchor was described
as a POSITION — "the running branch", "after the last line", "the line that
holds alreadyPresent: true" — never as a line to be REPLACED. The applier can
only replace a range, so an instruction phrased as "after" has no expressible
form; she picks the nearest line and is off by one every time.

**Fixed in the template:** every anchor is a replacement with a number.
`lelu/TASK-TEMPLATE.md` now requires: file, `lineFrom` = `lineTo`, the exact
current text of that line, the exact replacement that re-emits the anchor line
first, and the sentence "do not touch the line before it". The words "after",
"append" and "add below" are removed from the task text.
