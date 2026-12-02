# H1.4 WP06 — Persistence migration roadmap

**Audit:** `scripts/h1-3/audit-persistence-couplings.ts` (re-run on this tree; output
identical to H1.3's, so no coupling was added or removed by H1.4)
**Inventory:** `docs/missions/h1-3/evidence/persistence-couplings.tsv` — **109 modules**
**This document does not migrate them.** It says which to migrate, in what order, and
which should deliberately not be migrated.

---

## 1. Where we actually are

H1.3 mediated eight domains behind one provider (`PersistenceProvider`):

`chat-history`, `thread-identity`, `workspace-layout`, `cosmos-spatial`, `neural-map`,
`user-preferences`, `agent-state`, `development-records`.

Everything else still reaches storage directly: **91** modules use `KvStore`,
**13** use `localStorage`, **2** use `localStorage` + `sessionStorage`, **1** uses
`sessionStorage`, and **2** mix `KvStore` with a web-storage API.

That number is not a to-do list. Converted indiscriminately it would be a large,
high-risk refactor of code that mostly works — exactly what the mission forbids.

---

## 2. Risk is not spread evenly

Distribution by area:

| Area | Modules | What it is | Why it ranks where it does |
| --- | --- | --- | --- |
| `src/app/scene/**` | 21 | presentation, scene state, panel flags | mostly UI state; some are genuine user data hidden in `localStorage` |
| `src/core/selfdev/**` | 10 | self-development records, self-test, change awareness | **high**: these are the records a mission is judged against |
| `src/core/cognition/**` | 10 | objectives, self-model, work queue, proactive engine | **high**: continuity of her own reasoning |
| `src/core/acquisition/**` | 6 | capability ledger, marketplace, knowledge base | medium: mostly operator-facing, but a ledger is durable evidence |
| `src/core/conversation/**` | 5 | turn bridge, learning ledger, collaboration | **high**: adjacent to the mediated chat path |
| `src/core/memory/**` | 4 | memory store and relations | **highest**: user-visible durability |
| `src/core/agentic/**` | 4 | approvals, reflections, tool stats | high: approval history is evidence |
| `src/core/{studio,runtime,proactive,identity,creative,cosmos}` | 3 each | feature stores | medium, depends on whether the data is user data or cache |
| `src/og/components/**` | 3 | `localStorage` in components | low: almost certainly UI preferences |
| everything else | 19 | singletons across 1–2 modules | case by case |

The `localStorage`/`sessionStorage` users are a different problem from the `KvStore`
users: `KvStore` is already the project's storage abstraction, so those are
*contract* migrations. Web-storage calls are *correctness* migrations — they behave
differently in a browser, a Node runtime and a test.

---

## 3. Priority order (P0 → P4)

Ranking criteria, in order:

1. **Data loss the user would notice** (durability of her memory, chat, approvals).
2. **Evidence a mission depends on** (self-development records, ledgers, reflections).
3. **Cross-domain reads** (a module whose data is read by a mediated domain).
4. **Migration cost** (schema exists? tests exist? one writer?).
5. **Not user data** (cache, UI flags) — these rank last regardless of count.

### P0 — durability and evidence (do first, one domain per change)

- `src/core/memory/**` (4) — her memory is the product.
- `src/core/conversation/**` (5) — adjacent to `chat-history`; a half-mediated
  conversation domain is the most confusing state to debug.
- `src/core/selfdev/**` (10) — the records H1.2/H1.3/H1.4 are evidenced from.
- `src/core/agentic/ApprovalGate.ts`, `DailyReflection.ts` (2 of 4) — approval history.

**Why first:** each is user-visible or mission-visible, each has a bounded writer set,
and each already has tests that can assert the contract.

### P1 — continuity of reasoning

- `src/core/cognition/**` (10) — objectives, self-model, work queue. Large, but
  read-mostly structures with clear keys; migrate behind one store per feature.
- `src/core/runtime/**` (3), `src/core/sync/**` (1), `src/core/observability/**` (2).

### P2 — operator-facing ledgers

- `src/core/acquisition/**` (6), `src/core/studio/**` (3), `src/core/tasks/**` (2),
  `src/core/workflows/**` (1), `src/core/tools/ExecutionLedger.ts`.

These are durable but not user-facing in the same way; migrate after the contract has
survived P0/P1 without new failures.

### P3 — feature stores, case by case

`identity` (3), `creative` (3), `cosmos` (3), `proactive` (3), `avatar` (2),
`workspace` (2), `interface` (2), and the remaining singletons. Each needs a direct
answer to: *is this user data or a cache?* If it is a cache, it does not need the
contract at all.

### P4 — presentation state (mostly should NOT migrate)

- `src/app/scene/**` (21) — a scene's panel positions, zoom and toggles are not records.
  Migrating them adds a write path and a failure mode for no durability gain.
- `src/og/components/**` (3) — `localStorage` for a window manager is the correct tool.

**Recommendation: leave P4 alone unless a specific key is proven to be user data.**
"Application-wide provider mediation" is not worth turning every toggle into a
persisted record.

### Explicitly out of scope

- **`LocalPersistenceProvider` defect.** It captures `browserStorage()` once in its
  constructor, so a runtime that mounts storage later silently writes to memory. H1.3's
  per-call resolution fixed streaming-deltas but broke the pre-H1.2 chat import, so it
  was withdrawn. **H1.4 preserves the defect unchanged** and does not touch that file.
  Remediation needs its own mission with the `h1-2-durable-continuity` import test as
  the acceptance gate.
- **`chatPersistence.ts`'s visible fallback** — the sanctioned exception recorded in
  H1.3; not a second authority.

---

## 4. How each migration must be done

A migration is acceptable only if all of these are true:

1. **One domain per change**, with the domain's name in the commit message.
2. **No behavioural change** beyond routing: same keys, same values, same ordering.
3. **A test that fails before and passes after** — asserting through the authority the
   store writes (H1.3's rule), never by reading a legacy key directly.
4. **A source guard** (like the eight mediated domains have) that stops the module
   re-importing `KvStore` directly.
5. **No new writes**: if the migration adds a write to satisfy the contract, it is a
   design change and needs its own review.
6. **The audit re-run** — `npx tsx scripts/h1-3/audit-persistence-couplings.ts` — must
   show the module gone and nothing new added.

---

## 5. What H1.4 changed here

- Preserved H1.3's eight mediated domains and its sanctioned exception.
- Did not modify `LocalPersistenceProvider` or any storage module.
- Re-ran the coupling audit: **109 modules, identical composition** (91 `KvStore`,
  13 `localStorage`, 2 + 2 mixed, 1 `sessionStorage`).
- Completed the outstanding full-suite run required by H1.3 (see
  [REGRESSION-REPORT.md](REGRESSION-REPORT.md)).
