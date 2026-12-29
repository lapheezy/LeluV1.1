# H1.2 — CHAT DURABILITY

## 1. The defect, exactly

`src/core/multichat/MultiChatStore.ts` wrote conversations through a 250 ms
coalescing window. Coalescing itself was justified: a token stream produced
384 `setItem` calls and 670 KB of writes for one short turn, blocking the main
thread for 34.9 s of a 36.8 s turn. The defect was not the window; it was what
the window's failure path did.

Before:

```ts
public flush(): void {
  if (this.pendingWrite !== null) { clearTimeout(this.pendingWrite); this.pendingWrite = null; }
  if (!this.dirty) return;
  this.dirty = false;                 // cleared BEFORE the write
  this.kv.set(KEY, { conversations: this.cache ?? this.readAll(), activeId: this.activeId });
}                                     // result ignored

private scheduleWrite(): void {
  ...
  this.dirty = false;                 // same ordering, same blindness
  this.kv.set(KEY, { ... });
}
```

`KvStore.set()` returns `boolean` — `false` when every backend refused the
write (quota, private mode, sandboxed iframe). The store discarded that boolean
and had already declared itself clean. Consequences:

1. a refused write was **never retried**;
2. in-memory state claimed to be saved, so every surface that could see it
   reported success;
3. the next reload started without the message, with no record that anything
   had been attempted. That is silent data loss.

A second, subtler hole: `KvStore.get()` read the first backend that answered.
`KvStore.set()` wrote to every backend and ignored per-backend failure. If
localStorage refused (quota) while sessionStorage accepted, localStorage kept
the **old** value and reads preferred it — a successful write read back as its
own predecessor ("saved, then reverted on reload").

A third: a new assistant message and a user message were both coalesced, so a
process killed within 250 ms of a send lost the message that had been shown as
sent.

## 2. What replaced it

### 2.1 One write policy — `src/core/persistence/DurableWriter.ts`

- `commit(value)` writes synchronously and returns a receipt. `durable: true`
  only when the store confirmed the write.
- `mark(value)` coalesces (streaming growth), `flush()` writes now.
- **`dirty` is cleared only by a successful write.** A failure keeps the value
  pending, records the error, increments `failedWrites`, and retries on a
  bounded exponential backoff. After the retry budget it stops spinning and
  reports `degraded`/`unavailable` — never `durable`.
- `status()` exposes `pendingWrites`, `lastDurableAt`, `lastAttemptAt`,
  `lastError`, `failedWrites`, `successfulWrites`, `revision`, so no UI has to
  guess.
- `whenDurable(timeout)` resolves when the pending value lands, or honestly
  returns `false`.

### 2.2 Durability points, not durability everywhere

| Event | Write | Why |
| --- | --- | --- |
| New user message (`addMessage`) | **synchronous commit** | a sent message must exist on disk before it is reported sent |
| New assistant message (`upsertMessage`, first sight of an id) | **synchronous commit** | the reply exists as soon as it starts |
| Growth of an existing message (streamed deltas) | coalesced (250 ms) | the message already exists; only added text waits |
| Rename, pin, archive, link, tag, project, processing flag | coalesced | cheap, reversible, and a flush follows on lifecycle events |
| Boot seed (first conversation) | **synchronous commit** | losing it means booting empty |
| Pre-H1.2 import | written through the snapshot store | one authority, validated |

Lifecycle flush is retained (`beforeunload`, `pagehide`, `visibilitychange`),
now with a receipt and a retained-dirty failure path.

### 2.3 Idempotency and ordering

- `addMessage` refuses an id already present and returns
  `duplicate: true`. A retried send (or a replay after a crash) cannot
  double-post.
- Restored message ids are de-duplicated during validation.
- Ordering is send order: messages are appended, never re-sorted by timestamp,
  so a late-arriving network message cannot jump ahead of the conversation it
  answers. `scripts/verify-durable-continuity.ts` asserts `0..19` order after
  a SIGKILL.

### 2.4 Interrupted turns

A conversation left with `processing: true` by a dead process is cleared on
boot and counted (`recoveryReport().interruptedTurns`). No execution is
resumed: a restored record is not a running turn (see `COSMOS-CONTINUITY.md`).

## 3. Where the bytes are

```
MultiChatStore
  → chatWorkspaceSnapshotStore()      src/core/multichat/chatPersistence.ts
    → SnapshotStore                    schema, revision, checksum, staging,
      → PersistenceStore (local)       previous, quarantine
        → KvStore                      localStorage → sessionStorage
```

Stored key: `lelu.persistence.multichat.workspace.v1` (provider namespaces
`persistence.`, KvStore adds `lelu.`). The pre-H1.2 key
`lelu.multichat.workspace.v1` is imported once when the snapshot is empty and
left in place as a rollback copy; it is never written again.

`durability().storage` reports `{ provider: "local", raw: true }`. If no
registered provider exposes text access, the fallback adapter writes the same
final key and reports `provider: "kvstore-direct"` — it does not claim
mediation it does not have.

## 4. Measured data-loss window

| Case | Window | Evidence |
| --- | --- | --- |
| Message existence (user or assistant) | **0 ms** | committed before `addMessage`/first `upsertMessage` returns |
| Last streamed text growth of an existing message | **≤ 250 ms** (the coalescing interval) | measured flush in the verifier: 0.73 ms |
| Metadata (title, pin, tags) | ≤ 250 ms | coalesced, flushed on lifecycle |

`scripts/verify-durable-continuity.ts` is a two-process proof: a child writes
through the real store over file-backed storage and is `SIGKILL`ed without
flushing; a second process boots and reads. Result: **6/6 scenarios** (single,
rapid ×20, two threads, workspace transition, storage failure, streaming
growth), `fetchCalls: 0`.

## 5. Tests

`tests/h1-2-durable-continuity.test.ts` (13 chat/snapshot/workspace cases,
part of 29/29 passing):

- a message is durable before `addMessage` returns and survives a reload;
- a failed write is `durable: false`, stays pending, retries, lands, and the
  pending count returns to 0;
- the same message id twice yields one bubble (`duplicate: true`);
- several threads keep their own messages and order across a reload;
- an interrupted turn is cleared and counted, not resumed;
- the pre-H1.2 key is imported once and kept.

## 6. Limits, stated plainly

- localStorage has no `fsync`. The promise is "survives reload, tab close and
  process death", not "survives power loss mid-flush".
- Two tabs writing the same key race; the last commit wins and the revision
  makes the overlap visible. No cross-tab lock was added.
- A message can be durable while its *latest streamed text* is up to 250 ms
  behind. That is a display-freshness bound, not a message-loss bound.
