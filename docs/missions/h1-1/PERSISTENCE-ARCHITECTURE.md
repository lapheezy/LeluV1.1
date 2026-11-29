# H1.1 — PERSISTENCE ARCHITECTURE

**Principle:** *Persistence before expansion.*

**Implementation:** `src/core/workspace/WorkspaceSnapshot.ts`
**Tests:** `tests/h1-1-workspace-restoration.test.ts` (§2, §3, §5, §6, §9)

---

## 1. The defect this replaces

Mission 44.4 and the V1 audit both recorded the same thing: **open windows did not survive a
reload.** The cause was measurable in `GenesisCore`:

```ts
function readStoredWorkspace(): "genesisv2" | null { ... }   // persists ONE string
...
modules:{},                                                   // rebuilt empty on every boot
```

The only durable fact was `activeScene`. Every window, its geometry, its stacking order, its
rotation, its group and the active thread were presentation-only and died with the tab.

---

## 2. Durable vs transient — an explicit boundary

The snapshot has a field for every durable fact and **no field at all** for transient state. That is
deliberate: a value that cannot be represented cannot leak into storage, and a restore cannot
resurrect nonsense.

| Durable (persisted) | Transient (not persisted anywhere) |
|---|---|
| Which windows exist (`id`) | hover / focus-visible |
| Presentation (`closed`/`inline`/`expanded`/`minimized`) | drag delta in flight |
| Window position, size, z-index, rotation, group | spinner / skeleton frames |
| Focus order (stacking, bottom-most first) | notice/snackbar text |
| Split View composition + divider ratio | per-frame engine values |
| Active panel, active conversation, active destination | streaming token buffers |
| Scene (`genesis` / `genesisv2`), UI control mode | input draft length mid-keystroke |
| Applied theme id | scene animation phase |
| Browser sessions: url, history, index, scroll | iframe-internal scroll of a cross-origin page |
| Spatial identities + parent-child edges | — |
| Referenced conversations | — |
| Operations mid-flight (`pendingOperations`) | — |

---

## 3. Schema (`WORKSPACE_SNAPSHOT_SCHEMA = 1`)

```ts
interface WorkspaceSnapshot {
  schema: 1;
  workspaceId: string;              // who this belongs to
  savedAt: number;
  scene: "genesis" | "genesisv2";
  uiControl: "auto" | "assisted" | "manual";
  activePanel: string;
  activeConversationId: string;
  activeWorkspace: string | null;
  activeDestination: string | null;
  theme: string | null;
  modules: PersistedModule[];       // id, presentation, status, updatedAt, position?, size?, zIndex?, rotation?, group?
  focusOrder: string[];             // stacking order, bottom-most first
  split: { left: string[]; right: string[]; ratio: number } | null;
  browsers: PersistedBrowser[];     // instanceId, url, title, history[], historyIndex, scrollY
  spatial: PersistedSpatial[];      // id, kind, parentId, tier
  conversationRefs: string[];
  pendingOperations: string[];
}
```

`buildSnapshot(input)` derives `focusOrder` from z-index, so the restored stacking is the stacking the
person left, and a `closed` window never appears in the focus order.

---

## 4. Validation: three tiers of failure

`validateWorkspaceSnapshot(raw)` never throws and never guesses.

**Tier 1 — structurally unusable → `ok: false`, `snapshot: null`.** Not an object; a foreign
`schema`; a missing/blank `workspaceId`. The caller must fall back rather than interpret.

| code | meaning |
|---|---|
| `not-an-object` | the stored value is not an object |
| `schema-mismatch` | `schema !== 1`; refusing to interpret a future format |
| `missing-workspace-id` | no workspace identity to attribute it to |

**Tier 2 — recoverable → `ok: true`, piece dropped, `recovered: true`.** The rest of the workspace is
recovered and every loss is reported.

| code | meaning |
|---|---|
| `module-without-id` | a window with no identity; dropped |
| `duplicate-module` | the same window id twice; duplicates dropped so one window cannot become two |
| `module-bad-presentation` | unknown presentation; repaired to `inline`, reported |
| `browser-without-id` | browser entry with no instance id; dropped |
| `duplicate-browser-instance` | two entries for one session; duplicates dropped |
| `spatial-invalid` / `spatial-duplicate` | unusable or repeated spatial identity; dropped |
| `spatial-dangling-parent` | parent not in the snapshot; **left as-is** so the loss stays visible |
| `focus-order-pruned` | focus order named a window that is not open; entry pruned |

