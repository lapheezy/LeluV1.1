# Pendant — components, BOM and construction

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:29:50.534Z. Verbatim, unedited.*

# EEG Sensor Pendant — Technical Product Package

## Component Register

| ref | part | material or part number class | qty | function | interfaces | basis |
|-----|------|------------------------------|-----|----------|------------|-------|
| P01 | pendant shell — teardrop body | C11000 copper, machined from bar | 1 | structural envelope, bezel, bail anchor | mates P02, P03, P04, P05, P06, P07 | proposed |
| P02 | bezel insert — stepped lip | C11000 copper, machined | 1 | retains inset, defines optical cavity | press-fit into P01 front face | proposed |
| P03 | optical inset — black gloss | PMMA, injection moulded, vapour-polished | 1 | light guide for emblem, electrode window | sits in P02, bonds to P04 | proposed |
| P04 | emblem light-guide layer | PMMA, laser-etched, gradient-dyed | 1 | diffuses LED emission into triangle/circle/bar | bonded to P03 rear face | proposed |
| P05 | LED array PCB — flexible | polyimide, 12× 0402 RGB LEDs, 4-layer | 1 | emits cyan→violet gradient | soldered to P06, encapsulated by P04 | proposed |
| P06 | main PCB — rigid | FR-4, 4-layer, 35 mm × 22 mm | 1 | hosts MCU, BLE, charge, sensor AFE | mounts P05, P07, P08, P09, P10 | proposed |
| P07 | microcontroller module | nRF52840-QIAA-R, QFN48 | 1 | BLE, sensor acquisition, power mgmt | soldered to P06 | proposed |
| P08 | EEG AFE | ADS1299-4, WQFN-64 | 1 | 4-channel biopotential acquisition | soldered to P06, connects P11 | proposed |
| P09 | battery management IC | BQ25120, WCSP | 1 | Li-ion charge, system power path | soldered to P06, connects P10 | proposed |
| P10 | battery — pouch cell | 3.7 V, 120 mAh, 4 mm thick | 1 | energy storage | welded tabs to P06 | proposed |
| P11 | electrode pad array — dry | Ag/AgCl-coated spring pins, 4× | 4 | scalp contact through hair | press-fit into P03 rear apertures | proposed |
| P12 | left wall label plate | C11000 copper, laser-engraved | 1 | "EEG SENSOR" marking | riveted to P01 left wall | proposed |
| P13 | right wall module housing | C11000 copper, machined | 1 | encloses MCU label, connector heads | screwed to P01 right wall | proposed |
| P14 | connector head — programming | Tag-Connect TC2030-CTX-NL | 1 | SWD programming, no header | soldered to P06, exposed at P13 | proposed |
| P15 | connector head — debug UART | Tag-Connect TC2030-CTX-NL | 1 | serial debug | soldered to P06, exposed at P13 | proposed |
| P16 | bail — flat strap | C11000 copper, 0.8 mm sheet, formed | 1 | chain attachment | riveted to P01 top apex | proposed |
| P17 | jumper ring — round | C11000 copper, 4 mm OD, 0.8 mm wire | 1 | articulates bail to chain | closed through P16 | proposed |
| P18 | chain — oval link | C11000 copper, 3.2 mm wire, 12 mm × 8 mm links | 1 | neck suspension | 48 links + clasp | proposed |
| P19 | clasp — lobster | C11000 copper, 12 mm | 1 | chain closure | crimped to P18 ends | proposed |
| P20 | gasket — cavity seal | silicone, 1.5 mm cord, Shore 30A | 1 | IP68 seal between P01 and P03 | groove in P01, compressed by P02 | proposed |
| P21 | adhesive — optical bond | LOCTITE AA 3972, UV-cure | 0.5 mL | bonds P03 to P04, P04 to P05 | dispensed, cured 365 nm | proposed |
| P22 | adhesive — structural | 3M DP460, epoxy | 0.3 mL | bonds P12, P13, P16 to P01 | mixed, clamped 24 h | proposed |
| P23 | screw — module retain | M2 × 4 mm, socket head, stainless | 2 | secures P13 to P01 | threaded holes in P01, P13 | proposed |
| P24 | rivet — label/bail | 2 mm × 4 mm, copper, solid | 4 | permanent mechanical fasteners | drilled holes, peened | proposed |
| P25 | conformal coating | Humiseal 1B31, acrylic | 2 mL | protects P06, P07, P08, P09 | brush, cure 25 °C/24 h | proposed |
| P26 | potting — battery cavity | Sylgard 184, silicone | 1 mL | immobilises P10, dampens vibration | poured, degassed, cure 80 °C/1 h | proposed |
| P27 | label — regulatory | polyimide, laser-marked | 1 | FCC/CE/RCM, serial | adhered to P01 rear | proposed |
| P28 | packaging — transit | ESD bag + foam insert | 1 | protection during ship | — | proposed |

