# IMPROVEMENT DESIGN — incremental conversation search index

## Limitation

`MultiChatStore.search()` tokenizes the whole in-scope corpus per query; the UI
calls it per keystroke.

## Root cause

No index, no incremental update, despite `persist()` already receiving `applied`
(the conversations a mutation changed).

## Architecture

```
mutation → persist(..., applied) → index.sync(applied)   (only changed messages)
search   → ensureIndex() [lazy, once] → index.query(tokens, scopeIds) → sort
```

Structures: `messages: Map<id, entry>`, `postings: Map<token, Set<id>>`,
`byConversation: Map<convId, Set<id>>`.

Incremental rule: a message is re-tokenized only when its text changed; removed
messages leave postings; empty postings are deleted.

## Reuse

`tokenizeText` (injected, one implementation), `applied` (existing), the store's
conversation list (truth), the existing scope predicates.

## Files

- new `src/core/multichat/ConversationIndex.ts` (241 lines)
- `MultiChatStore.ts`: search, persist, persistDeferred, commitMessage, seed,
  remove, lookup seam
- new `tests/conversation-search-index.test.ts`
- new `scripts/measure-chat-search.ts`

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| behaviour change | independent oracle + handcrafted cases |
| stale results | every mutation path reports `applied`; delete/clear tested |
| boot cost | lazy build on first search |
| memory | measured and published (range, GC-dependent) |
| drift | in-memory only; rebuilt from the store |

## Security

No network, no persistence, no widened scope; filtering happens after the match
using the caller's own scope set.

## Expected outcome

≥5× lower p50 latency at every size, identical results. Achieved 14.3×–20.7×.

## Verification

Equivalence suite, tokenization counter, real-store benchmark, typecheck, build,
focused regression.
