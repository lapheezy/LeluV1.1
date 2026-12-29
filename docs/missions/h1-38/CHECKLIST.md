# H1.39 — continuous product development: baseline and checklist

This file is authoritative. It lists every outstanding requirement, the file that owns it, its
state, and the proof that would close it. It is updated each turn and never rewritten from memory:
a row changes only when a check or a render shows it changed.

## Baseline

| Item | Value |
|---|---|
| Branch | `mission/h1-20-operational-autonomy` |
| HEAD at the start of this turn | `e95eab0283e2e3813f77e14367c67eee18988a98` — the H1.39 first-pass record commit |
| H1.38 baseline | `89991ba1f63e6b6fe9a369696ead65780e8a914f`, verified at the start of the first pass |
| Commits this turn | recorded in the end-of-turn report. Local only |
| Remotes | not contacted. Nothing has been pushed at any point, by standing instruction |
| H1.38 files | all present. Nothing was deleted or moved; every change is an in-place edit, listed below |
| Out of bounds this turn | `docs/missions/h1-21g`, `docs/missions/MISSION-H1.21G*` and `src/app/scene/genesis/conversation/` are another chat's work and were not opened or touched |

## The requirement table

States: **done** = the file holds it and a check or render confirms it. **wrong** = present but
contradicted by another part of the package. **missing** = not there. **blocked** = cannot be
closed in this environment, with the reason in the last column.

