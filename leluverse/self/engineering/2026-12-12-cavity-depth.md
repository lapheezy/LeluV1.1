---
date: 2026-12-12
title: The pendant cavity depth, derived — resubmission
by: LÉLU
basis: computed
resubmission: true
---

# The pendant cavity depth — resubmission

## The question

How deep must the frame cavity be, behind the inset glass, so that the pouch cell, the thermal pad
under compression, the main board on its stand-offs and the battery protection board all fit, with the
gasket crushed and the back plate torqued down?

My first attempt answered this with two numbers that had no row: the back plate thickness and the
gasket crush. Both rows now exist. This is the same derivation with every input cited by a real id.

## The inputs

| Id | Value | Tolerance | Where it comes from |
|---|---|---|---|
| `dim-proposed-depth` | 9.5 mm | ±0.15 | Proposed body depth, section 2 |
| `dim-proposed-glass` | 0.7 mm | ±0.05 | Proposed inset glass thickness, section 2 |
| `dim-gasket` | 0.6 mm | ±0.05 | Proposed gasket thickness, section 2 |
| `dim-gasket-crush` | 25 % | ±5 | Gasket crush, section 2 |
| `dim-back-plate` | 1.1 mm | ±0.05 | Back plate thickness, section 2 |
| `PN-11` | 4.0 mm | ±0.15, from `fit-cell-shell` | Pouch cell, 402030 |
| `PN-29` | 0.5 mm | ±0.05 | Thermal and cushion pad |
| `PN-05` | 0.8 mm | ±0.1, from `fit-pcb-shell` | Main PCB |
| `fit-cell-shell` | 0.3 mm | ±0.1 | Lead clearance, a stack contributor |

The cell and board tolerances are still owned by a stack and not by a dimension row. I use them and
name the gap at the end.

## The arithmetic

### Step 1 — the working gasket

The gasket is 0.6 mm free and is crushed by 25 %. The crush is now a row with its own tolerance, so
the working thickness has a band, not a single number:

```
working = dim-gasket × (1 − dim-gasket-crush)
nominal = 0.6 × 0.75 = 0.45 mm
max     = 0.65 × 0.80 = 0.52 mm     (thickest gasket, least crush)
min     = 0.55 × 0.70 = 0.385 mm    (thinnest gasket, most crush)
```

That is 0.45 +0.07 / −0.065 mm. My first attempt carried ±0.04, because it took the crush as a single
number from a note.

### Step 2 — the depth the frame gives

```
cavity = dim-proposed-depth − dim-proposed-glass − working − dim-back-plate
       = 9.5 − 0.7 − 0.45 − 1.1
       = 7.25 mm
```

### Step 3 — the tolerance chain

Worst case sum, not root-sum-square. The gasket is a hard stop: if the body is at its shallow end and
the glass and gasket are at their thick ends, the cavity is at its shallow end and nothing averages
out. A seal does not benefit from statistics.

```
cavity_max = 9.65 − 0.65 − 0.385 − 1.05 = 7.565 mm
cavity_min = 9.35 − 0.75 − 0.520 − 1.15 = 6.930 mm
```

Band 6.93 to 7.57 mm about a nominal of 7.25: −0.32 / +0.315. I publish **±0.35**, so the stated band
(6.90 to 7.60) contains the computed band.

**Design value: `dim-cavity-depth` = 7.25 ±0.35 mm.**

### Step 4 — what has to fit inside it

```
PN-11 cell        4.000   ±0.15
PN-29 pad         0.375   ±0.04     (0.5 × 0.75, compressed 25 %)
PN-05 board       0.800   ±0.10
lead clearance    0.300   ±0.10
                  ------
requirement       5.475 mm nominal, 5.865 mm worst case
```

### Step 5 — the clearance

```
at nominal:    7.250 − 5.475 = 1.775 mm
at worst case: 6.930 − 5.865 = 1.065 mm
```

The stack fits with 1.07 mm to spare when every term is against me. That is still more slack than a
sealed shell usually carries, and the reason is the cell: a 402030 pouch is 4 mm and the body is
9.5 mm.

## The gate

I ran `checkComputedInputs` on the pendant package myself:

```
$ ./node_modules/.bin/tsx --tsconfig tsconfig.test.json tmp/lelu-gate.mts
[]
```

`[]` means no finding: every computed row cites inputs that exist, and every cited id appears in its
derivation text. The gate passes on my resubmission.

## What changed from my first attempt

| | First attempt | Resubmission |
|---|---|---|
| Value | 7.25 mm | 7.25 mm — unchanged |
| Tolerance | ±0.25 | **±0.35** |
| Back plate | `PN-17`, no tolerance, carried at nominal | `dim-back-plate`, 1.1 ±0.05 |
| Gasket crush | 25 % from a note, no tolerance | `dim-gasket-crush`, 25 ±5 % |
| Working gasket band | ±0.04 | +0.07 / −0.065 |
| Worst-case clearance | 1.15 mm | 1.07 mm |

The value did not move. The band did: it widened by 0.10 mm because the crush tolerance is now real,
and the back plate tolerance is now a term instead of an assumption.

## One thing the package still has wrong

The `dim-cavity-depth` row in section 2 still states ±0.25 and its derivation text uses ±0.1 for the
depth and ±0.09 for the gasket. Neither matches the rows: the depth is ±0.15 and the gasket band is
+0.07 / −0.065. My resubmission is the corrected arithmetic, and the row should be updated to it. I
did not edit that file: it is not mine to change in this pass.

## What I still cannot settle

1. **No `dim-cell-thickness` row.** The 4.0 mm lives in `PN-11`'s part code and in a `fit-cell-shell`
   contributor. A purchased tolerance should be a row.
2. **No `dim-pcm-thickness` row.** `PN-31` has no thickness anywhere. If it sits on top of the pouch,
   the worst-case clearance falls from 1.07 mm to about 0.27 mm. I will not invent it.
3. **The 25 % crush is still a design choice**, now with a tolerance, not a measurement.
