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
| Test plan rows | 28 | 31 |
| Rows blocked | 1 | 2 |
| Rows passed | 0 | 0 |
| Rows not started | 27 | 29 |
| Rows with no number at all | 14 | 6 |
| Assembly steps | 22 | 24 |

The engine behind both: `src/core/projects/flagship/Specification.ts` (types, validator, mass rollup,
tolerance stacks), `DrawingChecks.ts` (ten drawing checkers), `TestChecks.ts` (four test-plan
checkers), and the spec data in `spec/`.

## 2. Every number has a basis

Each row in each package carries one of five labels, and the label is checked. The counts below cover
every labelled row: dimensions, components, surfaces, fabrication, electrical blocks, tests and stages.

| Label | Meaning | Pendant | Vest |
|---|---|---|---|
| `observed` | Countable or visible on the reference sheet | 22 | 23 |
| `inferred` | Follows from what is visible, but is not itself visible | 3 | 17 |
| `proposed` | This package's engineering decision | 110 | 123 |
| `computed` | Arithmetic on cited inputs, checkable line by line | 2 | 3 |
| `requires-measurement` | Nobody knows, and here is how to find out | 14 | 6 |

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
| Pendant | 28 | 1 | 0 | 27 |
| Vest | 31 | 2 | 0 | 29 |

Every row carries: the failure it guards, the method, the instrument, the calibration that instrument
needs, the sample size, an acceptance number with a tolerance and a unit, the dimension or fit it
proves, and the assembly step it runs after.

**No row is passed.** There is no bench, no rig and no reference part, so no evidence file exists to
cite. A `passed` row without a file is the one thing a test plan must never contain, and a checker
refuses it.

Three rows are blocked, each on a row that is still open:

| Row | Blocked on |
|---|---|
| `t-fit-pad` | `dim-pad-proud` |
| `t-v-24` | `d-v-204` |
| `t-v-25` | `d-v-205` |

`t-fit-cavity` was blocked on `dim-cavity-depth` until that row became computed. It now runs against
7.25 ±0.35 mm and is not blocked.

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

**3 verified components out of 72 bill lines. 0 lines fully verified. 72 lines estimated.** Every line
says which part is verified and which part is not.

## 7. What is blocked, and what unblocks it

| Blocked | Why | What unblocks it |
|---|---|---|
| `dim-pad-proud` | The pad stand-off cannot be read from a picture | Point 6 on the pendant inspection sheet: depth micrometer on the tab |
| `d-v-201` to `d-v-206` | Chest, opening geometry, gel hardness, node stack, buckle model, gel colour | Points 1 to 6 on the vest inspection sheet |
| `t-fit-pad` | It proves `dim-pad-proud`, which is open | The same reading |
| `t-v-24`, `t-v-25` | They prove `d-v-204` and `d-v-205`, which are open | The same readings |
| Vest manufacturing tests | 0 of 25 started | A bench, a rig, a saline torso and a test house |
| Pendant fits | One stack, `fit-pad-skin`, waits on `dim-pad-proud` | The same reading |

`dim-cavity-depth` and `dim-glass-rise` are no longer blocked: both are computed, and points 16 and 17
on the pendant sheet check them against the part.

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

## 10. Independent audit, 2026-12-12

This section was written by checking the package against itself, not by reading it. Every number below
came out of the source file named beside it. Five defects were found and fixed in this turn; they are
listed at the end, with what they were.

### 10.1 Twenty claims, traced

| # | Claim | Source id | File | Verdict |
|---|---|---|---|---|
| 1 | Pendant shipped mass 58.59 g | `sumMassG(bom)` | `spec/PendantSpecification.ts:1750` | holds: the bill sums to 58.59 |
| 2 | Pendant worn mass 46.59 g | `wornMassG` | `spec/PendantSpecification.ts:1751` | holds: the validator compares it with the bill |
| 3 | Pendant cost A$135.79 | `costAud` | `spec/PendantSpecification.ts:1753` | holds: 34 lines sum to 135.79 |
| 4 | Vest shipped mass 903.90 g | `sumMassG(bom)` | `spec/VestSpecification.ts:820` | holds: the bill sums to 903.9 |
| 5 | Vest worn mass 847.90 g | `wornMassG` | `spec/VestSpecification.ts:821` | holds |
| 6 | Vest cost A$1 180.70 | `costAud` | `spec/VestSpecification.ts:823` | holds: 38 lines sum to 1 180.70 |
| 7 | `PN-01` verified A$5.05 | `price[].aud` | `spec/PendantSpecification.ts:1604` | holds: arithmetic on the same line gives 5.05 |
| 8 | `V-01` verified A$11.04 | `price[].aud` | `spec/VestSpecification.ts:647` | holds: 0.127 kg × 86.90 |
| 9 | `V-02` verified A$9.56 | `price[].aud` | `spec/VestSpecification.ts:669` | holds: 0.110 kg × 86.90 |
| 10 | Bill lines 34 and 38 | `bom.length` | both spec files | holds |
| 11 | Sheets 11 and 9 | `PENDANT_SHEETS`, `VEST_SHEETS` | `spec/PendantDrawings.ts` | holds: 11 + 9 + 2 inspection = 22 PNG files on disk |
| 12 | Test rows 28 and 25 | `tests.length` | both spec files | holds |
| 13 | Rows blocked 1 and 2 | `plan.status` | both spec files | **was wrong** (said 2 and 2); fixed |
| 14 | `dim-cavity-depth` 7.25 ±0.35 computed | `dim-cavity-depth` | `spec/PendantSpecification.ts:184` | holds: gate `[]` |
| 15 | `d-v-seam-load` 7.76 ±2.8 N | `d-v-seam-load` | `spec/VestSpecification.ts:81` | holds: 903.9 × 9.81/1000 × 0.35 × 2.5 |
| 16 | `d-v-seam-width` 46 ±2 mm | `d-v-seam-width` | `spec/VestSpecification.ts:93` | holds: 10.88 ÷ 0.36 × 1.5 = 45.3, rounded up |
| 17 | Ten drawing checkers | `CHECKER_RULES` | `DrawingChecks.ts:416` | holds: length 10 |
| 18 | 24 measurement work rows | `ALL_MEASUREMENT_WORK` | `spec/measurements.ts` | holds: 17 + 7 |
| 19 | `PN-25` mass ≤1 g | `massMaxG` | `spec/PendantSpecification.ts` | holds: null mass, ceiling 1 |
| 20 | `V-31` mass ≤30 g | `massMaxG` | `spec/VestSpecification.ts` | holds: null mass, ceiling 30 |

### 10.2 Six checkers, broken on purpose

Each break was made in a fresh copy of the real package. The finding text is quoted as the checker
produced it.

| Checker | Break | Finding text |
|---|---|---|
| `drawing-to-table` | a sheet cites `dim-does-not-exist` | `[drawing-to-table] pendant-elevation-front: dim-does-not-exist :: Dimension id on the sheet is not in section 2.` |
| `bom-to-assembly` | a bill line `PN-99` that no step installs | `[bom-to-assembly] PN-99 :: On the bill but no assembly step installs it.` |
| `counts` | `PN-01` register quantity set to 7 | `[counts] PN-01 :: Register says 7, the bill says 1.` |
| `unsupported-measurements` | `d-v-201` loses its measurement plan | `[unsupported-measurements] d-v-201 :: Unknown with no plan.` |
| `bill-on-sheet` | `PN-01` removed from every callout | `[bill-on-sheet] PN-01 :: bill line appears on no sheet: the drawing set cannot show where it goes` |
| `computed-inputs` | `d-v-seam-load` cites `dim-nope` | `[computed-inputs] d-v-seam-load :: cites dim-nope, which is not a dimension or a part` |

The clean tree then returns `[]` for both packages: `checkPackage(pendant)` and `checkPackage(vest)` are
empty arrays. Silence here means "no finding", not "the product passes".

### 10.3 Counts, verified against the source

| Count | Report says | Source says |
|---|---|---|
| Pendant bill lines | 34 | 34 |
| Vest bill lines | 38 | 38 |
| Bill lines, both | 72 | 72 |
| Pendant sheets | 11 | 11 |
| Vest sheets | 9 | 9 |
| Inspection sheets | 2 | 2 |
| PNG files on disk | 22 | 22 |
| Pendant test rows | 28 | 28 (27 not started, 1 blocked, 0 passed) |
| Vest test rows | 31 | 31 (29 not started, 2 blocked, 0 passed) |
| Drawing checkers | 10 | 10 |
| Test-plan checkers | 4 | 4 |
| Measurement work rows | 24 | 24 |
| Verified price components | 3 | 3 (A$5.05, A$11.04, A$9.56) |
| Lines fully verified | 0 | 0 |
| Pendant labelled rows | 159 | 159 |
| Vest labelled rows | 180 | 180 |
| Suite | 64 tests | 64 pass, 0 fail |

### 10.4 Rows that could be read as a pass, and why none is one

| Row | Could read as | Why it is not a pass |
|---|---|---|
| `fit-window`, `fit-chain-bail`, `fit-cell-shell`, `fit-pcb-shell` | "pass" | The verdict is arithmetic on proposed tolerances. No part was measured, so it says the design closes on paper, not that a part closes. |
| `fit-cell-shell`, `fit-pcb-shell` | "pass" | Both were computed against a cavity of ±0.25 mm until this turn. They now use ±0.35 mm and still close, at 1.8 mm and 4.5 mm worst case. |
| `dim-cavity-depth`, `dim-glass-rise`, `d-v-seam-load`, `d-v-seam-width` | "computed" | Arithmetic on cited inputs. A computed row is checkable, not tested. |
| 7 pendant and 9 vest `observed` rows | "seen" | Seen in a photograph. A photograph has no scale and no depth. |
| 3 verified price components | "verified" | A price was seen at a supplier on a stated date. Nothing about the part was verified. |
| Every test row | "planned" | Status is `not started` or `blocked`. No evidence file exists, and a `passed` row without one is refused by `checkTestStatus`. |
| Ten checkers returning `[]` | "clean" | No finding is not a pass. The checkers test the record, not the product. |
| `d-v-seam-width` 46 ±2 mm | "tested" | Derived from a peel acceptance. A peel test is not a shear test, and `t-v-09` now says which mode it measures. |

### 10.5 Drawings against the bill, counted

