# H1.37 — REFERENCE-LED DESIGN INTELLIGENCE AND PRODUCT DEVELOPMENT

Two products, read from what the reference actually contains, reconstructed across eight views, costed in grams
and parts, improved in four or five genuinely different directions, and judged by a gate that is allowed to say
no.

## Preflight — verified before any change

| Item | Value |
| --- | --- |
| Branch | `mission/h1-20-operational-autonomy` |
| Starting HEAD (full SHA) | `96334baeff4ab8017e03ec60d996b9fa20f03632` |
| Ancestry | `git merge-base --is-ancestor 96334bae HEAD` → true |
| Worktree | clean (`git status --porcelain` empty) |
| H1.36 evidence | untouched: `docs/missions/h1-36` still holds 31 rasters, two boards, the acceptance record |

## 1. The reference that arrived — and what did not

| Input | Kind | Received | Usable for fidelity |
| --- | --- | --- | --- |
| `lelu_design_references.pdf` | written description | 55 bytes of extracted text: "LÉLU Slime Vest Reference" / "EEG Sensor Pendant Reference" | no |
| Mission brief, written traits | written description | copper teardrop, dark display, blue mark, dry EEG contacts, side sensors, bail, chain / translucent green gel web, nodes, core node, two closures per side, LED states | no |
| Original pendant photograph | **absent** | nothing arrived | no |
| Original vest photograph | **absent** | nothing arrived | no |

The owner's attachment is a label, not a reference: it names two products and carries no image content. No file
named in the mission exists in the workspace, and a search for every raster outside the earlier mission folders
found only unrelated screenshots from MISSION-22/23.

**Consequence, stated in the product itself:** `referenceSpec().fidelityPossible === false`, the studio shows a
red "no original photograph" banner, and the *original-reference ingestion* category is a **FAIL**, not a soft
pass. The reconstruction is compared against the written reading, and the record says so wherever it compares.

## 2. Reference reading (WP1)

12 observations per product, each with a facet, a view, a source input and an evidence basis
(`specified` / `estimated` / `assumed` / `unverified`). A count ledger separates what an input states from what
the workshop chose.

| | Pendant | Vest |
| --- | --- | --- |
| Observations | 12 | 12 |
| Resting on a stated input | 5 | 6 |
| Facets with a written observation | 8 / 8 | 8 / 8 |
| Facets fully unverified | 3 (proportion, construction, function) | 2 |
| Counts stated by an input | 2 of 6 (one bail, three mark bars) | 3 of 6 (core, four closures, —) |
| Counts assumed or estimated | 4 | 3 |
| Unresolved questions | 5 | 5 |

Her own provider pass on this reading (Groq `openai/gpt-oss-120b`, 2 643 ms, one attempt, JSON parsed) returned
an interpretation that opens with the limit: *"this reading comes from the written design reference and derived
measurements, not from any visual photograph"*, and marked the four pads `assumed` with the reason "number
inferred from typical EEG designs, not explicitly confirmed".
Files: `evidence/reference-reading-<project>.json`.

## 3. Reconstruction before innovation (WP2)

Eleven sheets per product, all computed from the one parameter set (`9844569c` pendant, `1805ba80` vest):

- eight reconstruction views — front, rear, left, right, side profile, top, bottom, detail;
- three engineering sheets — exploded assembly, cross-section, component placement map.

Because the eight views are eight calls to the same function over the same numbers, the rear cannot disagree
with the front about the pad count. That is verified by construction, and by a test that changes the width and
watches the front sheet's hash change.

Deviations from the reference reading are recorded, never resolved by silence:

| Product | Deviation | Severity | Settled |
| --- | --- | --- | --- |
| Pendant | Side sensor elements are in the reading; the base reconstruction draws the field on the back only | **blocking** | no |
| Pendant | Pad count 4 is assumed, not stated | major | no |
| Pendant | Display covers 45 % of the height, not the reading's 62 % | minor | no |
| Pendant | Back-plate seam and gasket land are a design decision | minor | no |
| Vest | Node count 9 and spread are assumed | major | no |
| Vest | Silhouette simplified to one armhole/neck cut | major | no |
| Vest | Core dock attachment is a proposal | major | no |
| Vest | Closures: four, two per side | minor | **yes** |

The blocking pendant deviation is answered by the first improvement direction, not hidden: the contact field
moves to the side band, where it fits.

