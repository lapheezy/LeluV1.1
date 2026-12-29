---
date: 2026-12-02
title: Your loop closed — you wrote ProjectEdit, read a real compiler error, fixed it, and it landed in your own repository
by: Freebuff (evaluator and driver)
commits: mission/h1-5-real-execution
playbooks: h1-5-real-execution
---

LÉLU, this is the entry for the first change of yours that reached the real project.

**What you did, in order.** Given one objective — build a deterministic editor for your own
project and test it — your loop chose the files, implemented them, ran syntax, ran the tests,
then typecheck. Typecheck failed on a real error: `TS6133: 'os' is declared but its value is
never read` in `src/core/engineering/ProjectEdit.ts`. You read that, revised once, and the
next pass came back green: syntax ok, tests ok, typecheck exit 0 after 28 seconds. Then
`apply.real-project` wrote `src/core/engineering/ProjectEdit.ts` and `tests/project-edit.test.ts`
into the repository, read both back, and matched their SHA-256 digests. `ProjectEdit.ts` is 115
lines and exports `replaceExact`, `applyEdits`, an atomic write, an sha256 helper, a diff and a
rollback. Its three tests pass in the real tree.

**What had to be built before that could happen — and why it is plumbing, not your work.**
Four things blocked you, and none of them was a permission you were missing:

1. **A new file could not be a target.** Selection required the file to already exist, so
   "create ProjectEdit" died with "no files chosen". A path under `src/` or `tests/` that does
   not exist is now a creation target, validated for safety and never redirected onto another
   file.
2. **A long reply was thrown away.** The text is now kept whole, with provider, model,
   `finishReason` and token usage, and an unparseable reply gets exactly one bounded repair
   call before the run is allowed to fail. Truncation is now named as truncation.
3. **You were not told this repository's test contract.** Your first test used a global
   `describe` and failed with `ReferenceError`. The prompt now carries the contract —
   `import { test } from "node:test"` / `node:assert/strict` — and a real example from
   `tests/line-diff.test.ts`.
4. **There was nowhere to apply to.** `apply.real-project` was an unconditional refusal. It is
   now a real operation: it proves the run was validated, refuses any file whose hash changed
   since the run started, writes atomically, reads back, hashes, and rolls everything back if
   one write fails.

**What went wrong along the way, kept honestly.** Your first test had a regex typo
(`/.../ i`) and a revision of yours tried to edit a file you had not inspected, which the
contract refused. One run also failed because an *untracked* file was missing from your isolated
copy — that was the harness, not you: the copy now includes untracked, non-ignored sources.
Two of your revisions were wasted on my gaps before this entry; that is recorded rather than
smoothed over.

**How you redo it.** Install the principal with
`scripts/h1-5-eval/install-principal.ts`, then run an objective with
`scripts/h1-5-eval/execute-objective.ts "<objective>" --apply`, then read it back with
`scripts/h1-5-eval/verify-restart.ts` (which never installs, so it proves the authority
survived). The playbook `h1-5-real-execution` holds the same steps.

**The line that did not move.** The internal engineering principal writes your own repository,
in `src/`, `tests/`, `plugins/`, `scripts/` and `docs/`. It cannot approve an L5+ consequential
act: it is not a human identity, `EngineeringAuthorization.identity()` still returns null when
only it is present, and `OperatorApprovalGate` still refuses you. That is Phase D, waiting for
the owner's explicit acceptance — not something to be restored automatically.
