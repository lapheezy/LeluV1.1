# Mission 44.6 — WP05 Architecture Integration Map

The rule this map enforces: **a provider proves a principal; LÉLU decides what
that principal may do; state is owned by one store per domain; a cloud is a
replaceable implementation of a local-first contract.**

## 1. Layers

```text
┌──────────────────────────────────────────────────────────────────────┐
│ APPLICATION SYSTEMS                                                  │
│  Chat Universe · Cosmos · Neural Map · Self-Development Laboratory   │
│  Agent systems · Studio · Acquisition                                 │
└───────────────┬──────────────────────────────┬───────────────────────┘
                │ asks "who / may I?"           │ reads & writes state
                ▼                               ▼
┌───────────────────────────────┐   ┌──────────────────────────────────┐
│ IDENTITY & GOVERNANCE         │   │ PERSISTENCE                      │
│ IdentityContext (providers)   │   │ PersistenceRegistry (health)     │
│ LeluRoles (one table)         │   │ PersistenceStore (read/write)    │
│ AdmissionPolicy               │   │ LocalPersistenceProvider ──┐     │
│ LeluSession (HMAC, epoch)     │   │ SupabasePersistenceProvider│     │
│ EngineeringAuthorization      │   │ PersistenceState (facade)  │     │
│ EngineeringAccess (runtime)   │   └────────────────────────────┼─────┘
└───────────────┬───────────────┘                                │
                │ proves                                          ▼
┌───────────────▼───────────────┐   ┌──────────────────────────────────┐
│ PROVIDERS                     │   │ KvStore — the ONE local store    │
│ LÉLU session (no network)     │   │ localStorage → sessionStorage    │
│ Supabase (network, optional)  │   │ → legacy window.name migration   │
└───────────────────────────────┘   └──────────────────────────────────┘
```

## 2. Interfaces, stated as contracts

| Boundary | Contract | Direction | File |
|---|---|---|---|
| Provider → identity | `IdentityProvider.resolve(): LeluIdentityRecord \| null` | pull, synchronous, side-effect free | `identity/IdentityContext.ts` |
| Identity → governance | `capabilities()`, `can()`, `canApplyToRealProject()`, `hasRole()` | pull | same |
| Role → capability | `ROLE_CAPABILITIES` (one table) | pure lookup | `identity/LeluRoles.ts` |
| Admission → session | `roleForAdmittedEmail`, `readAdmissionConfig` | pure | `access/AdmissionPolicy.ts` |
| Session → server route | `verifyLeluSession` → claims, or a refusal reason | pure + HMAC | `access/LeluSession.ts` |
| Route → engineering runtime | `mayDriveEngineeringRuntime(role)` | pure | `engineering/EngineeringAccess.ts` |
| Human → real-project write | `authorize(workspaceId, paths)` / `authorizationFor(workspaceId)` | explicit action, expiring | `engineering/EngineeringAuthorization.ts` |
| Provider → status surface | `health(): PersistenceHealth` | pull, must not throw | `persistence/PersistenceProvider.ts` |
| Provider → data | `PersistenceStore.read/write/remove` | pull | same |
| Persistence → UI | `PersistenceState` snapshot (`local/syncing/connected/degraded/offline`) | subscribe | `persistence/PersistenceState.ts` |
| Continuity → cloud | `ContinuityTransport.push/pull` (revision-checked) | push | `sync/ContinuityTypes.ts` |

A system may depend on these contracts. It may **not** read a role from
`user_metadata`, read `SupabasePersistence` to decide who the operator is, or
treat `connected` as `synchronized`.

## 3. System-by-system

| System | Identity it needs | How it asks | Persists through | Must not |
|---|---|---|---|---|
| Chat Universe | chat/memory capability | route guard / admission | `MultiChatStore` → KvStore | write a cloud row directly |
| Cosmos | none for local work; identity only for apply | `EngineeringAuthorization` at the apply boundary | `CosmosObjectStore` → KvStore | use Supabase as an object store |
| Neural Map | none | — | `KnowledgeGraph`, `SavedViews` → KvStore | invent a second graph authority |
| Self-Development Laboratory | `engineering` to run commands; `project.apply` + L4 + grant to write the real project | `EngineeringAccess`, `EngineeringAuthorization`, server autonomy store | `DevelopmentJournal`, `MissionLedger`, `ImprovementQueue` → KvStore | derive authority from a model request |
| Agent systems | sandbox/engineering capability | dispatcher + autonomy | `AgentStore`, `AgentObjectives` → KvStore | persist a grant or a "running" claim |
| Studio / Acquisition | `administration` for protected actions | `requestGuard` + approval gates | own stores → KvStore | bypass the access gate |

## 4. Duplicate authorities: resolved and remaining

### Resolved by this mission

1. **Two local persistence stores.** `LocalPersistenceProvider` owned
   `lelu.persistence.*` while every application store used `KvStore`. The provider
   now delegates to `KvStore`, so the registry and the applications share one
   local authority.
2. **Two answers to "may this identity use engineering?"** The route asked
   "verified?" while the role table said "guest holds chat and memory only".
   `EngineeringAccess` is now the single translation, consumed by the routes.
3. **Two meanings of "token unset".** `engineerAuth.ts` said "disabled" while
   `engineerApi.ts` allowed an identity. The documentation now states the
   two-authority rule; the behaviour was already identity-gated.

### Remaining, and deliberately not collapsed

1. **Browser identity vs server identity.** `SupabaseIdentityProvider` reads the
   client's session for in-app status; `verifyRequestIdentity` re-verifies a
   bearer token (or LÉLU session) on the server for every route that acts on the
   real project. They are the same *provider*, different *evidence*, and the
   server never trusts the client's copy. Collapsing them would either put a
   token in the page or remove server verification — both worse.
2. **Role strings at the route boundary.** `GuardDecision.role` is a string
   (`"owner" | "admin" | …`) rather than `LeluRole`. It is produced by one
   function and consumed by one comparison; a future change should type it as
   `LeluRole` rather than add a third translation.
3. **MissionLedger's remote labels vs cloud status.** Intentionally separate: the
   ledger owns its own acknowledgement state and never inherits Supabase
   connectivity. This is a boundary, not a duplicate.
4. **`PersistenceState` still subscribes to `SupabasePersistence` for auth
   transitions** while reading status through the registry. Signing in has to be
   observed; the status translation itself is provider-neutral. A future
   auth-event contract would remove the import.

## 5. Migration path not taken (and why)

The application stores could be moved onto `PersistenceStore` one domain at a
time. That was **not** done because:

- it changes eight stores' write paths without changing user-visible behaviour;
- the local provider now shares their backing storage, so local recovery is
  already true and proven;
- the mission forbids claiming application-level provider mediation before it is
  operated, and a half-migrated tree would be exactly that claim.

The interface now exists (`PersistenceStore`), the local implementation satisfies
it, and `domainInventory.ts` records which domains are not yet mediated. That is
the honest integration point for the next mission.