**Tier 3 — repaired silently-by-value, reported as a warning:** out-of-range `split.ratio` is clamped
to `[0,1]`; a `historyIndex` outside its history is clamped; a non-positive window `size` is dropped
rather than restored as an invisible window.

> **No silent discard.** Every dropped or repaired value produces a `SnapshotIssue` that reaches the
> caller, and `restoreWorkspace()` surfaces it in the restoration report.

---

## 5. Storage: reuse, not a second store

`WorkspaceSnapshotStore` writes through the **existing** `LocalPersistenceProvider`
(`src/core/persistence/LocalPersistenceProvider.ts`), which already owns the `lelu.persistence.`
namespace. No second storage system, no second key convention, no competing authority.

It uses exactly two keys:

```
lelu.persistence.workspace.snapshot.current      the newest valid snapshot
lelu.persistence.workspace.snapshot.previous     the last known valid snapshot before that
```

### Write rules

1. **Validate before writing.** An invalid candidate is refused and the stored value is untouched.
   Tested: after `save(valid)`, `save({...invalid})` leaves the current entry byte-identical.
2. **Rotate.** The existing `current` is read and, once the new value has been accepted, written to
   `previous`. The last known valid snapshot therefore always survives the next launch.

### Read rules

1. **Durability gate.** If the backing storage cannot survive a reload, `load()` returns
   `source: "none"` with a `storage-not-durable` warning. Reporting in-memory state as a restored
   workspace would be *simulated persistence*, which the mission forbids.
2. Try `current`. If usable, use it (`source: "current"`).
3. If `current` is refused, try `previous` (`source: "previous"`, `recovered: true`) and prefix each
   of `current`'s issues with *"The current snapshot was rejected: …"* so the reason survives.
4. Otherwise `source: "none"` with the issues.

Tested: corrupting `current` to `{schema:1, garbage:true}` yields `source === "previous"`,
`recovered === true` and a usable snapshot.

---

## 6. Persistence providers (§4 of the mission)

H1.1 consumes the provider stack inherited from `mission/supabase-recalibration` at `83bf4f59`; it
adds no provider.

| Piece | File | Role in H1.1 |
|---|---|---|
| Identity provider | `src/core/identity/SupabaseIdentityProvider.ts`, `IdentityContext.ts`, `LeluRoles.ts` | present; **not** LÉLU's identity authority |
| Admission policy | `identity/defaults.ts` + `LeluRoles.ts` | present; unchanged |
| Persistence contract | `src/core/persistence/PersistenceProvider.ts` | `id`, `label`, `kind`, `health()` |
| Registry | same file (`PersistenceRegistry`) | `register/unregister/get/all/local/cloud/hasLocal/health` |
| Local provider | `LocalPersistenceProvider.ts` | the durable path H1.1 writes through |
| Supabase adapter | `SupabasePersistenceProvider.ts` | one cloud provider; optional |
| Defaults | `defaultProviders.ts` | registers local **always**, Supabase as cloud |

`PersistenceHealth` is the honesty mechanism: `{ state, local, remote, authenticated, detail }`.
**`remote: true` is the only thing that can make a caller believe a remote write happened**, and
`SupabasePersistenceProvider` leaves `remote: false` for `disabled`, `connecting`, `signed_out` and
`degraded` — including `degraded`, where it *is* authenticated but writes are failing.

---

## 7. Offline-first operation

* With no Supabase project: the registry holds a usable local provider and reports the cloud half
  `unconfigured`. `describeSyncState()` returns `local-only`.
* Restoration never calls the network. `restoreWorkspace()` reads the store and derives the
  connectivity line from the **already-existing** registry health, so a restore works with the
  network unplugged and makes no claim about it.
* `synchronization-complete` is returned only when a cloud provider reports
  `state === "available" && remote === true`. Anything else is `synchronization-pending`,
  `local-only`, `recovery-required` or `conflict-detected`.

---

## 8. Failure behaviour summary

| Situation | Behaviour |
|---|---|
| No storage at all (SSR, blocked, private) | `source: "none"`, `storage-not-durable`, fresh workspace; nothing simulated |
| Storage present but empty | `source: "none"`, fresh workspace |
| `current` corrupt | `previous` used, `recovered: true`, both issue sets reported |
| `current` and `previous` corrupt | `source: "none"`, all issues reported, fresh workspace |
| Write throws (quota) | `save()` returns `ok: false`, previous value untouched |
| Snapshot references a missing conversation | `status: "partial"`, id listed in `unavailableConversations` |
| Operation mid-flight at save | listed in `recoveredOperations`, reported as recoverable, not assumed complete |
