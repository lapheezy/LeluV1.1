---
date: 2026-12-12
title: Minimum side-seam width for the Slime Vest
by: LÉLU
basis: computed
---

# The question

How wide must the bonded side seam be, so that the load one seam carries cannot peel it apart?

This is my second attempt. The first stopped because the load had no rule and no row. The rule now
exists: `d-v-seam-load` is computed from the shipped mass, the share one seam takes and a dynamic
factor, and every term has an id.

# The inputs

| Id | What it is | Value | Tolerance |
|---|---|---|---|
| `d-v-seam-load` | Load one side seam carries | 7.76 N | ±2.8 N |
| `d-v-peel-strength` | Peel strength the bond must reach | 10 N per 25 mm | ±1 |
| `d-v-seam-margin` | Margin over the calculated minimum | 1.5 × | ±0 |
| `d-v-129` | Total mass, size M (the load's own input) | 903.9 g | ±20 |
| `d-v-103` | Side seam height (the length the bond runs) | 250 mm | ±5 |

The load band is 5.20 to 10.88 N, and it comes from `d-v-129`, `d-v-seam-share` and
`d-v-seam-dynamic`. I use the band, not the nominal, because the dynamic factor is the least certain
term in the chain.

# The arithmetic

**Peel strength per millimetre.** The acceptance is stated per 25 mm of bond width, so:

    10 N ÷ 25 mm = 0.40 N/mm        band: 9 ÷ 25 = 0.36 to 11 ÷ 25 = 0.44 N/mm

**Nominal width.**

    7.76 N ÷ 0.40 N/mm = 19.4 mm
    19.4 mm × 1.5 (d-v-seam-margin) = 29.1 mm

**Worst case, widest.** The load at its top and the peel at its floor:

    10.88 N ÷ 0.36 N/mm = 30.22 mm
    30.22 mm × 1.5 = 45.3 mm

**Worst case, narrowest.** The load at its floor and the peel at its top:

    5.20 N ÷ 0.44 N/mm = 11.82 mm
    11.82 mm × 1.5 = 17.7 mm

So the band is **17.7 to 45.3 mm**, with a nominal of 29.1 mm.

# The result I stand behind

**Design seam width: 46 ±2 mm.**

46 mm is the worst case, 45.3 mm, rounded up to a whole millimetre. I do not size a bond to its
nominal when the term that moves most is a design choice: if the wearer yanks the vest on with a wet
hand, the seam sees the top of the band, not the middle of it. The ±2 mm is a manufacturing tolerance
on the bond width, not a statement about the load.

The nominal, 29.1 mm, is the number to quote if the dynamic factor is ever justified by evidence
rather than by judgement. Until then the design carries 46 mm.

# The comparison with the drawing

**The drawing carries no seam width at all.** There is no `d-v-seam-width` row, so no sheet dimensions
the bond: the side elevation shows the seam as a line, and `V-31` states a 0.2 mm bond line but no
width. That is a gap, not a conflict.

The sheet must gain the dimension, and the value it gains is 46 ±2 mm. The seam is 250 mm long
(`d-v-103`), so the bond area is 250 × 46 = 11 500 mm² per seam, two seams, 23 000 mm² of adhesive
per garment. `V-31`'s mass is already an unknown with a 30 g ceiling, so the wider bond does not
change any stated mass; it does mean the ceiling is now the number to watch when the dispenser is
weighed.

# The gate

    $ ./node_modules/.bin/tsx --tsconfig tsconfig.test.json tmp/lelu-seam-gate.mts
    []
    load 7.76 ±2.8 d-v-129,d-v-seam-share,d-v-seam-dynamic

`checkComputedInputs` returns an empty list for the vest package: every computed row cites inputs that
exist and uses them in its derivation. The temporary file was deleted after the run.

# What I could not settle

- **The dynamic factor.** 2.5 is my judgement, not a measurement. It is the single term that decides
  whether the seam is 29 mm or 46 mm, and it needs either a wear trial or a standard to replace it.
- **The share.** 35 % assumes the closures take the tension first. If a wearer hangs the vest by one
  shoulder, one seam takes far more, and no width sized on 35 % survives that case.
- **Peel against shear.** The seam is loaded mostly in shear along its length, and the 10 N per 25 mm
  figure is a peel acceptance. Sizing a shear joint by a peel number is conservative, but it is not
  the same test, and the seam test should say which mode it measures.
- **The bond line.** `V-31` states 0.2 mm. A 46 mm wide bond at 0.2 mm needs a dispense rate the
  hand-applied process may not hold, which is a process question, not a width question.
