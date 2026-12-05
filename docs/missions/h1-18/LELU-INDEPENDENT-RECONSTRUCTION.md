# LELU-INDEPENDENT-RECONSTRUCTION

> **PROVENANCE — READ FIRST.**
> Written by **Freebuff**. Mission H1.18 assigns this reconstruction to LÉLU, and no LÉLU execution
> channel is reachable from this workspace: there is no LÉLU-authored file, note, prompt or transcript
> for this mission (see `LELU-FREEBUFF-ENGINEERING-COMPARISON.md` §0 and `H1-18-FINAL-REPORT.md` §2).
> **Nothing in this document is evidence of LÉLU's understanding.** It is Freebuff's reconstruction,
> performed in the role the mission reserves for her, and it is labelled as such everywhere so the
> record cannot be read as an autonomy result.

**Subject:** the sketch selection / transform capability in `SketchDocument.ts` and
`GenesisSketchPanel.tsx`, as it stands at `95a5f4a76d4c2969ec50ecc68d252fea230f25d6`.
**Method:** read the shipping code at that commit, traced every call path by hand, ran `tsc -b`,
`vite build` and the two selection suites, and quoted line numbers as they existed *before* my change.
No claim below comes from a README.

## 0. What I could verify, and how

| Method | Used for |
|---|---|
| `git show 623e24b7 --stat`, `git log` | which commit introduced the feature, what it touched |
| reading `SketchDocument.ts` (746 lines) end to end | geometry, transforms, renderer, export, store |
| reading `GenesisSketchPanel.tsx` (1,214 lines) around every handler | pointer pipeline, keyboard, undo, autosave, layer controls |
| `tsc -b --force`, `vite build`, `node --test` on the two selection suites | that the described code is the code that compiles and runs |
| **not** used: a browser session in this turn | any claim about rendered pixels or real pointer input |

Two labels are used in the failure-mode table and nowhere else: **V** = verified by reading the code
at that commit with a quote or a function body; **I** = inferred from the code, not observed.

**A discrepancy worth recording.** The mission directive calls the sketch work "Mission H1.17". In
this repository the sketch selection commit is `623e24b7` on
`mission/cosmos-creative-runtime-integration`, and its record is
`docs/missions/cosmos-creative-runtime/COSMOS-CREATIVE-RUNTIME-ACCEPTANCE.md` plus
`leluverse/self/journal/2026-12-04-cosmos-creative-runtime.md`. `docs/missions/h1-17/` records a
different mission (probe adaptation). The starting SHA is authoritative and unchanged; only the
mission label in the brief is off by one record.

## 1. The original problem

Before `623e24b7` the sketch surface could **draw and erase and nothing else**. Every other creative
surface in the app already selected and transformed objects: the Cosmos selects and drags bodies, the
3D engine view animates real kinematics, the Creation Studio's Excalidraw embed supports selection,
layers and export. The sketch document — the one surface with its own document model and its own
renderer — had no hit-testing, no selection, no move and no resize.

The capability gap was therefore not "a canvas needs a selection tool". It was: **the document model
can describe strokes but cannot answer spatial questions about them.** `SketchDocument` could render,
export and persist; it could not answer *which element is under this point* or *what happens to this
element when it is moved or scaled*.

## 2. The original architecture (as built)

Three layers, and the separation is real — not aspirational:

| Layer | File | Responsibility |
|---|---|---|
| Pure document model | `src/core/creative/SketchDocument.ts` | element types, geometry, hit-testing, transforms, element add/remove/duplicate/replace, renderer, export, persistence |
| Surface | `src/app/scene/genesis/GenesisSketchPanel.tsx` | tools, pointer capture, React state, undo stack, keyboard, layer UI, command bar |
| Storage / agent API | `SketchStore` (same file), `CreativeToolInterface` | `KvStore`-backed document library; text commands from LÉLU/agents |

The model's public surface at the starting commit, with the lines they occupied:

```
elementBounds            108   element → document-pixel box
selectionBounds          140   many elements → one box
hitTestElement           168   point → is it on this element
findElementAt            204   point → topmost {layerId, element} from visible, unlocked layers
translateElement         226   element → element moved by (dx,dy)
scaleElementAbout        238   element → element scaled by factor about an origin
removeElement            263   doc → doc without that element
duplicateElement         274   doc → doc + offset copy, returning the new id
replaceElement           296   doc → doc with that element replaced in place
emptyDocument            434   new document, default 1200×900, one layer
renderDocumentToCanvas   461   doc → HTMLCanvasElement (background, layers, elements)
preloadSketchImages      588   decode image elements before a draw
exportDocument           617   doc → data URL (png/jpg) or SVG string
SketchStore (default)    685   list / get / create / save / remove over KvStore "sketches.v1"
```

