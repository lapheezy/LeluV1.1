# LELU-ENGINEERING-REASONING

> **PROVENANCE.** Written by **Freebuff**, not LÉLU. See
> `LELU-INDEPENDENT-RECONSTRUCTION.md` §0. The reasoning below is a reconstruction and a critique of
> the decisions encoded in `623e24b7`; it is not LÉLU's reasoning, and the scorecard in
> `H1-18-FINAL-REPORT.md` does not credit it to her.

Method: for each decision I state the problem it solved, the alternatives it rejected, why the chosen
form was defensible, what it bought, what it cost, how it can fail, and what I would do instead. I
challenge decisions 5, 6, 8 and 9 and accept 1, 2, 3 and 4.

---

## D1 — Geometry as pure model functions instead of component handlers

**Problem.** The document had no spatial vocabulary. Anything added inside a React component would be
untestable without a DOM, unusable by agents, and duplicated by the next surface that needs it.

**Alternatives.** (a) Geometry inside `GenesisSketchPanel` next to the pointer handlers; (b) an
`Editor` class owning document + viewport + tools; (c) exported pure functions over the document.

**Why (c) was right.** The document is already immutable and serialisable, so functions over it are
trivially testable and compose (hit → translate → replace). It keeps the canvas a renderer and lets
`CreativeToolInterface` drive the same operations. Cost: every gesture must thread the document
explicitly through `docRef`, which is why the panel has two copies of the same document (state and
ref) and why a stale ref is a live hazard. **Failure mode:** a handler that reads `doc` instead of
`docRef.current` during a multi-frame gesture silently applies one-frame-old geometry.

**Verdict: correct, and the reason the bounded fix was cheap.** The cost is real but bounded to one
`useEffect` that mirrors state into the ref.

## D2 — Path hit-testing rather than bounding boxes

**Problem.** A freehand stroke is a polyline with a wide, mostly empty bounding box. A box test makes
a diagonal stroke claim a large region it does not paint.

**Alternatives.** (a) box test; (b) path test with tolerance; (c) per-pixel alpha test on a rendered
layer.

**Why (b).** Distance-to-segment is exact enough, cheap, and deterministic; tolerance scales with
stroke width (`size/2 + tolerance`). (c) would be pixel-accurate but needs an offscreen read per
point, is antialiasing-dependent, and cannot run headless. **Cost:** the hit region is a capsule
around the path, so two crossing strokes can be ambiguous; z-order resolves it the same way the
renderer does. **Failure:** an eraser stroke is a normal path in the model and hits normally, so an
invisible element is selectable (F6).

**Verdict: correct for a vector document.** A pixel test would be a different product.

## D3 — `findElementAt` obeying the renderer's visibility rules

**Problem.** The person must pick what they can see.

**Alternatives.** (a) hit-test everything and let the UI explain; (b) skip hidden and locked layers,
walking in reverse paint order.

**Why (b).** It is the same rule the renderer uses, so "what I see is what I can pick" holds by
construction, and layer lock becomes a real guarantee for *selection*. **Failure:** the rule was
applied to *choosing* a selection but not to *using* one — that asymmetry is the defect this mission
fixes. A second asymmetry remains: the renderer also skips `opacity <= 0`, the hit test does not (F5).

**Verdict: right instinct, incompletely applied.** One predicate should serve the renderer, the hit
test and the authority function. It does not yet.

## D4 — Uniform scale about the opposite corner

**Problem.** Resize must keep the opposite corner fixed and must work for strokes (points), text
(font + position) and images (frame), without adding an affine-transform dependency.

**Alternatives.** (a) full affine matrix per element; (b) uniform factor about an origin; (c) corner
delta applied as independent x/y scale.

**Why (b).** It is one number, needs no new type, cannot skew, and preserves a stroke's point count,
so a resized stroke is still the same editable path. Text scales its font; images scale their frame.
**Costs:** no aspect-ratio-free stretch, no rotation, and text bounds remain an estimate (F8).
**Failure:** the factor is derived radially from the pointer's distance to the origin (D5), so the
grabbed corner does not track the cursor.

