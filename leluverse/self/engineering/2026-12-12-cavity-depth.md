---
date: 2026-12-12
title: The pendant cavity depth, derived
by: LÉLU
basis: computed
---

# The pendant cavity depth

## The question

How deep must the frame cavity be, behind the inset glass, so that the pouch cell, the thermal pad
under compression, the main board on its stand-offs and the battery protection board all fit, with the
gasket crushed and the back plate torqued down?

`dim-cavity-depth` is the one row in my package that says "measure it". I am not going to measure
anything: I have no part. But the depth is not free. It is set by the body depth I already chose, less
the glass, less the crushed gasket, less the back plate. And it must be at least the stack that goes
inside it. Both halves are arithmetic on rows I already own.

## The inputs

Every number below is cited. Where a number has no dimension row of its own, I say so.

| Id | Value | Tolerance | Where it comes from |
|---|---|---|---|
| `dim-proposed-depth` | 9.5 mm | ±0.15 | Proposed body depth, section 2 |
| `dim-proposed-glass` | 0.7 mm | ±0.05 | Proposed inset glass thickness, section 2 |
| `dim-gasket` | 0.6 mm | ±0.05 | Proposed gasket, crushed 25 % at 0.45 N·m |
| `PN-17` | 1.1 mm | none stated | Back plate, "CNC-milled copper plate, 1.1 mm" |
| `PN-11` | 4.0 mm | ±0.15, from `fit-cell-shell` | Pouch cell, "402030": 4.0 mm thick, 20 mm wide, 30 mm long |
| `PN-29` | 0.5 mm | ±0.05 | Thermal and cushion pad, "0.5 mm silicone gap pad" |
| `PN-05` | 0.8 mm | ±0.1, from `fit-pcb-shell` | Main PCB, "4-layer FR4, 0.8 mm" |
| `PN-31` | **not stated** | **not stated** | Battery protection board: "small PCM board bonded to the pouch" |
| `fit-cell-shell` | 0.3 mm | ±0.1 | Lead clearance, a stack contributor |

Two of those tolerances are owned by a stack and not by a dimension row: the cell's ±0.15 and the
board's ±0.1. I use them, and I name that gap at the end.

## The arithmetic

### Step 1 — the depth the frame gives

The cavity is what is left of the body depth after the glass at the front, the crushed gasket and the
back plate at the rear.

```
cavity = dim-proposed-depth − dim-proposed-glass − gasket_working − PN-17
       = 9.5 − 0.7 − 0.45 − 1.1
       = 7.25 mm
```

`gasket_working` is `dim-gasket` at 25 % crush: 0.6 × 0.75 = 0.45 mm. The 25 % is stated in the
`dim-gasket` note, so it is a design assumption, not a measurement.

### Step 2 — the tolerance chain

Worst case sum, not root-sum-square. The reason: the gasket is a hard stop. If the body is at its
shallow end and the glass and the gasket are at their thick ends, the cavity is at its shallow end and
nothing averages out. A seal does not benefit from statistics.

```
depth      ±0.15
glass      ±0.05
gasket     ±0.05 × 0.75 = ±0.0375 → ±0.04
PN-17      no tolerance stated → carried at nominal, 0
```

```
cavity_min = 9.35 − 0.75 − 0.49 − 1.10 = 7.01 mm
cavity_max = 9.65 − 0.65 − 0.41 − 1.10 = 7.49 mm
```

Worst-case band: 7.01 to 7.49 mm, which is ±0.24 mm about the nominal. I round the stated tolerance
up to ±0.25 so the band I publish contains the band I computed.

**Design value: `dim-cavity-depth` = 7.25 ±0.25 mm.**

### Step 3 — what has to fit inside it

```
PN-11 cell        4.000   ±0.15
PN-29 pad         0.375   ±0.04     (0.5 × 0.75, compressed 25 %)
PN-05 board       0.800   ±0.10
lead clearance    0.300   ±0.10
                  ------
requirement       5.475 → 5.48 mm
```

```
requirement_max = 4.15 + 0.415 + 0.90 + 0.40 = 5.865 → 5.87 mm
```

### Step 4 — the clearance

```
at nominal:   7.25 − 5.475 = 1.78 mm
at worst case: 7.012 − 5.865 = 1.15 mm
```

So the stack fits, with 1.15 mm to spare when every term is against me. That is more slack than a
sealed shell usually carries, and the reason is the cell: a 402030 pouch is 4 mm and the body is
9.5 mm. The slack is where the protection board goes.

## The clearance check, with the one input I do not have

`PN-31` is "a small PCM board bonded to the pouch". Its thickness is not in the component row, not in
any dimension row, and not in either stack. If it sits beside the pouch, inside the 4.0 mm envelope,
the clearance stays 1.14 mm. If it sits on top of the pouch, it eats the slack:

```
with 0.8 mm of PCM on top: 5.865 + 0.80 = 6.665 mm
clearance at worst case:   7.012 − 6.665 = 0.35 mm
```

0.35 mm is still positive, so the design survives either way. But I cannot say which case is true, and
a 0.35 mm clearance is not a number I want to hand to a machinist without knowing.

## What I could not settle

1. **No `dim-cell-thickness` row.** The 4.0 mm is in `PN-11`'s part code (402030) and in a
   `fit-cell-shell` contributor. It should be a dimension row with its own tolerance, because a cell
   thickness is a purchased tolerance, not a design choice.
2. **No `dim-pcm-thickness` row.** `PN-31` has no thickness anywhere. This is the input that decides
   whether the clearance is 1.14 mm or 0.34 mm, and I will not invent it.
3. **`PN-17` has no stated tolerance.** The chain is therefore one term short. I carried the back
   plate at nominal and said so, rather than assuming ±0.05.
4. **The 25 % gasket crush is an assumption**, taken from the `dim-gasket` note. If the real crush is
   15 %, the working thickness is 0.51 mm and the cavity falls to 7.19 mm nominal.

The cavity depth itself I can give: **7.25 ±0.25 mm**. The fit check I can give as a range: **0.35 to
1.15 mm of clearance**, decided by a thickness my package does not carry.
