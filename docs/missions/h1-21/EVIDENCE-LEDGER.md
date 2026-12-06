# H1.21 — Evidence ledger

Chronological. Every row is one action, verified immediately after it ran.
Verdicts: PASS / FAIL / PARTIAL / BLOCKED.

| # | Action | Expected | Observed | Evidence | Verdict |
|---|---|---|---|---|---|
| 1 | Read branch, HEAD, status | HEAD = `b2161cbc`, clean tree | `b2161cbc…`, only `?? .mission/` | terminal log, Phase 1 | PASS |
| 2 | Check the directive's branch name | `mission/h1-20-autonomous-runtime-acceptance` exists | No such ref; H1.20 lives on `…-operational-autonomy-acceptance` at the requested SHA (confirmed by `git ls-remote`) | terminal log | PASS (name discrepancy recorded) |
| 3 | `git worktree list` | nine sibling chats, none touched | nine, none modified | terminal log | PASS |
| 4 | Create mission branch | New branch at `b2161cbc` | `mission/h1-21-repository-awareness` at `b2161cbc` | terminal log | PASS |
| 5 | Write `WorkspaceRepository` + `HeadlessPorts` + `headlessWorkspace` + port selection | Real files, honest refusals | Created; typecheck exit 0 | `src/core/selfdev/*` | PASS |
| 6 | Run `tests/workspace-repository.test.ts` | All assertions hold | 6/7 → 1 wrong expectation of mine (counted 12 matches, truth 13: `return needle;` also matches) → **7/7** after correcting the assertion, not the code | `tests/workspace-repository.test.ts` | PASS |
| 7 | Run her cognition headless with the workspace installed | > 0 files read | **1,299 source, 405 test, 386,547 lines, 57 findings**, typecheck exit 0 (41,166 ms) | `docs/missions/h1-21/evidence/cognition-after.json`, `cognition-after.stdout.log` | PASS |
| 8 | Verify her 5 claimed sites by hand | All real, at the claimed lines | All 5 real at 140/456/472/482/506 with the claimed keys; `grep -c` = 5 | terminal log vs `cognition-after.json` | PASS |
| 9 | Investigation run 1 (groq, 12 steps) | Locate the module | Located it at step 2; 0 notes; shell-style ARGs broke the scope parser | `evidence/investigation-main.json` | PARTIAL |
| 10 | Investigate her replies | Understand why 0 notes | She emitted quoted/piped ARGs; search results never said how to read a hit | `investigation-main.json` steps 1–6 | PASS (diagnosis) |
| 11 | Fix search ergonomics + add follow-up hints + search-without-read warning | Next run reads | Reads and notes appear later; ranked hits correct | commit diff | PASS |
| 12 | Investigation run 2 (14 steps) | A read, then a note | Read a real file at step 14; 0 notes | `evidence/investigation-main2.stdout.log` | PARTIAL |
| 13 | Diagnose 3 consecutive `unparsed` replies | Real cause | Model emits `ACTION:` at end of the THOUGHT line; line-anchored regex swallowed it | `investigation-main3.json` steps 8–10 | PASS (diagnosis) |
| 14 | Fix the parser (position-independent, last match wins) | Actions parse | Actions parse; she writes her **first note** | `evidence/investigation-main3b.log` | PASS |
| 15 | Verify her note | Grounded, real lines | `EnvironmentStages.tsx:178-181`, `ThreadStage.tsx:140`, `PENDING_URL_KEY` — all real | `.mission/h1-21/investigation-main3.json` | PASS |
| 16 | Confirm the repeat block | A repeat is not executed | Refused at steps 9, 11, 12 with an instruction to choose differently | `investigation-main3.stdout.log` | PASS |
| 17 | Investigation resilience across processes | Resume without repeating | Process 2 resumed at step 11, process 3 at step 23, notes/history intact | three state reads | PASS |
| 18 | Cycle run 1 (discover → engineer → authorize → apply) | A real change applied | Change generated (2 files, +73 lines) and **all copy checks green**; apply **refused** by the principal's scope | `evidence/cycle-run1.log`, `cycle-engineer.json`, `cycle-apply.json` | FAIL (apply) |
| 19 | Read her diff | It addresses the objective | It adds 3 new direct-storage wrappers in `LeluSession.ts` and **never touches `ThreadStage.tsx`** | `cycle-engineer.json` diff | FAIL (engineering) |
| 20 | Find the structural cause | Gateway vs selection | Her plan's `affectedFiles` never reached the mutation stage; shortlist was keyword-only | source read of `rankCandidatePaths` | PASS (diagnosis) |
| 21 | Add `focusFiles` + the objective-touch gate | Honest stage verdicts | Gate reports FAILED with a measured reason; workflow unchanged for existing callers (typecheck 0) | `InternalEngineeringWorkflow.ts`, `cycle.ts` | PASS |
| 22 | Cycle run 2 with the gate | Truthful verdict | `engineer: failed — the change does not touch the file her own selection named` | `evidence/cycle-run2.log` | PASS (gate works) / FAIL (her engineering) |
| 23 | Cycle run 3 | Mutate and verify | `blocked — Groq returned no usable text; Local skipped=not available` | `evidence/cycle-run3.log` | BLOCKED |
| 24 | Diagnose the local rung | Server reachable? | `11434` refuses connections on `/api/tags`, `/v1/models`; `command -v ollama` empty — the binary is gone | terminal log | BLOCKED (environment) |
| 25 | Cycle run 4, `--resume` | Recover without repeating discovery | `completed stages: discover` → resumed at the blocked stage; engineer blocked again on the provider | `evidence/cycle-run4-resume.log` | PASS (recovery) / BLOCKED |
| 26 | Build/serve the app on this branch | A running UI | Vite ready, HTTP 200 on `0.0.0.0:3000`, build stamp `b2161cb+dirty · mission/h1-21-repository-awareness` | `/tmp/vite-h121-3000.log` | PASS |
| 27 | Open it in the cloud browser | A rendered UI | First capture blank (pre-paint); second capture renders the scene, Visual Studio and a cloud-identity dialog | `evidence/ui-01-landing.png`, `ui-02-scene.png` | PASS (renders) |
| 28 | Check the engineering surface in the UI | Self-dev state visible | `GET /api/engineer/status → 401`; sign-in required; no credentials used | browser console/network log | BLOCKED |
| 29 | Re-check why runs 3–5 had no provider | A cause, not an assumption | `.env.local` holds `GROQ_API_KEY_1..3` and `OPENROUTER_API_KEY`, `_2`, `_7`; the harness loaded **no** env file, so the router resolved 0 credentials | `ls -a`, env **names** only (no values printed) | PASS (diagnosis) |
| 30 | Wire the project's own env loader into the cycle | Credentials resolved | `plugins/loadEnvFilesIntoProcess` called at startup; run 5 logs six credential names | `evidence/cycle-run5-interrupt-engineer.log` | PASS |
| 31 | Cycle run 5, Groq, `--interrupt-after=engineer` | A generated change plus a checkpoint | Change to the **selected** `ThreadStage.tsx` (+3/−10); syntax and typecheck red across 2 revisions; exit `99`, state on disk | `evidence/engineer-run5-*.json`, `cycle-run5-interrupt-engineer.log`, `interrupt-after-engineer.json` | FAIL (her code) / PASS (interrupt) |
| 32 | Read that diff | It fixes the 5 bypass sites | Deleted the exported `ThreadMessage` interface, left a dangling fragment at line 53, added two unused module-level store reads | run 5 JSON `patch` field | FAIL (engineering) |
| 33 | Cycle run 6, OpenRouter | A second sample | `OpenRouter returned no usable text` | `evidence/cycle-run6-openrouter.log` | BLOCKED |
| 34 | Cycle run 7, Groq, same model, fresh run | Reproduce run 5 | **Byte-identical patch** and identical check failures | `evidence/engineer-run7-*.json`, `cycle-run7-groq-second-sample.log` | FAIL (reproducible) |

## Checks run, and what they covered

- `tests/workspace-repository.test.ts` — 7/7.
- `npx tsc -b --force` — exit 0, run after every source edit (5 times).
- Her cognition — twice; the second (cycle resume) reused the persisted discovery instead of re-inspecting.
- Focused regression runs of the changed modules — through the engineering workflow's own copy checks.

## Not run

- The **full** `npm test` suite (~533 s, 3,941 tests). Not claimed.
- Any apply to the real tree: runs 5 and 7 died on their own checks before authorization, so `apply`, `verify` and
  `revertAppliedRun` remain unexercised. The interrupt checkpoint **is** exercised (runs 5–7, exit `99`, resume
  restarted only the blocked stage).
- Sign-in / self-development panel: blocked, see row 28.
