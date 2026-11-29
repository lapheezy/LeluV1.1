# H1.1 — COSMOS CONTINUITY

**Principle:** *Persistence before expansion. Lightweight before full-scene.*

**Implementation:** `SpatialIdentity` in `src/core/workspace/WorkspaceIdentity.ts`;
`PersistedSpatial` in `src/core/workspace/WorkspaceSnapshot.ts`
**Tests:** `tests/h1-1-workspace-restoration.test.ts` (§4, §7)

---

## 1. The three realities, and which one H1.1 touched

| Reality | Authority | H1.1's relationship |
|---|---|---|
| **UI Universe** — interface and workspace | `GenesisCore.modules`, `GenesisInterface`, `GenesisModuleHost` | H1.1 persists and restores it (windows, geometry, focus, scene) |
| **LÉLU's World** — environment, dimension, spatial objects | `WorldStore` / `ThemeFamilies` / `cosmosTheme` for presentation; **new** lightweight spatial identity for structure | H1.1 adds *identity only*; it does not touch the theme or world engine |
| **Chat Universe** — conversational / connective | `MultiChatStore`, `ThreadObjects` | H1.1 references conversation ids and restores the active thread; it does not restructure chat |

No existing authority in any of the three was replaced, re-centralised or duplicated.

---

## 2. What "spatial identity" means here

Every thread, project, workspace and environment can acquire its own spatial identity:

```ts
interface SpatialIdentity {
  id: string;                        // spatial:<kind>.<basis>
  kind: "cosmos" | "project" | "workspace" | "thread" | "object";
  parentId: string | null;           // null = a root environment
  tier: "lightweight" | "cosmos";    // lightweight is the DEFAULT
}
```

Requirements from the mission, mapped:

| Requirement | Implementation |
|---|---|
| Stable spatial identity | `makeSpatialIdentity()` → `stableEntityId("spatial", …)`, which refuses presentation-derived bases |
| Parent-child relationships | `parentId`, preserved verbatim through the snapshot |
| Nested workspace references | `buildSpatialTree()` → `childrenOf` map |
| Spatial object continuity | `"object"` is a first-class kind |
| Navigation restoration | active destination is persisted (`activeDestination`) and restored |
| Environment switching | a sibling environment coexists; switching does not delete the original |
| Lightweight by default | `tier` defaults to `"lightweight"`; **nothing** in H1.1 sets `"cosmos"` |
| Full Cosmos only on consent | `tier: "cosmos"` is an explicit, opt-in value; H1.1 never promotes automatically |

---

## 3. Lightweight is not a stub — it is a deliberate cost floor

A spatial identity is **three strings and a tier**. There is no scene graph, no material, no mesh, no
canvas and no render loop. This is what lets a nested environment persist while its full visual
presentation is inactive, which is exactly the requirement:

> The Cosmos must preserve its spatial identity even when its full visual environment is not active.

The measurement confirms the cost: the `heavy` scenario in
`evidence/restoration-measurements.json` restores **19 spatial nodes across 6 nesting levels** as part
of a 200-window workspace in **0.274 ms** and **41 892 bytes**. Full-scene rendering is not a
prerequisite for spatial persistence and is not performed on the restore path.

---

## 4. Structure is validated, never silently repaired

`buildSpatialTree(entries)` returns:

* `roots` — `parentId === null`;
* `childrenOf` — parent id → direct children;
* `orphans` — `parentId` names an id that is not present;
* `cycles` — an entry that is its own ancestor (walk is cycle-safe).

`descendantsOf(tree, id)` walks depth-first with a visited set, so a malformed cycle cannot hang the
walker.

In the snapshot validator, a **dangling parent is preserved as-is** and reported as
`spatial-dangling-parent`. It is deliberately *not* reparented to the root: reparenting would hide a
real loss behind a tidy-looking tree, and the mission requires unavailable resources be reported
honestly.

---

## 5. Nested Cosmos restoration, proven

The verification script builds a chain `cosmos → workspace(×depth) → thread → object` and asserts
after restore that:

* `orphans === 0` and `cycles === 0`;
* `descendantsOf("spatial:cosmos.root").length === spatial.length - 1` — the entire nested tree is
  reachable, at depth 1, 3, 4 and 6.

`tests/h1-1-workspace-restoration.test.ts` additionally proves that switching to a sibling workspace
keeps the original entry present under the same parent.

---

## 6. What is *not* done, on purpose

* **No full-scene activation logic.** Choosing when to escalate `lightweight → cosmos` is a consent
  and cost decision that belongs to the workspace, not to the persistence layer. H1.1 provides the
  field and the default; it does not automate promotion.
* **No new environment registry.** `WorldStore` remains the authority for worlds and themes. The
  spatial identity is the *structural* identity, not a second theme provider.
* **No Cosmos rendering measurements.** Scene-activation cost is not measured here; see
  `PERFORMANCE-MEASUREMENTS.md` for the explicit gap.
