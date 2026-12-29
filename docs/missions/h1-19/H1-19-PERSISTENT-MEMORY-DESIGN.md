# H1.19 — WP01/WP02: PERSISTENT MEMORY AND CONTINUITY

## 1. The finding, stated exactly

H1.18 recorded a journal entry in process A, started process B, and found `explicitEntries: 0`.
Re-reading `scripts/h1-18/persistence.ts` at the starting commit shows why in the script itself:

```ts
import { persistenceProviderHealth } from "../../src/core/persistence/defaultProviders.ts";
…
mkdirSync(dir, { recursive: true });      // creates .lelu-runtime/h1-18-persistence
const journal = DevelopmentJournal.getInstance();
journal.record({ … });                     // writes through MediatedStore
```

It created a directory and never installed anything that writes to it. `persistenceProviderHealth()`
registers the **browser** local provider and the cloud provider. In Node:

```
LocalPersistenceProvider.durable() → storage === null && !kvUsable()  → false
LocalPersistenceProvider.health()  → state: "available", detail: "… in memory only for this session"
MediatedStore.set(...)             → provider.write(key, value) → private Map
```

So the journal worked perfectly and stored the entry in a `Map` that died with the process. The
directories under `.lelu-runtime/h1-18-persistence/` are empty because nothing ever wrote a file
there.

**The durable provider already existed.** `plugins/runtimePersistence.ts` implements
`RuntimeFileStore` with atomic temp-file + rename, mode 0600, quarantine-on-corruption and a
`preferred` registration. It installed only when `LELU_RUNTIME_STORE` was set, and the default
boot path (`server.ts:112`) calls `installRuntimePersistence()` with no argument — which, without
that variable, installed nothing.

## 2. The change (extend, not replace)

Three edits, no new storage layer:

1. **`PersistenceHealth` gains a required `durable: boolean`** (`src/core/persistence/PersistenceProvider.ts`).
   The question "will this survive the process" is now answered by the provider that knows, instead
   of being inferred from `state`. All three providers answer it:
   * browser local → `durable()` (true only with a real store behind it)
   * runtime file store → `failure === null`
   * Supabase → `true` only when connected
   * the registry's error path → `false`
2. **`installRuntimePersistence()` resolves a default location.** Order: explicit `options.file` →
   `LELU_RUNTIME_STORE` → `<cwd>/.lelu-runtime/runtime-store.json` **if and only if a durability
   probe passes**. The probe creates the directory, writes a file, renames it and removes it —
   the same sequence `persist()` depends on. The installation now reports `source`
   (`explicit-file` | `environment` | `default` | `declined` | `unavailable`) and `implicit`, so a
   reviewer can see who chose the path.
3. **`LELU_RUNTIME_STORE=memory`** is an explicit, reported opt-out (source `declined`), so a
   memory-only process is a decision rather than an accident.

Plus one honesty fix: `DevelopmentJournal.durability()` now reports the serving provider, whether
it is durable, **and the result of its last write** — a journal entry that failed to persist is no
longer indistinguishable from one that persisted.

Because all eight mediated domains already share `MediatedStore`, installing one durable local
authority makes the journal, the engineering memory, the capability ledger, the improvement queue
and the new mission checkpoints durable **together**, with no change to any of them.

## 3. Guarantees actually established

| Question | Answer | How it was measured |
|---|---|---|
| Where is memory physically stored? | One JSON file, `runtime-store.json`, keyed map, schema `lelu.runtime-store.v1` | `Test A` reads the file and its byte size |
| Does it survive a process? | **Yes** | Two independent `tsx` processes |
| Does it survive an update? | **Yes** | Four processes: write → update → read |
| Is a torn write recoverable? | **Yes** — quarantined to `*.corrupt-<ts>`, store restarts empty and reports degraded | `Test A` truncates the file and asserts one quarantine file |
| Is an unwritable location reported? | **Yes** — `lastWrite.ok === false`, `durable === false`, detail carries the OS error | `Test A` points the store under a regular file (ENOTDIR, uid-independent) |
| Does the value carry provenance and time? | **Yes** — `id`, `at`, `source`, `capabilities`, `evidence`; checkpoints carry revision + verified evidence | `Test A` asserts them |
| Is the browser store unchanged? | **Yes** — KvStore and `LocalPersistenceProvider` are untouched apart from answering `durable` | typecheck + existing suites |

## 4. Acceptance evidence (Test A)

`tests/h1-19-persistent-memory.test.ts` — 4 tests, all passing, each spawning real processes
through `scripts/h1-19/persistence.ts`:

```
✔ Test A: a journal entry written in one process is recovered in an independent one
✔ Test A: an update in a third process survives a fourth
✔ Test A: an interrupted write is quarantined, not deleted, and the next process still works
✔ Test A: storage that cannot be written is reported, not silently accepted
```

The load-bearing assertions: the second process reports the **same entry id** written by the first,
the store file exists and is non-empty, `hasWindow === false` (the condition that broke the old
chain), `journalDurability.providerId === "runtime-file"`, and a mission checkpoint written in the
same process is recovered too.

## 5. What is still not proven

* **Browser → server continuity was not tested.** The two halves now share one key space
  (`persistence.<key>`) and one contract, but this environment has no browser, so the claim would
  be an inference from the code. It is not claimed.
* **The Supabase path was not exercised** (no project configured, and no paid service was added).
  It reports `durable: true` only when connected; nothing here verifies that claim.
* **Durability is not integrity.** The file is replaced atomically, but there is no checksum and no
  cross-process lock. Two processes writing the same store at the same moment can lose one write.
  A single-writer assumption is what the runtime currently makes (`server.ts` is the only writer);
  a second writer needs a lock, and that is the next step, not a claim of this one.
* **Disk is at 95 %.** `.lelu-runtime` was already 1.4 GB before this mission. A durable store that
  grows unboundedly is a new failure mode; `MAX_EXPLICIT` / `MAX_ENTRIES` / `MAX_CHECKPOINTS` cap
  the collections, but the store file itself has no compaction.
