# V137 — vest flush hardware + hem clean cut (guard PASS; hem stumps still visible in close-up)

Vest only. Pendant, Neko, Cosmos branch and old evidence untouched. Head 1e27b35d. Clock started 23:22Z, commit 23:32Z (about 5 min late; two 76 s runs).

## What changed
- Hem: gel gel outer polygon cut at the photo hem row (77.8 mm above gel bottom, row 937), removing the traced drips below the hem. Hand drops added: round drop r 8.22 mm on a neck 0.55 x drop width. Long drops 77.6 mm (outer), short 21.6 mm. Job added 5 drops from the left-half root list. Front render shows drops at hem; old drip stumps above the cut line remain as short rounded stubs between drops.
- Hardware made flush and thin, recessed 0.5 mm into the gel:
  - chest disc face 3.4 mm, lime ring 3.9 mm, charcoal bezel 4.0 mm (proud above gel 2.9 / 3.4 / 3.5 mm)
  - centre module 4.0 mm (leaf mark 0.6 mm thick on top), 3 lime dots
  - waist boxes 4.0 mm
  Max proud 3.5 mm; back face recessed 0.5 mm.
- Unchanged from V136: mask, hole net (36 built holes), width 405, scale 0.48329, thickness 12, edge 4.
- Heights reported, not guarded in pass: total 522.57 mm; body from shoulder top to hem line = 522.6 - 77.8 = 444.8 mm.

## Guard: PASS
- width 405.0 ok; scale 0.48329 ok; thickness 12.0 ok; edge 4.0 ok; hole net unchanged (36) ok
- min convex corner r 2.68 mm; 0 spikes; hardware gaps 0; flush ok; max proud 3.5 mm; hem spikes ok flag True
- watertight True; 0 non-manifold; 74 bodies; 36 melt blobs; 12 drip balls/cores from V136 trace
- old keys still False and not in pass: hole_count_ok (17+5), height_ok (572 +- 8)
- Note: guard['body_height_mm'] = 77.81 is the hem line height above gel bottom, not the body height. Body height = 444.8 mm.

## Pictures (opened: front, side, zoom-hem-drips, zoom-side-chest-disc)
V137-front.png, V137-side.png, V137-three-quarter.png, V137-front-vs-reference.png, V137-overlay.png, V137-zoom-hem-drips.png, V137-zoom-side-chest-disc.png, V137-zoom-strands.png, V137-zoom-chest-disc-l.png, V137-zoom-chest-disc-r.png, V137-zoom-waist-box-l.png, V137-zoom-waist-box-r.png, V137-zoom-centre-module.png.

## What still does not match
- Hem close-up: old drip root stumps remain above the hem cut as short rounded stubs and thin spikes between the hand drops; the hem is cleaner than V136 but not a clean hem line.
- Only 5 hand drops were added by the job (left-half roots); the picture shows drops on both sides because the hem mask was mirrored, but the drop count is not symmetric 10 in the mesh: job reports 5 hand drops.
- Side view: plates are now thin on the gel (good). The side close-up shows the disc plate ~3 mm proud, flush at the back, no block.
- Total height 522.57 mm, body 444.8 mm (height left open per brief).
- Net unchanged, exact mirror, clean ovals.

## Slowest step
Two full runs of the gel build and render: 75.6 s and 76.1 s (first run had the hem cut on the wrong side of the line; fixed and re-ran).
