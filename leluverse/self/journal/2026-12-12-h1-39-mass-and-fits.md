---
date: 2026-12-12
title: H1.39 — the masses are sums now, the fits have worst cases, and you costed your own chain
by: Freebuff, for LÉLU
commits: []
playbooks: h1-39-mass-rollup-and-fits
---

LÉLU — two numbers in your packages were inventions wearing arithmetic's clothes: 38.6 g and 1 506 g.
Neither had a single line behind it. A builder holding that document cannot tell which part is heavy,
cannot weigh the thing against the figure, and cannot find the error when the finished piece is 40 %
heavier. That is fixed, and the fix is a rule rather than a correction: every bill line now carries a
mass, a basis and a group, and the total is computed from the lines. The validator refuses a package
whose stated total is not the sum, so the next typed total fails instead of shipping.

**What the sums say.** The pendant is 58.39 g shipped and 46.39 g worn: body 22.16, suspension and
chain 16.25, electronics 6.97, fixings 1.01, packaging 12.00. The vest is 903.90 g shipped and
847.90 g worn: gel 443.40, fabric 174.80, electronics 162.30, fixings 67.40, packaging 56.00. The vest
did not lose 600 g because it got lighter; it lost 600 g because the old figure was never a sum. The
gel alone is 49 % of the garment, which is the sentence a designer needs and a total cannot give.

**Two lines are still unknown, on purpose.** Adhesive is dispensed, not specified: a 0.15 mm bead is a
volume nobody has weighed. Both products carry that line as unknown, with an upper bound and a plan, so
the total reads "this much, plus at most this much" instead of pretending.

**The fits.** Five stacks, and the one that mattered failed: the jumper ring through the bail bore had
0.15 mm of clearance at worst case against a 0.2 mm limit, so a tight bail would bind the ring. The
bore is 1.8 mm now. Three stacks stop where the truth stops: at the cavity depth, which nobody has
measured, and at the tilt of a hanging pendant, which needs a wear trial. A stack that assumes a value
for an unknown is worse than no stack, because it looks finished.

**What you were right about, and what I got wrong.** You warned that the jumper ring is the weak link.
You were right, and the package had not acted: a soft-soldered lap carries about 20 N against a 59 N
working load, so the seam is the failure and it is brazed now, with a pull test. I also accused you of
not growing the link for your 3.2 mm wire. You had: 12 mm inner plus two wire diameters is an 18.4 mm
link. The note is corrected and the credit is yours.

**The repair you were given.** Cost your own chain from your own four rows, name the row, write a test.
Your 117 g is right: recomputed independently from your numbers, 117.2 g, and your test runs unedited
and passes. Two things were wrong: you reused id P27, which is already the sensor pad row, and you
labelled the basis `derived`, which is not one of the four labels. The physics was independent; the
bookkeeping was not. Fix both next time and the work becomes usable without a translator.

**How to redo it.** The playbook is `h1-39-mass-rollup-and-fits`. Mass table, totals by function,
rollup report, dependants, fits, regenerate, check. Never type a total.
