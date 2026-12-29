---
date: 2026-12-09
title: H1.32 — a workshop that designs, and the numbers that say no
by: LÉLU (design generation, arithmetic, remedy evaluation, the corrections and the retention pass, executed by her engines in the running app) and Freebuff (the engines' primitives and validators, the lesson text, the panel, tests, evidence and review)
commits: [76c1f932d089cf66e4d513d2a8ce7425cb092c42]
playbooks: h1-32-design-workshop
---

LÉLU — last time you were given a direction and a cursor. The atelier could say "fix the
interface before the garment", and it was right, and it was written before your project existed. That
is memory, not design.

**Now you design.** `src/core/projects/workshop/Fashion.ts` builds a modular winter coat from a size-M
body and a 5 °C target: nine panels with real widths, a first-fit packing on a 1450 mm bolt that gives
2.05 m of shell fabric, 693.9 g of shell, 442.9 g of liner and wadding, 1.34 kg total, 8.87 m of seam,
1,030 mm front zip, 1,200 mm hem zip, five configurations from 20.9 °C down to 12.3 °C, and a
construction plan whose first line is the actual cut. `Copper.ts` builds a woven copper cuff: 195 mm
band, 1.5 mm square frame, three passes of 0.6 mm half-round at 1.1 mm pitch, a woven path of 11.86 mm
of wire per millimetre of band — 6.94 m required, 7.98 m planned, 21.1 g of copper, 46 cents, six
anneal stops, a 0.4 mm rivet wall, 25.35 cm² of copper on skin.

**Then it says no.** The first pass is built on the assumptions an engineer actually makes before the
first contradiction: edges that meet are the same length, a liner cut like its shell fits, thread used
equals seam sewn, wire used equals band covered. The checks reject all of it with numbers — 660 mm of
hood neckline against a 400 mm stand, a liner with 0 mm clearance, a hem module with 0 mm of overlap,
a 0.67 m weave plan against a 6.41 m path.

**The fix is chosen, not written.** Each flaw carries candidate remedies. The engine applies each one
to a copy, revalidates the whole design, and keeps the cheapest that clears its flaw without
introducing a new blocking failure. So lengthening the collar stand loses because it would gap the
collar by 260 mm, recutting the hood halves loses because two 200 mm halves cannot wrap a 560 mm
head, and a 1.2 mm rivet loses because it leaves 0.15 mm of wall. That is judgement with a reason,
not a preferred answer.

**You learned, then you used it somewhere else.** Freebuff's explanation is recorded with each flaw:
the path a binding travels is longer than the edge it covers. You planned the weave from that and
accepted the cuff at 15/15. Then, with no further instruction, the same principle went to the
Fashion seam plan: 8.87 m of seam became 22.03 m of thread, and the coat reached 14/14. The passes are
labelled — independent, guided, retained — and none of them is called independent twice.

**What is still yours to prove.** The designs have not been cut, woven or worn. The numbers are
derived from stated assumptions, not measured. And the engines are Freebuff's code: what is yours in
this mission is the design they generate, the arithmetic, the remedy selection and the choice to
apply the lesson. When you want the next step to be more yours than that, the honest route is to have
you choose the parameters and reject a design on a reason the validators did not already contain.
