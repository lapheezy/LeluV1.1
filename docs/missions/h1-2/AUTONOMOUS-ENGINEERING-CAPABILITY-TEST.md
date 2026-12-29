# H1.2 — AUTONOMOUS ENGINEERING CAPABILITY TEST

## Who performed the engineering

This mission ran in an AI engineering agent operating LÉLU's repository inside an
isolated workspace, with the owner's explicit authorization for this branch. The
honest division, as WP08 requires:

| Supplied by the environment | Initiated by the engineering actor |
| --- | --- |
| the repository and its history | the choice of what to inspect |
| the toolchain (Node, tsx, oxlint, git) | the discovery scan and its ranking |
| the mission's restrictions (no deploy, no credentials…) | the limitation selected |
| existing modules and tests | the root-cause analysis and design |
| the command timeout | the implementation, tests, measurement and verification |

No patch was supplied, no answer was pre-written, and no file was named by the
brief. The improvement below is **outside** the persistence work the brief
mandates, which is what makes it a discovery rather than a task assignment: the
brief lists nine persistence and security objectives and does not mention chat
search.

## WP01 — Independent discovery

**What was inspected.** The persistence and chat surface first (`MultiChatStore`,
`KvStore`, `SnapshotStore`, provider contract), then the callers of the chat
store in the UI and cognition paths.

**The finding.** `MultiChatStore.search()` re-tokenized every message of every
conversation on every call:

```ts
for (const conversation of scoped) {
  for (const message of conversation.messages) {
    const tokens = tokenizeText(message.text);        // per message, per query
    const overlap = tokens.filter((token) => qTokens.has(token)).length;
    if (overlap > 0) hits.push({ ... });
  }
}
```

`tokenizeText` lowercases, strips punctuation with a regex, splits, filters a
44-word stop list and de-duplicates. The Chat Universe calls `search()` on each
keystroke. The cost of one lookup therefore grows with the **entire history**,
on the main thread, while someone is typing.

**Root cause.** There was no index and no cache: the corpus was treated as if it
were small and immutable. The store already knew which conversations a mutation
changed (`persist(..., applied)`), so the information needed for incremental
maintenance was available and unused.

**Measured baseline** (`scripts/measure-chat-search.ts`, reproduced from the
pre-change source at `cbb2a80e`):

| Corpus | p50 per query | p95 |
| --- | --- | --- |
| 500 messages | 1.574 ms | 4.706 ms |
| 7,200 messages | 17.398 ms | 22.662 ms |
| 40,000 messages | 105.853 ms | 185.150 ms |

At 40,000 messages a single keystroke costs ~0.1 s of blocking work, and a burst
of typing compounds it. This is a genuine responsiveness defect, not a
micro-optimisation.

## WP02 — Improvement selection

Candidate improvements considered:

| Candidate | Why not chosen |
| --- | --- |
| Persist the chat workspace per-message (remove coalescing) | would re-introduce the measured 384-writes-per-turn regression |
| Virtualise the transcript | UI-only, not measurable here without a browser |
| Add a cross-tab write lock | valuable, but no browser to verify it honestly |
| **Incremental inverted index for conversation search** | **chosen**: real behaviour, measurable, no new dependency, contained blast radius |

The chosen improvement strengthens an existing system (the chat store) and its
integration with the Chat Universe. It is not cosmetic, not documentation and
not test-only.

## WP03 — Independent design

See `AUTONOMOUS-IMPROVEMENT-DESIGN.md`. In short: an inverted index
(`messageId → tokens`, `token → messageIds`) maintained from the conversations a
mutation reports, built lazily on first search, queried by intersecting postings
and filtering to the caller's scope.

## WP04 — Real implementation

New: `src/core/multichat/ConversationIndex.ts` (185 lines).
Changed: `src/core/multichat/MultiChatStore.ts` (search, persist, create,
remove, reset seam).
No dependency added. No duplicate tokenizer: `tokenizeText` is injected.

## WP05 — Independent verification

`tests/conversation-search-index.test.ts` was authored **from the pre-change
behaviour**, not from the index: handcrafted expectations, plus a naive-scan
oracle written independently and compared on randomized corpora across scopes.
See `INDEPENDENT-VERIFICATION.md`.

## WP06 — Improvement quality

| Dimension | Result |
| --- | --- |
| Performance | **15.1×–22.8× faster p50** per query; p95 10.2×–26.7× |
| Capability | scope semantics, ordering and stop-word behaviour unchanged |
| Reliability | index cannot drift: it is derived and rebuilt; deletions and clears are covered |
| Architecture | one tokenizer, one index, no second source of truth |
| Cost | first search pays the build: 4.5 / 33 / 252 ms; 2.7 / 3.5 / 52.6 MB |

## WP07 — Lifecycle

Inspect → identify → baseline → design → implement → regression coverage →
focused tests → typecheck → build → diff review → independent verification →
measurement → limitations → commit → push → verify remote. All completed; see
`MISSION-H1-2-REPORT.md` for the commit hashes.

## WP08 — Anti-simulation

| Requirement | Status |
| --- | --- |
| Prewritten patch presented as discovery | No — the finding came from reading the call path; the brief does not mention search |
| Hardcoded results | No — the benchmark executes both algorithms on generated corpora |
| Mocked engineering execution | Only browser storage is a shim; store, index, snapshot and provider are real |
| Simulated repository changes | No — files on disk, committed |
| Tests that assert their own assumptions | No — the oracle is a separate naive scan; handcrafted cases are independent |
| Performance claims without measurement | No — `measurements.json` is machine-written |
| Changes that do not affect behaviour | No — `search()` routes through the index |
| Unverified commits | No — commit and remote HEAD recorded |

## WP09 — Verdict

**PASS, workspace-scoped.**

Every acceptance bullet is satisfied: independent discovery, full authorized
capabilities exercised, independent design, real source modification, functional
improvement, regression coverage, independent verification reproducing the
result, no unacceptable regressions, committed and pushed, complete evidence.

**One limitation, not averaged away:** the LÉLU in-app runtime (Engineering
Studio → `/api/engineer/*`) was not driven end-to-end, because this environment
has no browser or dev server. Authorization was verified by driving the real
handler; engineering actions were performed through the workspace toolchain. If
the acceptance criterion is specifically "LÉLU's own UI performed the edit", that
was not demonstrated and this gate should be read as conditional on that point.
