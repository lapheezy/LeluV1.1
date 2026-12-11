# Vest — dimension, sizing and tolerance table

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:34:53.432Z. Verbatim, unedited.*

# Slime Vest — Dimension & Sizing Package

## 1. Master Dimension Table

| ID | feature | value | unit | tolerance | basis | what settles it |
|----|---------|-------|------|-----------|-------|-----------------|
| DIM-001 | garment length (HPS to hem) | 420 | mm | ±10 | proposed | fit session on torso mannequin; target: 20 mm above navel on 50th %ile female |
| DIM-002 | chest circumference (garment, relaxed) | 880 / 920 / 960 / 1000 | mm | ±8 | proposed | graded from body chest + ease; verified on sized mannequins |
| DIM-003 | waist circumference (garment, at buckle line) | 760 / 800 / 840 / 880 | mm | ±8 | proposed | graded from body waist + ease; buckle adjustment range ±40 mm |
| DIM-004 | armhole circumference (garment, flat) | 480 / 500 / 520 / 540 | mm | ±6 | proposed | armhole curve graded; comfort clearance 25 mm over bicep |
| DIM-005 | neckline circumference (garment, flat) | 420 / 430 / 440 / 450 | mm | ±5 | proposed | high rounded crew; no stretch binding |
| DIM-006 | shoulder width (HPS to HPS) | 360 / 375 / 390 / 405 | mm | ±5 | proposed | graded from body shoulder breadth |
| DIM-007 | front neck drop (HPS to neckline) | 85 | mm | ±3 | proposed | visual balance; keeps node DIM-017 clear of clavicle |
| DIM-008 | back neck drop (HPS to neckline) | 45 | mm | ±3 | proposed | standard crew proportion |
| DIM-009 | web opening major axis (ribcage zone) | 90 | mm | ±5 | inferred | marketing sheet reads "larger at ribcage"; max observed ratio 3:1 vs shoulder |
| DIM-010 | web opening minor axis (ribcage zone) | 60 | mm | ±5 | inferred | same source; openings described as irregular organic |
| DIM-011 | web opening major axis (shoulder zone) | 30 | mm | ±3 | inferred | marketing sheet reads "roughly 30 to 90 mm"; shoulder end of range |
| DIM-012 | web opening minor axis (shoulder zone) | 20 | mm | ±3 | inferred | same source |
| DIM-013 | strand width (average ligament between openings) | 8 | mm | ±1 | proposed | target translucency & tear resistance; FEA on gel web |
| DIM-014 | gel web thickness (flat, unstressed) | 3.0 | mm | ±0.3 | requires-measurement | durometer + thickness gauge on cured sample; drives node stack |
| DIM-015 | node count (front) | 6 | — | 0 | observed | marketing sheet: "six round glowing nodes on the front" |
| DIM-016 | node count (back) | 6 | — | 0 | observed | marketing sheet: "six on the back" |
| DIM-017 | node diameter (lens OD) | 14.0 | mm | ±0.2 | proposed | standard 14 mm diffuser; fits 12 mm PCB LED ring |
| DIM-018 | node pitch (front, horizontal) | 110 | mm | ±3 | proposed | symmetric about sternum; avoids buckle DIM-027 |
| DIM-019 | node pitch (front, vertical) | 75 | mm | ±3 | proposed | three rows × two columns; top row at clavicle level |
| DIM-020 | node pitch (back, horizontal) | 110 | mm | ±3 | proposed | mirrors front |
| DIM-021 | node pitch (back, vertical) | 75 | mm | ±3 | proposed | mirrors front |
| DIM-022 | node protrusion (lens above gel outer surface) | 1.5 | mm | ±0.3 | proposed | comfort limit; see tolerance stack §2 |
| DIM-023 | core module length | 45 | mm | ±0.5 | inferred | marketing sheet: "about 45 x 25 mm" |
| DIM-024 | core module width | 25 | mm | ±0.5 | inferred | same source |
| DIM-025 | core module thickness (incl. raised centre) | 12 | mm | ±1 | proposed | houses BLE MCU, 6-channel LED driver, IMU |
| DIM-026 | core module raised element height | 3 | mm | ±0.5 | proposed | tactile identifier; no electrical function |
| DIM-027 | side buckle count | 2 | — | 0 | observed | marketing sheet: "black side buckles, one per side" |
| DIM-028 | buckle centre-to-centre (waist) | 320 / 340 / 360 / 380 | mm | ±5 | proposed | graded with waist circumference DIM-003 |
| DIM-029 | buckle slot width (for 25 mm webbing) | 26 | mm | ±0.2 | proposed | standard 25 mm ladderlock |
| DIM-030 | battery pocket length | 60 | mm | ±2 | proposed | fits 18650 cell + BMS (65 × 18 mm) with 5 mm clearance |
| DIM-031 | battery pocket width | 22 | mm | ±1 | proposed | same |
| DIM-032 | battery pocket depth | 20 | mm | ±1 | proposed | same; pocket bonded to gel inner face at left side seam |
| DIM-033 | seam allowance (gel-to-base layer, perimeter) | 10 | mm | ±1 | proposed | ultrasonic weld flange; tested for peel > 30 N/25 mm |
| DIM-034 | seam allowance (armhole/neck binding) | 8 | mm | ±1 | proposed | fold-over elastic binding |
| DIM-035 | gel strand taper (edge of opening to centre) | 1.5:1 | ratio | ±0.2 | proposed | mould design; reduces stress concentration |
| DIM-036 | node housing wall thickness | 1.2 | mm | ±0.1 | proposed | SLA printed clear resin; survives 1 m drop |
| DIM-037 | lens thickness (polycarbonate) | 1.0 | mm | ±0.05 | proposed | standard 1 mm sheet; optical diffusion coating |
| DIM-038 | PCB thickness (node) | 1.6 | mm | ±0.1 | observed | standard FR-4 1.6 mm; 6 × WS2812C-2020 |
| DIM-039 | gel-to-housing bond line | 0.3 | mm | ±0.1 | proposed | silicone adhesive bead; shear test > 15 N |

