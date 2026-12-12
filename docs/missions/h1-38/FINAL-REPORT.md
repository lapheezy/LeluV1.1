# LÉLU — final report, H1.38 to H1.42

Written 2026-12-12. This is the report for the whole mission: two reference products turned into two
engineering packages, a drawing set, a test plan and a roadmap.

**No physical test was run.** Nothing in this repository has been built, weighed, pulled, dropped,
washed or measured. Every test row is a plan with a status. The vest is **prototype stage 1** and is
not production-ready.

---

## 1. What was built

| | Pendant | Vest |
|---|---|---|
| Specification package | `EEG-PENDANT-SPEC.md` | `SLIME-VEST-SPEC.md` |
| Bill lines | 34 | 38 |
| Shipped mass | 58.59 g | 903.90 g |
| Worn mass | 46.59 g | 847.90 g |
| Mass nobody can weigh yet | ≤1 g (`PN-25`) | ≤30 g (`V-31`) |
| Cost at one-off quantities | A$135.79 | A$1 180.70 |
| Lines with a fully verified price | 0 | 0 |
| Verified price components | 1 | 2 |
| Drawing sheets | 11 | 9 |
| Test plan rows | 28 | 25 |
| Rows blocked | 2 | 2 |
| Rows passed | 0 | 0 |
| Rows not started | 26 | 23 |
| Rows with no number at all | 14 | 6 |
| Assembly steps | 22 | 24 |

The engine behind both: `src/core/projects/flagship/Specification.ts` (types, validator, mass rollup,
tolerance stacks), `DrawingChecks.ts` (eight drawing checkers), `TestChecks.ts` (four test-plan
checkers), and the spec data in `spec/`.

## 2. Every number has a basis

Each row in each package carries one of four labels, and the label is checked:

| Label | Meaning | Pendant | Vest |
|---|---|---|---|
| `observed` | Countable or visible on the reference sheet | 18 | 21 |
| `inferred` | Follows from what is visible, but is not itself visible | 24 | 19 |
| `proposed` | This package's engineering decision | 96 | 74 |
| `requires-measurement` | Nobody knows, and here is how to find out | 16 | 6 |

A `requires-measurement` row carries **no number**. It carries a measurement plan instead: what to
measure, on what part, with what instrument, and to what tolerance. The validator refuses a row that
has one without the other.

## 3. The drawings, and what each proves

Every sheet is generated from the package data. Each carries a dimension table read from section 2 and
a callout table read from the sheet model, and the renderer stops if a leader has no row or a row has
no leader.

### Pendant — 11 sheets

| Sheet | Pixels | What it proves |
|---|---|---|
| `pendant-dimensioned-front.png` | 2000 × 1678 | The teardrop path, the window, the two wall features and the bail, each dimension ending on a drawn feature |
| `pendant-elevation-side.png` | 2000 × 1333 | Depth 9.5, wall 1.1, pane 0.7, bezel 1.6, module proud 1.6, pad proud 1.2 |
| `pendant-elevation-rear.png` | 2000 × 1167 | Back plate, four screws, four contacts, gasket land, pad length and width |
| `pendant-section-band.png` | 2000 × 1267 | A–A through the pad line: wall, cavity, pane, pad and contact in section |
| `pendant-section-cavity.png` | 2000 × 1452 | B–B on the centre line, with the cavity depth drawn open |
| `pendant-detail-point.png` | 2000 × 1385 | R8 point at 4:1 and the pad stack with its 3 mm contact disc |
| `pendant-detail-bail.png` | 2000 × 1636 | Bail 8.5, bore 1.8, ring Ø6, eyelet Ø4, first link 4, and the worst case that forced the bore change |
| `pendant-detail-button.png` | 2000 × 1000 | Section through the right module at 8:1: cap Ø6 ±0.1, travel 1.5 ±0.2, pocket 1.2 ±0.1, boot wall 0.6 ±0.05, port beside it |
| `pendant-exploded.png` | 2000 × 1297 | All 34 bill lines with quantity and mass |
| `pendant-wiring.png` | 2000 × 1280 | Every block on its rail, every net, a callout row per block part |
| `pendant-assembly.png` | 2000 × 1366 | 22 steps with parts, checks and the test id each step triggers |

