# Mission 44.6 — WP01 Security Audit

**Scope:** the identity and authorization implementation delivered on
`mission/supabase-recalibration` (`83bf4f59`), audited and integrated on
`mission/44-6-identity-security-persistence`.

**Method:** source review of every trust boundary, then executable tests. No
Supabase project, account or credential was used. Everything below was read in
the committed tree and, where marked *executed*, run in this workspace.

---

## 1. Trust model as implemented

| Question | Authority | Where |
|---|---|---|
| Who may enter? | `readAdmissionConfig` — passphrase, owner-controlled email allowlist, or closed | `src/core/access/AdmissionPolicy.ts` |
| Who is the owner? | `LELU_OWNER_EMAIL`, or the passphrase holder (`owner:passphrase`) | same |
| What may a principal do? | one role → capability table | `src/core/identity/LeluRoles.ts` |
| Who proved the principal? | provider registry (LÉLU session, Supabase) | `src/core/identity/IdentityContext.ts` |
| May this workspace be changed? | `EngineeringAuthorization` — verified identity + autonomy L4 + explicit, expiring, path-scoped grant | `src/core/engineering/EngineeringAuthorization.ts` |
| May this principal drive the engineering runtime? | `mayDriveEngineeringRuntime` — the `engineering` capability | `src/core/engineering/EngineeringAccess.ts` (added by this mission) |

Roles come only from LÉLU's admission policy or the server-written
`app_metadata.lelu_role`. `user_metadata` is never read. A newly registered
account is a `member`; nothing promotes a principal because it exists.

---

## 2. Owner authentication

- **Passphrase mode:** constant-time comparison (`createHmac` + `timingSafeEqual`),
  per-address rate limit (5/minute), signed `HttpOnly`, `SameSite=Lax`, `Secure`
  behind HTTPS cookie. *Executed*: `tests/access-gate.test.ts`.
- **Email mode:** Supabase password grant is performed server-side; the role is
  assigned from `roleForAdmittedEmail`, **not** from the account's metadata; the
  response's email must equal the requested email before a session is issued
  (`plugins/accessGate.ts`). This prevents one admitted address from obtaining a
  session for another.
- **No provider configured:** the gate is open and logs a loud warning. This is
  pre-existing, documented behaviour (`env.example`), not a regression.

## 3. Member admission and role assignment

- Exactly one owner: `LELU_OWNER_EMAIL`. Every other allowlist entry is `member`.
- `LELU_OWNER_EMAIL` is added to the allowlist implicitly, so an owner cannot
  lock themselves out.
- A deployment with an allowlist and no `LELU_OWNER_EMAIL` has **no**
  address-based owner; the passphrase holder is the owner only in passphrase
  mode.
- *Executed*: `tests/mission-44-6-security-persistence.test.ts` (role table),
  `tests/lelu-session.test.ts` (member session, revocation).

## 4. Session creation and verification

`v1.<expiry>.<base64url claims>.<HMAC-SHA256>`.

- MAC covers expiry + payload; comparison is `timingSafeEqual`.
- `parseClaims` validates every field; `claims.expiresAt` must equal the header
  expiry, so the signed expiry cannot be swapped.
- Expiry is enforced before the MAC and again on the claims.
- *Executed*: `tests/lelu-session.test.ts`, `tests/supabase-unavailable.test.ts`
  (forged and expired cookies refused).

## 5. Revocation and epoch invalidation

Two independent mechanisms, both checked at **verification**, not only issuance:

1. **Allowlist re-check.** If the token names an email, the current role is
   recomputed. Removal from the allowlist, or changing which address is the
   owner, invalidates live sessions on the next request.
2. **`LELU_SESSION_EPOCH`.** A mismatch rejects every previously issued session.
3. **Legacy passphrase tokens are refused in email mode.** They cannot name a
   user and would otherwise bypass the allowlist. Cost: one re-login.

*Executed*: `tests/lelu-session.test.ts` ("losing the address revokes it",
epoch), `tests/supabase-unavailable.test.ts`.

## 6. Workspace-scoped engineering grants

- A grant names one `workspaceId` and an explicit path list; TTL is 15 minutes.
- `authorizationFor(workspaceId)` re-runs the preflight (identity + autonomy), so
  signing out or lowering autonomy revokes an existing grant.
- Grants are **not persisted**: a reload cannot resurrect authority nobody just
  gave.
- *Executed (new)*: cross-workspace isolation, consumption scoped to one
  workspace, and service credentials denied real-project authority.

## 7. Expiration

- Session expiry: signed, header-checked, claims-checked.
- Grant expiry: 15 minutes, checked on every read.
- Provider records: `IdentityContext.current()` drops expired records instead of
  returning them.
- *Executed*: `tests/lelu-session.test.ts`, `tests/identity-independence.test.ts`,
  new acceptance suite.

## 8. The specific question: engineering authorization with `LELU_ENGINEER_TOKEN` unset

