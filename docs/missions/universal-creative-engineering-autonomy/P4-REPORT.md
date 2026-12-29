# Universal Creative & Engineering Autonomy — P4 Report

**Status: P4 complete. Code, tests, evidence and journal are in commit `059cf7ab4f286660eda174a082e9048aed2c3baa`; this report is in the same pushed branch.**

## Base

- Branch: `mission/universal-creative-engineering-autonomy`
- Parent: `1a0af16c730ff5b72c1bb5bf1b50e6c4702b7825` (accepted P3 head)
- H1-59 branch `mission/h1-59-universal-visual-engineering` was not checked out, merged or changed.

## What changed

1. **`src/core/projects/reference/Reference.ts`**
   - Takes one `ReferenceInput` (existing repo image, stated measures, notes, measurement config) and writes one `ReferenceRecord`.
   - Keeps `stated`, `measured` and `unknown` as three separate maps. No key appears in two maps.
   - Every stated or measured number carries unit, source and confidence. Every unknown has `value: null`, unit, source, confidence `unknown`, a reason and a way to settle it.
   - Vest measured values come from plain pixel work on the current-branch clean mask (right half, x offset 640, 624 x 825): widest row 585 px, scale `405 / 585 = 0.6923 mm/px`, silhouette `624 x 825 px = 432 x 571.15 mm`, and 18 enclosed openings (area >= 200 px).
   - Pendant measured values come from plain pixel work on the current-branch front image: copper body `1150 x 1701 px`, height/width ratio `1.4791`, copper bezel widths `71 px` and `69 px` at shoulder row y=1900 (mean `70 px`, `0.1176` of the `595 px` row span). Absolute millimetres stay unknown because the photograph has no scale.
   - Vest values that exist only on H1-59 stay unknown and say so: `vestDepthMm` (202.5 mm), `wallThicknessMm` (1.5/3.5 mm), `backOpeningCount` (14) and `backArcMm` (490 mm). They are marked `onlyOnH159: true`. No H1-59 value is used in the vest spec.
   - `renderReferenceOverlay` draws the traced outline over the reference image as a PNG using the existing `src/core/asre/image/png.ts` codec.

2. **`src/core/projects/reference/Spec.ts`**
   - Takes a `ReferenceRecord` plus family and produces both structures the existing engines read: `FlagshipSpec` through `flagship/Spec.ts` `buildSpec`, and a `ProductSpecification` derived from `VestSpecification.ts` or `PendantSpecification.ts`.
   - Every binding in `fields` points to `stated.<key>` / `measured.<key>` or to a chosen default with a note that says it is a choice, not a reference measurement.
   - Vest binds `vestLengthMm` to `measured.silhouetteHeightMm` (571.15 mm); other engine params and `d-v-101`/`d-v-102` use explicit chosen defaults from the existing `VEST_PARAMS` / `VestSpecification.ts`.
   - Pendant engine params use explicit chosen defaults from existing `PENDANT_PARAMS`. The pendant's copper bezel is used: `productSpecification.dimensions.dim-bezel-width` gets the existing `PendantSpecification.ts` `dim-proposed-bezel` chosen default `1.6 mm` (tolerance ±0.1 mm, basis `proposed`), binding back to `unknown.bezelWidthMm` with a note that says it is a design choice.
   - `validateAdaptedSpec` refuses a field that asks for a value the reference marks unknown without a chosen default. `assertSpecValid` and strict `adaptReferenceToSpec` throw `SpecRefusedError`. The negative test forges a `dim-bezel-width` binding to `unknown.bezelWidthMm` without a chosen default and proves refusal; with `useEngineDefaults: false` the adapter refuses and the non-strict result leaves `dim-bezel-width` null (no silent default).

