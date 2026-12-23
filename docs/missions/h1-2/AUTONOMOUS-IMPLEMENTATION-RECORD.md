# H1.2 — AUTONOMOUS IMPLEMENTATION RECORD

## 1. Changed files

### New — durability (Gate A)

| File | Lines | Purpose |
| --- | --- | --- |
| `src/core/persistence/integrity.ts` | 83 | canonical JSON + FNV-1a; deterministic checksums |
| `src/core/persistence/SnapshotStore.ts` | 514 | versioned envelope, staging/commit, previous, quarantine, recovery |
| `src/core/persistence/DurableWriter.ts` | 288 | coalescing writer that clears dirty only after a confirmed write |
| `src/core/multichat/chatPersistence.ts` | 174 | provider resolution, schema, legacy import |

### New — the autonomous improvement (Gate B)

| File | Lines | Purpose |
| --- | --- | --- |
| `src/core/multichat/ConversationIndex.ts` | 241 | incremental inverted index |
| `tests/conversation-search-index.test.ts` | 199 | independent equivalence + incremental tests |
| `scripts/measure-chat-search.ts` | 282 | baseline (pre-change algorithm) vs index benchmark |

### New — validation, proof, evidence

| File | Lines | Purpose |
| --- | --- | --- |
| `src/core/workspace/workspaceValidation.ts` | 453 | stage/steward/cosmos validation + quarantine |
| `tests/h1-2-durable-continuity.test.ts` | 475 | 24 Gate-A acceptance cases |
| `tests/h1-2-engineering-status.test.ts` | 235 | 6 status-endpoint / authorization cases |
| `scripts/verify-durable-continuity.ts` | 224 | two-process SIGKILL recovery proof |
| `scripts/verify/support/chat-process.ts` | 221 | the child process under test (file-backed storage) |

### Modified (10 files, +826 / −136)

| File | Change |
| --- | --- |
| `src/core/multichat/MultiChatStore.ts` | persistence rewritten around `DurableWriter` + snapshot; message receipts; idempotent append; interrupted-turn reconciliation; search via index; test seam |
| `src/core/storage/KvStore.ts` | `getRaw`/`setRaw`; partial-write staleness fix; `get`/`set` delegate |
| `src/core/persistence/PersistenceProvider.ts` | optional `readRaw`/`writeRaw`; `isRawPersistenceStore` |
| `src/core/persistence/LocalPersistenceProvider.ts` | raw text access on both paths |
| `src/core/persistence/domainInventory.ts` | chat history now `providerMediated: true`, new key, honest caveat |
| `src/core/interface/WorkspaceStewardStore.ts` | validated write boundary, validated load, versioned write, quarantine, recovery report |
| `src/core/cosmos/objects/CosmosObjectStore.ts` | restore through the object validator; quarantines rejected objects; `recoveryReport()` |
| `plugins/engineerApi.ts` | one `engineeringAuthority()` for GET status and POST; identity-aware status; distinguishing 503 from 401/403 |
| `tests/local-only-operation.test.ts` | updated to the new versioned storage contract, tightened (integrity stamp + restore) |
| `tests/mission-44-6-security-persistence.test.ts` | asserts chat is provider-mediated and the other seven are not |

## 2. The implementation diff that matters — search

Before (pre-change source at `cbb2a80e`):

```ts
const hits: ConversationSearchHit[] = [];
for (const conversation of scoped) {
  for (const message of conversation.messages) {
    const tokens = tokenizeText(message.text);
    const overlap = tokens.filter((token) => qTokens.has(token)).length;
    if (overlap > 0) hits.push({ ... });
  }
}
return hits.sort((a, b) => b.timestamp - a.timestamp);
```

After:

```ts
this.ensureIndex();
const byId = new Map(scoped.map((conversation) => [conversation.id, conversation]));
const hits: ConversationSearchHit[] = [];
for (const hit of this.index.query(qTokens, new Set(byId.keys()))) {
  const conversation = byId.get(hit.conversationId);
  if (!conversation) continue;
  hits.push({ conversationId: hit.conversationId, title: conversation.title, ... });
}
return hits.sort((a, b) => b.timestamp - a.timestamp);
```

The scope predicate is unchanged; the ordering is unchanged; the result shape is
unchanged. Only *where the matches come from* changed.

## 3. Engineering decisions, with reasons

1. **Lazy index build.** Building at boot cost 450 ms and ~100 MB on a
   40,000-message history (measured). Most sessions never search. Building on
   the first search moves the cost to the one interaction that needs it.
2. **Index only changed conversations.** `persist` already receives `applied`
   for continuity. Reusing it means no new change-detection scheme and no
   full-corpus work on a streamed token.
3. **In-memory, not persisted.** A persisted index can drift from the store and
   would need its own integrity story. Derived state is rebuilt from the truth.
4. **Injected tokenizer.** Importing `tokenizeText` from the store would create a
   cycle and risk two tokenizers diverging. Injection keeps one implementation.
5. **`removeConversation` on delete.** The write after a deletion reports only
   the conversations that still exist, so the deleted one's messages would
   otherwise remain searchable forever.
6. **No fallback to the old scan.** A silent fallback would make the performance
   claim conditional and hide the memory cost. The index is the path.

## 4. Failure cases handled

| Case | Handling |
| --- | --- |
| Message text edited | old postings removed, new added (`syncConversation`) |
| Conversation cleared | every message removed from postings |
| Conversation deleted | `removeConversation` called before the write |
| Merge creates a new conversation | merged conversation is in `applied` |
| Empty/stop-word-only query | returns `[]` before touching the index |
| Scope excludes a match | filtered by `scopeIds` before building hits |
| Duplicate message id in restored data | de-duplicated by the chat validator |
| Non-string message text | skipped by the index and by validation |

## 5. Diff review

`git diff` was reviewed before committing. Two things were deliberately left
out:

- **44.8's six conflicted files** — merging them was rejected (`BRANCH-CUSTODY.md`).
- **A persisted index or a web worker** — both are larger changes whose cost
  would not be verified in this environment; they are listed as future work, not
  half-built.
