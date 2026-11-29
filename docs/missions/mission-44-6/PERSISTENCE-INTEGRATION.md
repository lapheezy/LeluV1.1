# Mission 44.6 — WP02 Persistence Integration Audit

**Question:** can the persistence abstraction support chat history, thread
identity, workspace layouts, Cosmos spatial identities, Neural Map
relationships, user preferences, agent state and development records — and which
systems still depend directly on Supabase?

**Answer in one line:** every one of those domains is already locally durable and
survives a restart with no cloud, but they persist through `KvStore`, not through
the provider contract. The provider layer is real for **health and status**, and
only now gained a **data contract**; no application store has been migrated to it.

That distinction is the point of this mission, so it is stated before the table.

---

## 1. What the abstraction actually is

| Piece | File | What it does |
|---|---|---|
| `PersistenceProvider` | `src/core/persistence/PersistenceProvider.ts` | identity, kind, `health()` |
| `PersistenceStore` (new) | same | `read` / `write` / `remove`; local provider already implements it |
| `PersistenceRegistry` | same | register, primary cloud, aggregate health, `hasLocal()` |
| `LocalPersistenceProvider` | `LocalPersistenceProvider.ts` | durable local store; **now delegates to `KvStore`** |
| `SupabasePersistenceProvider` | `SupabasePersistenceProvider.ts` | translates the existing client's status into health |
| `PersistenceState` | `PersistenceState.ts` | the user-facing answer: local / syncing / connected / degraded / offline |

Before this mission `PersistenceProvider` had **no data methods at all**, and
`LocalPersistenceProvider` wrote a second `lelu.persistence.` namespace that no
application domain used. Both were provider-level artefacts pretending to be an
application architecture. The local provider now writes through `KvStore`, the
same storage the application stores use, so there is one local authority.

## 2. Domain-by-domain truth

| Domain | Owner (single) | Durable local keys | Local recovery | Cloud path | Through provider API? |
|---|---|---|---|---|---|
| Chat history | `src/core/multichat/MultiChatStore.ts` | `multichat.workspace.v1` | **yes** | ContinuityEngine signals (no transport registered) | no |
| Thread identity | `conversation/SurfaceContinuity.ts`, `thread/ThreadObjects.ts` | `lelu.wp18.threads.v1`, `lelu.thread.objects.v1`, `lelu.thread.variants.v1` | **yes** | none | no |
| Workspace layouts | `interface/InterfaceCompositionStore.ts`, `interface/WorkspaceStewardStore.ts`, `workspace/briefing.ts` | `interfaces.compositions.v1`, `lelu.workspace.steward.v1`, `lelu.workspace.format.v1` | **yes** | none | no |
| Cosmos spatial identities | `cosmos/objects/CosmosObjectStore.ts` | `lelu.cosmos.objects.v1` | **yes** | none | no |
| Neural Map relationships | `cognition/KnowledgeGraph.ts`, `neural/multiverse/SavedViews.ts` | `lelu.cognition.knowledge.v1`, `lelu.neural.multiverse.views.v1` | **yes** | none | no |
| User preferences | `experience/ExperienceMode.ts`, `performance/PerformanceMode.ts`, `avatar/LeluCharacterStore.ts` | `lelu.experience.v1`, `lelu.performance.v1`, `lelu.character.v1` | **yes** | none | no |
| Agent state | `agents/AgentStore.ts`, `cognition/AgentObjectives.ts` | `lelu.agents.v1`, `lelu.agent.objectives.v1` | **yes** | none | no |
| Development records | `selfdev/DevelopmentJournal.ts`, `projects/MissionLedger.ts` | `lelu.selfdev.journal.v1`, `lelu.missions.v1`, `lelu.improvements.v1` | **yes** | MissionLedger remote sync, gated and unregistered | no |

`src/core/persistence/domainInventory.ts` is the machine-readable form of this
table, and the acceptance suite fails if a domain overclaims provider mediation.

## 3. What still depends directly on Supabase

These modules import `SupabasePersistence` (or the Supabase client) themselves.
They are the real cloud boundary today:

| Module | Dependency | Can it be absent? |
|---|---|---|
| `src/core/MemoryBridge.ts` | memory hydration, writes, erasure | yes — falls back to local, reports not-synced |
| `src/core/AIService.ts` | conversation/memory continuity | yes |
| `src/core/sync/SupabaseContinuityTransport.ts` | push/pull transport for ContinuityEngine | yes — no transport means no remote attempt |
| `src/core/memory/providers.ts`, `memory/MemoryProvider.ts` | remote memory adapter | yes |
| `src/core/persistence/sessionAuth.ts` | session → app user | yes |
| `src/core/engineering/GitHubIntegration.ts` | stored GitHub token | yes |
| `src/core/engineering/EngineeringWorkspace.ts` | workspace identity in cloud rows | yes |
| `src/core/Bootstrap.ts` | initialize the client when configured | yes — no fetch when disabled |
| `src/app/scene/genesis/{useHomeLive,GenesisSettingsPanel,LeluSignInGate}.tsx` | auth state / settings | yes |
| `src/core/identity/SupabaseIdentityProvider.ts` | optional identity provider | yes — remove the registration and identity still works |

**None of these is an existential dependency for boot, chat history, layouts,
Cosmos, Neural Map, preferences, agents or development records.** They are
cloud-sync paths, and every one has an unconfigured branch that is exercised by
`tests/local-only-operation.test.ts` and `tests/supabase-unavailable.test.ts`.

## 4. What the abstraction can support

- **Status and health:** yes, proven. The registry reports `unconfigured`,
  `degraded`, `available`, and `remote:false` honestly.
- **A domain's bytes:** yes at contract level (`PersistenceStore`), proven for the
  local provider.
- **Actual migration of every store onto the contract:** no. That would mean
  rewriting eight stores' persistence calls for no user-visible gain, and the
  mission explicitly forbids claiming independence that has not been operated.
  The honest position is: local independence is **operational** (proven by a real
  restart), provider mediation is **not** (the stores call `KvStore` directly).

## 5. Why this is still the right architecture

`KvStore` is not a vendor: it is localStorage with a sessionStorage fallback and a
one-time window.name migration, and it already returns `false` when a write
fails. The provider now delegates to it, so:

- the registry's "local is available" claim is about the **same** storage the
  application uses;
- replacing the local backend (IndexedDB, SQLite, OPFS) changes one class, not
  eight stores;
- adding a second cloud provider needs only a new `PersistenceProvider`.

What is **not** done, and must not be claimed: chat history, layouts and the rest
are not yet written through `PersistenceStore`, and there is no cross-domain
reconciler. Those remain blockers for a future mission, listed in
`REMAINING-BLOCKERS.md`.

## 6. Direct evidence

- `tests/persistence-provider.test.ts` — provider health, honest remote flags.
- `tests/mission-44-6-security-persistence.test.ts` — one local authority
  (provider writes are visible to `KvStore` and vice versa), eight-domain
  inventory, no overclaiming.
- `scripts/verify-offline-recovery.ts` — a real two-process restart through the
  real stores (see `OFFLINE-RECOVERY.md`).
