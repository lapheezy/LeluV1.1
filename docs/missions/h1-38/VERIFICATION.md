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

One defect found by looking at a rendered sheet rather than at its code: the pendant's dimensioned
elevation in `sheets/pendant-dimensioned-front.svg` draws a **circle** for a teardrop body whose own
row P02 states a 1.3:1 aspect. The ratio is right and the drawing that illustrates it is wrong. It is
not fixed here; it is now the first item on the drawing backlog, ahead of any new sheet.