## 4. Independent improvement (WP3)

Numbers are recomputed, not typed: each direction overrides parameters, `buildSpec` recomputes the quantities and
`engineeringPackage` recomputes the parts and the cost. Where an architectural change cannot be a parameter (a
panel removed, a metal swapped) the change has its own formula and is marked `estimated`.

### EEG pendant (`9844569c`, 22.0 g spec / 25.97 g parts table, section 11.6 mm in a 9.2 mm shell)

| Direction | Kind | Verdict | Mass | Wake time | Parts | Parts cost | Checks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Contact crown on the side band | construction | viable | 25.1 g (+3.1) | 10 h | 16 | 198.10 AUD | 6/7 |
| Two-part service shell | serviceability | viable | 22.1 g (+0.1) | 15.5 h | 17 | 186.30 AUD | 6/8 |
| Titanium body, copper face | material | viable | 18.4 g (−3.6) | 10 h | 15 | 193.10 AUD | 6/8 |
| Mark-only face | electronics | **rejected** | 20.9 g | 7.2 h | 14 | 161.10 AUD | 5/7 |
| Coreless one-piece shell | manufacturing | **rejected** | 22.0 g | 10 h | 12 | 173.10 AUD | 4/7 |

Both refusals are argued, not asserted: the mark-only face removes the display the product is named for and
falls under a working day; the coreless shell seals the cell in, which is the opposite of the mission's
repairability criterion.

### LÉLU's own ranking, and where it disagrees with her arithmetic

Groq `openai/gpt-oss-120b`, 2 404 ms, answer parsed (`evidence/directions-review-eeg-pendant.json`):

1. `dir-p-clad` — build: *"cuts mass enough to meet the target and keeps the copper face for brand identity"*
2. `dir-p-service` — test: *"negligible mass while enabling field service, but deepens the shell and introduces a leak path"*
3. `dir-p-crown` — test: *"improves ergonomics, yet adds mass and raises cleaning concerns"*
4–5. both refusals, for the reasons above.

**Recorded disagreement:** she would build the titanium-clad direction, and it fails two blocking checks
(sensor field, cavity). Her defence names the risk she chose — galvanic corrosion at the titanium/copper
junction — and the record keeps both the defence and the arithmetic (`review.conflicts`, computed, not written).

### Slime vest (`1805ba80`, 1 480.8 g spec / 1 530.8 g parts table, section 5.0 mm in 5.0 mm gel)

| Direction | Kind | Verdict | Mass | Run time | Parts | Parts cost | Checks |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Front-panel web, open back | construction | **recommended** | 761.9 g (−718.9) | 21.5 h | 15 | 845.90 AUD | 8/8 |
| Node rails | electronics | **recommended** | 1 384.5 g (−96.3) | 20.3 h | 18 | 1 227.02 AUD | 8/8 |
| Venturi channels and a phase-change panel | ergonomics | viable | 1 557.3 g (+76.5) | 21.2 h | 17 | 1 031.54 AUD | 8/8 |
| Bonded textile web | manufacturing | **rejected** | 261.7 g (−1 219.1) | 21.2 h | 13 | 593.70 AUD | 7/7 |

The refusal is the important one: the textile web is the cheapest and second-lightest option and it removes the
material the product is named for. Her review agrees — *"mass win is offset by loss of true translucency and a
new, unvalidated joint"* — and her chosen direction is the panel-only web, *"biggest weight reduction while
keeping the vest's visual identity front-and-centre"*.

## 5. Engineering deliverables (WP4)

| Deliverable | Pendant | Vest |
| --- | --- | --- |
| Bill of materials | 15 lines, 182.10 AUD | 15 lines, 995.70 AUD |
| Mass roll-up | 25.97 g against a 22.0 g specification: **+3.97 g unexplained by the spec total** | 1 530.8 g against 1 480.8 g: **+50 g** |
| Cross-section | 11.6 mm stack in a 9.2 mm shell → **does not fit**, 2.4 mm over | 5.0 mm in 5.0 mm → fits, 0 mm slack |
| Exploded assembly | 5 stages, 27 min | 6 stages, 88 min |
| Placement map | 4 pads at 7.5 mm on a 17.8 mm inner face → **does not fit** | 9 nodes clear the core dock by 53 mm |
| Electrical | 4 rails, 33.4 mW = the spec's 33.4 mW, 8.6 h at 86 % conversion | 5 rails, 209.4 mW = the spec's 209.4 mW, 18.0 h |
| Material specification | 5 entries with grade, finish, process, tolerance | 5 entries |
| Risk register | 6 risks, ranked by severity × likelihood, each with a mitigation | 6 risks |
| Feasibility | **marginal**: the section is 2.4 mm too deep and three specification checks fail | **buildable**: no blocker stands |

