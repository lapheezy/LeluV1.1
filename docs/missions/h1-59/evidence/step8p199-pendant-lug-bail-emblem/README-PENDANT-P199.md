# PENDANT P199 — right lug, top bail/ring, traced middle emblem
Branch mission/vest-pendant-looks. Pendant only. Vest V148, Neko and Cosmos untouched. All numbers below are read from job-p199-report.json.
## What changed
- **Right side**: removed both big slotted screw bodies. New small raised rounded copper lug 2.49 mm wide x 4.627 mm tall, outer x 11.05 mm, rounded 0.50 mm, proud z 4.395 mm. Two tiny dark round pin holes, diameter 0.38 mm, centred at [[9.938, 11.222], [9.972, 12.421]], spacing 1.20 mm, each with a thin bright copper rim. No slots, no screw heads.
- **Top bail and ring**: bail is now one folded copper strap (width 3.1 mm, top y 38.8 mm, bottom y 34.15 mm) with rounded top, loop opening along X, and a tapered lower part. Large round copper ring under it: OD 4.4 mm, wire 0.8 mm, top y 34.75 mm, bottom y 30.35 mm, ring top passes through the bail fold. Chain is two strands of 31 links (62 links), wire 0.7 mm, link outer [2.6, 3.4] mm; the end link of each strand is in the YZ plane through the bail fold along X.
- **Middle glass and emblem**: glass is now near-black glossy (sample RGB [15, 23, 37], luminance 22.3) with a fine inner lens rim 1.25 mm inside the glass edge. Emblem follows the photo outline measurements: sharp apex up at y 22.70 mm, straight triangle sides to base y 10.50 mm half-width 4.50 mm, vertical line from apex to base, circle centred on that line at y 14.10 mm radius 4.40 mm dipping below the base, line 0.45 mm, cyan top to violet bottom with a soft glow. It sits inside the glass with margin 2.826 mm.
## Checks
| check | value |
|---|---:|
| all_watertight | True |
| bodies | 70 |
| nonmanifold_edges | 0 |
| pass | True |
| slotted_screws_present | False |
| bail_is_folded_strap | True |
| ring_through_bail_slot_ok | True |
| emblem_inside_glass | True |
| glass_is_near_black | True |

- Bail width / height / top: 3.1 / 4.65 / 38.8 mm.
- Ring OD / wire / top / bottom: 4.4 / 0.8 / 34.75 / 30.35 mm.
- Lug width / height / outer x / proud z: 2.49 / 4.627 / 11.05 / 4.395 mm. Pin centres: [[9.938, 11.222], [9.972, 12.421]] mm; pin diameter 0.38 mm.
- Emblem bounds mm: [-4.72, 9.48, 4.72, 22.92]; photo-mask bounds mm: [-5.5, 5.34, 9.92, 22.83]; area 31.006 mm2 (photo mask 27.767 mm2); margin 2.826 mm.
- Glass sample RGB [15, 23, 37], luminance 22.3; inner lens rim 1.25 mm from glass edge.
- Chain links 62, strands 2, wire 0.7 mm, link outer [2.6, 3.4] mm, top y 98.87 mm.

Bodies: 70. Watertight bodies: True. Non-manifold edges: 0. Zero-area sliver faces below 1e-12 mm2: 1 (in the JSON body table); all 70 bodies are watertight with 0 open edges and 0 non-manifold edges.
## Views (front at 20 px/mm; zooms at 60 px/mm; photo left, render right)
- front_20px_per_mm: [P199-front.png](P199-front.png) — sha256 13d5250eff9bc270
- right_zoom: [P199-right-zoom.png](P199-right-zoom.png) — sha256 765a4d93fa818967
- right_photo_vs_render: [P199-right-photo-vs-render.png](P199-right-photo-vs-render.png) — sha256 f0aa175f6bec8435
- bail_zoom: [P199-bail-zoom.png](P199-bail-zoom.png) — sha256 dc7ead4f16c8202f
- bail_photo_vs_render: [P199-bail-photo-vs-render.png](P199-bail-photo-vs-render.png) — sha256 e78abe823ad7f7ed
- emblem_zoom: [P199-emblem-zoom.png](P199-emblem-zoom.png) — sha256 0f138abaeac3e3b2
- emblem_photo_vs_render: [P199-emblem-photo-vs-render.png](P199-emblem-photo-vs-render.png) — sha256 6c6a422bfbb3b851

## Clock
- Elapsed: **120.5 s**; limit 5 minutes (300 s).
- Slowest step: **front_1x** at **61.2 s**.
- Step seconds: {'front_1x': 61.2, 'right_zoom': 12.7, 'bail_zoom': 9.9, 'emblem_zoom': 24.8}

## Files and SHAs
- Job: docs/missions/h1-59/engine/job_p199.py
- Report JSON: job-p199-report.json
- Body meshes: part-*.stl
- Views: P199-front.png, P199-right-zoom.png, P199-right-photo-vs-render.png, P199-bail-zoom.png, P199-bail-photo-vs-render.png, P199-emblem-zoom.png, P199-emblem-photo-vs-render.png
- P199-front.png sha256 13d5250eff9bc270
- P199-right-photo-vs-render.png sha256 f0aa175f6bec8435
- P199-bail-photo-vs-render.png sha256 e78abe823ad7f7ed
- P199-emblem-photo-vs-render.png sha256 6c6a422bfbb3b851

- Head at start: a1a8be46 (P198).
