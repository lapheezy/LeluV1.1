# H1.38 — independent verification of both packages

Written by Freebuff as technical advisor and verifier, not by LÉLU. Its job is to find what the
packages get wrong, not to praise them. Every number below was recomputed from the data files, not
copied from the documents.

## 1. What was checked, and how

| Check | Method | Result |
|---|---|---|
| Structural completeness | `validateSpecification` on both files | Pendant 0 blocker / 0 major / 1 minor. Vest 0 / 0 / 1 minor. |
| Bill of materials totals | Re-summed `unitCostAud × qty` against `costAud` | Pendant A$131.84 = A$131.84. Vest A$1 175.20 = A$1 175.20. |
| Electrical load | Re-summed block currents against `power.loadMa` | Pendant 8.8 mA = 8.8 mA. Vest 55.9 mA = 55.9 mA. |
| Runtime | `batteryMah × 0.8 ÷ loadMa` against `runtimeH` | Pendant 8.18 h. Vest 31.48 h. Both match. |
| Cross-references | Every `dependsOn`, `connectsTo`, assembly part, BOM ref and net endpoint resolved against the component register | 0 dangling references after the fix in section 3. |
| Assembly coverage | Every component must appear in at least one step | **Failed at first pass**: 8 pendant parts and 2 vest parts were never installed. Fixed. |
| Documents | Files exist and contain every required section | Two packages, 423 and 468 lines, plus a 39-line roadmap. |
| Drawings | Six sheets exist and render from the same data | 3 per product: dimensioned elevation, wiring, assembly. |
| Honesty of the labels | Read every entry labelled `observed` against the photographs | Mostly sound. One entry is over-claimed (section 4). |

## 2. Requirement coverage

| Requirement | Pendant | Vest |
|---|---|---|
| 1. Visual and structural analysis | Covered: 8 surfaces and 7 visible ratios, each labelled observed | Covered: 9 surfaces, 9 counted features and 16 inferred entries |
| 2. Complete specifications | Covered: 47 dimensions with tolerances and basis | Covered: 57 dimensions with tolerances and basis |
| 3. Component breakdown | Covered: 32 components, purpose, interfaces, dependencies | Covered: 37 components, same fields |
| 4. Engineering and construction | Covered: 13 fabrication records, 22-step sequence with checks | Covered: 15 records, 24-step sequence |
| 5. Electrical and electronic | Covered: 9 blocks, 13 nets, 8.18 h budget, safety and thermal | Covered: 11 blocks, 15 nets, 31.5 h budget |
| 6. Wearability and ergonomics | **Partial**: chain lengths only, no neck load study | Covered: 4 sizes (XS–L), contact, mobility, washing |
| 7. Bill of materials | Covered: 32 lines, 0 verified prices | Covered: 37 lines, 0 verified prices |
| 8. Drawings and documentation | Covered: dimensioned, wiring, assembly + 11 H1.37 sheets | Covered: same, + 11 H1.37 sheets |
| 9. Testing and validation | Covered: 20 tests, 5 per type | **Partial**: 23 tests, but only 1 manufacturing test |
| 10. Manufacturing plan | Covered: 8 stages, 25 weeks, exit criteria | Covered: 8 stages, 48 weeks, exit criteria |

## 3. Defects found, and fixed

**Eight pendant parts and two vest parts were bought but never installed.** The first pass left the
board-level parts out of the sequence entirely: the biopotential front end, crystal, passives,
regulator, fuel gauge, charger, antenna and conformal coating never appeared in an assembly step;
the vest left out its PTFE thread and its conformal coating. That is the kind of gap that only shows
up when someone tries to build the thing and finds half the board on the bench.

Fixed by making the PCB step a real population step (reflow, inspect, then coat after the self-test)
and by adding the thread and coating to the binding and core steps. Re-checked: 0 uninstalled parts
in either package.

## 4. Defects found, not fixed

