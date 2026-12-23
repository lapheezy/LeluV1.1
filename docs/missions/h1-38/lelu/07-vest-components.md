# Vest — components, BOM and construction

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:36:12.511Z. Verbatim, unedited.*

# Slime Vest — Component Breakdown, BOM, Construction Plan, Service & Risk

---

## 1. Component Register

| ref | part | material or part class | qty per garment | function | interfaces | basis |
|-----|------|------------------------|-----------------|----------|------------|-------|
| A1 | Base knit carrier | 180 g/m² polyester–elastane warp knit, 4-way stretch | 1 panel (front+back, tubular) | Structural substrate for silicone web; carries tension | Sewn to hem/neck/armhole bindings; silicone cast onto face side | proposed |
| A2 | Hem binding | 30 mm folded elastic tape, polyester–elastane | 1 loop | Finishes cropped hem; retains silicone edge | Overlocked to A1 | proposed |
| A3 | Neck binding | 25 mm folded elastic tape, polyester–elastane | 1 loop | Finishes high rounded neckline | Overlocked to A1 | proposed |
| A4 | Armhole binding | 20 mm folded elastic tape, polyester–elastane | 2 loops | Finishes armholes | Overlocked to A1 | proposed |
| A5 | Side seam tape | 15 mm twill tape, polyester | 2 strips | Reinforces side seams under buckle load | Sewn into side seams of A1 | proposed |
| B1 | Silicone web — front | Platinum-cure addition silicone, 15 A shore, translucent lime-green pigmented | ~0.45 kg | Forms organic web with irregular openings; carries nodes | Cast onto A1 front region; nodes embedded during cure | proposed |
| B2 | Silicone web — back | Same as B1 | ~0.45 kg | Forms organic web with irregular openings; carries nodes | Cast onto A1 back region; nodes embedded during cure | proposed |
| B3 | Silicone catalyst | Platinum catalyst masterbatch (1 % Pt) | ~9 g (1 % of B1+B2 mass) | Crosslinks B1/B2 | Mixed into silicone before cast | proposed |
| B4 | Silicone thickener | Fumed silica, hydrophobic | ~15 g (1.5 % of B1+B2 mass) | Raises viscosity for vertical cast without sag | Mixed into silicone before cast | proposed |
| B5 | Pigment masterbatch | Silicone-compatible lime-green dispersion | ~5 g (0.5 % of B1+B2 mass) | Colours web | Mixed into silicone before cast | proposed |
| C1 | Node PCB assembly — front | Flex PCB (0.2 mm PI), 3× RGB LED 1010, 1× WS2812B driver, 2× 0402 decoupling caps | 6 | Emits state colour; addressed via single-wire bus | Soldered to C3 harness; potted in B1 | proposed |
| C2 | Node PCB assembly — back | Identical to C1 | 6 | Emits state colour; addressed via single-wire bus | Soldered to C3 harness; potted in B2 | proposed |
| C3 | Node harness | 30 AWG silicone-insulated 3-conductor (VCC, GND, DATA), 12 tails | 1 set | Distributes power/data to 12 nodes | Crimped to C1/C2; connectorised at core module | proposed |
| C4 | Core module PCB | Rigid-flex, 1.6 mm FR4 + 0.2 mm PI, STM32L4, BLE 5.2, 3× MOSFET load switches, USB-C PD controller, 6-pin node header | 1 | State machine, BLE comms, node driving, battery management | Mounted in D1; header mates C3; USB-C exposed | proposed |
| C5 | Core module enclosure | Overmoulded TPU 85 A, black | 1 | Protects C4; provides raised centre element | Ultrasonic welded to D1 face; snap-fits to A1 via D2 | proposed |
| C6 | Battery cell | Li-ion pouch 3.7 V, 1200 mAh, 5.5 mm thick, with protection PCB | 1 | Powers all electronics | Plugged into C4 JST-PH 2-pin; seated in D1 pocket | proposed |
| D1 | Core module carrier | Laser-cut 1.5 mm PETG, shaped 45×25 mm outline | 1 | Rigidifies core zone; locates C4, C6, buckles | Sewn into A1 front panel; C5 overmoulds onto it | proposed |
| D2 | Core module snap features | 4× nickel-plated brass snap studs (socket side) | 4 | Removable attachment of C5 to carrier | Pressed into D1; mate with C5 studs | proposed |
| E1 | Side buckle — female | Acetal (POM), 25 mm webbing slot, black | 2 | Waist closure; adjustable length | Webbing threaded through; sewn to A1 side seam | observed (count, location) |
| E2 | Side buckle — male | Acetal (POM), 25 mm webbing slot, black | 2 | Waist closure counterpart | Webbing threaded through; sewn to A1 side seam | observed (count, location) |
| E3 | Waist webbing | 25 mm polyester webbing, black | 2 strips (~350 mm each) | Adjustable waist cinch | Threaded through E1/E2; bar-tacked to A1 | proposed |
| F1 | Main label | Heat-transfer TPU, black on transparent | 1 | Brand/size/care | Applied to A1 interior neck | proposed |
| F2 | FCC/CE label | Polyester tamper-evident, 10×15 mm | 1 | Regulatory | Applied to C5 interior face | proposed |
| G1 | Node potting compound | Optical-grade platinum silicone, 30 A shore, clear | ~12 g (1 g per node) | Encapsulates C1/C2; optical coupling to web | Dispensed over nodes after placement in mould | proposed |
| G2 | Conformal coating | Acrylic, UV-traceable | ~0.5 mL | Protects C4 solder joints | Sprayed after assembly | proposed |
| H1 | Front mould half | CNC aluminium, 2-cavity (front/back), polished, with node locator pins | 1 tool (amortised) | Defines web geometry, opening pattern, node positions | B1/B2 cast in it | proposed |
| H2 | Back mould half | Identical to H1 | 1 tool (amortised) | Defines web geometry, opening pattern, node positions | B1/B2 cast in it | proposed |
| H3 | Core module overmould tool | CNC aluminium, single cavity | 1 tool (amortised) | Forms C5 over C4/D1 | C5 moulded in it | proposed |
| H4 | Node placement jig | 3D printed PETG, 12-position | 1 fixture (amortised) | Holds C1/C2 in mould during cast | Used in H1/H2 | proposed |
| J1 | Packaging — garment bag | Recycled LDPE, 0.05 mm, zip-lock | 1 | Retail protection | — | proposed |
| J2 | Packaging — hang tag | 350 gsm recycled card, string | 1 | Retail info | — | proposed |
| J3 | Packaging — box | F-flute corrugated, 1-unit | 1 | Ship protection | — | proposed |

