---
date: 2026-12-16
title: Universal autonomy P4 — reference records, overlays and spec adapters
by: Buffy
commits: 1a0af16c
playbooks:
---

I added `src/core/projects/reference/Reference.ts`. It reads the existing
current-branch vest and pendant images and writes one `ReferenceRecord` per
product. The record keeps `stated`, `measured` and `unknown` apart and never
mixes them. Stated has the owner's vest chest width 405 mm with its source.
Measured has plain pixel results: the 585 px widest mask row gives
0.6923 mm/px, silhouette extents are 624 x 825 px = 432.00 x 571.15 mm, and the
front mask has 18 enclosed openings (area >= 200 px). For the pendant, measured
pixels give a 1150 x 1701 px copper body, height/width ratio 1.4791, and copper
bezel widths 71 px and 69 px at shoulder scan row y=1900 (70 px mean; 0.1176 of
the 595 px row span). Every stated and measured number carries unit, source and
confidence. Every unknown carries value `null`, unit, source, confidence
`unknown`, reason and how to settle it.

Vest values that exist only on the H1-59 branch stay unknown and say so:
`vestDepthMm` (202.5 mm), `wallThicknessMm` (1.5/3.5 mm), `backOpeningCount`
(14) and `backArcMm` (490 mm). H1-59 was not merged. Absolute pendant mm stay
unknown because the photograph has no scale.

`src/core/projects/reference/Spec.ts` adapts a `ReferenceRecord` plus family
to both structures the existing engines read: a `FlagshipSpec` from
`flagship/Spec.ts` `buildSpec`, and a `ProductSpecification` derived from
`VestSpecification.ts` or `PendantSpecification.ts`. Every adapted field has a
binding that points to a stated/measured reference field or to a chosen default
whose note says it is a choice. The vest adapter binds `vestLengthMm` to
measured silhouette height 571.15 mm and uses `VEST_PARAMS` defaults for the
rest. The pendant adapter uses `PENDANT_PARAMS` defaults for engine params, and
uses the pendant's copper bezel: `dim-bezel-width` gets the existing
`PendantSpecification.ts` `dim-proposed-bezel` chosen default 1.6 mm with
tolerance ±0.1 mm and basis `proposed`, pointing back to `unknown.bezelWidthMm`.
`validateAdaptedSpec` refuses any field that asks for a value the reference
marks unknown without a chosen default; the strict adapter throws
`SpecRefusedError`, and the negative test checks refusal plus that no silent
default fills the copper bezel when choices are disabled.

`renderReferenceOverlay` writes the vest mask outline over the front crop and
the pendant copper silhouette over the body crop as PNGs. I looked at both:
the vest outline fits the gel edge, straps, drips and 18 openings but shows no
depth or back panel; the pendant outline fits the copper body, point, side pad,
module and bail ring but does not trace the inner bezel/inset edge or chain.

Proof ran with real files through `npx tsx scripts/p4-reference-proof.ts`
(exit 0). Evidence is under
`docs/missions/universal-creative-engineering-autonomy/evidence/p4/`:
both `*-reference-record.json`, both `*-spec.json`, both `*-overlay.png`,
`run-summary.json`, `overlay-observations.md` and check logs. Typecheck exit 0.
Related test runs all exit 0: P4 6/6, h1-36 14/14, h1-37 20/20, h1-38 12/12,
h1-39 9/9, h1-40 32/32, h1-41 19/19, reference pipeline 4 pass + 2 skipped of
6, references 10 pass + 1 skipped of 11. No new failures.

How to redo: run `npx tsx scripts/p4-reference-proof.ts`, then
`npm run typecheck`, then the related test files with
`npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 <file>`.
The pixel codec is the existing `src/core/asre/image/png.ts`; do not add an
image dependency or fetch new reference images.