### Vest — 9 sheets

| Sheet | Pixels | What it proves |
|---|---|---|
| `vest-dimensioned-front.png` | 2000 × 1178 | Torso outline, six front nodes at 92 mm pitch, core module, chest 980, length 330, neck 170 |
| `vest-elevation-rear.png` | 2000 × 1178 | Six back nodes, core strap, buckle and webbing, armhole 240 |
| `vest-elevation-side.png` | 2000 × 1613 | Gel 3.5, doubled 7, core depth 14, protrusion 0.8, drape drawn open at `d-v-202` |
| `vest-section-gel.png` | 2000 × 1452 | A–A across one strand at 12:1: liner, gel, doubled crossing, dome, puck |
| `vest-detail-electrode.png` | 2000 × 1323 | Puck Ø34 × 11, dome Ø9, protrusion 0.8, stack height open at `d-v-204` |
| `vest-detail-connector.png` | 2000 × 1323 | Core 25 × 45 × 14, dock insert, pogo block, cable channel, buckle 38, webbing 20, buckle model open at `d-v-205` |
| `vest-exploded.png` | 2000 × 1365 | All 38 bill lines with quantity and mass |
| `vest-wiring.png` | 2000 × 1320 | Every block on its rail, every net, a callout row per block part |
| `vest-assembly.png` | 2000 × 1391 | 24 steps with parts, checks and the test id each step triggers |

### The galleries

| File | Pixels |
|---|---|
| `evidence/gallery/pendant-sheets.png` | 2000 × 1845 |
| `evidence/gallery/vest-sheets.png` | 2000 × 1433 |

Open a gallery first. It shows every current sheet with its file name, and it is rebuilt from whatever
the renderer last wrote, so it cannot show a sheet that no longer exists.

**These are drawings, not screenshots.** There is no browser in this environment and no built part.
Every picture here is an SVG generated from data and rasterised at 2000 px wide.

## 4. The test plan

| | Rows | Blocked | Passed | Not started |
|---|---|---|---|---|
| Pendant | 28 | 2 | 0 | 26 |
| Vest | 25 | 2 | 0 | 23 |

Every row carries: the failure it guards, the method, the instrument, the calibration that instrument
needs, the sample size, an acceptance number with a tolerance and a unit, the dimension or fit it
proves, and the assembly step it runs after.

**No row is passed.** There is no bench, no rig and no reference part, so no evidence file exists to
cite. A `passed` row without a file is the one thing a test plan must never contain, and a checker
refuses it.

Four rows are blocked, each on a row that is still open:

| Row | Blocked on |
|---|---|
| `t-fit-cavity` | `dim-cavity-depth` |
| `t-fit-pad` | `dim-pad-proud` |
| `t-v-24` | `d-v-204` |
| `t-v-25` | `d-v-205` |

Coverage: **0** critical dimensions without a test, **0** tolerance stacks without a test. Fifteen
tests prove a behaviour rather than a dimension (radio, session, colour, latency, leakage,
biocompatibility), and the package says so for each one.

## 5. Contradictions found, and who was right

| Contradiction | Who was right | What changed |
|---|---|---|
| Vest total mass said 1 506 g; the bill summed to 903.9 g | The bill | The row now says 903.9 ±20 g, and a test compares every total-mass row with the bill |
| Vest packed mass said 1 750 g and added a charger that is already a bill line | The bill | The row now equals the shipped mass, with the reason in the note |
| Bail bore 1.6 mm against a 1.2 mm ring wire and a 4 mm first link | The tolerance stack | Bore raised to 1.8 mm |
| Chain mass figure with no arithmetic behind it | LÉLU, on the physics; the record-keeping was invalid | The figure is now a sum of link count, wire gauge and density |
| `PN-21` described as soldered, then as brazed | The fabrication row | Both now say brazed, and the test pulls the seam |
| `PN-01` cut from 10 mm plate with a 12 mm recess | The recess | Stock raised to 12 mm |
| `fit-pad-skin` blocked with no reason given | The blocker | The stack now names `dim-pad-proud` |
| Vest blocks with no part reference, and a `usableFraction` of 1.0 | The electrical model | Parts named, fraction set to 0.8 |
| Force figures in tests with no item named as carrying them | The structural checker | Every force now names its part |
| Pendant bill had no button, though the reference shows one | The reference | `PN-34` added: 0.2 g, A$1.20 estimate, fitted at step 7 |
| Pendant mass 46.4 g and cost A$134.59 after the button | The bill | 46.59 g and A$135.79, and the size row, the test row and the weight split all follow |

