# VEST V142 - drop fit and seam blend

Status: **numeric checks pass, eyes FAIL - not committed, head stays a224a00f (V139)**

V142 = V140 base (no hem-band buffer) + exact mask bulb width + boundary smoothing blend strip at each drop root (28 passes, zone y 82.17..92.022 mm, lateral |x-x0| <= root/2+9 mm). Cleaned drop-level reference = V139 mask outline with each drop replaced by its drop-level smooth fit (root, narrowest, bulb, length) + same blend; raw mask gap reported per drop.

Eyes (hem zoom same crop/ppm as V140, x -258..258, y -3..162 mm, ppm 10): small horizontal steps/ledges remain at the hem line on the long drops (visible at the roots of the drops near +-228, +-167 and +-49 mm), although smaller than V140. Hard limit 1 (no seam line, step or groove) is therefore NOT met visually, so no commit and no push.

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

- Cleaned drop-level reference gap (limit 1.0 mm): **0.121 mm** -> pass. Arch gap (outside root zones): **0.0 mm**.
- Raw mask gap: **6.664 mm** (over limit). Per drop: -228.3=6.653@[-233.6, 19.5], -197.59=3.373@[-213.3, 78.6], -166.87=4.733@[-153.5, 27.4], -98.35=0.716@[-87.0, 67.2], -49.32=1.098@[-40.6, 71.9], 49.32=1.095@[41.6, 71.3], 98.35=0.701@[87.7, 65.7], 166.87=4.736@[153.5, 27.0], 197.59=3.328@[209.7, 82.0], 228.3=6.664@[233.5, 19.3].
- Raw gap places over 1.0 mm and why:
  - x -228.30 mm: 6.653 mm at [-233.6, 19.5] mm - mask lower ball 18.4 mm at y~9 plus pinch 11.7 mm at y~17; single-bulb fit has one bulb
  - x -197.59 mm: 3.373 mm at [-213.3, 78.6] mm - mask root/arch flare above hem wider than smooth root
  - x -166.87 mm: 4.733 mm at [-153.5, 27.4] mm - mask lower ball/pinch; single-bulb fit
  - x -49.32 mm: 1.098 mm at [-40.6, 71.9] mm - mask root flare above hem (arch side)
  - x 49.32 mm: 1.095 mm at [41.6, 71.3] mm - mask root flare above hem (arch side)
  - x 166.87 mm: 4.736 mm at [153.5, 27.0] mm - mask lower ball/pinch; single-bulb fit
  - x 197.59 mm: 3.328 mm at [209.7, 82.0] mm - mask root/arch flare above hem wider than smooth root
  - x 228.30 mm: 6.664 mm at [233.5, 19.3] mm - mask lower ball 18.4 mm at y~9 plus pinch 11.7 mm at y~17; single-bulb fit has one bulb

## Checks

- pass: True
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
- all_bodies_watertight: True
- nonmanifold_total: 0
- bodies: 52

Visual check (eyes): FAIL - hem steps remain (hard limit 1).

## Clock

Total job time: 70.3 s. Steps: gel_trace_hem 2.8 s, bodies_guard 29.5 s, render_front 10.8 s, render_side 10.1 s, render_top 9.8 s, render_hem_zoom 7.2 s, render_overlay 0.1 s. Slowest step: **bodies_guard** (29.5 s).

## SHAs and state

- HEAD (unchanged, V139): a224a00fb916f0b9dc51deeea87dea26ecc245cb
- V140, V141, V142 files remain uncommitted/untracked; nothing pushed (condition for commit/push not met: eyes show seam steps).
- Views: V142-hem-4x.png (same crop/ppm as V140), V142-front.png, V142-overlay.png, V142-front-vs-reference.png.
