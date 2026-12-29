# MEASUREMENT RETURN — LÉLU pendant and Slime Vest

**Status: empty. No reading has been taken.** Every row below is open until a real number is typed
into it. Nothing in this file is a measurement yet.

Fill this in with the two inspection sheets beside you:

- `sheets/pendant-inspection.png` — 17 points, numbered 1 to 17
- `sheets/vest-inspection.png` — 7 points, numbered 1 to 7

The number on the drawing is the row number here, and the row id is the id in the package. Type the
number, keep the id, and the package can absorb it.

## How to fill a row

1. Take the readings the row asks for. Write each one in its own box, to the resolution in the row.
2. Write the median (or the mean, where the row says mean) in `MEDIAN`. Do not round it further.
3. Write the date as `YYYY-MM-DD`, the instrument as you would name it on a calibration sheet, and
   your initials.
4. If a reading is invalid, cross the whole row out and write why in `NOTE`. Do not average a bad
   reading into a good one.
5. Leave a row blank if you could not measure it. A blank row is honest; a guessed number is not.

## What a picture can never settle

A photograph has no scale and no depth. It cannot give a thickness, a height above a surface, a
hardness, a mass, a colour under a stated light, or a part number. A picture with a rule in the same
plane can bound a flat length to about 1 mm, and that is all. So these rows cannot be closed from the
reference photographs, however good they are: every thickness, every proud height, the hardness, the
colour, both masses, and the buckle model.

## What one caliper reading settles at once

One reading on a real part closes a row outright. `dim-height`, `dim-width`, `dim-depth`,
`dim-pad-proud`, `dim-module-proud`, `dim-bezel-width`, `dim-link-wire`, `d-v-201` and `d-v-202` each
need one number and nothing else. When those arrive, the ratio rows, the fit stacks and the sheet
outlines stop being proposals in the same minute.

## Rows that need the part opened

Say this before you start, not after:

- **Point 5, `dim-inset-thickness`** — the glass must come out, or be sectioned.
- **Point 16, `dim-cavity-depth`** — the back plate and the gasket must be off. This is a check on a
  computed value, not a blocker.
- **Point 17, `dim-glass-rise`** — the glass must be off the frame and on its edge. Also a check.
- **Vest point 4, `d-v-204`** — one node must be cut through the centre.

---

## Pendant — 17 rows

| # | Row id | What | Unit | R1 | R2 | R3 | MEDIAN | DATE | INSTRUMENT | INIT | NOTE |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `dim-height` | Overall height, point to shoulder | mm | | | | | | | | |
| 2 | `dim-width` | Overall width at the widest point | mm | | | | | | | | |
| 3 | `dim-depth` | Body depth at the shoulder | mm | | | | | | | | |
| 4 | `dim-wall` | Frame wall thickness (3 places) | mm | | | | | | | | |
| 5 | `dim-inset-thickness` | Inset glass thickness — **part opened** | mm | | | | | | | | |
| 6 | `dim-pad-proud` | Sensor tab height above the left wall | mm | | | | | | | | |
| 7 | `dim-module-proud` | Module height above the right wall | mm | | | | | | | | |
| 8 | `dim-fastener-size` | Module fastener head size (both) | mm | | | | | | | | |
| 9 | `dim-chain-length` | Chain length, end to end | mm | | | | | | | | |
| 10 | `dim-link-wire` | Chain wire gauge (5 links) | mm | | | | | | | | |
| 11 | `dim-bezel-width` | Bezel width at the shoulder (3 places) | mm | | | | | | | | |
| 12 | `dim-engraving-height` | Engraving cap height (3 letters) | mm | | | | | | | | |
| 13 | `dim-luminance` | Emblem luminance, lit, dark room | cd/m² | | | | | | | | |
| 14 | `dim-mass-actual` | Mass, pendant then chain | g | | | | | | | | |
| 15 | `PN-25` | Structural adhesive used per build | g | | | | | | | | |
| 16 | `dim-cavity-depth` | **Check** computed 7.25 ±0.35 — part opened | mm | | | | | | | | |
| 17 | `dim-glass-rise` | **Check** computed 1.3 ±0.15 — part opened | mm | | | | | | | | |

