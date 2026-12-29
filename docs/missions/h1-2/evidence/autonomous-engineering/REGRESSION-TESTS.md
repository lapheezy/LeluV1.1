# REGRESSION TESTS — conversation search

File: `tests/conversation-search-index.test.ts`
Command:

```bash
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/conversation-search-index.test.ts
```

Result: **5 test functions, 0 failures.**

## 1. Handcrafted results

Messages:
- `a1` "The spatial engine places objects" (t=3000)
- `a2` "nothing relevant in this line" (t=2000)
- `a3` "engine tuning notes" (t=1000)

Assertions:
- `search("spatial engine")` → `["a1","a3"]`, newest first;
- every hit carries the conversation id;
- `search("with that about")` → `[]` (all stop words; note "the"/"and" are not
  in `tokenizeText`'s stop list, which the test records).

## 2. Scope filtering

- `current` returns only the active conversation;
- `all` returns both;
- `linked` returns both after `link()`;
- `project` returns only conversations sharing the project id.

## 3. Mutation propagation

- `upsertMessage` with new text: old token no longer matches, new token does;
- `clear()`: no hits;
- `remove(conversation)`: no hits for its text.

## 4. Randomized equivalence

8 conversations × 25 messages from a 20-word vocabulary, seeded PRNG, six
queries. Each query's id list and order are compared to `naiveSearch` — a scan
written separately from the index that re-tokenizes with the same tokenizer.

Result: identical for every query.

## 5. Incremental tokenization

Build 50 messages → 50 tokenizations. Sync with one changed message → 51. Sync
again with no change → 51. This proves the index does not re-scan the corpus.

## What is not covered

- Rendering of results in the Chat Universe (no browser).
- Concurrency between two tabs.
- Histories larger than the benchmark's 40,000 messages.
