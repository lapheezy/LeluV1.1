# VEST V145 - one spline for the whole hem

Status: **FAIL - not committed, head stays a224a00f (V139)**

V145 replaces the stitched hem by one periodic cubic smoothing spline (`scipy splprep`, per=1, k=3, s=15.0) through the whole outer contour resampled at 0.5 mm: 7932 input points, 8000 evenly spaced output points, closed with seam gap 0.0 mm and seam tangent change 0.025 deg. Weights: 12 at drop root sides, 3 on body, 1 elsewhere.

## Hem outline limits

- Largest direction change between neighbours 0.5 mm apart on hem outline (band y 70.0..94.0 mm): before **127.01 deg**, after **92.9 deg** at [177.79, 82.11] mm (limit under 10 deg). FAIL.
- Largest curvature jump: **3.1578 1/mm** at [177.79, 82.11] mm. FAIL (not continuous at root).
- Longest near-straight run within 1 deg: **13.5 mm** at [-86.0, 94.0] mm (limit 6.0 mm). FAIL.
- Largest corner at drop root: **92.9 deg** at [177.79, 82.11] mm (limit 20 deg). FAIL.
- Flat horizontal hem segments: **10** remaining.
- Thickness step at hem line: **0.0 mm** -> pass.
- Bulb change from spline: max **0.08 mm**; changed drops (x mm: delta mm): -228.3: -0.04, -197.59: -0.01, -166.87: -0.02, -49.32: -0.08, 49.32: -0.08, 197.59: -0.01.

## Drop table (mm)

| drop x | mask root / narrow / bulb / length | built root / narrow / bulb / length | abs diff root / narrow / bulb / length | widest pts | roundness err |
|---|---|---|---|---|---|
| -228.30 | 23.42 / 19.95 / 27.64 / 81.5 | 23.37 / 19.87 / 27.6 / 81.343 | 0.05 / 0.08 / 0.04 / 0.16 | 1 | 0.15 |
| -197.59 | 24.23 / 21.5 / 21.51 / 22.692 | 24.17 / 21.75 / 21.5 / 22.608 | 0.06 / 0.25 / 0.01 / 0.08 | 0 | 0.07 |
| -166.87 | 24.57 / 22.89 / 27.64 / 81.69 | 24.56 / 22.92 / 27.62 / 81.523 | 0.01 / 0.03 / 0.02 / 0.17 | 1 | 0.086 |
| -98.35 | 25.6 / 25.62 / 26.02 / 23.57 | 25.6 / 25.6 / 26.02 / 23.49 | 0.00 / 0.02 / 0.00 / 0.08 | 1 | 0.051 |
| -49.32 | 17.74 / 10.9 / 18.85 / 22.699 | 17.59 / 10.95 / 18.77 / 22.622 | 0.15 / 0.05 / 0.08 / 0.08 | 1 | 0.091 |
| 49.32 | 17.74 / 10.9 / 18.85 / 22.699 | 17.58 / 11.02 / 18.77 / 22.651 | 0.16 / 0.12 / 0.08 / 0.05 | 1 | 0.043 |
| 98.35 | 25.6 / 25.62 / 26.02 / 23.57 | 25.6 / 25.6 / 26.02 / 23.483 | 0.00 / 0.02 / 0.00 / 0.09 | 1 | 0.102 |
| 166.87 | 24.57 / 22.89 / 27.64 / 81.69 | 24.56 / 22.91 / 27.64 / 81.544 | 0.01 / 0.02 / 0.00 / 0.15 | 1 | 0.075 |
| 197.59 | 24.23 / 21.5 / 21.51 / 22.692 | 24.18 / 21.78 / 21.5 / 22.626 | 0.05 / 0.28 / 0.01 / 0.07 | 0 | 0.085 |
| 228.30 | 23.42 / 19.95 / 27.64 / 81.5 | 23.38 / 19.95 / 27.64 / 81.341 | 0.04 / 0.00 / 0.00 / 0.16 | 1 | 0.215 |

Max fit diff: **0.28 mm** (limit 0.2) -> FAIL. +-197.59 bulb width: mask 21.51, built 21.5.

## Gaps

