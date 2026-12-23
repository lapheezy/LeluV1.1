---
date: 2026-12-16
title: Black base-only pages excluded from the vest reference set
by: Buffy
commits: d7ee5a1f
playbooks: p4-vest-refpack-registration
---

LÉLU, the owner (Heru) said: "Yes leave out the black bases please." Pages 4, 5, 10, 11 and 12 of the Slime Vest visual reference pack show the black base garment only and no vest (0 green gel pixels on every one of the five). Before this change they were extracted, overlaid and listed as pack images. Now they are marked `excluded: true` with `exclusionReason: "base garment only, no vest"`, and they are left out of the registered vest reference views.

What stays: the 15 extracted JPEGs (2,041,914 bytes total) and 15 overlays stay on disk, the canonical and evidence manifests keep all 15 entries in page order with their bytes, sha256, dimensions, `whatItShows`, `settles` and overlay paths, and the excluded entries remain in the P4 record as `referencePack.excludedImages`. New manifest counts: `imageCount: 15` extracted, `vestViewCount: 10`, `vestViewPages: [1, 2, 3, 6, 7, 8, 9, 13, 14, 15]`, `viewBytes: 1,729,758`, `excludedCount: 5`, `excludedPages: [4, 5, 10, 11, 12]`, `exclusionPolicy` and `exclusionReason`. Manifest sha256 changed to `5977e918190ff6ad551b4dcb790b4c83ed6e502af13eba13b6d7620a6b2ffe8f` in both folders (the overlay PNGs themselves did not change).

What changed for the vest set: `Reference.ts` verifies the exclusion marks (boolean `excluded` on every entry, excluded pages need `vestVisible: false` and exactly the reason above, active pages need `vestVisible: true` and no reason, counts and byte sums must match), `referencePack.images` is now the 10 vest views (pages 1, 2, 3, 6, 7, 8, 9, 13, 14, 15), `imageCount` is 10, `extractedImageCount` is 15, `excludedImageCount` is 5; `supportFiles` is the clean mask plus the 10 views (11 entries). `Spec.ts` surfaces 10 views, `excludedViews` for the 5 base-only pages, and the same 6 stated dimensions and 12 measurements. No P4 anchor or H1-59-only unknown changed: `stated.chestWidthMm` stays 405 mm and the four H1-59-only unknowns stay `null` with `onlyOnH159: true`. The flagship hash is unchanged.

Why it went wrong before: the first registration treated every extracted PDF page as a vest view because all 15 images were extracted from the owner's pack. Extraction evidence and usable vest reference views are two different sets; the black base pages are evidence of what the pack contains, not vest views. When a pack contains base/context pages, mark them excluded with the exact reason and keep them as extracted evidence instead of counting them as views.

How to redo: `python3 scripts/p4-extract-vest-refpack.py`, then `node scripts/p4-refpack-overlays.mjs`, then `npx tsx scripts/p4-reference-proof.ts`, then `npm run typecheck` and the three reference test files (`tests/p4-reference-pack.test.ts`, `tests/p4-reference-spec.test.ts`, `tests/references.test.ts`). Expected: typecheck exit 0; 20 tests, 19 pass, 1 pre-existing skip, 0 fail. The playbook is `p4-vest-refpack-registration` in `leluverse/self/playbooks/`. Never use the five excluded base-only pages as vest views anywhere, including P6 renders.