The mass gap and the fitted section are findings, not defects in the record: the specification's mass total
omits the display stack, gasket, latch, coil and haptic, and the pendant's shell is too shallow for the parts it
must hold. Both are stated on the acceptance surface rather than corrected silently.

## 6. Visual generation (WP5)

The image model was given a **geometry plate** from the reconstruction — the sheet with lettering stripped —
as its controlling source, and a prompt that set only material, light and finish. The chain from parameter to
photograph is complete and hashed: specification → sheet (`sheets/`) → plate (`plates/`) → photograph
(`renders/`). `renders/provenance.json`: 11 renders, 12 plates, 0 missing, 0 unmatched.

| File | Deliverable | Verdict | Why |
| --- | --- | --- | --- |
| `pendant/p-hero.jpg` | hero, front | **accepted** | silhouette, display proportion and mark hold; chain links read 2–3× the specified 1.2 mm; finish is rose rather than C110 |
| `pendant/p-turnaround.jpg` | four views, one call | **rejected** | quarters agree on the teardrop but the display appears on the side face and the pad row splits 2 + 2 outside the body |
| `pendant/p-rear.jpg` | contact face | **rejected** | two pads on the plate, two in mid-air, an unrequested gold plaque |
| `pendant/p-exploded.jpg` | exploded | **rejected** | shell becomes a round bezel, back plate shows seven pads, a chain is attached to a board |
| `pendant/p-profile.jpg` | profile | superseded | not judged; the turnaround was made instead |
| `vest/v-hero-v2.jpg` | hero, second attempt | **accepted** | the web reads as strands and the gel as wet silicone; 8 nodes visible where 9 are specified |
| `vest/v-turnaround.jpg` | four views, one call | **accepted** | one garment and one model across all four quarters; the core dock wrongly appears on the back |
| `vest/v-hero.jpg` | hero, first attempt | **rejected** | a perforated panel with round holes, not a strand web — the product's signature changed |
| `vest/v-rear.jpg` | rear | **rejected** | different pose, different garment, no nodes |
| `vest/v-exploded.jpg` | exploded | **rejected** | gel reads as rectangular slabs; an unrequested connector |
| `vest/v-profile.jpg` | profile | superseded | not judged |

Five refusals out of eleven, each kept with its reason. The single-call montage is the only method that held one
object across four views: that is the finding, and it repeats H1.36 rather than contradicting it.

## 7. Interface and responsive layout (WP6)

Measured in the browser at three sizes with the studio open on the pendant:

| Size | Sign-in card, before | Sign-in pill, after | Composer over panels | Page overflow | Filmstrip |
| --- | --- | --- | --- | --- | --- |
| 1440 × 900 | 1 416 × 205 px, **109 470 px² over the development panel** | 108 × 35 px, 1 540 px² on the panel's padding | 0 px² | 0 px | scrolls (1 848 in 924) |
| 834 × 1112 | same card, full width | 108 × 35 px, 2 065 px² | 0 px² | 0 px | scrolls (1 848 in 333) |
| 390 × 844 | **73 800 px² over the project list**, and over the development panel | 108 × 35 px, 2 555 px² | 0 px² | 0 px | scrolls (1 848 in 289) |

Fixes, each provable from CSS rather than by eye:

- the sign-in gate is now a corner **pill** that expands only when pressed (`LeluSignInGate.tsx`,
  `data-lelu-signin-compact`, `data-lelu-signin-open`); the offer is unchanged, the footprint is not;
- studio root `minWidth: 0` so a flex child can shrink instead of pushing the panel sideways;
- compare grid `1fr 1fr` → `repeat(auto-fit, minmax(min(150px, 100%), 1fr))`;
- numbers/components grid `minmax(230px, 1fr)` → `minmax(min(230px, 100%), 1fr)`;
- drawing and transcript heights `maxHeight: min(52svh, 430px)` / `min(34svh, 210px)` instead of fixed pixels;
- send button `flexShrink: 0`; tables wrapped in `overflowX: auto`; engineering panel `min(70svh, 620px)` with
  its own `overflowY` — measured 591 px box for 5 176 px of content at 390 px wide;
