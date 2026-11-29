# H1.1 — RESTORATION VALIDATION

**Principle:** *Recovery before complexity.*

**Implementation:** `src/core/workspace/WorkspaceRestoration.ts`, wired into
`src/app/scene/genesis/GenesisCore.tsx`
**Tests:** `tests/h1-1-workspace-restoration.test.ts` (§3, §4, §5)
**Measurement:** `scripts/verify-workspace-restoration.ts` →
`evidence/restoration-measurements.json`

---

## 1. The eight-step sequence, and where each one actually happens

The mission specifies the restart order. Every step is performed and **recorded**; the
`RestorationReport.steps` array is the receipt.

| # | Step | Implemented in | What it does |
|---|---|---|---|
| 1 | Load the last valid workspace snapshot | `WorkspaceSnapshotStore.load()` | `current`, else `previous`, else nothing; never invents |
| 2 | Validate entity identities and references | `validateWorkspaceSnapshot` + `restoreWorkspace` | schema, identity form, browser instance ids; drops and reports |
| 3 | Restore workspace structure | `restoreWorkspace` → `GenesisCore` init | `scene`, `uiControl`, `activePanel`, `activeDestination` |
| 4 | Restore windows and geometry | `moduleStateFromSnapshot()` in `GenesisCore` | position, size, zIndex, rotation, group, status |
| 5 | Restore active threads | `restoredActiveConversationId` in `GenesisCore` | only if the conversation exists; otherwise the store's own active id |
| 6 | Reconnect available services | `describeSyncState()` | derived from `PersistenceRegistry.health()`; reported, not claimed |
| 7 | Recover incomplete operations safely | `restoreWorkspace` | `pendingOperations` surfaced as recoverable |
| 8 | Report unavailable resources honestly | `restoreWorkspace` | `unavailableConversations`, issues, `status` |

Every step carries `{ step, ok, detail }`. A partial restore therefore cannot look complete: step 5
reports `ok: false` when a referenced conversation is absent.

---

## 2. Status vocabulary

| Status | Meaning |
|---|---|
| `restored` | a snapshot loaded from `current` and everything it referenced resolved |
| `recovered` | the `previous` known-valid snapshot was used, or a repair was needed |
| `partial` | restored, but identity problems or unavailable conversations were reported |
| `empty` | nothing usable on this device; a fresh workspace is appropriate |
| — | (`failed` is reserved for a caller-level failure; `restoreWorkspace` itself never throws) |

Precedence: `recovered` beats `partial` beats `restored`.

---

## 3. How `GenesisCore` performs the restore

The restore runs **once**, inside a lazy state initialiser, so a re-render can never re-read storage
and clobber live edits:

```ts
const [restored] = useState<RestorationReport>(() => {
  const report = restoreWorkspace(workspaceSnapshotStore(), {
    knownConversationIds: initialWorkspace.conversations.map((c) => c.id),
  });
  if (report.snapshot && report.snapshot.browsers.length) {
    BrowserInstanceRegistry.getInstance().fromSnapshot(report.snapshot.browsers);
  }
  return report;
});
```

The initial `GenesisUIState` then reads from that report:

| Field | Restored from | Fallback |
|---|---|---|
| `modules` | `moduleStateFromSnapshot(restored)` | `{}` |
| `activeConversationId` | `restoredActiveConversationId` (snapshot id, validated against real conversations) | `MultiChatStore`'s `activeId` |
| `activePanel` | `restoredPanel(restored)` | `"none"` |
| `activeScene` | `restored.snapshot?.scene` | `readStoredWorkspace()` (the legacy scene key) |
| `uiControl` | `restored.snapshot?.uiControl` | `"manual"` |

**Backward compatibility.** The legacy `lelu.workspace` scene key is still read as the fallback, so a
person whose only stored state is `genesisv2` is not reset to `genesis`. No existing key was removed
or renamed.

---

## 4. Persistence during a session

Two effects in `GenesisCore`:

1. **Debounced save (400 ms)** on changes to `activeScene`, `uiControl`, `activePanel`,
   `activeConversationId`, `activeWorkspace`, `activeDestination`, `modules`, `conversations`.
   A window drag writes once, not once per frame.
2. **Flush on `pagehide` / `beforeunload`** via `durableStateRef.current`, so a debounce cancelled by a
   closing tab does not lose the last move.

The write path is `persistWorkspaceSnapshot(...)` from `WorkspaceSnapshot.ts` — a symbol imported from
the workspace module, not a closure over component state, so a render cannot capture a stale store.

---

## 5. Measured restoration (real numbers, this VM)

From `evidence/restoration-measurements.json`, produced by
`npx tsx scripts/verify-workspace-restoration.ts`:

| Scenario | Windows | Browsers | Spatial | save | load | restore | Snapshot |
|---|---|---|---|---|---|---|---|
| minimal | 4 | 1 | 4 | 0.444 ms | 0.122 ms | 0.614 ms | 1 811 B |
| typical | 20 | 3 | 10 | 0.069 ms | 0.184 ms | 0.083 ms | 5 856 B |
| large | 60 | 6 | 13 | 0.165 ms | 0.069 ms | 0.241 ms | 14 172 B |
| heavy | 200 | 12 | 19 | 0.248 ms | 0.198 ms | 0.274 ms | 41 892 B |

A 200-window workspace restores in **0.274 ms** from a **42 KB** snapshot. See
`PERFORMANCE-MEASUREMENTS.md` for the honesty caveats on these numbers.

---

## 6. What the measurement script verifies (not just times)

Each scenario asserts, and fails the process if untrue:

* `status === "restored"` and all windows came back (`modules.length === windows`);
* all browser sessions came back (`restoredBrowsers.length === browsers`);
* window `position` and `size` are byte-identical to what was saved;
* `focusOrder` is unchanged (stacking survived);
* `split` is unchanged (Split View composition survived);
* `buildSpatialTree` yields `orphans === 0`, `cycles === 0`, and
  `descendantsOf(root).length === spatial.length - 1` (the whole nested Cosmos is reachable);
* a non-first browser session still has its full 6-entry history (sessions did not collapse).

Separately it verifies **recovery**: after two saves, corrupting `current` must produce
`source === "previous"`, `recovered === true`, a usable snapshot, and `status === "recovered"`.
And it verifies **local-only**: a save/restore through the local store with no cloud provider at all
returns `restored`.

---

## 7. What is *not* verified

| Claim | State | Reason |
|---|---|---|
| Restoration survives a real browser reload | **PARTIALLY VERIFIED** | the store, validator and restore are unit-tested and measured; a live browser reload was not driven in this environment |
| Restoration latency on a physical device | **BLOCKED** | no physical iPhone/Android available; Node numbers are not device numbers |
| `localStorage` quota behaviour on a real full device | **NOT VERIFIED** | write-failure path is unit-tested via an injected throwing storage; no real quota exhaustion was induced |
| Cross-origin iframe scroll restoration | **NOT VERIFIED** | cross-origin page scroll is not observable from the parent document; the field exists and round-trips, but nothing populates it from a live iframe |
