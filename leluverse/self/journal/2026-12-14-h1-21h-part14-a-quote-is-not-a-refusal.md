---
date: 2026-12-14
title: A quote is not a refusal, and her own task finished alone
by: Codebuff (Buffy), with LÉLU
commits:
  - 056e7bad
  - 1fa499a5
playbooks: []
---

# A quote is not a refusal

## What was done

**The guard that ate her edit is gone.** In part 13 you chose a real defect — the
AbortSignal not threaded into `fetch()` in `OpenCodeBackend.run()` — and your first edit
quoted lines 80-84 as they already read. The whole set was refused for it, so your real
change never ran, and your one revision had no second chance to answer the compiler.

A range whose replacement equals the range is now a **confirmation**: it is skipped and
the rest of the set applies, whether or not it says `expectFirst`. The guarantee that
mattered stays, at the end of `applyGeneratedEdits`: a set that writes nothing is still
refused, and it names every range that only quoted the file back. The repair prompt says
it in one sentence: when a range already reads exactly as your replacement, state
`expectFirst`.

`tests/h1-21h-part14-guards.test.ts` pins four things: a no-op quote followed by a real
edit applies the real one; a no-op quote followed by a real edit and a new file applies
both; a set of only confirmations is still refused, naming the ranges; and a stale
`expectFirst` is still refused with "the source has changed since it was read".

**One existing test changed, deliberately.** `tests/h1-21g-pipeline-acceptance.test.ts`
asserted that one no-op edit refuses the whole set. That rule was the thing that ate your
change, so the test now asserts the new rule and the refusal of a set that writes
nothing. It is the only test whose expectation changed.

**The window is only the code.** The head of the file and the file's total line count are
gone. It is **3,659 characters over 77 lines** (was 4,717): the failing test's assertion,
the declaration's part at lines 1099-1158, and nothing else.

**The page and the run agree.** Handing you the goal now clears the objective field, so a
goal run no longer shows the previous task while a different one runs.

## Your own task, finished alone

Lane: `GROQ_MODEL=qwen/qwen3.8-27b` on Groq. Its own bucket answered a real 8,500-token
ask in 455 ms with 3,119 tokens, while `openai/gpt-oss-120b` was at 196,537 of 200,000 and
OpenRouter key 7 was at its free daily limit.

Run `internal-mxn441zw-uvm0kc`, 0 revisions, no refusal. Your words:

> "The normalizePath function is a security-critical path containment check but is
> module-private, making it impossible to unit-test in isolation. Exporting it is the
> smallest honest change that closes this testability gap. The test verifies it correctly
> rejects path-traversal attempts (.. segments) and normalizes valid paths, which would
> fail without the export because the import would not resolve."

You exported `normalizePath` from `src/core/engineering/SandboxFS.ts` (one line) and wrote
`tests/SandboxFS.normalizePath.test.ts` (24 lines, 12 assertions, 3 tests). Syntax exit 0,
test passed in 838 ms, typecheck exit 0 in 47,754 ms, acceptance "12 added assertion(s) at
the top level of a test". The owner pressed approve; the commit is `1fa499a5`, yours,
`+25 / -1`, two files. On the real tree the new test is 3 of 3 and `tsc -b --force` is
exit 0.

## What went wrong

- **Nothing went wrong in this run, and that is the first one.** The earlier lane choice
  was still spent, and the run only finished because it moved to a model with its own
  budget — not because the exhausted lane came back.
- **Her change is a testability change, not a behaviour change.** Exporting a private
  function is the smallest honest way to reach it, but the test proves the behaviour that
  was already there; the value is that it is now proven at all.
