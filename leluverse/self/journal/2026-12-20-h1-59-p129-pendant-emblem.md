---
date: 2026-12-20
title: H1-59 P129 glowing emblem on the pendant black inset
by: Buffy (Codebuff)
commits: []
playbooks:
  - h1-59-fast-cad-loop
---
# P129 — glowing emblem on the pendant black inset

Clock start 2026-12-20T15:39:02Z. Branch `mission/vest-pendant-looks` from 1aea1fc8. Pendant only.

## What was done
- Emblem on the glass as a thin solid prism, top = glass top + 0.25 mm, lines 0.7 mm wide: triangle, circle, vertical line, horizontal line, lower half-ellipse arc opening up, baseline.
- Render: colour cyan top to violet bottom, glow halo from two gaussian blurs of the emblem mask, front at 20 px/mm and zoom at 48 px/mm.
- Guard passed: 40.0 x 25.01 x 9.5 mm, body 34.0, frame 1.6, six watertight one-shell bodies, emblem inside glass with 1.675 mm clear black margin. Both pictures opened.

## What went wrong / choices
- Brief triangle base corners +-7.5 at y 9.5 do not fit: glass half-width there is about 5.4 mm. Scaled the emblem 0.62 about (0,17) to get 1.5 mm margin; lines become 0.43 mm.
- Emblem +0.25 over a +1.2 glass crown gave depth 9.75 mm; reduced glass crown to +0.95 so depth is 9.5 mm.
- Import bug: `import shapely.ops` inside main shadowed shapely; moved to top.

## What still does not match
- Emblem smaller and higher than the brief coordinates; lines thinner than 0.7 mm.
- Cyan-to-violet gradient too weak; cores wash out to white.
- Reflection band runs through the apex and washes the top of the emblem.
- Glass crown +0.95 instead of +1.2; no side pad, module or chain.

## How she can redo it
Run `docs/missions/h1-59/engine/job_p129.py`.
