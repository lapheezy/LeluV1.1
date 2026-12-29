# Universal Creative & Engineering Autonomy — P2 Report

**Status: P2 complete and pushed.** Code, tests, evidence and journal are in commit `be83cf2a85ae3064b9a2a6c4e9d107da61bbfc76`. This report is a separate commit.

## Base

- Branch: `mission/universal-creative-engineering-autonomy`
- Parent: `0dbb75af91b8e837e4abb25ab4b4763c6c12c428` (accepted P1 head)
- Starting remote: `0dbb75af..be83cf2a` on `mission/universal-creative-engineering-autonomy` (ordinary push, no force)

## What changed

1. **Thin workshop tools** in `src/core/projects/workshop/WorkshopTools.ts`
   - `workshop.fashion.variation` — calls existing `designFashion` / `designFashionSecond` (`Fashion.ts`, `Second.ts`), `renderDesign` (`Visual.ts`) and `lessonFor` (`Workshop.ts`).
   - `workshop.jewellery.variation` — calls existing `designCopper` / `designCopperSecond` (`Copper.ts`, `Second.ts`), `renderDesign` and `lessonFor`.
   - No engine logic is copied and no new engine was added.
2. **Thin flagship tools** in `src/core/projects/flagship/FlagshipTools.ts`
   - `flagship.product` — reads the existing `PENDANT_SPECIFICATION` / `VEST_SPECIFICATION` package and uses `buildSpec`, `engineeringPackage` and `flagshipDrawings` from `Spec.ts`, `Engineering.ts`, `Drawings.ts`.
   - `flagship.variant` — runs `buildSpec` with axes checked against the existing `rangesFor(product)`, keeps the existing `FlagshipSpec` product id/title, and writes the package files.
3. **Registration, metadata and scopes**
   - Registered both tool sets in `Bootstrap.ts` and `ToolDispatcher.ts`.
   - Added `jewellery` and `flagship` families and exact tool-family overrides in `CapabilityFamilies.ts`; updated prefix metadata.
   - Added capability profiles for all four tools in `CapabilityProfiles.ts`; extended `FAMILY_HINTS` and added hint terms for variation, lineage, BOM/drawing, jewellery and product design in `ToolSchemas.ts`.
   - Fashion Designer gets fashion and jewellery; Jewelry Designer gets jewellery; the product-design `designer` agent gets `flagship` only. Other agents remain narrow.
   - `AutonomyGate`, capability activation and approval gates are unchanged. Scope is still checked before approval consumption.
4. **Structured axes and lineage**
   - Every variant records `id`, `parent`, preserved product identity, `axes`, `changedAxes` and `axisChanges` with `{ from, to }`.
   - Workshop identity is the existing engine `DesignAttempt.domain` + `title`; flagship identity is the existing `FlagshipSpec.id` + `title`. A child whose identity would move is refused before any file is written. Workshop generation cannot change on a child.
   - Every valid workshop variant writes `variant.json`, `spec.json`, `bom.json`, `mass.json` and `drawing.svg` under `outputRoot/<id>/`.
5. **P1-exposed flagship test repair**
   - The first flagship run exposed `tests/h1-41-testplan.test.ts` failing because P1's corrected `checkTestCoverage` now validates `spec.toleranceStacks`, and the existing vest test plan had no proof links for its six existing stacks.
   - Added proof links from existing tests to existing stacks in `VEST_TEST_PLAN` (`t-v-01` → `fit-v-node-skin`, `t-v-06` → `fit-v-module-dock`, `t-v-07` → `fit-v-gel-liner`, `t-v-09` → `fit-v-seam`, `t-v-13` → `fit-v-buckle`, `t-v-32` → `fit-v-joint`).
   - No vest dimensions, masses, prices, fits or benchmark values changed. The H1-59 model work was not started.

## Small choices made

- Tool ids: `workshop.fashion.variation`, `workshop.jewellery.variation`, `flagship.product`, `flagship.variant`.
- New capability families: `jewellery`, `flagship`. `flagship` tools use the `flagship` family only, so a fashion-scoped agent cannot call them through its existing `product` family.
- Product-design agent is the existing `designer` template; it is the only template given `flagship`.
- Workshop axes: fashion supports `generation` (1 or 2), `stage` (attempt, corrected, retained), `version`, `temperatureC`, `interfaceMm` (generation 1), `revision` (generation 2), `colorway` (midnight, moss, sand) and `configuration` (shell, capelet, gilet, full, gilet-alone); jewellery supports `generation` (1 or 2), `stage` (attempt, corrected, retained; generation 1 refuses retained), `version`, `finish` (copper, oxidised, brass) and `configuration` (oval, round).
- Flagship axes are the existing `Spec.ts` ranges; no values were invented or changed.
- Default output root for all four tools is `artifacts/product-variants`. A variant directory has five files; `flagship.product` writes four (spec, BOM, mass, drawing) and no variant record.
- Evidence chains use the existing engine identities: fashion generation 1 (`Modular winter coat, Mk 1`) and jewellery generation 2 (`Coiled bail pendant, Mk 2`).

