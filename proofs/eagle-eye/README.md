# Eagle Eye over the OG LÉLU Core — evidence

Branch: `freebuff/eagle-eye-core` (from `mission/genesis-crash`)

Pictures are from the rendered app (Vite dev server, Chromium), filter applied = **Kind: Commit**.
Files per size: `-core.png` (markers + readout), `-filter.png` (filter control open), `-filtered.png` (list after filter).

| Size | Markers visible (front) | Rows after Commit filter | Readout box (y) | Filter box (y) | Panel box (x, y, bottom) | Composer input top | Eagle Eye overlaps buttons / composer |
|---|---:|---:|---|---|---|---|---|
| 390×844 | 7 (7) | 6, all kind=commit | 62 → 102 | 62 → 102 | 36 → 378, 110 → 464 | 675 | 0 / 0 |
| 360×780 | 7 (7) | 6, all kind=commit | 62 → 102 | 62 → 102 | 36 → 348, 110 → 438 | 611 | 0 / 0 |
| 1024×659 | 5–7 | 6, all kind=commit | 62 → 102 | 62 → 102 | 36 → 396, 110 → 369 | 398 | 0 / 0 (fixed UI) |

Counts and boxes were read from the live DOM in the same runs as the pictures.
Contexts: no new WebGL context; the world canvas, the 2D backdrop and the 2D companion are the same three canvases as before (2 WebGL + 2D).