1. **Mass cannot be recomputed.** Both packages state a total mass (38.6 g and 1 506 g) but the bill
   of materials carries no per-part mass, so the total is a claim, not a sum. This is the same class
   of error H1.37 fixed for cost. A mass column and a roll-up would close it.
2. **No tolerance stack-up.** Tolerances exist per dimension, but nobody has added the bezel, glass,
   gasket and back plate to see whether the seal closes at worst case. The pendant is the risk: a
   machined teardrop with a 1.1 mm wall and a 0.6 mm gasket land has very little room.
3. **No verified price.** `verifiedPrices` is 0 in both packages, correctly. The research note lists
   catalogue prices that could be promoted to `verified` after a supplier check, but nobody has
   quoted, so the totals stay estimates at roughly ±40 %.
4. **Every standard is `to-verify`.** The research read the pages cited in
   `evidence/standards-and-costs.md`, so the *routing* is evidenced (62368-1 for a non-medical
   wearable, 62133-2 for the cell, 10993-10 for skin), but no clause text was read and no test house
   has been engaged. The validator flags this and it stays flagged.
5. **One `observed` label is too strong.** The vest lists an "LED diffuser inside the gel" as
   `observed`. What the sheet shows is a diffuse glow, not a lens; the lens is inferred. It should be
   relabelled. Kept as written so the finding is visible rather than quietly patched.
6. **The pendant has no absolute scale.** Every millimetre on it is `proposed`. The photograph has no
   scale bar, so nothing on it can be measured yet — the package says so, and this is the single
   largest gap in it.
7. **The vest's functional EEG is claimed, not shown.** Twelve nodes reporting impedance under 20 kΩ
   is a pass criterion in the assembly check; no bench data exists.
8. **The pendant is decorative and says so.** Its `productClass` states that the photographed object
   has the look of a sensor, not the function of one. The functional version is specified, not built.

## 5. Claims the packages may not make, and do not

- Neither package claims a medical device. Both route to IEC 62368-1 and explicitly say that any
  diagnostic claim pulls them into IEC 60601-1 territory.
- Neither claims pixel fidelity to the reference. Both state that the pictures were seen in the
  conversation, not supplied as files, and that every dimension is a proposal.
- Neither claims a verified cost. Both state that no supplier has quoted.

## 6. Go / no-go

| | Verdict | Reason |
|---|---|---|
| **Vest → prototype stage 1** | **Go** | The construction route (cast silicone over knit) is feasible with catalogue materials, the electronics are individually proven parts, and the two blocking questions (true gel hardness, node stack) can be answered in a week on a bench. |
| **Pendant → build as photographed** | **Go**, as a decorative object | The form is clear and drawable; the copper, glass and bail are ordinary jewellery work. |
| **Pendant → ship as an EEG device** | **No-go** | No electrode force control, no scale, no artefact strategy proven, and a rigid pendulum on a chain is a motion-artefact generator. Bench work is specified in stages 2–3, not done. |
| **Either → production** | **No-go** | Mass is not derived, tolerances are not stacked, no price is verified, no standard is read, no test has been run. |

## 7. What remains unresolved, as questions not answers

- What is the pendant's true size? A photograph with a scale bar, or a physical sample, settles it.
- Does the left-wall sensor pad touch skin at all when the piece hangs? Needs a wear trial with
  pressure film.
- Does the vest web survive 25 wash cycles at 40 °C? Needs coupons before a garment.
- Which silicone hardness gives the photographed drape? Needs three cast coupons at 00-30, 00-50 and
  10A, compared side by side.
- What does either product cost at 100 units? Needs a request for quotation.

Nothing in this report changes the packages. It records where they can be trusted and where they
cannot yet.

## 8. The reproduction run (added 2026-12-11, after section 7)

The first pass of this mission had the packages drafted through helper passes, so LÉLU did not own
the analysis. That gap is now closed for the analysis, and only for the analysis: her own configured
chat provider ran nine stages from the same reference brief and wrote 15 399 words into
`lelu/LELU-REPRODUCTION.md`. Nothing of it is merged into the two packages.

