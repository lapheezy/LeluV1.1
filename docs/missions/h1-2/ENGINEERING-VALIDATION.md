# H1.2 — ENGINEERING VALIDATION

## 1. Authorization for this mission

| Fact | Value |
| --- | --- |
| Scope | this chat's isolated worktree, `/workspace/chats/5fbdd84cda40c310fe52277b` |
| Branch | `mission/h1-2-durable-continuity-engineering-validation` |
| Credential used | none. `LELU_ENGINEER_TOKEN` was not set, requested, or needed. |
| Production access | none requested, none used |
| Deployment | none |
| Paid services | none |

The mission brief explicitly grants full engineering permissions inside the
isolated mission workspace. That grant covers source modification, test creation
and execution, typecheck, build, profiling and git operations on the mission
branch. It does not extend to production, credentials or other repositories, and
none were touched.

## 2. Capabilities exercised (not asserted — performed)

| Capability | How it was used | Evidence |
| --- | --- | --- |
| Repository inspection | `git ls-remote`, `rev-list`, `merge-tree`, `log`, `diff`, file reads | `BRANCH-CUSTODY.md` |
| Architecture analysis | read 15+ modules across persistence, chat, sync, engineering | this directory |
| File creation | 10 new source/test/script files | `AUTONOMOUS-IMPLEMENTATION-RECORD.md` |
| Source modification | 8 existing files edited | same |
| Refactoring | chat persistence path re-pointed through the provider contract | `PERSISTENCE-PROVIDER-INTEGRATION.md` |
| Dependency inspection | `package.json`, lockfile state, installed toolchain | §4 |
| Test creation | 3 new suites (29 cases) | `REGRESSION-TESTS.md` |
| Focused test execution | 29/29 new, 189/189 focused regression | §5 |
| Full-suite execution | attempted, terminated by the environment's 250s cap | §6 |
| TypeScript validation | `npx tsc -b` → exit 0 | §5 |
| Production build | `npm run build` → exit 0, `✓ built in 4.21s` | §5 |
| Lint | `oxlint` on all changed files → 0 warnings, 0 errors | §5 |
| Performance profiling | `scripts/measure-chat-search.ts`, three corpus sizes | `PERFORMANCE-RELIABILITY.md` |
| Crash/recovery execution | two-process SIGKILL proof, 6/6 | `CHAT-DURABILITY.md` |
| Git operations | branch creation, commit, push | `MISSION-H1-2-REPORT.md` |
| Evidence generation | 18 documents + 9 evidence files + machine-readable measurements | this directory |

## 3. Environment

- Node.js v24.x, `tsx` for TypeScript execution, `oxlint` for lint.
- No browser, no display, no dev server, no network credential, no Supabase
  project.
- `node_modules` was already installed from the project lockfile; no dependency
  was added or upgraded.
- Commands run through a shell with a **5-minute hard limit**, which is why the
  full suite is reported as incomplete rather than passed.

## 4. Dependency state

No new dependency was introduced. The new code uses only the standard library
and existing project modules. `package-lock.json` was not modified. (A separate,
pre-existing issue: `npm ci` refuses the checked-in lockfile because
`livekit-client@2.24.0` and `mediabunny` are out of sync. That predates this
mission and was not "fixed" by upgrading anything.)

## 5. Commands and results

```
npx tsc -b
  exit 0

npm run build
  exit 0
  ✓ built in 4.21s
  (two pre-existing INEFFECTIVE_DYNAMIC_IMPORT warnings from ArchitectureMap)

npx oxlint <19 changed files>
  exit 0 — Found 0 warnings and 0 errors.

npx tsx --test tests/h1-2-durable-continuity.test.ts \
                tests/h1-2-engineering-status.test.ts \
                tests/conversation-search-index.test.ts
  tests 29, pass 29, fail 0

npx tsx --test <17 focused regression suites>
  tests 189, pass 189, fail 0, skipped 0

npx tsx scripts/verify-durable-continuity.ts
  DURABLE CONTINUITY: 6/6 scenarios passed

npx tsx scripts/measure-chat-search.ts
  exit 0, hits identical on both paths at every size
```

## 6. Full-suite status — incomplete, reported as such

`timeout 250 npm test` → exit **124** (terminated). The reporter marks every file
it had not finished with `✖ tests/...`; those are **not** assertion failures.
Completed files passed. The run does not produce a final `tests/pass/fail`
summary because it never reached one.

What can be said truthfully:

- every suite this change touches was run to completion and passed (189/189);
- the new suites passed (29/29);
- the full suite cannot complete in this environment inside the command limit;
  the earlier mission recorded the same limitation, so it is environmental, not
  a regression introduced here;
- **no claim of a green full suite is made.**

To finish it outside this environment: `npm test` with no external timeout.

## 7. Authorization tests

See `ENGINEERING-SECURITY.md` for the matrix. Summary: owner PASS, member PASS,
absent claim PASS, guest 403 PASS, unknown role 403 PASS, anonymous 401 PASS,
token missing/wrong 401 PASS, token correct 200 PASS, no authority 503 PASS,
GET and POST agree PASS.