| Question | Count |
|---|---|
| Bill lines with a drawing callout | 72 of 72 |
| Sheets with a dimension table | 20 of 20 (11 pendant, 9 vest) |
| Table rows that exist in section 2 | all; `drawing-to-table` returns `[]` |
| Dimensions with an owner (a sheet, a fit, a test, a work row, a computed row's inputs or the reference index) | **125 of 125** — see §12 |
| Critical dimensions drawn on a sheet | all; the checker returns `[]` |
| Bill lines with no sheet | 0 |

The 24 dimensions with no drawing owner are not drawing dimensions: 7 pendant ratio rows and 17 vest
count and ratio rows, each a proportion or a count read off the reference sheet and owned by the reference
index. The seven vest performance requirements that this audit found uncovered are now proved by test rows
— see §11.

### 10.6 What this audit found, and what was fixed

| # | Defect | Severity | Fix |
|---|---|---|---|
| 1 | `fit-cell-shell` and `fit-pcb-shell` still used a cavity of ±0.25 mm after the row became ±0.35 mm, so both stacks understated their worst case | blocker | Tolerance set to 0.35; worst cases recomputed to 1.83 mm and 4.53 mm; notes say why the band widened |
| 2 | The report said 2 pendant rows blocked and 26 not started; the source says 1 and 27 | major | Table and §4 corrected |
| 3 | The report said four blocked test rows and listed `t-fit-cavity`, which is no longer blocked | major | Now three rows: `t-fit-pad`, `t-v-24`, `t-v-25` |
| 4 | The report said "3 verified components out of 71 bill lines"; the bills hold 72 | major | Corrected to 72 |
| 5 | §2 said "four labels" and omitted `computed`, and its counts were stale (18/24/96/16 against 22/3/110/2/14) | major | Five labels, real counts, and the row set the counts cover is stated |
| 6 | `dim-module-width` and `dim-link-length` were proposed dimensions drawn on no sheet, so nothing owned them | major | `dim-link-length` added to the bail detail table, `dim-module-width` drawn on the button detail; both re-rendered |

Both gaps this audit recorded — seven uncovered vest requirements and no vest tolerance stacks — were
closed in the next turn. §11 is the record.

Nothing in this audit is a measurement, a test result or a photograph used as evidence. Copper stays.
The vest stays prototype stage 1.

## 11. The vest stacks and the seven uncovered requirements, 2026-12-12

This section closes the two gaps §10 recorded: the vest had no tolerance stacks, and seven of its
performance requirements were proved by no test row.

### 11.1 Five vest stacks

Every stack is built by `buildToleranceStack`, so the nominal, the band and the margin are arithmetic,
not text. Every contributor that is written as an id must resolve to a real dimension. A contributor
with no tolerance stops the stack and names the row that owns it.

| Stack | Nominal | Worst case | Limit | Margin | Verdict |
|---|---|---|---|---|---|
| `fit-v-node-skin` — electrode dome to skin through the node stack | 4.3 mm | blocked | ≥ 0.5 mm | — | **blocked on `d-v-204`** |
| `fit-v-gel-liner` — doubled strand over the liner | 10.5 mm | 9.7 mm | ≥ 6.5 mm | 3.2 mm | pass |
| `fit-v-module-dock` — core module inside the dock pocket | 1.0 mm | 0.3 mm | ≥ 0.2 mm | 0.1 mm | pass |
| `fit-v-buckle` — webbing through the buckle slot | 0.4 mm | 0.2 mm | ≥ 0.1 mm | 0.1 mm | pass |
| `fit-v-seam` — bonded seam width against the load it carries | 2.7 mm | 0.7 mm | ≥ 0 mm | 0.7 mm | pass |

Four pass, one is blocked on `d-v-204`, the node internal stack height, which nobody has measured. The
dome sits on top of that stack, so a stack that assumed a height would be arithmetic on a guess.

**The seam stack found a real defect.** LÉLU's 46 ±2 mm was the worst case rounded up, but the ±2 of
dispense tolerance sat on top of the rounded figure, so the narrowest bond was 44 mm — 1.3 mm below the
45.3 mm that the worst case load and the weakest peel strength require. The stack failed. The design
value is now **48 ±2 mm**, the narrowest bond is 46 mm, and the rear elevation follows the row. The floor
is its own row, `d-v-seam-required` 45.3 ±0 mm, so the stack compares two numbers instead of one number
and a sentence.

**Three new proposed rows** were needed because the fits had nothing to stand on: `d-v-135` dock pocket
depth 15 ±0.3 mm, `d-v-136` webbing thickness 1.4 ±0.1 mm, `d-v-137` buckle slot height 1.8 ±0.1 mm.
Each states why the value was chosen. No tolerance was invented: each is a design decision with a note.

### 11.2 The seven requirements, and what each now has

| Requirement | What it is | Now |
|---|---|---|
| `d-v-117` | Core module mass 96 ±6 g | Test `t-v-26`, balance 0.01 g, 5 modules, within |
| `d-v-122` | Gel elongation at break 450 ±50 % | Test `t-v-27`, ASTM D412 die C, 5 coupons, at-least |
| `d-v-126` | Battery nominal voltage 3.7 ±0.05 V | Test `t-v-28`, multimeter, 10 cells, within |
| `d-v-127` | Runtime 31.5 ±10 % h | Test `t-v-29`, discharge rig, 3 units, at-least |
| `d-v-128` | Charge time 2.5 ±0.5 h | Test `t-v-30`, charge logger, 3 units, within |
| `d-v-132` | 25 wash cycles before rejection | Test `t-v-07`, the existing wash test, which now names it |
| `d-v-133` | Cold start at 5 °C | Test `t-v-31`, climate chamber, 3 units, at-most |

Six new test rows and one existing test that now cites the requirement it already measured. Every row is
`not started`: no bench exists, and nothing here claims a result. The vest test plan went from 25 rows to
31, and the count of blocked rows did not move.

### 11.3 Two new checkers

`CHECKER_RULES` is now twelve. Both new checkers are proved by breaking a copy of the real vest.

| Checker | Break | Finding text |
|---|---|---|
| `vest-stacks` | stored result changed to 99 | `fit-v-node-skin :: stored result blocked 99 does not match a fresh build blocked 4.3` |
| `vest-stacks` | one contributor loses its tolerance | `fit-v-gel-liner :: 1 contributor(s) have no tolerance but the stack is not blocked` |
| `vest-stacks` | a contributor renamed `d-v-nope` | `fit-v-gel-liner :: contributor d-v-nope is not a dimension id` |
| `requirement-coverage` | the runtime test removed | `d-v-127 :: Runtime at nominal load: no test row proves it and the note gives no reason` |

`requirement-coverage` also accepts a written reason: a requirement whose note says it cannot be tested
is not a finding. Both checkers return `[]` on the real package, and the clean tree still returns `[]`
for both products.

### 11.4 Counts, after this turn

| Count | Before | Now |
|---|---|---|
| Vest tolerance stacks | 0 | 5 |
| Vest test rows | 25 | 31 |
| Vest dimensions | 63 | 67 |
| Vest labelled rows | 170 | 180 |
| Drawing checkers | 10 | 12 |
| Dimensions with an owner | 90 of 121 | 101 of 125 |
| Requirements with no test | 7 | 0 |

Nothing in this section is a measurement or a test result. Copper stays. The vest stays prototype stage 1.

## 12. Quote packs and the last unowned rows, 2026-12-12

Two things were soft: the work nobody has quoted, and twenty-four rows that answered to nobody. Both are
now addressed, and one of them could not be improved — because no shop publishes a rate.

### 12.1 Four request-for-quotation packs

Each pack is one page, complete, and ready to send without editing.

| Pack | Part | What it asks for |
|---|---|---|
| `evidence/rfq/RFQ-V-01-front-panel.md` | `V-01` front gel panel, cast 35 Shore A silicone | Price at 1, 10 and 50; mould cost separately; lead time; grade certificate; which of five inspections it can certify |
| `evidence/rfq/RFQ-V-02-back-panel.md` | `V-02` back gel panel | The same, plus node seat flatness to 0.3 mm |
| `evidence/rfq/RFQ-PN-01-frame.md` | `PN-01` C110 copper frame, milled from 12 mm plate | Price with and without buyer-supplied stock; programming separately; CMM report |
| `evidence/rfq/RFQ-PN-20-bail.md` | `PN-20` C110 copper bail, formed and bored | Price at 1, 10 and 50; the 1.8 ±0.10 mm bore called out as the fit that decides the part |

Every pack carries the material, the grade, the quantity, the process, the finish, the tolerances by id,
the drawing reference and its SHA-256, the inspection the part must pass, and one sentence the reader
cannot miss: **no measurement has been taken on the reference part.**

`V-01` and `V-02` also ask how the panel is made at 980 mm around the chest, because the largest silicone
moulding envelope found is about 300 × 300 × 150 mm.

### 12.2 The supplier search

Twelve Australian shops were found. The register is `evidence/SUPPLIERS.md`, read 2026-12-12.

| Process | Shops found | Publishes a per-part rate |
|---|---|---|
| Silicone moulding | Baron Rubber (Sydney), Dorlen Rubber (Adelaide), MOR Industries (Dandenong), Formero, Gulf Rubber | **None** |
| Copper machining | ArpTech (Mulgrave), Southside Engineering (Melbourne), JFD Manufacturing (Minto), Accufab (Sydney), CNC Precision Machining (Ingleburn), Elite CNC (Sydney), Leussink | **None** |

One shop publishes any figure at all: **Elite CNC lists "Job design prices start from $197"**. That is a
starting price for job design, not a per-part rate, and it cannot be turned into one without inventing a
relationship between the two. It is recorded and it is not used.

Two shops were checked and rejected: Forge Labs casts polyurethane, not platinum-cure silicone, and
Myka pours silicone moulds rather than silicone parts.

**Verified price components: 3 before, 3 after.** No price was invented to fill the gap. The four
estimate components — A$12.95, A$1.60, A$198.96, A$185.44 — stay labelled `estimate` until a shop
answers.

### 12.3 The twenty-four unowned rows

All twenty-four were rows read from a picture: seven pendant proportions and seventeen vest counts and
proportions. Each now carries `ownedBy: "reference-index"` and names a row in
`evidence/REFERENCE-INDEX.md` that says what it will be checked against.

| Group | Rows | Owner named |
|---|---|---|
| Pendant proportions | 7 | `REF-dim-ratio-body` through `REF-dim-ratio-link` |
| Vest counts | 9 | `REF-d-v-001` through `REF-d-v-009` |
| Vest proportions | 8 | `REF-d-v-011` through `REF-d-v-018` |

The index now carries a table of all twenty-four, with one sentence each: what the row is checked
against, and which measured dimension will close it. A count is countable on any picture, so those nine
are already settled. A proportion has no unit, so a picture without a scale can carry it, and each one
closes against measured dimensions that are named.

**Dimensions with no owner: 24 before, 0 after.** All 125 dimensions now answer to a sheet, a fit, a
test, a work row, a computed row's inputs, or the reference index.

### 12.4 The thirteenth checker

`reference-ownership` refuses a row that claims the reference index without naming a row, names a row
that does not exist, names a row that owns a different dimension, or whose index row has no sentence
saying what it is checked against. It also refuses the reverse: an index row that owns a dimension which
does not claim it.

| Break | Finding text |
|---|---|
| a reference-owned row with no row named | `d-v-001 :: owned by the reference index but names no row` |
| a row that owns another dimension | `dim-ratio-body :: names REF-d-v-001, which owns d-v-001` |
| a row that does not exist | `dim-ratio-bail :: names REF-does-not-exist, which is not in the reference index` |
| an index row whose dimension does not claim it | `REF-d-v-001 :: owns d-v-001, which does not claim the reference index` |

A second test reads `REFERENCE-INDEX.md` and fails if any of the twenty-four ids is missing from it, so
the document and the registry cannot drift apart.

### 12.5 Counts

| Count | Before | Now |
|---|---|---|
| Quotation packs | 0 | 4 |
| Suppliers recorded | 0 | 12 |
| Shops publishing a per-part rate | — | 0 |
| Verified price components | 3 | 3 |
| Dimensions with no owner | 24 | 0 |
| Reference index rows | 0 | 24 |
| Drawing checkers | 12 | 13 |

No price, lead time or supplier was invented. No measurement or test is claimed. Copper stays. The vest
stays prototype stage 1.

## 13. Can the 538 mm panel be made? Three routes, one decision, 2026-12-12

This section answers one question and then makes the package follow the answer: the front and back gel
panels of the vest, as drawn, are wider than any silicone mould envelope this package could find in
Australia. That is not a price finding. It is a finding about whether the garment can exist.

### 13.1 The real size, not the worn size

| Row | Value | Where it comes from |
|---|---|---|
| `d-v-flat-width` | **538 mm ±2** | Worn chest 980 mm (`d-v-101`) ÷ 2 panels = 490 mm, plus the 48 mm seam lap (`d-v-seam-width`) |
| `d-v-flat-height` | **330 mm ±5** | Centre-front length (`d-v-102`), no hem allowance: the hem is cast into the gel, not folded |

Both panels are the same size; `V-02` is the mirror. The worn figure (980 mm around the chest) is the
seam-line circumference, not a flat length, and using it as the mould size would have hidden the whole
problem behind two 48 mm laps.

### 13.2 Three routes, and what each publishes

| Route | Shop | Published envelope | Tooling basis | Rate basis | Against 538 × 330 |
|---|---|---|---|---|---|
| Cast in one large mould | Formero (AU) | ~300 × 300 × 150 mm | not published | not published | **fails**: 238 mm short on width, 30 mm on height |
| LSR injection moulding | Element Manufacturing (AU) | max mould 300 × 200 × 100 mm, 25 cm³ shot | not published | not published | **fails** on mould and on shot volume |
| Segmented, bonded in sections | Rema Tip Top Australia (presses), Sikasil (adhesive) | presses up to 1600 × 1000 mm; segment moulds as above | not published | bond data published, rate not | **passes** at 4 segments per panel |

The machine makers (Sodick GL30G2-LSR, King's Solution KL460-400, Jing-Day JD-LS200T, Matsuda 180 t,
TYM L6048-3RT) publish platens and tie-bar gaps of 440 to 780 mm, and it is tempting to read those as
part sizes. They are not: a platen closes a mould, and the shot volume (25 cm³ from the only supplier
that publishes one) is what limits a silicone part. The envelopes used above are the max-mould and
practical-part numbers the suppliers themselves publish. Nothing is invented; where a shop publishes
no tooling price or rate, the row says so.

### 13.3 The decision

**The panel is made in four segments, eight per garment.** Not because segments are easier to draw —
they are harder: eight parts, eight cavities, a bonding step, a new joint dimension, a new stack and a
new test. They are the route the published evidence supports, and the only one of the three that fits.

- Split: **2 columns × 2 rows** per panel, because 538 ÷ 300 = 2 and 330 ÷ 300 = 2.
- Each segment: `d-v-139` **281 × `d-v-140` 177 mm** flat, with `d-v-138` a **12 ±1 mm** lap on the
  joined edges. Segment width 269 + 12 = 281; segment height 165 + 12 = 177. Both inside 300 × 300,
  with 19 mm and 123 mm to spare.
- The splits sit at mid-width and mid-height of the panel, drawn on the front and rear sheets. They
  cross strands, so the joint is a lap over a web, not a butt over open holes; the lap is placed between
  node columns, never across a node pitch.
- Join: a 12 mm lap, Sikasil SG-20, 0.2 mm pressed bond line, cured under a flat plate. The lap is the
  same construction the side seam already uses, so the shop needs no new process, only a bigger jig.

### 13.4 The joint, in mass and in a stack

| Row | Value | Basis |
|---|---|---|
| `d-v-143` bonded area per garment | **44 832 mm²** | side seams 2 × 250 × 48 = 24 000; segment joints 2 × (330 + 538) × 12 = 20 832 |
| `d-v-141` bond line | 0.2 ±0.05 mm | design assumption, labelled one; no datasheet states a hand-laid lap thickness |
| `d-v-142` joint mass | **5.7 ±1.4 g** | 20 832 × 0.2 = 4 166 mm³ × 1.36 g/cm³ (Sikasil SG-20 published density) |
| `d-v-joint-required` | 2.9 mm | 7.76 N nominal × 10 % ÷ 0.36 N/mm weakest peel × 1.5 margin |
| `fit-v-joint` | **pass, 8.1 mm margin** | 12 ±1 mm drawn lap against a 2.9 mm requirement, band 8.1 to 10.1 |

The joint mass lands inside `V-31`, the one unknown mass line in the vest bill, whose ceiling is 30 g.
Segmentation spends 5.7 g of that ceiling on the joints and leaves 24.3 g for the side seams and node
seats. The total mass does not move — **903.90 g, 847.90 g worn** — because `V-31` is still `unknown`;
what changed is how much of its ceiling is now accounted for by calculation, and the row says so.

The bill does not gain a line. `V-31` is one 310 ml cartridge at A$14 and still is: the added lap
changes the area laid, not the quantity bought. `V-01` and `V-02` keep their A$210 and A$195 estimates;
`f-v-02` and `f-v-03` now describe a four-cavity mould per panel and a bonding step of 20 minutes per
garment, and the assembly step `a-v-01` is rewritten from "inspect and trim" to "trim the eight cast
segments and bond them into two panels", 6 → 26 minutes, with a lap check at 30 percent stretch.

### 13.5 The drawings

`vest-dimensioned-front` and `vest-elevation-rear` now draw the splits as dashed lines at mid-width and
mid-height, and carry the labels `4 SEGMENTS · 281 ±2 × 177 ±2` and `SEGMENT JOINT 12 ±1`. Both sheets
list `d-v-138`, `d-v-139`, `d-v-140` and `d-v-144` in their tables. The two sheets grew to 2000 × 1330
and 2000 × 1275 px because the table gained four rows; the other seven vest sheets and all eleven
pendant sheets are unchanged.

### 13.6 The fourteenth checker, and its proof

`panel-envelope` reads `spec.processEnvelope` — 300 × 300 mm, silicone compression moulding, sourced to
the Formero page — and every component that carries `flatMm`. A part that does not fit the envelope is
allowed only if its `segments` count reaches the grid it needs: `ceil(w/envW) × ceil(h/envH)`.

Proved by `tests/h1-40-checkers.test.ts` "H1.50 panel-envelope: a panel bigger than the mould, made in
one piece, fails":

1. `V-01` set to `segments: 1` at 538 × 330 → fails, naming `V-01`.
2. `V-02` set to `segments: 2` → fails: "it needs a 2 x 2 grid, 4 pieces". Two pieces of 269 × 330 would
   still be 330 mm tall, so the grid product is the honest test, not the larger of the two ratios.
3. The envelope stripped of its source → fails "the envelope has no source that can be read".
4. The real tree → silent.

The checker list is now fourteen, and the pendant is unaffected: it has no `processEnvelope` and no
`flatMm`, so the checker returns nothing for it.

### 13.7 What would change the decision

1. **A published Australian envelope at or above 538 × 330 mm.** A compression-moulding shop that states
   a max part of 550 mm or more, and states it on a page, turns this back into a one-piece cast. The
   platen sizes found (up to 600 × 600) are not enough on their own: no shop ties a platen to a max part.
2. **A chest that divides into under-300 mm panels.** A design change to 600 mm chest, or three panels
   around instead of two, would remove the split — at the cost of two more seams and a different look.
3. **A pull-down in flat width.** The 48 mm seam lap is the difference between 490 and 538. A butt seam
   with a bonded doubler would not save enough to reach 300 mm, so this alone cannot change it.
4. **A quote that says 538 mm can be done in a 300 mm tool** — for example a two-stage pour in one
   cavity. Nobody publishes that, so it is not assumed here.

### 13.8 Counts, after this turn

| | Before | After |
|---|---|---|
| Vest dimensions | 68 | **78** |
| Vest tolerance stacks | 5 | **6** |
| Vest test rows | 31 | **32** |
| Package checkers | 13 | **14** |
| Vest bill lines | 38 | 38 |
| Vest mass | 903.90 g | 903.90 g (joint mass inside the `V-31` ceiling) |
| Vest cost | A$1 180.70 | A$1 180.70 |
| Checklist rows | 83 | **90** |

No measurement and no test is claimed. `V-31`, `d-v-201`…`d-v-206`, `PN-25` and `dim-pad-proud` are
still unmeasured, `t-v-24`, `t-v-25`, `t-fit-pad` and the new `t-v-32` are still `not started`, and the
vest is still prototype stage 1.

## 14. The bill follows the design, 2026-12-12

PIECE 16 changed a panel from one casting to four. The drawing and the stack moved; the bill did not.
This section moves it, and leaves a checker behind so the next change cannot move one without the other.

### 14.1 What the bill now says about segments

One line per panel, kept, because a bonded panel is bought as one panel. What changed is that the line
now names what it covers:

| Line | `spec` | `pieces` | `cavities` | Note |
|---|---|---|---|---|
| `V-01` | "one panel in 4 cast segments bonded on 12 mm laps" | 4 | 4 | "eight castings per garment with V-02. The mass below is the bonded panel, 4 × 31.75 g" |
| `V-02` | same | 4 | 4 | "four mirrored cavities; shares the eight-cavity family with V-01" |

Eight castings per garment, named on both lines, not hidden behind the word "panel". Mass is unchanged
at **903.90 g** because each panel is still one bonded part of 127 g and 110 g; the split is in the
pieces, not in the grams. `panel-envelope` now fails a line whose `pieces` or `cavities` disagree with
the component's `segments`, so a "panel" that hides castings cannot pass.

**One correction to the brief.** The garment has **four lap joints, not eight**: a 2 × 2 grid makes one
vertical and one horizontal lap per panel, and the lap is counted once per line. Eight is the number of
**castings** per garment. The bonded area used in `d-v-143` (20 832 mm²) is 4 joints × 434 mm average
length × 12 mm. The tests below sample that geometry, and say four.

### 14.2 Tooling, before and after

| Row | What | Before | After | Basis |
|---|---|---|---|---|
| `tl-v-01` | Panel mould set | A$2 400 (2 cavities, one per panel) | **A$9 600 (8 cavities, four per panel)** | A$1 200 per cavity: this package's allowance, not a quote. No shop found publishes a cavity price |
| `tl-v-02` | Lap bonding jig and flat platen, 600 × 400 mm | A$0 (no lap existed) | **A$1 800** | allowance, not a quote; no shop publishes a jig price |

What the old figure assumed: one cavity per panel, A$1 200 a cavity, and no second operation. That
A$2 400 was **never stated on its own** — it sat inside the per-panel "casting, trimming and mould
amortisation" estimate and was only implied by the note "one mould set serves 5 000 casts". The tooling
rows now exist, so the assumption is visible and can be wrong in public rather than in private.

Per-unit effect: the amortisation component of each panel line is now A$1.92 (9 600 ÷ 5 000) where it
was A$0.48 (2 400 ÷ 5 000), and the panel line's parts sum is still A$210.00 and A$195.00 because the
rest of the earlier estimate was an unquoted process allowance. That allowance is now its own labelled
component: A$165.45 and A$151.93, "overhead, yield and packing, the balance of the earlier estimate".
Nothing was invented to make the total look better; the total did not move.

### 14.3 Labour, at a published rate

The bill carries **no assembly labour**, and that is now a recorded decision, not an omission.

| Field | Value |
|---|---|
| Rate | **A$33.85/h** |
| Basis | Published award minimum: Fair Work Pay Guide, Manufacturing and Associated Industries and Occupations Award **MA000010**, C12 casual, effective 1 July 2026, published 2026-07-28 |
| Assembly minutes | 277 min, summed from the 24 steps in code, not typed |
| Assembly cost | **A$156.27** at that rate |
| In `costAud` | No: the bill price is parts and process only |

Why excluded: a published award minimum is a floor, not a shop rate, and quoting it as a product cost
would understate what a builder charges. The number is stated so the effect of the design is visible:
the segment route moved `a-v-01` from 6 to 26 minutes, which is **+20 min = A$11.28** at this rate. The
panel lines now also carry 56 min each of casting, trimming and bonding at the same rate, A$31.59, where
the old line had one unnamed process figure.

### 14.4 Tests that now touch a joint

| Row | What it now does |
|---|---|
| `t-v-32` joint peel | Coupons from both panels, both joint directions; five coupons cover the four joints. 4 N per 25 mm, no gap at 30 % stretch. Proves `d-v-138` and `d-v-142` |
| `t-v-07` wash | One of the three samples is now **a jointed panel with two 12 mm laps**, and laps are checked every fifth cycle with nodes and seams. Proves `d-v-138` |
| `t-v-09` seam peel | Peels the side seam **and** a segment lap, both at 30 % stretch, and now proves `d-v-138` as well as `d-v-107` |
| `fit-v-joint` | The drawn lap against the joint load: 12 ±1 mm against 2.9 mm required, 8.1 mm margin |

No test is claimed as run. All four rows are `not started`.

### 14.5 The fifteenth checker

`change-propagation` compares every row to `spec/dimensionBaseline.ts`, the recorded value of all 125
dimensions at the last accepted change, and builds the dependency graph from the `inputs` field. If a
row moved and a row that cites it did not, it fails and names the dependent:

> `d-v-flat-width`: cites `d-v-seam-width`, which moved from 48 to 46, but this row still holds 538

It also fails a row that has no baseline value at all, so a new dimension cannot slip in unrecorded.

Proved in `tests/h1-40-checkers.test.ts`, "H1.51 change-propagation":
1. `d-v-seam-width` set to 46 alone → fails on `d-v-flat-width` and on `d-v-143`, which both cite it.
2. A new row with no baseline entry → fails "no baseline value".
3. Both real packages → silent.

### 14.6 Legibility, at two sizes

| View | Result |
|---|---|
| Both elevations at 2000 px | Joint labels and the lap callout read clearly: `4 SEGMENTS · 281 ±2 × 177 ±2`, `SEGMENT JOINT 12 ±1` |
| Both elevations at 390 px (phone width) | **Not legible.** 9 px type at 0.195 scale is 1.8 px. The sheet reads as a shape, not a drawing |

Fix: a new tenth vest sheet, `vest-detail-joint`, built on a 900 px canvas with 14 to 20 px type. At
390 px its title, "ONE PANEL, FOUR SEGMENTS", `LAP 12 mm ±1`, `0.2 ±0.05 mm bond line`, `PANEL FLAT 538
±2 × 330 ±5` and its five fact lines are all readable. The elevations keep their 9 px callouts, which is
right for a drawing; the phone view has a sheet made for it.

### 14.7 Counts, after this turn

| | Before | After |
|---|---|---|
| Vest sheets | 9 | **10** |
| Package checkers | 14 | **15** |
| Bill lines | 38 | 38 |
| Priced tools | 0 | **2** |
| Labour basis rows | 0 | **1** |
| Vest mass | 903.90 g | 903.90 g |
| Vest cost, parts and process | A$1 180.70 | A$1 180.70 |
| Assembly labour, excluded by decision | none stated | **A$156.27** at A$33.85/h |
| Test rows | 32 | 32 |

`V-31` is still unmeasured, the vest is still prototype stage 1, and copper is unchanged. No measurement
and no test is claimed.

## 15. No plugs, and a phone rule, 2026-12-12

Section 14 held A$210.00 and A$195.00 still, and filled the gap with an "unquoted process allowance" of
A$165.45 and A$151.93. That is a plug: the total was fixed first and the residual invented to fit it.
This section reverses it. Every total is now the sum of its own components.

### 15.1 The two lines, component by component

| Line | Component | A$ | Basis | How the number is made |
|---|---|---|---|---|
| `V-01` | Platinum-cure silicone, 35 Shore A | 11.04 | verified | 127 g at A$86.90/kg (Dalchem kit, read 2026-12-12) |
| | Casting, trimming, bonding labour | 31.59 | estimate | 30 + 6 + 20 = 56 min; 56 ÷ 60 × A$33.85 |
| | Tool amortisation | 1.92 | estimate | A$9 600 ÷ 5 000 panels |
| | **Total** | **44.55** | | 11.04 + 31.59 + 1.92 |
| `V-02` | Platinum-cure silicone, 35 Shore A | 9.56 | verified | 110 g at A$86.90/kg |
| | Casting, trimming, bonding labour | 31.59 | estimate | same 56 min |
| | Tool amortisation | 1.92 | estimate | A$9 600 ÷ 5 000 |
| | **Total** | **43.07** | | 9.56 + 31.59 + 1.92 |

The other 36 vest lines carry no components: each is one `estimate` with no parts shown, so there is
nothing to sum and nothing to plug. They are labelled unquoted, and they stay.

### 15.2 The vest price, old and new

| | Old | New | Change |
|---|---|---|---|
| `V-01` | A$210.00 | **A$44.55** | −165.45 |
| `V-02` | A$195.00 | **A$43.07** | −151.93 |
| Vest total, parts and line process | A$1 180.70 | **A$863.32** | **−A$317.38** |

The fall is exactly the two plugs. Nothing else moved: mass is 903.90 g, the bill is 38 lines, and the
two verified silicone components are the same numbers read at the same supplier.

Pendant: A$135.79 → **A$135.82**, +A$0.03. `PN-01`'s "Machining, one-off, 10 days, A$12.95" had no
arithmetic either, so it is now 23 min at the published casual minimum: 23 ÷ 60 × 33.85 = A$12.98, and
the line is 5.05 + 12.98 = A$18.03.

### 15.3 The three price figures

| Figure | A$ | Arithmetic |
|---|---|---|
| A. Parts and line process | **863.32** | sum of the 38 bill lines; includes each panel's 56 min of casting labour and its tool share |
| B. Parts plus assembly labour | **1 019.59** | 863.32 + 156.27 (277 min at A$33.85/h) |
| C. Parts plus assembly plus tooling, one garment | **12 419.59** | 1 019.59 + 11 400 (A$9 600 mould set + A$1 800 lap jig) |

What the customer price includes, stated plainly: A is the bill, B adds the hands that build the
garment, C adds the tools bought once. The package now states all three, and `costAud` is A, computed as
a sum in code rather than typed.

### 15.4 Tooling, both ways

| Run | Tooling per garment | Price per garment with tooling (B + tooling ÷ run) |
|---|---|---|
| 1 | **A$11 400.00** | **A$12 419.59** |
| 10 | **A$1 140.00** | **A$2 159.59** |
| 50 | **A$228.00** | **A$1 247.59** |

The A$11 400 is one-off: an eight-cavity mould set (A$9 600, four cavities per panel) and the lap jig
with its flat platen (A$1 800). Both are this package's per-cavity allowance, not quotes. Kept whole for
a run of one, spread over the run after that. Neither is amortised into the bill line beyond the
A$1.92 tool share, which is the mould over 5 000 panels.

### 15.5 Two new checkers

**`line-total` (sixteenth).** Recomputes every line from its components, and the package total from the
bill. Fails when a total is not the sum, when a `verified` component names no source, or when an
`estimate` component has no arithmetic — a component with no arithmetic is a plug. Proof, `H1.52`:
1. Restore A$210.00 with the A$165.45 "Unquoted process allowance": fails, "is an estimate with no
   arithmetic, so it is a plug".
2. Set `V-01` to A$260.00 with its three real components: fails, "states A$260.00 but its components sum
   to A$44.55".
3. `costAud` at the old A$1 180.70: fails, "bill lines sum to A$863.32 but costAud states A$1180.70".
4. Both real packages: silent.

**`phone-legibility` (seventeenth).** Every sheet declares the smallest type used for a key label and
its canvas width. The checker computes the rendered size at 390 px and requires at least 9 px, or a read
card. Proof: strip `readCard` from the vest sheets and every one fails with its rendered size in the
message; the real lists are silent.

### 15.6 Phone legibility, sheet by sheet

| Sheet | Canvas px | Key text px | At 390 px | Verdict |
|---|---|---|---|---|
| `vest-dimensioned-front` | 1240 | 9 | 2.83 | read card |
| `vest-elevation-rear` | 1240 | 9 | 2.83 | read card |
| `vest-elevation-side` | 1240 | 9 | 2.83 | read card |
| `vest-section-gel` | 1240 | 9 | 2.83 | read card |
| `vest-detail-electrode` | 1240 | 9 | 2.83 | read card |
| `vest-detail-connector` | 1240 | 9 | 2.83 | read card |
| `vest-exploded` | 1240 | 9 | 2.83 | read card |
| `vest-wiring` | 1240 | 9 | 2.83 | read card |
| `vest-assembly` | 1240 | 9 | 2.83 | read card |
| `vest-detail-joint` | 800 | 21 | 10.24 | **passes** |
| `pendant-elevation-front` | 1240 | 9 | 2.83 | read card |
| `pendant-elevation-side` | 1240 | 9 | 2.83 | read card |
| `pendant-elevation-rear` | 1240 | 9 | 2.83 | read card |
| `pendant-section-band` | 1240 | 9 | 2.83 | read card |
| `pendant-section-cavity` | 1240 | 9 | 2.83 | read card |
| `pendant-detail-point` | 1240 | 9 | 2.83 | read card |
| `pendant-detail-bail` | 1240 | 9 | 2.83 | read card |
| `pendant-detail-button` | 1240 | 9 | 2.83 | read card |
| `pendant-exploded` | 1240 | 9 | 2.83 | read card |
| `pendant-wiring` | 1240 | 9 | 2.83 | read card |
| `pendant-assembly` | 1240 | 9 | 2.83 | read card |

Twenty read cards, one per failing sheet, generated by `scripts/h1-38/render-readcards.mts`: 800 px
canvas, title 34 px, every other line 20 or 21 px, so the smallest text is 9.75 px at 390 px. Each card
names its full sheet. A test reads every card and fails if any drops below 20 px. The galleries now show
each card beside its sheet.

### 15.7 Counts, after this turn

| | Before | After |
|---|---|---|
| Package checkers | 15 | **17** |
| Read cards | 0 | **20** |
| Vest cost, parts and line process | A$1 180.70 (with two plugs) | **A$863.32** |
| Pendant cost | A$135.79 | **A$135.82** |
| Vest mass | 903.90 g | 903.90 g |
| Checklist rows | 97 | **105** |

`V-31` is still unmeasured, the vest is still prototype stage 1, copper is unchanged. No measurement and
no test is claimed.
## 16. Every line gets a basis, 2026-12-12

Section 15 left 36 vest lines and 33 pendant lines as one estimate each, with no parts and nothing to
sum. That is the same disease as the plug, one step earlier: a number with no basis. This section gives
every line one of three states, and only three.

### 16.1 The three states

| State | What it means | In the priced total |
|---|---|---|
| `verified` | A real listing, with the page, the part number and the date it was read | Yes |
| `estimate` | A sum of material and process time at the stated rate | Yes |
| `unquoted` | No supplier price is held. The line carries no money | **No** |

### 16.2 The four figures

| Figure | Vest | Pendant |
|---|---|---|
| Priced and verified | **A$84.11** (5 lines) | **A$0.00** (0 lines) |
| Priced but estimated | **A$97.82** (4 lines) | **A$18.03** (1 line) |
| Priced total, verified + estimated | **A$181.93** | **A$18.03** |
| Unquoted | **29 lines, A$0.00** | **33 lines, A$0.00** |
| Assembly labour, stated separately | A$156.27 (277 min at A$33.85/h) | not stated |
| Tooling, stated separately | A$11 400 (A$9 600 mould set + A$1 800 lap jig) | not stated |

The vest price falls from A$863.32 to **A$181.93**, and the pendant from A$135.82 to **A$18.03**. The
fall is not a saving. It is 62 lines that were carrying a guessed number and now carry none.

### 16.3 Every line, what it became, and the change

Old and new are per garment, quantity included. A negative change means the guessed figure left the
priced total; it is not a price cut.

| Line | What it is | Became | Old A$ | New A$ | Change | Source |
|---|---|---|---|---|---|---|
## vest: verified 84.11 (5 lines), estimated 97.82 (4), priced 181.93, unquoted 29 lines, unquoted money 0
| `V-01` | Front gel web panel | estimate | 44.55 | 44.55 | +0.00 | Dalchem (Australia), Silastomer P35 addition-cure silicone,  |
| `V-02` | Back gel web panel | estimate | 43.07 | 43.07 | +0.00 | Dalchem (Australia), Silastomer P35 addition-cure silicone,  |
| `V-03` | Strand junction doubler | unquoted | 3.20 | 0.00 | -3.20 |  |
| `V-04` | Biofeedback node puck | unquoted | 6.50 | 0.00 | -6.50 |  |
| `V-05` | Electrode dome pair | unquoted | 2.10 | 0.00 | -2.10 |  |
| `V-06` | Node PCB | unquoted | 4.80 | 0.00 | -4.80 |  |
| `V-07` | Node flex tail | unquoted | 1.40 | 0.00 | -1.40 |  |
| `V-08` | Conductive knit bus | unquoted | 34.00 | 0.00 | -34.00 |  |
| `V-09` | Core module housing | unquoted | 22.00 | 0.00 | -22.00 |  |
| `V-10` | Core PCB | unquoted | 68.00 | 0.00 | -68.00 |  |
| `V-11` | Lithium-polymer cell | verified | 46.00 | 10.95 | -35.05 | Ecocell, SKU LIP2-200, code LIPO-2200-604560, A$10.95 inc GS |
| `V-12` | Core strap | unquoted | 9.00 | 0.00 | -9.00 |  |
| `V-13` | Dock recess insert | unquoted | 12.00 | 0.00 | -12.00 |  |
| `V-14` | Pogo pin block | unquoted | 7.50 | 0.00 | -7.50 |  |
| `V-15` | Haptic actuator | unquoted | 11.00 | 0.00 | -11.00 |  |
| `V-16` | LED zone strip | verified | 4.60 | 37.80 | +33.20 | Core Electronics, SKU CE04853, 5 m WS2812B 30 per metre whit |
| `V-17` | Side buckle | verified | 8.50 | 2.00 | -6.50 | Cams Cords, Webbing Side Release Buckle Black 20 mm, A$1.00  |
| `V-18` | Closure webbing | verified | 1.90 | 1.36 | -0.54 | Vardhman Threads, Polyester Light Duty Ribbed Webbing Black  |
| `V-19` | Closure anchor plate | unquoted | 2.40 | 0.00 | -2.40 |  |
| `V-20` | Hem and neckline binder | unquoted | 6.00 | 0.00 | -6.00 |  |
| `V-21` | Armhole binder | unquoted | 3.50 | 0.00 | -3.50 |  |
| `V-22` | Skin-contact liner patch | unquoted | 1.10 | 0.00 | -1.10 |  |
| `V-23` | Knit carrier panel | unquoted | 24.00 | 0.00 | -24.00 |  |
| `V-24` | Silicone overmould | estimate | 96.00 | 7.47 | -88.53 | Dalchem (Australia), Silastomer P35 addition-cure silicone,  |
| `V-25` | Cable channel tube | estimate | 5.00 | 2.73 | -2.27 | Dalchem (Australia), Silastomer P35 addition-cure silicone,  |
| `V-26` | Charge port plug | unquoted | 2.50 | 0.00 | -2.50 |  |
| `V-27` | Magnetic charger puck | unquoted | 18.00 | 0.00 | -18.00 |  |
| `V-28` | Strap slider | unquoted | 3.00 | 0.00 | -3.00 |  |
| `V-29` | Logo plate | unquoted | 4.50 | 0.00 | -4.50 |  |
| `V-30` | PTFE thread | unquoted | 6.00 | 0.00 | -6.00 |  |
| `V-31` | Medical silicone adhesive | verified | 14.00 | 32.00 | +18.00 | Sydney Tools, Sika 535464 300 ml Sikasil SG20 glazing adhesi |
| `V-32` | Conformal coating | unquoted | 8.00 | 0.00 | -8.00 |  |
| `V-33` | Thermal pad | unquoted | 2.20 | 0.00 | -2.20 |  |
| `V-34` | Antenna flex | unquoted | 6.80 | 0.00 | -6.80 |  |
| `V-35` | Protection and monitoring IC | unquoted | 3.40 | 0.00 | -3.40 |  |
| `V-36` | Washing plug set | unquoted | 5.50 | 0.00 | -5.50 |  |
| `V-37` | Size and care label | unquoted | 0.80 | 0.00 | -0.80 |  |
| `V-38` | Packaging set | unquoted | 5.50 | 0.00 | -5.50 |  |
## pendant: verified 0 (0 lines), estimated 18.03 (1), priced 18.03, unquoted 33 lines, unquoted money 0
| `PN-01` | Frame, teardrop | estimate | 18.03 | 18.03 | +0.00 | materialpricebook.com, C110 copper plate 3/16 in, US$10.85/l |
| `PN-02` | Inset glass | unquoted | 6.50 | 0.00 | -6.50 |  |
| `PN-03` | Light guide | unquoted | 2.20 | 0.00 | -2.20 |  |
| `PN-04` | LED array | unquoted | 3.40 | 0.00 | -3.40 |  |
| `PN-05` | Main PCB | unquoted | 5.80 | 0.00 | -5.80 |  |
| `PN-06` | Radio module | unquoted | 9.60 | 0.00 | -9.60 |  |
| `PN-07` | Biopotential front end | unquoted | 28.00 | 0.00 | -28.00 |  |
| `PN-08` | Reference crystal | unquoted | 0.45 | 0.00 | -0.45 |  |
| `PN-09` | Passive set | unquoted | 1.80 | 0.00 | -1.80 |  |
| `PN-10` | Low-noise regulator | unquoted | 1.10 | 0.00 | -1.10 |  |
| `PN-11` | Pouch cell | unquoted | 6.20 | 0.00 | -6.20 |  |
| `PN-12` | Fuel gauge | unquoted | 2.40 | 0.00 | -2.40 |  |
| `PN-13` | Charger | unquoted | 1.30 | 0.00 | -1.30 |  |
| `PN-14` | USB-C receptacle | unquoted | 2.10 | 0.00 | -2.10 |  |
| `PN-15` | Skin contact pads | unquoted | 0.35 | 0.00 | -0.35 |  |
| `PN-16` | Gasket | unquoted | 1.20 | 0.00 | -1.20 |  |
| `PN-17` | Back plate | unquoted | 7.40 | 0.00 | -7.40 |  |
| `PN-18` | Micro-controller module | unquoted | 9.20 | 0.00 | -9.20 |  |
| `PN-19` | Module fasteners | unquoted | 0.18 | 0.00 | -0.18 |  |
| `PN-20` | Bail | unquoted | 1.60 | 0.00 | -1.60 |  |
| `PN-21` | Jumper ring | unquoted | 0.55 | 0.00 | -0.55 |  |
| `PN-22` | Eyelet | unquoted | 0.40 | 0.00 | -0.40 |  |
| `PN-23` | Chain | unquoted | 11.50 | 0.00 | -11.50 |  |
| `PN-24` | Sensor pad | unquoted | 3.10 | 0.00 | -3.10 |  |
| `PN-25` | Structural adhesive | unquoted | 1.40 | 0.00 | -1.40 |  |
| `PN-26` | Conformal coating | unquoted | 1.10 | 0.00 | -1.10 |  |
| `PN-27` | Frame screws | unquoted | 0.15 | 0.00 | -0.15 |  |
| `PN-28` | Thread inserts | unquoted | 0.22 | 0.00 | -0.22 |  |
| `PN-29` | Thermal and cushion pad | unquoted | 0.35 | 0.00 | -0.35 |  |
| `PN-30` | Chip antenna | unquoted | 0.90 | 0.00 | -0.90 |  |
| `PN-31` | Battery protection board | unquoted | 0.75 | 0.00 | -0.75 |  |
| `PN-32` | Port O-ring | unquoted | 0.30 | 0.00 | -0.30 |  |
| `PN-34` | Module button | unquoted | 1.20 | 0.00 | -1.20 |  |
| `PN-33` | Packaging set | unquoted | 2.40 | 0.00 | -2.40 |  |

### 16.4 The five verified listings

| Line | Listing | Price | Read |
|---|---|---|---|
| `V-11` | Ecocell LIP2-200, LiPo 2200 mAh 3.7 V, JST-PH | A$10.95 inc GST | 2026-12-12 |
| `V-16` | Core Electronics CE04853, WS2812B 5 m, 30 per metre | A$31.50 inc GST, A$6.30/m | 2026-12-12 |
| `V-17` | Cams Cords 20 mm webbing side-release buckle | A$1.00 each | 2026-12-12 |
| `V-18` | Vardhman 20 mm polyester webbing, 10 m | A$15.60, A$1.56/m | 2026-12-12 |
| `V-31` | Sydney Tools Sika 535464, Sikasil SG-20 300 ml | A$32.00 | 2026-12-12 |

Two of these moved a price up: the adhesive was A$14.00 as an estimate and is A$32.00 as a listing, and
the LED strip was A$18.00 as an estimate and is A$37.80 for six metres. A real price is allowed to be
worse than the guess.

### 16.5 What is unquoted, and what a quote must cover

29 vest lines and 33 pendant lines. They are the custom and assembled parts: pucks, housings, PCBs,
flexes, domes, knit, binder, pogo block, actuator, charger, packaging, and every pendant electronic
module. Each line now says "Unquoted: ..." and carries A$0.00.

A quote for each must state: the part number or drawing revision, the quantity, the material and grade,
the process, the tolerance, the finish, the inspection, the lead time and the tooling separately. The
four RFQ packs in `evidence/rfq/` already carry those fields.

### 16.6 The eighteenth checker

`line-basis` fails when:
1. a line has no components and is not marked `unquoted`;
2. an `unquoted` line carries money;
3. a `verified` line has a component that is not verified or names no source;
4. the priced total is not the sum of the verified and estimated lines.

Proof, `H1.53`: an unquoted line is dressed as `verified` with A$50.00 → fails "has no components and is
marked verified", and the priced total no longer matches `costAud`. An unquoted line given A$25.00 →
fails "is unquoted but carries A$25.00". Both real packages are silent.

### 16.7 Counts, after this turn

| | Before | After |
|---|---|---|
| Package checkers | 17 | **18** |
| Vest verified lines | 0 | **5** |
| Vest unquoted lines | 0 | **29** |
| Vest priced total | A$863.32 | **A$181.93** |
| Pendant priced total | A$135.82 | **A$18.03** |
| Vest mass | 903.90 g | 903.90 g |

`V-31` is still unmeasured, the vest is still prototype stage 1, copper is unchanged. No measurement and
no test is claimed.

## 17. The catalogue parts get real prices, 2026-12-12

Section 16 left 62 lines unquoted. Most of them were not custom work at all: they were
catalogue parts that had never been looked up. This section sorts every line into one of two
piles, prices the catalogue pile against real listings, and leaves the custom pile unquoted
with a reason.

### 17.1 The two piles

| Pile | Vest | Pendant | Total |
|---|---|---|---|
| Catalogue: buyable today from a listed product | 24 | 30 | **54** |
| Custom: only a shop can price it | 14 | 4 | **18** |
| Total | 38 | 34 | **72** |

A catalogue line must be verified, or say in its own row why no listing becomes a per-garment
price. A custom line stays unquoted and says what the quote must state.

### 17.2 The 45 lines that now rest on a real listing

Every price below was read on 2026-12-12, in AUD including GST unless the listing quotes ex
GST, in which case the 10% is added and shown in the arithmetic. The value column is per
garment, quantity included.

| Line | What it is | Listing | Supplier | A$ |
|---|---|---|---|---|
| `V-08` | Conductive knit bus | Knit conductive fabric, silver, 20 cm square | Pakronics, SKU ADA1167 | 20.01 |
| `V-11` | Lithium-polymer cell | LiPo cell 2200 mAh 3.7 V, protected, JST-PH | Ecocell, SKU LIP2-200 | 10.95 |
| `V-12` | Core strap | Polyester webbing, 20 mm, 1 m | Leffler, product code WEBNYLBLA20 | 1.98 |
| `V-14` | Pogo pin block | Pogo pin header, 2 x 3, 2.54 mm | Core Electronics, SKU ADA5382 | 3.35 |
| `V-15` | Haptic actuator | Shaftless vibration motor, 10 x 3.4 mm | Core Electronics, SKU POLOLU-1636 | 46.00 |
| `V-16` | LED zone strip | WS2812B strip, 1 m cut from a 5 m roll | Core Electronics, SKU CE04853 | 37.80 |
| `V-17` | Side buckle | 20 mm webbing side-release buckle | Cams Cords, Webbing Side Release Buckle Black 20 mm | 2.00 |
| `V-18` | Closure webbing | 20 mm polyester webbing, 220 mm | Vardhman Threads, Polyester Light Duty Ribbed Webbing Black 20 mm x 10 m | 1.36 |
| `V-23` | Knit carrier panel | Polyester-elastane jersey, 0.66 m | Spotlight, product code BP80616930 | 12.54 |
| `V-26` | Charge port plug | Silicone USB-C dust insert | Core Electronics, SKU ADA4993 | 0.35 |
| `V-27` | Magnetic charger puck | Magnetic pogo charging cable, 1 m | Dick Smith (sold by Noco AU), SKU NCO-WT-POGO | 16.45 |
| `V-28` | Strap slider | Tri-glide, 20 mm, plastic | Cams Cords, Tri-Glide Black 20 mm | 0.55 |
| `V-30` | PTFE thread | PTFE thread seal tape, 12 mm x 10 m | Swift Supplies, SKU SWM000547B01V0001 | 1.25 |
| `V-31` | Medical silicone adhesive | Sikasil SG-20, 300 ml cartridge | Sydney Tools, Sika 535464 300 ml Sikasil SG20 glazing adhesive | 32.00 |
| `V-32` | Conformal coating | MG 419D acrylic conformal coating, 55 ml | Core Electronics, SKU CE05761 | 30.65 |
| `V-33` | Thermal pad | Thermal gap pad, 20 x 20 x 1 mm | element14 Australia, order code 3518623 | 0.50 |
| `V-34` | Antenna flex | 2.4 GHz flex antenna, U.FL, 100 mm | Core Electronics, SKU ADA2308 | 4.60 |
| `V-35` | Protection and monitoring IC | 1S Li-ion protection board, 3 A | Zaitronics, SKU Z0117 | 2.90 |
| `V-36` | Washing plug set | Silicone stopper, medium, 10-pack | Westlab Australia, code 663-394 | 17.12 |
| `V-37` | Size and care label | Woven satin size label, 10-pack | Wattle Hill Fabrics, SKU 9447 | 0.55 |
| `V-38` | Packaging set | Kraft mailer satchel, small | Neon Packaging, SKU NE000493-F | 1.20 |
| `PN-04` | LED array | WS2812B strip, 0.2 m (6 LEDs) | Core Electronics, SKU CE04853 | 1.26 |
| `PN-06` | Radio module | nRF52832 BLE module, MDBT42Q-512KV2 | Core Electronics, SKU ADA4077 | 19.05 |
| `PN-08` | Reference crystal | Crystal, 24 MHz, 3225 | Digi-Key Australia, Epson TSX-3225 24.0000MF15X-AC3 | 1.41 |
| `PN-09` | Passive set | 0603 resistor and capacitor set, 40 pieces | Core Electronics, SKU ADA442 | 0.95 |
| `PN-11` | Pouch cell | LiPo pouch cell, 120 mAh, 3.7 V, protected | Core Electronics, SKU CE04374 | 5.65 |
| `PN-13` | Charger | MCP73831 charger IC, SOT-23-5 | Digi-Key Australia, MCP73831T-2ACI/OT | 1.22 |
| `PN-15` | Skin contact pads | ECG sensor pad, 12-pack | Jaycar, catalogue XC3785 | 3.85 |
| `PN-16` | Gasket | Silicone O-ring, 16 x 2 mm (20 mm OD) | Totally Seals, 16 mm x 2 mm silicone O-rings | 1.00 |
| `PN-18` | Micro-controller module | ESP32-C3-MINI-1 module, 4 MB | Core Electronics, SKU DFR0809 | 8.31 |
| `PN-19` | Module fasteners | M2 x 5 mm A2 pan head screw | Bolts Nuts Screws, SKU 304PMTM2x5 | 1.80 |
| `PN-21` | Jumper ring | Stainless split ring, 5.8 mm | Bunnings, I/N 0769739 | 0.60 |
| `PN-22` | Eyelet | Brass screw eye, 4 mm | Bunnings, I/N 0046420 | 0.12 |
| `PN-23` | Chain | Stainless ball chain, 2.3 mm, 1 m | Chain.com.au, ball chain stainless steel 2.3 mm by the metre | 7.38 |
| `PN-24` | Sensor pad | Biometric sensor pad, 10-pack | Core Electronics, SKU SEN-12969 | 1.67 |
| `PN-25` | Structural adhesive | Loctite EA 9235 two-part epoxy, 25 ml | RBW Industrial Supplies, SKU EA 9235-025ML/LOCTITE | 18.95 |
| `PN-26` | Conformal coating | MG 419D acrylic conformal coating, 55 ml | Core Electronics, SKU CE05761 | 30.65 |
| `PN-27` | Frame screws | M2 x 5 mm A2 pan head screw | Bolts Nuts Screws, SKU 304PMTM2x5 | 3.60 |
| `PN-28` | Thread inserts | M2 brass heat-set insert | 3D Printer Gear, SKU 64439 | 2.12 |
| `PN-29` | Thermal and cushion pad | Thermal gap pad, 20 x 20 x 1 mm | element14 Australia, order code 3518623 | 0.50 |
| `PN-30` | Chip antenna | 2.4 GHz chip antenna, 2450AT18A100 | Digi-Key Australia, Johanson 2450AT18A0100001E | 0.84 |
| `PN-31` | Battery protection board | 1S Li-ion protection board, 3 A | Zaitronics, SKU Z0117 | 2.90 |
| `PN-32` | Port O-ring | Silicone O-ring, 8 x 2 mm (12 mm OD) | Totally Seals, 8 mm x 2 mm silicone O-rings | 1.00 |
| `PN-34` | Module button | Tactile switch, 3.4 x 3.4 mm SMD | Digi-Key Australia, Same Sky TS21-34-035-BK-160-SMT-TR | 0.34 |
| `PN-33` | Packaging set | Kraft mailer satchel, small | Neon Packaging, SKU NE000493-F | 1.20 |

### 17.3 The 22 lines that stay unquoted

13 are custom work: cast segments, moulded pucks and housings, PCBs, flexes, the milled frame,
bail and back plate, the overmould, the dock insert, the anchor plate, the logo plate. Each says
what the quote must state.

9 are catalogue parts where no listing becomes a price:

| Line | Why it is unquoted |
|---|---|
| `V-20` | The drawing does not state the binder length. The tape is A$2.50/m at my sewing supplies, read 2026-12-12 |
| `V-21` | The drawing does not state the armhole binder length. Same tape, same price |
| `V-22` | The patch size is not stated, so the number of patches from one sheet is unknown. A 10 x 10 cm skin-safe sheet is A$28.09 at MacMed |
| `PN-02` | No Australian listing for a 30 mm mineral glass lens. Australian Jewellers Supplies prices by watch calibre and needs a phone call |
| `PN-03` | No Australian listing for 3 mm clear acrylic rod. Core, Jaycar and Altronics sell 3 mm sheet only |
| `PN-07` | No AUD price for the ADS1292. Digi-Key AU and Mouser AU list it but show no AUD figure; element14 AU does not stock it |
| `PN-10` | No AUD price for a low-noise 3.3 V SOT-23 regulator. Digi-Key AU is out of stock; Mouser AU shows USD only |
| `PN-12` | No AUD price for the MAX17048. element14 AU lists it but shows no AUD figure |
| `PN-14` | No AUD price for the USB4110-GF-A USB-C receptacle. element14 AU and Digi-Key AU list it but show no AUD figure |

### 17.4 The shocks: 26 lines more than double or less than half the guess

| Line | What it is | Old guess | Real price | Ratio |
|---|---|---|---|---|
| `V-11` | Lithium-polymer cell | 46.00 | 10.95 | 0.24x |
| `V-12` | Core strap | 9.00 | 1.98 | 0.22x |
| `V-14` | Pogo pin block | 7.50 | 3.35 | 0.45x |
| `V-15` | Haptic actuator | 11.00 | 46.00 | 4.18x |
| `V-16` | LED zone strip | 4.60 | 37.80 | 8.22x |
| `V-17` | Side buckle | 8.50 | 2.00 | 0.24x |
| `V-26` | Charge port plug | 2.50 | 0.35 | 0.14x |
| `V-28` | Strap slider | 3.00 | 0.55 | 0.18x |
| `V-30` | PTFE thread | 6.00 | 1.25 | 0.21x |
| `V-31` | Medical silicone adhesive | 14.00 | 32.00 | 2.29x |
| `V-32` | Conformal coating | 8.00 | 30.65 | 3.83x |
| `V-33` | Thermal pad | 2.20 | 0.50 | 0.23x |
| `V-36` | Washing plug set | 5.50 | 17.12 | 3.11x |
| `V-38` | Packaging set | 5.50 | 1.20 | 0.22x |
| `PN-04` | LED array | 3.40 | 1.26 | 0.37x |
| `PN-08` | Reference crystal | 0.45 | 1.41 | 3.13x |
| `PN-15` | Skin contact pads | 0.35 | 3.85 | 11.00x |
| `PN-19` | Module fasteners | 0.18 | 1.80 | 10.00x |
| `PN-22` | Eyelet | 0.40 | 0.12 | 0.30x |
| `PN-25` | Structural adhesive | 1.40 | 18.95 | 13.54x |
| `PN-26` | Conformal coating | 1.10 | 30.65 | 27.86x |
| `PN-27` | Frame screws | 0.15 | 3.60 | 24.00x |
| `PN-28` | Thread inserts | 0.22 | 2.12 | 9.64x |
| `PN-31` | Battery protection board | 0.75 | 2.90 | 3.87x |
| `PN-32` | Port O-ring | 0.30 | 1.00 | 3.33x |
| `PN-34` | Module button | 1.20 | 0.34 | 0.28x |

The worst are the small parts. A screw guessed at A$0.15 is A$0.90 each, six times the guess,
and four of them are A$3.60. A tube of conformal coating guessed at A$1.10 is a A$30.65 bottle.
The guesses were not close; they were not even the right order.

### 17.5 The four figures, before and after

| Figure | Vest before | Vest after | Pendant before | Pendant after |
|---|---|---|---|---|
| Priced and verified | A$84.11 (5 lines) | **A$244.11 (21 lines)** | A$0.00 (0) | **A$116.37 (24 lines)** |
| Priced but estimated | A$97.82 (4) | A$97.82 (4) | A$18.03 (1) | A$18.03 (1) |
| Priced total | A$181.93 | **A$341.93** | A$18.03 | **A$134.40** |
| Unquoted | 29 lines | **13 lines** | 33 lines | **9 lines** |

The vest price rises because 16 real listings replaced 16 guesses, and two of them are large:
four vibration motors at A$46.00 and a A$30.65 coating bottle. The pendant price rises from
A$18.03 to A$134.40 because 24 lines that carried nothing now carry a listing.

### 17.6 The nineteenth checker

`catalogue-basis` fails when a line marked `catalogue` is neither verified nor carries a reason
of at least 40 characters in its own row, and when a verified catalogue line has a component
with no source or no date.

Proof, `H1.54`: `V-14` is reverted to `unquoted` with its price removed and its note cut to
"Pogo pin block." → fails "is a catalogue part with no listing and no reason". A custom line is
relabelled `catalogue` with no reason → fails. Both real packages are silent.

### 17.7 The price read card

`evidence/gallery/price-position-read.png`, 2000 x 2345 px, generated from the packages by
`scripts/h1-38/render-price-card.mts`. It states the four figures for both products, the pile
counts, and the rule. It is built from `priceFigures()`, so it cannot drift from the bill.

`V-31` is still unmeasured, the vest is still prototype stage 1, copper is unchanged. No
measurement and no test is claimed.

## 18. Where the money is, 2026-12-12

Section 17 gave every line a price. This section uses the prices to make a decision: rank the
lines, look for a cheaper real part for each of the top ten, and build two variants from the same
parts list.

### 18.1 The top ten by value

Priced total for the pair: A$476.33 (vest A$341.93, pendant A$134.40).

| Rank | Line | What it is | A$ | Share of the pair |
|---|---|---|---|---|
| 1 | `V-15` | Haptic actuator, 4 off | 46.00 | 9.66 % |
| 2 | `V-01` | Front gel web panel | 44.55 | 9.35 % |
| 3 | `V-02` | Back gel web panel | 43.07 | 9.04 % |
| 4 | `V-16` | LED zone strip, 6 m | 37.80 | 7.94 % |
| 5 | `V-31` | Medical silicone adhesive | 32.00 | 6.72 % |
| 6 | `V-32` | Conformal coating, vest | 30.65 | 6.43 % |
| 7 | `PN-26` | Conformal coating, pendant | 30.65 | 6.43 % |
| 8 | `V-08` | Conductive knit bus | 20.01 | 4.20 % |
| 9 | `PN-06` | Radio module | 19.05 | 4.00 % |
| 10 | `PN-25` | Structural adhesive | 18.95 | 3.98 % |

The top ten are A$322.73, 67.8 % of the pair. Seven of the ten are parts under A$50 each; the
money is spread, not concentrated in one casting.

### 18.2 What a cheaper part would cost, line by line

| Line | Cheaper part, listed and dated | A$ | Trade |
|---|---|---|---|
| `V-15` | Core Electronics FIT0774 mini vibration motor, 10 x 2.7 mm, A$1.76 inc GST, read 2026-12-12 | 1.76 | ERM, not a linear resonant actuator: audible buzz, 72 h stated life at 3.7 V, 50 mA coil, 0.7 mm thinner. The silent-tap claim fails. **Taken.** |
| `V-01` | None found. The line is silicone plus casting time; a 30 Shore A kit is cheaper per kg but changes the hardness the gel web is designed around | 44.55 | Hardness change moves the strand stiffness and the drape. **Kept.** |
| `V-02` | Same as `V-01` | 43.07 | Same. **Kept.** |
| `V-16` | None found. A 12 V strip is cheaper per metre, but the rail is 3.7 V, so it fails the electrical block | 37.80 | A 12 V strip needs a boost converter and adds a failure mode. **Kept.** |
| `V-31` | None that meets the bond. An acetoxy silicone is cheaper but poisons the platinum cure and fails the 10 N per 25 mm peel | 32.00 | The seam width is sized on that peel strength. **Kept.** |
| `V-32` | None qualified. Cheaper lacquers are not IPC-CC-830B. The only lever is one bottle per batch instead of one per garment | 30.65 | A purchasing decision, not a part change. **Kept.** |
| `PN-26` | Same bottle as `V-32` | 30.65 | Same. **Kept.** |
| `V-08` | Core Electronics ADA1168 woven conductive fabric, 20 cm square, A$10.40 inc GST, read 2026-12-12 | 10.40 | Woven, not knit: no stretch, so the bond under the cover strand sees more shear. Resistance is the same, under 1 ohm per foot. **Taken.** |
| `PN-06` | Removed: the ESP32-C3 module already on the bill as `PN-18` carries the radio | 0.00 | One module instead of two. Peak current rises from 12 mA to about 350 mA on transmit, the 2.4 GHz certification becomes the buyer's duty, and the antenna keep-out must be redrawn. **Taken.** |
| `PN-25` | AIMS Industrial Permatex Steel Weld epoxy, 25 ml, A$13.10 inc GST, read 2026-12-12 | 13.10 | Steel-filled and grey, not clear: stiffer bond line, higher modulus, more peel on the frame joint. **Taken.** |

Four lines take a cheaper part. Six keep theirs, and each says why.

### 18.3 The two variants

Both are generated by `buildVariant(spec, id)` from the same bill rows, so neither is a second
bill written by hand. The value build swaps only the four lines above.

| | Current build | Value build |
|---|---|---|
| Vest priced parts | A$341.93 | **A$293.36** |
| Vest mass | 903.90 g | **902.10 g** |
| Pendant priced parts | A$134.40 | **A$109.50** |
| Pendant mass | 58.59 g | **58.19 g** |
| Pair priced parts | A$476.33 | **A$402.86** |
| Pair mass | 962.49 g | **960.29 g** |

Saved: A$73.47 on the pair, 15.4 %. Mass falls 2.20 g.

Requirements each build still meets: the value build keeps every requirement the current build
keeps, because each swap names the row that proves it. `V-15` names `d-v-110` (doubled strand
thickness), `V-08` names `d-v-107` (strand width that hides the bus), `PN-06` names `t-ble` (radio
link), `PN-25` names `t-drop` (drop test). The unquoted lines are the same 22 in both builds.

### 18.4 Mass and stacks

Mass adds up in both builds: each total is the sum of its own rows, and the checker asserts it.
The vest loses 1.80 g because four motors are 0.7 mm thinner; that delta is scaled from the
current 2.2 g estimate by the thickness ratio, not read from the listing, and it is labelled so.
The pendant loses 0.40 g because the radio module leaves the bill.

No tolerance stack moves. The value build changes no contributor that a stack uses:

| Stack | Before | After | Margin |
|---|---|---|---|
| `fit-v-gel-liner` | 10.5 mm nominal, 9.7 mm worst case, floor 6.5 mm | unchanged: the strand is moulded to 7 mm and a thinner motor sits inside the pocket | 3.2 mm |
| `fit-v-gel-liner`, sensitivity | if the woven tape were 0.2 mm thinner | 10.3 mm nominal, 9.5 mm worst case | 3.0 mm |
| `fit-pcb-shell` | 5.1 mm nominal, 4.50 mm worst case, floor 0.2 mm | unchanged: the module sits on the board, not in the stack | 4.30 mm |

The sensitivity is a what-if, not a measurement: neither fabric listing states a thickness.

### 18.5 The twentieth checker

`variant-basis` fails when a variant does not carry one row per bill line, when a variant does
not follow the bill order, when a swapped part names no requirement, when it names a row that is
not a dimension or a test, or when the value total is not the sum of its rows.

Proof, `H1.55`: `V-15`'s requirement is cleared → fails "is swapped in the value build but names
no requirement". It is set to `d-not-a-row` → fails "names d-not-a-row, which is not a dimension
or a test". Both real packages are silent.

### 18.6 The read card

`evidence/gallery/variant-read.png`, 2000 x 2367 px, generated from the two variants by
`scripts/h1-38/render-variant-card.mts`. It shows both totals, both masses, the saving, and the
three biggest levers with their trade.

Copper is unchanged, `V-31` is still unmeasured, the vest is still prototype stage 1. No
measurement and no test is claimed.

## 19. The complete quote set, 2026-12-12

Section 18 decided what to build. Twenty-two lines still have no price from anyone, and only four
of them had a pack. This section makes the whole set ready to send. Nothing here is sent: Heru
decides that, and no shop, price or lead time is written until a shop answers.

### 19.1 Twenty-two packs, six shop types

| Shop type | Packs | Lines |
|---|---|---|
| Silicone casting | 2 | `V-03`, `V-13` |
| Copper machining | 4 | `V-05`, `V-19`, `PN-17`, `PN-20` |
| PCB and flex | 4 | `V-06`, `V-07`, `V-10`, `PN-05` |
| Soft goods | 3 | `V-20`, `V-21`, `V-22` |
| Assembly and overmould | 3 | `V-04`, `V-09`, `V-29` |
| Components and stock | 6 | `PN-02`, `PN-03`, `PN-07`, `PN-10`, `PN-12`, `PN-14` |

One email can carry one shop type. The six groups are the six emails: a casting shop reads the two
casting packs, a board house the four board packs, and no pack asks a shop to quote outside its
trade. The six lines in **Components and stock** are the ones where a catalogue exists but no AUD
price was published, so they go to a distributor rather than a workshop.

Every pack sits in `evidence/rfq/`, named `RFQ-<ref>-<slug>.md`. They are written by
`scripts/h1-38/render-rfq-packs.mts`, so all 22 carry the same form and the same closing demands.

### 19.2 What every pack states

1. **The part**: part number, name, and quantity at 1, 10 and 50, all three quoted.
2. **Material and grade**: the alloy, the polymer, the shore hardness, the copper grade, with the
   grade that is not acceptable named where it matters.
3. **Process**: the operations the shop must do, and the ones we do, so nobody prices work twice.
4. **Tolerance**: the features that carry a tolerance and their value.
5. **Finish**: what the surface must be, and what it must not be (no plating, no release agent).
6. **The drawing and its hash**: every sheet the pack names, with the SHA-256 of the file as
   written. The drawings were regenerated first, so each hash is of the sheet in this commit.
7. **Inspection**: the check the part must pass, with a number and a sample size where one exists.
8. **What the reply must state**: unit price at each quantity, tooling as a separate line, lead
   time, whether the price holds and to what date, and anything in the pack the shop cannot meet.

### 19.3 The tracker

`src/core/projects/flagship/spec/quoteTracker.ts`, 22 rows, one per unquoted line. Each row holds
the pack file, the date sent, the shop, the reply date, the price, the lead time and the state:
`waiting`, `sent`, `replied`, `closed`.

Every cell is empty. `0 sent. 0 priced.` The file is created once by the pack script and never
overwritten, so a sent pack and a real price survive a re-run.

### 19.4 The twenty-first checker

`quote-set` fails when:

- an unquoted line has no pack, or a pack names no drawing, or a drawing has no 64-hex SHA-256;
- an unquoted line has no tracker row, or the row names a different pack;
- a row holds a price with no reply date, or a price with no shop;
- a row is `closed` with no shop, no reply date or no price;
- a row is `closed` while the bill still calls the line unquoted.

Proof, `H1.56`, on a copy of the tracker:
1. `V-03` set to `closed` with no shop → fails "is closed with no shop; a line cannot leave the
   unquoted pile on its own".
2. `V-03` given a price of A$12.50 and no reply date → fails "holds a price but no reply date; a
   price with no date is a guess".
3. `V-03`'s row removed → fails "is unquoted but has no tracker row".

Both real packages stay silent, and a second test recomputes the SHA-256 of every drawing the packs
name and compares it with the index, so a drawing that changes fails the suite.

### 19.5 The read card

`evidence/gallery/quote-read.png`, 2000 x 3022 px: the 22 parts, the six shop types with their
counts, and the line that says how many are sent and priced. It answers "what is missing and who
can supply it" on a phone.

Copper is unchanged, `V-31` is still unmeasured, the vest is still prototype stage 1. No
measurement and no test is claimed. No email was sent.

## 20. Final audit, 2026-12-12

This is the audit of the package as it stands after segments, cavity, prices, variants and the
quote set. It re-traces twenty-five claims, breaks six checkers that this pass had not broken,
walks two lines end to end, and states what is still not evidence.

### 20.1 Twenty-five claims, traced

Every value below was read from the source in this commit, not from an earlier section.

| # | Claim | Source | Value found | Verdict |
|---|---|---|---|---|
| 1 | Vest mass | `VEST_SPECIFICATION.massG` = sum of bill | 903.90 g | holds |
| 2 | Pendant mass | `PENDANT_SPECIFICATION.massG` | 58.59 g | holds |
| 3 | Pair mass | 903.90 + 58.59 | 962.49 g | holds |
| 4 | Vest priced parts | `priceFigures().pricedAud` | A$341.93 (verified 244.11 + estimated 97.82) | holds |
| 5 | Pendant priced parts | same | A$134.40 (116.37 + 18.03) | holds |
| 6 | Pair priced parts | 341.93 + 134.40 | A$476.33 | holds |
| 7 | Value vest | `buildVariant("value")` | A$293.36 | holds |
| 8 | Value pendant | same | A$109.50 | holds |
| 9 | Value pair | same | A$402.86 | holds |
| 10 | Bill lines | 38 vest + 34 pendant | 72 | holds |
| 11 | Catalogue lines | 24 + 30 | 54 | holds |
| 12 | Custom lines | 14 + 4 | 18 | holds |
| 13 | Verified lines | 21 + 24 | 45 | holds |
| 14 | Unquoted lines | 13 + 9 | 22 | holds |
| 15 | Estimated lines | 4 + 1 | 5 | holds (45 + 22 + 5 = 72) |
| 16 | Stacks | `toleranceStacks.length` | 6 vest, 5 pendant | holds |
| 17 | `fit-v-gel-liner` margin | `buildToleranceStack` | 10.5 nominal, 9.7 worst, floor 6.5, margin 3.20 mm | holds |
| 18 | `fit-pcb-shell` margin | same | 5.1 nominal, 4.5 worst, floor 0.2, margin 4.30 mm | **was written 4.33 / 4.53; corrected in §18.4 and row 126** |
| 19 | Segment size and count | `d-v-139`, `d-v-140`, `d-v-144` | 281 x 177 mm, 4 per panel, 8 per garment | holds |
| 20 | Flat size | `d-v-flat-width`, `d-v-flat-height` | 538 x 330 mm | holds |
| 21 | Sheets | `VEST_SHEETS` + `PENDANT_SHEETS` | 10 + 11 = 21 | holds |
| 22 | Read cards | `sheets/*-read.png` + 4 gallery cards | 20 + 4 = 24 | holds |
| 23 | Checkers | `CHECKER_RULES.length` | 21 | holds |
| 24 | Suite tests | the suite run below | 83 | holds |
| 25 | Price at 1, 10 and 50 | the tracker and the packs | no price at any quantity; every pack asks for all three | holds as an ask, nothing held as a price |

One claim was wrong: the `fit-pcb-shell` margin was written 4.33 mm and its worst case 4.53 mm. The
stack computes 4.50 mm and 4.30 mm. Both are corrected in §18.4 and `CHECKLIST.md` row 126.

### 20.2 Six checkers broken

None of these six was broken in this pass before now. Each break is a test, `H1.57`, so it is
reproducible: `tests/h1-40-checkers.test.ts`.

| Checker | Break | Finding text |
|---|---|---|
| `counts` | register quantity raised by one | "Register says 2, the bill says 1." |
| `evidence-classes` | a dimension basis set to `measured` | `Basis "measured" is not a label.` |
| `missing-tolerances` | a contributor's tolerance cleared and its blocker removed | "has no tolerance and names no blocker." |
| `structural` | a test criterion gains "It holds 40 N." with no part named | "Quotes a force but names no item that carries it." |
| `phone-legibility` | key text 3 px and the read card removed | "key text is 3 px on a 1240 px canvas, which is 0.94 px at 390 px, and the sheet has no read card" |
| `reference-ownership` | a dimension points at a row that does not exist | "names row-does-not-exist, which is not in the reference index" |

The clean tree is silent on all six: both packages return `[]` on every checker.

### 20.3 Two lines, end to end

**`V-01`, front gel web panel, A$44.55, 127.00 g.**

| Link | What holds it | Complete? |
|---|---|---|
| Drawing | called out on 6 sheets: front, side, section, exploded, assembly, joint detail | yes |
| Dimension rows | 8 ratio rows cite `V-01` (`d-v-011` … `d-v-018`); thickness is `d-v-110` | yes |
| Mass | 127.00 g from the mass table | yes, as an estimate, not a weighing |
| Price basis | custom estimate: resin A$11.04, labour A$31.59, tool A$1.92, sources dated | yes, but no shop has quoted it |
| Stack | contributes to `fit-v-seam` (through `d-v-seam-width`) and `fit-v-gel-liner` (through `d-v-110`) | **indirect: the stacks name dimensions, not `V-01`** |
| Assembly | 6 steps: `a-v-01`, `a-v-03`, `a-v-10`, `a-v-12`, `a-v-15`, `a-v-17` | yes |
| Test | `t-v-07`, `t-v-08`, `t-v-09`, `t-v-10`, `t-v-32` | yes, none run |
| Quote state | no RFQ pack, no tracker row, by design: it is an estimate | **no quote** |

**`PN-01`, frame, A$18.03, 10.40 g.**

| Link | What holds it | Complete? |
|---|---|---|
| Drawing | called out on 6 sheets: front, side, section, point detail, exploded, assembly | yes |
| Dimension rows | 11 rows on the front sheet carry its geometry | **indirect: no dimension row names `PN-01`** |
| Mass | 10.40 g from the mass table | yes, as an estimate |
| Price basis | plate A$5.05, machining A$12.98, both sourced and dated | yes, but no shop has quoted it |
| Stack | contributes to `fit-pcb-shell` through `dim-cavity-depth` | **indirect: the stack names the dimension, not the ref** |
| Assembly | 11 steps, `as-frame` to `as-final` | yes |
| Test | `t-chainpull` only | **thin: one test names the frame** |
| Quote state | no RFQ pack, no tracker row, by design | **no quote** |

The missing links are all the same shape: a stack and a dimension table speak in dimension ids, and
a part ref never appears in either. The packs bridge that for the 22 unquoted lines; the 5 estimated
lines have no such bridge.

### 20.4 Nothing here is a measurement

No row claims a measurement, a physical test or a photograph as evidence. Every number rests on:

- a reference image or a ratio read from it, labelled `observed` or `inferred`;
- a computation from other rows, labelled `computed`, with its inputs named;
- a published price, dated, or a published award rate, dated;
- a design choice, labelled `proposed`.

Rows whose status could read as a pass, and why it is not one:

| Row | Reads as | Why it is not a pass |
|---|---|---|
| every tolerance stack with `verdict: pass` | the fit passes | it passes on paper, at worst case, with no part made |
| 45 verified lines | the line is settled | "verified" means a real listing and a date, not a part in hand |
| 60 test rows | the tests exist | each is a plan; none has run, and no result field holds a number |
| `V-31`, `PN-25` | named on the bill | neither adhesive is on hand; the peel and drop criteria are unproved |
| the value build | cheaper and lighter | a modelled saving on four parts; nothing has been bought |
| 22 RFQ packs | sent | they are written and ready; zero have gone out |

### 20.5 What Heru decides next

| Decision | What it changes |
|---|---|
| **A. Send the six emails** (22 packs, six shop types) | 22 lines leave the unquoted pile when replies arrive; A$476.33 stops being a model total and becomes a real one; the tracker fills from the replies, not from us. Nothing else changes: the packs already name the drawing, the hash and the inspection. |
| **B. Pick the build: current or value** | Four lines change (`V-15`, `V-08`, `PN-06`, `PN-25`). The pair moves A$476.33 to A$402.86 and 962.49 g to 960.29 g. The value build gives up the silent tap (ERM buzz, 72 h life) and takes on 2.4 GHz certification with one module instead of two. Every other line, every stack and every requirement stays the same. |

Two things are not decisions yet, because they need a bench: the skin thickness that unblocks
`fit-v-node-skin` and `fit-pad-skin`, and the peel and drop tests that prove `V-31` and `PN-25`.
Until those exist, the vest stays prototype stage 1 and no number here is a measurement.
