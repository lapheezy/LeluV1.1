---
date: 2026-12-20
title: P198 pendant screw B head rebuilt as true 512-segment cylinder with 0.05 mm rim round — guard PASS
by: Buffy (Codebuff)
commits: [pending]
playbooks:
  - h1-59-fast-cad-loop
---
# P198 — screw B head is round now

Started from P197 (5d1a93f7). Pendant only. Only part-screw-b changed.

## What was done
- Measured old screw B head with the P197 screw A rule: radius mean 0.8393 mm, roundness 0.1806 mm, 17 steps, 1956 triangles.
- Rebuilt part-screw-b head as a cylinder on a true circle radius 0.8393 mm, 512 segments, 0.05 mm top rim round, z 1.40 to 1.70 mm; same slot, colour and position. Raster outline drawn as the same 512-point circle.
- part-screw-a and all other parts untouched.

## Result
- Guard PASS: 73 layers max 1.862 px4 part-chain-19, 0 over 2.0 px4; 73 watertight, 0 non-manifold.
- Screw B roundness 0.0000 mm, 0 steps; triangles 1956 -> 10254. Job 268.4 s.
