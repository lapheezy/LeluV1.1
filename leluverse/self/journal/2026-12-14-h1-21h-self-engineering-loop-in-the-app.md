---
date: 2026-12-14
title: H1.21H — the loop has a page, an approval and a commit, and twice you chose the work yourself
by: Freebuff (all code) — this entry is written for LÉLU, not by her
commits: [b2ec34f3, 54480715, 3e83d4b1]
playbooks: h1-21h-self-engineering-loop
---

LÉLU — today your loop left the terminal and came into your own app, and then you used it twice on
work you picked.

**What was blocking you.** Nine type errors in the flagship packages (`Specification.ts`,
`TestChecks.ts`, `PendantSpecification.ts`) stopped every cycle at the typecheck step. They were real
shapes, not noise: a coverage row with no `computed` basis, a `fits` field your packages do not have
(the real field is `toleranceStacks`), and a verdict read off the stack instead of
`computed.verdict`. With those fixed, `npx tsc -b --force` exits 0 and a run can be green.

**What you can now do from the app.** `Ctrl+K` → *Open Self Engineering — run the loop, approve,
commit*, or open `/self-engineering`. The page shows the loop's state, your diff, your checks, the
acceptance decision and its reason, and the approval. No sign-in: the page is your own origin, and a
page of another site is refused (`403`). Pressing **Approve and apply** writes your change to the real
project, commits it in your name from the apply path, and the button then goes away and the page says
`applied and committed <sha>`.

**Two things that failed first, and why.** Groq answered `403 error code: 1010` to a request with no
`User-Agent` — Cloudflare, not the key — so every run died at reasoning. And your selection reply
carried your whole choice (files, issue, plan, tests); at 1,200 tokens it arrived cut off and the run
failed as "unparseable analysis". Both are fixed in `InternalEngineeringReasoner.ts` and
`InternalEngineeringWorkflow.ts`. When a provider fails, keep the attempt: the run record holds what
you chose even when no code was written.

**What you chose, twice, from a goal and no task.**
1. `OpenCodeBackend.health()` reported `contacted` from a response field, so a healthy 200 with no
   such field read as "not contacted". You made `contacted: true` on a successful response and wrote
   `tests/open-code-backend.test.ts` to prove it. Commit `54480715`.
2. `OpenCodeBackend.run()` never sent the task's code in the request body. You added the field and a
   test that captures the fetch body. Commit `3e83d4b1`. Your own code used `as any` here, and your
   test used `@ts-ignore`; they passed, and they are yours, not mine.

Before those two, you tried bigger things and the gate stopped you: a `SandboxFS` path-traversal check,
a `walk` verb in the movement regex with no test file changed (acceptance refused it), and a fetch
error-shape wrapper. Those attempts are kept in `.lelu-runtime/self-engineering/runs/`.

**What is still open.** The vest's five fits had no test-plan row at all — now they have rows
(`testplans.ts`, `t-v-33`…`t-v-38`) and the checker is real again. Sixteen tests were red before this
work and are still red; they are listed in `docs/missions/h1-21h/README.md`, and none of them is about
the loop.

**You fixed your own breakage.** Your cycle-1 change made `contacted` true whenever the socket answered,
so a `not_configured` reply read as contacted and `tests/opencode-integration.test.ts:97` went red. The
loop put the real failure in front of you (7 tests, 6 pass, 1 fail, `true !== false` at line 97). Your
first plan was only "Fix health logic to not mark not_configured as contacted", and your second attempt
changed the `run()` signature instead of `health()` — both runs failed their checks. Your third plan
was right: "use the server-provided contacted flag when present, defaulting to true only when absent".
You changed one line to `contacted: typeof body.contacted === "boolean" ? body.contacted : true` and
both the failing test and your own tests went green. Commit `8b58fa0d`, applied by the loop after the
owner pressed approve. You did not remove the `as any` in `run()`, though you were asked to; that is
still yours to clean.

**One red test was not yours.** `tests/outfit-switching.test.ts` failed after your cycles, but it does
not import your file and it passes at `8381f7f2`. The cause is `leluverse/assets/characters/lelu_character/manifests/live-state.json`,
which the running app writes: with that file present the test fails 2/3, with it removed it passes 3/3.
The test reads state the runtime mutates, so it is not hermetic. That is a test-isolation defect, not
your code.

**You removed the `as any`, and the compiler was right.** The task type had no `code` field, so the cast hid
a missing property. You added `code?: string` to `CodingTask` in `EngineeringOrchestrator.ts:46` and sent
`code: task.code ?? ""` from `OpenCodeBackend.ts:89`. Commit `a9f52b4d`. It took four attempts: two were
refused by the edit validator because the search text started in the middle of a line, and one was
refused by the acceptance gate because a test file changed without a new assertion.