**Verdict: acceptable, with a known accuracy ceiling.** (a) is the upgrade path if rotation or
non-uniform scale is ever wanted; it is not worth the dependency today.

## D5 — The radial resize factor (challenged)

**Problem.** Given a grabbed corner, an origin, and the pointer, what factor should be applied?

**Chosen.** `factor = distance(pointer, origin) / distance(start, origin)`, clamped to `[0.1, 20]`.

**Alternatives.** (a) project the pointer onto the origin→corner diagonal and use the scalar
projection; (b) solve for the factor that puts the *corner* under the pointer (i.e. divide the
pointer's offset from the origin component-wise and average); (c) aspect-locked: use the larger of the
two component ratios.

**What the chosen form buys.** One `Math.hypot`, no division by zero (guarded), works for any corner
because the origin is the opposite one, and is stable when the pointer crosses the origin (clamped).

**What it costs — and this is the real critique.** The handle does not stay under the cursor. Drag the
pointer perpendicular to the diagonal and the object still grows, because only the radius matters. On
a wide, flat selection (a long horizontal stroke) the diagonal is almost horizontal, so vertical
pointer movement produces almost no change — the gesture feels dead in one axis. (b) would track the
corner exactly and is barely more code: `sx = (px − ox) / (cx − ox)`, `sy = (py − oy) / (cy − oy)`,
then either average for uniform scale or use both for non-uniform. With uniform-about-origin as the
model contract, the correct minimal improvement is (a): project onto the diagonal, which makes the
corner behave like a slider along the diagonal and removes the dead axis.

**Verdict: works, feels imprecise, and is the strongest of the *geometry* candidates for the next
mission** — bigger user impact than anything else left in the selection path, and still bounded.

## D6 — Snapshot undo in refs (challenged)

**Problem.** Undo/redo with no state-management dependency.

**Alternatives.** (a) JSON snapshots in a capped stack; (b) command + inverse pairs; (c) structural
sharing (Immer).

**Why (a).** It is ten lines, works with any mutation because the document is immutable data, and
cannot get the inverse wrong. **Costs:** a full JSON serialise per gesture (fine at 1200×900 vector
documents, painful with a large base64 image), a 50-step cap, and it snapshots only
`{layers, activeLayerId}` — so renaming a document, changing its background, or its size is not
undoable, and the selection is not restored (F9). A click that starts a move but never drags still
pushes a snapshot, so the undo stack can contain no-op entries.

**What I would do.** Keep snapshots (they are the honest fit for immutable data) but store the document
minus volatile fields, or store `{layers, activeLayerId, background, name, width, height}`, and push
only when a gesture actually changed something. (b) is the scalable answer and is not worth it until
documents get big.

**Verdict: right for the size of document this app has; the omissions are real and cheap to fix.**

## D7 — Autosave on every mutation

**Problem.** No Save button, no lost work.

**Alternatives.** (a) autosave on mutation; (b) debounced autosave; (c) explicit save.

**Why (a).** Durability by default, and `SketchStore.save` is a synchronous KV write. **Cost:** there
is no "unsaved" concept, so *any* accidental mutation is durable — which is precisely why the
selection-ownership defect was a persistence bug and not a cosmetic one. It also means the panel and
`executeToolCommand` (D8) each save independently, so there is no transaction spanning both (F10).

**Verdict: correct default, and the reason the fix had to sit in the model rather than in the UI.**

## D8 — Two mutation entry points

**Problem.** Humans draw with pointers; LÉLU and agents issue text commands.

**Chosen.** `mutate()` in the panel and `executeToolCommand(...)` in `CreativeToolInterface`, each
autosaving.

**Cost.** The panel's undo stack is invisible to the command path and vice versa, so a command issued
mid-gesture is not part of the gesture's undo step. Nothing reconciles them. This is not a bug today
because commands are issued from a text box, but it is a seam that will matter when LÉLU drives the
canvas while a person is dragging.

**Verdict: acceptable seam, worth naming so the next engineer does not discover it as a surprise.**

## D9 — Selection as a bare id (challenged — this is the defect)

**Problem.** The panel needs to know which element the overlay and keys apply to.

**Chosen.** `useState<string | null>` plus an ad-hoc `selectedElementOf(document)` scan.

**Alternatives.** (a) a resolved `SketchSelection` value in state; (b) an id plus one resolution
function consulted at every decision point; (c) selection inside the document.

**Why (c) is wrong.** Selection is transient UI state; persisting it in the document would put it in
the wire format, in undo, in exports and in agent state. Correctly rejected.

**Why (a) is better than what shipped.** An id carries no provenance: it cannot say which layer it is
in, whether that layer still draws it, or whether that layer forbids editing. Every consumer had to
re-derive the answer, and two consumers (keyboard, handles) did not — hence F1–F3. A resolved value
also makes "selection disappeared because its element was deleted" a representable state rather than
an id that resolves to nothing.

**Why this mission chose (b) and not (a).** An id in state plus `resolveSelection(doc, id)` at each
decision point closes every failure mode with a smaller diff: no handler signature changes, no
render-path changes, no change in what the overlay reads. That is a deliberate trade — correctness
now, at the cost of leaving a state shape that invites the defect back the next time a handler is
written. The permanent fix is (a), and it is the recommended next step.

**Verdict: the original decision was the root cause. My fix is the minimum that removes the failure
modes; the structural fix is still owed.**

## D10 — Overlay as DOM, not canvas

**Problem.** Handles must be crisp at any zoom and must never appear in exports.

**Chosen.** An absolutely positioned DOM box with four corner buttons, computed from
`elementBounds(element)`, drawn only when the select tool is active.

**Why it is right.** Export takes the document only (`exportDocument(doc, format)`), so the overlay
cannot leak; DOM handles are hit-testable by the browser; CSS gives crisp 1 px borders at any zoom.
**Cost:** two sources of truth for "what is selected" — the DOM box and the canvas pixels — and the
box is drawn from `elementBounds`, which for text is an estimate (F8), so the box can visibly disagree
with the painted glyphs.

**Verdict: correct, with a known cosmetic mismatch for text.**

---

## Where I disagree with the original record

The previous mission's acceptance file (`docs/missions/cosmos-creative-runtime/`) records G7
"Sketching improvement — PASS" on the strength of 13 tests and three screenshots, and G22 "PARTIAL"
because the full suite did not complete after the change.

1. **"PASS" is defensible but incomplete.** The 13 tests exercise model functions; none constructs a
   selection lifecycle. A pass on `translateElement` says nothing about whether the panel calls it
   with the right element under the right preconditions. The gate's own evidence standard ("what was
   executed and observed") is narrower than the claim "sketching improvement" implies. My change adds
   the lifecycle assertions (15 tests), and this report records the gap rather than re-labelling the
   old gate.
2. **"One undo snapshot per gesture" is nearly true.** `commit()` runs in `beginSelection` before it
   is known whether the pointer will move, so a click-without-drag pushes a snapshot with no change.
   The claim is about the *save* boundary, which is once per gesture; for undo it is once per grab.
3. **"The overlay is never exported or saved" is exactly true**, and I verified it from the signature
   of `exportDocument` rather than from a screenshot. This is the one claim in the record I can fully
   confirm without a browser.
4. **The record does not mention** that the selection outlives the tool, the lock and the hide. That is
   not dishonesty — the defect was not searched for — but it is the difference between "the feature
   works" and "the feature works when used as intended". Mission H1.18's bounded improvement is that
   distinction, made testable.

## What this reasoning exercise actually demonstrates

It demonstrates that the H1.17 decisions are legible, defensible, and criticisable from the code alone:
each has a rejected alternative, a cost, and a concrete upgrade path. It does **not** demonstrate that
LÉLU can do this. The mission's own scoring rules require her attempt before any level is awarded, and
no attempt exists.
