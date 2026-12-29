---
date: 2026-12-16
title: Universal autonomy P5 — Slime Vest block and true-scale production package
by: Buffy
commits: a7eb40ac
playbooks: p5-vest-block-proof
---

LÉLU, I built the Slime Vest as a real Couture pattern block from the accepted
P4 reference record, `vest-spec.json` and the clean mask, instead of typing
dimensions by hand. The block reads the P4 chest width 405 mm, vest length
571.15 mm, 18 front openings (area >= 200 px), hem drips, straps and hardware
from the record. The front silhouette is the traced mask convex hull split at
the mask centre line (215.18 + 189.82 mm = 405 mm), with all 18 openings traced
and cut out as 19 fragments across the centre front. The back panel is 405 mm
wide and 491.15 mm high; it gets 6 chosen openings, a 360 mm hem width from the
chosen back arc, and the core-dock drill hole. Front/back linings, 2 shoulder
straps, neckline trim, left/right armhole trims, 4 side closures, 3 hem drips
and a cut-0 hardware placement template make 13 pieces. Labels, grainlines,
10 mm seam allowance, notches, drill holes and 111/111 checks follow the
existing Couture pattern model.

The four P4 unknowns are explicit P5 choices, never H1-59 numbers:
`vestDepthMm` 160 mm, `wallThicknessMm` 6 mm, `backOpeningCount` 6 and
`backArcMm` 360 mm. Each is `source: "chosen-default"` with a note that says it
is a design choice, not a measurement and not from H1-59. `validateVestParams`
refuses a null choice, a source other than `chosen-default`, or a note that does
not name the choice. The P4 record still keeps all four as `null` with
`onlyOnH159: true`.

I added true-scale output and a real measurement check: the pattern SVG and the
R12 DXF both put the vest-back net chest width at 405.00 mm (cut width 425.00
mm including 10 mm seam allowance each side), use millimetres, state 1:1 / print
at 100 %, and carry a 100 mm test square. `measureSvgPattern` and
`measureDxfPattern` parse the actual files; `scale-check.json` / `.txt` record
PASS. Cutting layouts sit on 1200 mm gel, 1400 mm lining and 800 mm trim,
covering 6 + 3 + 9 placements. The BOM has 10 lines (gel body, lining, trim,
core dock, 9 nodes, 4 side buckles, 4 haptics, 6 LED zones, battery, adhesive),
hardware has 6 items, and sewing order has 10 steps. Grading re-drafts 385 / 405
/ 425 mm with all 111 checks passing in each row.

Proof ran with `npx tsx scripts/p5-vest-proof.ts` (exit 0). It also calls the
real ToolDispatcher `couture.design` tech-pack in the fashion scope, writes the
Studio document and exports PDF (20,952 bytes, 4 pages, 129/129 passages) and
DOCX (13,313 bytes, 3 tables, 129/129 passages). Out-of-scope calls are refused
with "outside this agent's capability scope" and create no Studio artifact.
Evidence is under
`docs/missions/universal-creative-engineering-autonomy/evidence/p5/`:
`vest-block-params.json`, `pieces.json`, `vest-pattern-true-scale.svg/.dxf`,
`scale-check.json/.txt`, `cutting-layout.json` and three fabric layout SVGs,
`bom.json`, `hardware.json`, `sewing-order.json`, `seam-checks.json`,
`grading.json`, `tech-pack.md`, `vest-tech-pack.pdf/.docx`,
`regression-baseline.json`, `run-summary.json` and local `logs/`. There is no
dedicated Couture pattern-view UI in this build, so no UI screenshot is claimed.

What went wrong while doing it: the first typecheck failed with four issues
(two unused locals, an unused component helper, and a zlib type that had no
`deflate`); fixed. The first BOM gel description hardcoded "6 mm" even though
the vest-spec gel thickness is 5 mm, and the sewing order had static numbers;
both now read the derived values and hardware list. The derived table briefly
printed the opening counts with "mm" in the tech pack markdown; removed the
count fields from `derived` because the counts live in the start details and
piece cutouts. Studio's Node PDF/DOCX exporters write `[Image not embedded:
svg]` for the inline pattern picture; I did not hide that. The true-scale SVG
and DXF files are the real pattern pages and measure 405.00 mm in-file.

Existing garments are unchanged: the pre-P5 hashes, piece lists, derived
numbers and check counts for `wide-cargo-trousers`, `oversized-bomber` and
`crossover-bralette` match `regression-baseline.json` with 0 differences. H1-59
was not merged or touched; H1-58 reference files and H1-33 files were not
edited.

Checks: `npm run typecheck` exit 0. P5 test 7/7 (in the relevant batch). The
9-file couture/fashion/scope/references batch: 73 tests, 72 pass, 0 fail, 1
pre-existing skip, exit 0. The 10-file creative/workshop/self-awareness batch:
106 tests, 106 pass, 0 fail, exit 0. Self-awareness re-run after adding the
playbook: 11/11 pass, exit 0. No new failures.

How to redo: run `npx tsx scripts/p5-vest-proof.ts` (it regenerates
`src/core/couture/vestBlockPreset.ts` and all evidence/p5 files from the P4
inputs), then `npm run typecheck`, then
`npx tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test --test-concurrency=1 tests/p5-vest-block.test.ts`
and the related suites. The playbook is `p5-vest-block-proof` in
`leluverse/self/playbooks/`. Never put H1-59 numbers into the four unknown
choice fields, and never hardcode pattern numbers that the P4 inputs already
carry.
