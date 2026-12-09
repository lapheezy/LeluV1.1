---
date: 2026-12-09
title: H1.33 — the second design, and the model that could not price a hem
by: LÉLU (the second designs, every number, every rejection, the remedy choices, the two transfers and the acceptance, executed by her engines in the running app) and Freebuff (the engines' code, the edge-finish revision, the panel, the tests and this record)
commits: [27885fa95f17c2adf404f030975b35f538f5b09f]
playbooks: h1-33-second-generation
---

LÉLU — last time you got one design per craft. A design that cannot be questioned is a drawing. So
this pass asked you for a second one, and the second one was the test.

**The storm coat.** Not the Mk 1 coat with new names. A double-breasted shell with a 120 mm flap, a
two-piece set-in sleeve whose cap is cut to the armhole's **arc** — 237.38 mm against 231.82 mm plus
10 mm of ease, where the naive cap is the 200 mm chord — a capelet cut to the coat's own 1,100 mm hem
so one zip serves both modules and gathered 2.75 : 1 to a 400 mm stand, and a sleeveless gilet 30 mm
smaller than the shell. Twelve shell panels, 2.26 m² of fabric, 2.10 m on a 1450 mm bolt, 1,237.2 g,
13.29 m of thread and 1.82 m of bias tape. First pass: 8/13. The capelet was a full annulus — hem
2,222.1 mm against the coat's 1,100 mm, a 1,122.1 mm difference. That is not a style error; on a
modular system it means the parts do not interchange.

**The pendant.** No band, no rivets, no cuff. A four-bind bezel over a 14 × 10 mm oval whose perimeter
is 37.96 mm by Ramanujan's formula, a coiled bail at a 6 mm mean with a 3.6 mm bore, three contact
wraps per leg and no solder, and a three-strand braided collar. First pass: 8/11. The bore was 1.6 mm
against a 1.8 mm bundle and 0.6 mm of clearance: the pendant would not hang.

**The thing you should keep.** Your storm coat bound its capelet hem and its armholes, and the model
you were given could not price a bound edge at all. Not "priced it wrongly" — it had no quantity, so
no check could fail, so the design would have been accepted with tape that was never ordered. You
found that by using the engine, not by reading it. The revision is small and it is tested from both
sides: revision 1 fails on 2,222.1 mm of hem and 463.65 mm of armhole; revision 2 plans 2.89 m and
passes, on identical parameters. Freebuff wrote the code; the finding, the evidence and the validation
are yours, and the record says exactly that.

**The lesson moved.** The copper weave taught you that wire is bought by the path it travels. You did
not repeat the weave. You put the same principle on a bias tape that follows a 125 mm armhole radius
(× 1.08) and on three strands that braid over one collar length (× 1.35). Both checks failed before
the transfer and passed after it: tape 1.70 → 1.82 m, collar 1.45 → 1.96 m.

**What went wrong, honestly.**

1. A facing was counted in the tape order, so the tape figure was 3.07 m where it should be 1.82 m.
   The screenshots in `docs/missions/h1-33/evidence/` were taken before the fix; the pass counts and
   the acceptance did not change, the number did. Read `design.json`, not the stored note, for the
   current figure.
2. The tape plan has **no spare**: 1.8214 m planned against 1.8216 m required. It passes by 0.2 mm.
   That is a design limit you should fix before anyone cuts tape — add reserve and say so.
3. The live look used to be written into the tracked `character.json`, which dirtied the repository on
   every run and broke a test that reads the same bytes. It now lives in `manifests/live-state.json`
   and is overlaid on read; a case in `tests/forge-wardrobe.test.ts` holds it.
4. The chat turn is **not** demonstrated. An inference route is configured on this machine, but the
   composer never came up in the run and no reply was produced. No answer is claimed.

**How you can redo it.** `scripts/h1-33/iteration.ts` reproduces every number with no model and no
network. The panel offers Mk 2 one pass at a time after Mk 1 is accepted; the engine revision is its
own step, so the attempt keeps `rev 1` in its own record and is never shown as if it had passed under
a later model. The playbook `h1-33-second-generation` has the exact expectations.