Two properties of that list matter for everything that follows. **Every function is pure and
immutable**: each returns a new document and none mutates its input, which is what makes undo a
snapshot stack and autosave a single `save(next)`. And **none of them knows about the UI**: there is
no `selected` field in the document, no selection in the wire format, no React import in the model.

`GenesisSketchPanel` holds the only selection state in the system: `const [selectedId, setSelectedId]
= useState<string | null>(null)` (line 110 pre-change). That is the whole of it — a string.

## 3. Previous implementation decisions

These are the decisions the shipping code actually encodes, with the alternative it rejected:

1. **Geometry in the model, not in the component.** `findElementAt`, `translateElement` and
   `scaleElementAbout` are exported pure functions rather than handlers. *Rejected:* a class-based
   editor object holding its own canvas, or geometry inline in the pointer handlers.
   *Consequence:* 13 tests can exercise selection without a DOM, and agents can drive it through
   `CreativeToolInterface`.
2. **Hit-testing on the path, not the box.** Strokes hit on their polyline within a tolerance
   (default 6 document px, raised to `size/2 + tolerance`), shapes on their outline (or inside when
   filled), text and images on their box. *Rejected:* a bounding-box test for everything, which would
   make a long diagonal stroke claim a huge empty region.
3. **Z-order from the renderer.** `findElementAt` walks layers and elements backwards, so the topmost
   painted thing is the thing picked, and it skips `!visible || locked` layers — the same rule the
   renderer uses to skip them. *Rejected:* a separate selection-order model.
4. **One uniform scale factor about the opposite corner.** `scaleElementAbout` maps every point
   through `origin + (p − origin) × factor`, clamps the factor to ≥ 0.05, scales a stroke's `size`
   with its points, a text's `fontSize`, and an image's frame. *Rejected:* a full affine transform
   (separate x/y scale, rotation, skew).
5. **The resize factor is radial.** The panel stores, at grab time, the origin (opposite corner) and
   the distance from origin to the grabbed corner; on move it computes
   `factor = now / from`, clamped to `[0.1, 20]`. *Rejected:* projecting the pointer onto the
   diagonal, or solving for the corner that keeps the pointer on the handle.
6. **Undo is a JSON snapshot stack in refs.** `commit()` pushes
   `JSON.stringify({ layers, activeLayerId })`, capped at 50; `undo()`/`redo()` swap stacks and save.
   *Rejected:* a command/inverse-command log or structural sharing.
7. **Autosave on every mutation.** `mutate(next)` sets React state and calls `store.save(next)`
   (line 184 pre-change). There is no explicit Save button and no dirty state.
   *Rejected:* debounced saves or an explicit commit.
8. **The selection overlay is DOM, not canvas.** `selectionBox` is an absolutely positioned box with
   four corner handles, drawn only when `tool === "select"`. *Rejected:* drawing handles into the
   canvas.
9. **Selection was a bare id, resolved ad hoc.** `selectedElementOf(document)` scanned layers for the
   id; the keyboard handler's only guard was `if (!selectedId) return`.
   *Rejected:* a resolved selection object carrying its layer and its permissions.

Decisions 4, 5, 8 and 9 are where the bounded improvement in Phase III lands; decisions 1–3 are what
made it possible to fix anything without touching the renderer.

## 4. Important dependencies

| Dependency | Why it is there | Coupling risk |
|---|---|---|
| `KvStore` (`src/core/storage/KvStore`) | the only persistence; `SketchStore` reads/writes key `sketches.v1` | a document is one JSON value; a large imported image is base64 inside it |
| React 18 state + refs | `doc` in state, `docRef` mirror for gestures that span frames | two sources of the same document; every mutation must go through `mutate` |
| Canvas 2D | `renderDocumentToCanvas` renders offscreen at document size, the panel blits it | document size is also the canvas backing size, so zoom is CSS only |
| `CreativeToolInterface.executeToolCommand` | text commands (`draw rect …`) mutate the same document | it saves independently of the panel's `mutate`, so two autosave paths exist |
| `crypto.randomUUID` | element ids (`st-`, `tx-`, `img-`, `el-`) | ids are the only identity; a duplicate gets a fresh id |

No new dependency was added by the feature, and none was added by this mission.

## 5. Data flow

