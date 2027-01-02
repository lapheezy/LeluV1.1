# 06 Tests

- `tests/`: **570** files, **566** test files (`*.test.ts` / `*.test.tsx`).
- Command: `tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 $(ls tests/*.test.ts tests/*.test.tsx | grep -v autonomy-end-to-end)`.
- Interpreter: `.lelu-engineering/shared/venv` was created (shared with the earlier pass) and placed first in `PATH`; `LD_LIBRARY_PATH=/tmp/lelu-browser-libs/root/usr/lib/x86_64-linux-gnu` from `scripts/setup-browser-libs.sh` was set. The focused product tests `p7-product-workflow` + `p8-second-product` passed **7/7** with it.

## Runs on merged `main` (02e4c5a1)
| Run | Result |
|---|---|
| Earlier record (`docs/missions/speed/final-test-summary.txt`, before this pass) | 5,063 tests, 5,026 pass, 4 fail, 33 skipped, 858 s. The 4 failures needed the venv Python. |
| This pass, full suite **before** the two real fixes (raw log `/tmp/fulltest.log`) | **5,095 tests, 5,062 pass, 2 fail, 31 skipped, 855 s, exit 1** |
| This pass, `tests/self-change-awareness.test.ts` after fixes | **6 pass, 0 fail** |
| This pass, full suite **after** the fixes (raw log `/tmp/fulltest2.log`) | **5,095 tests, 5,064 pass, 0 fail, 31 skipped, 949 s, exit 0** |

## The 2 real failures and their causes (no test or report edited to pass)
Both were in `tests/self-change-awareness.test.ts`, which checks the journal and every playbook:
1. **`journal/2026-12-30-no-birth-chart-but-yours-to-enter.md` names missing playbook `operational-ux`.** The playbook existed only on pruned branch `claude/awesome-archimedes-pajwz8` (commit `9e1982ec`), while its journal entry was already on main. Cause: lost work from the branch prune. Fix: restored `leluverse/self/playbooks/operational-ux.json`, `scripts/verify-operational-ux.mjs` and `scripts/measure-cold-start.mjs` from `9e1982ec`; the branch itself was not restored.
2. **`full-proof` playbook step kind `"node"` is not a runnable step kind.** `plugins/selfJournalApi.ts` runs kinds `blender | python | tsx | meshy | meshy-wait | tool | note`, so the two proof steps could not be run by the playbook runner. Fix: `leluverse/self/playbooks/full-proof.json` steps now use `"kind": "tsx"` (runs the same `.mjs` scripts via `npx tsx`); `tests/self-change-awareness.test.ts` then passed 6/6.

## Skipped (31)
Named in the log by the tests that need external tools not present in this sandbox, e.g. `opa` (2), `gitleaks` (2); the rest are skipped the same way with their reason text. None failed. `tests/autonomy-end-to-end.test.ts` is excluded by the test command because it needs a live model.

## Verdict
- **Full suite on main passes: 5,095 tests, 5,064 pass, 0 fail, 31 skipped (real skipped with reasons), exit 0.**
- Typecheck + build after the changes: `bun run build` exit 0 (tsc -b + vite build).
- **Not run:** `tests/autonomy-end-to-end.test.ts` (needs a real model key), real-device Safari/iPhone tests.
