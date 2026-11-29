# H1.1 — OFFLINE-FIRST RECOVERY

**Principle:** *Recovery before complexity. No false synchronization claims.*

---

## 1. The required workflow, step by step

The mission specifies eleven steps. Each is mapped to what actually implements it, and to how it was
exercised here.

| # | Step | Implemented by | Exercised |
|---|---|---|---|
| 1 | Launch without Supabase | `installDefaultPersistenceProviders()` registers local always, Supabase as cloud; no project → `unconfigured` | **yes** — `describeSyncState()` returns `local-only` with no cloud configured |
| 2 | Create a conversation | `MultiChatStore` (unchanged) | existing suite |
| 3 | Create a workspace | `WORKSPACE_ID` snapshot + spatial identity | **yes** — snapshot save/restore |
| 4 | Open multiple windows | `GenesisCore.modules` → snapshot `modules[]` | **yes** — 4 → 200 windows measured |
| 5 | Create a nested Cosmos environment | `makeSpatialIdentity(parentId)` | **yes** — 6 nesting levels measured |
| 6 | Change themes | `WorldStore`; `theme: activeWorld()?.id` persisted | **partially** — theme id persists; a live theme switch followed by reload was not driven |
| 7 | Close the application | debounced save + `pagehide`/`beforeunload` flush | **code path present**; not driven live |
| 8 | Restart | `restoreWorkspace()` in a lazy `useState` initialiser | **yes** — restore measured and asserted |
| 9 | Restore the previous workspace | windows, geometry, focus, split, thread, scene | **yes** — identity/geometry/focus/split asserted identical |
| 10 | Reconnect cloud services | `PersistenceRegistry.health()` → `describeSyncState()` | **yes** — state derived honestly; no write is claimed |
| 11 | Verify consistency and recovery | `restoreWorkspace` report + `verify-workspace-restoration.ts` | **yes** — 4/4 scenarios, corruption recovery asserted |

**Honest limit:** steps 6–7 (a live theme change followed by closing and reopening a real browser tab)
were not driven end-to-end in this environment. The persistence of the theme id, the close-time flush
and the restart restore are each implemented and separately verified, but the *full live sequence in a
browser* is **NOT VERIFIED**.

---

## 2. The six states, kept mutually exclusive

`describeSyncState()` in `src/core/workspace/WorkspaceRestoration.ts` returns exactly one of:

| State | When |
|---|---|
| `local-only` | no cloud provider, or every cloud provider is `unconfigured` |
| `remote-available` | reserved; not returned by the current derivation |
| `synchronization-pending` | a cloud provider exists but does not report an actual remote write (`connecting`, `signed_out`, `degraded`, `unavailable`) |
| `synchronization-complete` | the **only** honest case: a cloud provider reports `state === "available"` **and** `remote === true` |
| `recovery-required` | the last snapshot needed repair, or came from `previous` |
| `conflict-detected` | conflicts were supplied explicitly; nothing was overwritten |

Precedence, so a rosy claim can never mask a problem:

```
conflict-detected  >  recovery-required  >  (provider-derived states)
```

Tested:

* `describeSyncState()` never returns `synchronization-complete` in an environment with no verified
  remote; if `remote` is false the state must be one of the four non-complete states;
* `describeSyncState({ conflicts: [...] })` → `conflict-detected`, `remote: false`, and the conflict
  ids appear in the detail;
* `describeSyncState({ recoveryRequired: true })` → `recovery-required`, outranking any sync claim.

---

## 3. Local persistence · remote persistence · the difference that matters

| | Local | Remote |
|---|---|---|
| Provider | `LocalPersistenceProvider` (`lelu.persistence.`) | `SupabasePersistenceProvider` |
| Health `local` | `true` | `true` |
| Health `remote` | **always `false`** | `true` **only** for `connected` |
| Usable with no network | yes | no |
| Required by H1.1 | **yes** | no |

`LocalPersistenceProvider.health()` reports `remote: false, authenticated: false` unconditionally. It
describes itself as *"in memory only for this session"* when `localStorage` is unavailable, and as
`degraded` with the failure text when a write throws. It never claims a durable write it did not make.

`SupabasePersistenceProvider.health()` deliberately keeps `remote: false` for `degraded` — the case
where it *is* authenticated but some cloud writes are failing — and its `connected` detail states:
*"Connectivity alone does not prove every store reconciled."*

---

## 4. Safe recovery after reconnecting

Nothing in the restore path writes to a remote. Reconnection therefore cannot overwrite local state
as a side effect of restoring. The sequence is:

1. restore from local (works with the network down);
2. derive the sync state from provider health (a report, not a write);
3. if conflicts are detected, report them and overwrite neither side.

Conflict detection is **supplied**, not invented: `describeSyncState({ conflicts })` reports the ids it
is given. H1.1 does not guess that two records conflict, and it does not auto-merge. This is the
conservative choice the mission asks for — *no silent overwrites* — and it is stated here rather than
overclaimed as an automatic reconciliation engine.

---

## 5. Separate project boundaries

Supabase remains an **optional provider**, not LÉLU's identity authority:

* no production migration, credential or project configuration was created or modified;
* no additional Supabase project was created;
* the app runs, restores and persists with `SUPABASE_*` entirely absent;
* `PersistedSpatial`, `WorkspaceSnapshot` and `BrowserInstances` contain no Supabase type, import or
  dependency.

Verifiable by inspection: `grep -r "supabase" src/core/workspace/` returns nothing.

---

## 6. What is verified, and what is not

| Claim | State |
|---|---|
| Workspace restores with no cloud provider at all | **VERIFIED (unit + measurement)** |
| Sync state never claims remote synchrony without a provider that reports it | **VERIFIED (unit)** |
| Conflict is reported, nothing overwritten | **VERIFIED (unit)** |
| Recovery from a corrupt current snapshot | **VERIFIED (unit + measurement)** |
| No Supabase dependency in the new modules | **VERIFIED (inspection)** |
| Full live sequence: theme change → close tab → reopen → reconnect cloud | **NOT VERIFIED** — not driven in a browser here |
| Real Supabase reconnection after an outage | **NOT VERIFIED** — requires a configured project and a live outage; out of scope and prohibited from being fabricated |
| Physical device offline behaviour | **BLOCKED** — no physical iPhone/Android |
