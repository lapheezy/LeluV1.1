# H1.2 — AUTONOMOUS IMPROVEMENT DESIGN

**Improvement:** incremental inverted index for Chat Universe search.
**Author of this design:** the engineering actor, after inspecting the codebase.
**Not specified by the mission brief.**

## 1. Identified limitation

`MultiChatStore.search(query, scope)` scans and tokenizes every message of every
in-scope conversation on every invocation. The Chat Universe invokes it per
keystroke. Cost is O(total characters in history) per query, on the main thread.

## 2. Root cause

1. No index: the tokenizer is applied to the corpus per query rather than once
   per change.
2. The store already computes `applied` — the exact conversations a mutation
   changed — for continuity signals, but does not use it for anything derived.
3. The corpus is treated as small. Measured: 105.9 ms p50 at 40,000 messages,
   before counting the caller's rendering.

## 3. Proposed architecture

```
conversation mutation
  └─ persist(conversations, activeId, origin, applied)
       ├─ writer.mark(payload)            durability (unchanged)
       ├─ index.sync(applied)             only changed conversations re-tokenized
       └─ notify()                        UI (unchanged)

search(query, scope)
  ├─ ensureIndex()                       build once, lazily, from current state
  ├─ qTokens = tokenizeText(query)       one tokenization, on the query
  ├─ scopeIds = ids of in-scope conversations
  └─ index.query(qTokens, scopeIds)      postings intersection + scope filter
       └─ sort newest-first (unchanged)
```

Data structures:

- `messages: Map<messageId, {conversationId, text, timestamp, tokens}>`
- `postings: Map<token, Set<messageId>>`
- `byConversation: Map<conversationId, Set<messageId>>`

`syncConversation` diffs by message id and text: unchanged messages are never
re-tokenized, removed messages leave their postings, new or edited messages are
re-tokenized. Empty postings are deleted so the index cannot grow with the
vocabulary of deleted text.

## 4. Existing systems reused

| Reused | Instead of |
| --- | --- |
| `tokenizeText` (injected) | a second tokenizer with slightly different stop words |
| `applied` from `persist` | a new change-detection mechanism |
| the store's own conversation list as truth | a persisted index that could drift |
| `search()`'s scope predicates | a second definition of "linked"/"project" scope |

## 5. Files and components affected

- **new** `src/core/multichat/ConversationIndex.ts`
- `src/core/multichat/MultiChatStore.ts` — search, persist, persistNow,
  create/seed, remove, `resetForTests`, `searchIndexStats`
- **new** `tests/conversation-search-index.test.ts`
- **new** `scripts/measure-chat-search.ts`

No UI change is required: `search()` keeps its signature and its result shape.

## 6. Dependencies

None added. Standard library only, plus the existing tokenizer.

## 7. Compatibility risks

| Risk | Mitigation |
| --- | --- |
| Result differences (tokenization, ordering, scope) | equivalence suite with an independent oracle; ordering preserved |
| Stale hits after edit/delete/clear/merge | all mutation paths report `applied`; deletion and clear are tested |
| Boot cost for people who never search | index is built lazily on first search |
| Memory on very large histories | measured and published (52.6 MB at 40k messages) |
| Index drift after a reload | index is in memory only and rebuilt from the store |
| `merge()` creates messages in a new conversation | the merged conversation is in `applied` |
| `createBackground` seed lists | covered by the randomized equivalence test |

## 8. Security implications

- No new data leaves the device; nothing is persisted.
- The index holds the same text the store already holds in memory; it does not
  widen access. Scope filtering is applied **after** the match, from the caller's
  own scope predicate, so the index cannot make an out-of-scope conversation
  visible.
- No model call, no provider, no credential.

## 9. Expected measurable outcome

At least 5× lower p50 query latency at every corpus size, with identical hit
sets, and a one-time build cost reported separately from boot.

## 10. Verification strategy

1. Handcrafted cases with expected ids written from pre-change behaviour.
2. Randomized equivalence against a naive scan (independent implementation).
3. Incremental-sync test that counts tokenizations (proves no full re-scan).
4. Real store end-to-end benchmark at small/medium/large sizes, baseline
   reproduced from the pre-change source.
5. `tsc -b`, `npm run build`, focused regression suites.

## 11. Result

| Corpus | p50 before | p50 after | Speedup |
| --- | --- | --- | --- |
| 500 | 1.574 ms | 0.069 ms | 22.8× |
| 7,200 | 17.398 ms | 0.954 ms | 18.2× |
| 40,000 | 105.853 ms | 6.990 ms | 15.1× |

Build cost: 4.5 / 33.0 / 251.7 ms on first search. Index memory: 2.7 / 3.5 /
52.6 MB. Hit counts identical at every size.