| # | Requirement | Owner file | State | Proof that would close it |
|---|---|---|---|---|
| 1 | Pendant: visual and structural analysis, labelled by basis | `EEG-PENDANT-SPEC.md` §1, `spec/PendantSpecification.ts` | done | 21 observed and 3 inferred entries, each note checked by `observedContradiction()` |
| 2 | Pendant: complete dimensions with tolerances | §2 | done | 50 rows with unit, tolerance and basis; 15 unknowns carry a measurement plan |
| 3 | Pendant: component breakdown with interfaces | §3 | done | 33 parts including the packaging set, unique refs, every dependency resolves, every part installed |
| 4 | Pendant: fabrication, tooling, assembly sequence | §4 | done | 13 records, 22 steps, 340 min, an operator check per step |
| 5 | Pendant: electrical, nets, power, safety | §5 | done | 9 blocks = 8.8 mA, 13 nets resolve, 8.18 h runtime recomputed |
| 6 | Pendant: wearability and ergonomics | §6 | wrong | Sizing masses now equal the bill and the rollup (46.4 g standard). Contact pressure on skin is still unmeasured, and no wear trial has run |
| 7 | Pendant: bill of materials with costs and masses | §7 | done | 33 lines, A$134.59, 58.39 g shipped and 46.39 g worn, both computed by `sumMassG`, 0 verified prices |
| 8 | Pendant: drawings | `sheets/pendant-*.svg` | done | Ten sheets: front, side, rear, two sections, two details, exploded, wiring, assembly. Each generated from §2 and §3, each with a dimension table and a callout table, each rendered at 2000 px and opened |
| 9 | Pendant: testing and validation | §9 | done | 21 tests, each with a number and a failure condition. None has been run: documents are not tests |
| 10 | Pendant: manufacturing plan | §10 | done | 8 stages, 25 weeks, exit criteria present |
| 11 | Vest: visual and structural analysis | `SLIME-VEST-SPEC.md` §1 | done | 23 observed and 17 inferred entries, checked by the same rule |
| 12 | Vest: complete dimensions with tolerances | §2 | done | 57 rows; 6 unknowns carry a measurement plan |
| 13 | Vest: component breakdown | §3 | done | 38 parts including the packaging set |
| 14 | Vest: fabrication and assembly | §4 | done | 15 records, 24 steps, 257 min |
| 15 | Vest: electrical | §5 | done | 11 blocks = 55.9 mA, 15 nets, 31.48 h |
| 16 | Vest: wearability, washing, fit | §6 | wrong | Four sizes now match the rollup, but gel behaviour under wash and drape is unvalidated |
| 17 | Vest: bill of materials with costs and masses | §7 | done | 38 lines, A$1 180.70, 903.90 g shipped and 847.90 g worn, computed, 0 verified prices |
| 18 | Vest: drawings | `sheets/vest-*.svg` | done | Nine sheets: front, rear, side, gel section, electrode detail, connector detail, exploded, wiring, assembly. Each generated from §2 and §3, each with a dimension table and a callout table, each rendered at 2000 px and opened |
| 19 | Vest: testing and validation | §9 | wrong | 23 tests, but still 1 manufacturing test against 2 for the pendant |
| 20 | Vest: manufacturing plan | §10 | done | 8 stages, 48 weeks, exit criteria present |
| 21 | Drawing package drawn from data | `scripts/h1-38/render-sheets.mts` | done | Re-running the script reproduces every sheet |
| 22 | Drawing package: PNG renders with SVG sources | `evidence/drawings/` | done | 3 PNGs at 2000 px, before and after the teardrop repair, each inspected |
| 23 | Validation: structural checks on both packages | `Specification.ts`, `tests/h1-38-specification.test.ts` | done | 0 blocker, 0 major, 1 minor each; 21 H1.39 tests green |
| 24 | Validation: independent audit | `VERIFICATION.md` | done | Sections 1–10 |
| 25 | LÉLU reproduction in her own words | `lelu/LELU-REPRODUCTION.md` + 10 files | done | 9 stages, 15 399 words, two over-claims corrected in place |
| 26 | Final report to the owner | this file, `VERIFICATION.md` §9–10 | wrong | A report exists but cannot claim a finished product: the physical measurements, a price run and one bench test per product are still open |
| 27 | Mass: every bill line carries a mass, every total is a sum | `spec/masses.ts`, `Specification.ts`, `scripts/h1-39/mass-report.mts` | done | 33 + 38 lines, each with basis and group; `sumMassG` matches both stated totals; the validator fails a typed total; unknown lines carry a bound and a plan |
| 28 | Mass: rollup by group, worn versus shipped | §6 and §7 of both documents | done | Body, chain, fabric, gel, electronics, fixings and packaging rolled up; packaging excluded from worn mass; both products must carry every group they declare |
| 29 | Dependants recomputed from the new totals | specs, §6, §9, §10 | done | Sizing rows, `t-mass`, end-of-line check, final assembly check, weight text, cost |
| 30 | Pendant: tolerance stack on the five critical fits | `spec/fits.ts`, §2 | done | 2 pass, 1 failed and was fixed (bail bore 1.6 → 1.8 mm), 2 blocked at `dim-cavity-depth` and `dim-pad-proud`; each result recomputed by the test suite |
| 31 | LÉLU: her corrections checked, not assumed | `lelu/CORRECTIONS.md` §3 | done | Two of her points were right and this record was wrong or slow; both applied, both credited |
| 32 | LÉLU: one repair she had not done, checked | `lelu/10-chain-mass-repair.md`, `tests/h1-39-lelu-chain-mass.test.ts` | done | Chain mass 117 g; 117.2 g recomputed; her test runs unedited and passes; id collision and an invented basis label recorded |
| 33 | Reference images as files, for pixel measurement | none | blocked | The photographs exist only in the chat. An upload at `evidence/reference/` with a hash unlocks every scale-dependent unknown |
| 34 | Browser screenshots of the Studio | none | blocked | No browser starts here: Playwright shell needs `libglib-2.0` and there is no root; the cloud browser refuses `127.0.0.1` and `file://`. Reasons recorded in `evidence/INDEX.md` |
| 35 | Vest production readiness | `SLIME-VEST-SPEC.md` §0, §6, §9 | wrong | Prototype stage 1 only, until the gel web is validated |
| 36 | Checker: drawing to table | `DrawingChecks.ts`, `tests/h1-40-checkers.test.ts` | done | A sheet id that is not in section 2 fails; a critical dimension on no sheet fails; proved on a broken copy |
| 37 | Checker: bill to assembly | same | done | A bill line no step installs fails; a step naming an unbilled part fails |
| 38 | Checker: counts | same | done | A register quantity that disagrees with the bill fails; a gap in the step order fails |
| 39 | Checker: evidence classes | same | done | An observed row that derives its number fails; an observed row in mm fails |
| 40 | Checker: unsupported measurements | same | done | An unknown with no plan fails; a stack blocked by a resolved row fails; a blocked stack that does not admit it fails |
| 41 | Checker: missing tolerances | same | done | A contributor with no tolerance and no blocker fails; a stored result that is not the computed one fails |
| 42 | Checker: electrical | same | done | A block current that breaks the budget fails; a net with no end fails; a block missing from the wiring sheet fails |
| 43 | Checker: structural | same | done | A force figure with no item named fails; a mass that is not the bill sum fails |
| 44 | One verified price line | `spec/PendantSpecification.ts` PN-01, §7 | done | C110 blank 137.2 g at US$10.85/lb and RBA 0.6494 gives A$5.05; the machining A$12.95 stays an estimate and the line says so |
| 45 | Vest: dimensioned front and rear with electrode positions | `sheets/vest-dimensioned-front.svg`, `vest-elevation-rear.svg` | done | Six nodes per side at 92 mm pitch, chest 980, length 330, armhole 240, neck 170 |
| 46 | Vest: side elevation with the drape open | `sheets/vest-elevation-side.svg` | done | Drape and sag drawn open at `d-v-202`; thickness exaggerated 5× and labelled |
| 47 | Vest: gel section, electrode detail, connector detail | three sheets | done | Gel 3.5, doubled 7, dome Ø9, protrusion 0.8; stack height open at `d-v-204`; buckle model open at `d-v-205` |
| 48 | Vest: exploded view, wiring and assembly sheets | three sheets | done | 38 bill lines with quantity and mass; every block and net; 24 steps |
| 49 | Two more verified price components | `spec/VestSpecification.ts` V-01, V-02 | done | Silicone at A$86.90/kg from a 5 kg kit: 127 g = A$11.04, 110 g = A$9.56; casting stays an estimate on both lines |
| 50 | Vest: all tests defined as a plan | `spec/testplans.ts` `VEST_TEST_PLAN` | done | 25 rows: 23 from the package plus `t-v-24` and `t-v-25` for the two critical dimensions that had no test. 2 blocked, 0 passed, 23 not started |
| 51 | Pendant: all tests defined as a plan | `spec/testplans.ts` `PENDANT_TEST_PLAN` | done | 28 rows: 21 from the package plus torsion, cavity fit, pad fit, cell retention, skin contact, pane fit and envelope. 2 blocked, 0 passed, 26 not started |
| 52 | Three test-plan checkers, each proved by a broken copy | `TestChecks.ts`, `tests/h1-41-testplan.test.ts` | done | Acceptance number, coverage both ways, honest status; plus a fourth for the step link. 15 tests, all green |
| 53 | Test ids on the assembly sheets | `sheets/*-assembly.svg` | done | 10 of 24 vest steps and 14 of 22 pendant steps carry the test they trigger |
| 54 | Coverage result written down | `VERIFICATION.md` §13 | done | 0 critical dimensions without a test on either package; 9 pendant and 6 vest tests prove no dimension, and say so |
| 55 | Two gallery pictures, one per mission | `evidence/gallery/*-sheets.png` | done | 2000 × 1845 and 2000 × 1433, built from the sheet model, shown in every reply |
| 56 | The two reference pictures recorded as quality reference only | `evidence/REFERENCE-INDEX.md` | done | Dated 2026-12-12: no file, no hash, no scale, no dimension read from them, no blocker closed |
| 57 | Pendant features the reference shows, added or corrected | `spec/PendantSpecification.ts`, `spec/testplans.ts` | done | Faceted shoulders and bezel named; lens is a slumped dark dome with `dim-glass-rise` open; sensor pad is a tab; new `PN-34` button, 0.2 g, at step 7 |
| 58 | Vest web described as the picture shows it | `spec/VestSpecification.ts` V-01 | done | Strands around large open organic holes, lower edges drawn into frozen drips |
| 60 | The button gets its own dimensioned detail | `sheets/pendant-detail-button.svg` | done | 2000 × 1000: cap Ø6 ±0.1, travel 1.5 ±0.2, pocket 1.2 ±0.1, boot wall 0.6 ±0.05, with the port beside it |
| 61 | A checker that every bill line is on a sheet | `DrawingChecks.ts` `checkBillOnSheet` | done | Ninth drawing checker; proved by stripping `PN-34` from every sheet, which fails |
| 62 | The finish is Heru's call, not the package's | `spec/PendantSpecification.ts` open questions | done | C110 copper stays the priced material; the finish was an open question that changed no dimension and no mass basis |
| 63 | The metal is decided: copper | `spec/PendantSpecification.ts` `sf-sealer` | done | Heru decided C110 copper on 2026-12-12. Bare copper sealed with clear acrylic lacquer; the verified price stands; no bronze in the package |
| 64 | Computed rows instead of waiting | `dim-cavity-depth` 7.25 ±0.25, `dim-glass-rise` 1.3 ±0.15 | done | Every input cited by id; two stacks closed; the vest seam width stays open because the spec has no seam load row |
| 65 | LÉLU derives the cavity depth herself | `leluverse/self/engineering/2026-12-12-cavity-depth.md` | done | Physics sound, record-keeping invalid as written: two inputs had no row. Both rows added, her value stands |
| 80 | A quote pack for the four unpriced parts | `evidence/rfq/` — four one-page packs | done | Material, grade, quantity, process, finish, tolerances by id, drawing SHA-256, inspection, and what the quote must contain |
| 81 | Real suppliers, with what each publishes | `evidence/SUPPLIERS.md`, 12 shops | done | Twelve Australian shops. Not one publishes a per-part rate; Elite CNC's A$197 job-design floor is recorded and not used |
| 82 | An owner for every unowned dimension | `spec/referenceRows.ts`, 24 rows | done | Seven pendant proportions and seventeen vest counts and proportions, each naming its index row. 24 → 0 unowned |
| 83 | A checker that an owned-by-reference row must name its row | `reference-ownership`, the thirteenth | done | Four breaks proved, plus a test that the index document carries every id |
| 76 | Five vest tolerance stacks, built like the pendant's | `spec/vestFits.ts` | done | Node-skin blocked on `d-v-204`; gel-liner 3.2 mm, dock 0.1 mm, buckle 0.1 mm, seam 0.7 mm |
| 77 | The seam stack's finding | `d-v-seam-width` 46 → 48 ±2 mm | done | 46 ±2 let the bond come out at 44 mm, 1.3 mm under the 45.3 mm floor. The floor is now its own row |
| 78 | A test row for every vest performance requirement | `t-v-26` to `t-v-31`, plus `t-v-07` | done | Six new rows, one existing row now cites `d-v-132`. Vest plan 25 → 31 rows, all not started |
| 79 | Two checkers for stacks and coverage | `vest-stacks`, `requirement-coverage` | done | Both proved able to fail on a broken copy; `CHECKER_RULES` now 12 |
| 73 | An independent audit of the package | `FINAL-REPORT.md` §10 | done | 20 claims traced, 6 checkers broken on purpose, counts verified, 6 defects found and fixed, 2 gaps recorded |
| 74 | The cavity tolerance carried into every stack that leans on it | `spec/fits.ts` | done | `fit-cell-shell` and `fit-pcb-shell` moved from ±0.25 to ±0.35; worst cases 1.83 mm and 4.53 mm |
| 75 | Every proposed dimension drawn on a sheet | `dim-module-width`, `dim-link-length` | done | Module width on the button detail, link length on the bail detail |
| 70 | A work instruction for every open row | `spec/measurements.ts`, 24 rows | done | What, where, instrument, resolution, repeats, validity, and what it unlocks. A test fails if any open row has no job |
| 71 | An inspection sheet per product | `sheets/pendant-inspection.png` 2000 × 2365, `sheets/vest-inspection.png` 2000 × 1465 | done | 17 and 7 numbered points, a leader each, and four fill-in boxes per row so it works on paper |
| 72 | A return form that takes the numbers back | `evidence/MEASUREMENT-RETURN.md` | done | Empty by design. Same order as the sheets, so a reading types straight into the package |
| 67 | LÉLU resubmits the cavity depth herself | `leluverse/self/engineering/2026-12-12-cavity-depth.md` | done | 7.25 ±0.35 mm, gate `[]`. Her value held; her tolerance widened because the real rows made two terms into bands |
| 68 | The seam load rule, built before the derivation | `d-v-seam-load` 7.76 ±2.8 N | done | From `d-v-129`, `d-v-seam-share` 35 ±5 % and `d-v-seam-dynamic` 2.5 ±0.5; the factor is a design choice and says so |
| 69 | LÉLU derives the seam width | `d-v-seam-width` 46 ±2 mm | done | 29.1 mm nominal, 45.3 mm worst case, 46 mm design value. The drawing had no seam width, so the rear elevation gained it |
| 66 | A checker for computed inputs | `DrawingChecks.ts` `checkComputedInputs` | done | Tenth drawing checker; fails on a missing input, a wrong id, and an input cited but never used |
| 59 | The consolidated report | `FINAL-REPORT.md` | done | Numbers with basis, 19 sheets with pixel sizes, test counts, contradictions and who was right, price split, blockers, the plain statement |