**Draw.** `pointerdown` on the canvas → `canvasPoint()` converts client coordinates to document
coordinates by subtracting the element's rect and dividing by `zoom` → the active layer is looked up
and refused if locked → a live stroke is accumulated in `liveStrokeRef` (never in the document) →
`redraw()` renders the document *plus* the live stroke into an offscreen canvas at document size and
blits it → `pointerup` commits the stroke through `mutate`, which pushes an undo snapshot, sets state
and autosaves.

**Select.** `pointerdown` with `tool === "select"` → `beginSelection()` → if the current selection is
editable and the point is within `max(4, 9/zoom)` of a corner, start a scale gesture; otherwise
`findElementAt(x, y, max(4, 7/zoom))` → hit starts a move gesture and selects; miss clears the
selection. Both gestures capture the pointer and record `{start, base element, mode}` in
`selectionDragRef`.

**Transform.** `pointermove` → `continueSelection()` computes the delta from `start` and calls
`replaceElement(doc, translateElement(base, dx, dy))` for a move, or derives the radial factor and
calls `replaceElement(doc, scaleElementAbout(base, factor, origin))` for a scale. Both write React
state only (`setDoc`), so the gesture is visible but unsaved until release. `pointerup` →
`finishSelection()` clears the drag and calls `store.save(docRef.current)` — one save per gesture,
one undo snapshot per gesture because `commit()` ran at grab time.

**Keyboard.** Key events are captured on the surface `div`. Pre-change, the handler checked only
`selectedId` and then dispatched Delete/Backspace, Escape, Cmd/Ctrl+D, and the four arrows with a
step of 1 or, with Shift, 10.

**Persist.** `store.save(doc)` stamps `updatedAt`, writes the whole array back to `KvStore` with the
saved document first, and notifies subscribers; the panel subscribes and re-renders the document
list. Loading a document id reads it back out of the same array.

**Export.** `exportDocument(doc, format)` either renders the document to a canvas and returns a PNG
or JPEG data URL, or serialises layers to an SVG string. It takes only the document — no selection,
no zoom, no overlay — so the overlay cannot leak into an export. (V: the signature and body; nothing
about the DOM overlay is passed in.)

## 6. State management

| State | Where | Lifetime | Notes |
|---|---|---|---|
| `doc` | React state | per open document | the authority for rendering |
| `docRef.current` | ref mirror | per open document | gestures read this, not the state, so a multi-frame drag does not go stale |
| `selectedId` | React state | transient | **not** in the document, **not** persisted, **not** in undo |
| `selectionDragRef` | ref | one gesture | `{mode, start, base, origin?, reach?}` |
| `liveStrokeRef` | ref | one stroke | never enters the document until release |
| `undoRef` / `redoRef` | refs of JSON strings | panel session | last 50 states, `layers` + `activeLayerId` only |
| `savedAt` | React state | panel session | a timestamp for the "saved" chip, not a durable fact |

The important asymmetry: **the document is the persisted truth; the selection is a UI hint.** Nothing
in the model can express "this element is selected", which is why the selection could outlive the
layers and tools that made it meaningful.

## 7. Persistence behaviour

`SketchStore` is a singleton over `KvStore`, key `sketches.v1`, value: an array of documents. `save`
re-stamps `updatedAt`, moves the document to the front, and notifies. Consequences worth stating:

- Every mutation is durable immediately. A stray `Delete` is not a render glitch; it is a write.
- Undo and redo also save, so undo is durable too.
- The undo snapshot is *not* the document: `{layers, activeLayerId}` only. Undo cannot restore the
  document's name, background, width/height, `createdAt`, or the selection.
- Selection is not persisted at all, so a reload always starts deselected — which is correct, and
  which is exactly why "a selection the person cannot see" was a transient-only bug that nonetheless
  reached the saved document.

## 8. Failure modes

### 8.1 The defect class this mission addresses: selection without ownership

| # | Failure | Evidence |
|---|---|---|
| F1 | A selection survives the tool that renders it. Overlay gated on `tool === "select"`; keyboard handler gated only on `selectedId`. Select a stroke, switch to pencil, press Delete: it is deleted and saved. | **V** |
| F2 | A selection survives its layer being locked. `findElementAt` skips locked layers when *choosing*, but `beginSelection` used the existing selection unconditionally, so handles still resized it. | **V** |
| F3 | A selection survives its layer being hidden: `nudgeSelection` moved the element while the renderer skipped the layer. | **V** |
| F4 | The mutation policy was inline in three React handlers (delete/duplicate/nudge around lines 334–358), so "this command was refused" could not be asserted without a DOM. | **V** |

