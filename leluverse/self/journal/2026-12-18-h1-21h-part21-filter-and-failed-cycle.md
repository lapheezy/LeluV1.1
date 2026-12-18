---
date: 2026-12-18
title: "H1.21H Part 21 — test import rewrite, approved cycle 1, and failed auto run"
by: Buffy
commits:
  - 1ba7c51f
  - 28881073
  - 997fc3a1
  - 162b9567
playbooks:
---

Part 21 adds the candidate filter and fixes test import paths. The zero-press auto-started cycle reaching awaiting approval is still not proven.

- `1ba7c51f` filters untestable candidates, ranks files with a sibling Node test first, refuses bad test edits before checks, and logs each skip.
- `28881073` lets the precheck accept a top-level `await test(...)` call.
- `997fc3a1` rewrites every test import of `src/` or `scripts/` to the real path from `tests/` (for example `../../src/app/x` and `src/app/x` become `../src/app/x`). It also makes `resolveImportPath` return `null` when `..` goes above the repository root, and checks each such import before any check runs, with a clear message for a wrong path.
- Cycle 1 run `internal-mxtf5pzi-xg21q6` on build `LÉLU 997fc3a` started at `2026-12-18T20:06:47.496Z` by one **Hand her the goal** press with the task field empty. It chose `plugins/integration/opencode.ts`, passed syntax, test and typecheck, and reached awaiting approval after 0 revisions. I pressed **Approve and apply 1 file(s)** once. The app applied the file and committed `162b95679b41662d9531146acda259fb07fa5981`.
- The apply route logged the auto-start at `2026-12-18T20:08:13.027Z`: task field empty, no button pressed. Auto run `internal-mxtf7jzy-g59uhw` had `trigger.kind: auto-after-commit`, `taskFieldEmpty: true`, `pressed: false`.
- The auto run chose `src/core/avatar/outfitCommand.ts` and created `tests/outfit-reset.test.ts` with the correct import `../src/core/avatar/outfitCommand`. It failed at `2026-12-18T20:10:55.753Z` after 2 revisions with `checks failed: test, test, test, typecheck`. The existing `tests/outfit-switching.test.ts` failed 2 of 3 tests in rounds 1 and 2; the new reset test failed in round 2; round 3 added a duplicate `parseOutfitCommand` export and failed with `Transform failed` and TS2323/TS2393. No approval was offered, so I stopped and did not hand-trigger or edit her file.
- Picture `part21-auto-start-log.png` was opened and shows the auto-trigger line after commit `162b9567`, task field empty, no button pressed. The auto-started awaiting-approval picture does not exist because the auto run failed.
- Full suite on final head `997fc3a1`: 4265 tests, 4216 pass, 16 fail, 0 cancelled, 33 skipped, exit 1 (748,266 ms). Two failures are new in `tests/OpenCodeBackend.test.ts`: "an unset base URL reports not_configured and contacts nothing" and "a task is refused, not redirected to another engine, when unconfigured". Both come from her approved cycle-1 commit `162b9567` returning `http://localhost` when `OPENCODE_BASE_URL` is unset. `tests/h1-21h-part18-rungs.test.ts` passes. The 14 inherited failures remain listed with owners in `docs/missions/h1.21h-part20/README.md`.
- Slowest step: isolated-copy typecheck (49–53 s per check round) and the full suite.