There are three configurations, and the fallback is the middle one:

| Token | Identity authority | Result |
|---|---|---|
| set | any | token required on **every** route (status included), constant-time; 401 without it |
| **unset** | LÉLU session and/or Supabase configured | **verified identity required**; no anonymous access |
| unset | none | 503; the runtime exposes nothing |

### Is the fallback safe?

- It is **strictly narrower** than "token unset means open", which was the
  historic behaviour this gate replaced.
- It never assumes an identity: with no provider, the answer is 503.
- It performs no network call on the LÉLU-session path, so a Supabase outage
  cannot widen it.
- It cannot be reached by an unauthenticated caller: `verifyRequestIdentity`
  returns 401 before any route body runs.

### Is it appropriately restricted?

It was **not fully** restricted at the start of this audit. The route asked only
"is this principal verified?" A `guest` role — which the role table explicitly
limits to chat and memory — could therefore drive command execution, source
reads and workspace copies. LÉLU had two authorities for one decision.

**Fixed by this mission:** `src/core/engineering/EngineeringAccess.ts` is the one
translation from role to the `engineering` capability, and the engineering routes
now consult it. Behaviour preserved deliberately:

- no role claim → `member` (an existing Supabase account without
  `app_metadata.lelu_role` keeps working);
- `guest` → 403;
- an unknown explicit claim → 403 (it is not silently promoted to member).

### Can it be abused through unauthorized admission?

Only if an attacker can obtain a verified identity that holds `engineering`.
Admission is owner-controlled by construction: there is no endpoint that adds an
address, and the allowlist lives in deployment configuration. A member is an
address the owner named. The passphrase holder is the owner. Therefore:

- an anonymous internet caller: no;
- a holder of a forged/expired cookie: no (MAC + expiry + epoch);
- a removed allowlist entry: no (re-checked at verification);
- a guest: no (capability check added by this mission);
- a service credential: may drive the sandbox, but `canApplyToRealProject()`
  returns false, so it can never authorize a write to the real project.

Residual risk, stated rather than hidden: a `member` is trusted to run
whitelisted commands and use workspace copies. That is what membership means in
this design. If a deployment needs read-only members, the role table is the one
place to change it.

## 9. Public-host configuration

- `env.example` documents the three engineering states; `DEPLOY_CONTABO.md`
  describes the token as an optional second factor.
- **No loopback exemption** anywhere: behind a reverse proxy every request
  arrives from 127.0.0.1, so one would be a total bypass.
- Origin guard on state-changing POSTs; CORS only for explicit allowlist.
- Rate limits per address and per identity.
- The voice agent has exactly two POST routes and its own token.

**Correction this mission made:** `plugins/engineerAuth.ts` claimed that an
unset token means "the runtime is disabled" and that the client should be told to
set one. On an identity-gated host that is false and sends operators looking for
a credential they do not need. The comment now states the two-authority rule.

## 10. Credential exposure and logging

- Refusals name switches, never values. No function returns a token, a secret, a
  key or a prefix of one.
- The Supabase path sends the presented bearer token to Supabase and nowhere
  else; the LÉLU path parses no token at all.
- `SESSION_SECRET` is never logged; status surfaces report booleans only.
- *Executed*: `tests/credential-exposure.test.ts` (repository-level scan for
  credentials handed to client builds). **It fails on the base commit and on this
  branch for a pre-existing workflow pattern; it is repaired on
  `mission/44-4` (see the branch matrix).** No new credential path was added
  here.

## 11. Findings

| ID | Severity | Finding | Disposition |
|---|---|---|---|
| F-1 | High | Engineering routes accepted any verified identity, including an explicit `guest`, contradicting the role table | **Fixed** — `EngineeringAccess`, 403 for guest/unknown claims |
| F-2 | Medium | `engineerAuth.ts` documented unset-token as "runtime disabled", which is false on an identity-gated host | **Fixed** — documentation corrected |
| F-3 | Medium | `GET /api/engineer/status` still calls the token verdict unconditionally, so an identity-only deployment reports 503 to the clients that would otherwise use it | **Open** — availability, not a bypass; see blockers |
| F-4 | Low | Studio/acquisition/integration routes treat "token unset" as "no second factor" and rely on the access gate | Accepted, pre-existing; access gate is the boundary; documented |
| F-5 | Informational | A member can drive whitelisted commands (by design) | Documented; role table is the only place to narrow it |
| F-6 | Informational | Chat writes are coalesced for 250 ms; a hard kill inside that window can lose the last write unless `flush()` runs | Documented in the offline report; lifecycle handlers exist |

## 12. Verdict

Provider independence was achieved **without weakening authentication**:

- no route lost a credential requirement;
- anonymous access remains refused (401/503);
- revocation became effective for live sessions (previously only expiry);
- the one role inconsistency found was closed by narrowing, not widening.

See `TEST-EVIDENCE.md` for the exact commands and results.
