# IMPLEMENTATION DIFF

## Files

| File | Δ |
| --- | --- |
| `src/core/multichat/ConversationIndex.ts` | **new, 241 lines** |
| `src/core/multichat/MultiChatStore.ts` | modified (search + index lifecycle) |
| `tests/conversation-search-index.test.ts` | **new, 199 lines** |
| `scripts/measure-chat-search.ts` | **new, 282 lines** |

`MultiChatStore` changes specific to this improvement:

1. field `index`, field `indexReady`, `ensureIndex()`, `searchIndexStats()`;
2. `search()` reads from `index.query(...)`;
3. `persist` / `persistDeferred` / `commitMessage` / seed call `index.sync(applied)`
   **only when the index exists**;
4. `remove()` calls `index.removeConversation(id)`.

## Key hunks

```ts
private ensureIndex(): void {
  if (this.indexReady) return;
  this.index.build(this.cache ?? this.readAll());
  this.indexReady = true;
}
```

```ts
// persist
if (this.indexReady) this.index.sync(applied);
```

```ts
// ConversationIndex.syncConversation
if (current.indexedText !== message.text) {
  this.removeMessage(message.id);
  this.addMessage(conversationId, message);
  stats.updated += 1;
  continue;
}
```

```ts
// ConversationIndex.query
for (const token of queryTokens) {
  const ids = this.postings.get(token);
  if (!ids) continue;
  for (const id of ids) matched.add(id);
}
for (const id of matched) { ...scope filter... }
```

## Diff review notes

- No dependency added; no `package.json` or lockfile change.
- No UI change: `search()` signature and result shape unchanged.
- No persistence: the index is never written to storage.
- No duplicate tokenizer: one function, injected.
- The index's own tests are separate from the store's acceptance tests, so a
  store regression cannot hide behind them.

## Verification of the diff

```
npx tsc -b                     exit 0
npm run build                  exit 0, built in 3.84s
npx oxlint <changed files>     0 warnings, 0 errors
tests/conversation-search-index.test.ts   5/5
```

## Unrelated work in the same commit

The commit also contains Gate A (durability, validation, status endpoint). That
is the mission's core work, not part of this improvement; the two are separated
in `AUTONOMOUS-IMPLEMENTATION-RECORD.md` so the improvement can be reviewed on
its own.
