> **Reconciled 2026-12-02 (H1.5).** This report records the `b30da9` H1.4 line: the loopback development identity and the internal engineering loop. The *parallel* H1.4 line (runtime principal, scoped leases) is preserved as [MISSION-H1-4A-REPORT.md](MISSION-H1-4A-REPORT.md); its code arrives in this branch through H1.5.

# H1.4 — Internal autonomy access & runtime unblocking

**Branch:** `mission/h1-4-internal-autonomy-access-b30da9`
**Base:** H1.3 `556e44a7e8373302ecea7aedd4226f09aadf0535`
**Date:** 2026-12-02

---

## 1. What H1.3 left behind

H1.3 proved the application runs, the engineering HTTP runtime answers, and
operator authorization works **when a valid credential exists**. It also recorded
the exact boundary that stopped it:

> the chat and self-development workflow remain inaccessible behind Cloud Identity;
> the external harness performed all engineering changes; internal autonomy remains
> unproven. Gate A: **FAIL**.

Two things were missing, and they are different problems:

1. **A local runtime identity.** The engineering routes accept a Supabase session or
   the shared `LELU_ENGINEER_TOKEN`. On a development machine there is neither, so
   every in-app engineering call was refused. Creating an account was forbidden;
   weakening the production gate was forbidden.
2. **A path from "reasoning" to "a verified change".** Even with identity, nothing
   inside LÉLU's own runtime accepted an objective, read her source, proposed a
   patch, verified it in isolation, and stopped for the owner. That loop existed
   only in the hands of an external agent.

H1.4 builds both, and demonstrates the second through the first.

---

## 2. What was built

### 2.1 A local development identity (WP02)

`src/core/access/LocalDevelopmentIdentity.ts` — a **policy**, not a credential. There
is no token, cookie or account in it. The identity is "this request arrived on
loopback, at a development runtime, with the owner's explicit opt-in", and it exists
only when `LELU_LOCAL_DEV_IDENTITY=1`.

Six conditions must all hold: the flag is exactly `"1"`; the socket peer is loopback;
**no forwarding header of any kind** is present; the `Host` header, if present, is
loopback; the `Origin` header, if present, is loopback; and the environment does not
claim to be production on a runtime this project actually serves (`vite-dev`,
`node-server`).

Its capability list is closed and deliberately omits production apply. Approval and
application remain on the owner's authenticated session.

It is wired into the **existing** identity chain, not around it:
`plugins/engineerIdentity.ts` gained one provider (`"local-development"`) *after* the
LÉLU session check and *before* Supabase, so a real session always wins and enabling
the flag can never downgrade an authenticated owner's attribution.

### 2.2 Reasoning from inside the runtime (WP03)

`src/core/engineering/InternalEngineeringReasoner.ts` connects LÉLU's **existing free
Groq configuration** — her credential chain (`resolveProviderCredentials("groq")`, the
same `GROQ_API_KEY` / `_1.._n` slots), her endpoint registry (`endpointUrl("groq", …)`)
and her model resolver (`resolveModel("groq")`). No Anthropic, no LangChain, no
LangGraph, no paid API, no new dependency.

The browser provider *class* is not imported, and the reason is measured rather than
assumed — see [REASONING-INTEGRATION.md](REASONING-INTEGRATION.md) §3.

### 2.3 The internal engineering loop (WP04)

`src/core/engineering/InternalEngineeringWorkflow.ts` implements the ten steps the
mission names: receive → inspect → analyse → propose → stage in an isolated copy →
syntax → tests → typecheck → read the real failure and revise once → diff → request
owner approval.

It is a pure module: no Node APIs, no filesystem, no network. Every side effect is a
dependency (`CopyFactory`, `ReasonFn`), which is why the loop is testable without a
provider or a browser. **It has no apply path and no approval path.** That is
structural: the result type has no "applied" capability, and the HTTP approve route
refuses this identity.

### 2.4 An isolated working copy (WP04)

