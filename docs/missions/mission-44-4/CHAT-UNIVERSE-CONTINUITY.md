# Mission 44.4 — Chat Universe Continuity

The acceptance question: does a thread survive a theme change, a move into Split View, another
workspace, a return, and a reload — with its identity, its history and its order intact?

A real thread was created through the app's own composer, and the app made one real reply (a provider
call) — so this is a conversation with two turns, not a seeded fixture. The stored state below comes
from the app's own store as it writes it:

`localStorage["lelu.multichat.workspace.v1"]` → `{ conversations: [...], activeId }` (MultiChatStore,
persisted through KvStore).

## 1. The thread

| Field | Value |
| --- | --- |
| User message | `Mission 44.4 continuity probe mx1pzbh8` |
| Conversation id | `cc2a7568-7916-4b39-8b5d-48d4e8430e45` |
| Title | `Mission 44.4 continuity probe mx1pzb` |
| Turns | 2 — `user` (timestamp 1795949545751), `assistant` (1795949558439) |
| Assistant reply | began “The mission ledger is empty — no record for `mx1pzbh8` exists…” |

Turn 1 (user) → turn 2 (assistant) ordering preserved; timestamps preserved; the id is the same string
through every step below.

## 2. The sequence

| Step | What was done | What was observed |
| --- | --- | --- |
| 1. Open in Primary Cosmos | thread created from the Cosmos chat box | conversation stored, id assigned |
| 2. Switch to Volcano | `setTheme("volcano")` through the picker path | chat surface not remounted (`draftSurvived`, element marker held); conversation unchanged |
| 3. Move into Split View | opened as its own `chat:<id>` module window, then Split | window id is `chat:cc2a7568-…`, i.e. the conversation id **is** the spatial identity; second pane next to it (x=96 w=660 / x=766 w=660) |
| 4. Open another workspace | the second pane was another conversation, and the Chat Universe was opened and closed over the top | both windows kept their ids and geometry |
| 5. Return to the original thread | from the workspace bar tab | same window id, same conversation |
| 6. Reload | `page.reload()` | both windows restored at identical geometry (x=96/766, 660×666); the thread still has 2 turns in the same order, same timestamps |
| 7. Verify again | store read after reload | conversation found by id, 2 messages, identical text |

## 3. What is durable and what is not

Durable (proven by surviving a reload):

* conversation identity and the messages with their timestamps and order;
* window membership (`chat:<conversationId>`) and its geometry, in
  `localStorage["lelu.lelu.layout.v2"]` (ModuleLayoutStore);
* the theme, in `localStorage["lelu.worlds.v1"]` (WorldStore);
* the active conversation (`activeId` in the multichat store).

In-memory only, and stated as such:

* a running turn's live token stream (the turn had already finished; a mid-stream reload was **not**
  tested);
* the scroll offset inside a chat window — the window geometry is restored, but scroll position was not
  measured, so “scroll position where supported” is **NOT VERIFIED**;
* the steward's last decision log beyond its store (it is persisted separately in
  `lelu.lelu.workspace.steward.v1`, not exercised for continuity here).

## 4. Things that did not hold, measured

* The floating core chat (**primary Cosmos chat box**) is *not* mounted while windows own the screen:
  after minimizing the three windows in this pass, `[data-core-chat]` stayed absent until the app was
  reloaded onto a fresh state. So “return to the original thread” is done through the window/workspace
  bar, not by falling back to the chat box.
* On a phone (390×844) the page reloaded into the restored open window instead of the chat-first
  screen — the window model wins on mobile. Not a defect; recorded because it changes what “return to
  the thread” means there.
* Split View overlapping controls: see `SPLIT-VIEW-VALIDATION.md` §4 — the floating chat bubble covers
  part of a pane, and a manual resize can place a pane on top of another.

## 5. Classification

| Requirement | Classification |
| --- | --- |
| Thread identity preserved | **VERIFIED** |
| Conversation history preserved | **VERIFIED** (2/2 turns) |
| Message ordering and timestamps | **VERIFIED** |
| Active context (active conversation) preserved | **VERIFIED** |
| Workspace association (window id = conversation id) | **VERIFIED** |
| Scroll position | **NOT VERIFIED** |
| Ongoing operations across reload | **NOT VERIFIED** (no turn was in flight) |
| Spatial identity/relationships preserved | **VERIFIED** (window ids + geometry restored) |

Reproduce: `verify-phases.mjs` → `phaseThread(page)` then `phaseReload(page)`.
