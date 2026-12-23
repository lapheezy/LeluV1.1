# VISUAL EVIDENCE INDEX

All screenshots are of the real application served from this branch at `ff2e858+dirty`
(`mission/cosmos-creative-runtime-integration`), 1024×768 Cloud browser viewport, 2026-12-05.

| ID | File | Action | Responsible | Before/After | Result | Limitations |
| --- | --- | --- | --- | --- | --- | --- |
| VE-00 | `00-baseline-home.png` | Boot the app at the base commit | Freebuff | — | Cosmos renders (WebGL nebula/atmosphere); app alive | Home/desktop chrome had not finished mounting at capture; no mobile |
| VE-10 | `10-studio-opened.png` | Open Visual Studio → Sketch | Freebuff | VE-00 | Studio window over the live Cosmos; "No sketch open" | — |
| VE-11 | `11-sketch-drawn.png` | Create a sketch document | Freebuff | VE-10 | Document "Sketch 1" with tool column, layers, canvas | — |
| VE-12 | `12-after-reload.png` | Reload after restarting the dev server | Freebuff | — | Studio reopens in **Render** mode (mode is component state, not the command's) | — |
| VE-14 | `14-sketch-stroke-drawn.png` | Draw a pencil stroke | Freebuff | VE-11 | Gold stroke on the canvas; Select tool active | Pointer input synthesised (see below) |
| VE-15 | `15-sketch-selected.png` | Select the stroke with the new tool | Freebuff | VE-14 | Dashed selection box with four corner handles around the stroke | — |
| VE-16 | `16-sketch-moved.png` | Drag the selection by (+80,+60) px | Freebuff | VE-15 | Stroke and box moved; persisted `lelu.sketches.v1` point `{83.33,100}` → `{216.67,200}` | Shape inside the box differs from VE-15 because the stored stroke already carried a descending segment; only the transform is claimed |

## What these images prove / do not prove

- **Prove:** the Select tool exists in the shipped UI, selection renders, a drag transforms the
  element, and the document is written to storage.
- **Do not prove:** real-mouse behaviour, touch behaviour, resize-handle behaviour (not exercised),
  keyboard shortcuts (not exercised), export after the change, or anything on a phone.
- **Input channel:** this host's browser automation cannot perform real mouse input against the
  animating WebGL page (calls hang). Clicks were DOM `.click()` and pointer gestures were synthesised
  `PointerEvent`s with `setPointerCapture` stubbed. Disclosed rather than presented as a real-mouse test.

## Missing evidence (gates that need it)

Cosmos improvement · workspace improvement · 3D interaction · animation/keyframes · render/export ·
mobile viewport · failure/recovery drill · chat↔workspace continuity.