## 6. Prices: verified and estimated

A custom part is material plus work. Only the material can be verified from a supplier list; the work
is a quote nobody has given. Splitting the line keeps the verified part visible instead of hiding it
inside a guess.

| Line | Verified component | Arithmetic | Source |
|---|---|---|---|
| `PN-01` frame | A$5.05 | 137.2 g blank × US$23.92/kg ÷ 0.6494 | materialpricebook.com, C110 plate, US$10.85/lb, December 2026; RBA rate 11 Dec 2026 |
| `V-01` front panel | A$11.04 | 0.127 kg × A$86.90/kg | Dalchem Silastomer P35, 5 kg kit A$434.50 incl. GST, read 12 Dec 2026 |
| `V-02` back panel | A$9.56 | 0.110 kg × A$86.90/kg | Same source |

**3 verified components out of 71 bill lines. 0 lines fully verified. 71 lines estimated.** Every line
says which part is verified and which part is not.

## 7. What is blocked, and what unblocks it

| Blocked | Why | What unblocks it |
|---|---|---|
| `dim-cavity-depth` | The cavity depth is behind the back plate | Open the back plate and measure it, or a section drawing from the maker |
| `dim-pad-proud` | The pad stand-off cannot be read from a picture | Measure the pad step on the physical piece |
| `dim-glass-rise` | The lens dome is visible; its rise is not | Depth gauge on the removed glass |
| `d-v-201` to `d-v-206` | Vest drape, sag, stack height, buckle model, node protrusion, seam width | Measure the reference vest, or a specification from its maker |
| Vest manufacturing tests | 1 of 23 started | A bench, a rig, a saline torso and a test house |
| Pendant fits | Two stacks wait on the two blockers above | The same measurements |

A reference file with a scale would close the measurement rows. Nothing else will, and a picture
without a scale never will.

## 8. The checkers

Fourteen, all green on both packages, each proved by breaking a copy of a real package:

**Drawing (10):** drawing-to-table, bom-to-assembly, counts, evidence-classes, unsupported-measurements,
missing-tolerances, electrical, structural, bill-on-sheet, computed-inputs. The last two are new:
every bill line must appear on at least one sheet by id, and every computed row must cite inputs that
exist and are actually used. Each fails on a broken copy.

**Test plan (4):** test-acceptance, test-coverage, test-status, test-steps.

## 8b. The metal: copper, decided

Heru decided the metal on 2026-12-12: **C110 copper, not bronze.** The frame and the bezel are bare
copper, sealed with a clear acrylic lacquer so the surface does not go green in wear. The sealer is
`sf-sealer`, a proposed surface row. It changes no dimension and no mass basis, and the verified C110
price stands. There is no bronze anywhere in the package.

## 8c. What was computed instead of waited for

Three rows were treated as measurements when they were design arithmetic. Two are now computed, with
every input cited by id:

| Row | Value | Inputs | Arithmetic |
|---|---|---|---|
| `dim-cavity-depth` | 7.25 ±0.35 mm | `dim-proposed-depth`, `dim-proposed-glass`, `dim-gasket`, `dim-gasket-crush`, `dim-back-plate` | 9.5 − 0.7 − 0.45 − 1.1 = 7.25; worst case 6.93 to 7.565 |
| `dim-glass-rise` | 1.3 ±0.15 mm | `dim-proposed-bezel`, `dim-proposed-glass`, `dim-glass-proud` | 1.6 − 0.7 + 0.4 = 1.3 |
| `d-v-seam-load` | 7.76 ±2.8 N | `d-v-129`, `d-v-seam-share`, `d-v-seam-dynamic` | 903.9 g × 9.81/1000 × 35 % × 2.5 = 7.76 N; band 5.20 to 10.88 N |
| `d-v-seam-width` | 46 ±2 mm | `d-v-seam-load`, `d-v-peel-strength`, `d-v-seam-margin` | 7.76 ÷ 0.40 × 1.5 = 29.1 mm nominal; worst case 45.3 mm; design value 46 mm |

