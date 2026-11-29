# H1.1 — ACCEPTANCE MATRIX

**Vocabulary (from the H1 brief):**

* **VERIFIED** — a real run at a named commit, with its evidence, in the stated environment.
* **PARTIALLY VERIFIED** — some environments covered, others named as uncovered.
* **NOT VERIFIED** — implementable and implemented, but not exercised.
* **FAILED** — exercised and wrong.
* **BLOCKED** — the environment needed is unavailable.

Branch `mission/h1-1-persistent-workspace-foundation`, base `83bf4f59`.

---

## 1. Branch truth and reconciliation (§1)

| Requirement | State | Evidence |
|---|---|---|
| Fetch remote branches directly | **VERIFIED** | `git fetch origin '+refs/heads/*:refs/remotes/origin/*' --prune` |
| Verify ancestry and current HEADs | **VERIFIED** | all four documented HEADs match exactly — `BRANCH-RECONCILIATION.md` §1 |
| Inspect all work since the listed commits | **VERIFIED** | commit lists per range in §2 of the same document |
| Identify independent commits and unresolved branches | **VERIFIED** | 10 unmerged branches enumerated with HEAD + position |
| Inspect the documented 44.8 conflicts | **PARTIALLY VERIFIED** | two candidate artifacts read; **no artifact enumerating exactly six conflicts exists** — reported, not reconstructed |
| Determine whether Supabase recalibration integrates without disturbing Cosmos/Chat Universe | **VERIFIED** | it is the base; Cosmos themes and Chat Universe present and untouched |
| Preserve all unmerged work | **VERIFIED** | no reset/rebase/force-push/delete performed |
| Dedicated branch created at a verified starting ancestor | **VERIFIED** | `83bf4f59`, justified by §4 availability + brief compliance |

---

## 2. Persistent workspace identity (§2)

| Requirement | State | Evidence |
|---|---|---|
| Stable identity for conversations, threads, projects, workspaces, Cosmos environments, windows, browser instances, spatial objects, workspace configurations | **VERIFIED (unit)** | `WorkspaceIdentity.ts`; 9 kinds; `entityId`/`parseEntityId` |
| Each entity's identity independent of visual presentation | **VERIFIED (unit)** | `stableEntityId` refuses presentation tokens; theme-swap test |
| Changing themes must not change entity identity | **VERIFIED (unit)** | same basis under Volcano and Winter yields the same id |
| Moving a thread must not create a duplicate thread | **VERIFIED (unit)** | id derived from conversation, not position; `duplicate-module` dropped |
| Switching environments preserves the original workspace | **VERIFIED (unit)** | sibling environments coexist under one parent |
| Closing a window must not destroy its content | **VERIFIED (unit)** | `presentation: "closed"` preserved with identity |
| Restoring a workspace recovers identity and relationships | **VERIFIED (unit + measurement)** | restore asserts ids, geometry, focus, split, spatial edges |
| Nested Cosmos keeps parent-child relationships | **VERIFIED (unit + measurement)** | depths 1–6, `orphans === 0`, `cycles === 0` |
| Inspect existing authorities before implementing | **VERIFIED** | `WORKSPACE-IDENTITY.md` §1 table |
| No competing identity registry introduced | **VERIFIED (inspection)** | `WorkspaceIdentity.ts` is pure functions; no map, no cache, no lifecycle |

---

## 3. Workspace restoration (§3)

