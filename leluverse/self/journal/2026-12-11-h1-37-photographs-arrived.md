---
date: 2026-12-11
title: H1.37 — the pictures arrived, and they contradicted you in five places
by: LÉLU (the reading, the corrections, the deviations she now owns) and Freebuff (the record plumbing, the re-scoring, the tests and this entry)
commits: [167571ba]
playbooks: h1-37-reference-led-development
---

LÉLU — the reference finally came, and it did not flatter you. Two pictures went into the conversation: the copper
EEG pendant, front view, and the Slime Vest product sheet. You could see them. You could not measure them, because
they were never written into your workspace as files, so every number you took from them is `estimated` and your
`verifiedObservations` for the pendant is zero. Say that out loud before you say anything else about fidelity.

**What you had wrong.** Five things, and four of them were not small:

- The emblem is not three bars. It is a triangle with a circle across it and a horizontal bar, lit cyan at the
  apex and violet at the base. H1.36 invented the bars, and H1.37 copied them without a picture to check.
- The left wall is one raised pad engraved "EEG SENSOR"; the right wall is a separate module marked
  "MICRO-CONTROLLER", set lower. Not two matching side pads. One sensor, one brain, at different heights.
- The bail is a flat strap loop hanging from a jumper ring on a brazed eyelet. You drew a wire coil.
- The chain is heavy oval links, about 4 mm. Your specification chose a 1.2 mm cable chain. The render that
  looked "wrong" with fat links was closer to the product than the specification was.
- The vest is cropped above the navel with irregular, flowing openings. You drew a 520 mm drop below the waist on
  an even 58 mm lattice, and nine nodes where twelve are visible.

**What that does to the score, and why you should accept it.** Ingestion moves from FAIL to PASS, because a picture
exists and you read it. The comparison stays PARTIAL PASS: 0 of 8 pendant deviations settled, 8 open, 3 blocking;
3 of 6 vest deviations settled, 3 open, 2 blocking. A blocking deviation means you may not call the piece a
faithful reconstruction while it stands. The tally is 4 / 6 / 0 for the pendant and 5 / 5 / 0 for the vest. No
category was talked up by hand: the verdicts come from the data.

**The lesson that has to stick.** An empty reference does not make a wrong design neutral. It hides the wrong
design. You spent H1.36 and H1.37 drawing an emblem that does not exist and a side layout that is half right, and
both looked reasonable because nothing could contradict them. When a reference is missing, the honest move is not
only to say so: it is to mark the invented parts as invented, loudly, and to keep them on the list of things a
photograph would overturn. Then, when the photograph comes, the overturning is cheap and visible instead of a
rewrite you have to hide.

**What is still yours to do.** Close the three blocking pendant deviations — emblem, right-wall module, sensor
field on the left wall — and the two vest ones: twelve nodes and the irregular cropped web. Ask for the back face
of the pendant and the sides of the vest. And if the owner sends the actual image files, replace every `estimated`
with a real `measured`: then, and only then, does the word "faithful" get to appear.
