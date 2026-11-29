# H1.2 — INDEPENDENT VERIFICATION

## 1. Why this is a second check, not a re-run

The implementation was written against the index's own data structures. A test
that calls `index.query()` and compares it to `index.query()` proves nothing.
The verification suite (`tests/conversation-search-index.test.ts`) was authored
from the **pre-change behaviour** and uses three independent oracles:

1. **handcrafted expectations** — message ids written by hand from the old
   semantics ("newest-first, at least one shared non-stop-word token"), not
   derived from the index;
2. **a naive scan** (`naiveSearch`) written separately from `ConversationIndex`,
   which re-tokenizes and scans and is compared on randomized corpora;
3. **a tokenization counter** that proves unchanged messages are not
   re-tokenized (the mechanism itself, measured).

The tokenizer is the one shared input. That is deliberate: the improvement must
not change tokenization, so both oracles must use the same one.

## 2. Cases and results

| # | Assertion | Result |
| --- | --- | --- |
| 1 | handcrafted query returns exactly `["a1","a3"]`, newest first | PASS |
| 2 | stop-word-only query (`with that about`) returns nothing | PASS |
| 3 | scope `current` / `all` / `linked` / `project` unchanged | PASS |
| 4 | edit → old token gone, new token found | PASS |
| 5 | clear → no hits | PASS |
| 6 | delete conversation → no hits | PASS |
| 7 | 8 conversations × 25 messages, 6 queries: identical id lists and order vs the naive scan | PASS |
| 8 | incremental sync tokenizes 50 → 51 → 51 (unchanged messages are not re-tokenized) | PASS |
| 9 | 49 messages still match `spatial` after one message is edited | PASS |

Suite result: `tests 5, pass 5, fail 0` (five test functions, 29 assertions
across the three new files).

## 3. Reproduction

```bash
# independent suite
npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs \
  --test --test-concurrency=1 tests/conversation-search-index.test.ts

# measurement (reproduces the baseline from the pre-change algorithm)
npx tsx scripts/measure-chat-search.ts

# durable-continuity proof (two OS processes, SIGKILL)
npx tsx scripts/verify-durable-continuity.ts
```

`scripts/measure-chat-search.ts` writes
`docs/missions/h1-2/evidence/autonomous-engineering/measurements.json` with the
raw samples, so the numbers in the report can be re-derived without trusting
prose.

## 4. Reproduction result

The independent verification was run after the implementation was complete, from
a clean process, and reproduced:

- identical hit sets at 500 / 7,200 / 40,000 messages (`hitsMatch: true`);
- the measured speedups (15.1×–22.8× p50);
- the incremental-tokenization counts;
- the build (`tsc -b` exit 0, `npm run build` exit 0).

## 5. What was NOT independently verified

- **Rendering.** No browser was used, so "the search feels faster in the UI" is
  not claimed. The measured function is the one the UI calls, but the UI itself
  was not observed.
- **Very large histories beyond 40,000 messages.** Extrapolation is not
  evidence.
- **Cross-tab behaviour.** Not exercised.
- **A second engineer.** "Independent" here means independently authored
  assertions and a separate oracle in a fresh process, not a different person.