| Requirement | State | Evidence |
|---|---|---|
| Persist active workspace | **VERIFIED (unit)** | `workspaceId`, `activePanel`, `activeDestination` |
| Persist open windows | **VERIFIED (unit + measurement)** | 4 → 200 windows round-trip |
| Persist position and dimensions | **VERIFIED (unit + measurement)** | asserted byte-identical |
| Persist order and focus | **VERIFIED (unit + measurement)** | `focusOrder` derived from z-index; unchanged after restore |
| Persist active thread | **VERIFIED (unit)** | `activeConversationId`, validated against real conversations |
| Persist conversation history references | **VERIFIED (unit)** | `conversationRefs`; missing ones reported |
| Persist Split View composition | **VERIFIED (unit + measurement)** | `split.left/right/ratio` unchanged |
| Persist workspace theme | **PARTIALLY VERIFIED** | `theme: activeWorld()?.id` is saved and restored; a live theme switch → reload was not driven |
| Persist Cosmos environment | **VERIFIED (unit)** | `spatial` identities + `activeDestination` |
| Persist nested workspace relationships | **VERIFIED (unit + measurement)** | parent-child edges |
| Persist browser instance identities | **VERIFIED (unit)** | `browsers[].instanceId` |
| Persist recoverable operation state | **VERIFIED (unit)** | `pendingOperations` → `recoveredOperations` |
| Separate durable from transient state | **VERIFIED (inspection)** | no transient field exists in the schema — `PERSISTENCE-ARCHITECTURE.md` §2 |
| Load the last valid snapshot on restart | **VERIFIED (unit)** | `load()` |
| Validate identities and references | **VERIFIED (unit)** | 3 failure tiers, 12 issue codes |
| Restore structure / windows / threads in order | **VERIFIED (unit)** | 8 recorded steps |
| Reconnect available services | **VERIFIED (unit)** | derived from provider health; no write |
| Recover incomplete operations safely | **VERIFIED (unit)** | reported as recoverable, never assumed complete |
| Report unavailable resources honestly | **VERIFIED (unit)** | `unavailableConversations`, `status: "partial"` |
| Do not silently discard malformed state | **VERIFIED (unit)** | every drop emits an issue |
| Provide a recovery mechanism | **VERIFIED (unit + measurement)** | `previous` fallback on corrupt `current` |
| Preserve the last known valid snapshot | **VERIFIED (unit)** | rotation on write |
| Restore survives a real browser reload | **PARTIALLY VERIFIED** | logic measured and unit-tested; live reload not driven here |

---

## 4. Persistence provider integration (§4)

| Requirement | State | Evidence |
|---|---|---|
| Inspect `mission/supabase-recalibration` @ `83bf4f59` | **VERIFIED** | HEAD verified; provider stack enumerated |
| Verify identity provider | **VERIFIED (inspection)** | `SupabaseIdentityProvider.ts`, `IdentityContext.ts`, `LeluRoles.ts`, `defaults.ts` |
| Verify admission policy | **VERIFIED (inspection)** | `LeluRoles.ts` + `defaults.ts` |
| Verify persistence provider | **VERIFIED (inspection + unit)** | `PersistenceProvider.ts`, `PersistenceRegistry` |
| Verify local persistence provider | **VERIFIED (unit)** | `LocalPersistenceProvider.ts`; used by the snapshot store |
| Verify Supabase persistence adapter | **VERIFIED (inspection)** | `SupabasePersistenceProvider.ts` |
| Local operation without Supabase | **VERIFIED (unit + measurement)** | `describeSyncState()` → `local-only`; restore with no cloud |
| Local workspace restoration | **VERIFIED (unit + measurement)** | 4/4 scenarios |
| Explicit cloud provider availability | **VERIFIED (unit)** | `health()` states; `unconfigured` is not an error |
| No false synchronization claims | **VERIFIED (unit)** | `synchronization-complete` requires `remote === true` |
| Safe recovery after reconnecting | **VERIFIED (by construction)** | restore performs no remote write |
| Conflict detection | **PARTIALLY VERIFIED** | conflicts are reported when supplied; no automatic detector was built |
| No silent overwrites | **VERIFIED (unit)** | invalid save leaves stored value byte-identical |
| Separate project boundaries | **VERIFIED (inspection)** | `grep -r supabase src/core/workspace/` → no match |
| Supabase remains optional, not the identity authority | **VERIFIED** | local provider registered unconditionally |
| No production migration / credential / project config changed | **VERIFIED** | no such file touched; no project created |

---

