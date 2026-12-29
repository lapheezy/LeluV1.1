# INDEPENDENT VERIFICATION

## Independence

Three separate checks, none of which trusts the index's own reasoning:

1. **Handcrafted expectations** written from the pre-change behaviour.
2. **A naive scan oracle** (`naiveSearch`) implemented separately; compares
   message ids and order on randomized corpora.
3. **A tokenization counter** that measures the mechanism (unchanged messages are
   not re-tokenized) rather than asserting it.

The implementation's own benchmark was not used as the acceptance oracle.

## Commands run after the implementation was complete

```bash
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/conversation-search-index.test.ts
# tests 5, pass 5, fail 0

npx tsx scripts/measure-chat-search.ts
# hitsMatch: true at 500 / 7,200 / 40,000 messages
# 20.7x / 18.1x / 14.3x p50
```

## Reproduction of the central acceptance test

The central claim is: *the index returns exactly what the scan returned, only
faster.* It was reproduced from a clean process by running the randomized
equivalence test and the benchmark, which independently count hits on both
paths. Both report parity.

## Independently confirmed

- identical hit counts and order across six queries on randomized data;
- incremental tokenization counts (50 → 51 → 51);
- edit/clear/delete propagation;
- scope semantics;
- the speedup, measured on the same conversations in the same process.

## Not independently confirmed

- UI latency (no browser);
- memory (GC-dependent, reported as a range);
- anything beyond 40,000 messages.
