# 12 Workflows and GitHub Actions

Repository: `lapheezy/LeluV1.1`, remote size 7,767,100 KB (~7.4 GiB), `delete_branch_on_merge: false`, default branch `main`.
Workflows: 7 files. Every workflow has now been triggered at least once; results below are from the GitHub API for runs on 2027-01-02 (UTC).

## Results of the 7 workflows (second pass)
| Workflow | Run | Trigger / commit | Result | Cause and next step |
|---|---|---|---|---|
| `android-apk.yml` | 53247083350 | push `02e4c5a1` | **success** | APK built on GitHub runners. |
| `ci.yml` | 53247083359 | push `02e4c5a1` | **failure** | `verify` job failed in two steps: **Unit tests** — the 2 `self-change-awareness` failures now fixed on main (see `06-tests.md`); **Live runtime + client secret scan** — `verify-live-runtime.mjs` passes locally when the preview server has `GROQ_API_KEY` set (all checks pass, 1 provider call attempted, canary absent from 840 scripts), but `tests/e2e/mobile-chat.e2e.mjs` fails locally too: **11 of 132 checks failed** ("a message sent from Home is shown" on iPhone SE/13/15 Pro Max/Galaxy S8/Pixel 7; on iPhone 13 the conversation card is not found and the suite times out at `[data-lelu-fullscreen] textarea`). Next step: fix Home→Chat message display/selectors on phone widths and the conversation-card open path; re-run CI. `mobile-model-cache` job passed. |
| `deploy-pages.yml` | 53247083300 | push `02e4c5a1` | **failure** | Build job succeeded; deploy job failed at `actions/deploy-pages@v4`: `Failed to create deployment (status: 404) … Ensure GitHub Pages has been enabled`; `GET /repos/.../pages` returns 404. **GitHub Pages is not enabled on the repo.** Next step (repo setting, not code): Settings → Pages → Source "GitHub Actions", then re-run. |
| `contabo-provider-env.yml` | 53248819602 | `workflow_dispatch` on `main` (replace=false) | **action_required** | Waiting for required reviewers of the protected `contabo-production` environment; no job started, no secret read, nothing changed on the VPS. Next step: an environment reviewer approves it. |
| `contabo-voice-https.yml` | 53248819655 | `workflow_dispatch` on `main` (action=recon) | **success** | `protection-probe` ran and passed (the branch policy refused production work from `main`); the real `run` job was **skipped** by design because only `integration/lelu-four-workforce-consolidation` may deploy. Next step: dispatch with action on the integration branch if a real recon is wanted. |
| `forge.yml` | 53248819772 | `workflow_dispatch` on `main` (command=status, free) | **failure** | Failed at "Check the secret is present (name only)": neither `MESHY_API_KEY` nor `MESHY_API` is visible to the job. **No credits were spent** (the command never ran). Next step: add the secret in repo/environment settings. Spending commands were not run (owner approval rule). |
| `full-proof.yml` | 53232407471 (old), 53246671410 (push on `d9b95ff2`), plus re-run request and final dispatch | `workflow_dispatch` + push path | **failure (both runs)** | See below. |

## Full proof
- **Old run 53232407471** on `7fc97b7f`: failed `webkit-1`, `webkit-3`, `webkit-4`, `webkit-5`, `speed-and-crash`; passed `webkit-2`, `speed-before`; `desktop-1/2` cancelled. **Re-run of failed jobs was requested** with `GITHUB_RE_RUN_FAILED_JOBS_FROM_A_WORKFLOW_RUN` (status `queued`, attempt 1 at the time of writing; it runs the old commit, so the causes below are expected on it).
- **New run 53246671410** on `d9b95ff2` (push): failed `webkit-1`, `webkit-3`, `webkit-5`, `speed-and-crash`; passed `webkit-2`, `webkit-4`, `speed-before`; `desktop-1/2` were cancelled (concurrency group of the re-run/queue). GitHub annotations only say "Process completed with exit code 1" and the job logs are not readable from this sandbox.
- **Causes found by reproducing locally:**
  1. `speed-and-crash` (`boot-and-crash.mjs`): the `failing-server` strain made only **12** failed `/api/health` fetches. CrashSense counts failed calls over a 30 s window and needs ≥ 5 failed **and ≥ 60 % failed share**; startup traffic makes dozens of successful calls, so 12 failures stayed under 60 % and the `calls` sign never fired (the earlier proven run used 45 fetches). Fixed in the harness (not the rule): 45 failed fetches, same as the proven strain. The boot speed check itself passes.
  2. `webkit-1/3/5` (`ui-sweep.mjs`): the command list loads a moment after the palette input appears; the list-extraction ran immediately, saw only the loading skeleton, found **0** entries, and the shard swept only "Home". Fixed in the harness: `openPalette` now waits until the palette has ≥ 10 buttons before extracting/using the list.
- **Final dispatch on the fixed `main`:** see the last line of this file for the run id and state at hand-over.

## Verdict
- **Triggered and recorded:** all 7 workflows (fully run: Android APK success; contabo voice probe success; contabo provider env waiting for approval; forge blocked on missing secret, no spend; Pages blocked on Pages not enabled; CI failed on real app tests; full-proof failed on two harness gaps now fixed).
- **Still failing, with next steps:** CI `mobile-chat.e2e.mjs` (11/132 checks; Home→Chat message display and iPhone 13 conversation card), Pages not enabled (setting), Forge secret missing (setting). Full-proof must be re-run on the fixed main after this commit.