**Total unique parts: 36** (meets ≥30 requirement)

---

## 2. Bill of Materials (BOM)

All prices are **estimates** at 100-unit pilot volume in AUD. True range: **±35 %** depending on supplier negotiation, silicone grade, PCB yield, and tooling amortisation schedule. Tooling amortised over 5 000 units.

| line | ref | description | unit cost AUD | qty | extended AUD | basis |
|------|-----|-------------|---------------|-----|--------------|-------|
| 1 | A1 | Base knit carrier, 0.6 m² @ 180 g/m² | 8.50 | 1 | 8.50 | proposed |
| 2 | A2 | Hem binding, 0.85 m | 0.60 | 1 | 0.60 | proposed |
| 3 | A3 | Neck binding, 0.55 m | 0.45 | 1 | 0.45 | proposed |
| 4 | A4 | Armhole binding, 2×0.45 m | 0.40 | 1 | 0.40 | proposed |
| 5 | A5 | Side seam tape, 2×0.25 m | 0.20 | 1 | 0.20 | proposed |
| 6 | B1 | Silicone web front, 0.45 kg @ $42/kg | 18.90 | 1 | 18.90 | proposed |
| 7 | B2 | Silicone web back, 0.45 kg @ $42/kg | 18.90 | 1 | 18.90 | proposed |
| 8 | B3 | Catalyst masterbatch, 9 g @ $120/kg | 1.08 | 1 | 1.08 | proposed |
| 9 | B4 | Fumed silica thickener, 15 g @ $80/kg | 1.20 | 1 | 1.20 | proposed |
| 10 | B5 | Pigment masterbatch, 5 g @ $200/kg | 1.00 | 1 | 1.00 | proposed |
| 11 | C1 | Node PCB assembly front (populated, tested) | 3.20 | 6 | 19.20 | proposed |
| 12 | C2 | Node PCB assembly back (populated, tested) | 3.20 | 6 | 19.20 | proposed |
| 13 | C3 | Node harness (cut, stripped, crimped, connectorised) | 4.50 | 1 | 4.50 | proposed |
| 14 | C4 | Core module PCB (rigid-flex, populated, programmed) | 28.00 | 1 | 28.00 | proposed |
| 15 | C5 | Core module overmould (TPU + labour) | 6.50 | 1 | 6.50 | proposed |
| 16 | C6 | Battery pouch cell 1200 mAh with protection PCB | 9.00 | 1 | 9.00 | proposed |
| 17 | D1 | PETG carrier laser-cut | 1.20 | 1 | 1.20 | proposed |
| 18 | D2 | Snap studs (4×) | 0.80 | 1 | 0.80 | proposed |
| 19 | E1 | Side buckle female (2×) | 1.10 | 2 | 2.20 | observed (count) |
| 20 | E2 | Side buckle male (2×) | 0.90 | 2 | 1.80 | observed (count) |
| 21 | E3 | Waist webbing 2×350 mm | 0.50 | 1 | 0.50 | proposed |
| 22 | F1 | Heat-transfer label | 0.35 | 1 | 0.35 | proposed |
| 23 | F2 | Regulatory label | 0.10 | 1 | 0.10 | proposed |
| 24 | G1 | Node potting silicone, 12 g @ $45/kg | 0.54 | 1 | 0.54 | proposed |
| 25 | G2 | Conformal coating, 0.5 mL | 0.08 | 1 | 0.08 | proposed |
| 26 | — | Sewing thread (polyester, 120 g ticket) | 0.25 | 1 | 0.25 | proposed |
| 27 | — | Overlock thread (polyester, 120 g ticket) | 0.30 | 1 | 0.30 | proposed |
| 28 | — | Bar-tack thread (nylon, 40 g ticket) | 0.15 | 1 | 0.15 | proposed |
| 29 | H1 | Front mould half amortisation (5 000 units) | 1.80 | 1 | 1.80 | proposed |
| 30 | H2 | Back mould half amortisation (5 000 units) | 1.80 | 1 | 1.80 | proposed |
| 31 | H3 | Core overmould tool amortisation (5 000 units) | 0.90 | 1 | 0.90 | proposed |
| 32 | H4 | Node placement jig amortisation (5 000 units) | 0.20 | 1 | 0.20 | proposed |
| 33 | J1 | Garment bag | 0.40 | 1 | 0.40 | proposed |
| 34 | J2 | Hang tag | 0.25 | 1 | 0.25 | proposed |
| 35 | J3 | Ship box | 0.60 | 1 | 0.60 | proposed |
| 36 | — | Direct labour (cut, sew, cast, pot, assemble, test) @ $35/h, 1.2 h/unit | 42.00 | 1 | 42.00 | proposed |
| **TOTAL** | | | | | **193.85** | |

