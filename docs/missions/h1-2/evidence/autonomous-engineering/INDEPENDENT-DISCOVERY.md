# INDEPENDENT DISCOVERY

## 1. How the search started

The mission brief does not name a defect. The inspection began with the code the
brief does touch — persistence and chat — because that is where a reliability
defect would be expected:

1. `src/core/multichat/MultiChatStore.ts` — the only writer of conversations.
2. `src/core/storage/KvStore.ts` — the local authority.
3. `src/core/persistence/*` — provider contract and delegation.
4. callers of `MultiChatStore.search` in the UI and cognition paths.

While reading the store, two things stood out: `flush()` discarded the result of
`kv.set` (fixed under Gate A), and `search()` re-tokenized every message on every
call (this improvement).

## 2. The finding, in the code that shipped

At `cbb2a80e`, `MultiChatStore.search()`:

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

and `tokenizeText`:

```ts
for (const raw of text.toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").split(/\s+/)) {
  const word = raw.replace(/^'+|'+$/g, "");
  if (word.length < 3 || STOP_WORDS.has(word)) continue;
  ...
}
```

The Chat Universe calls `search()` as the person types. Cost is proportional to
the entire history, on the main thread, and it repeats work that only changes
when a message changes.

## 3. Reproducible baseline

`scripts/measure-chat-search.ts` (pre-change algorithm reproduced) at
20,000+ messages:

```
large    40000 messages   baseline p50 90-106 ms   p95 106-185 ms
medium    7200 messages   baseline p50 16-17 ms     p95 18-23 ms
```

At 40,000 messages, one keystroke can block for ~0.1 s; typing continuously
makes it worse.

## 4. Alternatives considered and rejected

| Candidate | Reason rejected |
| --- | --- |
| Remove 250 ms coalescing | measured 384 writes/670 KB for one turn; would re-create a known regression |
| Persist the search index | a derived store that can drift; needs its own integrity story |
| Web Worker | no browser here to verify honestly |
| Virtualise the transcript | UI-only, unverifiable without rendering |
| Cross-tab write lock | real gap, but not measurable in this environment |

## 5. Why this is a legitimate limitation

- It affects real application behaviour (search latency while typing).
- It has a measurable baseline and a measurable improvement.
- It is not cosmetic, not documentation, not test-only.
- It sits outside the persistence objectives the brief mandates, so it was not
  assigned by the mission.
