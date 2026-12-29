# H1.2 — ENGINEERING SECURITY

## 1. The two questions, kept separate

| Question | Module | Answer |
| --- | --- | --- |
| May this principal **drive the runtime** (read source, run whitelisted commands, use workspace copies)? | `core/engineering/EngineeringAccess.ts` | role → `engineering` capability |
| May this principal **change the real project**? | `core/engineering/EngineeringAuthorization.ts` | verified identity + AutonomyGate level 4 + explicit workspace/path grant, 15-minute TTL, not persisted |

Keeping them separate is what lets LÉLU have full authority inside an isolated
mission workspace without gaining the ability to edit a production repository.

## 2. Role matrix (as tested)

From `tests/h1-2-engineering-status.test.ts` and
`tests/mission-44-6-security-persistence.test.ts`:

| Principal | `engineeringRole` | Drives runtime | Test |
| --- | --- | --- | --- |
| owner | `owner` | yes | PASS (status 200, `authority: identity`) |
| member | `member` | yes | PASS |
| no role claim at all | `member` | yes | PASS — preserves live Supabase accounts |
| `guest` | `guest` | **no** | PASS (403) |
| unknown claim (`wizard`) | `null` | **no** | PASS (403) |
| anonymous | — | **no** | PASS (401) |

An absent claim staying `member` is deliberate and documented: narrowing it
would silently lock out existing production accounts that carry no role. An
explicit `guest` or unrecognised claim is refused, which is the gap 44.6 fixed.

## 3. `LELU_ENGINEER_TOKEN` modes

| Mode | GET `/status` | POST routes |
| --- | --- | --- |
| token configured, none presented | 401 | 401 |
| token configured, wrong token | 401 | 401 |
| token configured, correct token | 200, `authority: token` | proceeds |
| no token, identity authority configured, anonymous | 401, `identityRequired: true` | 401 |
| no token, identity authority, guest | 403 | 403 |
| no token, identity authority, owner/member | **200**, `authority: identity` | proceeds |
| neither configured | 503, `disabled: true` | 503 |

Constant-time comparison of the token is unchanged (`plugins/engineerAuth.ts`).
No loopback exemption exists, so a reverse proxy cannot turn 127.0.0.1 into a
bypass.

## 4. The status-endpoint defect (44.6 §10)

Before: `GET /api/engineer/status` consulted **only**
`engineerAuthVerdict(req)`. With no token configured that verdict is
`503 disabled` — true of the token authority, false of the host — while POST
routes used the correct two-authority rule inline. Two routes disagreed about
the same deployment, and an operator was told "disabled" when the runtime was
merely identity-gated.

After: one `engineeringAuthority()` function (`token` | `identity` | `disabled`)
is used by both the GET handler and the POST gate. The endpoint now:

- returns **503 only** when no authority exists (unavailable infrastructure);
- returns **401/403** when an authority exists but this caller fails it
  (authorization), with `disabled: false`;
- reports which authority decided (`authority`), whether a token is needed
  (`tokenRequired`), whether identity is needed (`identityRequired`) and the
  caller's own role (`identityRole`);
- applies the same `mayDriveEngineeringRuntime` capability check as POST, so
  status is not a softer door than the routes it describes.

No authorization bypass was introduced: the identity path performs the same
verification and capability check, and the token path still requires the token.

## 5. Grants, expiry and revocation

Covered by existing suites that pass on this branch:

- `tests/engineering-workspace.test.ts` — lowering the autonomy level revokes an
  existing grant; `auth.revoke("ws-test")` removes it immediately.
- `tests/authz-relationships.test.ts` — a session grant expires with **no
  maintenance job** (`grant.expiresAt + 1` is refused), and
  `revokeSession("session-a")` stops it.
- `tests/access-gate.test.ts` — a forged or expired session cookie is refused.
- `tests/server-autonomy.test.ts` — the server owns the autonomy level; raising
  it needs a password re-verified server-side; another account cannot vouch with
  the owner's password.

Service credentials: `IdentityContext.canApplyToRealProject()` returns false for
a service credential, so `EngineeringAuthorization.identity()` is null and no
grant can be issued. A service credential may read and run; it can never write
the real project.

## 6. Workspace isolation

`WorkspaceBoundaryError` + `resolve`/`resolveInWorkspace` reject path traversal
outside the workspace root. `tests/engineering-workspace.test.ts` exercises the
sandbox copy, compare, and apply path. H1.2 did not weaken this: the mission
worked only inside its own worktree, and no path outside it was written.

## 7. What this mission did NOT do

- No production deployment, migration, Supabase project, credential or secret
  was read, created or modified.
- No force push, rebase of published history, or canonical merge.
- No security boundary was relaxed to make a test pass. The one test that had to
  change (`local-only-operation.test.ts`) was **tightened**: it now also checks
  the integrity stamp and a real restore.
- The in-app runtime was not driven over HTTP (no browser or dev server exists
  in this environment). The handler was invoked directly with real request
  objects; that is stated in `ACCEPTANCE-MATRIX.md` rather than presented as an
  end-to-end HTTP test.
