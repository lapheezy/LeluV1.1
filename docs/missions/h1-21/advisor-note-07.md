# Advisor note 07 — the plan validator, and a listing that hid a real file

Date: 2026-12-05/06
By: Freebuff (advisor)
Scope: infrastructure only. No objective selected, no plan written, no
implementation line written by me.

## 1. A rejected plan ended the stage instead of being revised

`decompose()` returned on the first reply whose steps failed validation, so the
repair budget that exists for exactly this case was never spent, and the raw
reply was thrown away. The refusal said "no acceptance criterion" six times and
nothing she could act on. Now the reply is kept in the refusal trail and the
loop continues.

## 2. The acceptance criterion was refused for its spelling

Her steps carried the criterion under `acceptance`, and later under
`verification` with `done: ""`. Both were refused. The parser now reads the
common aliases, and an empty `done` falls back to `verification`. A step with no
checkable statement under any name is still refused — the requirement was never
relaxed, only the key it arrives under.

## 3. A directive that names a file could not target it

Symbol resolution only searched `src/`, so `tests/development-journal.test.ts` —
the file the mission named — could never become a target and could not even be
inspected for a search/replace edit. A real path in the directive is now used as
written.

## 4. A real file outside the filtered listing was "not chosen"

A run resolved the existing test file, then failed with `inspected=0` before
reading anything, because the path was not in the filtered listing. The copy is
asked for each requested path directly; a path that is not there is still
refused. This is what finally let her read and edit the test she was assigned.

## 5. A failed run lost its own error

`scripts/h1-21/cycle.ts` stored `failure` but not `error`, so the workflow's
catch path produced a run record that looked like "nothing to do" rather than a
crash. The error text is recorded now.

## What this bought

With these repairs and her own unchanged plan, she landed four verified steps
across the two cycles she was given: `StudyAgentRouter.ts`, `SandboxFS.ts` +
its test, and the durability test's temporary-provider setup. She still failed
`plugins/labEngine.ts` (twice) and her post-write assertion step (wrong file,
syntax error), and those are recorded as her failures.
