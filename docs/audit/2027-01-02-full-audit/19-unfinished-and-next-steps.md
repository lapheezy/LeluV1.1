# 19 Not completed — what, why, next steps, what Heru must decide

| # | Not completed | Why | Next step | Who decides |
|---|---|---|---|---|
| 1 | Real iPhone 16e run (boot < 4 s, lag, fps, memory, live recovery event, real context loss) | This VM has no phone and no Safari/WebKit; cloud Chromium software GL only | Open the deployed app on the iPhone 16e and re-run `scripts/proof/boot-and-crash.mjs` / read `__leluCrashSense()` | Heru runs it; no decision needed |
| 2 | Full unit suite after this commit | 14 min run; earlier record had 4 failures needing `.lelu-engineering/shared/venv/bin/python` | Create `.lelu-engineering/shared/venv` (install its requirements), then `bun run test` | Heru / owner sets up venv |
| 3 | Full-proof workflow re-run | Last run 53232407471 failed 5 jobs (webkit-1/3/4/5, speed-and-crash); logs not readable here | Re-dispatch `full-proof.yml` on main after merge and read job logs; fix failing shards | Next pass |
| 4 | Push every control on every screen | Time: local sweep pressed up to 5 safe controls per screen on 69 screens (0 failures) | Run `full-proof.yml` ui-sweep shards (press every control) or extend local sweep | Next pass |
| 5 | 161 API route literals each called | Time; UI/tools touched them but not one-by-one | Build a route call sheet with the server running, assert status codes | Next pass |
| 6 | 16 removed unmerged branches | Unverified stale work; keeping them breaks "keep 3 branches" | Tip SHAs are in `REMOVED_BRANCHES.tsv`; restore with `git push origin <sha>:refs/heads/<name>` if wanted | **Heru decides** if any must return |
| 7 | ~~Default branch changed to `main`~~ — **done** (verified on GitHub) | Needed to delete old default `claude/open-session-rbwmdw` | None | Heru only needs to know main is now default |
| 8 | Duplicate pictures (426 files, 369.6 MB) not deleted | Tracked art; deleting could break references | Reference-check basenames, then delete one copy per hash group and run tests | **Heru decides** |
| 9 | Root junk files (`.g_build`, `.g_lint`, `.g_test`, `.g_tsc`, `.ours`, `.theirs`, `.inspect.mjs`, `pw-probe.mjs`, `phase2-…diff`, `cleanup-probe-rows.sql`, `deno.*`, `skills-lock.json`, `sst-env.d.ts`, `world-lab.html`, notebook) | Tracked leftovers; need reference check | Remove in a small PR after grep check | **Heru decides** |
| 10 | Supabase live memory tables (`memory_items`, `memory_tombstones`, `erase_memory`) | Sandbox has no DNS to Supabase; no Supabase app connection | In Supabase dashboard run count/RLS queries on the two tables | Heru / owner checks |
| 11 | GitHub repo size 7.4 GiB | History is never rewritten and force-push is banned | Leave history; if size is a problem, Heru must approve a history rewrite or new clean repo | **Heru decides** |
| 12 | 6 other workflows not run (android-apk, ci, contabo-*, deploy-pages, forge) | Out of local reach/time | Run on GitHub when needed | Next pass |
| 13 | Dead dependency per-package check | Not done | Optional dependency-cruiser/knip run | Next pass |

## Completed and proven
- Tool fault settled (harness bug fixed, re-run: 287 registered, 254 executors, 94 worked, 160 refused with reason, 0 unreachable/hung).
- Crash sense: all 6 signs live-proven after fixing graphics context-loss sensing; recovery unit-proven.
- UI: 69 palette entries + home controls + 33 layouts on 390x844, 0 failures; 79 pictures.
- Tests: 96 + 13 + 64 pass in this pass; typecheck/build pass.
- Reports committed (`cdbbb5ca`) and pushed before cleanup; merged into main by PR #18 (`d9b95ff2`); default branch set to `main`; 157 branches deleted, 4 refs left (main + 3 live missions); disk freed 1,145 MB (see `01b-space-freed.txt`).