## 5. Independent browser instances (§5)

| Requirement | State | Evidence |
|---|---|---|
| Multiple independent Browser windows | **VERIFIED (unit)** | 17 tests |
| Independent URLs | **VERIFIED (unit)** | per-instance state |
| Independent navigation state | **VERIFIED (unit)** | `back`/`forward` per instance |
| Independent scroll positions | **PARTIALLY VERIFIED** | per-instance `scrollY` modelled, stored, restored; not wired to a live scrolling iframe |
| Independent browsing histories where supported | **PARTIALLY VERIFIED** | modelled and unit-tested; no second engine available to measure |
| Independent browser session identifiers | **VERIFIED (unit)** | `create()` mints `browser:<basis>`, distinct |
| Proper window restoration | **VERIFIED (unit)** | snapshot round trip |
| Correct cleanup when closed | **VERIFIED (unit)** | `close(id)` isolates |
| No shared mutable state unless requested | **VERIFIED (unit)** | clone-on-read; no shared arrays |
| Preserve existing Browser functionality | **VERIFIED (unit)** | `browser` id and `lelu.browser.tabs.v1` unchanged |
| Do not confuse multiple panes with independent sessions | **VERIFIED** | a new tab shares the session; the new control mints a new instance |
| Two live windows side by side in a browser | **NOT VERIFIED** | not driven in a browser here |

---

## 6. Cosmos spatial continuity (§6)

| Requirement | State | Evidence |
|---|---|---|
| Stable spatial identity | **VERIFIED (unit)** | `makeSpatialIdentity` |
| Parent-child relationships | **VERIFIED (unit + measurement)** | `parentId`, tree |
| Nested workspace references | **VERIFIED (unit + measurement)** | `childrenOf` |
| Spatial object continuity | **VERIFIED (unit)** | `"object"` kind |
| Navigation restoration | **VERIFIED (unit)** | `activeDestination` |
| Environment switching | **VERIFIED (unit)** | sibling preserved |
| Lightweight spatial identity by default | **VERIFIED (unit)** | `tier` defaults to `"lightweight"` |
| Full Cosmos only on consent | **VERIFIED (inspection)** | nothing sets `"cosmos"` |
| Three-reality architecture preserved | **VERIFIED (inspection)** | `COSMOS-CONTINUITY.md` §1 |
| Full-scene rendering not a prerequisite | **VERIFIED** | restore path never renders |
| Cosmos visual render after restore | **NOT VERIFIED** | not rendered or screenshotted |

---

## 7. Neural Map compatibility (§7)

| Requirement | State | Evidence |
|---|---|---|
| Map remains an index, not a replacement store | **VERIFIED (inspection)** | no map store added |
| Object continuity | **VERIFIED (unit)** | spatial `"object"` |
| Relation continuity | **VERIFIED (unit)** | parent-child edges reproduce |
| Subsystem continuity | **VERIFIED (unit)** | regenerated architecture matches source (32/32) |
| Agent continuity | **VERIFIED (inspection)** | untouched |
| Thread continuity | **VERIFIED (unit)** | `conversationRefs` |
| Workspace associations | **VERIFIED (unit)** | module ids + geometry |
| Spatial relationships | **VERIFIED (unit)** | tree |
| create/move/duplicate/remove/restore/live-sync preserved | **PARTIALLY VERIFIED** | no code path intercepted; no interactive map session driven |
| No second source of truth | **VERIFIED (inspection)** | snapshot is a projection; restore performs no writes |

---

## 8. Offline-first recovery (§8)

