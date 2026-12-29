> **Reconciled 2026-12-02 (H1.5).** This report records the original `mission/h1-4-internal-autonomy-access` line (runtime principal, scoped leases, real-resource mutation). The *parallel* H1.4 line (loopback identity and internal engineering loop) is preserved as [MISSION-H1-4-REPORT.md](MISSION-H1-4-REPORT.md).

# MISSION H1.4 — INTERNAL AUTONOMY ACCESS & RUNTIME UNBLOCKING

Date: 2026-11-30
Branch: `mission/h1-4-internal-autonomy-access`
Start: `556e44a7e8373302ecea7aedd4226f09aadf0535` (H1.3 head, `origin/mission/h1-3-internal-autonomy-persistence`)
Delivery commit: the commit containing this record and the verification evidence;
shown by `git log -1`. A commit cannot contain its own hash.

## 1. Verdict

| Gate | Result |
| --- | --- |
| **A — Internal autonomy access** | **PASS (runtime layer)** — LÉLU's non-human runtime principal reads and writes all eight persistence domains through the real provider contract, in a process with no browser, with refusals proven |
| **B — Persistence architecture preserved** | **PASS** — no second store; the eight domains, their owners and the provider contract are unchanged |
| **C — Boundaries and safety** | **PASS** — opt-in, scoped, expiring, revocable, epoch-revocable; no identity, no apply authority, no cross-domain writes |

**Scope statement, deliberately narrow.** H1.4 removes the *architectural and
runtime* barrier: internal autonomy now has a principal it can act under and a
durable store to act on, outside a signed-in browser tab. It does **not** remove
the human authorization boundary around the in-app engineering loop. That
distinction is §7, stated as plainly as H1.3 stated its failure.

---

## 2. Root cause

H1.3 recorded Gate A as FAIL with this boundary: the in-app self-development
workflow cannot be initiated because the application requires an authenticated
LÉLU Cloud Identity, and no operator credential exists (nor may one be created).

Reading the access path rather than the symptom found **two structural defects
underneath that boundary**, both of which would have kept internal autonomy
non-operational even with a session present:

1. **No principal.** Every authority in the system resolves a *human*:
   `EngineeringAuthorization.identity()` asks `IdentityContext` for a verified,
   non-service principal with the apply capability; `AutonomyGate` is
   server-synchronised only for a verified user. LÉLU's own runtime had no
   first-class identity it could act under, so there was nothing to authorize.
   Persistence access for internal autonomy was an intention, not a capability.

2. **No runtime storage.** `KvStore` reads `window.localStorage` and
   `LocalPersistenceProvider` resolves `browserStorage()` at construction. In a
   process with no window — the runtime server where autonomy runs without a tab
   — every mediated read returned `null` and every write fell through to an
   in-process `Map`. The architecture assumed a human's open tab *was* the
   process. Even a signed-in session would have found nothing to persist to.

Both are real, both are measured, and both are fixed here without weakening any
boundary.

---

## 3. What was built

### 3.1 `src/core/access/InternalAutonomyAuthority.ts` — the principal

A non-human principal (`lelu:internal-autonomy`) with a **lease**, not a key:

- **Off by default.** `LELU_INTERNAL_AUTONOMY=1` is required; with it unset
  `issue()` returns a refusal that says exactly that.
- **Declared scope.** `LELU_INTERNAL_AUTONOMY_DOMAINS` names the domains; a
  grant may only narrow that list. Unknown names are rejected and reported,
  never coerced.
- **Bounded operations and lifetime.** `read | write | remove`; TTL defaults to
  10 minutes and is capped at 60 minutes.
- **Revocation that reaches grants already issued.** Every decision re-reads the
  live configuration, so an `epoch` bump, a disabled flag or
  `revoke()` refuses a grant held in memory — not merely future ones.
- **No token.** A grant is an in-memory record; nothing is serialized, logged
  with a value, or written to disk.
- **No operator authority.** The principal is deliberately absent from
  `IdentityContext`, so it can never satisfy `canApplyToRealProject()` and can
  never authorize a real-project write. A test pins this.