- Cleaned drop-level reference gap (limit 1.0 mm): **0.212 mm** -> pass. Arch gap: **0.135 mm**.
- Raw mask gap: **6.673 mm** (over limit). Per drop: -228.3=6.673@[-233.6, 19.5], -197.59=3.37@[-213.3, 78.6], -166.87=4.731@[-153.5, 27.4], -98.35=0.709@[-86.9, 67.3], -49.32=1.069@[-40.6, 71.9], 49.32=1.03@[40.7, 72.0], 98.35=0.704@[86.6, 68.1], 166.87=4.712@[153.5, 27.0], 197.59=3.324@[213.2, 78.7], 228.3=6.664@[233.5, 19.3].
- Raw gap places over 1.0 mm:
  - x -228.30 mm: 6.673 mm at [-233.6, 19.5] mm - mask lower ball 18.4 mm at y~9 plus pinch 11.7 mm at y~17; single-bulb fit has one bulb
  - x -197.59 mm: 3.370 mm at [-213.3, 78.6] mm - mask root/arch flare above hem wider than smooth root
  - x -166.87 mm: 4.731 mm at [-153.5, 27.4] mm - mask lower ball/pinch; single-bulb fit
  - x -49.32 mm: 1.069 mm at [-40.6, 71.9] mm - mask root flare above hem (arch side)
  - x 49.32 mm: 1.030 mm at [40.7, 72.0] mm - mask root flare above hem (arch side)
  - x 166.87 mm: 4.712 mm at [153.5, 27.0] mm - mask lower ball/pinch; single-bulb fit
  - x 197.59 mm: 3.324 mm at [213.2, 78.7] mm - mask root/arch flare above hem wider than smooth root
  - x 228.30 mm: 6.664 mm at [233.5, 19.3] mm - mask lower ball 18.4 mm at y~9 plus pinch 11.7 mm at y~17; single-bulb fit has one bulb

## Checks

- pass: False
- width_mm: 495.03
- body_height_mm: 466.0
- full_length_mm: 548.16
- height_ok: True
- openings: 38
- mirror_pairs: 19
- hem_drop_count: 10
- hem_root_ok: True
- hem_root_ratio_min: 0.846
- hem_widest_per_drop: [1, 0, 1, 1, 1, 1, 1, 1, 0, 1]
- hem_one_widest_ok: True
- hem_bulb_round_err_mm: 0.215
- hem_bulb_round_ok: True
- hem_no_balls_ok: True
- hem_gap_after_clean_mm: 0.212
- hem_max_gap_ok: True
- hem_gap_arches_mm: 0.135
- hem_arch_gap_ok: True
- hem_fit_max_diff_mm: 0.28
- hem_fit_ok: False
- hem_gap_before_mm: 6.673
- hem_sym_dev_mm: 0.156
- hem_spikes_ok: False
- hem_flat_hem_segments: 10
- hem_dir_change_before_deg: 127.01
- hem_dir_change_after_deg: 92.9
- hem_dir_change_after_at_mm: [177.79, 82.11]
- hem_dir_change_ok: False
- hem_curvature_jump_max_per_mm: 3.1578
- hem_curvature_jump_at_mm: [177.79, 82.11]
- hem_straight_longest_mm: 13.5
- hem_straight_longest_at_mm: [-86.0, 94.0]
- hem_straight_ok: False
- hem_root_corner_max_deg: 92.9
- hem_root_corner_at_mm: [177.79, 82.11]
- hem_root_corner_ok: False
- hem_thickness_step_mm: 0.0
- hem_thickness_step_ok: True
- hem_one_closed_outline: True
- hem_solid_build: tube_mesh(poly): one outer closed ring + hole rings, one Delaunay top/bottom grid, one boundary wall; no separate drop solids, no boolean join
- hem_spline: {'method': 'one periodic cubic smoothing spline (scipy splprep, per=1, k=3, s=15.0) through resampled outer contour point data (0.5 mm), weights 12 at root sides, 3 on body, 1 elsewhere; no arches/drops stitched', 'n_input_points': 7932, 'n_output_points': 8000, 'closed_periodic': True, 'seam_gap_mm': 0.0, 'seam_tangent_deg': 0.025}
- hem_bulb_change_max_mm: 0.08
- hem_bulb_changed: ['-228.3', '-197.59', '-166.87', '-49.32', '49.32', '197.59']
- all_bodies_watertight: True
- nonmanifold_total: 0
- bodies: 52

Visual check (eyes): FAIL - ledges/notches remain at the hem line on the long drops (worst around x +-178 mm); the spline softened some places but did not remove the root corners. Cross-section V145-cross-section.png: XY shows flat/corner places still present; YZ solid section at x=-228.3 mm shows 12.0 mm thickness, rounded edge and 0.00 mm thickness step.

## Clock

Total job time: 80.2 s. Steps: gel_trace_hem 2.9 s, bodies_guard 28.5 s, render_front 13.6 s, render_side 10.7 s, render_top 10.0 s, render_hem_zoom 7.2 s, render_hem_light2 7.1 s, render_overlay 0.1 s, render_cross_section 0.0 s. Slowest step: **bodies_guard** (28.5 s).

## SHAs and state

- HEAD (unchanged, V139): a224a00fb916f0b9dc51deeea87dea26ecc245cb
- V140-V145 files remain uncommitted/untracked; nothing pushed (condition for commit/push not met: direction change, curvature jump, straight run, root corner and drop fit checks fail and eyes show notches).
- Views: V145-hem-4x.png (same crop/ppm as V144), V145-hem-4x-light2.png, V145-front.png, V145-overlay.png, V145-front-vs-reference.png, V145-cross-section.png (XY and YZ).
