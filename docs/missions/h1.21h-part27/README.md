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

## Third-window live proof result

- Vite rebuilt on head `622ebc1` at 2026-12-19T01:02:44Z (`logs/part27-vite.log`).
- Probes (one call each, 01:02Z): OpenRouter HTTP 200 `"Hello!"` (985 ms); Groq `openai/gpt-120b` HTTP 200 `"Hello!"` (221 ms). Raw bodies and summary: `logs/part27-probe-openrouter-raw.txt`, `logs/part27-probe-groq-raw.txt`, `logs/part27-probe-summary.txt`.
- Page opened at `/self-engineering`, task field cleared, `Hand her the goal` pressed once.
- Run `internal-mxtprc27-juixy5` reached **awaiting your approval** on `plugins/integration/opencode.ts` with a real 304-byte diff (Groq `qwen/qwen3.8-27b`), task field empty. Screenshot: `w3-before-approve.png`. `Approve and apply 1 file(s)` was pressed once with no reload. Result: `Applied 1 file(s) and committed 67b722c4` (`67b722c467525880b0842b9260bbc8e6867a9ee5`).
- The loop auto-started run `internal-mxtpv1ay-pi1op0` by itself: Vite log `auto cycle triggered at 2026-12-19T01:06:24.702Z after commit 67b722c4...; task field empty, no button pressed`; run record `trigger.kind: "auto-after-commit"`, `taskFieldEmpty: true`, `pressed: false`. It failed its checks (`error: "checks failed: syntax, syntax, syntax, test, typecheck"`; Groq `qwen/qwen3.8-27b` produced syntax errors in `chatExpand.ts` and a broken export in `GenesisChat.tsx`), so it did not reach awaiting approval.
- Second manual run `internal-mxtq0ggg-9w3at2` (same page, no reload) failed with `error: "checks failed: test, test, test"` (OpenRouter `nvidia/nemotron-3-ultra-550b-a55b:free`, 2 revisions). Screenshot of the final failed page with the empty task field: `w3-second-run-failed.png`.
- Outcome: the fix is verified by focused tests and typecheck, and approval + auto-start worked again (`67b722c4`), but **no clean auto-started awaiting-approval screenshot was obtained**. The live proof is blocked by model edit quality (syntax and test failures in the generated edits), not by provider rate limits: both providers answered probes and produced real edits in this window. The page was never reloaded.
- Run records: `logs/internal-mxtprc27-juixy5.json`, `logs/internal-mxtpv1ay-pi1op0.json`, `logs/internal-mxtq0ggg-9w3at2.json`.
