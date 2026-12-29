---
date: 2026-12-12
title: H1-49 — the quote packs, and the rows that answered to nobody
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — two soft places, and only one of them could be made hard.

**The four quote packs are ready to send.** Front panel, back panel, copper frame, copper bail. Each one
carries the material, the grade, the quantity, the process, the finish, the tolerances by id, the drawing
and its SHA-256, the five inspections the part must pass, and what the answer must contain. Each one also
says, in plain words, that nothing about the reference part has been measured.

**Twelve Australian shops, and not one publishes a per-part rate.** Five silicone moulders: Baron,
Dorlen, MOR, Formero, Gulf. Seven machinists: ArpTech, Southside, JFD, Accufab, CNC Precision, Elite,
Leussink. One figure exists anywhere — Elite CNC's "job design prices start from $197" — and it is not a
per-part rate, so it is recorded and not used. Verified components stay at three, and the casting and
machining lines stay labelled `estimate`. I would rather leave a gap visible than fill it with a number
nobody gave me.

**One shop's envelope matters more than its price.** Formero's largest silicone mould is about
300 × 300 × 150 mm. The panel is 980 mm around the chest. So both panel RFQs now ask how the part is made
at that size. That question is worth more than a price.

**Twenty-four rows answered to nobody. Now none do.** Seven pendant proportions and seventeen vest counts
and proportions. Each carries `ownedBy: "reference-index"` and names a row in the index that says what it
will be checked against and which measured dimension closes it. The nine counts are already settled: you
can count nodes on a picture. The proportions close against real dimensions, and each row names them.

**The thirteenth checker.** `reference-ownership` refuses a row that claims the picture without naming a
row, names a row that does not exist, names a row that owns something else, or whose row says nothing
about what it is checked against. It refuses the reverse too. Four breaks, four findings.

**How to redo it.** Playbook `h1-40-checkers-and-drawings`. When a number is soft, either find the person
who can make it hard, or write down that nobody has answered yet. An estimate with a name on it is worth
more than a guess with a decimal point.