3. **Proof script and tests**
   - `scripts/p4-reference-proof.ts` runs the real functions over the existing repo images and writes the evidence.
   - `tests/p4-reference-spec.test.ts` has 6 tests through the real functions: vest record separation and H1-59 unknowns, pendant bezel pixels and absolute unknowns, overlay PNG output, vest adapter provenance, pendant copper bezel default, and the negative unknown-rule test.
   - `.gitignore` gets one narrow exception for `src/core/projects/reference/` so P4 source files are tracked while `reference/` caches stay ignored.

## Evidence and real runs

Command: `npx tsx scripts/p4-reference-proof.ts` — exit 0.

Under `docs/missions/universal-creative-engineering-autonomy/evidence/p4/`:

- `vest-reference-record.json` — `reference-vest-h1-58`
- `pendant-reference-record.json` — `reference-pendant-h1-58`
- `vest-spec.json` — flagship hash `48214550`, validation passed, 14 bound fields (1 reference, 13 chosen defaults)
- `pendant-spec.json` — flagship hash `9844569c`, validation passed, 14 chosen-default bound fields
- `vest-overlay.png` — 624 x 825 traced mask outline over the front crop
- `pendant-overlay.png` — 1300 x 1780 traced copper silhouette over the body crop
- `overlay-observations.md` — the overlay fit notes
- `run-summary.json` — proof-run summary and validations
- `logs/` — typecheck and test logs

### Overlay observations (looked at the generated PNGs)

- **Vest:** The cyan traced outline follows the outer gel edge, shoulder straps, hem drips and 18 open bays closely across the front crop. It does not show depth behind the wearer or the hidden back panel, and the hand-cut mask edge makes small stair-steps on a few openings.
- **Pendant:** The cyan outline follows the copper teardrop body, bottom point, left EEG SENSOR pad, right micro-controller module and top bail ring closely. It stops at the outer copper silhouette: it does not trace the inner copper bezel edge, the black inset face or the chain links above the bail.

## Checks

`npm run typecheck` (`tsc -b --force`): **exit 0** (`logs/typecheck.log`).

| Suite | File | Tests | Pass | Fail | Skipped | Exit |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| P4 reference + spec | `tests/p4-reference-spec.test.ts` | 6 | 6 | 0 | 0 | 0 |
| Flagship | `tests/h1-36-flagship.test.ts` | 14 | 14 | 0 | 0 | 0 |
| Development | `tests/h1-37-development.test.ts` | 20 | 20 | 0 | 0 | 0 |
| Specification | `tests/h1-38-specification.test.ts` | 12 | 12 | 0 | 0 | 0 |
| Repairs | `tests/h1-39-repairs.test.ts` | 9 | 9 | 0 | 0 | 0 |
| Checkers | `tests/h1-40-checkers.test.ts` | 32 | 32 | 0 | 0 | 0 |
| Test plan | `tests/h1-41-testplan.test.ts` | 19 | 19 | 0 | 0 | 0 |
| Reference pipeline | `tests/lelu-reference-pipeline.test.ts` | 6 | 4 | 0 | 2 | 0 |
| References | `tests/references.test.ts` | 11 | 10 | 0 | 1 | 0 |
| Self-awareness / journal | `tests/self-awareness.test.ts` | 11 | 11 | 0 | 0 | 0 |

**Total: 140 tests, 137 pass, 0 fail, 3 skipped; every suite exit 0. New failures: 0.** The pre-existing P0 failures were not touched.

## Remaining for P5

- H1-59 is not merged. The vision-model reference reading waits for that merge.
- After the owner accepts and merges H1-59, P5 can add the vision-model pass and replace the vest unknowns marked `onlyOnH159` with values from the accepted merged evidence: depth 202.5 mm, wall 1.5/3.5 mm, 14 back openings and 490 mm back arc (plus the physical vest measurements still listed in `unknown`).
- Pendant absolute millimetres, wall depth, back sensor geometry and mass still need physical measurement or a scaled photograph; the copper bezel is currently the explicit chosen default 1.6 mm from the existing package.
