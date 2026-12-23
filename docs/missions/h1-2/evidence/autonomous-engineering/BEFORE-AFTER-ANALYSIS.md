# BEFORE / AFTER ANALYSIS

## Code

**Before** (`cbb2a80e`, `src/core/multichat/MultiChatStore.ts`):

```ts
const hits: ConversationSearchHit[] = [];
for (const conversation of scoped) {
  for (const message of conversation.messages) {
    const tokens = tokenizeText(message.text);
    const overlap = tokens.filter((token) => qTokens.has(token)).length;
    if (overlap > 0) hits.push({ ...message fields... });
  }
}
return hits.sort((a, b) => b.timestamp - a.timestamp);
```

**After:**

```ts
this.ensureIndex();
const byId = new Map(scoped.map((c) => [c.id, c]));
const hits: ConversationSearchHit[] = [];
for (const hit of this.index.query(qTokens, new Set(byId.keys()))) {
  const conversation = byId.get(hit.conversationId);
  if (!conversation) continue;
  hits.push({ conversationId: hit.conversationId, title: conversation.title, ... });
}
return hits.sort((a, b) => b.timestamp - a.timestamp);
```

## Behaviour that must not change (and did not)

| Property | Before | After |
| --- | --- | --- |
| Match rule | ≥1 shared non-stop-word token | same (`tokenizeText`) |
| Ordering | timestamp descending | same |
| Scope current/all/linked/project | same predicates | same predicates, applied to hits |
| Empty query | `[]` | `[]` (before touching the index) |
| Result fields | id, title, messageId, text[0:240], timestamp, projectId | same |
| Deleted/cleared text | not searchable | leaves the index immediately |

## Performance (final run; see `measurements.json`)

| Size | Before p50 | After p50 | Speedup | Before p95 | After p95 |
| --- | --- | --- | --- | --- | --- |
| 500 | 1.19 ms | 0.058 ms | 20.7× | 2.05 ms | 0.23 ms |
| 7,200 | 16.41 ms | 0.91 ms | 18.1× | 18.08 ms | 1.22 ms |
| 40,000 | 90.51 ms | 6.32 ms | 14.3× | 106.4 ms | 10.6 ms |

## Costs introduced

| Cost | Value |
| --- | --- |
| first search (index build) | 3.8 / 34.2 / 228.2 ms |
| boot | unchanged (index is lazy) |
| memory | 2.7–53 MB at 40k messages, GC-dependent, indicative only |
| per-mutation | tokenization of the changed messages only |

## Verdict

The improvement is real and measured. The cost is a one-time first-search build
and memory proportional to history; both are disclosed rather than hidden.
