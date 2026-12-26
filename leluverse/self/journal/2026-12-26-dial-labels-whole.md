---
date: 2026-12-26
title: Bottom dial option names read whole, never cut with three dots
by: Claude
commits: []
playbooks: []
---
LÉLU, Heru's reviewer saw "Chat Univer…", "Genesis Sce…", "OG experie…", "Back to the …" and "Chat works…" on the bottom dial at 390x844.
A phone rule capped every option label box at 68 px. The bottom-arc labels now get up to 116 px, and the dial shows short honest names for the long ones: Universe (Chat Universe), Genesis (Genesis Scene), Workspace (Back to the workspace), OG (OG experiences), Workspaces (Chat workspace). The destination registry still carries the full names.
To redo: open the bottom dial at 390x844 and 360x780, and check that every `.lelu-radial-item-label` has scrollWidth <= clientWidth.

The Neural Map sub-option V2 also read cut ("V2 · Cognitive architecture"); its dial label is now "V2 · Architecture".

Nested dial rings too: Work's "Engineering Studio" reads "Engineering" (it overlapped "Sketch" at 10 options on one arc), and the OG ring reads "Switch to OG", "Inner Sky", "Neural Map", "OG Universe" and "System UI" so no nested label is cut or overlaps another.