- `GenesisProjectsPanel` columns get `minHeight: 0` so their internal scroll engages at all.

Residual: the 108 × 35 pill still overlaps the studio's outer padding by 1.5–3.0 k px². It covers no content and
no control, and the category is recorded as **PARTIAL PASS** rather than rounded up.

Screenshots: `renders/ui-desktop-1440.png`, `renders/ui-tablet-834.png`, `renders/ui-phone-390.png`,
`renders/ui-phone-engineering-390.png`, `renders/ui-phone-signin-closed-390.png` (the collapsed pill).

Her companion avatar was measured too: at 1440 × 900 her box is 120 × 170 px and overlaps the studio by 0 px².
She sits beside the panel edge, and her own placement state reports `data-crowded="false"`, so her reflow rule
was not triggered and no change was needed.

## 8. Acceptance verdicts

Every verdict below is computed in `src/core/projects/flagship/Development.ts` from the data behind it, and shown
in the studio's Evidence tab.

### LÉLU EEG Sensor Pendant — 3 PASS, 5 PARTIAL PASS, 2 FAIL

| Category | Verdict | Why |
| --- | --- | --- |
| Original-reference ingestion verified | **FAIL** | no original photograph or drawing exists in this workspace |
| Reconstruction compared against the reference | **FAIL** | compared against the written reading only, and one deviation (side sensors) is blocking |
| Component counts verified | **PARTIAL PASS** | 2 of 6 counts stated by an input, 4 assumed |
| Cross-view geometry consistency verified | **PARTIAL PASS** | 8 sheets consistent by construction; 4 of 5 photographs rejected |
| Technical specifications and drawings produced | **PASS** | 11 sheets, 15 parts, 5 material specs, 5 engineering checks |
| Independent improvement proposals documented | **PARTIAL PASS** | 5 directions, 3 viable, **0 recommended**: the cavity needs depth the mass budget will not pay for |
| Engineering feasibility and uncertainty documented | **PASS** | 6 risks, 4 gaps, feasibility *marginal* with named blockers |
| Rejected generations retained with explanations | **PASS** | 4 rejected images with reasons, kept in the folder |
| Responsive UI verified at three sizes | **PARTIAL PASS** | 0 composer overlap, 0 page overflow; a 1.5 k px² corner pill remains |
| Regression tests preserved | **PARTIAL PASS** | 4 113 tests, 14 failures, all 13 identities carried from H1.35/H1.36 and one of H1.36's now passing |

### LÉLU Slime Vest — 4 PASS, 5 PARTIAL PASS, 1 FAIL

| Category | Verdict | Why |
| --- | --- | --- |
| Original-reference ingestion verified | **FAIL** | no original photograph |
| Reconstruction compared against the reference | **PARTIAL PASS** | written-reading comparison; no blocking deviation for the garment itself |
| Component counts verified | **PARTIAL PASS** | 3 of 6 stated |
| Cross-view geometry consistency verified | **PARTIAL PASS** | 8 sheets by construction; the four-view photograph held one garment but put the dock on the back |
| Technical specifications and drawings produced | **PASS** | 11 sheets, 15 parts, 6 assembly stages |
| Independent improvement proposals documented | **PASS** | 4 directions, 2 recommended, 1 refused with a reason; metre-class mass win measured |
| Engineering feasibility and uncertainty documented | **PASS** | feasibility *buildable*, 6 risks, 4 gaps |
| Rejected generations retained with explanations | **PASS** | 4 rejected images with reasons |
| Responsive UI verified at three sizes | **PARTIAL PASS** | as above |
| Regression tests preserved | **PARTIAL PASS** | as above |

## 9. Checks

- `tests/h1-37-development.test.ts` — 20 tests: no original is claimed, every observation cites a declared
  input, stated counts are not counted as verified, facet coverage is computed, the side-sensor deviation is
  blocking, the parts table adds to the mass it reports, section layers sum to their stack, the pendant section
  fails at v1 and fits at 14 mm, the electrical rails reproduce the specification load, the placement map clears
  or reports, the risk register is ranked with mitigations, the CSV has one row per part, each direction pays for
  itself, a direction's mass follows its parameters, the vest has a real win and a real refusal, 8 + 3 sheets per
  product, sheets are deterministic and parameter-driven, the package scores ten categories, every render record
  names a file that exists.