`plugins/isolatedCopy.ts` copies the **tracked** source (`git ls-files` over `src`,
`tests`, `plugins`, `scripts`, config) into
`.lelu-runtime/self-engineering/workspaces/<runId>/`, symlinks the existing
`node_modules` (no second install), and runs the checks there. The real tree is never
written.

The full 5.3 GB repository is *not* copied — the archive of tracked source is ~32 MB.
That is a deliberate reduction with a stated bound: the checks that run are the ones
that need source, tests, config and a module tree.

### 2.5 The HTTP surface (WP02/WP04)

`plugins/selfEngineeringApi.ts` mounts three routes on both real runtimes
(`vite-dev` via `vite.config.ts`, `node-server` via `server.ts`):

| Route | What it does |
| --- | --- |
| `GET /api/self/engineering/status` | identity-gated; reports runtime, authority, identity capabilities, reasoning provider (names only), workflow steps |
| `POST /api/self/engineering/run` | `{ objective }` → runs the loop, persists the run + attribution trail, returns the diff and approval request |
| `POST /api/self/engineering/approve` | owner-only; records a decision bound to the patch hash, **never applies** |

Same-origin check, 8 KB body cap, 2,000-character objective cap, serialized runs
(one at a time per process), and no credential ever appears in a response.

### 2.6 Attribution (WP05)

Every run returns and persists an attribution trail naming **which component acted**:
`lelu-reasoning`, `lelu-tool-execution`, `automated-validation`, `human-approval`.
`external-harness` exists in the type and is recorded only when the workflow itself is
refused for having no reasoner — i.e. it is never attributed work LÉLU did.

See [AUTONOMY-ATTRIBUTION.md](AUTONOMY-ATTRIBUTION.md).

---

## 3. The demonstration (WP07)

Run through the **actual LÉLU runtime** (`npx vite`, `vite-dev`, port 5173) with
`LELU_LOCAL_DEV_IDENTITY=1`, driven over HTTP by
`scripts/h1-4/demonstrate-autonomy.ts` — an observer that performs nothing itself.

**21 of 21 checks passed.** The run (`internal-mx5k4ah4-3rguwl`):

- received an objective about `src/core/engineering/EngineeringAccess.ts`;
- inspected that real file in the isolated copy;
- explained the issue in its own words;
- proposed a plan and a two-file edit set;
- staged it in `.lelu-runtime/self-engineering/workspaces/internal-mx5k4ah4-3rguwl`;
- ran syntax, the new test, and a strict TypeScript check — **all three passed**;
- produced a reviewable 20-line diff over 2 files;
- stopped at `awaiting-approval` with `selfApproved: false`;
- refused its own approval (`403 selfApprovalRefused`).

The proposed test file does **not** exist in the real project afterwards. Full
transcript: [evidence/demo-live.json](evidence/demo-live.json),
[evidence/demo-live.md](evidence/demo-live.md).

Negative controls: a request carrying `X-Forwarded-For` was refused (`401`), a request
with a non-loopback `Host` was refused (`403`), and a runtime started **without** the
flag refused both status and run (`401`, 3/3 checks) — see
[evidence/demo-disabled.json](evidence/demo-disabled.json).

---

## 4. Defects found and repaired on the way

These were found by building the pathway, not by guessing. Each is repaired in
production code, with a test where the behaviour is testable.

1. **Truncated edits corrupted large files.** The model is shown at most 4,600
   characters of a file, but edits were applied to that window and written back as
   the whole file — silently deleting everything after it. No check could ever pass
   on a file larger than the window. Now the whole file is kept and only the
   *prompt* is bounded. Pinned by
   `an edit to a file larger than the prompt window keeps the whole file`.
2. **The revision pass asked for full file content it had never shown.** It now uses
   the same search/replace contract as the first pass, applied to the current content.
   Pinned by `a real check failure is read, and one revision is driven by it`.
3. **The Vite dev runtime never loaded `.env.local` into `process.env`.** Reasoning
   would report "not configured" on the runtime LÉLU is usually started with. The API
   plugin now fills only names the process does not already have, using the project's
   existing loader.