---

## 2. Body Sizing Table (XS–L)

| body measurement | XS | S | M | L | unit | basis | what settles it |
|------------------|----|---|---|---|------|-------|-----------------|
| chest circumference | 800–840 | 840–880 | 880–920 | 920–960 | mm | proposed | ISO 8559 sizing intervals; garment ease +40 mm |
| waist circumference | 640–680 | 680–720 | 720–760 | 760–800 | mm | proposed | same; buckle takes ±40 mm |
| high hip circumference | 840–880 | 880–920 | 920–960 | 960–1000 | mm | proposed | hem sits above navel; no hip ease needed |
| shoulder breadth | 340–355 | 355–370 | 370–385 | 385–400 | mm | proposed | HPS-to-HPS; drives DIM-006 |
| neck base circumference | 340–355 | 355–370 | 370–385 | 385–400 | mm | proposed | drives DIM-005 |
| armhole depth (HPS to underarm) | 200–210 | 210–220 | 220–230 | 230–240 | mm | proposed | drives DIM-004 |
| torso length (HPS to navel) | 420–440 | 440–460 | 460–480 | 480–500 | mm | proposed | drives DIM-001 target 20 mm above navel |
| bicep circumference (relaxed) | 260–280 | 280–300 | 300–320 | 320–340 | mm | proposed | drives armhole ease |

Grading rules: 40 mm chest interval, 40 mm waist interval, 15 mm shoulder interval, 20 mm torso interval. All proposed.

---

## 3. Node Tolerance Stack (Single Node, Front Ribcage Position)

| layer | nominal thickness (mm) | tolerance (mm) | material | note |
|-------|------------------------|----------------|----------|------|
| gel web (outer surface to housing seat) | 3.0 | ±0.3 | silicone gel (Shore 00-30) | DIM-014; compressed under housing flange |
| housing flange embed depth | 1.0 | ±0.1 | clear SLA resin | seats into gel; adhesive bond DIM-039 |
| housing wall (lens seat to PCB seat) | 4.0 | ±0.1 | clear SLA resin | internal cavity for PCB + diffuser |
| lens (PC) | 1.0 | ±0.05 | polycarbonate | press-fit into housing |
| air gap (lens to PCB) | 0.5 | ±0.1 | — | optical mixing; no contact |
| PCB (FR-4 + components) | 1.6 | ±0.1 | FR-4 | WS2812C-2020 height 1.1 mm included |
| housing base to gel inner face | 0.5 | ±0.1 | adhesive | bonds housing to base layer fabric |

**Stack totals**  
- Nominal protrusion (lens above gel outer surface): **1.5 mm** (DIM-022)  
- Worst-case max protrusion: 1.5 + 0.3 (gel thin) + 0.1 (flange shallow) + 0.05 (lens thick) + 0.1 (air gap) + 0.1 (PCB thick) + 0.1 (base adhesive) = **2.25 mm**  
- Worst-case min protrusion: 1.5 − 0.3 − 0.1 − 0.05 − 0.1 − 0.1 − 0.1 = **0.85 mm**

**Contact / dig-in limits**  
- **Loses contact** if gel compresses > 1.5 mm under strap pressure → protrusion < 0 mm (lens flush or recessed). Requires gel stiffness such that 50 N strap load compresses < 1.0 mm. Settles by: compression test on gel sample at 50 N / 25 mm².  
- **Digs in** if protrusion > 3.0 mm on bony prominence (sternum, rib). Limit set by pressure < 4 kPa on 14 mm dia. → max force 6 N. Settles by: pressure mapping on instrumented mannequin.

---

## 4. Measurement Plan (Fitting Sample, Order of Execution)

1. **Gel web physical properties** — durometer (Shore 00), thickness (micrometer, 5 points), tensile/tear (ASTM D412), compression set (50 N, 24 h). *Settles DIM-014, DIM-035, node stack compression.*
2. **Base layer fabric** — areal weight, stretch % (warp/weft), burst strength. *Settles seam allowance DIM-033, binding DIM-034.*
3. **Node sub-assembly** — lens transmission (spectro), LED chromaticity (6 states), PCB fit, housing-lens press force, adhesive bond shear. *Settles DIM-017, DIM-022, DIM-036–039.*
4. **Core module** —