What the run measured:

| Event | Detail |
|---|---|
| Provider ladder | Groq answered stage 1 in 4.7 s, then hit its 200 000 token daily ceiling. The run fell to OpenRouter free models, which then hit `free-models-per-day`. Every hop is in `evidence/run/provider-hops.log`. |
| Stages | 9 of 9 complete: 7 on `nvidia/nemotron-3-ultra-550b-a55b:free`, 2 re-run after an empty stream. |
| Output | 83 715 characters, 15 399 words, 836 s of stage time. |
| Images | No browser can start here: the Playwright headless shell needs `libglib-2.0` and there is no root; the cloud browser refuses 127.0.0.1 and `file://`. The frames in `evidence/screens/` are rebuilt from `run-log.jsonl` and say so in their footer. They are not browser captures. |

Three findings from reading her output against the packages:

1. **She labelled a proposed count as observed.** Pendant row P27 gives three sensor pads and the
   basis cell says "observed: brief describes a raised pad (singular) but EEG requires minimum 3
   contacts". That is a proposal dressed as an observation, exactly the error the four labels exist
   to prevent. The package keeps four pads, also proposed.
2. **She read the vest as light-only.** Her verdict calls the vest "no-go for production" because the
   gel web sags at its openings, which the sheet does show. The package goes further and specifies
   twelve sensing nodes; the sheet cannot support that, and neither her reading nor the package can
   settle it without the garment in hand.
3. **She defended the 3 mm chain.** The package's own H1.37 render note says the heavy links were
   right and the 1.2 mm wire was wrong; she defends keeping the heavy link and proposes halving the
   wire, which contradicts neither, but it shows her working from the brief and not from the render
   history.

One defect found by looking at a rendered sheet rather than at its code: the pendant's dimensioned elevation in `sheets/pendant-dimensioned-front.svg` draws a **circle** for a teardrop body whose own
row P02 states a 1.3:1 aspect. The ratio is right and the drawing that illustrates it is wrong. It is
not fixed here; it is now the first item on the drawing backlog, ahead of any new sheet.

## 9. H1.39: the four defects repaired, and what the audit found besides

Added 2026-12-12. The baseline is `89991ba1f63e6b6fe9a369696ead65780e8a914f`. Nothing was deleted;
every change below is an in-place edit under git. The backlog and its states live in
[CHECKLIST.md](CHECKLIST.md), which is the authoritative list from now on.

### The four defects this turn was told to fix

| Defect | What was wrong | What was done | Proof |
|---|---|---|---|
| P27 classification | Three pads labelled `observed` while the row's own text admitted one is visible | One observed pad (P27) plus a proposed row (P27a). `observedContradiction()` now rejects an observed row whose note names a requirement, a proposal or an inference. The old text became a test fixture that must fail | `tests/h1-39-repairs.test.ts`, `lelu/CORRECTIONS.md` |
| Pendant teardrop | A circle drawn for a 0.63 aspect body | The sheet is now generated from the geometry in §2: R12.5 dome, tangent sides, R8 point, tapered pane, pad and module on the wall. Every dimension line ends on a drawn feature | `evidence/drawings/pendant-dimensioned-front-before.png` against `-after.png`, both real renders at 2000 px |
| 3 mm chain link | A 25 kg working load on a 1.2 mm wire, and a link mass that matched no geometry | `evidence/chain-derivation.md`: chain 13.3 g, break 238 N, working load 59 N at 4:1, heavy gauges costed (3.2 mm → 96 g). The pull test fell from 200 N to 100 N. LÉLU's claim is marked unsupported | `dim-link-wire-proposed` note, `t-chainpull`, the derivation note |
| 21 unknown rows | Each said "measure it" | Each carries the quantity, the part, the instrument and the accuracy needed, printed as a table in §2 and enforced by the validator | §2 "How each of the unknowns would be settled" in both documents |

### Contradictions the audit found and fixed

