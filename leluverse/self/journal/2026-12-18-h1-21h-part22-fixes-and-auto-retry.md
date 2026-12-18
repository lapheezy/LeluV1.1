---
date: 2026-12-18
title: "H1.21H Part 22 — OpenCode fix, covering-test check, duplicate precheck, and auto retry"
by: Buffy
commits:
  - a61bd798
  - 3b279fa0
  - 8698cd83
playbooks:
---

Part 22 fixes the regression from Part 21's cycle 1 and retries the auto-started cycle. The auto-started run still did not reach awaiting approval.

- `a61bd798`: `plugins/integration/opencode.ts` `baseUrl()` returns `""` again when `OPENCODE_BASE_URL` is unset, so health reports `not_configured` and contacts nothing. Her Part 21 change to `"http://localhost"` was wrong because the adapter contract says an unset URL must never substitute the local engine. `tests/opencode-integration.test.ts` passes 7/7 without changing its expectations.
- `3b279fa0`: the approving check now reads every runnable test file in the copy and runs every existing test that covers a changed module or imports it directly, so a green check means related tests still pass. Revision prompts now get raw failing test, syntax and typecheck output (up to 7,000 chars). The precheck rejects a changed file that adds a duplicate function or duplicate exported declaration before checks run. Focused workflow tests pass 14/14; `tsc -b --force` exits 0.
- Cycle 1 attempt 1 (`internal-mxtg5yq1-ggn890`) failed after 2 revisions on `scripts/measure-behaviour.ts`: its new test `tests/measure-behaviour-no-arg.test.ts` expected exit 0 and a usage line, but the script exited non-zero.
- Cycle 1 attempt 2 (`internal-mxtgdwbx-xuss9c`) reached awaiting approval after 1 revision on `src/app/scene/genesis/chat/chatExpand.ts` and `tests/chatExpand.test.ts`. I pressed Approve and apply once at about `2026-12-18T20:44:12Z`; the app committed `8698cd83`.
- The app auto-started `internal-mxtghwtr-khzg5c` at `2026-12-18T20:44:15.824Z` with the task field empty, no button pressed (`trigger.kind: auto-after-commit, pressed: false, taskFieldEmpty: true`). It failed after 2 revisions on `src/core/asre/character/shape.ts`: syntax and typecheck failed in all rounds with `shape.ts:130:1: '}' expected` (TS1005), and the related-test run (35 files) did not pass. No approval was offered; I stopped and did not hand-trigger.
- Picture `part22-auto-run-failed.png` was opened; it shows the failed state with the task field empty.
- Full suite on final head `3b279fa0`: 4265 tests, 4218 pass, 14 fail, 0 cancelled, 33 skipped, exit 1. The two OpenCodeBackend failures are gone; the 14 inherited failures remain (credential-exposure; foundry-m25c; foundry; genesis-interface x2; mission11-integration x2; neural-multiverse; self-change-awareness x2; streaming-persistence x3; supabase-config).. The 14 inherited failures remain listed with owners in `docs/missions/h1.21h-part20/README.md`.
- Slowest step: the full suite (and isolated-copy typecheck, about 49–53 s per check round).
