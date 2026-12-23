# H1.2 — ATOMIC SNAPSHOTS AND CRASH RECOVERY

Implementation: `src/core/persistence/SnapshotStore.ts`, integrity helpers in
`src/core/persistence/integrity.ts`.

## 1. What the backend actually guarantees

The instruction was not to assume atomicity. Stated from the platform
behaviour LÉLU runs on, and verified by the tests below:

| Claim | Holds? | Basis |
| --- | --- | --- |
| `localStorage.setItem` replaces a key atomically or throws | **Yes** | Web Storage spec: a failed write leaves the previous value. This is what makes staging-then-commit meaningful. |
| `KvStore` writes are all-or-nothing across backends | **No** | It writes localStorage and sessionStorage independently. |
| A write is on physical disk when `setItem` returns | **No** | The browser decides. No `fsync` exists. |
| Reads return the newest value across backends | **No** (before H1.2) | Reads took the first backend that answered; a stale localStorage copy could shadow a fresh sessionStorage one. |
| Two tabs are excluded from writing the same key | **No** | Last writer wins. |

Two fixes follow directly:

1. `KvStore.setRaw()` removes the key from any backend that **refused** the new
   value once at least one backend accepted it. A cleared key cannot answer
   with old data, so a successful write can no longer read back as its
   predecessor. `get`/`set` now delegate to `getRaw`/`setRaw`, so every writer
   gets this behaviour.
2. Snapshots carry their own revision, so an overlap between tabs is visible
   even though it cannot be prevented without a lock.

## 2. Snapshot format

```json
{
  "schema": "lelu.multichat.workspace",
  "version": 2,
  "revision": 7,
  "writtenAt": 1795975356400,
  "checksum": "4f-1a2b3c4d",
  "payload": { "conversations": [], "activeId": "" }
}
```

- `schema` is checked; a snapshot from another domain is refused.
- `version` drives migration policy.
- `revision` is strictly increasing per key and never reused.
- `checksum` = FNV-1a over `schema:version:revision:` + **canonical** JSON
  (object keys sorted). Without canonicalization, an object rebuilt with a
  different key order would fail integrity while being identical data.
- FNV-1a detects torn or edited bytes. It is **not** a signature and is not
  presented as one: it does not stop an attacker who can write the storage.

Keys used per snapshot: `<key>`, `<key>.staging`, `<key>.previous`,
`<key>.quarantine`.

## 3. Write protocol

1. Serialize the envelope canonically. Serialization failure (e.g. a cycle) is
   a refused write, not a write of `null`.
2. Write `<key>.staging`.
3. Best-effort copy the current committed envelope to `<key>.previous`.
4. Write `<key>` (commit).
5. Remove `<key>.staging`.

Crash windows and what the next read does:

| Crash point | On-disk state | Next read |
| --- | --- | --- |
| before (2) | unchanged | normal |
| after (2), before (4) | staging revision = committed + 1 | `recovered-staging`, payload used, commit healed |
| during (4), torn bytes | committed unparsable, staging valid | `recovered-staging` |
| after (4), before (5) | both valid, same revision | normal (staging ignored, not preferred) |
| staging write refused | unchanged | normal; the write reports `rejected` |
| commit refused | staging retained | write reports `pending-recovery`; read recovers staging |

A write is reported `committed` **only** after step 4 succeeded. `rejected` and
`pending-recovery` both have `ok: false` at the `DurableWriter` level, so a
caller cannot present them as saved.

## 4. Read protocol and rollback

Order of preference:

1. a verified staging copy with a **higher** revision than the commit
   (interrupted commit);
2. a verified commit;
3. a verified previous copy (commit corrupt/missing);
4. nothing — reported as `empty` (no bytes) or `corrupt` (bytes existed, none
   usable).

`rollback()` explicitly restores `<key>.previous` when an operator asks for it.
`quarantine()` returns every rejected value with its reason and exact bytes.

## 5. Version policy

| Stored version | Behaviour |
| --- | --- |
| == build version | used |
| < build version | `migrate()` runs; missing migration → `unsupported-version`, data preserved |
| > build version | **refused** (`unsupported-version`), full envelope quarantined |

A newer build's data is never interpreted with older rules and never rewritten.
That is the difference between forward compatibility and forward destruction.

## 6. Verification

`tests/h1-2-durable-continuity.test.ts`:

| Test | Result |
| --- | --- |
| write → read roundtrip, revision 1, checksum verified | PASS |
| interrupted commit recovered from staging (`pending-recovery` at write time) | PASS |
| corrupt commit falls back to previous (`recovered-previous`) | PASS |
| tampered payload fails integrity and is not trusted | PASS |
| newer schema version refused and preserved in quarantine | PASS |
| v1 → v2 migration preserves the payload | PASS |

Cross-process: `scripts/verify-durable-continuity.ts` kills a real process after
a commit and recovers in a second process, 6/6 scenarios.

## 7. Limits

- Atomicity is per key, per backend. There is no multi-key transaction; the chat
  workspace is a single key precisely so one commit is one state.
- `<key>.previous` is one generation deep. A second corruption before another
  successful commit has nothing older to fall back to; older generations are
  not kept to avoid unbounded storage growth.
- Quarantine is capped (5 snapshot entries, 20 workspace entries). It is a
  recovery aid, not an archive.
