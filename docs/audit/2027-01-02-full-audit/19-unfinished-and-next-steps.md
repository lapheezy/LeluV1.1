# 19 Not completed — what, why, next steps, what Heru must decide

## Closed in the second pass (2027-01-02)
- **Backup refs:** all 16 pruned unmerged tips pinned as `refs/heads/backup/<name>`, verified on GitHub (16/16, exact SHAs; no commit object lost). See `20-backup-refs.md`.
- **Full test suite on main:** venv used; **5,095 tests, 5,064 pass, 0 fail, 31 skipped, exit 0**. Two real failures found and fixed at cause (missing `operational-ux` playbook+scripts restored from backup commit `9e1982ec`; `full-proof` playbook kind `node` → `tsx`). No test or report edited to pass. See `06-tests.md`.
- **Tool sweep re-run on fixed harness:** 287 registered, 254 executors, 93 worked, 161 refused with reason, **0 NOT REACHABLE, 0 HUNG** (`world.export` flipped worked→refused because the fresh page had no objects; clear reason). See `07`.
- **API routes:** all 161 called one by one, no session: 40 × 2xx, 95 × 4xx, 26 × 5xx; 19 of the 5xx need an owner session and were not called with one by rule; see `09`.
- **Workflows:** all 7 triggered; outcomes and causes in `12`.
- **Speed fault 11.9 s:** idle-gated palette mounts removed; palette made a static import; top-bar pill now paints with usable UI (first buttons 1.2 s, palette pill 5.12 s, usable 5.17 s local throttled; earlier cloud 2.6–3.9 s). See `18`.
- **Crash proof:** `boot-and-crash.mjs` now passes exit 0 with all 5 live crash checks; failing-server harness fix = 45 fetches (rule needs ≥60 % failed share) and service workers blocked in strain contexts (a worker answered `/api/**` and bypassed the forced 502; now 48 of last 70 calls failed → warned).

## Still open / remaining faults
| # | Not completed | Why | Next step | Who decides |
|---|---|---|---|---|
| 1 | Real iPhone 16e run (boot, lag, fps, memory, live recovery event, real context loss) | No phone and no Safari/WebKit in this VM; local Chromium software GL; `fps` null in headless | Run `scripts/proof/boot-and-crash.mjs` on the real iPhone / read `__leluCrashSense()` | Heru runs it; no decision |
| 2 | Cold usable UI **under 4 s on the harshest local profile** | Local CPU-4×/LTE run: usable median **5.17 s** (first buttons 1.21 s, palette pill 5.12 s, warm 1.14 s); 250 requests / 238 JS chunks (~1.9 MB uncompressed) before the composer; earlier cloud profile recorded 2.6–3.9 s | Cut startup chunk count or serve gzip/brotli + HTTP/2 from `server.ts`; re-measure with `boot-and-crash.mjs` | Next pass |
| 3 | UI sweep exhaustive press of **every** control on every screen | 69 safe screens pass (65 in parallel run + 5 re-run alone all PASS; 353 presses, 0 press-caused failures), but **2,441 controls were covered/unreachable** after a press changed the screen, 6 screens hit the 150 s cap, 15 quiet controls need judgment (e.g. Retry microphone / Try again) | Re-open the screen (fresh context) before each remaining control; raise per-screen cap; a person judges quiet ones | Next pass |
| 4 | CI workflow is red: `tests/e2e/mobile-chat.e2e.mjs` 11/132 checks failed locally | "a message sent from Home is shown" fails on iPhone SE/13/15 Pro Max/Galaxy S8/Pixel 7; iPhone 13 conversation card not found and suite times out at `[data-lelu-fullscreen] textarea`. `verify-live-runtime.mjs` passes locally when server has `GROQ_API_KEY` (1 provider call, canary absent) | Fix Home→Chat message display on phone widths and the iPhone 13 conversation-card/open path; re-run CI | Next pass |
| 5 | `deploy-pages.yml` failed | GitHub Pages is not enabled (`GET /repos/.../pages` 404; deploy step: "Failed to create deployment (status: 404)") | Repo Settings → Pages → Source "GitHub Actions"; re-run workflow | Heru (repo setting) |
| 6 | `forge.yml` failed at secret check | Neither `MESHY_API_KEY` nor `MESHY_API` is visible to the job; **no credits spent**; spending commands not run (owner approval rule) | Add the secret; run only `status` until Heru approves spending | Heru (secret + spending approval) |
| 7 | `contabo-provider-env.yml` waits for reviewer; `contabo-voice-https.yml` only ran its protection probe | Protected `contabo-production` environment requires approval; real deploy jobs only run from `integration/lelu-four-workforce-consolidation` | Approve the review; dispatch deploy actions on the integration branch if wanted | Heru / environment reviewer |
| 8 | Full-proof workflow green run on fixed main | Fixes are in commit `5a2baf53`; old run 53232407471 re-run requested (queued); run 53246671410 (d9b95ff2) failed 4 jobs from the two harness gaps now fixed; final dispatch **53254456519** on `5a2baf53` is in progress at hand-over (all 9 jobs running) | Read the result of run 53254456519; if a job still fails, get its artifact/log (see `12`) | Next pass |
| 9 | `GET /api/products/jobs` without `?name=` answers HTTP 500 with body `{"ok":true,"jobs":[]}` | Route needs `name` on GET but surfaces missing name as 500 | Return `400` naming the missing `name` query (or list all jobs when absent) | Next pass |
| 10 | Supabase live tables (`memory_items`, `memory_tombstones`, `erase_memory`) | Sandbox has no DNS to `nrehsldbfxthspikaxvr.supabase.co` (curl code 000, "Could not resolve host"); no Supabase connection | Run count/RLS queries in Supabase dashboard; **do not claim live tables tested** | Heru / owner |
| 11 | Dead dependency per-package check | Not done | Optional knip/dependency-cruiser run | Next pass |