**Estimated BOM + labour per unit at 100-off: AUD 193.85 ±35 %**  
Tooling capital (non-recurring): ~AUD 28 500 for H1–H4.

---

## 3. Construction Plan

### 3.1 Web Manufacturing Route Selection

**Chosen route: Cast platinum-cure silicone onto knit carrier in matched aluminium moulds.**

**Why not alternatives:**

| alternative | rejection reason |
|-------------|------------------|
| Direct 3D print (DLP/LCD) | Cannot achieve drape/sag at openings; layer lines trap bacteria; no stretch recovery; node embed requires post-print cavity fill — adds steps. |
| Injection moulding (LSR) | Geometry is a thin, highly perforated sheet with undercut openings — mould venting and ejection impossible without tearing. |
| Dip coating knit | Uncontrolled thickness at openings; web would close small holes; node embed requires separate fixture and second dip. |
| Knit-only (no silicone) | Reference shows translucent gel web with physical openings — knit alone cannot replicate optical depth or node embed. |
| Sheet lamination (pre-cast silicone film + laser-cut + bond to knit) | Bond line delaminates at stretch; laser-cut edges fuse shut; node embed requires through-hole registration. |

**Cast-on-carrier advantages:** Single cure cycle locks nodes, defines opening geometry via mould pins, knit carries all tension, silicone thickness self-levels to ~1.2 mm (proposed) at webs
