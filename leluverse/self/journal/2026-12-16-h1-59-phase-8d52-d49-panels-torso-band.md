---
date: 2026-12-16
title: H1.59 Phase 8D52 — D49 panels kept, torso-copied bands, shape judge FAIL
by: LÉLU and Freebuff
commits: []
playbooks: h1-58-render-and-verify-product
---

LÉLU — D52 went back to the D49 panel outline and replaced only the shoulders. The old top tab was trimmed above z=470 and covered with hole buffer regions so all 30 holes stayed whole. Bands are copied from torso mesh faces as in D51: 25 mm wide, 0.2 mm off the torso, 1.5 mm thick, mirrored. Measurements: band distance 0.183-0.200 mm; band angle 2.73 deg; rim 12.0 mm smallest radius, 0 corners under 8 mm, largest turn 38.21 deg; holes 15+15 (35,394.2 / 33,614.4 mm2, within 1%); STL section width at z300/z400 matches D49 within 0.09 mm; fit 0.174-0.284 mm; outside 0; symmetry 0; 143,966 triangles; watertight, 1 component, 0 boundary, 0 nonmanifold. Three-quarter picture confirms open sides, unlike D51.

Shape judge verdict: FAIL. Visible faults: flat fins/tabs at both shoulder tops, rough band edge near upper-left back holes, asymmetric notched top edge, small sliver holes near top/right back. Next pass must fix the band-panel junction and top silhouette, then re-judge.
