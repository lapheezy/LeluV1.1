# H1.1 — WORKSPACE IDENTITY

**Principle:** *Identity before presentation.*

**Implementation:** `src/core/workspace/WorkspaceIdentity.ts`
**Tests:** `tests/h1-1-workspace-restoration.test.ts` (§1, §2, §4, §7)

---

## 1. The governing constraint: no second registry

The mission forbids a competing identity registry, and LÉLU already has exactly one authority for
every durable thing:

| Entity | Existing authority | Identity |
|---|---|---|
| Conversation, thread | `MultiChatStore` | conversation id (`activeId`, `get(id)`, `subscribe`) |
| Window | `GenesisCore.state.modules` | module id (`modules[id]`, `openModule(id)`) |
| Chat window | `GenesisCore` | `chat:<conversationId>` (`CHAT_WINDOW_PREFIX`) |
| Artifact window | `StudioStore` | `artifact:<id>` (`artifactIdOf`) |
| Atelier window | `AtelierStore` | `atelier:<projectId>` (`ATELIER_WINDOW_PREFIX`) |
| Browser window | `GenesisCore` + Browser panel | `browser`, now also `browser:<instanceId>` |
| World / theme | `WorldStore` | `activeWorld()?.id` |
| Environment (Cosmos) | **new, lightweight** | `spatial:<kind>.<basis>` |

`WorkspaceIdentity.ts` is therefore a **contract, not a store**. It has no map, no cache and no
lifecycle. It names the kinds that exist, reads and writes ids in one parseable form, refuses
presentation-derived ids, and describes the spatial identity. Every entity above stays owned by the
authority that already owned it.

---

## 2. One id form

```
kind:value          e.g.  conversation:abc123 ; workspace:created-1 ; spatial:cosmos.root
```

* `entityId(kind, value)` — composes; rejects an unknown kind or an empty value.
* `parseEntityId(id)` — returns `{ kind, value }` or **null**. `conversation:` (empty value),
  `nonsense:abc` (unknown kind), `no-separator` and `""` all return null, so a malformed id can never
  silently become a valid one.
* `entityKindOf(id)`, `isEntityId(id)` — thin readers over the same parse.

Nine kinds are recognised: `conversation`, `thread`, `project`, `workspace`, `cosmos`, `window`,
`browser`, `spatial`, `config`.

---

## 3. Why a theme change cannot change identity

`PRESENTATION_TOKENS` = `theme, family, palette, scene, genesisv2, cosmoslight, depth, tilt, glass`.

`stableEntityId(kind, basis)` **throws** if the basis contains one of those tokens, and
`isPresentationIndependent(value)` answers the same question without throwing. An id is minted once,
at creation, from the entity's own creation fact (`creationBasis()` = timestamp + random, for
genuinely new things) — never from a theme, a scene, a position or a z-index.

Proven by test:

* the same creation basis yields the same id under "Volcano" and under "Winter";
* `stableEntityId("workspace", "volcano-theme")` **throws** `/presentation/i`;
* `isPresentationIndependent("volcano-theme") === false`;
* `isPresentationIndependent("workspace-created-at-boot-1") === true`.

---

## 4. Why moving a thread cannot create a duplicate

The window id for a conversation is derived from the conversation, not from where the window sits:

```
chatWindowId(conversationId) === `chat:${conversationId}`
```

Two positions produce one identity. The same rule now holds for a Browser window
(`browser:<instanceId>`, §BROWSER-MULTI-INSTANCE.md).

The snapshot validator enforces this at the durable layer too: a duplicate module id in stored state
is **dropped and reported** (`duplicate-module`), so one window cannot become two across a restore.
`tests/h1-1-workspace-restoration.test.ts` asserts that a snapshot containing `browser` twice
restores exactly two modules, not three.

---

## 5. Why closing a window does not destroy its content

`presentation: "closed"` is a *presentation*, not a deletion. The snapshot keeps the module entry
(and therefore its id, status, geometry and any conversation reference) with
`presentation: "closed"`. Restoring re-hydrates it as a closed window rather than losing it.

Tested: a snapshot with `browser` closed and `memory` inline restores `browser` with
`presentation === "closed"` and its identity intact.

---

## 6. Lightweight spatial identity (Cosmos, §6 of the mission)

```ts
interface SpatialIdentity {
  id: string;                        // spatial:<kind>.<basis>
  kind: "cosmos" | "project" | "workspace" | "thread" | "object";
  parentId: string | null;           // parent environment, null at the root
  tier: "lightweight" | "cosmos";    // lightweight is the default
}
```

`makeSpatialIdentity(kind, basis, parentId?, tier = "lightweight")` produces three strings and a
tier. **Zero scene work**: no meshes, no materials, no render loop, no canvas. This is what satisfies
"lightweight spatial identity by default; full Cosmos presentation only when activated according to
workspace consent" — `tier: "cosmos"` is opt-in, and nothing in H1.1 sets it.

`buildSpatialTree(entries)` returns `{ roots, childrenOf, orphans, cycles }` **without rendering
anything**. Orphans (parent not present) and cycles (self-ancestry) are *reported*, never silently
reparented. `descendantsOf(tree, id)` walks depth-first and is cycle-safe.

Tested: a three-level chain (`cosmos → workspace → thread`) survives a save/load cycle with
`roots.length === 1`, `orphans.length === 0`, `cycles.length === 0`, and both descendants reached in
the right order; switching to a sibling environment leaves the original workspace entry present.

---

## 7. Currency with the existing interface

`src/core/workspace/WorkspaceIdentity.ts` imports nothing from `GenesisCore`, so `GenesisCore` can
import the snapshot layer without a cycle. Where `GenesisCore` needs the identity vocabulary it uses
the existing constants (`CHAT_WINDOW_PREFIX`, `conversationIdOf`) that this contract describes —
the contract did not replace them.