---

## Bill of Materials (AUD, Estimated)

> Every price below is an **estimate** based on 100-unit prototype volumes from Australian distributors (Mouser AU, DigiKey AU, RS Components, local metal shops). Expected range **±35 %** per line. Consumables included. No tooling amortisation.

| line | ref | description | unit cost AUD | qty | extended AUD |
|------|-----|-------------|---------------|-----|--------------|
| 1 | P01 | copper bar Ø50 × 30 mm, machining 2.5 h | 85.00 | 1 | 85.00 |
| 2 | P02 | copper bar Ø12 × 10 mm, machining 0.5 h | 12.00 | 1 | 12.00 |
| 3 | P03 | PMMA mould tool amortised + 1 shot | 18.00 | 1 | 18.00 |
| 4 | P04 | PMMA sheet 3 mm, laser etch + dye | 9.00 | 1 | 9.00 |
| 5 | P05 | flex PCB 35×15 mm, 4L, ENIG, assembly | 22.00 | 1 | 22.00 |
| 6 | P06 | rigid PCB 35×22 mm, 4L, ENIG, assembly | 16.00 | 1 | 16.00 |
| 7 | P07 | nRF52840-QIAA-R | 9.50 | 1 | 9.50 |
| 8 | P08 | ADS1299-4 | 14.00 | 1 | 14.00 |
| 9 | P09 | BQ25120 | 1.80 | 1 | 1.80 |
| 10 | P10 | Li-ion pouch 120 mAh, custom tab | 6.50 | 1 | 6.50 |
| 11 | P11 | Ag/AgCl spring pin, custom 4 mm stroke | 3.20 | 4 | 12.80 |
| 12 | P12 | copper plate 20×8×1 mm, laser engrave | 4.00 | 1 | 4.00 |
| 13 | P13 | copper bar Ø14×12 mm, machining 0.8 h | 15.00 | 1 | 15.00 |
| 14 | P14 | Tag-Connect TC2030-CTX-NL | 8.50 | 1 | 8.50 |
| 15 | P15 | Tag-Connect TC2030-CTX-NL | 8.50 | 1 | 8.50 |
| 16 | P16 | copper sheet 0.8 mm, laser cut + form | 3.50 | 1 | 3.50 |
| 17 | P17 | copper wire Ø0.8 mm, formed ring | 0.60 | 1 | 0.60 |
| 18 | P18 | copper wire Ø3.2 mm, formed oval links | 1.10 | 48 | 52.80 |
| 19 | P19 | lobster clasp, copper, 12 mm | 4.20 | 1 | 4.20 |
| 20 | P20 | silicone cord Ø1.5 m, Shore 30A | 0.80 | 0.15 m | 0.12 |
| 21 | P21 | LOCTITE AA 3972, 10 mL syringe | 45.00 | 0.05 | 2.25 |
| 22 | P22 | 3M DP460, 50 mL cartridge | 38.00 | 0.006 | 0.23 |
| 23 | P23 | M2×4 SS socket head, pack 100 | 12.00 | 0.02 | 0.24 |
| 24 | P24 | copper rivet 2×4 mm, pack 500 | 18.00 | 0.008 | 0.14 |
| 25 | P25 | Humiseal 1B31, 1 L | 220.00 | 0.002 | 0.44 |
| 26 | P26 | Sylgard 184, 0.5 kg kit | 85.00 | 0.002 | 0.17 |
| 27 | P27 | polyimide label, laser mark | 0.30 | 1 | 0.30 |
| 28 | P28 | ESD bag + foam insert | 2.50 | 1 | 2.50 |
| **TOTAL** | | | | | **309.59** |