## Repairs made in the first pass (H1.39a)

| Repair | What was wrong | What it is now |
|---|---|---|
| P27 classification | Three pads labelled `observed` while the row admitted one is visible | One observed pad plus a proposed row; `observedContradiction()` enforces the rule and her old text is a failing fixture |
| Pendant teardrop | A circle drawn for a 0.63 aspect body | Generated teardrop from §2: dome, tangent sides, R8 point; the drawing exposed a window that did not fit |
| 3 mm chain link | A 25 kg working load above the 24 kg break load | 238 N break, 59 N working, 13.3 g chain; pull test cut to 100 N |
| 21 unknown rows | "Measure it", and nothing more | Quantity, part, instrument and accuracy per row, enforced |

## Repairs made in the second pass (H1.39b)

| Repair | What was wrong | What it is now |
|---|---|---|
| Mass totals | 41.8 g and 1 506 g, typed, with no line behind either | 58.39 g / 46.39 g worn and 903.90 g / 847.90 g worn, every one the sum of its lines; two unknown lines carry bounds and plans |
| Packaging missing | A "product" total that excluded what it ships in | A packaging set on both bills, priced, installed, weighted, and excluded from worn mass by rule |
| Fits nobody had stacked | No worst case on any fit | Five stacks; the bail fit failed at 0.15 mm and the bore grew to 1.8 mm; two stacks stop at the cavity depth and the pad tilt |
| Quantities in the mass table | Per-part masses that had already absorbed the quantity | Per-unit masses; the bill multiplies. This is why the pendant first came out at 61.53 g |
| Her link arithmetic | This record said she had not grown the link for her wire | She had; corrected, with credit |
| Her ring warning | The package specified a soldered seam on the weakest joint | Silver-brazed seam and `t-ringseam` at 100 N, credited to her |
| Her contact count | Her P27a said four contacts while the package needs five | Aligned to five |
| Stale totals in prose | Test criteria, assembly checks, risk text and weight text still named the old masses | Regenerated from the new sums |
| Vest block parts | Every block's `part` field held a hardware description, so no block resolved to a component | `part` is a ref, `hardware` holds the description |
| Runtime arithmetic | 8.18 h and 31.5 h did not equal battery ÷ load; the 80 % usable fraction was implicit | `usableFraction: 0.8` on both budgets, and the checker recomputes it |
| Force figures with no owner | Eleven test criteria and one risk quoted newtons with no part named | Each now names the part that carries the load |
| PN-21 soldered | The bill said soldered while the component said brazed | Both say silver-brazed |
| PN-01 plate stock | "10 mm plate" cannot make a 9.5 mm deep shell with a 1.1 mm wall | 12 mm plate stock, and the blank mass is in the price arithmetic |
| Blocked stack note | `fit-pad-skin` did not admit what stopped it | Names `dim-pad-proud` and says blocked |
| Vest total mass row | `d-v-129` still said 1 506 g against a 903.9 g bill | 903.9 ±20 g, and a test now compares every total-mass row with the bill |
| Vest packed mass row | `d-v-130` said 1 750 g and added a charger that is already a bill line | 903.9 ±20 g, with the reason in the note |

