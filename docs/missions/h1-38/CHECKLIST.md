# H1.39 — continuous product development: baseline and checklist

This file is authoritative. It lists every outstanding requirement, the file that owns it, its
state, and the proof that would close it. It is updated each turn and never rewritten from
memory: a row changes only when a check or a render shows it changed.

## Baseline, checked 2026-12-12

| Item | Value |
|---|---|
| Branch | `mission/h1-20-operational-autonomy` (this chat's branch is `freebuff/54030455d45ef9f3b92fef34`; the tree is checked out on the mission branch and is clean) |
| HEAD at the start of this turn | `89991ba1f63e6b6fe9a369696ead65780e8a914f` — "H1.38: let LÉLU write the analysis herself, and keep the run on record" |
| Commits since H1.38 | none before this turn. `git log` showed `89991ba1` at the tip and no unpushed commit behind it |
| Remotes | not contacted this turn. Nothing has been pushed at any point in H1.37 or H1.38, by standing instruction |
| Working tree at the start | three untracked items only: `tmp/fccache/`, `tmp/fonts/`, `tmp/fonts.conf` (rasterisation fonts). No H1.38 file was modified |
| H1.38 files | 4 documents, 6 drawing sheets, 3 evidence folders, 11 LÉLU files: all still present. Nothing was deleted, moved or overwritten; every change this turn is an in-place edit, listed in the repair log below |
| Commit made this turn | `d67edca74c5be6418233cfedc69077f632cee28b` — the repairs, the checklist, the evidence index, the renders, the tests, the journal and the playbook. Local only |

Verified with `git rev-parse --abbrev-ref HEAD`, `git rev-parse HEAD`, `git log --format='%H %s'`,
`git status --porcelain`.

## The requirement table

States: **done** = the file holds it and a check or render confirms it. **wrong** = present but
contradicted by another part of the package. **missing** = not there. **blocked** = cannot be
closed in this environment, with the reason in the last column.

| # | Requirement | Owner file | State | Proof that would close it |
|---|---|---|---|---|
| 1 | Pendant: visual and structural analysis, labelled by basis | `EEG-PENDANT-SPEC.md` §1, `spec/PendantSpecification.ts` | done | Every `observed` row passes `observedContradiction()`; 21 observed, 3 inferred entries, each with a note naming what is visible |
| 2 | Pendant: complete dimensions with tolerances | `spec/PendantSpecification.ts`, §2 | done | 49 rows, each with unit, tolerance and basis; the 15 unknown rows now carry a measurement plan (target, part, instrument, accuracy) |
| 3 | Pendant: component breakdown with interfaces | `spec/PendantSpecification.ts`, §3 | done | 32 parts, unique refs, every `dependsOn` resolves, every part is installed by an assembly step |
| 4 | Pendant: fabrication, tooling, assembly sequence | §4 | done | 13 fabrication records, 22 steps, 340 min, every step has an operator check |
| 5 | Pendant: electrical block diagram, nets, power, safety | §5 | done | 9 blocks summing to 8.8 mA, 13 nets resolving to blocks, 8.18 h runtime recomputed, 5 safety requirements |
| 6 | Pendant: wearability and ergonomics | §6 | wrong | Sizing rows and mass are now consistent (41.8 g), but contact pressure on skin has no measurement and no wear trial has been run. Closing needs pressure film on the wall pad and a 10-subject contact-impedance study (stage `st-electrode`) |
| 7 | Pendant: bill of materials with costs | §7 | wrong | 32 lines sum to A$132.19 and re-sum correctly, but 0 prices are verified and there is no per-part mass column, so 41.8 g is still an estimate plus one derived line |
| 8 | Pendant: drawings | `sheets/pendant-dimensioned-front.svg`, `-wiring.svg`, `-assembly.svg` | done | The elevation now draws the teardrop path from §2 (dome, tangent sides, R8 point) and each dimension line ends on a drawn feature. Rasterised to PNG and inspected: `evidence/drawings/pendant-dimensioned-front-after.png` |
| 9 | Pendant: testing and validation | §9 | done | 20 tests, 5 of each type, each with a number in its criterion and a failure condition. None has been run: documents are not tests |
| 10 | Pendant: manufacturing plan | §10 | done | 8 stages, 25 weeks, every stage has an exit criterion and depends only on earlier stages |
| 11 | Vest: visual and structural analysis | `SLIME-VEST-SPEC.md` §1, `spec/VestSpecification.ts` | done | 23 observed, 17 inferred entries; the LED lens is now a separate proposed row instead of an over-claimed observed one |
| 12 | Vest: complete dimensions with tolerances | §2 | done | 57 rows with unit, tolerance and basis; 6 unknown rows carry a measurement plan |
| 13 | Vest: component breakdown | §3 | done | 37 parts, unique refs, all dependencies resolve, all installed |
| 14 | Vest: fabrication and assembly | §4 | done | 15 fabrication records, 24 steps, 257 min |
| 15 | Vest: electrical | §5 | done | 11 blocks summing to 55.9 mA, 15 nets, 31.48 h recomputed |
| 16 | Vest: wearability, washing, fit | §6 | wrong | Four sizes and a wash claim exist, but the gel web's behaviour under wash and drape is unvalidated. Closing needs wash coupons (25 cycles at 40 °C) and three hardness coupons |
| 17 | Vest: bill of materials with costs | §7 | wrong | 37 lines sum to A$1 175.20, 0 verified prices, no per-part mass column behind 1 506 g |
| 18 | Vest: drawings | `sheets/vest-dimensioned-front.svg`, `-wiring.svg`, `-assembly.svg` | done | Three sheets generated from the same data; elevation rasterised and readable at 2000 px |
| 19 | Vest: testing and validation | §9 | wrong | 23 tests exist but only 1 is a `manufacturing` test, against 5 for the pendant. Closing needs cell, node and seal tests promoted into the build sequence with pass limits |
| 20 | Vest: manufacturing plan | §10 | done | 8 stages, 48 weeks, exit criteria present |
| 21 | Drawing package: all six sheets drawn from the data, not typed by hand | `scripts/h1-38/render-sheets.mts` | done | Re-running the script reproduces every sheet; the pendant sheet reads its values by dimension id |
| 22 | Drawing package: PNG renders kept with the SVG source | `evidence/drawings/` | done | 3 PNGs at 2000 px with their SVG next to them, plus the pre-repair SVG and PNG as the "before" pair |
| 23 | Validation: structural checks pass on both packages | `src/core/projects/flagship/Specification.ts`, `tests/h1-38-specification.test.ts` | done | Both packages 0 blocker / 0 major / 1 minor (the unverified standards), test suite green |
| 24 | Validation: independent audit of both packages | `VERIFICATION.md` | done | Sections 1–9: what was checked, what failed, what was fixed, what remains |
| 25 | LÉLU reproduction in her own words | `lelu/LELU-REPRODUCTION.md` + 9 stage files | done | 15 399 words, 9 of 9 stages, provider hops logged; two over-claims corrected in place and recorded in `lelu/CORRECTIONS.md` |
| 26 | Final report to the owner | this file, `VERIFICATION.md` §9 | wrong | The report exists but cannot claim a finished product. Closing needs the physical measurements (§2 unknowns), a price run and one bench test per product |
| 27 | Reference images as files, for pixel measurement | none | blocked | The photographs exist only in the chat. Nothing in this workspace can measure them. An upload at `evidence/reference/` with a hash would unlock every `requires-measurement` row that depends on scale |
| 28 | Browser screenshots of the Studio interface | none | blocked | No browser can start here: the Playwright shell needs `libglib-2.0` and there is no root, the cloud browser refuses `127.0.0.1` and `file://`. The measured reason is repeated in `evidence/INDEX.md`; the rasterised SVG renders stand in, labelled as renders |
| 29 | Vest production readiness | `SLIME-VEST-SPEC.md` §0, §6, §9 | wrong | It says prototype stage 1, not production. It stays that way until the gel web is validated: it must not be called production-ready |

## Repairs made this turn

Each one is a contradiction inside the package, found either by a check or by looking at a render.
All are in-place edits under git.

| Repair | What was wrong | What it is now |
|---|---|---|
| **P27 classification** (LÉLU) | A count of three pads labelled `observed`, while the row's own text said one pad is visible | One observed pad (P27) plus a proposed row (P27a). Enforced in code: `observedContradiction()` rejects an observed row whose note names a requirement, a proposal or an inference. The old text is now a test fixture that must fail |
| **Pendant teardrop** | The elevation drew a circle for a body whose row gives a 0.63 aspect | A generated teardrop: R12.5 dome, tangent sides, R8 point. Height, width, point radius, bezel, window, pad, module and bail are all read from §2 by id; every dimension line ends on a drawn feature |
| **3 mm chain link** | A working load of 25 kg (245 N) quoted for a chain whose own wire breaks at 238 N, and a link mass matching no geometry | Loads and masses computed in `evidence/chain-derivation.md`: chain 13.3 g, break 238 N, working load 59 N at 4:1, pull test cut from 200 N to 100 N. LÉLU's 3.2 mm claim is now marked unsupported in her files and in `lelu/CORRECTIONS.md` |
| **21 unknown rows** | Each said "measure it" and nothing more | Each now carries a measurement plan: what to measure, on which part, with which instrument, to what accuracy. Rendered as a table in §2 of both documents, and enforced: a `requires-measurement` row without a plan is a blocker |
| **Window width** | 19 mm wide against a body that is 18.9 mm wide at the window's lower edge, with a 1.6 mm bezel named | The pane is the body inset by the stated bezel: 21.8 mm at the waist, 17.4 mm at the band line, 23.1 mm tall. Contradiction recorded in the row that carried it |
| **Contact count** | PN-15 was 4 pads, but two differential pairs plus a bias path need 5, and the package named four back bores plus one wall contact | 5 pads: one on the wall, four on the back. Cost, pogo count and impedance test updated to match |
| **Runtime** | §2 said 8.2 h, §5 said 8.18 h | 8.18 h in both, and the row says they must agree |
| **Mass** | 38.6 g, of which the chain was understated at 10.1 g | 41.8 g = 28.5 g body + 13.3 g chain, recomputed. Sizing rows, mass test and assembly check follow |
| **Vest LED lens** | A frosted lens labelled `observed` when the sheet shows light, not a lens | The light is observed; the lens is a separate proposed row |
| **Electronics total** | A block sum printed as `8.800000000000002` | Rounded to 8.8 before printing |
| **Five observed rows** | Notes that named another basis for their own number (pendant PN-02, PN-18, PN-19, PN-22, PN-23; vest V-05, V-09, V-13, V-16, V-18) | Either relabelled to the basis the note already admitted, or rewritten to say only what is visible. The validator now fails on this class |

## Open, in priority order

1. **Per-part mass.** The largest mechanical gap: 41.8 g and 1 506 g are totals with no column
   behind them. One `massG` field per BOM line, summed and checked, closes it for both products.
2. **Tolerance stack.** Nobody has added bezel, glass, gasket and back plate to see whether the
   pendant seal closes at worst case. The 1.1 mm wall and 0.6 mm gasket leave very little room.
3. **Vest manufacturing tests.** 1 of 23, against 5 of 20 for the pendant.
4. **Verified prices.** 0 of 69 lines. A request for quotation on the ten dearest lines per product
   converts the estimate into a cost.
5. **Standards.** 8 pendant and 9 vest standards are `to-verify`. No clause text has been read.
6. **The physical measurements.** Blocked on the reference files and on the objects themselves.
