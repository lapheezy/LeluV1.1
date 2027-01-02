# 06 Tests

- `tests/`: **570** files, **566** test files (`*.test.ts` / `*.test.tsx`), about 5,357 test cases by count.
- Test command: `tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 $(ls tests/*.test.ts tests/*.test.tsx | grep -v autonomy-end-to-end)`.

## Runs
| Run | Result |
|---|---|
| Earlier full suite, recorded in `docs/missions/speed/final-test-summary.txt` | **5,063 tests, 5,026 pass, 4 fail, 33 skipped, 858 s**. 4 failures need `.lelu-engineering/shared/venv/bin/python`, absent in this VM. |
| This pass, targeted (crash sense, self-awareness, tool availability/calling/discovery/schema, runtime readiness, performance): | **96 pass, 0 fail, 9.8 s** |
| This pass, `tests/crash-sense.test.ts` after graphics fix: | **13 pass, 0 fail** |
| This pass, architecture/render/supabase (`architecture-integrity`, `render-architecture`, `render-manager`, `no-duplicate-systems`, `supabase-config`): | **64 pass, 0 fail, 2.6 s** |

## Verdict
- **Used, passing:** unit suites above.
- **Broken by environment (not by code):** 4 tests needing the Python venv for `.lelu-engineering`; create `.lelu-engineering/shared/venv` and rerun.
- **Open:** full suite not re-run after the new commit (14 min run); earlier full record is from before the graphics fix. The 3 new changed paths are covered by the 13 + 64 tests above and by live browser proof.
