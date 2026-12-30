# Mission 44.4 — Split View and Multi-Window

Two sessions: the desktop set on `vite dev` (during the theme work) and a second, UI-only pass on the
**production build** (`vite preview` serving `dist`, 1440×900). Both ran in the chat's cloud Chromium.
Everything below is read from the DOM, the steward record and the layout store — no internal call was used
to place a window.

## 1. Opening a composition

Controls sheet → **Chat Universe** → 3 cards → two cards opened → **Close Chat Universe** → windows stay.

| Step | Result |
| --- | --- |
| Universe opens from the chat's Controls | **VERIFIED** |
| Opening two cards makes two windows | **VERIFIED** — `[data-lelu-module-window]` count 2 |
| Closing the Universe leaves the windows | **VERIFIED** |
| Window id equals the conversation | **VERIFIED** — `chat:17638255-…`, `chat:59eba9f9-…` |

At rest in Auto, production build:

| Window | x | y | w | h | steward rect |
| --- | --- | --- | --- | --- | --- |
| `chat:17638255…` | 766 | 64 | 660 | 666 | `766,64,658,664` |
| `chat:59eba9f9…` | 96 | 64 | 660 | 666 | `96,64,658,664` |

No overlaps: the two panes sit side by side with a 10 px gutter. **VERIFIED** for the two-pane case.

## 2. The modes

Each bar button was clicked, the steward record (`localStorage["lelu.lelu.workspace.steward.v1"]`) and the
per-window `data-lelu-steward-rect` were read after 5 s.

| Mode | steward `mode` | steward rect (window 1) | rendered window 1 | rendered window 2 |
| --- | --- | --- | --- | --- |
| auto | `auto` | 766,64,658,664 | 766,64,660,666 | 96,64,**330**,666 |
| split | `split` | 766,64,658,664 | 766,64,660,666 | **0,0,330,527 → 96,64,330,666** |
| tile | `tile` | 766,64,658,664 | 766,64,660,666 | 96,64,**330**,666 |
| stack | `stack` | **130,98,620,480** | **766,64,660,666** | 96,64,**330**,666 |
| focus | `focus` | **937,64,487,664** | **766,64,660,666** | 96,64,660,666 |
| fullscreen | `fullscreen` | folded | **folded (0×0)** | **96,64,1330,666** |

What this says, in plain terms:

* The mode **is** recorded and the steward **does** compute new rects (`stack` 130,98,620,480; `focus`
  937,64,487,664; `fullscreen` folds a window). **VERIFIED** that the mode changes.
* The rendered geometry **does not follow the steward** for `stack` and `focus` — the window keeps
  766,64,660,666 while the record says 130,98,620,480 / 937,64,487,664. **FAILED** for those two modes.
* `fullscreen` does work: one window folds to 0×0 and the other takes the stage at 1330×666.
  **VERIFIED.**
* `auto`, `split` and `tile` render identically for two chat windows at this viewport — three names, one
  arrangement. That may be intended for two same-shape windows, but nothing on screen distinguishes them.
  **PARTIALLY VERIFIED.**
* The second window rendered **330 px wide** while the steward record said 658/620 for the whole session
  after the first mode switch — exactly half. A width that is half of the recorded value is the signature
  of a CSS transition left half-way or a `scale(0.5)` transform in a stalled frame; on a 1 fps renderer I
  could not separate the two. Recorded as a measured defect, not explained away.

## 3. Resizing (dev session)

Dragged the right pane's grip with real CDP pointer events (`[title="Resize"]`):

* before `660×666` → after `527×566`, written to `localStorage["lelu.lelu.layout.v2"]` with
  `manual: true`. **VERIFIED** that a drag is persisted.
* The **left** pane's grip could not be grabbed: `document.elementFromPoint` at the grip's centre returned
  `<div class="ccx-her">` — the floating core chat bubble sits over the pane. **FAILED** (gesture is lost
  under an overlay).
* Store and screen disagreed after the drag: store remembered `720×634` for a window drawn at `660×666`,
  and `454×277` for the other. See `ARCHITECTURAL-INTEGRITY.md` §4.

## 4. Closing, reflow, reopening

| Step | Result |
| --- | --- |
| Close a window (✕) | **VERIFIED** — window removed |
| Survivor reflows | **VERIFIED** — 1330×666 (steward 1328,664) |
| Closed conversation's tab remains in the bar | **FAILED** — after closing, the bar's window tabs were only `◍Engineering`; the closed conversation has no tab |
| Reopen it and restore the previous composition | **NOT VERIFIED** — the bar has no path; the Chat Universe reopen attempt in this pass did not complete (the Controls sheet was closed when the click was attempted) |

So: closing is clean and never leaves an orphan window, but **reopening is only through the Chat
Universe**, and the previous *composition* (both panes, their rects) was only reproduced by a reload, not by
reopening.

## 5. Focus, keyboard, touch, pointer

| Area | Result |
| --- | --- |
| Pointer drag/resize | **VERIFIED** with real pointer events (one grip obstructed, §3) |
| Window controls are real buttons with names | **VERIFIED** — `Pin`, `Minimize`, `Expand`, `Close`, `New chat window actions` |
| Overlapping controls | **FAILED** — floating chat bubble over a pane (§3) |
| Keyboard-only window management | **NOT VERIFIED** — not exercised |
| Touch (mobile 390×844) | **PARTIALLY VERIFIED** — one window fills the phone (`390×844`), others `0×0`, no divider; a second pane cannot be seen beside the first |

## 6. State persistence

| Check | Result |
| --- | --- |
| Windows restored after reload with identical geometry | **VERIFIED** (dev session: both at x=96 / x=766, 660×666) |
| Manual rects persist | **VERIFIED** (`manual: true` in `lelu.lelu.layout.v2`) |
| Mode persists | **VERIFIED** (`mode` in `lelu.lelu.workspace.steward.v1`) |
| Mode and rects agree with what is drawn | **FAILED** — §2, §3 |

## 7. Reproduce

* Dev session: `verify-phases.mjs` → `phaseSplit`, `phaseResize`, `phaseLayouts`, `phaseCloseReopen`.
* Production: `npm run build && npx vite preview --host 0.0.0.0 --port 3001`, then in the app:
  Controls → Chat Universe → two cards → close the Universe → click each `[data-lelu-layout]` button and
  read `[data-lelu-steward-rect]`, `getBoundingClientRect()` and
  `localStorage["lelu.lelu.workspace.steward.v1"]`.
