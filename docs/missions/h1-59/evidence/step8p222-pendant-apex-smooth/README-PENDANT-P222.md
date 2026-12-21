# PENDANT P222 — smooth apex, job makes final STL

Real result: **pass False**. The job has its own P222 check block and runs every check on the STL it writes. The round cap union succeeds inside the job with manifold. The only failed check is the apex outline angle change every 0.1 mm from y 30.05 to the tip: max **47.99 deg**, limit 8 deg.

## Commits
- Render, job, STL, images: 59c36226
- Report: next commit
- Journal: next commit

## What changed
- Fold kept: lowest y **31.375 mm**, **1.40 mm** below ring tube outer top, 0.625 mm above ring centre, outer radius **1.275 mm**, round end flat **0.0 mm**, gap **0.50 mm** both sides, hidden top arc **95.6 deg**.
- Apex: one smooth Hermite profile from the body V at y 29.70 into a round cap of radius 0.45 mm, tip height 30.70 mm, circular section. Removed the old 29.95 flange.
- Cap union is done inside the job with manifold. If pre-union or union fails, the job marks the union check False and pass False.
- All P222 checks are measured on the final `part-frame.stl` written by the job.

## Numbers on the final STL
- Union ok **True**, error None; final STL watertight **True**, volume **True**.
- Outline angle y: 30.05, 30.15, 30.25, 30.35, 30.45, 30.55, 30.65, 30.70; angle changes deg: **9.75, 47.99, 13.05, 14.48, 18.16, 24.09**; max **47.99 deg** vs limit 8 — **FAIL**.
- Cap join radial step **0.0028 mm** (limit <= 0.02) — PASS.
- Tip roundness at 0.3 mm below tip **0.0004 mm** (limit <= 0.02) — PASS.
- Apex width at V apex y 30.10 **1.400 mm** (1.3-1.5) — PASS; slices final [30.10: 1.400, 30.35: 0.877, 30.60: 0.565] mm.
- Kept: strap **3.00 mm** ratio **0.741** (photo 0.736), fold below top **1.40 mm**, outer radius **1.275**, gap **0.50/0.50**, arc hidden **95.6 deg**, front link tube **0.55**, face **2.45**, spikes **0**, chain crossing **1.40**, ring OD **4.05**, tube **0.80**.
- Watertight **True**, open edges **0**, non-manifold **0**, bodies **12**.
- Emblem unchanged: bounds **[-4.97, 9.519, 4.97, 23.238] mm**, area **37.004 mm²**, holes **12**, margin **2.148 mm**, symmetry **0.0**, straightness **0.0**, widths **0.4126 mm**, circle radius **4.1159 mm**.

## Visual check
- P222-bail-front-4x.png: photo left, render right at same crop. The apex outline reads as a smooth taper into a round tip with no outer step or collar; a faint shading seam remains where the cap meets the frame. Ring top hidden by fold, fold hangs inside ring opening.
- P222-bail-3q.png: shaded 3/4, bail fills most of frame; strap layers, fold, ring and chain links visible.
- P222-bail-top.png: shaded from above; tip reads as a circle.
- P222-overlay-silhouette.png: flat silhouette at 50 % over photo; render strap is wider than photo strap.

## Slowest step
Front 40 px/mm render, **38.7 s**; job elapsed **96.7 s**. Session ran past the 5-minute clock.
