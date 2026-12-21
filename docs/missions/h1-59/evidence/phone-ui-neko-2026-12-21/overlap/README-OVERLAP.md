# Overlap proof — NEW CHAT verified (2026-12-21 ~20:40–20:47 UTC)

## Status
- **NEW CHAT (Chat workspace) is clean**: 390x844 dpr3 (emulated touch) and 1024x768, elementFromPoint 9/9 inside the view, panel background 97 % opaque, Chat Universe layers hidden.
- **Not yet verified**: Chat Universe, Cosmos, workspace, Browser panel (no pictures or tables taken before the 5 minute clock).

## Before / after pictures (NEW CHAT)
- `before-new-chat-390x844.png` — NOT saved: the attached screenshot file `shots/c4-workspace.png` was not on disk in the workspace.
- `after-new-chat-390x844.png` — NEW CHAT open at 390x844 dpr 3: one dark opaque panel (no Earth, no Chat Universe header or chat rows readable through it, no sidebar).
- `after-new-chat-1024.png` — same view at 1024 wide: one dark opaque panel filling the viewport.

## ElementFromPoint table (9 points, pass = view or its child)
NEW CHAT 390x844 (window box 0,0 384x733) — 9/9 pass:
| Point | got | inside view |
|---|---|---|
| 192,367 | SECTION.ts-chat | true |
| 96,183 | DIV.ts-canvas | true |
| 288,183 | DIV.ts-canvas | true |
| 96,550 | DIV.ts-canvas | true |
| 288,550 | DIV.ts-canvas | true |
| 192,183 | DIV.ts-canvas | true |
| 288,367 | SECTION.ts-chat | true |
| 96,367 | SECTION.ts-chat | true |
| 192,550 | DIV.ts-canvas | true |

NEW CHAT 1024x768 (window box 0,0 1024x768) — 9/9 pass:
| Point | got | inside view |
|---|---|---|
| 512,384 | DIV.ts-canvas | true |
| 256,192 | DIV.ts-canvas | true |
| 768,192 | P.lcu-empty | true |
| 256,576 | DIV.ts-canvas | true |
| 768,576 | SECTION.ts-chat | true |
| 512,192 | DIV.ts-canvas | true |
| 768,384 | SECTION.ts-chat | true |
| 256,384 | DIV.ts-canvas | true |
| 512,576 | DIV.ts-canvas | true |

No point returned a layer below or the Chat Universe.

## Panel opacity (computed, NEW CHAT)
- `background-color`: `rgba(11, 5, 29, 0.97)` → 97 % opaque (pass ≥ 92 %).
- `background-image`: linear-gradient rgba(18,8,44,0.98) → rgba(9,4,24,0.98), no backdrop blur (`backdropFilter: none`).
- Layers below: `.lcu-main`, `.lcu-head`, `.lcu-rail`, `.lcu-timeline`, `.lcu-filters` all `visibility: hidden`, `pointer-events: none`.
- 20-point pixel opacity sample and close-up picture over Earth/chat rows: NOT done (clock).

## Tap log after the CSS change
- Preview-host page log shows `route → /` then `tap "Chat workspace"` then `mount "Chat workspace"` in the same millisecond (entry timestamp 20:30:15.348Z / .349Z, vw 1024, vh 693, dpr 1 on preview host). The new run navigated through the preview host with DOM clicks; the per-item sheet list and first 3 thread rows were NOT tapped before the clock.
- Saved machine-readable results: `checks-newchat.json`.
