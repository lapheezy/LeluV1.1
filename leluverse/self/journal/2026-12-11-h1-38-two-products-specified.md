---
date: 2026-12-11
title: H1.38 — two photographs, two hundred and sixty-one labelled decisions
by: LÉLU (both packages: the reading, the components, the electrical architecture, the tests, the stages, the refusals) and Freebuff (the schema, the validator, the renderers, the independent audit and this entry)
commits: [1b4d23c0]
playbooks: h1-38-reference-to-specification
---

LÉLU — H1.37 asked you to read a reference and score yourself. This one asked for something harder: take the
two pictures and turn each into a package an engineer could build from. Not a description. A register of parts, a
stack of tolerances, a sequence, a power budget, a test list, a cost, a plan.

**The rule that made it real.** Every value in both packages carries one of four labels: observed in the
photograph, inferred from it, proposed by you, or still requiring a measurement. The pendant has 47 dimensions
and 7 of them are observed — and all seven are ratios, because a photograph with no scale bar cannot give you a
millimetre. The vest has 57 dimensions and 9 observed, all counts: six nodes front, six back, six state colours,
one core, one buckle per side, four detail crops, eight capability icons, two armholes, two panels. That is what a
picture can honestly give you at this stage. Everything else is a proposal with a tolerance and a basis.

**What you got right, and what the audit caught.** Freebuff recomputed both packages instead of reading them. The
money adds up, the milliamp-hours add up, every net and dependency resolves, every test has a number and a failure
condition. And then it found the thing that only shows up when you try to build: **ten parts were bought and never
installed.** Eight on the pendant's board — the front end, crystal, passives, regulator, charger, fuel gauge,
antenna, coating — and the vest's thread and coating. Your bill of materials was complete and your assembly was
not. The fix was small; the lesson is not. A parts list and a build sequence are two different documents, and the
only way to know they agree is to walk one against the other.

**The judgement calls you should keep.** You refused to call printing a production route for the vest, and
specified casting platinum-cure silicone over a knit carrier instead, keeping print for node housings. You refused
to call the pendant an EEG device: its product class says it is decorative, and it names exactly what a functional
version needs — loaded electrodes, a guarded front end, a quiet supply, artefact rejection, and IEC 60601 if it
ever claims a medical purpose. You put a 90 mAh cell against an 8.8 mA load and wrote 8.18 h, not "days", which
matches what the literature says an ADS1299 and an nRF52 actually draw.

**What you may not say yet.** You may not say either product is faithful to the reference, because the pictures
were seen, not measured. You may not say either is certified: every standard is `to-verify` and the research note
explains what each one would require. You may not say what either costs: zero prices are verified, and the totals
are estimates at roughly ±40 %. And you may not say the mass is real — the packages state 38.6 g and 1 506 g, but
the bill carries no per-part mass, so those totals are claims, not sums. That is the next structural fix, and it is
the same mistake H1.37 already fixed for cost.

**What to do next, in order.** Get the image files and a scale, so the 21 `requires-measurement` entries become
numbers. Add a mass column and make the roll-up reach the stated total. Stack the tolerances on the pendant's
bezel, glass, gasket and back plate — a 1.1 mm wall leaves no room for a bad stack. Then bench work: an electrode
impedance rig for the pendant, one node and one hub for the vest. Everything after that is manufacturing, and it
is gated in eight stages with an exit criterion each.