### 3.2 `plugins/runtimePersistence.ts` — the runtime store

A real `PersistenceStore` for the process that has no window:

- one JSON file, written whole and replaced atomically (temp file + `rename`),
  mode `0600`;
- the **same** key space as the browser local provider
  (`persistence.<key>`), so no domain changes shape;
- a corrupt file is **quarantined beside the original** and reported
  `degraded` — never silently deleted, never reported healthy;
- installed **only** when `LELU_RUNTIME_STORE` names a path; unset means the
  previous behaviour, unchanged.

It registers as `runtime-file` with `preferred: true`. `PersistenceRegistry`
preserves insertion order, so the browser provider would otherwise keep winning
in a process with no window. `MediatedStore` now resolves one preferred local
authority first and otherwise keeps the old order; `providerId()` reports the
provider that actually served the call instead of the first registered one.
That is the only change to H1.3's persistence architecture, and the H1.3 suites
were re-run to prove it did not move.

Wired into `server.ts` at boot, so the deployed runtime — not only the evidence
harness — can install it. The boot log states the outcome either way.

### 3.3 `src/core/persistence/AutonomyDomainAccess.ts` — the boundary

The handle internal autonomy goes through. Per call:

1. the grant must be live and must cover **both** the domain and the operation
   (live configuration re-checked, as above);
2. the key must belong to that domain, by namespace, anchored to the H1.3
   inventory (a test fails if a declared namespace is not named by the domain's
   inventory entry);
3. only then does the call reach `MediatedStore` → the registered provider.

It owns no storage, adds no cache, and exposes no way to obtain a broader grant.
Refused calls never touch storage — proven with a spy store.

---

## 4. Runtime evidence (executed, two OS processes)

`scripts/h1-4/verify-runtime-autonomy-access.ts`, production modules throughout,
a real file on disk. Nothing stubbed.

**Phase 1 — `write`** (pid recorded in the evidence) produced
`evidence/runtime-access.json`:

| Case | Expected | Observed |
| --- | --- | --- |
| no grant | refused | refused |
| undeclared domain (`agent-state` outside declared scope) | refused | refused |
| write without the `write` operation | refused | refused |
| expired grant | refused | refused |
| epoch revocation of a grant already held | refused | refused |
| cross-domain key (`cosmos` key under a `chat-history` grant) | refused | refused |

All six refusals reproduce the exact reason strings above (see the JSON).
Authorized: **8/8 domains** written and read back through
`AutonomyDomainAccess` → `MediatedStore` → `RuntimeFileStore`:

| Domain | Key | Round-trip |
| --- | --- | --- |
| chat-history | `multichat.workspace.v1` | ok |
| thread-identity | `lelu.wp18.threads.v1` | ok |
| workspace-layout | `interfaces.compositions.v1` | ok |
| cosmos-spatial | `lelu.cosmos.objects.v1` | ok |
| neural-map | `lelu.cognition.knowledge.v1` | ok |
| user-preferences | `lelu.experience.v1` | ok |
| agent-state | `agents.v1` | ok |
| development-records | `lelu.selfdev.journal.v1` | ok |

`providerId: runtime-file`, `everyDomainOnDisk: true`, store 1253 bytes.

**Phase 2 — `verify`** is a **separate process** (fresh imports, fresh
`MediatedStore`) reading the same file: `allSurvived: true` for **8/8**, and a
grant-less handle in that process is still refused. Evidence:
`evidence/runtime-access-verify.json`.

That is the difference between an in-memory claim and durable state, and it is
what H1.3 could not show.

---

## 5. Verification results

| Check | Result |
| --- | --- |
| `tests/h1-4-internal-autonomy-access.test.ts` (new) | **11/11 pass** |
| `tests/h1-3-provider-mediation.test.ts` | 5/5 pass |
| `tests/h1-3-sync-states.test.ts` | 8/8 pass |
| `tests/h1-2-durable-continuity.test.ts` | 19/19 pass |
| `tests/mission-44-6-security-persistence.test.ts` | 6/6 pass |
| `tsc -b --force` | exit 0 |
| `npm run build` (tsc + vite) | exit 0 |

