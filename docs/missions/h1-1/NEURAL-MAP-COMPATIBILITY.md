# H1.1 — NEURAL MAP COMPATIBILITY

**Principle:** *One authority before parallel systems. The map is an index, not a store.*

---

## 1. What the Neural Map may and may not become

The mission is explicit: the Neural Map remains an **index over existing authorities**, not a
replacement store, and H1.1 must not create a second source of truth.

H1.1 therefore **adds nothing to the Neural Map**. It makes the map's inputs durable:

| Map subject | Authority (unchanged) | What H1.1 now guarantees |
|---|---|---|
| Objects | `ThreadObjects`, spatial `"object"` kind | the object's spatial identity survives a restart |
| Relations | existing relation records / `ThreadObjects` links | the parent-child edge is persisted verbatim and validated |
| Subsystems | existing subsystem modules | untouched |
| Agents | `GenesisCognitionState.agents` | untouched |
| Threads | `MultiChatStore` conversation ids | `conversationRefs` persist and are validated against what exists |
| Workspace associations | `GenesisCore.state.modules` | module ids, geometry and focus order persist |
| Spatial relationships | **new lightweight `SpatialIdentity`** | `parentId` persisted; tree rebuilt without rendering |

---

## 2. Why this is continuity rather than duplication

Before H1.1, a restart produced `modules: {}` and no spatial structure at all. Any index built over
that state was rebuilt from nothing, and the relationships it described were gone.

After H1.1, `restoreWorkspace()` returns the same ids the map indexes. Because an id is minted from
the entity's creation and never from presentation (`WORKSPACE-IDENTITY.md` §3), an id that the map
recorded before the restart is the *same* id after it. The map does not need a new store — it needs its
subjects to keep their names, which they now do.

This is asserted directly:

> **"Neural Map relationships survive because spatial identity is the same id the map indexes"** —
> `tests/h1-1-workspace-restoration.test.ts`. A three-level chain
> `cosmos → workspace → thread` is saved, restored, and `buildSpatialTree` reproduces exactly the same
> edges: root at `cosmos`, its first child the workspace, that environment's first child the thread.

---

## 3. Existing create / move / duplicate / remove / restore behaviour

Because H1.1 does not intercept any map operation, every existing verb keeps its existing owner:

| Verb | Owner | Effect of H1.1 |
|---|---|---|
| create | the owning store (`ThreadObjects`, `MultiChatStore`, …) | none — id minting is unchanged for existing entities |
| move | `GenesisCore` module geometry / spatial parent | position and `parentId` are now *persisted*, so a move survives a reload |
| duplicate | the owning store | none; the snapshot validator drops duplicate module ids so a duplicate cannot become two windows (`duplicate-module`) |
| remove | the owning store | none; a *closed* window keeps its identity (`presentation: "closed"`) rather than being erased |
| restore | **new**: `restoreWorkspace()` | rehydrates ids and edges; it does not write to any store |
| live sync | existing subscriptions (`MultiChatStore.subscribe`, `WorldStore` subscriptions) | untouched |

---

## 4. The one thing H1.1 refuses

It does not create a spatial registry, a map store, or a relation collection of its own. The snapshot
carries `spatial: PersistedSpatial[]` as **serialised index input** — a projection written at save and
read at restore — not as a live authority. Nothing queries it during normal operation; the live
authorities are asked, as before.

Tested consequence: `restoreWorkspace` returns a snapshot and a report. It performs no writes and
mutates no store, so the map's live-sync behaviour cannot be disturbed by a restoration.

---

## 5. Verification status

| Claim | State |
|---|---|
| Spatial edges reproduce identically across a restart | **VERIFIED (unit + measurement)** — asserted in the test suite and in `verify-workspace-restoration.ts` for depths 1–6 |
| Conversation references survive and are validated | **VERIFIED (unit)** — `conversationRefs`, `unavailableConversations` |
| Module ids (windows) survive and cannot duplicate | **VERIFIED (unit)** — `duplicate-module` |
| Existing create/move/duplicate/remove/live-sync unaffected | **PARTIALLY VERIFIED** — H1.1 touches none of those code paths, and the existing persistence/genesis suites pass, but no interactive map session was driven in a browser here |
| Neural Map visual render after restore | **NOT VERIFIED** — not rendered or screenshotted in this environment |
