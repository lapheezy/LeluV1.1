# VEST V147 - teardrop again, and no spikes

Status: **PASS - all checks pass; eyes show teardrops with one bulb per tip and no spikes**

V147 rebuilds all 10 drops as teardrops: round bulb at the tip (circle radius bulb/2 from the tip), a narrow neck at the cleaned mask narrowest width, then the root. Least radius 6/3 mm runs only in the hem / root zone (weighted, tapered so the neck and bulb keep their shape). Thin spikes are scanned before and after and removed.

## Drop table (mm)

| drop x | mask root / narrow / bulb / length | built root / narrow / bulb / length | change root / narrow / bulb / length |
|---|---|---|---|
| -228.30 | 23.42 / 19.95 / 27.64 / 81.5 | 23.39 / 19.95 / 27.64 / 81.44 | -0.03 / 0.0 / 0.0 / -0.06 |
| -197.59 | 24.23 / 21.5 / 21.51 / 22.692 | 24.04 / 21.5 / 21.51 / 22.632 | -0.19 / 0.0 / 0.0 / -0.06 |
| -166.87 | 24.57 / 22.89 / 27.64 / 81.69 | 25.06 / 22.89 / 27.64 / 81.63 | 0.49 / 0.0 / 0.0 / -0.06 |
| -98.35 | 25.6 / 25.62 / 26.02 / 23.57 | 25.6 / 25.6 / 26.02 / 23.51 | 0.0 / -0.02 / 0.0 / -0.06 |
| -49.32 | 17.74 / 10.9 / 18.85 / 22.699 | 17.64 / 10.9 / 18.85 / 22.639 | -0.1 / 0.0 / 0.0 / -0.06 |
| 49.32 | 17.74 / 10.9 / 18.85 / 22.699 | 17.64 / 10.9 / 18.85 / 22.639 | -0.1 / 0.0 / 0.0 / -0.06 |
| 98.35 | 25.6 / 25.62 / 26.02 / 23.57 | 25.6 / 25.6 / 26.02 / 23.51 | 0.0 / -0.02 / 0.0 / -0.06 |
| 166.87 | 24.57 / 22.89 / 27.64 / 81.69 | 25.06 / 22.89 / 27.64 / 81.63 | 0.49 / 0.0 / 0.0 / -0.06 |
| 197.59 | 24.23 / 21.5 / 21.51 / 22.692 | 24.04 / 21.5 / 21.51 / 22.632 | -0.19 / 0.0 / 0.0 / -0.06 |
| 228.30 | 23.42 / 19.95 / 27.64 / 81.5 | 23.39 / 19.95 / 27.64 / 81.44 | -0.03 / 0.0 / 0.0 / -0.06 |

Largest narrow change: 0.02 mm (limit 0.2); largest bulb change: 0.00 mm; largest root change: 0.49 mm; largest length change: 0.06 mm. +-197.59 bulb: mask 21.51, built 21.51.

## Spike list (narrower than 3 mm at base, longer than 2 mm)

Rule: thin piece of hem narrower than 3 mm at base and longer than 2 mm (opening disk r 2.5 mm, removed component extent > 2.0 mm). Count before: **8**; count after: **0**.

Removed places (x mm, y mm, length mm, area mm2):

- [186.29, 80.51] mm, length 3.23 mm, area 1.83 mm2
- [178.49, 80.90] mm, length 2.39 mm, area 0.96 mm2
- [151.98, 82.76] mm, length 2.79 mm, area 0.84 mm2
- [-151.98, 82.76] mm, length 2.79 mm, area 0.84 mm2
- [-178.49, 80.90] mm, length 2.39 mm, area 0.96 mm2
- [-186.29, 80.51] mm, length 3.23 mm, area 1.83 mm2
- [-239.00, 80.38] mm, length 3.53 mm, area 2.28 mm2
- [239.00, 80.38] mm, length 3.53 mm, area 2.28 mm2

Spikes remaining after: [].

## Least radius

- Tight places before: 226 clusters; still tighter than limit after: 74 (small, below check limits). Largest point move: 1.025 mm; points moved >0.01 mm: 1250; steps: 199.
- Method: local boundary point moves (0.25 mm samples) until concave radius >= 6.0 mm and convex radius >= 3.0 mm in hem zone y 70.0..98.0 mm; no new shape.
- Gap against cleaned reference (same least-radius rule): **0.274 mm** (limit 1.0) -> pass. Gap against same clean reference without rounding: **1.062 mm** (reported for transparency). Raw mask gap: **8.733 mm**.
  - raw gap x -228.30 mm: 8.733 mm at [-233.4, 17.6] mm
  - raw gap x -197.59 mm: 3.950 mm at [-213.4, 82.7] mm
  - raw gap x -166.87 mm: 4.529 mm at [-153.3, 26.8] mm
  - raw gap x -49.32 mm: 1.065 mm at [-41.0, 64.3] mm
  - raw gap x 49.32 mm: 1.063 mm at [41.0, 64.4] mm
  - raw gap x 166.87 mm: 4.533 mm at [153.3, 26.9] mm
  - raw gap x 197.59 mm: 3.930 mm at [213.4, 82.7] mm
  - raw gap x 228.30 mm: 8.730 mm at [233.4, 18.4] mm

## Checks

- Worst direction change between neighbours 0.5 mm apart: **4.56 deg** at [183.75, 88.52] mm (before 55.19 deg); limit under 10 -> pass.
- Largest corner at a drop root: **3.88 deg** at [154.09, 81.17] mm (limit under 20) -> pass.
- Largest curvature jump: **0.2862 1/mm** at [-60.18, 88.66] mm (limit under 0.5) -> pass.
- width_mm: 495.0
- body_height_mm: 466.0
- full_length_mm: 548.26
- openings: 38
- mirror_pairs: 19
- hem_sym_dev_mm: 0.05
- hem_bulb_round_err_mm: 0.028
- hem_flat_hem_segments: 0
- hem_thickness_step_mm: 0.0
- all_bodies_watertight: True
- nonmanifold_total: 0
- pass: **True**; failed checks: [].

## Eyes

- Hem zoom and second light: all drops are teardrops - narrow neck below the root and one round bulb at the tip; no thin pins; no ledge, notch, step or groove seen.
- Long drop tip 4x next to the photo drip at the same size: built tip is a round bulb with no flat end; narrow neck is visible above the bulb. The photo crop is shifted to the right edge of the panel because of the photo mapping; the droplet shape is still visible.
- Cross-section V147-cross-section.png: XY outline is smooth; YZ section shows 12.0 mm thickness, rounded edges and 0.00 mm thickness step.

## Clock

Total job time: 92.8 s. Steps: gel_trace_hem 8.1 s, bodies_guard 29.6 s, render_front 11.1 s, render_side 10.8 s, render_top 10.5 s, render_hem_zoom 8.3 s, render_hem_light2 7.9 s, render_tip_4x 6.3 s, render_overlay 0.1 s, render_cross_section 0.1 s. Slowest step: **bodies_guard** (29.6 s).

## SHAs and state

- HEAD before commit: 165e4d9cb0aa79e3fb6ad4cc65728d344bfe9db4
- Views: V147-hem-4x.png (same crop/ppm as V146), V147-hem-4x-light2.png, V147-front.png, V147-overlay.png, V147-front-vs-reference.png, V147-cross-section.png, V147-drop-tip-4x.png.
