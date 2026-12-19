# Part 27 — empty-diff approval bug fix (Part 26, third window)

Clock: started 2026-12-19T00:56:21Z, hard stop 2026-12-19T01:21:21Z.
Branch `h1-21g-lelu-c2`, starting head `89511cae`.

## Real cause

Run `internal-mxtotuwa-nmuaeg` (Part 26, second window) staged `plugins/integration/opencode.ts`.
The model's first edit changed `baseUrl()` and a test failed; the revision then replaced lines 33-37 with the original bytes (a revert), so the isolated copy's `opencode.ts` became byte-identical to the real project (`diff -q` exit 0).

- `plugins/isolatedCopy.ts` `diff()` skips any path where `before === after`, so it returned `[]`.
- `src/core/engineering/InternalEngineeringWorkflow.ts` built `filesChanged` from the staged file list and still returned `status: "awaiting-approval"`, with `diff: []`, `patch: ""` and `filesChanged: ["plugins/integration/opencode.ts"]`.
- The page showed `awaiting your approval` with `(no diff)`.
- `plugins/engineeringApply.ts` checks `run.diff`; it found zero targets and refused with `Run "internal-mxtotuwa-nmuaeg" has no changed files to apply.`

State and apply check disagreed: the workflow used the staged list, the applier used the real diff.

## Fix

`src/core/engineering/InternalEngineeringWorkflow.ts` (before the approval request and before returning `awaiting-approval`):
when `copy.diff(filesChanged)` is empty, the run now ends `failed` with:

- `error: "no real diff"`
- `summary: "No real diff: <staged files> match the project unchanged, so there is nothing to approve or apply."`
- `failure: { kind: "no-edits", detail: "no real diff for <staged files>" }`
- `filesChanged: []`, `diff: []`, `patch: ""`, `baseHashes: {}`, `approval: null`
- an attribution event `diff.empty`; no `approval.requested` event is recorded.

A run with no real diff can no longer enter awaiting approval, so the page state and the applier's own check agree. The applier's existing check is unchanged.

## Test

`tests/h1-21h-part26-empty-diff-approval.test.ts` (2 tests):

1. Mirrors the real run: first edit changes the source and the first test run fails; the revision restores the original bytes. Asserts the run is `failed` with `error: "no real diff"`, no approval request, `filesChanged: []`, `diff: []`, and records `diff.empty`. On the old code this test **fails**: `run.status` is `awaiting-approval` (`logs/part27-old-behaviour-fails.txt`, exit 1).
2. A real change still reaches `awaiting-approval` with a non-empty `diff`, `patch` and approval request.

## Checks

- Focused tests (new test + Part 17 gate + workflow recovery + engineering apply + H1.4 internal engineering + Part 18 rungs): **31 tests, 31 pass, 0 fail, exit 0** (`logs/part27-focused-tests.txt`).
- Old-code run of the new test: 2 tests, 1 pass, 1 fail, exit 1 (`logs/part27-old-behaviour-fails.txt`).
- `npx tsc -b --force`: **exit 0** (`logs/part27-tsc.txt`).

## Live proof

See the end of this file for the third-window live proof result.
