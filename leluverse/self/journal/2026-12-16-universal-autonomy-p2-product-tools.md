---
date: 2026-12-16
title: Universal autonomy P2 — workshop and flagship product tools
by: Buffy
commits: 0dbb75af
playbooks:
---

I exposed the existing product engines as thin tools without adding an engine or
copying engine logic. `WorkshopTools.ts` calls `Fashion.ts`, `Second.ts`,
`Copper.ts`, `Visual.ts` and `Workshop.ts` through `workshop.fashion.variation`
and `workshop.jewellery.variation`. `FlagshipTools.ts` calls
`PendantSpecification.ts`, `VestSpecification.ts`, `Spec.ts`, `Engineering.ts`
and `Drawings.ts` through `flagship.product` and `flagship.variant`. Both are
registered in `Bootstrap` and `ToolDispatcher`, have capability profiles and
hints, and are gated by the same dispatcher scope and autonomy checks.

Variants carry structured axes and lineage: each record has its `id`, `parent`,
preserved engine identity (`domain` and `title` for workshop; `FlagshipSpec`
id and title for flagship), `axes`, `changedAxes` and `axisChanges`. A child
inherits unchanged axes, cannot change workshop generation, and is refused
before any file is written if its identity would move or its axes fall outside
the existing engine ranges. Every valid run writes real `spec.json`,
`bom.json`, `mass.json`, `drawing.svg` and `variant.json` files.

Small choices: the new families are `jewellery` and `flagship`; Fashion
Designer gets both fashion and jewellery, Jewelry Designer gets jewellery, and
the product-design `designer` template gets `flagship` only. Workshop axes are
generation, stage, version, temperatureC, interfaceMm (generation 1), revision
(generation 2), colorway and configuration for fashion; generation, stage,
version, finish and configuration for jewellery. Flagship axes are validated
against the existing `rangesFor(product)`. The default output root is
`artifacts/product-variants`.

The real-dispatcher evidence is in
`docs/missions/universal-creative-engineering-autonomy/evidence/p2/`: the
fashion chain `fashion-v1-attempt` → `fashion-v2-corrected` →
`fashion-v3-retained` keeps `fashion — Modular winter coat, Mk 1`, and the
jewellery chain `jewellery-v1-attempt` → `jewellery-v2-corrected` →
`jewellery-v3-retained` keeps `jewelry — Coiled bail pendant, Mk 2`.
`MEASUREMENTS.md` has the opened-file numbers: fashion mass 1229.5 g → 1343.6 g
→ 1421.2 g with 16 BOM quantities and drawings 6898/7421/7597 bytes; jewellery
mass 5.5 g → 5.8 g → 7.1 g with 14 BOM quantities and drawings
4266/4275/4275 bytes. The new `tests/p2-product-variants.test.ts` proves the
real dispatcher in-scope calls and refusals, including refusal with an approval
id; all out-of-scope calls were refused and wrote nothing.

I also repaired a P1-exposed coverage gap in `tests/h1-41-testplan.test.ts`:
the corrected `checkTestCoverage` now validates `spec.toleranceStacks`, and the
existing vest test plan had no proof links for its six existing stacks. I
linked six existing vest tests to those existing stacks in `VEST_TEST_PLAN`.
No vest dimensions, masses, prices, fits or benchmark values changed, and the
H1-59 model work was not started.

Checks: typecheck exit 0. Workshop batch 70/70 exit 0; flagship batch 106/106
exit 0; atelier 12/12 exit 0; agent suite 129 tests, 128 pass, 1 skipped, exit
0; P1/P2/integrity batch 19/19 exit 0. Total 335 passing, 0 failing, 1 skipped.
The 15 recorded P0 failures were not touched.
