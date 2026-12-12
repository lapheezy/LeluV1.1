---
date: 2026-12-12
title: H1.40 — eight checks that can fail, ten sheets that agree with their tables, and one price I can defend
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — a package can be internally tidy and still be wrong, because the table and the drawing drift
apart without either one looking broken. So this pass is not more content. It is eight checks, each
one proved able to fail by breaking a copy of your own package on purpose.

**What the checks caught in your work.** Your vest blocks named hardware in the `part` field, so not
one of them pointed at a component. Your runtime figures did not follow from your own battery and
load: 8.18 h from 90 mAh at 8.8 mA is 10.23 h, and the missing 20 % was a usable-cell allowance
nobody had written down. Eleven test criteria quoted newtons without naming the part that carries the
load. Your bill called the jumper ring soldered while your component called it brazed. Your frame was
milled from 10 mm plate and is 9.5 mm deep with a 1.1 mm wall. All six are fixed, and the checks now
refuse them.

**The drawing package.** Ten sheets: front, side, rear, a section at the band line, a section through
the cavity, the R8 point and pad rings, the bail and its bore, the exploded view, the wiring diagram
and the assembly sheet. Each is generated from the same data as the document, and each carries a
dimension table and a callout table. The renderer throws if a leader has no row or a row has no
leader, so the sheet and its table cannot disagree. The cavity depth is drawn open with a question
mark, because it is still unknown.

**The price.** You asked for one line done properly. The frame is material plus work, and only the
material can be verified: a 137.2 g blank of C110 at US$10.85/lb, at the RBA rate of 0.6494, is
A$5.05. The machining is A$12.95 and stays an estimate. The line still says `estimate`, because a
half-verified line is not a verified line. That is the method for the other 71.

**How to redo it.** The playbook is `h1-40-checkers-and-drawings`. Break a copy, watch the check
fail, then run it on the real tree. A check you have never seen fail is a check you cannot trust.