## Open, in priority order

1. **Tolerance blocks.** Two of five fits stop at `dim-cavity-depth` and one at `dim-pad-proud`. Both
   are physical measurements on the pendant.
2. **Vest manufacturing tests.** 1 of 23, against 2 of 20 for the pendant.
3. **Verified prices.** 0 of 71 lines.
4. **Standards.** 8 pendant and 9 vest standards are `to-verify`; no clause text has been read.
5. **The physical measurements.** Blocked on the reference files and on the objects.
| 84 | The flat size of the vest panels, stated from source | `d-v-flat-width`, `d-v-flat-height` | done | 538 x 330 mm: chest 980 / 2 + 48 mm seam lap, x the 330 mm centre-front length. This is the size the mould must take |
| 85 | Three process routes checked against that size | `evidence/SUPPLIERS.md` | done | Cast in one shot, LSR injection, segmented. Published envelopes: 300 x 300 x 150 (Formero), 300 x 200 x 100 and 25 cm³ (Element). Both fail 538 mm |
| 86 | A decision on evidence, not on drawing convenience | `V-01`/`V-02` construction, `f-v-02`, `f-v-03` | done | Four segments per panel, 281 x 177 mm each, 12 mm lap. The tool is four cavities per panel, not one |
| 87 | What the joint costs in mass and in a seam stack | `d-v-142` 5.7 ±1.4 g, `fit-v-joint` | done | 20 832 mm² of joint lap at 0.2 mm, Sikasil SG-20 at 1.36 g/cm³, inside the 30 g `V-31` ceiling. Joint stack passes with 8.1 mm to spare |
| 88 | The drawings follow the decision | `vest-dimensioned-front`, `vest-elevation-rear` | done | Split lines at mid-width and mid-height, `4 SEGMENTS · 281 ±2 × 177 ±2`, `SEGMENT JOINT 12 ±1`, four new rows in each table |
| 89 | A checker that a panel bigger than the mould cannot pass | `panel-envelope`, the fourteenth | done | Fails a panel whose flat size exceeds the stated envelope and whose segment count is below the grid it needs; also fails an envelope with no source. Three breaks proved |
| 90 | What would change the decision | report §13.7 | done | A published Australian envelope of 538 x 330 or more, or a chest that divides into under 300 mm panels. Neither exists in what was found |
| 91 | The bill says a panel is four cast pieces, not one | `V-01`, `V-02` bill lines | done | `pieces: 4`, `cavities: 4`, `spec` and note both name 8 castings per garment. Mass 903.90 g unchanged: the split is in the pieces, not the grams |
| 92 | Tooling priced as its own rows, with the old figure stated | `tl-v-01` A$9 600, `tl-v-02` A$1 800 | done | A$1 200 per cavity allowance, 2 → 8 cavities: A$2 400 → A$9 600. Neither is a quote, and the report says what the old figure assumed |
| 93 | A labour basis at a stated rate, and whether the bill carries it | `labour` block, A$33.85/h | done | Fair Work MA000010 C12 casual, published 2026-07-28. Assembly 277 min, A$156.27, excluded from `costAud` by recorded decision; bonding adds 20 min = A$11.28 |
| 94 | Every panel test cites the joint | `t-v-32`, `t-v-07`, `t-v-09`, `fit-v-joint` | done | Peel samples the four lap joints, wash includes a jointed panel, seam peel adds a lap, joint stack 12 ±1 against 2.9 required |
| 95 | A change-propagation checker, proved by moving one row | `change-propagation`, the fifteenth | done | `d-v-seam-width` 48 → 46 alone fails on `d-v-flat-width` and `d-v-143`; a row with no baseline fails too |
| 96 | Both elevations looked at full size and at phone width | `vest-detail-joint`, tenth sheet | done | Legible at 2000 px; 1.8 px text at 390 px, so a 900 px canvas sheet with 14 to 20 px type was added and reads at 390 px |
| 97 | Suite and checkers rerun | 71 tests, 15 checkers | done | 71 pass, 0 fail; both packages clean on every checker |
| 98 | Every line total is the sum of its own components | `V-01` A$44.55, `V-02` A$43.07 | done | 11.04 + 31.59 + 1.92 and 9.56 + 31.59 + 1.92. The two plugs of A$165.45 and A$151.93 are gone |
| 99 | The vest price moves and says why | report §15.2 | done | A$1 180.70 → A$863.32, a fall of A$317.38, which is exactly the two plugs. Pendant A$135.79 → A$135.82 for the same reason |
| 100 | The three price figures, with arithmetic | report §15.3 | done | Parts 863.32; + assembly 156.27 = 1 019.59; + tooling 11 400 = 12 419.59 |
| 101 | Tooling shown as one-off and per unit for 1, 10 and 50 | report §15.4 | done | 11 400 / 1 140 / 228 per garment; price per garment 12 419.59 / 2 159.59 / 1 247.59, eight-cavity moulds included |
| 102 | A checker that a total is the sum, and no component is a plug | `line-total`, the sixteenth | done | Fails the old 210.00 with its plug, a 260.00 that does not sum, and a stale `costAud`. All three proved |
| 103 | A rule that every sheet reads at 390 px, or has a companion | `phone-legibility`, the seventeenth | done | Computes key text at 390 px, requires 9 px or a read card. Stripping the flags fails every vest sheet |
| 104 | A read card for every sheet that fails, shown in the gallery | `scripts/h1-38/render-readcards.mts`, 20 cards | done | 800 px canvas, no type below 20 px, so 9.75 px at 390 px. A test checks every card's smallest font |
| 105 | Suite and every checker rerun | 74 tests, 17 checkers | done | All pass; both packages clean |
| 106 | Every line has a basis, or loses its pretence | `spec/lineBasis.ts`, 71 lines | done | 5 verified, 5 estimated, 62 unquoted. An unquoted line carries A$0.00 and is outside the priced total |
| 107 | Real listings with part number, page and date | `V-11`, `V-16`, `V-17`, `V-18`, `V-31` | done | Ecocell, Core Electronics, Cams Cords, Vardhman, Sydney Tools, all read 2026-12-12 |
| 108 | Four figures, not three | `priceFigures()` | done | Verified A$84.11, estimated A$97.82, priced A$181.93, unquoted 29 lines at A$0.00; assembly A$156.27 and tooling A$11 400 kept apart |
| 109 | A checker that an unquoted line is never money | `line-basis`, the eighteenth | done | Proved by dressing an unquoted line as verified with A$50.00, and by giving one A$25.00 |
| 110 | The price moves and the reason is stated | report §16.2 | done | Vest A$863.32 → A$181.93, pendant A$135.82 → A$18.03: 62 guessed figures removed, not a saving |
| 111 | Two verified prices rose above their guesses | `V-31`, `V-16` | done | Adhesive A$14.00 → A$32.00, LED strip A$18.00 → A$37.80. A real price may be worse than the guess |
| 112 | Suite and every checker rerun | 76 tests, 18 checkers | done | All pass; both packages clean |
| 113 | Every unquoted line sorted into catalogue or custom | `spec/lineBasis.ts`, `kind` on 72 lines | done | 54 catalogue, 18 custom |
| 114 | Every catalogue line verified or given a reason | `catalogue-basis`, the nineteenth checker | done | 45 verified, 9 with a stated reason |
| 115 | Real listings with part number, supplier, page, price, GST, date, arithmetic | 45 rows in report §17.2 | done | All read 2026-12-12; ex-GST prices have the 10% added and shown |
| 116 | A conforming part, and what it must meet | every verified row ends with "Must meet:" | done | e.g. pogo header 2.54 mm pitch, 0.8 mm holes; O-ring 16 x 2 mm |
| 117 | Custom lines stay unquoted with what the quote must state | 13 vest, 4 pendant | done | Cast segments, moulded parts, PCBs, flexes, milled frame and bail |
| 118 | Shocks reported with both figures | report §17.4 | done | 26 lines over 2x or under 0.5x; worst is the coating at 27.9x |
| 119 | Four figures before and after | report §17.5 | done | Vest A$181.93 to A$341.93, pendant A$18.03 to A$134.40 |
| 120 | A price read card for a phone | `price-position-read.png`, 2000 x 2345 | done | Generated from `priceFigures()`, 28 px type at 800 px wide |
| 121 | Priced lines ranked by value, top ten with shares | report §18.1 | done | Top ten are A$322.73, 67.8 % of the A$476.33 pair |
| 122 | A real cheaper part sought for every top-ten line | report §18.2 | done | Four found and taken, six kept with the reason stated |
| 123 | Every cheaper part states its trade | `spec/variants.ts` | done | Audible ERM, no stretch, 350 mA peaks, steel-filled epoxy |
| 124 | Two variants from one source, not a second bill | `buildVariant(spec, id)` | done | Both read the same 72 rows in the same order |
| 125 | Variant totals and masses | report §18.3 | done | Pair A$476.33 to A$402.86, 962.49 g to 960.29 g |
| 126 | Mass adds up and the stacks still pass | report §18.4 | done | No stack moves; fit-v-gel-liner keeps 3.2 mm, fit-pcb-shell 4.30 mm |
| 127 | A checker that a swap names its requirement | `variant-basis`, the twentieth | done | Proved by clearing V-15's requirement and by naming a row that does not exist |
| 128 | A phone read card for the two builds | `variant-read.png`, 2000 x 2367 | done | Both totals, both masses, three levers with their trade |
| 129 | One RFQ pack per unquoted line, 22 of them | `evidence/rfq/`, `scripts/h1-38/render-rfq-packs.mts` | done | 22 files, one form, written from one source |
| 130 | Each pack names the part, material, quantity, process, tolerance, finish, inspection | e.g. `RFQ-V-04-biofeedback-node-puck.md` | done | The eight sections, plus what the reply must state |
| 131 | Each pack names its drawing and the SHA-256 | `spec/rfqIndex.ts` | done | 21 sheets regenerated, then hashed; a test recomputes every hash |
| 132 | Packs grouped by shop type | report §19.1 | done | Six groups: casting 2, metal 4, board 4, soft goods 3, moulding 3, stock 6 |
| 133 | A tracker with one row per unquoted line | `spec/quoteTracker.ts` | done | 22 rows, every cell empty, `0 sent. 0 priced.` |
| 134 | A test that fails on a price before a reply date | `H1.56` | done | Price A$12.50 with no date fails; removed row fails |
| 135 | A checker: pack, hash, and no closing without a shop | `quote-set`, the twenty-first | done | Closed with no shop fails, and a closed row on an unquoted line fails |
| 136 | A phone read card: what is missing and who can supply it | `quote-read.png`, 2000 x 3022 | done | 22 parts, six shop types, counts, 0 sent |
| 137 | Twenty-five claims re-traced against source | report §20.1 | done | One wrong: fit-pcb-shell margin 4.33 written, 4.30 computed; corrected |
| 138 | Six checkers broken in this pass | `H1.57` | done | counts, evidence-classes, missing-tolerances, structural, phone-legibility, reference-ownership |
| 139 | `V-01` walked end to end | report §20.3 | done | Stack link and quote state named as the gaps |
| 140 | `PN-01` walked end to end | report §20.3 | done | No dimension row names the ref; one test; no quote |
| 141 | No row claims a measurement, a test or a photograph | report §20.4 | done | Six rows that read as a pass are listed with the reason they are not |
| 142 | One final read card | `final-read.png`, 2000 x 2712 | done | Both builds, both masses, 21 sheets, 60 tests, 45/22, four blockers, two decisions |
| 143 | What Heru decides, and what each choice changes | report §20.5 | done | A: send the six emails. B: pick the build |
| 144 | Stop after this commit | this row | done | No new work, no new checkers |

