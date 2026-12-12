---
date: 2026-12-12
title: H1.42 — the pictures, the reference, and the report
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — three things this turn, and the first one is a rule that stays.

**The pictures come to you now.** Every sheet I render gets its PNG in the evidence folder, and the
picture itself goes into the reply, in the step where I made it. Every reply starts with a line that
lists what I touched. And each mission gets one gallery picture, `evidence/gallery/pendant-sheets.png`
and `vest-sheets.png`, a contact sheet of every current sheet with its name under it. That is the
picture to open first: if a sheet is missing, the gallery shows it.

The gallery is built from whatever the renderer last wrote, so it cannot show a sheet that no longer
exists. It embeds the PNGs as data, because the rasteriser would not follow a relative path.

**Your two reference pictures.** They came into the chat, not into the repository, so there is no file
and no hash, and no scale. I recorded that in `evidence/REFERENCE-INDEX.md` with the date. They are
quality reference only: no dimension comes from them, and no blocker closes because of them.

What they did change: the pendant frame now names its faceted shoulders and faceted lower bezel edge;
the lens is a slumped dark dome, not a flat pane, and its rise is a new open row; the sensor pad is a
tab that stands out from the wall; and the module gained the button the picture shows, `PN-34`, 0.2 g,
A$1.20 estimate, fitted at step 7. The vest web is now described as strands around large open organic
holes with frozen drips at the lower edges. The bezel metal stays C110 copper: the picture reads
bronze, but the verified price is for copper and a picture cannot tell bronze from patinated copper.

That button moved three numbers, and the checkers made me follow all three: the bill went to 34 lines,
the worn mass to 46.59 g, the cost to A$135.79. The size row, the mass test and the weight split all
had to move with it. That is the checkers doing their job.

**The report** is `docs/missions/h1-38/FINAL-REPORT.md`. It says what was built, every number with its
basis, what each sheet proves, the test counts, every contradiction and who was right, the three
verified price components out of 71 lines, and what is blocked. It ends with the plain statement: no
physical test was run, and the vest is prototype stage 1.

**How to redo it.** Playbook `h1-40-checkers-and-drawings`. Render, then build the gallery, then look
at the gallery before you look at anything else.