The seam width is new: the drawing carried no seam width at all, so the rear elevation gained the
dimension rather than changing one. `V-31`'s adhesive mass is already an unknown with a 30 g ceiling,
so no stated mass moved.

Two tolerance stacks closed as a result: `fit-cell-shell` leaves 1.91 mm at worst case against a 0 mm
limit, and `fit-pcb-shell` leaves 4.61 mm against a 0.2 mm limit.

**Still true measurements:** pad protrusion (`dim-pad-proud`), buckle model (`d-v-205`), drape
(`d-v-202`), sag (`d-v-203`), node stack height (`d-v-204`). A physical part alone settles those.

## 8d. LÉLU's own derivation

LÉLU derived the cavity depth herself, in `leluverse/self/engineering/2026-12-12-cavity-depth.md`.

- **On the physics: sound.** The cavity is the outer depth less the front glass, less the compressed
  gasket, less the back plate. That is the right chain, the terms are in the right order, and the
  worst-case band is a straight sum, which is correct for a stack that must not be exceeded.
- **On the record-keeping: invalid as she first wrote it.** Two numbers in her chain had no row: the
  back plate thickness (1.1 mm) and the gasket crush (25 %). She cited `PN-17` for a thickness that no
  dimension stated, and took the crush from a note.

She was sent back to resubmit, and she did. Citing the real rows changed her tolerance, not her value:
`dim-back-plate` 1.1 ±0.05 and `dim-gasket-crush` 25 ±5 % turn the back plate into a tolerance term and
the gasket into a band, so the cavity band is 6.93 to 7.565 mm and ±0.25 no longer contains it. She
stands behind **7.25 ±0.35 mm**, and the gate returns `[]` on her resubmission. Her first tolerance was
too tight; her value was right.

**Her second task: the vest seam width.** She refused the first attempt, correctly, because the load
row did not exist. The rule was built first (`d-v-seam-load`, from the shipped mass, a 35 % share per
seam and a 2.5 dynamic factor), then she derived the width: 29.1 mm nominal, 45.3 mm at worst case, and
she stands behind **46 ±2 mm**, the worst case rounded up. The gate returns `[]`. The drawing changed:
the rear elevation now carries the seam width, which it never had.

Her own caveats, kept on the record: the 2.5 dynamic factor is judgement and needs evidence or a
standard; the 35 % share fails if a wearer hangs the vest by one shoulder; and sizing a shear joint by
a peel acceptance is conservative but is not the same test, so `t-v-09` now states that it measures in
peel mode.

## 9. The plain statement

No physical test was run. No part was made. No dimension in either package was measured from a
photograph. The vest is prototype stage 1: it has a specification, a bill, a drawing set and a test
plan, and it has no evidence that any of it works. The pendant is the same, one step further along
because its frame material price is verified.

The next honest step is a bench and a reference part, not another document.

## 9. The measurement work instruction

Twenty-four rows wait on a person at a table: seventeen on the pendant, seven on the vest. A wait with
no job written for it is just a gap, so every open row now has a work instruction: what to measure, where on the part,
which instrument, the resolution, how many readings, what makes a reading valid, and what the answer
changes in the package.

Two inspection sheets carry the points. The number on the drawing is the row number in the table and in
the return form, so a reading can be typed straight back in.

| Sheet | Points | Size |
|---|---|---|
| `sheets/pendant-inspection.png` | 17 | 2000 × 2365 |
| `sheets/vest-inspection.png` | 7 | 2000 × 1465 |

Each row has four empty boxes on the sheet — reading, date, instrument, initials — so the sheet works
printed on paper. The return form is `evidence/MEASUREMENT-RETURN.md`, and it is empty: **no reading has
been taken.**

