# H1.4 WP01 — Identity and authorization architecture

What actually decides who may act, in which order, and where the responsibilities
overlap. Read this before changing any gate.

---

## 1. The chain, as it exists

Requests to LÉLU cross these layers. Each answers a different question; a layer is
listed with the file that owns it.

| # | Layer | Owns the question | Where |
| --- | --- | --- | --- |
| 1 | **Edge access gate** | "May this connection see the app at all?" — one owner passphrase → signed `HttpOnly` session cookie; login rate-limited; `/healthz` and the login page excepted. When `LELU_LOCAL_DEV_IDENTITY=1`, it also admits **loopback requests to the engineering surfaces only** (`/api/engineer*`, `/api/self/engineering/*`); `/api/model`, `/api/github` and everything else still need the owner's session. | `plugins/accessGate.ts`, `src/core/access/LeluSession.ts` |
| 2 | **Session admission** | "Is this deployment configured to accept a LÉLU session, and is this cookie valid?" | `src/core/access/AdmissionPolicy.ts`, `LeluSession.ts` |
| 3 | **Engineering identity** | "Who is this caller, provably?" — LÉLU session → loopback development identity (only when enabled) → Supabase token → refuse. | `plugins/engineerIdentity.ts` |
| 4 | **Engineering capability** | "Does this verified principal hold the `engineering` capability?" — the single translation to the role table; an absent claim is `member`, `guest` is refused, unknown claims go through the alias table. | `src/core/engineering/EngineeringAccess.ts`, `src/core/identity/LeluRoles.ts` |
| 5 | **Origin guard (CSRF)** | "Did this request come from another site?" — `Origin` must equal `Host`; absent headers are not blocked. | `plugins/engineerApi.ts`, `plugins/selfEngineeringApi.ts` |
| 6 | **Workspace boundary** | "Is this path inside the workspace?" — every adapter resolves and bounds paths; the isolated copy has its own resolver. | `plugins/engineerApi.ts` (`EngineerAdapter`), `plugins/isolatedCopy.ts` |
| 7 | **Command safety** | "Is this shell command permitted?" — whitelisted operations and an explicit metacharacter/size refusal list. | `plugins/commandSafety.ts`, `plugins/nodeAdapters.ts` |
| 8 | **Apply authorization** | "May this principal write to the real project?" — autonomy level ≥ `APPLY_AUTONOMY_LEVEL` (4) **and** an owner role, decided separately from capability. | `src/core/engineering/EngineeringAuthorization.ts`, `plugins/serverAutonomy.ts` |
| 9 | **Self-approval** | "May this principal decide the change?" — owner session only; the local development identity and the shared token are refused. | `plugins/selfEngineeringApi.ts` |

Reasoning (`src/providers/*`, `AIService`) and the self-development/studio surfaces sit
*behind* layers 1–4; they are not authorization layers themselves.

---

## 2. Where responsibilities overlap — and why that is not a second authority

Three places answer a question that sounds like "may this principal act?" They are
not parallel implementations; each answers a **strictly narrower** question, and the
narrower one always runs last.

### 2.1 Verified identity vs. capability

`verifyRequestIdentity` proves *who*; `mayDriveEngineeringRuntime` decides *what*.
H1.3's rule is preserved: a principal can be perfectly verified and still be refused
for lacking `engineering` (`guest`). The engineering routes call both, in that order,
on every request (`plugins/engineerApi.ts:536–551`, and the same pair in the
self-engineering routes).

### 2.2 Capability vs. apply authority

A principal holding `engineering` may read source, run whitelisted commands and use
workspace copies. Writing to the **real** project is a different decision, made by
`EngineeringAuthorization.canApplyToRealProject` against an autonomy level that is
stored per subject (`plugins/serverAutonomy.ts`). A service credential keeps its
`engineering` capability and still cannot apply. This overlap is intentional: the
capability is what makes the sandbox usable, the level is what protects production.

### 2.3 Approval vs. application

The internal workflow stops with an **approval request**; an owner records a decision;
application is a separate explicit operation on the owner's L5 path. Recording an
approval writes a JSON record whose `applied` field is `false` and whose
`patchSha256` binds it to the exact diff that was reviewed. There is no code path from
`approve` to a write in the real tree.

---

## 3. The one new provider, and exactly where it sits

`plugins/engineerIdentity.ts` now consults, in order:

1. **LÉLU session** (`verifyLeluSession` / `verifyLegacySessionToken`) — a real
   authenticated owner always wins. This ordering matters: enabling the local identity
   can never *downgrade* an authenticated owner's attribution.
2. **Local development identity** — only when `LELU_LOCAL_DEV_IDENTITY=1`, only on a
   development runtime, and only after the six conditions in
   `src/core/access/LocalDevelopmentIdentity.ts`. A refusal here **falls through** to
   the real providers; it never grants anything.
3. **Supabase** — verified by Supabase, exactly as before (token required, role from
   `app_metadata`).
4. **Refuse** with the existing message.

`identityConfigured()` now also returns true when the local identity is enabled, so
the runtime reports `authority: "identity"` instead of `disabled`, and
`identityAuthorities()` lists `"local-development"` for diagnostics.

Nothing was removed. On a runtime without the flag — which is every production
runtime unless the owner explicitly sets it — the chain is byte-for-byte the H1.3
chain.

---

## 4. Failure modes (fail-closed by construction)

| Situation | Result |
| --- | --- |
| No flag, no session, no Supabase, no token | `503` — "disabled: no engineering token and no identity authority" |
| Flag set, request not loopback | falls through to Supabase; without a token, `401` |
| Flag set, `X-Forwarded-For` present | refused by the local identity; falls through; `401` |
| Flag set, `Host: lelu.example.com` | refused by the local identity; falls through; `401` |
| Flag set, `NODE_ENV=production` | refused by the local identity; falls through |
| Verified but `guest` | `403` — "does not hold the engineering capability" |
| Verified owner, approve | accepted only on a real session; `applied: false` |
| Local identity, approve | `403 selfApprovalRefused` |
| Cross-origin POST | `403` before any run |
| Path escaping the workspace | adapter throws; `400`/`500`, nothing written |
| Command with a forbidden metacharacter | `commandSafety` refuses before spawn |

---

## 5. What would count as breaking this

- Adding the local identity **before** the session check (an authenticated owner could
  be attributed to `local-dev:owner`).
- Treating a forwarded request as local (a reverse proxy makes every remote request
  arrive from `127.0.0.1` — this is why the peer address alone is never sufficient).
- Giving `local-development` the `production-apply` capability, or any approval right.
- Adding a second place that decides capability instead of calling
  `mayDriveEngineeringRuntime`.

Each of those has a test in `tests/h1-4-local-development-identity.test.ts` or
`tests/h1-4-internal-engineering.test.ts`.
