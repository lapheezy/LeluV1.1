# H1.19 — WP00: ARCHITECTURE RECONCILIATION

**Verified, not inherited.** Every claim below was produced by a command or a file read in this
workspace on 2026-12-05, after the environment was restored.

## 1. Repository state

| Fact | Value |
|---|---|
| Starting branch | `mission/h1-18-r-lelu-ownership` |
| Starting commit (local) | `84267017bba63775c6b39559ffa20076b03bbcc2` |
| Starting commit (remote) | `84267017bba63775c6b39559ffa20076b03bbcc2` (`git ls-remote --heads origin 'mission/h1-18*'`) — **identical** |
| Mission branch created | `mission/h1-19-autonomous-runtime-enablement` (from the starting commit) |
| Working tree at start | clean |

### Two branches that are not mine

* `mission/h1-18-autonomous-engineering-ownership` — local and remote both at `03fd9653`, three
  commits ahead of the H1.18-R base. This is the sibling mission branch recorded in H1.18's own
  final report. **Not merged, not rebased, not touched.**
* `mission/h1-19-autonomous-runtime-enablement-freebuff` — remote only, at `5489036d`. This branch
  was created by **another chat working on the same project**, not by this one, and it did not
  exist when this chat started. It is disclosed here because a reviewer comparing branches will
  find it and must not think this mission produced it. This mission works only on
  `mission/h1-19-autonomous-runtime-enablement`; the two are independent.

### A reconciliation discrepancy worth stating

This chat's own git context reported the selected starting branch as
`integration/m16-3-wp05-reconciliation` (`origin` at `85000c80`). The **mission text** named
`mission/h1-18-r-lelu-ownership` at `84267017`. The mission text was followed, because it is the
more specific instruction and its SHA was verified to exist and match. No work from
`integration/m16-3-wp05-reconciliation` was merged in.

### H1.18 deliverables

All nine are present at the starting commit (`docs/missions/h1-18/`): the initial investigation,
capability map, engineering reasoning, implementation plan, autonomous validation, Freebuff
engineering comparison, the response to review, the advisor review, and the final report, plus
`evidence/`.

## 2. Components verified present, and what each actually does

| Component | Path | Verified behaviour |
|---|---|---|
| Persistence contract | `src/core/persistence/PersistenceProvider.ts` | `PersistenceProvider` (health only) + `PersistenceStore` (read/write/remove, optional raw). `PersistenceHealth` had **no durability field** (see §3). |
| Provider registry | same file | Insertion-ordered; `preferred` flag makes one local provider outrank the browser default. |
| Mediated store | `src/core/persistence/MediatedStore.ts` | The single replacement for direct `KvStore` reads in eight domains. Resolves the preferred local provider first, then registration order, then falls back to `KvStore` directly. |
| KvStore | `src/core/storage/KvStore.ts` | `localStorage` → `sessionStorage` → legacy `window.name` (read-only). **Returns `null`/`false` whenever `typeof window === "undefined"`.** |
| Browser local provider | `src/core/persistence/LocalPersistenceProvider.ts` | Delegates to KvStore; with no window it writes to a private `Map` and its detail says *"in memory only for this session"*. |
| Durable file authority | `plugins/runtimePersistence.ts` | `RuntimeFileStore`: one JSON file, temp-file + rename, mode 0600, corrupt file quarantined, `preferred` registration. **Installed only when `LELU_RUNTIME_STORE` was set.** |
| Default providers | `src/core/persistence/defaultProviders.ts` | Registers the local (browser) and Supabase providers. Never installs the runtime file store. |
| Development journal | `src/core/selfdev/DevelopmentJournal.ts` | Persists its explicit entries through `MediatedStore`. `record()` returned an entry regardless of whether the write succeeded. |
| Engineering memory | `src/core/selfdev/EngineeringMemory.ts` | Same store, same pattern. |
| Improvement queue / prioritizer | `src/core/selfdev/ImprovementQueue.ts`, `ImprovementPrioritizer.ts` | A real, explainable 0–100 scorer over seven factors. |
| Engineering authorization | `src/core/engineering/EngineeringAuthorization.ts` | Grants are human-only, 15-minute TTL, re-validated on every read; an installed internal principal covers ordinary work but never L5+. |
| Internal engineering workflow | `src/core/engineering/InternalEngineeringWorkflow.ts` | `runInternalEngineering(objective, {copyFactory, reason, hash, maxRevisionPasses})`; applies to an **isolated copy** only; no production caller. |
| Reasoning router | `src/core/engineering/ReasoningRouter.ts` | Local rung + cloud rungs; `allowCloud:false` restricts to the local model. |
| Repository analyzers | `src/core/selfdev/RepositoryAnalyzers.ts` | Real detectors: `silentCatchSites`, `persistenceBypassSites`, `structuralHotspots`, import graph, `stableDigest`. |
| Plan grounding | `src/core/selfdev/PlanGrounding.ts` | Classifies every path/symbol a plan names as existing / proposed / **unresolved (fabricated)**. |
| Autonomous cognition | `src/core/selfdev/AutonomousEngineeringCognition.ts` | `getInstance().run()` plus `scoreFinding` / `selectFinding`. |
| Runtime server | `server.ts:110–113` | Calls `installRuntimePersistence()` (with no argument) then `installAutonomousExecution()`, the latter gated on `LELU_INTERNAL_AUTONOMY`. |

## 3. The one contract gap that explains H1.18

`PersistenceHealth` answered `state`, `local`, `remote`, `authenticated` and `detail` — but not
**"will a value written now still be there after this process ends"**.

Consequence, measured: in a process with no window, `persistenceProviderHealth()` reported

```
state: "available"   local: true   durable: (field did not exist)
detail: "Local persistence is in memory only for this session; no durable storage is available."
```

A caller testing `state === "available"` concluded persistence was fine. That is exactly the
mistake H1.18's own harness made, and it is why the mission's persistence mystery could not be
solved from outside: the runtime was answering "available" about a store it knew was memory-only.
H1.19 adds a required `durable: boolean` to the contract and makes every provider answer it.

## 4. Runtime and resources (measured)

| Fact | Value |
|---|---|
| Node | v24.22.1 · npm 11.19.1 |
| CPU | 4 vCPU |
| Memory | 15,988 MB total; 13,221 MB available under load |
| Disk | `/workspace` 99 GB, **5.7 GB free (95 % used)** — the tightest constraint in this mission |
| Local model | `qwen2.5-coder:3b` (1.93 GB), Ollama on `127.0.0.1:11434`, the only model installed |
| Cloud | not used; `LELU_ALLOW_CLOUD=0` and `allowCloud:false` on every model call |
| `LELU_RUNTIME_STORE` | **unset** at start — so the durable provider was never installed |
| `.lelu-runtime` | 1.4 GB of prior mission workspaces (untracked, gitignored) |

## 5. What this reconciliation changes about the mission's premises

The mission proposed that "the journal does not survive a process boundary" was a memory
architecture deficiency. It is narrower than that: **the architecture already contained a durable
authority, and the process never installed it.** The deficiency is in the *wiring and the
contract*, not in the storage design — which is why the first fix in this mission is three lines of
resolution logic and one required field, not a new storage layer.
