# H1.2 — PERSISTENCE PROVIDER INTEGRATION

## 1. What 44.6 established, and what it did not

44.6 made `LocalPersistenceProvider` delegate to `KvStore` and documented eight
application persistence domains. It was careful in one respect and incomplete in
another:

- **careful**: it recorded `providerMediated: false` for every domain, because
  application stores called `KvStore` directly and the provider was a facade.
- **incomplete**: it left that as the end state rather than beginning the
  integration, so "the provider contract is the common interface" was still a
  statement about a contract nobody used.

H1.2 changes exactly one domain — the one where the cost of getting it wrong is
highest — and leaves the rest honestly marked.

## 2. Chat history: provider-mediated for real

```
MultiChatStore
  → chatWorkspaceSnapshotStore()          resolves the provider once
    → SnapshotStore                       envelope, staging, recovery
      → PersistenceStore                  read/write/readRaw/writeRaw/remove
        → LocalPersistenceProvider        id "local"
          → KvStore                       localStorage → sessionStorage
```

Evidence that this is not a wrapper:

- `MultiChatStore` no longer imports `KvStore` at all.
- The workspace is read through `provider.readRaw()` and written through
  `provider.writeRaw()`; the snapshot's checksum is computed over the bytes the
  provider hands back.
- `durability().storage` reports `{ provider: "local", raw: true }`, and the
  test suite asserts it. If resolution ever falls back to calling KvStore
  directly, it reports `provider: "kvstore-direct"` instead — the fallback is
  visible, not disguised.
- `tests/h1-2-durable-continuity.test.ts` registers a *failing* provider and
  proves the chat store's writes fail with it. A store that bypassed the
  provider would keep succeeding, so the test fails if mediation is fake.

Storage contract change: `lelu.multichat.workspace.v1` →
`lelu.persistence.multichat.workspace.v1`, wrapped in a versioned envelope. The
old key is read once for migration and **never removed** (rollback copy), which
`tests/local-only-operation.test.ts` pins.

## 3. The other seven domains — audited, unchanged, with their path

| Domain | Authority today | Locally durable | Provider-mediated | Migration path |
| --- | --- | --- | --- | --- |
| `thread-identity` | `SurfaceContinuity`, `ThreadObjects` (KvStore) | yes | no | wrap in `SnapshotStore`, same three keys, then read through `PersistenceStore` |
| `workspace-layout` | `InterfaceCompositionStore`, `WorkspaceStewardStore` (KvStore) | yes | no | steward is now **validated**; next step is a snapshot envelope for compositions |
| `cosmos-spatial` | `CosmosObjectStore` (KvStore) | yes | no | restored through the new object validator; envelope still to add |
| `neural-map` | `KnowledgeGraph`, `SavedViews` (KvStore) | yes | no | graph already has revisions; map revisions into the envelope |
| `user-preferences` | `ExperienceMode`, `PerformanceMode`, `LeluCharacterStore` (KvStore) | yes | no | small, versioned records; low risk |
| `agent-state` | `AgentStore`, `AgentObjectives` (KvStore) | yes | no | same pattern as chat; interrupted runs already reconciled |
| `development-records` | `DevelopmentJournal`, `MissionLedger` (KvStore) | yes | no | ledger has its own remote labels; envelope must not inherit Supabase connectivity |

Each row is a real, bounded piece of work. None was migrated in H1.2, and this
document does not claim otherwise: `domainInventory.ts` still marks them
`false`, and `tests/mission-44-6-security-persistence.test.ts` now asserts
`true` for chat and `false` for the other seven.

## 4. Why chat first

1. It is the state a person notices losing first.
2. It is written most often (per token), so it is where the write path's honesty
   matters most.
3. It has the largest payload, so it is where partial writes and quota failures
   actually happen.
4. It is the only domain with a demonstrated data-loss window (250 ms) to close.

## 5. Duplicate authorities check

| Question | Answer |
| --- | --- |
| Is there a second local store? | No. The provider delegates to `KvStore`; the fallback adapter calls the same `KvStore`. |
| Is the index a second source of truth? | No. `ConversationIndex` is derived from conversations the store owns; it is rebuilt from them and never written to storage. |
| Is the snapshot a second authority? | No. It is a versioned encoding of the same workspace, at one key. |
| Does the legacy key create two truths? | It is read-only after import and documented as a rollback copy. It is never written again. |
| Does Supabase become an identity authority? | No. Persistence providers hold data and report health; identity is separate (`EngineeringAccess`, `LeluSession`). |

## 6. Provider contract change

`PersistenceStore` gained optional `readRaw` / `writeRaw`, and
`isRawPersistenceStore` was added so a caller can only assume exact-text access
after narrowing. Both `LocalPersistenceProvider` paths (injected storage and
KvStore) implement them. A provider that can hold data but not text still
satisfies the contract; it simply cannot back a checksummed snapshot.