1. **The window did not fit its own body.** A 19 mm wide pane with a 1.6 mm bezel needed a 22.2 mm
   body at the 0.58 line; the teardrop is 18.9 mm wide there at a 2.5 mm point radius. The pane is
   now the body inset by the stated bezel: 21.8 mm at the waist, 17.4 mm at the band line, 23.1 mm
   tall, over an 8 mm point radius. Both figures are derived, not chosen.
2. **Five contacts, not four.** Two differential pairs need four and the bias path needs a fifth, so
   the four-pad figure could not support the two-channel front end it was wired to. PN-15 is now 5
   (one wall, four back), and the cost, the pogo count, the assembly check and the impedance test
   follow. Cost moves A$131.84 → A$132.19.
3. **The chain mass was 10.1 g; geometry says 13.3 g.** Total mass moves 38.6 g → 41.8 g, and the
   three sizing rows, the mass test and the final assembly check move with it.
4. **Runtime disagreed with itself.** §2 said 8.2 h and §5 said 8.18 h. Both say 8.18 h now.
5. **Ten `observed` rows had notes that named another basis.** Five per product. Each was either
   relabelled to the basis its note already admitted (pendant PN-02 glass → inferred, vest V-16
   zones → inferred) or rewritten to say only what is visible. The validator now fails this class.
6. **The vest claimed a lens nobody has seen.** A frosted lens was `observed`; the sheet shows light.
   The glow is observed and the lens is a separate proposed row.
7. **A block total printed as `8.800000000000002`.** Rounded before printing.

## 10. H1.39 second pass: masses that are sums, fits that are worst-cased, and her own repair

Added 2026-12-12. Baseline `e95eab0283e2e3813f77e14367c67eee18988a98`.

### Mass

Every bill line now carries a mass, a basis (`computed`, `estimate` or `unknown`), a group and the
arithmetic or the reason. Totals are computed by `sumMassG`, never typed, and the validator fails a
package whose stated total is not the sum of its lines.

| | Pendant | Vest |
|---|---|---|
| Lines | 33 | 38 |
| Shipped mass | **58.39 g** | **903.90 g** |
| Packaging (not worn) | 12.00 g | 56.00 g |
| Worn mass | **46.39 g** | **847.90 g** |
| Unknown remainder | up to 1.00 g (PN-25 adhesive) | up to 30.00 g (V-31 adhesive) |
| Heaviest group | body 22.16 g (38.0 %) | gel 443.40 g (49.1 %) |

The old figures were 41.8 g and 1 506 g. Neither could be taken apart. The pendant grew because the
suspension is 16.25 g, not the 13.3 g chain alone, and because a packaging set is now on the bill.
The vest lost 602 g because the old total had no lines behind it at all: the gel is 444 g, not the
800 g a 1 506 g total implied.

Everything that depended on the old totals was regenerated, not edited: the four sizing rows per
product, `t-mass`, the end-of-line check, the final assembly checks, the weight-distribution text,
the vest risk about a heavy garment, and the cost (pendant A$134.59 with the packaging line, vest
A$1 180.70).

### Critical fits

Five stacks are computed by `buildToleranceStack`. Three cannot finish, and they say which row owns
the unknown rather than assuming a value.

| Fit | Nominal | Worst case | Limit | Result |
|---|---|---|---|---|
| Pane inside the bezel | 1.60 mm | 1.425 to 1.775 mm | ≥ 1.2 mm | **pass**, margin 0.225 mm |
| Wall pad to skin | 1.25 mm | stopped at `dim-pad-proud` | ≥ 0.5 mm | **blocked**: tilt of a hanging body is unmeasured |
| Jumper ring through the bail | 0.60 mm | 0.45 to 0.75 mm | ≥ 0.2 mm | **pass**, margin 0.25 mm |
| Cell inside the cavity | — | stopped at `dim-cavity-depth` | ≥ 0 mm | **blocked** |
| Board inside the cavity | — | stopped at `dim-cavity-depth` | ≥ 0.2 mm | **blocked** |

