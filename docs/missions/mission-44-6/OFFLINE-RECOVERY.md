# Mission 44.6 — WP03 Offline and Recovery

**Requirement:** start without Supabase, create a conversation and a workspace,
modify the layout, restart, restore both, reconnect an authorized provider,
verify recovery and synchronisation, and test conflict handling — with no false
synchronisation indicator and no silent data loss.

**How this was tested:** `scripts/verify-offline-recovery.ts` runs as **two
separate operating-system processes** against one file-backed `localStorage`.
The write phase imports the real application stores cold; the read phase is a
fresh process that imports them cold again. `fetch` is replaced by a counter that
throws, so an accidental network call fails the proof instead of passing quietly.

## 1. Procedure and result

| Step | Action | Result |
|---|---|---|
| 1 | Start without Supabase | Supabase configuration removed; no boot request (`fetchCalls: 0`) |
| 2 | Create a conversation | `MultiChatStore.create` + one message; `flush()` called |
| 3 | Create a workspace | `WorkspaceStewardStore.setStage(conversation, "board")` (the layout the workspace opens in) |
| 4 | Modify its layout | Same call; the stage is committed to `lelu.workspace.steward.v1` |
| 5 | Restart the application | New process, same storage file |
| 6 | Restore the conversation and workspace | Conversation, message text and stage all present |
| 7 | Reconnect an authorized cloud provider | `describe("connected", ...)` — the connected state is reported as connected, **not** synchronized |
| 8 | Verify recovery and synchronization | Local recovery: proven. Synchronization: **not claimed**, because no transport acknowledged a revision |
| 9 | Conflict handling | `describe("connected", …, {conflict:1}, true)` reports `remote:"conflict"`, `synchronized:false` |

### Actual output (write process)

```json
{"phase":"write","ok":true,"fetchCalls":0,"ids":{"conversationId":"6f88bbff-9523-40ad-9cf1-7e7ab78c6b20","messageId":"recovery-message-1","objectId":"obj_1","agentId":"7889811b-7cde-422e-8ec6-8e362ea22f5a"}}
```

### Actual output (read process, fresh)

```json
{"phase":"read","ok":true,"fetchCalls":0,"restored":{"conversation":true,"message":true,"workspaceStage":true,"cosmosObject":true,"agent":true,"neuralRelationship":true},"cloud":{"status":"connected","synchronized":false},"conflict":{"remote":"conflict","synchronized":false},"localProvider":{"local":true,"remote":false,"state":"available"}}
```

Exit codes: write `0`, read `0`.

## 2. What was verified, precisely

- **Conversation + message:** the same conversation id and the same sentence
  text, restored by `MultiChatStore` in a process that had never seen the write.
- **Workspace layout:** the per-conversation stage survived the restart.
- **Cosmos spatial identity:** the object was restored by id with its name — not a
  picture of it.
- **Agent state:** the created agent exists after restart.
- **Neural Map relationship:** the node and the `proves` edge survived.
- **Local provider health:** `local:true`, `remote:false`, `state:"available"`.
- **No network:** `fetchCalls:0` in both processes.

## 3. Findings (real, and not hidden)

### F-1 Chat writes are coalesced for 250 ms

`MultiChatStore.persist` defers the serialisation by `COALESCE_MS = 250` and
installs `beforeunload` / `pagehide` / `visibilitychange` flushes. A clean unload
is covered. A **hard kill** (SIGKILL, power loss, a process that exits without
those events) inside the 250 ms window can lose the last write.

- This is a deliberate trade: a token stream writes once per burst instead of
  once per token.
- The recovery proof calls `flush()` explicitly, which is what a clean shutdown
  does.
- It is not a silent lie in the UI: the store only coalesces, it does not claim
  durability before the write lands.
- **Recorded as a durability caveat, not fixed**, because removing it would
  reintroduce per-token writes.

### F-2 An invalid stage value is dropped on reload

`WorkspaceStewardStore.setStage` accepts any string at runtime; `load()` filters
it against `STAGE_MODES`. A JavaScript caller (or an untyped path) that writes an
unknown stage gets a value that disappears after restart. The TypeScript type
prevents it at compile time, and this proof hit it once with the non-existent
`"focus"` stage.

- **Recorded**; a runtime validation/refusal would be the right fix and is listed
  in `REMAINING-BLOCKERS.md`.

### F-3 Connectivity is still not synchrony

Even when the client reports `connected`, the cloud domain reports
`synchronized:false` and the MissionLedger domain stays `local-only`. That is the
intended honesty, and it is asserted rather than assumed.

### F-4 Conflicts are first-class

A conflict produces `remote:"conflict"` and `synchronized:false`, with a detail
that says the record is not remotely synchronized. No count of conflicts is ever
folded into a success total.

## 4. What was NOT tested

- A **live** Supabase reconnect (sign in, transport acknowledgement, real remote
  revision). No project credentials or account exist in this workspace.
  `npm run verify:hydration` reports **NOT RUN (exit 2)**, not a pass.
- Multi-device conflict resolution against a real remote revision.
- A hard-kill test inside the 250 ms window (documented from the code path, not
  measured).

Those are the honest boundaries of this report. The local half — steps 1–6 — was
executed for real, across processes.
