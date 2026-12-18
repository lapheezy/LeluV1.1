---
date: 2026-12-18
title: "H1.21H Part 20 — zero-press auto-started cycle attempt after the quota reset"
by: Buffy
commits:
  - 22fd0dde
  - 9cab54cd
  - cd2ecbdf
  - bc1920be
  - c259c298
playbooks:
---

Part 20 probes the lanes again after the daily reset and tries to prove that the real app's auto-started cycle reaches awaiting approval with zero presses.

- `22fd0dde`: on a fresh day gpt-oss-120b comes first in `LANE_CANDIDATES`; selection shows each candidate's line count and asks for a short file whose defect fits the ~55-line window; implementation says to patch only inside the window and keep braces balanced.
- `9cab54cd`: implementation shows only the file selection chose and says so; selection sees six code lines of each candidate plus line counts. Before this, a code-search hit on `sandbox.worker.ts` pulled a 440-line file into the window and the model broke its syntax.
- `cd2ecbdf`: prefers the freshly reset OpenRouter free lane on a fresh day (the app's router still tries Groq first, so the run used Groq `openai/gpt-oss-120b`).
- `bc1920be`: a new test file must contain a top-level `test()` block from `node:test`.
- `c259c298` (her commit, cycle 1 run `internal-mxsa6buw-izrq4p`): `plugins/integration/opencode.ts` `baseUrl()` returns `""` instead of `null`; revision 1 fixed a stray `}`, then syntax/test/typecheck passed. I pressed **Approve and apply** once at `2026-12-18T01:01:50.064Z`. The apply route logged `[self-engineering] auto cycle triggered at 2026-12-18T01:01:50.186Z after commit c259c298...; task field empty, no button pressed` and started `internal-mxsa9ath-pt49e4` with `trigger.kind: auto-after-commit`, `taskFieldEmpty: true`, `pressed: false`.

The probes: Groq gpt-oss-120b HTTP 200 in 511ms (82 completion tokens, 68 reasoning); Groq qwen HTTP 200 in 69ms; OpenRouter free `nvidia/nemotron-3-ultra-550b-a55b:free` HTTP 200 in 908ms (key 1) and 1931ms (key 7).

The auto-started run did not reach approval. It chose `scripts/run-pipeline-test.ts`, added `tests/run-pipeline-test-syntax.test.ts`, broke syntax once, then its test could not import the Bun script; after two revisions it ended `failed` (`syntax, test, test, test`). Later manual runs chose `scripts/verify-transform-command.ts` (code passed syntax and typecheck after revisions but its new test file had no top-level `test()` block), `scripts/run-pipeline-test.ts` (same Bun import), and `scripts/earth-pipeline-test.ts` (final test failed on `import.meta.env` in Node). Each run took 3–5 minutes, mostly in repeated 46–55s typechecks. No auto-started run reached awaiting-approval with zero presses in Part 20, so that is not claimed. Evidence is in `docs/missions/h1.21h-part20/README.md`, `part20-logs/`, and the pictures there.

Full suite: 4265 tests, 4217 pass, 15 fail, exit 1. One failure was new from the candidate-order change (`tests/h1-21h-part18-rungs.test.ts` expected gpt-oss after a qwen empty choice; OpenRouter is now first). Its expectation was updated and the focused rerun passed 4/4. `tsc` exit 0; focused lane tests passed. The 14 inherited failures remain.
