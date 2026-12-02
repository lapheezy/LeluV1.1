# H1.4 WP02 — Local development identity: security assessment

**Module:** `src/core/access/LocalDevelopmentIdentity.ts`
**Wiring:** `plugins/engineerIdentity.ts`, `plugins/accessGate.ts`
**Switch:** `LELU_LOCAL_DEV_IDENTITY=1` (anything else, including unset, means the
feature does not exist)
**Tests:** `tests/h1-4-local-development-identity.test.ts` (9 cases)

---

## 1. What it is — and what it deliberately is not

It is a **policy over request facts**, not a credential:

- there is no token, cookie, password or account;
- there is nothing to copy, leak, rotate or revoke;
- there is no value in the environment that grants it (the flag is a *permission to
  consider loopback*, not an authenticator);
- it is not reachable from another machine by construction, not by convention.

The claim it makes is narrow and checkable: *this request arrived on loopback, at a
development runtime this project serves, and the owner explicitly enabled local
development on this process.*

---

## 2. The six conditions, and the attack each one blocks

| # | Condition | Attack it blocks |
| --- | --- | --- |
| 1 | `LELU_LOCAL_DEV_IDENTITY` is exactly `"1"` | Accidental enablement by any other value (`true`, `yes`, `0`, empty). Default is off. |
| 2 | Socket peer is loopback (`127.0.0.0/8`, `::1`, `::ffff:127.x`) | Any connection from the network. |
| 3 | **No forwarding header** (`x-forwarded-for`, `x-forwarded-host`, `x-forwarded-proto`, `x-real-ip`, `forwarded`, `cf-connecting-ip`, `true-client-ip`) | A reverse proxy or tunnel, which makes every *remote* request arrive from `127.0.0.1`. The peer address alone is never treated as proof of locality. |
| 4 | `Host`, when present, is loopback | A tunnel that strips forwarding headers still presents the public hostname. Also blocks DNS-rebinding pages (they present the attacker's hostname). |
| 5 | `Origin`, when present, is loopback | Cross-site requests from a browser. A non-loopback page cannot drive the sandbox. |
| 6 | Environment does not claim production **and** runtime is `vite-dev` or `node-server` | A misconfigured production deployment, and any runtime this project does not actually serve (so the policy cannot be smuggled into an unknown host). |

Every condition is evaluated on every request. A refusal names the condition in
words that contain no credential and no host detail the caller did not already send.

---

## 3. Capabilities — a closed list

```
engineering-sandbox, source-read, workspace-copy, checks-run, diff-review, approval-request
```

Deliberately **absent**: `production-apply`. `LOCAL_DEVELOPMENT_ALLOWS_PRODUCTION_APPLY`
is `false`, is typed as `false`, and `localDevelopmentHasCapability("production-apply")`
returns `false`. Adding it would require a type change and a review.

The autonomy store keys this subject as `local-dev:owner`, which starts at the default
level — below `APPLY_AUTONOMY_LEVEL` (4) — so even a caller that reached the existing
apply gate would be refused by the gate, not only by the identity.

---

## 4. What it cannot do, stated as facts about code

| Attempt | Result | Where enforced |
| --- | --- | --- |
| Approve its own change | `403 selfApprovalRefused` | `plugins/selfEngineeringApi.ts` approve route |
| Apply a change to the real project | No route exists in the module; `applied: false` on every record | `plugins/selfEngineeringApi.ts`, `InternalEngineeringWorkflow` result type |
| Be used from another machine | Refused unless the peer is loopback **and** no proxy header is present | policy conditions 2–3 |
| Be used through a tunnel | Refused by the forwarding-header and `Host` conditions | policy conditions 3–4 |
| Be used from a hostile web page | Refused by `Origin` plus the route's same-origin check | policy condition 5, `isCrossOrigin` |
| Be enabled on a production runtime | Refused by the production/runtime condition | policy condition 6 |
| Leak a secret in status | Status returns names/booleans only; the test scans for key-shaped strings | `localDevelopmentIdentityStatus()` + test |

---

## 5. Where it sits in the identity chain (and why order matters)

`verifyRequestIdentity` checks the **real LÉLU session first**. Only if that fails does
it consider the local identity; if the local identity refuses, it continues to
Supabase and then refuses.

This ordering is a security property: enabling local development on a machine can
never change the attribution of an authenticated owner, and can never turn a refusal
into a grant. It is the difference between "an additional accepted path" and "a bypass".

---

## 6. Residual risks (named, not hidden)

1. **A malicious process running as the same OS user.** It can connect over loopback
   and, while the flag is set, use the sandbox. This is not a remote attacker and it is
   not a privilege escalation — the process could already run `git` and `tsc` on the
   same files. The flag is meant to be set only while developing.
2. **A local web page on loopback.** The `Origin` condition accepts loopback origins;
   the routes' same-origin check additionally requires the `Origin` **host:port** to
   equal `Host`, so `http://localhost:3000` cannot drive `127.0.0.1:5173`. Both checks
   are required; removing either weakens this.
3. **The flag left set on a shared machine.** The identity is still loopback-only and
   cannot apply, but the sandbox (and Groq credit, within the free tier) becomes usable
   by any local user. The startup log line names the flag for exactly this reason.
4. **No credential to revoke.** The mitigation is process-level: unset the flag and
   restart. This is stated in the status payload.

---

## 7. Evidence

- `tests/h1-4-local-development-identity.test.ts`: flag off / other values, loopback
  detection, admission, forwarded refusal, non-loopback peer/host/origin refusal,
  production/runtime refusal, no production-apply, status carries no secret, and the
  access gate admits the engineering surfaces on loopback while still refusing
  `/api/model` and any forwarded request.
- Live control: a runtime started **without** the flag refused `status` and `run`
  (`401`), 3/3 checks — `docs/missions/h1-4/evidence/demo-disabled.json`.
- Live control: the enabled runtime refused `X-Forwarded-For` (`401`) and a
  non-loopback `Host` (`403`) — `docs/missions/h1-4/evidence/demo-live.json`.
- Production chain: unchanged; see [IDENTITY-AUTHORIZATION-ARCHITECTURE.md](IDENTITY-AUTHORIZATION-ARCHITECTURE.md) §3.