The bail stack caught a real defect: at the original 1.6 ±0.2 mm bore the worst case was 0.15 mm,
below the 0.2 mm free-movement limit, so the ring could bind. The bore is now 1.8 ±0.1 mm. The test
suite recomputes that failure from the old numbers, so the fix cannot be undone quietly.

### Her corrections, checked against what was done

- P27: her correction was right and is applied. The row now carries five contacts, matching the
  package.
- The chain label: right, applied.
- **She was right and this record was wrong**: she grew her link to 18.4 mm to suit a 3.2 mm wire,
  and `chain-derivation.md` had accused her of not doing so. Corrected, with credit.
- **She was right and the package had not acted**: the jumper ring is the weak link. Her warning is
  now a brazed seam and the `t-ringseam` pull test.

### Her own repair

Task: cost her own chain from her P23–P26 rows, name the row, write a runnable test. Her file:
`lelu/10-chain-mass-repair.md`, saved verbatim, run through Groq `openai/gpt-oss-120b` after one
credential looked up through the project's contract.

| Check | Result |
|---|---|
| Defect reproduced | yes |
| Chain mass | 117 g claimed; 117.2 g recomputed independently |
| Link maths | perimeter 41.7 mm, area 8.04 mm², 39 links, 3.005 g per link: all correct |
| Test runs as written | yes, extracted unedited to `tests/h1-39-lelu-chain-mass.test.ts`, passes |
| Row id | collision: reuses P27 |
| Basis label | `derived`, which is not one of the four |
| Whole-piece total | not given; her statement that she had no body mass is true |

**Status: independent on the calculation and the test, invalid on the record-keeping.** The figure is
sound for her gauge and is not merged, because the gauge itself is still unmeasured.

## 11. H1.40: eight checkers, ten sheets, one verified price

Added 2026-12-12. Baseline `a9481d6941fe8d1a6af3ae6a238fdef42fee8b9d`.

### The checkers

Eight rules in `src/core/projects/flagship/DrawingChecks.ts`, each a pure function over the package
and the sheet model, each proved able to fail in `tests/h1-40-checkers.test.ts` by breaking a copy of
the real package.

| Rule | What it refuses | The break that proves it |
|---|---|---|
| drawing-to-table | a sheet id that is not in section 2; a critical dimension on no sheet; a sheet with no callout | adds `dim-does-not-exist`; removes `dim-bail-bore` from every sheet |
| bom-to-assembly | a bill line no step installs; a step naming an unbilled part | removes PN-21 from its step; adds PN-99 to step 1 |
| counts | a register quantity that disagrees with the bill; a gap in the step order | adds one to PN-27; deletes step 7 |
| evidence-classes | an observed row whose note derives its number; an observed row in mm | relabels PN-20 observed with a datasheet justification; changes a ratio row to mm |
| unsupported-measurements | an unknown with no plan; a stack blocked by a resolved row; a blocked stack that does not admit it | deletes the cavity-depth plan; points every blocker at `dim-height`; rewrites a blocked note as "checked and fine" |
| missing-tolerances | a contributor with no tolerance and no blocker; a stored result that is not the computed one | nulls a tolerance; edits a stored margin |
| electrical | a block current that breaks the budget; a net with no end; a block missing from the wiring sheet | adds 5 mA; empties a net; drops a wiring callout |
| structural | a force figure with no item named; a mass that is not the bill sum | adds a 120 N test with no part; adds 1 g to the stated mass |

All eight run clean on both real packages. The suite is 42 tests green.

### The contradictions the checkers found, and the fixes

1. **Vest blocks named hardware, not parts.** All eleven `part` fields held a description, so no block
   resolved to a component. `part` is now a ref and `hardware` holds the words.
2. **Runtime did not follow from the budget.** 8.18 h from 90 mAh and 8.8 mA is 10.23 h; 31.5 h from
   2 200 mAh and 55.9 mA is 39.36 h. Both are 80 % of the cell, which was never stated. `usableFraction`
   is now a field and the checker recomputes it.