### The open rows, and what each one unlocks

| Row | Instrument | Unlocks |
|---|---|---|
| `dim-height` | Digital caliper | Every ratio row, the front sheet outline, the chain length |
| `dim-width` | Digital caliper | The width ratio, the front sheet, the pad position |
| `dim-depth` | Caliper with a depth bar | The cavity chain, the side elevation, the module stand-off |
| `dim-wall` | Ball caliper or ultrasonic gauge | The wall row, the insert depth, the frame mass |
| `dim-inset-thickness` | Ultrasonic gauge — **part opened** | The bezel step, the pane fit stack, the dome check |
| `dim-pad-proud` | Depth micrometer | The pad-to-skin stack, `t-fit-pad`, the side elevation |
| `dim-module-proud` | Depth micrometer | The side elevation, the module stand-off, the button pocket |
| `dim-fastener-size` | Loupe with a reticle | The fastener row, the torque figure, the module drawing |
| `dim-chain-length` | Steel rule | The chain mass, the neck load, the drop height |
| `dim-link-wire` | Digital caliper | The chain mass, the pull figure |
| `dim-bezel-width` | Caliper or comparator | The bezel row, the window size, the pane fit stack |
| `dim-engraving-height` | Loupe with a reticle | The engraving row, the mask artwork, the emblem test |
| `dim-luminance` | Photometer | The luminance row, the emblem acceptance |
| `dim-mass-actual` | Balance 0.01 g | The mass row, the neck load, every mass ratio |
| `PN-25` | Balance 0.01 g | The one unknown mass line in the pendant bill |
| `dim-cavity-depth` | Depth micrometer — **part opened** | Checks the computed 7.25 ±0.35 mm |
| `dim-glass-rise` | Depth gauge — **part opened** | Checks the computed 1.3 ±0.15 mm |
| `d-v-201` | Tape measure | The chest row, the size table, every node position |
| `d-v-202` | Steel rule | The strand width, the open area, the gel mass |
| `d-v-203` | Shore 00 durometer | The hardness row, the gel grade, the tear tests |
| `d-v-204` | Depth micrometer — **part opened** | The stack height row, `t-v-24`, the electrode detail |
| `d-v-205` | Macro photo, then caliper | The buckle row, `t-v-25`, the closure pull figure |
| `d-v-206` | Colour meter under D65 | The colour row, the state swatches, the colour test |
| `V-31` | Balance 0.01 g | The one unknown mass line in the vest bill, the 30 g ceiling |

### What a picture can never settle

A photograph has no scale and no depth. It cannot give a thickness, a height above a surface, a
hardness, a mass, a colour under a stated light, or a part number. A picture with a rule in the same
plane can bound a flat length to about 1 mm, and that is all. So no photograph of the reference closes
a thickness row, however good it is.

### What one caliper reading settles at once

One reading on a real part closes a row outright. `dim-height`, `dim-width`, `dim-depth`,
`dim-pad-proud`, `dim-module-proud`, `dim-bezel-width`, `dim-link-wire`, `d-v-201` and `d-v-202` each
need one number and nothing else. When those arrive, the ratio rows, the fit stacks and the sheet
outlines stop being proposals in the same minute.

### Rows that need the part opened

Four rows need the part opened, and the sheet says so in warm type before anyone starts:
`dim-inset-thickness` (glass out or sectioned), `dim-cavity-depth` (back plate and gasket off),
`dim-glass-rise` (glass off the frame), and `d-v-204` (one node cut through the centre). The two
pendant rows are checks on computed values, not blockers.

### What is already closed, and what would reopen it

`dim-cavity-depth` 7.25 ±0.35 mm, `dim-glass-rise` 1.3 ±0.15 mm, `d-v-seam-load` 7.76 ±2.8 N and
`d-v-seam-width` 46 ±2 mm are computed. Points 16 and 17 check the first two; a reading outside the band
reopens the row. A real seam pull test would replace the 2.5 dynamic factor with a measured one, and a
caliper cannot. `d-v-seam-share` 35 ±5 % is a design choice; it changes only if a wearer is seen hanging
the vest by one shoulder, which is an observation, not a measurement.
