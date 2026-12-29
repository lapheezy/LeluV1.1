# Mission 44.6 — Acceptance Decision

**Decision: ACCEPTED for the identity / security / persistence scope, with named
conditions. NOT approved for merge into a canonical branch yet.**

This is a scope acceptance on
`mission/44-6-identity-security-persistence`, built from
`mission/supabase-recalibration` @ `83bf4f59`. It is not a claim that the whole
repository is green, and not a production readiness statement.

---

## 1. Completion standard, criterion by criterion

| Standard | Verdict | Evidence |
|---|---|---|
| LÉLU owns her identity | **Met** | Role table + provider registry + LÉLU-signed session; no vendor is required to resolve a principal. `tests/identity-independence`, `tests/lelu-session` |
| LÉLU owns her governance | **Met, with one narrowing** | Admission policy, capability table and grant boundary are LÉLU's. The engineering routes now consult the capability table (guest refused) instead of "verified only". `tests/mission-44-6-security-persistence` |
| Retains locally recoverable application state | **Met** | Real two-process restart restored conversation, message, workspace stage, Cosmos object, agent and graph relationship with `fetchCalls: 0` |
| Uses cloud services as replaceable providers | **Met at identity/status level; not at every store** | Supabase is one registered identity and persistence provider; removing it leaves local operation. Eight application domains still call `KvStore` directly and are not yet provider-mediated |
| Distinguish provider-level verification from application-level independence | **Met, explicitly** | `domainInventory.providerMediated: false` for all eight domains; `PERSISTENCE-INTEGRATION.md` states the distinction before the table |

## 2. What was verified at application level

Not just "the provider says it is local":

- a conversation and its message survived a **separate process**;
- the workspace stage survived;
- a Cosmos object's identity and name survived;
- an agent survived;
- a Neural Map node and edge survived;
- zero network calls in both processes;
- `connected` did **not** claim synchronization;
- a conflict did **not** claim synchronization.

## 3. What was verified at provider level only

- Supabase identity provider maps a session to a LÉLU identity and reads only
  `app_metadata.lelu_role`.
- Supabase persistence provider translates client status into health, with
  `remote:false` unless the client reports connected.
- Provider health is honest under failure (a throwing provider is reported down).

No live project was contacted. This is stated, not implied.

## 4. Security acceptance

- Owner passphrase and owner allowlist both verified.
- Member admission, role assignment and revocation verified.
- Session creation, verification, expiry, forgery refusal and epoch invalidation
  verified.
- Workspace-scoped grants, expiry, cross-workspace isolation and consumption
  verified.
- Service credentials cannot authorize real-project writes.
- Unknown role claims are refused; absent claims remain members.
- No credential is logged, returned or echoed in a refusal.
- **One high-severity inconsistency was found and fixed** (engineering accepted
  any verified identity, including a guest). No authentication was weakened to
  achieve provider independence.

## 5. Conditions before canonical merge

1. **B-1:** resolve the nine inherited test failures. They are not caused by this
   mission; `mission/44-4` holds the reviewed repairs. Either integrate 44-4 or
   cherry-pick its seven test files and two portal guards.
2. **B-2:** run live Supabase hydration and reconnect where a dedicated project
   and fixture exist. `verify:hydration` is NOT RUN here, never a pass.
3. **B-3:** decide the identity-mode `GET /api/engineer/status` question (it
   currently reports 503 while POST routes work).
4. Full-suite result must be recorded on the merged tree, with failures compared
   to the inherited list rather than assumed new.

## 6. What this acceptance does NOT say

- It does **not** say the full repository suite is green. Nine inherited failures
  remain (see `TEST-EVIDENCE.md`).
- It does **not** say Supabase is fully removable. Memory, continuity transport,
  GitHub relay and the sign-in client still use it directly; they all degrade to
  local, but the cloud paths are Supabase-specific.
- It does **not** say every store is provider-mediated.
- It does **not** say `mission/44-8` is integrated. It is deliberately not.
- It does **not** authorize a production deployment, a migration, or a new
  Supabase project.

## 7. Branch disposition

- Work branch: `mission/44-6-identity-security-persistence`.
- Base: `83bf4f59`.
- No merge into `main`, `integration/m16-3-wp05-reconciliation`,
  `mission/44-3`, `mission/44-4` or `mission/44-8`.
- No force push, no history rewrite, no production data operation.

The next mission can start from this branch with the blockers above as its
backlog, rather than rediscovering them.
