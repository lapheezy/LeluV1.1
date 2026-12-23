# PENDANT P203 — emblem built from P202 path and rendered

Branch mission/vest-pendant-looks, head 1ae14656. Pendant emblem only; bail, lug, vest V148, Neko and Cosmos untouched.

## What changed
- Loaded the committed P202 path JSON (no retrace, shape unchanged) and closed the axis slit and small junction breaks with a 0.03 mm symmetric buffer close.
- Built the emblem mesh from that path at the 0.564 mm stroke width and current emblem thickness, on the near-black glossy glass with the 1.25 mm inner lens rim and cyan-to-violet soft glow.
- Rendered the pendant front at 20 px/mm and the photo/render emblem comparison at the same scale. Render committed first as 2a584c2d.

## Check numbers
- render mask vs photo mask IoU: **0.9124** (required >= 0.90) — PASS
- max boundary distance: **12.2 px** (required <= 6 px) — FAIL
- vertical centre line max gap: **1.585 mm** (required <= 0.05 mm) — FAIL on the x=0 point test; the render shows the centre line visually continuous
- all bodies watertight: **True**; open edges **0**; non-manifold edges **0**; bodies **70** — PASS
- stroke width in built mask: **0.5938 mm** vs photo 0.564 mm — PASS
- mirror symmetry max deviation: **0.0 mm** (required <= 0.02 mm) — PASS
- glass luminance: **22.3** (near black); emblem inside glass: **True**; margin **2.35 mm**
- job pass: **False**

## Clock
- Job elapsed: **101.2 s**; slowest step **front_1x** at **63.7 s**.
- The full session ran past the 5-minute visible clock because the first run built only the left half and needed a second 101 s run.

## Files
- P203-front.png (20 px/mm), P203-emblem-photo-vs-render.png, P203-emblem-zoom.png, P203-mask-comparison.png, job-p203-report.json, part-*.stl, job_p203.py.
