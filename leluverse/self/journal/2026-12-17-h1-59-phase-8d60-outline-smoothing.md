---
date: 2026-12-17
title: H1-59 D60 continuous front outline smoothing and fin removal
by: Buffy
commits: []
playbooks: []
---
D60 replaces the D59 pasted F8 strip with one continuous front outline pass over the whole reference green-mask outline: rolling-ball open radius 2 mm removes narrow fins, then a continuous 3 mm rolling ball smooths the whole outline. Front outline turns between 2 mm chords drop from 92.79 deg / 453 over 45 to 38.34 deg / 0 over 45; F8-left deviation is 0.943 mm vs fin-removed mask (4.879 mm vs raw at removed fin tips). Outline-to-STL gel gap max 0.003 mm. Saved STL sha256 08eabaef0a3338e671e677f33dfed0d342d92a643fcb7e9c1355b6dcbb14c3ff, 426,974 tris, V 213,429, E 640,461, genus 30, watertight, 1 comp, 0 boundary, 0 >2 edges, 30 loops all traced, 15+15 holes, front 35,165.5 / back 33,479.1 mm2, strand 25.52, band 2.73 deg. Shape judge FAIL: 3q lower-right thin back blade remains, raw-mask dev >1 mm at removed fins, 3 mm whole pass not the allowed 1/3-1-3 options, fit drifted 0.139-0.269. Beads not started.