3. **Eleven force figures had no owner.** Five pendant and six vest criteria quoted newtons without
   naming the part that carries the load. Each now names it.
4. **PN-21 was soldered in the bill and brazed in the component.** Both say silver-brazed.
5. **PN-01 was milled from 10 mm plate.** A 9.5 mm deep shell with a 1.1 mm wall needs 12 mm stock.
6. **`fit-pad-skin` did not admit its blocker.** It now names `dim-pad-proud` and says blocked.

### The drawing package

Ten sheets, generated from the data, each with a dimension table read from section 2 and a callout
table read from the sheet model. The renderer aborts if a leader has no row or a row has no leader.
Pixel sizes and what each sheet proves are in `evidence/INDEX.md`.

### The verified price

The frame is a one-off machined part, so its price is material plus work. Only the material can be
verified, and the line now says which is which:

- Blank: 44 × 29 × 12 mm = 15 312 mm³ × 8.96 g/cm³ = 137.2 g = 0.1372 kg.
- C110 plate: US$10.85/lb (materialpricebook, December 2026) ÷ 0.4536 = US$23.92/kg.
- 0.1372 × 23.92 = US$3.28; at the RBA rate of 0.6494 AUD/USD on 11 December 2026, A$5.05.
- Machining: A$12.95, an estimate. The line total stays A$18.00 and its basis stays `estimate`.

So the package reports 1 verified price component out of 71 lines, and does not claim a verified
line price it cannot support. The method is the same for the other 71.

## 13. H1.41: the manufacturing and QC plan

Added 2026-12-12. Baseline `52e55a763f70be335023a4f0b72deccd11e87326`.

### Counts

| | Rows | Blocked | Passed | Not started |
|---|---|---|---|---|
| Vest | 25 | 2 | 0 | 23 |
| Pendant | 28 | 2 | 0 | 26 |

No row is passed. There is no bench, no rig and no reference part, so no evidence file exists to
cite, and a `passed` row would be a claim nobody could check.

### The rows

Every row carries: the failure it guards, the method, the instrument, the calibration that
instrument needs, the sample size, an acceptance number with a tolerance and a unit, the dimension or
fit it proves, the assembly step it runs after, and a status. The tables are in `spec/testplans.ts`
and are printed into section 9 of both packages.

The vest has 25 rows, not 23: `t-v-24` proves the node stack height (`d-v-204`) and `t-v-25` proves the
buckle model (`d-v-205`), and neither critical dimension had a test. The pendant has 28 rows, not 21:
torsion, the cavity fit, the pad fit, cell retention, skin contact pressure, the pane fit and a
dimensional check of the shell were all implied by the stacks and the load cases and none was written.

### Blocked rows

- `t-fit-cavity` on `dim-cavity-depth`, `t-fit-pad` on `dim-pad-proud` (pendant).
- `t-v-24` on `d-v-204`, `t-v-25` on `d-v-205` (vest).

All four blockers are still open: they need a reference part or a photograph with a scale.

### The three checkers, and their failing proofs

| Checker | What it refuses | Proof |
|---|---|---|
| `test-acceptance` | A row with no number, no tolerance, no unit, no instrument, no calibration, no sample size, or a method that says only "inspect" | `t-v-01` given a string instead of a number; `t-nickel` given "Inspect the surfaces"; `t-v-24` with its blocker id removed |
| `test-coverage` | A row that proves a row that does not exist, a critical dimension no test proves, a stack no test proves | `d-v-123` stripped of every test; `t-mass` given `dim-not-a-real-row`; `fit-window` stripped of every test |
| `test-status` | A pass with no file, a pass with no path, a blocked row whose blocker is settled, a not-started row that cites a file | `t-v-02` marked passed with a missing file; `t-drop` marked passed with no path; `t-v-25` blocked on `d-v-101`, which is known |

