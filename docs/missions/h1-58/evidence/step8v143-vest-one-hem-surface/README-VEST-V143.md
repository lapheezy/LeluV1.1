# VEST V143 - one surface at the hem

Status: **numeric V142 checks pass; join angle and visual check FAIL - not committed, head stays a224a00f (V139)**

V143 keeps the V142 outline and numbers. The gel solid was already built as one closed outline with one thickness field: `tube_mesh(poly)` makes one outer ring + hole rings, one Delaunay top/bottom grid and one boundary wall, from one half-thickness formula (body 12.0 mm, edge round 4.0 mm). No drop solids are added and no two solids are blended. V143 adds the join-angle check, the thickness-step check, a flat XY/YZ cross-section at drop x=-228.3 mm, and a second light angle for the hem zoom.

## Diagnosis: geometry, not shading

- Join angle along the root joins: **111.29 deg** at [177.79, 82.02] mm (limit as near 0 as the mesh allows; fail).
- Horizontal hem-line boundary segments: 16 segments, total 32.11 mm (these flat hem segments and the corner where a drop side meets them are the visible ledge).
- Thickness step at the hem line: **0.0 mm** (pass; one thickness field with no hem term).
- Cross-section V143-cross-section.png: the flat XY outline at drop x=-228.3 mm shows straight horizontal segments on y=82.02 mm and a sharp corner; this is geometry.
- Second light angle V143-hem-4x-light2.png (same camera, light moved): the same ledges stay at the same hem-line places. They do not move with the light, so the ledge is not a shading artifact. Cause: outline geometry (horizontal hem segments and corner at the drop root).

## Drop table (mm)

| drop x | mask root / narrow / bulb / length | built root / narrow / bulb / length | abs diff root / narrow / bulb / length | widest pts | roundness err |
|---|---|---|---|---|---|
| -228.30 | 23.42 / 19.95 / 27.64 / 81.5 | 23.37 / 19.95 / 27.64 / 81.44 | 0.05 / 0.00 / 0.00 / 0.06 | 1 | 0.168 |
| -197.59 | 24.23 / 21.5 / 21.51 / 22.692 | 24.18 / 21.5 / 21.51 / 22.632 | 0.05 / 0.00 / 0.00 / 0.06 | 0 | 0.071 |
| -166.87 | 24.57 / 22.89 / 27.64 / 81.69 | 24.57 / 22.89 / 27.64 / 81.63 | 0.00 / 0.00 / 0.00 / 0.06 | 1 | 0.045 |
| -98.35 | 25.6 / 25.62 / 26.02 / 23.57 | 25.6 / 25.6 / 26.02 / 23.51 | 0.00 / 0.02 / 0.00 / 0.06 | 1 | 0.049 |
| -49.32 | 17.74 / 10.9 / 18.85 / 22.699 | 17.61 / 10.9 / 18.85 / 22.639 | 0.13 / 0.00 / 0.00 / 0.06 | 1 | 0.052 |
| 49.32 | 17.74 / 10.9 / 18.85 / 22.699 | 17.61 / 10.9 / 18.85 / 22.639 | 0.13 / 0.00 / 0.00 / 0.06 | 1 | 0.052 |
| 98.35 | 25.6 / 25.62 / 26.02 / 23.57 | 25.6 / 25.6 / 26.02 / 23.51 | 0.00 / 0.02 / 0.00 / 0.06 | 1 | 0.049 |
| 166.87 | 24.57 / 22.89 / 27.64 / 81.69 | 24.57 / 22.89 / 27.64 / 81.63 | 0.00 / 0.00 / 0.00 / 0.06 | 1 | 0.045 |
| 197.59 | 24.23 / 21.5 / 21.51 / 22.692 | 24.18 / 21.5 / 21.51 / 22.632 | 0.05 / 0.00 / 0.00 / 0.06 | 0 | 0.071 |
| 228.30 | 23.42 / 19.95 / 27.64 / 81.5 | 23.37 / 19.95 / 27.64 / 81.44 | 0.05 / 0.00 / 0.00 / 0.06 | 1 | 0.168 |

Max fit diff: **0.13 mm** (limit 0.2) -> pass. +-197.59 bulb width: mask 21.51, built 21.51 (kept).

## Gaps