### 8.2 Residual failure modes — present before and after this change

| # | Failure | Evidence |
|---|---|---|
| F5 | **A fully transparent layer is still selectable.** `findElementAt` skips `!visible \|\| locked` but not `opacity <= 0`, while `renderDocumentToCanvas` skips `opacity <= 0`. A layer set to 0 % opacity paints nothing and can still be clicked, moved and saved. My `editable` test (`visible && !locked`) inherits the same blind spot. | **V** |
| F6 | **An eraser stroke is selectable but invisible.** It is stored as a normal stroke with `erase: true`; the renderer punches through with `destination-out`, the hit test treats it as a path. Selecting one shows a box around nothing. | **V** (code) / **I** (what it looks like) |
| F7 | **The grabbed corner does not follow the pointer.** The factor is radial, so the handle travels along the diagonal, not with the cursor; grabbing 2 px inside a corner and dragging 200 px outward scales by distance, not by the corner's new position. | **V** |
| F8 | **Text bounds are estimated.** `elementBounds` uses `length × fontSize × 0.55` and `fontSize × 1.2` because there are no font metrics outside a canvas; selection boxes and hit boxes for text are therefore approximate. | **V** |
| F9 | **Undo excludes document metadata and selection.** `{layers, activeLayerId}` only; renaming or resizing a document is not undoable, and an undo after delete restores the element but not the selection that was on it. | **V** |
| F10 | **Two autosave paths.** The panel's `mutate` and `executeToolCommand`'s own `autosave` both write; a refused or reverted panel operation and a text command cannot share one transaction. | **V** |
| F11 | **No marquee, rotation, multi-select, aspect-locked resize, or snapping.** Deliberately out of scope in the original feature; still out of scope here. | **V** |

## 9. Unverified assumptions

1. **Nothing about the rendered result was observed by me this turn.** No browser session was driven
   against the sketch panel while writing this document. The existing visual evidence
   (`docs/missions/cosmos-creative-runtime/evidence/visual/14…16-*.png`) was captured by the previous
   mission with synthetic `PointerEvent`s and a stubbed `setPointerCapture`, as its index discloses;
   I did not re-capture it.
2. **Pointer capture behaviour on real devices** (mouse, pen, touch) is assumed, not measured.
   `setPointerCapture?.()` is optional-chained, so a host without it silently degrades.
3. **`KvStore` durability** is a localStorage-class guarantee, verified by the previous mission's
   reload screenshot, not re-verified here.
4. **Mobile layout** of the panel (`min(97vw, 1240px)`, zoom 0.6) was never measured; the corner
   reach converts CSS pixels to document pixels by dividing by zoom, which is the only mobile-aware
   calculation in the transform path.
5. **Text metrics**: the 0.55 factor is an estimate that happens to be close for Inter at the sizes
   used; nothing verifies it.

## 10. Independent architectural assessment

**What is genuinely good.** The model/panel split is the reason this feature could be tested at all,
and it is the reason a bounded fix was possible in one evening: geometry and element operations were
already pure and immutable, so adding an authority function required no renderer change, no storage
change and no wire-format change. `findElementAt` obeying the renderer's visibility rules is the right
instinct — one rule, two consumers.

**What was wrong, structurally.** The model could answer *where* an element is and *how* to change it,
but not *whether* it may be changed. That question was answered implicitly, four times, in the panel:
by the tool (`selectionBox`), by the pointer path (handles), by the keyboard path (nothing), and by the
layer UI (nothing). Four implicit answers is how one of them ends up empty. The selection being a bare
`string` in React state is the mechanism: an id with no provenance cannot answer "may I?".

**What I would change beyond this mission.** Make selection a first-class model value — a
`SketchSelection` resolved at render, not an id resolved on demand — and then let the panel hold that
value instead of a string. This mission stopped one step short of that (the panel still stores an id;
it resolves it every time it needs a decision), because changing the panel's state shape would have
touched every handler and every render path, which is not a bounded change. The next step is the one
proposed in `H1-18-FINAL-REPORT.md` §9: **visibility truth**, so that opacity 0, hidden and locked are
one predicate for the renderer, the hit test and the authority function (F5, F6).

**Is the geometry sound?** Yes for translation, and yes for uniform scaling of strokes, text and
images about a fixed origin. It is *not* pointer-accurate (F7) and it is an approximation for text
(F8), and both of those are honest limits of a uniform-about-origin model rather than bugs in it.
