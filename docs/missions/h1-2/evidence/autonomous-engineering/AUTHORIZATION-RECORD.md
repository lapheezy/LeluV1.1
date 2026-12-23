# AUTHORIZATION RECORD — autonomous engineering (H1.2)

## Grant

| Field | Value |
| --- | --- |
| Granted by | the repository owner, in the H1.2 mission brief |
| Grant text | "explicitly grant LÉLU the full engineering permissions available within the isolated mission workspace" |
| Scope | `/workspace/chats/5fbdd84cda40c310fe52277b`, branch `mission/h1-2-durable-continuity-engineering-validation` |
| Duration | this mission session |
| Credential required | none; `LELU_ENGINEER_TOKEN` was not set or requested |

## Capabilities exercised under the grant

| Capability | Used | Where |
| --- | --- | --- |
| Repository inspection | yes | `git ls-remote`, `rev-list`, `merge-tree`, `log`, `diff`, file reads |
| Architecture analysis | yes | persistence, chat, sync, engineering modules |
| File creation | yes | 10 source/test/script files |
| Source modification | yes | 8 files |
| Refactoring | yes | chat persistence path |
| Dependency inspection | yes | `package.json`, lockfile state; no dependency added |
| Test creation | yes | 3 suites, 29 cases |
| Test execution | yes | focused + regression + two-process proof |
| TypeScript validation | yes | `tsc -b` exit 0 |
| Production build | yes | `npm run build` exit 0 |
| Performance profiling | yes | 2 measurement scripts, 6 corpus sizes |
| Git operations | yes | branch, commit, push |
| Evidence generation | yes | this directory |

## Boundaries that were NOT crossed

- no production deployment
- no migration or schema change against a live database
- no Supabase project, account, key or secret created, read or modified
- no credential written to a file, command, log or document
- no force push, reset, or rewrite of published history
- no merge into canonical
- no writes outside the chat's worktree
- no weakening of any authorization check to make a test pass

## Fail-closed behaviour, verified

| Situation | Result |
| --- | --- |
| no token, no identity authority | 503, `disabled: true`, nothing executed |
| identity authority, anonymous | 401 |
| identity authority, guest | 403 |
| identity authority, unknown role | 403 |
| token configured, wrong token | 401 |
| service credential attempting apply | refused by `IdentityContext.canApplyToRealProject()` |

Evidence: `tests/h1-2-engineering-status.test.ts` (6/6) and
`ENGINEERING-SECURITY.md`.

## What was supplied rather than initiated

The repository, the toolchain, the module structure, the mission's restrictions
and the command timeout. **Not** supplied: which file to change, what the
limitation was, or the solution.
