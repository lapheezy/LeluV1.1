# VISUAL CHANGELOG — COSMOS & CREATIVE RUNTIME

Branch `mission/cosmos-creative-runtime-integration` · base `ff2e858a` · 2026-12-05

## Sketch workspace — selection is now a first-class tool

**Surface:** Visual Studio → Sketch (`GenesisSketchPanel`)
**Files:** `src/core/creative/SketchDocument.ts`, `src/app/scene/genesis/GenesisSketchPanel.tsx`

### Before

The tool column offered Pencil, Pen, Brush, Eraser, Line, Rect, Ellipse, Fill, Text. Everything drawn
was a one-way pixel result: the only way to change a stroke was to undo it or draw over it. There was
no click target, no bounding box, no handle, and no keyboard path to anything on the canvas.

### After

- A **Select** tool at the top of the column (glyph `⬚`, title "Select · move · resize (V)").
- Clicking the canvas selects the topmost visible, unlocked element under the pointer. Hit-testing
  follows the drawn path for strokes and outlines for unfilled shapes, so a line is selected by
  clicking the line, not by clicking near it.
- The selection is drawn as a **dashed cyan box with four solid corner handles** — an overlay, never
  part of the drawing, never exported, never saved.
- Dragging inside the box moves the element. Dragging a corner resizes it about the opposite corner,
  scaling stroke width with the path, font size with text, and frame with images.
- Arrow keys nudge by 1 px, Shift+Arrow by 10 px; `Delete`/`Backspace` removes; `⌘/Ctrl+D`
  duplicates with a 12 px offset; `Esc` deselects.
- Every gesture is one undo step; the result autosaves.
- A one-line hint under the tools states what the current selection can do.

### What deliberately did not change

The existing drawing tools, layer panel, canvas size, background, import and PNG/JPG/SVG export are
untouched. No dependency was added, no boot-time module was introduced, and the model functions are
pure so they are testable without a DOM.

### Verification

| Check | Result |
| --- | --- |
| `tests/sketch-selection.test.ts` | 13/13 pass (bounds, hit paths, topmost precedence, hidden/locked layers, translate, scale about origin, bounded scale, remove, duplicate, replace, selection bounds, JSON round-trip) |
| `npm run typecheck` | pass |
| `npm run build` | pass |
| Running app | stroke drawn → selected → dragged → persisted (`15`, `16`) |

### Still missing on this surface

Rotation, multi-select/marquee, alignment/distribution, layer grouping, vector node editing, and a
touch-specific handle size (the 8 px handles are small for a thumb).