- Cleaned drop-level reference gap (limit 1.0 mm): **0.121 mm** -> pass. Arch gap: **0.0 mm**.
- Raw mask gap: **6.664 mm** (over limit). Per drop: -228.3=6.653@[-233.6, 19.5], -197.59=3.373@[-213.3, 78.6], -166.87=4.733@[-153.5, 27.4], -98.35=0.716@[-87.0, 67.2], -49.32=1.098@[-40.6, 71.9], 49.32=1.095@[41.6, 71.3], 98.35=0.701@[87.7, 65.7], 166.87=4.736@[153.5, 27.0], 197.59=3.328@[209.7, 82.0], 228.3=6.664@[233.5, 19.3].
- Raw gap places over 1.0 mm:
  - x -228.30 mm: 6.653 mm at [-233.6, 19.5] mm - mask lower ball 18.4 mm at y~9 plus pinch 11.7 mm at y~17; single-bulb fit has one bulb
  - x -197.59 mm: 3.373 mm at [-213.3, 78.6] mm - mask root/arch flare above hem wider than smooth root
  - x -166.87 mm: 4.733 mm at [-153.5, 27.4] mm - mask lower ball/pinch; single-bulb fit
  - x -49.32 mm: 1.098 mm at [-40.6, 71.9] mm - mask root flare above hem (arch side)
  - x 49.32 mm: 1.095 mm at [41.6, 71.3] mm - mask root flare above hem (arch side)
  - x 166.87 mm: 4.736 mm at [153.5, 27.0] mm - mask lower ball/pinch; single-bulb fit
  - x 197.59 mm: 3.328 mm at [209.7, 82.0] mm - mask root/arch flare above hem wider than smooth root
  - x 228.30 mm: 6.664 mm at [233.5, 19.3] mm - mask lower ball 18.4 mm at y~9 plus pinch 11.7 mm at y~17; single-bulb fit has one bulb

## Checks

- pass: False
- width_mm: 495.0
- body_height_mm: 466.0
- full_length_mm: 548.26
- height_ok: True
- openings: 38
- mirror_pairs: 19
- hem_drop_count: 10
- hem_root_ok: True
- hem_root_ratio_min: 0.846
- hem_widest_per_drop: [1, 0, 1, 1, 1, 1, 1, 1, 0, 1]
- hem_one_widest_ok: True
- hem_bulb_round_err_mm: 0.168
- hem_bulb_round_ok: True
- hem_no_balls_ok: True
- hem_gap_after_clean_mm: 0.121
- hem_max_gap_ok: True
- hem_gap_arches_mm: 0.0
- hem_arch_gap_ok: True
- hem_fit_max_diff_mm: 0.13
- hem_fit_ok: True
- hem_gap_before_mm: 6.664
- hem_sym_dev_mm: 0.05
- hem_join_angle_max_deg: 111.29
- hem_join_angle_at_mm: [177.79, 82.02]
- hem_join_angle_ok: False
- hem_thickness_step_mm: 0.0
- hem_thickness_step_ok: True
- hem_horizontal_hem_segments: 16
- hem_horizontal_hem_length_mm: 32.11
- hem_one_closed_outline: True
- hem_solid_build: tube_mesh(poly): one outer closed ring + hole rings, one Delaunay top/bottom grid, one boundary wall; no separate drop solids, no boolean join
- hem_one_thickness_field: {'body_mm': 12.0, 'edge_round_mm': 4.0, 'hem_term': 0.0, 'formula': 'half 6.0 - (4.0 - sqrt(16 - (4 - min(d_boundary,4))^2)) on top and bottom, same field on body, arches and drops'}
- all_bodies_watertight: True
- nonmanifold_total: 0
- bodies: 52

Visual check (eyes): FAIL - ledges remain at the hem line on the long drops; proven geometry (cross-section + second light), not shading.

## Clock

Total job time: 76.4 s. Steps: gel_trace_hem 1.8 s, bodies_guard 28.3 s, render_front 11.0 s, render_side 10.5 s, render_top 10.1 s, render_hem_zoom 7.2 s, render_hem_light2 7.2 s, render_overlay 0.1 s, render_cross_section 0.1 s. Slowest step: **bodies_guard** (28.3 s).

## SHAs and state

- HEAD (unchanged, V139): a224a00fb916f0b9dc51deeea87dea26ecc245cb
- V140, V141, V142, V143 files remain uncommitted/untracked; nothing pushed (condition for commit/push not met: join angle check fails and eyes show ledge).
- Views: V143-hem-4x.png (same crop/ppm as V142), V143-hem-4x-light2.png (second light angle, same camera), V143-front.png, V143-overlay.png, V143-front-vs-reference.png, V143-cross-section.png.
