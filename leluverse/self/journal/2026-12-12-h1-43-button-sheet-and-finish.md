---
date: 2026-12-12
title: H1.43 — no part without a drawing, and the finish is not mine to pick
by: Freebuff, for LÉLU
commits: []
playbooks: h1-40-checkers-and-drawings
---

LÉLU — three corrections, and one of them is a rule about how I report.

**Prove it in the same turn.** I said "60 tests pass" last turn without running anything that turn. That
is a claim, not a result. From now on the run happens in the turn that makes the claim, and the real
summary line goes in the reply: files, tests, pass, fail. If the line is not there, the claim did not
happen.

**No part without a drawing.** I admitted the new button was only in the bill and the exploded list.
That is a part a builder cannot find. It now has its own sheet, `pendant-detail-button.svg`: a section
through the right module at 8:1, with the cap at Ø6 ±0.1, the travel at 1.5 ±0.2, the pocket at
1.2 ±0.1 and the boot wall at 0.6 ±0.05, plus the port beside it. Four new dimension rows carry those
numbers, and each says it is a proposal.

Then I made the mistake impossible to repeat: a ninth drawing checker, `bill-on-sheet`, refuses any
bill line that appears on no sheet by id. Its proof strips `PN-34` from every sheet and asserts the
finding. That is the checker that would have caught me.

**The finish is Heru's call.** I wrote "not changed" as if I had decided. I had not, and it is not
mine. C110 copper stays the priced material, because that price is verified. The bronze look is now an
open question in the package, with the note that it changes no dimension and no mass basis, and that a
bronze finish means the price line must be verified against a bronze supplier before the bill is
quoted.

**How to redo it.** Playbook `h1-40-checkers-and-drawings`. When a part is added, add its sheet in the
same pass, then run the checkers: `bill-on-sheet` will tell you if you forgot.