## Verification (real runs, no mocks)

`npm run typecheck` (`tsc -b --force`): **exit 0, 0 errors**.

| Run | Files / scope | Tests | Pass | Fail | Skipped | Exit |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Workshop | h1-32, h1-33, h1-34, h1-35, fashion-scenario, fashion-sewing | 70 | 70 | 0 | 0 | 0 |
| Flagship | h1-36, h1-37, h1-38, h1-39-repairs, h1-40, h1-41 | 106 | 106 | 0 | 0 | 0 |
| Atelier | atelier, atelier-tools | 12 | 12 | 0 | 0 | 0 |
| Agents | agent-bounds, agent-cognition, agentic-execution, agentic-live, asre-agent-tools, deploy-pull-agent, engineering-agent, live-agent | 129 | 128 | 0 | 1 | 0 |
| P1/P2/integrity | p1-capability-scope, p2-product-variants, workforce-registration-integrity | 19 | 19 | 0 | 0 | 0 |

**Total targeted: 336 tests, 335 pass, 0 fail, 1 skipped, all batches exit 0.** The 15 recorded P0 failures were not touched.

### New real-dispatcher test

`tests/p2-product-variants.test.ts` (6 tests, all pass) drives the real `ToolDispatcher`, real `ToolRegistry` and real engines for:

- three linked fashion variants and three linked jewellery variants, with preserved identity and files read back;
- flagship product and two linked flagship variants for the pendant package, with preserved `eeg-pendant` identity and files read back;
- family/scope routing and hints;
- out-of-scope refusals and no files written.

### Negative tests and outcomes

- Out-of-scope `flagship_variant` with the fashion scope: **refused** with `outside this agent's capability scope` and `Nothing was executed`; no files written.
- Out-of-scope `workshop_fashion_variation` with the designer scope **and an approval id**: **refused before approval consumption**; no files written.
- Out-of-scope `workshop_jewellery_variation` with the builder scope: **refused**; no files written.
- Out-of-range flagship axis `wallMm=99`: **refused** as outside `[0.8, 2]`; no files written.

### Variant evidence written

All under `docs/missions/universal-creative-engineering-autonomy/evidence/p2/`:

- `fashion-v1-attempt/` — parent `null`, identity `fashion — Modular winter coat, Mk 1`, changed `temperatureC`; 1229.5 g, 4 BOM components / 16 quantities, 6898-byte SVG.
- `fashion-v2-corrected/` — parent `fashion-v1-attempt`, same identity, changed `colorway, stage, temperatureC`; 1343.6 g, 4 BOM components / 16 quantities, 7421-byte SVG.
- `fashion-v3-retained/` — parent `fashion-v2-corrected`, same identity, changed `colorway, stage, temperatureC`; 1421.2 g, 4 BOM components / 16 quantities, 7597-byte SVG.
- `jewellery-v1-attempt/` — parent `null`, identity `jewelry — Coiled bail pendant, Mk 2`, changed none; 5.5 g, 5 BOM components / 14 quantities, 4266-byte SVG.
- `jewellery-v2-corrected/` — parent `jewellery-v1-attempt`, same identity, changed `finish, stage`; 5.8 g, 5 BOM components / 14 quantities, 4275-byte SVG.
- `jewellery-v3-retained/` — parent `jewellery-v2-corrected`, same identity, changed `finish, stage`; 7.1 g, 5 BOM components / 14 quantities, 4275-byte SVG.

Each directory contains `variant.json`, `spec.json`, `bom.json`, `mass.json` and `drawing.svg`. `variant-records.json` holds all six records; `measurements.json` and `MEASUREMENTS.md` hold the numbers opened from those files (including spec quantities, BOM counts, mass limits and drawing geometry/SVG text); `test-summary.json` and the `tests-*.txt` / `typecheck.txt` files hold the check results and logs.

## Remaining for P3

- Vest values remain for P3 and are blocked on the accepted H1-59 model. No vest benchmark values were run or changed in P2.
- The `flagship.variant` tool accepts `slime-vest` through the existing ranges, but the P2 evidence runs intentionally used only the pendant package to avoid starting vest values.
- The 15 pre-existing P0 test failures remain untouched for the final report.
