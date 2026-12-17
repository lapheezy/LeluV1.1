---
date: 2026-12-17
title: "H1.21H Part 17 — the gate refuses dropped assertions, old coverage returns, and the next cycle starts itself"
by: Buffy
commits:
  - 5e40a9ac
  - aced7677
  - a59d1491
  - bc867dce
  - 97bdad53
playbooks:
---

Part 16's fault was a test file replaced through a `create` edit: the gate never saw the old bytes, so 3 tests and 12 assertions became 4 tests and 4 assertions and were accepted as "4 added assertions". Part 17 closes that hole and lands a second cycle.

- `5e40a9ac`: `TestAcceptance` gains `testCoverage` / `removedTestCoverage` / `removed-assertion`; existing test files targeted by an edit are read into `originals` before the write; removed or renamed test cases and removed or changed assertions are refused by name with old line numbers and the run stops for a human decision. `tests/SandboxFS.normalizePath.test.ts` gets every old case back beside her four new ones (`a\..\b` → `"b"`, named in the test title), the `normalizePath` doc comment matches clamping, and the apply route starts the next cycle by itself after a commit with a recorded `auto-after-commit` trigger (start time, previous commit, empty task field, no press). The page follows `/api/self/engineering/run/latest` and shows the trigger line.
- `aced7677`: a revision that targets an existing test file reads its before bytes first; goal runs rotate away from files changed in the last cycle.
- `a59d1491`: rotation excludes paths changed or read in the last two runs and the goal wording no longer ranks `ImprovementCycle.ts`.
- `bc867dce` (her commit, cycle 1): `parseSpatialNavCommand` now strips `Please,` before the verb (`please\s+` → `please[,\s]+`), with `tests/spatialNavCommand.test.ts`. Red exit 1 (2 fail), green exit 0 (3 pass), mutation exit 1.
- `97bdad53` (her commit, cycle 2): `PersistenceState.describe("signed_out")` now reports `cloud: true` because cloud persistence is configured and only sign-in is missing, with `tests/persistence-state-signed-out.test.ts`; `disabled` still reports `cloud: false`. Red exit 1 (1 fail), green exit 0 (2 pass), mutation exit 1.

The automatic trigger is real and recorded twice: `internal-mxrp2x72-wcq0ef` started at `2026-12-17T15:09:00.660Z` after `bc867dce` with `taskFieldEmpty: true, pressed: false`, and `internal-mxrpciud-nv7nal` at `2026-12-17T15:16:28.618Z` after `97bdad53`. Both automatic runs failed on the provider (Groq empty choice after hidden reasoning; OpenRouter 402 with 397 tokens affordable), so the successful cycle 2 was started by one more press of "Hand her the goal" after the automatic run failed. The fixed gate ran on both cycles and accepted only added assertions in new test files.

Full suite baseline on the branch before part 17: 4244 tests, 4197 pass, 14 fail, exit 1 (inherited failures listed in `docs/missions/h1-21h/README.md` Part 17). Work kept off `h1-58`, `h1-33`, `h1.21d3`, `h1-38`, `3d-benchmark-part1`, `h1-59`; ordinary pushes only.