## Heru's choices only
| # | Choice | Facts |
|---|---|---|
| A | Rewrite the **7.4 GiB** GitHub history (or not) | History was never rewritten and force-push is banned; branch prune freed 1,145 MB of workspace, not repo history. Default is leave history. |
| B | Delete the **426 duplicate pictures (369.6 MB)** and the **root junk files** (`.g_build`, `.g_lint`, `.g_test`, `.g_tsc`, `.ours`, `.theirs`, `.inspect.mjs`, `pw-probe.mjs`, `phase2-…diff`, `cleanup-probe-rows.sql`, `deno.*`, `skills-lock.json`, `sst-env.d.ts`, `world-lab.html`, notebook) | Tracked files; reference check first; not deleted. |
| C | Restore any pruned branch under its old name | All 16 unmerged tips are safe in `refs/heads/backup/<name>` (see 20). No branch restored without Heru's word. |

## Completed and proven (both passes)
- 16 backup refs verified; 4 original refs untouched (main + 3 live missions) → 20 branch refs total.
- Full suite on main: 5,095 tests / 5,064 pass / 0 fail / 31 skipped; typecheck + build exit 0; 7/7 focused product tests passed with venv.
- Tool sweep: 254 answering, 0 NOT REACHABLE, 0 HUNG.
- 161 API route literals called and recorded; 19 need owner session (not tested with one).
- 7 workflows triggered; causes for failures recorded (CI e2e, Pages disabled, Forge secret missing, Contabo approval/branch gate).
- 69 safe screens pass when not overloaded; 353 presses, 0 press-caused failures; 5 parallel-load failures re-tested PASS alone.
- Crash sense: all 5 live crash checks pass (`boot-and-crash.mjs` exit 0), including failing-server 48 of last 70 calls failed.
- Speed 11.9 s palette fault fixed at cause (idle gate removed, eager small palette import); palette pill paints with usable UI.
- Reports, data, journal and restored playbook/scripts committed on `main`; ordinary push only.