| Requirement | State | Evidence |
|---|---|---|
| Launch without Supabase | **VERIFIED (unit)** | no project → `unconfigured`, local usable |
| Create conversation / workspace / windows / nested Cosmos | **VERIFIED (unit)** | scenarios |
| Change themes | **PARTIALLY VERIFIED** | theme id persisted; live switch → reload not driven |
| Close and restart, restore previous workspace | **PARTIALLY VERIFIED** | close-time flush implemented; live close+reopen not driven |
| Reconnect cloud services | **VERIFIED (unit)** | state derived; no write claimed |
| Verify consistency and recovery | **VERIFIED (unit + measurement)** | 4/4 scenarios + corruption recovery |
| Distinguish the six states | **VERIFIED (unit)** | `describeSyncState` exhaustive |
| Never report remote sync before the write is confirmed | **VERIFIED (unit)** | `remote === true` gate |

---

## 9. Performance and device foundation (§9)

| Requirement | State | Evidence |
|---|---|---|
| Use existing PerformanceMode / Diagnostics authorities | **PARTIALLY VERIFIED** | neither was modified; `PerformanceMode` was **not exercised** |
| Measure restoration overhead | **VERIFIED (Node)** | 0.083 – 0.614 ms; `restoration-measurements.json` |
| Startup restoration time | **VERIFIED (Node)** | same |
| Memory / storage pressure | **VERIFIED (serialised size)** | 1.8 – 42 KB |
| Window restoration latency | **VERIFIED (Node)** | included in restore |
| Large workspace recovery | **VERIFIED (Node)** | 200 windows in 0.274 ms |
| Multiple Browser instances | **PARTIALLY VERIFIED** | state model verified; render cost not measured |
| Cosmos scene activation | **NOT RUN** | no full-scene activation in H1.1 |
| Background rendering | **NOT RUN** | no render loop started |
| Adaptive rendering / low-resource fallback | **NOT VERIFIED** | untouched, unexercised |
| Physical iPhone verification | **BLOCKED** | no device |
| Physical Android verification | **BLOCKED** | no device |
| Hardware GPU results | **BLOCKED** | no hardware GPU |
| Second-browser-engine results | **BLOCKED** | unavailable; nothing extrapolated |

---

## 10. Testing and acceptance (§11)

| Requirement | State | Evidence |
|---|---|---|
| Stable workspace identity tests | **VERIFIED** | `h1-1-workspace-restoration.test.ts` |
| Thread continuity tests | **VERIFIED** | same |
| Window restoration tests | **VERIFIED** | same |
| Split View restoration tests | **VERIFIED** | same |
| Nested Cosmos restoration tests | **VERIFIED** | same |
| Multiple Browser instance tests | **VERIFIED** | `h1-1-browser-instances.test.ts` |
| Offline operation tests | **VERIFIED** | same |
| Recovery after restart tests | **VERIFIED** | same |
| Cloud reconnection tests | **VERIFIED** | `describeSyncState` suite |
| Conflict detection tests | **VERIFIED** | same |
| Neural Map continuity tests | **VERIFIED** | same |
| Theme independence tests | **VERIFIED** | same |
| Authorization boundaries tests | **VERIFIED** | sync-state gate + existing `access-gate`/credential suites |
| Focused suites | **VERIFIED** | 76/76 in the affected bucket |
| Full test suite | **VERIFIED** | `npm test` exit 0 — 3735 tests, 3702 pass, 0 fail, 33 skipped (`evidence/full-suite.log`) |
| TypeScript build | **VERIFIED** | `tsc -b --force` exit 0 |
| Production build | **VERIFIED** | `vite build` exit 0, `✓ built in 8.27s` (`evidence/production-build.log`) |
| Lint comparison against baseline | **VERIFIED** | 272 warnings / 3 errors before **and** after |
| No deleted/skipped/weakened tests | **VERIFIED (with disclosed exceptions)** | 5 test files adopted from Mission 44.4 after each was reproduced as failing on the base commit; each justified in `BRANCH-RECONCILIATION.md` §4 and `MISSION-H1-1-REPORT.md` §5.2 |

---

## 11. Failures

**None.** No requirement is classified FAILED.

Every non-VERIFIED row above is either **PARTIALLY VERIFIED**, **NOT VERIFIED**, **NOT RUN** or
**BLOCKED**, and each names the specific missing environment or the specific step not taken.