4. **Vite watched the isolated copies.** A run's `tsconfig.json` change made the dev
   server clear its cache and full-reload mid-run. `.lelu-runtime` is now ignored by
   the watcher.
5. **A failed provider load poisoned every later run** (a memoised rejected promise).
   The memoisation is gone with the loader; failures are per-call.

---

## 5. What is proven, and what is not

**Proven (this branch, this machine):**

- LÉLU's own runtime receives an objective and completes the loop through a verified
  change and a reviewable diff.
- Reasoning is hers (free Groq, named provider and model in the result), and her
  tool execution and the commands' verdicts are attributed separately.
- The local identity is loopback-only, refuse-forwarded, production-refusing, and
  cannot approve or apply.
- The production chain is unchanged for everyone who is not on this machine with the
  flag set: no credential path was removed, narrowed or bypassed.
- Typecheck (`tsc -b --force`) is green; the new suites and every existing suite this
  mission touched pass (see [REGRESSION-REPORT.md](REGRESSION-REPORT.md)).

**Not proven here:**

- No owner session exists in this environment, so the *approval* half of the loop was
  exercised only as a refusal. Applying an approved change stays on the owner's L5
  path and was not executed.
- The demonstration ran on `vite-dev`. The same plugin is mounted on `node-server`,
  but the live run was not repeated there (`node-server` serves a built `dist/`).
- The full suite's pre-existing failures remain exactly that — pre-existing; the
  numbers are in the regression report.

---

## 6. Verdicts

| Work package | Verdict |
| --- | --- |
| WP01 identity & authorization audit | **Done** — chain mapped, overlaps named ([architecture](IDENTITY-AUTHORIZATION-ARCHITECTURE.md)) |
| WP02 local development identity | **Done** — policy, six conditions, refuse-by-default, tested |
| WP03 connect existing reasoning | **Done** — her Groq configuration, verified live |
| WP04 internal engineering execution | **Done** — ten steps, isolated copy, no apply path, stops for owner |
| WP05 autonomy attribution | **Done** — per-component trail, external harness excluded |
| WP06 persistence & reliability | **Done** — H1.3 preserved, single-runner regression, prioritised roadmap |
| WP07 acceptance demonstration | **Done** — 21/21 through the real runtime |
| WP08 security & release | **Done** — matrix with evidence ([matrix](SECURITY-ACCEPTANCE-MATRIX.md)) |

**Gate A (genuine internal execution):** PASS for the pathway and the demonstrated
loop. The one step that necessarily remains outside is the owner's decision itself,
which is the boundary the mission asked to preserve.

**Gate B (security):** PASS on the conditions that were testable here; production
authentication is untouched and the local identity is unreachable remotely.

**Gate C (release readiness):** CONDITIONAL — the pre-existing failing suites are
unchanged, and applying an approved change was not executed because it requires the
owner's authenticated session.

---

## 7. Reading order

1. [IDENTITY-AUTHORIZATION-ARCHITECTURE.md](IDENTITY-AUTHORIZATION-ARCHITECTURE.md)
2. [LOCAL-DEVELOPMENT-IDENTITY-SECURITY.md](LOCAL-DEVELOPMENT-IDENTITY-SECURITY.md)
3. [REASONING-INTEGRATION.md](REASONING-INTEGRATION.md)
4. [INTERNAL-EXECUTION-EVIDENCE.md](INTERNAL-EXECUTION-EVIDENCE.md)
5. [AUTONOMY-ATTRIBUTION.md](AUTONOMY-ATTRIBUTION.md)
6. [PERSISTENCE-MIGRATION-ROADMAP.md](PERSISTENCE-MIGRATION-ROADMAP.md)
7. [SECURITY-ACCEPTANCE-MATRIX.md](SECURITY-ACCEPTANCE-MATRIX.md)
8. [REGRESSION-REPORT.md](REGRESSION-REPORT.md)
9. [DEMONSTRATION.md](DEMONSTRATION.md)