**Total estimate: AUD 310 ±35 % (AUD 200–420)** for 100-unit prototype lot. Volume pricing would drop 40–60 % at 10 k.

---

## Construction

### Per-Part Process

| ref | process |
|-----|---------|
| P01 | CNC machined from C11000 bar: rough turn, finish turn, mill bezel seat, drill bail holes, thread M2×2 for P13, mill gasket groove, deburr, tumble satin, hand-polish bezel edges |
| P02 | CNC turned from C11000 rod: step profile, press-fit knurl OD, polish edges |
| P03 | Injection moulded PMMA (tool: 2-cavity, hardened P20), vapour polish for gloss |
| P04 | Laser-etched PMMA sheet (355 nm, 10 µm depth), gradient dye dip (cyan→violet), cure |
| P05 | Flex PCB fab (polyimide, 4L, ENIG), pick-place 12× 0402 RGB, reflow, AOI |
| P06 | Rigid PCB fab (FR-4, 4L, ENIG), pick-place all SMT, reflow, AOI, ICT |
| P07–P09 | Soldered on P06 during SMT |
| P10 | Pouch cell tabs laser-welded to P06 pads (ultrasonic) |
| P11 | Spring pins turned (Swiss lathe), Ag/AgCl electroplated, press-fit verified |
| P12 | Laser cut + engrave from 1 mm copper sheet, tumble satin |
| P13 | CNC machined from C11000 rod: bore for connectors, tap M2, mill flats, polish |
| P14–P15 | Soldered to P06 during SMT (through-hole reflow) |
| P16 | Laser cut 0.8 mm sheet, bend brake 90° ×2, rivet holes punched |
| P17 | Wire form, TIG close |
| P18 | Wire form (CNC coiler), cut, tumble, assemble links |
| P19 | Stamped, tumble, crimp |
| P20 | Cut to length, butt-vulcanise |
| P21–P22 | Dispensed per assembly |
| P23–P24 | Installed per assembly |
| P25 | Brush coat, cure |
| P26 | Pour, degas, cure |
| P27 | Laser mark, adhesive back |
| P28 | Pack |

### Assembly Sequence (18 steps)

1. **P06 bare board ICT** — verify nets, no shorts. *Inspection: flying probe 100 %.*
2. SMT place P07, P08, P09, P14, P15, passives — reflow — AOI.
3. **P06 programmed via P14** — verify BLE advert, AFE comms. *Inspection: functional test jig, 100 %.*
4. Ultrasonic weld P10 tabs to P06 — X-ray welds.
5. Brush conformal coat P25 on P06 (exclude connector pads, battery pads) — cure 24 h.
6. Pot battery cavity with P26 — degas — cure 80 °C/1 h.
7. Press-fit P11 into P03 rear apertures — verify spring force 0.8 N ±0.1 N each.
8. Dispense P21 on P03 rear — place P04 — UV cure 365 nm/30 s — verify alignment ±0.05 mm.
9. Dispense P21 on P04 — place P05 (flex PCB) — UV cure — verify LED registration to emblem features.
10. Seat P20 gasket in P01 groove — verify no stretch, full seat.
11. Place P03/P04/P05 stack into P01 — press P02 bezel insert — verify snap retention 30 N min.
12. **Optical test** — drive LEDs, verify gradient uniformity ΔCCT < 150 K across emblem, no hot spots. *Inspection: imaging colorimeter, 100 %.*
13. Dispense P22 on P12, P13, P16 — clamp to P01 — cure 24 h.
14. Install P23 screws (P13) — torque 0.15 N·m — install P24 rivets (P12, P16) — peen verify.
15. Close P17 jumper ring through P16 — verify free rotation.
16. Assemble P18 chain links — crimp P19 clasp — verify break load > 80 N.
17. Attach chain to P17 — verify pendant hangs point-down ±3°.
18. Apply P27 label — final visual, weight, BLE pair test — pack P28.

**Hardest-step inspections:** 1 (ICT), 3 (functional bring-up), 12 (optical uniformity), 17 (hang angle/balance).

---

## Sealing and Finish

**Cavity closure:** P01 machines a 1.2 mm wide × 1.0 mm deep groove
