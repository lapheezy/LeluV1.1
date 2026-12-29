# H1.2 — SYNCHRONIZATION AND CONFLICT RESOLUTION

## 1. The authority that already existed

`src/core/sync/ContinuityTypes.ts` (Mission 14.4) defines the reconciliation
contract for six authorities — projects, conversations, knowledge,
knowledgeGraph, spatialObjects, cosmosNavigation — with:

- a monotonic `localRevision` per record, never reused, even after a conflict;
- `lastSyncedRevision` / `lastSyncedHash` / `cloudRevision`;
- a durable **outbox** with an `idempotencyKey` per unsynchronised revision;
- an explicit **conflict record** with both sides, instead of an overwrite;
- `ContinuitySyncState` with nine values.

H1.2 did **not** create a second sync model. WP05's rule — no duplicate
authorities, no parallel implementations — applies most sharply here.

## 2. Required states → actual states

| Required | `ContinuitySyncState` | Behaviour |
| --- | --- | --- |
| Local-only | `local_only` | written locally, no cloud copy observed |
| Pending synchronization | `pending_upload` | outbox operation exists, durable |
| Synchronizing | `uploading` | attempt in flight |
| Synchronized | `synced` | cloud ACK verified for **this** revision |
| Offline | `cloud_unavailable` (see §4) | local writes continue |
| Conflict detected | `conflict` | both versions stored, neither chosen |
| Recovery required | `retry_required` | attempt failed, local state intact |
| Remote unavailable | `cloud_unavailable` | transport unreachable |
| Authentication required | `authentication_required` | credential refused/absent |

An extra `pending_download` exists for a cloud revision observed but not yet
applied. That is beyond the required set, not a substitute for it.

## 3. What the existing evidence already proves

`tests/continuity-sync.test.ts` (passing on this branch, part of the 189-test
focused run):

- **offline local write is durable and the outbox survives a reload** — a local
  write while the transport requires authentication is not lost and is retried
  after restart.
- **a stale acknowledgement cannot mark a newer local revision synchronized** —
  a late ACK for revision N does not clear the outbox for revision N+1. This is
  the "no false synchronized indicator" requirement, tested rather than
  asserted.
- **a lost acknowledgement is retried without duplicating the cloud record** —
  the `idempotencyKey` is what makes the retry safe.
- **concurrent local and cloud edits create a visible conflict and keep both
  versions** — `conflict.local.data.name === "Local edit"` and
  `conflict.cloud.data.name === "Cloud edit"`. Nothing picks the newest
  timestamp silently.
- **append-only messages merge without losing either side**, and the merge is an
  explicit resolution (`resolveConflict(..., "merge")`), not a default.
- **KnowledgeGraph reconciliation is idempotent and preserves node identity.**
- **a concurrent spatial transform becomes a resolvable conflict, not a
  duplicate object.**
- **a hydrated cloud record is adopted on first sync instead of becoming a false
  conflict** — first observation is not a conflict.
- **a local edit made before engine start is rebased onto the observed cloud
  revision.**

## 4. Honest gaps

1. **`offline` and `remote unavailable` share `cloud_unavailable`.** Behaviour is
   correct in both cases (local writes durable, outbox preserved, no false
   "synchronized"), but the state does not tell an operator which one it is. The
   fix is a distinct `offline` derived from the runtime's connectivity signal,
   and it needs its own test; it was not rushed into this mission.
2. **No remote provider is configured or reachable in this environment.** The
   two-device reconnect path is exercised against the simulated transport, not a
   live Supabase project. That is an environment limitation, not a design claim:
   see `ACCEPTANCE-MATRIX.md`.
3. **Chat history is not yet a continuity authority.** It signals conversation
   changes to `ContinuityEngine` (`noteContinuityChange`) but the outbox does not
   carry messages. Migrating it is a real next step and is listed in
   `PERSISTENCE-PROVIDER-INTEGRATION.md`.

## 5. Conflict policy

There is no universal "newest wins" rule anywhere in the contract:

- an append-only log merges both sides;
- a document with two real edits produces a conflict record and a human/LÉLU
  choice (`keep_local`, `keep_remote`, `merge`);
- a spatial transform conflict keeps both transforms until resolution;
- a stale ACK cannot resolve anything.

The one place a timestamp decides is `mergeRemote` for remote copies that are
strictly newer than the local record and have no local unsynchronised revision —
which is adoption of an unrelated change, not conflict resolution. That is
stated in `MultiChatStore.mergeRemote`, and a record with a local pending
revision goes through the outbox instead.
