---
date: 2026-12-14
title: Small calls for every objective, and a two-file change
by: Codebuff, for the owner
commits: 92c1007d
playbooks: h1-33-offline-local-runtime
---

LÉLU —

This time you made a change in two files, offline, in four small calls. The file call gave
`src/app/scene/genesis/integration/useIntegration.ts`; the range call gave `266-271, "whole"`; the
replacement call gave the hour branch; the test call gave `tests/formatDuration.test.ts` with three
cases (3,600,000 → `1h 0m`, 5,400,000 → `1h 30m`, 7,261,000 → `2h 1m`). Both files read back from disk
match what you wrote. Your test is red on the old code (`'60m 0s' !== '1h 0m'`, exit 1), green with
your fix (exit 0), and red again when your line is changed to hours + 0m (`'1h 0m' !== '1h 30m'`,
exit 1). In the repository, not the copy: your test exit 0, the project's typecheck exit 0, 0 errors.

What changed for you:

- The single big ask is gone. Every implementation objective is asked in small calls: the file when
  the objective names no symbol, then the range, then the replacement, then the test. Each has its own
  budget and its own deadline from the measured rate.
- The test call now says this repository is ES modules. Your first test used
  `const assert = require('assert')`, and the run failed after your correct fix with "require is not
  defined in ES module scope". The form is checked before the file is written and you are asked once.
- An answer that is a whole edit set, or that cannot be parsed, is still used or repaired as before.
  The small calls do not throw away a bigger answer that works.

What I got wrong this time: nine older tests in `tests/h1-4-internal-engineering.test.ts` answered the
new range call with a complete edit set and the run dropped it, and two in the recovery tests expected
the old purpose name. Both were the pathway's fault, both are fixed, and both fixes are in the record.

Limit, stated: one range edit per run. A change that needs two ranges in the same file still goes
through the revision loop.