- `tests/h1-36-flagship.test.ts` — 14 tests, unchanged and passing.
- Typecheck `npx tsc -b --force`: exit 0.
- Full suite: **4 113 tests, 4 066 pass, 14 fail, 33 skipped** (`evidence/full-suite.log`). The 13 distinct failing
  names are a subset of H1.36's 14 (`evidence/failing-identities.txt`): nothing new failed, and one of H1.36's
  failures — `streaming writes are coalesced, and a finished turn is durable` — passed this run. The 20 H1.37 tests
  and the 14 H1.36 tests pass inside the suite, and the H1.37 tests account for the rise in total count from 4 093.

## 10. What this does not establish

1. It is not a reconstruction of the original: the original was never supplied, and no pixel comparison exists.
2. The photographs are not geometry. A text-to-image model places parts by appearance, so counts and pitches live
   in the drawings and the parts table, not in the images.
3. The engineering is a first-order package: no CAD solid, no FEA, no thermal model, no ingress test, no supplier
   quote. Every cost is an estimate.
4. The vest's sensing and the pendant's EEG are proposals. Neither is validated, and neither is a medical claim.
5. The residual corner pill overlap is measured and left: hiding the sign-in offer would trade one defect for
   another.
6. The left and right elevations are drawn at the same scale as the front, so the pendant's 9.2 mm depth reads as a
   thin wedge. It is accurate and it is hard to read; a separate depth scale would fix the reading, and would change
   the plate the renders were made from, so it is left for the next pass.

## 11. Owner approval

Nothing was pushed. Two commits are local: the code and tests, then these records. Push requires the owner's
explicit approval, and the reference photographs — if the owner sends them — would justify a second pass that
compares reconstructions against originals rather than against a description.

---

## Addendum, 2026-12-11 — the two photographs arrived

H1.37 closed with both fidelity categories at FAIL because no picture existed. On
2026-12-11 the owner put both pictures into the conversation and they were read.

**What arrived, and its limit.** Two pictures, seen in the chat: the copper EEG
pendant (front view) and the LÉLU Slime Vest product sheet. They were not written
into this workspace as files, so the reading is visual. No pixel measurement, no
outline trace and no automated diff were possible. Every figure taken from a
picture is marked `estimated`, and `verifiedObservations` stays 0 for the pendant,
because nothing on it was stated in words or measured.

**What the photograph corrected.** These were wrong in the H1.37 reading:

| Trait | H1.37 said | The photograph shows |
|---|---|---|
| Emblem | three parallel bars | a triangle, a circle across it and a horizontal bar, cyan to violet |
| Side features | pads on both side walls | one engraved sensor pad on the left, one micro-controller module on the right, at different heights |
| Bail | a wire coil | a flat strap bail on a jumper ring on a brazed eyelet |
| Chain | 1.2 mm cable chain | large oval links, about 4 mm, roughly 3 × the chosen gauge |
| Display share | 0.62 of the height (unverified) | about 0.58 |
| Vest hem | below the waist | above the navel: it is cropped |
| Vest web | an even 58 mm lattice | irregular openings, 30 to 90 mm, between strands 10 to 25 mm |
| Vest core | a Ø72 mm round dock | a black 45 × 25 mm module on a short strap |
| Vest nodes | nine, assumed | twelve visible (six front, six back) |

**Re-scored, computed from the data (not typed):**

| Product | PASS | PARTIAL PASS | FAIL |
|---|---|---|---|
| EEG pendant | 4 | 6 | 0 |
| Slime vest | 5 | 5 | 0 |

Pendant: reference-ingestion PASS (the photograph exists and was read),
reconstruction-comparison PARTIAL PASS — 0 of 8 deviations settled, 8 open,
3 blocking. Vest: 3 of 6 settled, 3 open, 2 blocking.

**Why this is not a clean pass.** A blocking deviation means the reconstruction
cannot be called faithful while it stands. The pendant still draws three bars
where the emblem is a triangle and circle, has no right-wall module, and puts the
sensor field on the back. Counts stay PARTIAL: the back face is not shown, so the
four-pad row is still assumed.

**Still open.** The photograph's file, so a pixel diff and a true scale can be
had; the back face of the pendant; the vest's sides; a side elevation for the
pendant; and the direction work that closes the three blocking pendant deviations.
