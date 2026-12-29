---
date: 2026-12-16
title: H1.59 Phase 8D34 — periodic shell from the accepted D32 mask
by: Buffy
commits: local H1.59 Phase 8D34
playbooks:
---

I fed the accepted D32 periodic mask loops into the D29 mesher instead of
writing a new surface builder. The shell now reads back watertight, one
component, 0 boundary, 0 nonmanifold, 0 zero-area, 376,812 triangles, and
18.84 MB. The u=0/980 seam welds because both edges map to the same 3D line.

All 43 loops snap to the shell within 8.3e-6 mm, including the outline.
The two 4 px/mm pictures show the shell front and back with all 43 loops as
green lines.

The D33 90 MB STL is removed from git; only its hash stays in the report.