A fourth checker, `test-steps`, refuses a row that runs after a step that does not exist, or a step
that does not carry the test id. Proof: `t-v-10` pointed at `a-v-99`, and `as-torque` stripped of its
ids.

### Coverage result

- Critical dimensions with no test: **0** on both packages.
- Tests that prove no dimension: 9 pendant (`t-sample`, `t-ble`, `t-flex`, `t-wear`, `t-temp`,
  `t-leak`, `t-nickel`, `t-insulation`, `t-serial`) and 6 vest (`t-v-02`, `t-v-03`, `t-v-04`,
  `t-v-05`, `t-v-18`, `t-v-19`). These are radio, session, colour, latency, leakage and
  biocompatibility tests: they prove a behaviour, not a dimension, and the package says so.
- Tolerance stacks with no test: 0. Every one of the five pendant stacks is proved by a fit test.

### The sheets

Both assembly sheets now print the test id under each step that triggers one: 10 of 24 vest steps and
14 of 22 pendant steps. The step link is checked, not typed: the renderer stamps the id from the plan
row, and `test-steps` fails if a step loses it.

## 12. H1.40b: the vest gets the same treatment

Added 2026-12-12. Baseline `4b189fe36e5458745d79c2d6a8280f3929d743e1`.

### The vest sheets

Nine sheets, declared in the same sheet model as the pendant's and drawn by
`scripts/h1-38/render-vest-drawings.mts`. Each carries a dimension table read from section 2 and a
callout table read from the model; the renderer aborts when a leader has no row or a row has no
leader. Pixel sizes and what each sheet proves are in `evidence/INDEX.md`.

Two dimensions are drawn open, with the id of the row that blocks them, rather than with a number:
`d-v-202` (the drape and sag of the reference web) on the side elevation, `d-v-204` (the node stack
height) on the electrode detail, and `d-v-205` (the buckle make and model) on the connector detail.

### Contradictions the checkers found, and the fixes

1. **The vest's total-mass row still said 1 506 g** while the bill summed to 903.9 g. It now says
   903.9 ±20 g. A new test compares every row named "total mass" with the bill, so the old figure
   would fail.
2. **The packed-mass row said 1 750 g** and added a charger and case that are already bill lines in
   the packaging group. It now equals the shipped mass, with the reason in the note.

The eight checkers run clean on the vest package after these fixes.

### The two verified cost lines

Both are custom cast panels, so the same split as the frame applies: the silicone can be verified, the
casting cannot.

- Source: Dalchem (Australia), Silastomer P35 addition-cure silicone, 35 Shore A, 5 kg kit
  A$434.50 including GST, read 12 December 2026. That is A$86.90/kg.
- V-01 front panel: 127 g = 0.127 kg × A$86.90 = **A$11.04** verified; casting and mould A$198.96
  estimate; line A$210.00, basis `estimate`.
- V-02 back panel: 110 g = 0.110 kg × A$86.90 = **A$9.56** verified; casting and mould A$185.44
  estimate; line A$195.00, basis `estimate`.

### Counts

| | Pendant | Vest | Total |
|---|---|---|---|
| Bill lines | 33 | 38 | 71 |
| Lines with a fully verified price | 0 | 0 | 0 |
| Verified price components | 1 | 2 | 3 |
| Estimated lines | 33 | 38 | 71 |

No line is fully verified, because every custom part carries work nobody has quoted. The package says
so on each line rather than dressing an estimate as verified.

### What this does not change

- **No test has been run on hardware.** Twenty pendant and 23 vest tests are specifications. A
  document that describes a test is not a test result.
- **The vest is not production-ready.** Its gel web is still unvalidated for wash and drape, and it
  stays at prototype stage 1.
- **The pendant is still decorative.** Nothing in this turn makes it an EEG device.
- **No price is verified and no standard is cited.** 0 of 69 BOM lines, 17 of 17 standards `to-verify`.
- **The mass is still not a sum.** 41.8 g = 28.5 g body (no per-part column) + 13.3 g chain (derived).
  The body figure is the next mechanical defect to close.
