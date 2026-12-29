# H1.2 — COSMOS AND CHAT CONTINUITY

## 1. What survives, and what does not

| State | Survives restart | Mechanism | Honest note |
| --- | --- | --- | --- |
| Chat Universe conversations | yes | snapshot + journal | message existence is 0 ms durable |
| Conversation history and order | yes | append order preserved | no re-sort by timestamp |
| Active conversation | yes | `activeId` in the snapshot, validated against restored ids | falls back to the first conversation if the id is gone |
| Unread counts, pin, archive, tags, links, project | yes | same snapshot | coalesced (250 ms) |
| Workspace stage per conversation | yes | steward snapshot, **validated** | an unknown stage is refused/quarantined, not applied |
| Split View / steward mode, focus, focus ids | yes | steward snapshot, validated | focus ids for closed windows are kept and harmless |
| Hand-placed window geometry | **no** | the steward re-solves from policy | documented behaviour, not a regression |
| Open composition / region | **no** | only `lastRegionKey` | a reload starts at the Cosmos (documented in `InterfaceCompositionStore`) |
| Themes | yes | existing `KvStore` preferences | not changed by H1.2 |
| Cosmos objects, groups, trash | yes | `CosmosObjectStore` + new validation | invalid geometry quarantined, bytes kept |
| Parent/child relationships | yes, repaired | validator clears dangling/cyclic links and reports | the object itself is kept |
| Neural Map nodes/edges/views | yes | existing local stores | not changed by H1.2 |
| Agent records | yes | `AgentStore` | interrupted runs are flagged, **not resumed** |
| Agent execution | **no** | — | a restored record is not a running process |
| Engineering workspace copies | separate | server-side `WorkspaceRuntime` | not part of browser persistence |

## 2. What is recoverable identity, not resurrection

`MultiChatStore` now clears `processing: true` on boot and counts it
(`recoveryReport().interruptedTurns`). Before H1.2 a conversation could come
back claiming a turn was still running, with no process behind it. The rule is
now explicit:

> A restored record means the state was saved. It does not mean the work
> resumed.

The same rule applies to agents: `AgentStore` marks interrupted runs; nothing
auto-starts them. Recovery is a lifecycle decision (`resume` is an explicit
action), never a side effect of loading data.

## 3. Cosmos restoration path

```
CosmosObjectStore.load()
  → validateCosmosObjects(saved.objects)   finite geometry, ids, parents
  → validateCosmosObjects(saved.trash)     trash is validated too
  → quarantine rejected objects (bytes + reason)
  → clear dangling/cyclic parents, count them
  → normalizeLegacyPlacement(version)
  → recoveryReport()                       status, issues, repairedParents, rejected
```

Partial state restoration is prevented by validating **before** installing any
object: `this.objects` is only populated from `valid`. An object that failed
geometry validation never appears at `NaN`, and it is never silently dropped —
its bytes are in the workspace quarantine.

## 4. Workspace restoration path

```
WorkspaceStewardStore.current()
  → validateStewardSnapshot(KvStore.get(lelu.workspace.steward.v1))
  → migrate old version / repair invalid fields / quarantine rejects
  → state
```

A version this build cannot read is **refused and preserved**; the store falls
back to defaults for the session but does not overwrite the newer data. That is
the difference between "I cannot read this" and "there was nothing here".

## 5. Unchanged by deliberate choice

- Themes and character/experience preferences keep their existing stores; adding
  validation there is mechanical but was not part of the failing behaviour
  observed in 44.6.
- Neural Map relationships were already versioned and local.
- Open-window restoration remains intentionally shallow: restoring a stack of
  windows from a previous session is a product decision, and this mission did not
  make product decisions.
