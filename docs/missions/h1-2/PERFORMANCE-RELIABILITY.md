# H1.2 — PERFORMANCE AND RELIABILITY

All numbers are from scripts in this repository, run in this environment, and
the raw samples are in `evidence/durability-measurements.json` and
`evidence/autonomous-engineering/measurements.json`.

## 1. Message durability latency

`scripts/measure-durability.ts`, 20 synchronous commits per size:

| History | addMessage p50 | p95 | max |
| --- | --- | --- | --- |
| 300 messages | 0.27 ms | 0.68 ms | 0.68 ms |
| 6,000 messages | 0.14 ms | 0.26 ms | 0.26 ms |
| 40,000 messages | 0.18 ms | 0.24 ms | 0.24 ms |

Flat across history size, because a message write is proportional to the
message (journal), not to the workspace.

**This is the second design.** The first H1.2 implementation committed the whole
workspace synchronously per message:

| History | addMessage p50 (first design) |
| --- | --- |
| 300 | 2.75 ms |
| 6,000 | **52.33 ms** |
| 40,000 | **327.38 ms** |

That is a main-thread stall on every send, at exactly the moment a person is
watching. It was measured, rejected, and replaced by the write-ahead journal:
durability at the message level, workspace snapshot at flush. The measurement is
kept here because the rejected design is the evidence for the chosen one.

## 2. Snapshot creation (coalesced, off the message path)

| History | snapshot write | stored size | bytes/message |
| --- | --- | --- | --- |
| 300 | 8.3 ms | 82 KB | 281 |
| 6,000 | 53.5 ms | 1.6 MB | 277 |
| 40,000 | 281.9 ms | 10.8 MB | 277 |

This cost is paid on turn-end flush, page hide, journal overflow (200 entries),
or a metadata change — not per keystroke and not per message.

## 3. Cold restore

| History | restore (read + validate + boot) |
| --- | --- |
| 300 | 1.9 ms |
| 6,000 | 21.7 ms |
| 40,000 | 132.9 ms |

Restore includes checksum verification and schema validation for every record.

## 4. Chat search

| History | scan p50 | index p50 | speedup | scan p95 | index p95 |
| --- | --- | --- | --- | --- | --- |
| 500 | 1.19 ms | 0.058 ms | **20.7×** | 2.05 ms | 0.23 ms |
| 7,200 | 16.41 ms | 0.91 ms | **18.1×** | 18.08 ms | 1.22 ms |
| 40,000 | 90.51 ms | 6.32 ms | **14.3×** | 106.4 ms | 10.6 ms |

Costs, stated rather than hidden:

- the first search builds the index: 3.8 / 34.2 / 228.2 ms;
- boot is **not** charged (the index is lazy);
- memory: the heap delta measured between 2.7 MB and 53 MB at 40,000 messages
  across runs. **This measurement is noisy** because it depends on when GC runs;
  it is indicative, not exact, and memory was not independently verified.

## 5. Synchronization overhead

Not measured in this environment because no remote provider is configured. The
continuity engine's outbox and conflict records have their own tests; their
runtime cost against a live Supabase project is **not verified here**.

## 6. Engineering test execution overhead

| Command | Duration | Result |
| --- | --- | --- |
| `npx tsc -b` | ~20 s (cold), ~5 s incremental | exit 0 |
| `npm run build` | 3.84 s | exit 0 |
| new suites (29 cases) | 1.4 s | 29/29 |
| focused regression (97 cases, 10 suites) | ~25 s | 97/97 |
| wider regression (128 cases, 11 suites) | ~60 s | 128/128 |
| two-process recovery proof | ~20 s (6 child processes) | 6/6 |
| full `npm test` | terminated at 250 s | **incomplete** |

## 7. Responsiveness conclusions

- Typing/streaming: no workspace serialization is scheduled per delta. The
  message stub is journaled (~0.2 ms); the rest waits for the turn's flush.
- Sending: ~0.2 ms, independent of history.
- Turn end / page hide: one snapshot write, 8–282 ms depending on history.
- Search: first query pays 4–228 ms to build; later queries are 14–21× cheaper
  than the previous scan.
- Large-workspace behaviour at 40,000 messages is measured; beyond that is
  extrapolation and is not claimed.

## 8. Reliability conclusions

- A message is recoverable after `SIGKILL` with a 0 ms window (six scenarios,
  two OS processes, `fetchCalls: 0`).
- A refused write is never reported durable; it stays pending and lands when
  storage returns.
- A corrupt or interrupted snapshot is recovered from staging or the previous
  generation, and rejected bytes are quarantined.
- The one reliability cost accepted: streamed text growth is up to one flush
  behind (turn end), not 250 ms. The message exists; only its latest tokens
  wait.