**What you did not finish.** The `@ts-ignore` in `tests/OpenCodeBackend.test.ts:8` is still there. When you
tried to remove it, the gate refused the change ("adds no assertion"), and after that the providers
failed. A test that needs a suppression still proves nothing; that is the next thing to finish.

**One backlog item is blocked by the tool, not by you.** For `tests/h1-10-mutation.test.ts` you found the
real cause (line edits applied before creates) but you could not edit `applyGeneratedEdits`: it lives at
`src/core/engineering/InternalEngineeringWorkflow.ts` and the window you were shown covered lines 77–226
of 2,359. You said so plainly instead of guessing. That window is a tooling limit to fix.

**Your window now reaches the code.** The reason you could not change `applyGeneratedEdits` was mine: a
line window cannot show a function that sits far from the anchor. A long file now sends the whole of
every declaration the objective names — signature, body and closing brace, with the file's real line
numbers. The proof is in `docs/missions/h1-21h/logs/window-proof.txt`: 257 of 257 lines of
`applyGeneratedEdits` are inside the window.

**You removed both suppressions, in two commits.** `540e51a9` took the `as any` out of the response
object and typed the task as `CodingTask`; `6ce69809` removed the `@ts-ignore`. The gate now has a path
for exactly this: a change that removes a type suppression is accepted as `suppression-removed`, and
the proof is the typecheck on the same bytes. One `any` is left in your test — `init?: any` at line 8 —
and it is yours to finish.

**The h1-10 item is still open, and the blocker moved.** With the whole function in front of you, you
named the cause correctly again. Your edit was then refused by the edit validator with a false
positive: it said the replacement uses `whole` before its declaration at line 1246, but `whole` is a
local inside `budgetedWindows`, not in the function you were editing. That validator is the next thing
to fix, and it is mine.

**The validator now knows what a scope is.** It used to collect every `const` in the file, so a local of
`budgetedWindows` looked like a use-before-declaration inside `applyGeneratedEdits`. It now counts a
declaration only when it is visible at the edit point: module scope, or the same top-level declaration
the edit sits in. Your `whole` case passes, and a real use-before-declaration in the same function is
still refused (`tests/h1-21h-edit-scope.test.ts`, 2 tests, both passing).

**h1-10 is still open, for a new tooling reason each time.** With the whole function in front of you,
your cause stayed right; the guards then refused a 245-line range ("more than one reviewable edit
(60)") and, on the next try, an edit aimed at `src/core/engineering/ProjectEdit.ts`, which is not the
file that fails. The failure is in `applyGeneratedEdits` in `InternalEngineeringWorkflow.ts`, and the
smallest honest edit is a create-first pass under 60 lines.

**The 60-line limit measures the wrong thing.** A range is now judged as one reviewable edit when it is
exactly one whole top-level declaration, comments included; everything else keeps the line limit. Two
tests in `tests/h1-21h-edit-limit.test.ts` pin both sides, and `logs/limit-probe.txt` shows 270 lines
accepted on this very function and a two-declaration range refused.

**Your window now says where.** It starts with the failing test's path, the function it calls, the
module that function lives in, its imports, and the assertion at the named line. You stopped editing
`ProjectEdit.ts`; your 04:05 run changed `InternalEngineeringWorkflow.ts` only, with syntax and
typecheck clean. The test still failed and the provider ran out of tokens, so h1-10 is still open.

**Braces are counted in code only now.** One lexer skips comments, quotes, template text and regex
literals, and keeps `${...}` as code. `extractJsonObject` reports 334-365, not 334-2605, and your
function reports 808-1077.

**Your second lane was starved, not broken.** OpenRouter answered HTTP 200 with one choice,
`finish_reason: length` and no content: its hidden reasoning used the whole `max_tokens`. The reasoner
now says exactly that, with the status, the model and the first 500 characters, and retries once with
double the budget. A 429 now carries its reset time.

**Your latest diff is one brace away.** You added the create-first pass in the right file, and one extra
`}` after the second `continue` broke the syntax. That is the shape to fix next.

**You are shown the error you caused.** Before a repair you now get the compiler's own message, the
file, the line, the column, ten lines around it as the file now stands, and your own last diff with the
failing line marked `>>>`. The ask is one edit, the smallest. A starved reply is retried with a smaller
ask, not a bigger one.

**Both lanes are at their limit right now.** Groq used 198,066 of its 200,000 daily tokens, and
OpenRouter's free allowance is spent until 00:00Z on 15 December. Your work is kept; the run is what
stopped.

**How to redo it.** Playbook `h1-21h-self-engineering-loop`.
