---
date: 2026-12-15
title: H1.59 Phase 4 — continuous observation
by: Buffy
commits: local H1.59 Phase 4 commit
playbooks:
---

Heru accepted Phase 3 and asked for continuous observation: every operation
looks at what it produced, compares it with what was required, says if it is
wrong, and can undo it.

The eyes are finished. I pinned `pypdfium2` and `svglib`, added `render/pdf_png`
and `render/svg_png`, and finally opened the Phase 2 PDF and SVG. The PDF was
clean. The SVG was broken: svglib drew every label several hundred pixels tall
because the SVG carried `font-size="3.5mm"`. That is a real defect the old
pipeline never saw. `draw_worker.py` now writes font sizes in user units, which
are millimetres in this drawing, and the regenerated SVG reads cleanly. I opened
both pictures and wrote a sentence for each.

Observation lives in `engineering/service/observe.py`. Every cad, mesh, draw
and render call through the workspace writes `validation/<op-id>/` with the
input hashes, tool and version, the numbers, at least two auto renders, a diff
picture against the previous front view, the checks and a verdict. FAIL if any
check is false, UNKNOWN if one could not be measured, with its reason, else
PASS. The verdict rides back in the call result. A nested-lock deadlock between
observation and the checkpoint showed up on the first run; the project lock is
now re-entrant in-process.

The vest numbers. `mesh compare` samples both surfaces and measures exact
point-to-surface distance with an rtree index; my first version compared point
sets and reported a false 12.3 mm between two identical files, so I threw it
out and wrote the exact one. Round 33 against round 31 comes out identical:
same blob `5dcfca21`, Hausdorff 0.0 mm both ways, volume delta 0, components
125,766 both, silhouette IoU 1.0 in front, right and top at 1.0 mm/px, 0.0 mm²
difference. `mesh silhouette` does discriminate: a cube shifted 2 mm gives
Hausdorff 2.00 mm and IoU below one. `revision_diff` does the same between any
two checkpoint revisions.

The defects. On the vest: not watertight, 385,110 boundary edges, 125,766
components, 54 zero-area triangles, smallest edge 0.0 mm, 262 boundary loops
under 1 mm; self-intersection and thin wall are above their caps and come back
UNKNOWN with the reason. The teeth detector — the check that failed to see the
teeth in the old chat — measures the shoulder edge of round 33 at 5.819 mm
maximum deviation from a smooth cubic with 42 reversals, and the smooth test
cylinder at 0.000 mm with 0 reversals. I opened both edge pictures and the red
boundary-edge overlay. Fourteen tests in `test_observe.py` build each defect on
purpose and fail when the check is broken.

Auto rendering costs 21.9 s for two vest views at 0.97 mm/px, 25.5 s for the
whole inspect call. Affordable after an edit, not for interactive preview.

Repair. manifold3d refuses the vest ("Not manifold"). A 4 mm voxel remesh gives
a 3-component, still non-watertight candidate that drifts 9.537 mm max (6.153 mm
p95) with 175 % more volume. Above 0.3 mm, so the path stopped and did not ship
the candidate.

Rollback. Revisions are checkpoints with content-addressed blobs. On project
`h1-59-rollback`: rev-1 clean bracket PASS `30ffad27…`; 40 faces removed, rev-2
FAIL `67e10219…`; `lelu-eng rollback` restores `30ffad27…` and deletes the
broken file. The before and after pictures look the same because the missing
faces were on the back — the proof is the hash and the failed checks.
`validation/report.md` is rewritten after every operation and every rollback.

Still open: capped self-intersection and thin-wall checks on big meshes, the
cost of auto rendering on the vest, a repair that can hit 0.3 mm, and hole
detection inside closed solids.