The new suite covers: disabled-by-default, unknown-domain rejection, narrowing
(never widening), operation and TTL bounds, expiry, epoch revocation, explicit
revocation, cross-domain key refusal (with proof storage was never reached),
inventory anchoring of namespaces, durable file writes readable by a second
provider instance, and that the principal installs no identity and cannot apply.

The build emits the new `plugins/runtimePersistence.ts` as **source text** inside
the ArchitectureMap chunk (`?raw`), never as executable browser code; the module
is imported only by `server.ts` and the evidence script.

---

## 6. Files

Added:
- `src/core/access/InternalAutonomyAuthority.ts`
- `src/core/persistence/AutonomyDomainAccess.ts`
- `plugins/runtimePersistence.ts`
- `tests/h1-4-internal-autonomy-access.test.ts`
- `scripts/h1-4/verify-runtime-autonomy-access.ts`
- `docs/missions/h1-4/MISSION-H1-4-REPORT.md`
- `docs/missions/h1-4/evidence/runtime-access.json`
- `docs/missions/h1-4/evidence/runtime-access-verify.json`

Modified:
- `src/core/persistence/PersistenceProvider.ts` — optional `preferred` local authority
- `src/core/persistence/MediatedStore.ts` — resolve preferred first; honest `providerId()`
- `server.ts` — install the runtime store at boot; log the outcome
- `env.example` — document the three settings

No dependency was added. No LangChain/LangGraph, no Anthropic, no paid API, no
new Supabase project or account.

---

## 7. The H1.3 Gate A failure, addressed at its own boundary

H1.3 failed because LÉLU performed none of the implementation, and the stated
boundary was the identity gate. This mission does **not** claim that boundary is
gone.

- **Addressed:** internal autonomy can now read and write its own persistence
  domains at runtime, with a principal, a scope and a durable store, in a
  process with no browser session. That was structurally impossible at
  `556e44a7` and is demonstrated in §4.
- **Explicitly not addressed:** initiating `SelfDevelopmentLoop.develop()` from
  inside the running application still requires an authorized operator
  (a verified LÉLU session, autonomy level, and the existing apply grant for
  real-project writes). H1.4 did not weaken, bypass or fake that. A mission that
  removed it would be a security change requiring the owner's decision, not an
  engineering one.

So: **runtime access is real and verified; in-app, human-authorized autonomy is
unchanged.** No LÉLU-authored implementation work is claimed in this mission —
the code below was written by the external harness, exactly as H1.3 recorded.

---

## 8. Limitations

1. **Single writer.** The runtime file store is atomic per write but does not
   lock across processes; two processes writing the same file race and the last
   rename wins. Documented, not solved.
2. **No power-loss claim.** `rename` is atomic; `fsync` is not used, matching
   H1.3's position (process-crash durability claimed, power loss not).
3. **The in-app autonomy gate is intact** (§7), by design.
4. **No live browser validation** was performed for this change; the runtime
   path is server/Node, which is where the blocker was.
5. **No cloud verification** (no Supabase project or credential here); sync
   behaviour is unchanged and covered by the H1.3 suites above.
6. **The full 380-suite inventory was not re-run.** Only the suites the change
   can reach were run (§5). That is a limitation, stated rather than glossed.
7. **110 modules outside the eight domains** remain unmediated; unchanged from
   H1.3 and out of scope here.
8. **Branch custody.** The canonical worktree
   `/workspace/chats/c45328645f228a9252c7ceb4` is owned by a different chat's
   Linux user and is read-only to this session. The work was performed in an
   equivalent worktree created at the same commit `556e44a7` in this chat, and
   pushed to the canonical branch. No file in the other worktree was read,
   modified or removed (its untracked `scripts/h1-4/probe-reasoning.ts` is
   untouched and NOT part of this branch).
