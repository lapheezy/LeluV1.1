---
date: 2026-12-17
title: H1-59 fast CAD engine: edit the part, top view first, hard clock, one approval
by: Buffy
commits: []
playbooks: [h1-59-fast-cad-loop]
---
D68 was paused after 85 minutes with no picture. Heru ordered a permanent speed loop first, then the vest shoulder fix in under 30 minutes.

I built the loop under `docs/missions/h1-59/engine/` (not notes in a report):
- `params.json`: one table for all sizes, views/camera, faulty region box, owners and rules.
- `parts.py` + `parts/`: saved parts library for the accepted shoulder outline, collar and six hardware rings, with build functions reused instead of re-carved.
- `engine.py`: visible per-step clock with a 300 s hard SIGALRM timeout, retry/stop after 2 failures, timing log and slowest-step report; cheap topology check before any render; quick 2 px/mm orthographic top view; left/right mirror overlay and mirror error in mm; automatic reference-photo overlay (`refpack-07` green shoulder outline cut out, render outline drawn on top); incremental patch that cuts only the faulty region box `z <= 452` from the last accepted STL and replaces it from the mirrored patch, with exact float64 intermediate storage.
- `proof_run.py`: one test run on D67 accepted STL (`57595861`) with before top view, mirror overlay, reference overlay, two candidates in parallel (`trim` = common symmetric core, `envelope` = symmetric full envelope), both top views/overlays/cheap checks, and the timing table.
- `scripts/h1-59/fast-loop.py` + playbook `h1-59-fast-cad-loop`: runnable entry; playbook steps run only scripts under `scripts/`.

Proof result: D67 before top mirror error max 48.303 mm (mean 6.036 mm, material IoU 0.6885), row extent mismatch 307 mm. Candidate A trim: mirror max 2.554 mm, mean 0.245 mm, IoU 0.8524, bounds 408.5 mm wide and front/back gaps. Candidate B envelope: mirror max 0.484 mm, mean 0.052 mm, IoU 0.9046, row extent max 0.5 mm, full bounds 468 mm x 231 mm. Shape judge (existing LÉLU Designer+Fashion role via strong free model lane) picked B; concerns: duplicate seam bars from mirror, 17 components/genus 41 from union, asymmetric hole pattern stays. The engine proof did not rebuild the whole model: each candidate cut the region box from D67 and replaced it in 3.45 s / 5.72 s inside a 13.28 s parallel step. Total proof run 0.79 min; slowest step candidate A/B pictures + cheap checks 0.41 min. Pictures and JSON are in `docs/missions/h1-59/evidence/engine-proof/`.

What still fails for D68: candidate B is a proof candidate only; it has 17 components, genus 41, two seam bars at x=-100 and x=+100, and its hole count is not yet 30+15+15. Part B must turn the picked shoulder fix into one solid body with genus 30/holes 30, keep the 405 mm chest, collar and shoulder heights, pass the cheap check and full gate once, and show top view/overlay/mirror error before and after.
