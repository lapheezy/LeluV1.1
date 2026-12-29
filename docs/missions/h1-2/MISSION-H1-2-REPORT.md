# MISSION H1.2 — DURABLE CONTINUITY, PERSISTENCE INTEGRATION & AUTONOMOUS ENGINEERING VALIDATION

Date: 2026-11-29
Branch: `mission/h1-2-durable-continuity-engineering-validation`
Start: `mission/44-6-identity-security-persistence` @ `cbb2a80e`
Delivery commit (implementation + evidence): **`465eb8ac`**
Record commit (this file and the journal): the branch tip after it, shown by
`git log -1` and equal to the remote HEAD verified after push.
Canonical merge: **none** (by instruction)

A commit cannot contain its own hash. The delivery commit above is the one that
contains every source, test, script and measurement; this record is a separate
commit on the same branch, and both are on the remote after the push.

## 1. Verdict

| Gate | Result |
| --- | --- |
| **A — Durable continuity** | **PASS** |
| **B — Autonomous engineering** | **PASS (workspace-scoped)** |
| Overall | **PASS**, with the limitations in §7 |

Not a green blanket: persistence-provider integration is complete for chat and
audited for seven other domains (§5), the full test suite is **incomplete** in
this environment, and live Supabase is **not verified**. Those are stated in the
acceptance matrix rather than averaged into the result.

## 2. The central persistence defect, and the fix

44.6 found a 250 ms debounced-write window. Reading the code found something
worse than the window: `flush()` cleared `dirty` **before** writing and discarded
`KvStore.set()`'s boolean. A refused write (quota, private mode, sandboxed
iframe) was therefore never retried and looked saved.

Fixed by:

1. **`DurableWriter`** — clears `dirty` only after a confirmed write, keeps the
   value pending on failure, retries with bounded backoff, reports
   `pending/degraded/unavailable` honestly.
2. **Write-ahead journal** — every new message is journaled synchronously
   (~0.2 ms, independent of history) and the workspace snapshot follows at the
   turn's flush. The first design committed the whole workspace per message:
   327 ms at 40,000 messages. That was measured, rejected, and replaced.
3. **Message receipts** — `addMessage`/`upsertMessage` return
   `{durable, duplicate, state, revision, pending, error}`. `durable: false` is
   never presented as saved.
4. **Idempotency and ordering** — a message id is never appended twice; journal
   replay de-duplicates; order is send order.
5. **Interrupted turns** — a `processing` flag left by a dead process is cleared
   and counted, never resumed.

**Demonstrated data-loss window: 0 ms for message existence.** Proof:
`scripts/verify-durable-continuity.ts` — two OS processes, file-backed storage,
`SIGKILL` with no flush, second process recovers. 6/6 scenarios, `fetchCalls: 0`.

## 3. Snapshots, validation, recovery

- `SnapshotStore`: schema + version + revision + checksum, staging → commit →
  clear, one previous generation retained, quarantine for anything rejected.
  Interrupted commits are recovered from staging; corrupt commits fall back to
  the previous snapshot; newer versions are refused and preserved.
- `KvStore`: reads exact text (`getRaw`/`setRaw`); a backend that refuses a write
  is cleared so it cannot shadow a successful write with an older value.
- Workspace stages: validated at the **write** boundary (refused with a reason)
  and at **read** (migrate / repair / quarantine, never silent filtering).
- Cosmos objects: finite geometry, unique ids, parent existence and cycles
  checked; rejected objects quarantined with bytes, bad links repaired and
  counted, trash validated too.

## 4. Engineering status endpoint (44.6 §10)

`GET /api/engineer/status` answered 503 in identity-only mode because it
consulted only the token verdict. One `engineeringAuthority()` now decides for
both GET and POST: 503 only when no authority exists, 401/403 when an authority
exists and the caller fails it, 200 with the capability report otherwise. The
identity path performs the same verification and capability check as POST, so
the endpoint is not a softer door.

## 5. Persistence provider integration

Chat history is now genuinely provider-mediated:
`MultiChatStore → SnapshotStore → PersistenceStore (local) → KvStore`. The store
does not import `KvStore`. A test registers a failing provider and proves the
chat writes fail with it, so mediation cannot be faked.

