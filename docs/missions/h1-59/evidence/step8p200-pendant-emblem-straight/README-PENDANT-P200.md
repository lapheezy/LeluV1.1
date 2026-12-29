# PENDANT P200 — exact straight emblem, photo-measured lug, folded strap bail
Branch mission/vest-pendant-looks. Pendant only. Vest V148, Neko and Cosmos untouched. All numbers below are read from job-p200-report.json.
## What changed
- **Middle emblem**: exact geometry only, no traced curve. Three straight line segments for the triangle (apex y 22.65 mm, horizontal base y 10.30 mm, base half-width 5.50 mm), one straight vertical line x=0 from base to apex, one true circle centre (0, 13.80) radius 3.65 mm; uniform 0.50 mm line width, flat ends, sharp joins. Glass stays near-black glossy with the 1.25 mm inner lens rim.
- **Right lug**: removed the old wide lug and flat plate. New small rounded copper lug, 1.75 mm wide x 4.85 mm tall, outer x 10.95 mm, overlapping the right bezel edge (frame outer x 9.52 mm) with no gap and no backing plate. Two tiny pin holes 0.26 mm diameter with bright copper rims and dark recess.
- **Top bail**: rebuilt as a folded copper strap loop with a real loop opening along X, shown 20 degrees off front so the fold, front strap face and dark right-side opening are visible. Rounded crown across the top, tapered lower strap from the photo, no dark slot artifact. Chain end links now lie sideways through the fold opening. Large ring OD 4.4 mm still passes through the lower strap.
## Checks
| check | value |
|---|---:|
| pass | True |
| all_watertight | True |
| bodies | 70 |
| nonmanifold_edges | 0 |
| zero_area_sliver_faces | 0 |
| slotted_screws_present | False |
| ring_through_bail_slot_ok | True |
| emblem_inside_glass | True |
| glass_is_near_black | True |

### Emblem straightness table (fail limits: sides <= 0.10 mm, vertical <= 0.10 mm, roundness <= 0.05 mm, base tilt <= 0.2 deg)
| shape | value | limit | pass |
|---|---:|---:|---|
| triangle left side max deviation (mm) | 0.0291 | <= 0.10 | True |
| triangle right side max deviation (mm) | 0.0291 | <= 0.10 | True |
| vertical line max deviation (mm) | 0.0 | <= 0.10 | True |
| circle roundness max-min radius (mm) | 0.0 | <= 0.05 | True |
| base line horizontal tilt (deg) | 0.0 | <= 0.2 | True |

### Emblem overlay max gap, red render line vs photo line (60 px/mm overlay; no fail limit set, reported)
| shape | max gap (px) | max gap (mm) |
|---|---:|---:|
| triangle_left_side | 60.92 | 1.014 |
| triangle_right_side | 47.74 | 0.795 |
| triangle_base | 54.13 | 0.901 |
| vertical_line | 0.0 | 0.0 |
| circle | 39.76 | 0.662 |

### Lug measurements, photo mm vs render mm (fail if any absolute difference > 0.15 mm)
| dimension | photo mm | render mm | abs diff mm |
|---|---:|---:|---:|
| width_mm | 1.75 | 1.83 | 0.08 |
| height_mm | 4.85 | 4.863 | 0.013 |
| proud_depth_mm | 0.35 | 0.395 | 0.045 |
| hole_diameter_mm | 0.26 | 0.26 | 0.0 |

Max lug absolute difference: **0.08 mm**; pass: **True**.

### Bail silhouette, photo crop vs front render at the same mm scale (fail limit 0.15 mm)
| sample | photo mm | render mm | abs diff mm |
|---|---:|---:|---:|
| right edge x at y=33.8 | 1.198 | 1.264 | 0.066 |
| right edge x at y=34.0 | 1.257 | 1.282 | 0.025 |
| right edge x at y=34.4 | 1.316 | 1.318 | 0.002 |
| right edge x at y=35.0 | 1.356 | 1.371 | 0.015 |
| right edge x at y=35.6 | 1.415 | 1.425 | 0.01 |
| right edge x at y=36.0 | 1.572 | 1.469 | 0.103 |
| right edge x at y=36.4 | 1.572 | 1.513 | 0.059 |
| right edge x at y=36.8 | 1.611 | 1.558 | 0.053 |
| top edge y at x=-0.6 | 38.546 | 38.629 | 0.083 |
| top edge y at x=-0.3 | 38.703 | 38.697 | 0.006 |
| top edge y at x=0.0 | 38.762 | 38.767 | 0.005 |
| top edge y at x=0.3 | 38.861 | 38.767 | 0.094 |
| top edge y at x=0.6 | 38.762 | 38.697 | 0.065 |

Max bail silhouette deviation: **0.103 mm**; pass: **True**.

## Views (front at 20 px/mm; zooms at 60 px/mm; photo left, render right)
- front_20px_per_mm: [P200-front.png](P200-front.png) — sha256 801b909323f18935
- right_zoom: [P200-right-zoom.png](P200-right-zoom.png) — sha256 51ff8613a38e1b0d
- right_photo_vs_render: [P200-right-photo-vs-render.png](P200-right-photo-vs-render.png) — sha256 cd1314534563367b
- bail_zoom: [P200-bail-zoom.png](P200-bail-zoom.png) — sha256 7790f7751eaa90f0
- bail_photo_vs_render: [P200-bail-photo-vs-render.png](P200-bail-photo-vs-render.png) — sha256 49d06f0aaf5a69b3
- emblem_zoom: [P200-emblem-zoom.png](P200-emblem-zoom.png) — sha256 b2c38a202b71122d
- emblem_photo_vs_render: [P200-emblem-photo-vs-render.png](P200-emblem-photo-vs-render.png) — sha256 24308c66b645e147
- emblem_overlay: [P200-emblem-overlay.png](P200-emblem-overlay.png) — sha256 b70a79a43c4271ba

## Clock
- Elapsed: **122.7 s**; limit 5 minutes (300 s).
- Slowest step: **front_1x** at **61.6 s**.
- Step seconds: {'front_1x': 61.6, 'right_zoom': 13.1, 'bail_zoom': 10.6, 'emblem_zoom': 25.6}

## Files and SHAs
- Job: docs/missions/h1-59/engine/job_p200.py
- Report JSON: job-p200-report.json
- Body meshes: part-*.stl
- Job script sha256 b8ca6544caad36e7
- Head at start: 2968514b (P199).
