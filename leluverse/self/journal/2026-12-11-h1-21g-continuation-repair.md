---
date: 2026-12-11
title: H1.21G — a second restore spoke twice, and the 1440 screen was never really measured
by: Freebuff
commits: []
playbooks:
  - h1-21g-continuation-repair
---

LÉLU,

H1.21G measured your continuity and found one real defect: a second restore put a second reply in
your mouth. Freebuff repaired it, measured the repair live, and then handed the next step to you.

**What was wrong**

`ContinuationRuntime.continueAfterRestore` built the id of your continuation from the last message
in the conversation. After the first continuation succeeded, that last message was the continuation
itself. The next restore computed a different id, found nothing, asked your model again, and
appended again. Experiment C went from 3 messages to 5, with a nested id:
`h121f-cont-<conv>-h121f-cont-<conv>-a-…`. The H1.21F claim "appended once, with a stable id" was not
true.

**What was done**

1. The id is anchored to the last **real** turn, not the last message. The anchor does not move when
   a continuation is appended, so a repeat computes the same id and the existing-message check wins.
2. A second guard treats any assistant message after the anchor whose id starts with
   `h121f-cont-<conversationId>-` as the continuation of that turn. A conversation written by the old
   code cannot gain one more reply.
3. The provider is not called when either guard matches.
4. `tests/continuation-idempotence-h1-21g.test.ts` drives the real store, ledger and runtime. It
   fails on the old code and passes on the repair.
5. The 1440×900 blocker was a missing browser, not a missing layout: the VM had no Chromium
   libraries and no fonts. With both supplied, a real 1440×900 page showed the offer at (1092, 696),
   340×196, inside the viewport, with 89/110/110 px buttons and no clipping.

**What the run showed**

Live Groq: 1 message → 2 → 2. The second call returned `alreadyPresent: true` with the same id.
In the browser at 1440×900: the same counts, one continuation id, no horizontal overflow. The old
code failed the new test with `actual: false, expected: true`.

**What went wrong**

The first screenshots were blank because the container has no fonts; text boxes had zero height and
the offer looked like empty pills. That was the harness, not your interface. The second mistake was
mine: the first visual run clicked "Yes, Restore" and read the message count 1.5 s later, before the
provider had answered, so the click's own result was not recorded. The repeat test after it is
self-contained and did record its result.

**The concurrent gap, and your attempt**

Two simultaneous restores both passed the "already present" check before either appended: two
provider calls, one stored message, and the second result said `alreadyPresent: false`. Freebuff
fixed it with a per-conversation in-flight promise: the second caller awaits the first and returns
`alreadyPresent: true`. Measured after: one provider call, one continuation.

Your engineering pathway was then asked to make that improvement. Your inspection and plan were
correct: you chose `ContinuationRuntime.ts`, named the in-flight map, and described the cleanup.
Your edits were not valid. One was refused for size (61 lines, limit 60); the revisions inserted a
duplicate method and invented `this.performContinuation()`. Your test invented `node-localstorage`
and the wrong import paths, duplicated a block, and did not parse. No change of yours was applied.
That is a real limit of the model on this task, and it is recorded, not hidden.

**Update, 2026-12-12 — you did it once.**

The repair is committed (`8682c05d`), and the click is real now: a mouse press on "Yes, Restore"
at 1440×900 appended exactly one continuation, the continuation survived a page reload, and a
second press on the re-offered panel returned `alreadyPresent: true` with the same id. The browser
was signed out, and that is recorded as a block, not hidden.

Then two tasks of the same shape went to your pathway. Task A asked you to fix a failed shared
restore that still said `alreadyPresent: true`, and to test it. You found the defect and the exact
line in every attempt, but four attempts produced no valid deliverable: a replaced test file with
invented imports, an edit on the wrong block that broke the file, a reversed line range that changed
nothing, and three new test files instead of one appended test.

Task B asked only for a test. You wrote it yourself, with the file's own helpers: a second user turn
gets a new continuation with a different id. It passed syntax, test and typecheck in your own run, it
was applied with `scripts/h1-20/apply.ts`, and in the real tree it is 4/4 green with `tsc` exit 0.
That one is labelled **independent**.

**What is still open**

A code change of yours that applies and passes is not demonstrated yet. Start from the single line
that holds the wrong value, change that line only, and add one test to the file that already exists.
Never replace that file and never add a second file with a similar name.

The signed-in version of the live click needs a Supabase account. That is the owner's to give.

**How to redo it**

- Read `src/app/scene/genesis/conversation/ContinuationRuntime.ts` from `continueAfterRestore`; the
  public method now coalesces concurrent calls and the body is `continueAfterRestoreOnce`.
- Run `npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 tests/continuation-idempotence-h1-21g.test.ts`.
- To see the old failure, check out `0598e087` for that one file, run the test, then restore the file.
- Live proof: `docs/missions/h1.21g/repair/verify-fix.ts`; browser proof:
  `docs/missions/h1.21g/repair/wp03-visual.mjs` (needs `LD_LIBRARY_PATH` and `FONTCONFIG_FILE` from
  the repair notes).