The other seven domains are audited with their migration path and remain
`providerMediated: false` in `domainInventory.ts` — the inventory and its test
say so.

## 6. Branch custody

Fetched, not assumed. `cbb2a80e` is the correct foundation (contains
`83bf4f59` recalibration, `e2b581e9` 44-3, `52dc037a` WP21, `85000c80`
integration, `f354012a` main). `mission/h1-1-...` is an alias of `83bf4f59` with
0 unique commits.

- **44.4** (2 commits, sibling): **not merged** — it lacks the 44.6 identity
  files, so merging would delete the foundation. Re-port its repairs separately.
- **44.8** (13 unique commits): **not merged** — `merge-tree` reports exactly 6
  semantic conflicts in `plugins/modelApi.ts`, `UniverseChatWindow.tsx`,
  `MemoryBridge.ts`, `UsageBudgetGate.ts`, `ProviderResolver.ts`,
  `ClaimGrounding.ts`. Newer is not a reason.

Nothing was deleted, force-pushed or rewritten.

## 7. Autonomous improvement (Gate B)

Discovered by inspection, outside the brief's persistence objectives:

> `MultiChatStore.search()` re-tokenized every message of every conversation per
> call, and the Chat Universe calls it per keystroke.

Implemented an incrementally maintained inverted index
(`ConversationIndex`), built lazily on first search, updated only for the
conversations a mutation reports.

| History | Before p50 | After p50 | Speedup |
| --- | --- | --- | --- |
| 500 | 1.19 ms | 0.058 ms | **20.7×** |
| 7,200 | 16.41 ms | 0.908 ms | **18.1×** |
| 40,000 | 90.51 ms | 6.315 ms | **14.3×** |

Hit parity: identical at every size. Costs disclosed: first search builds the
index (3.8 / 34.2 / 228 ms) and memory is 2.7–53 MB at 40k (GC-dependent).
Verified by an independently authored oracle plus a separate naive scan; see
`INDEPENDENT-VERIFICATION.md`.

## 8. Checks actually run

| Check | Result |
| --- | --- |
| `npx tsc -b` | exit 0 |
| `npm run build` | exit 0 — `✓ built in 3.84s` |
| `oxlint` (31 changed files) | 0 warnings, 0 errors |
| New suites (30 cases) | 30/30 |
| Focused regression (10 suites, 97 cases) | 97/97 |
| Wider regression (11 suites, 128 cases) | 128/128 |
| Two-process crash proof | 6/6 |
| Search benchmark | parity at 3 sizes |
| `npm test` (full) | **terminated at 250 s — incomplete** |

No test was weakened. `tests/local-only-operation.test.ts` was updated to the new
versioned storage contract and **strengthened** (integrity stamp + restore).
`tests/mission-44-6-security-persistence.test.ts` now asserts chat is
provider-mediated and the other seven are not.

## 9. Limitations

1. **Full suite incomplete.** 225 focused tests pass; the repository-wide suite
   cannot finish inside the environment's 5-minute command limit. A regression
   in an unrun suite cannot be excluded here.
2. **Live Supabase not verified.** No project, account or credential exists in
   this environment. Offline/conflict behaviour is tested against the simulated
   transport.
3. **Provider integration is one domain.** Chat is done; seven are audited.
4. **`offline` and `remote unavailable` share `cloud_unavailable`.** Behaviour is
   correct; the label is coarse. Documented, not hidden.
5. **No fsync.** Power-loss durability is not claimed.
6. **In-app runtime not driven.** No browser/dev server here, so LÉLU's
   Engineering Studio did not perform the edit end-to-end; the real handlers were
   tested directly and the workspace toolchain performed the work.
7. **Index memory** is reported as a range; the heap measurement is GC-sensitive.

## 10. Next steps (not done here)

- Port 44.4's two repairs with their own acceptance run.
- Migrate the remaining persistence domains one at a time, starting with
  agent-state and workspace-layout.
- Give continuity a distinct `offline` state.
- Rebase 44.8 with an explicit resolution for each of its six conflicts, as its
  own mission.
- Run the full suite outside this environment.