## Vest — 7 rows

| # | Row id | What | Unit | R1 | R2 | R3 | MEDIAN | DATE | INSTRUMENT | INIT | NOTE |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | `d-v-201` | Chest of the model | mm | | | | | | | | |
| 2 | `d-v-202` | Opening geometry: widest hole, strand | mm | | | | | | | | |
| 3 | `d-v-203` | Hardness of the reference gel | Shore A | | | | | | | | |
| 4 | `d-v-204` | Node internal stack height — **part opened** | mm | | | | | | | | |
| 5 | `d-v-205` | Buckle make and model, webbing width | mm | | | | | | | | |
| 6 | `d-v-206` | True gel colour under D65 | ΔE | | | | | | | | |
| 7 | `V-31` | Adhesive dispensed per garment | g | | | | | | | | |

---

## What each row unlocks when it comes back

| Row id | Unlocks |
|---|---|
| `dim-height` | Every ratio row, the front sheet outline, the chain length that follows |
| `dim-width` | The width ratio, the front sheet, the pad position on the left wall |
| `dim-depth` | The cavity chain, the side elevation, the module stand-off |
| `dim-wall` | The wall row, the thread-insert depth, the frame mass |
| `dim-inset-thickness` | The bezel step, the pane fit stack, the dome rise check |
| `dim-pad-proud` | The pad-to-skin fit stack, test `t-fit-pad`, the side elevation |
| `dim-module-proud` | The side elevation, the module stand-off, the button pocket depth |
| `dim-fastener-size` | The fastener row, the torque figure, the module drawing |
| `dim-chain-length` | The chain mass, the neck load, the drop test height |
| `dim-link-wire` | The chain mass calculation, the pull figure |
| `dim-bezel-width` | The bezel row, the window size, the pane fit stack |
| `dim-engraving-height` | The engraving row, the mask artwork, the emblem test |
| `dim-luminance` | The luminance row, the emblem test acceptance |
| `dim-mass-actual` | The mass row, the neck load, every mass ratio |
| `PN-25` | The one unknown mass line in the pendant bill |
| `dim-cavity-depth` | Confirms or refutes a computed row; outside 6.93 to 7.565 mm reopens the cell and board stacks |
| `dim-glass-rise` | Confirms or refutes a computed row; outside 1.15 to 1.45 mm changes the bezel step |
| `d-v-201` | The chest row, the size table, every node position on the front sheet |
| `d-v-202` | The strand width, the open area, the gel mass, the front sheet |
| `d-v-203` | The hardness row, the gel grade, the tear and abrasion tests |
| `d-v-204` | The stack height row, test `t-v-24`, the electrode detail |
| `d-v-205` | The buckle row, test `t-v-25`, the closure pull figure |
| `d-v-206` | The colour row, the state swatches, the colour test acceptance |
| `V-31` | The one unknown mass line in the vest bill, and the 30 g ceiling |

## Rows that are already closed, and what would reopen them

These are not in the form because they no longer wait on a caliper:

- `dim-cavity-depth` 7.25 ±0.35 mm and `dim-glass-rise` 1.3 ±0.15 mm are computed. Points 16 and 17
  check them; a reading outside the band reopens the row.
- `d-v-seam-load` 7.76 ±2.8 N and `d-v-seam-width` 46 ±2 mm are computed. A real seam pull test would
  replace the 2.5 dynamic factor with a measured one; a caliper cannot.
- `d-v-seam-share` 35 ±5 % is a design choice. It changes only if a wearer is seen hanging the vest by
  one shoulder, which is an observation, not a measurement.
