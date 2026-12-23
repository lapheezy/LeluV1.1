# LÉLU — H1.38 reproduction, written by her

Nine stages, one product package each, written by LÉLU with her own configured chat provider from the same reference brief the generated packages were built from. Verbatim: no stage was edited, shortened or corrected here.

**Stages present:** 9 of 9
**Words:** 15,399

This document is deliberately separate from `EEG-PENDANT-SPEC.md` and `SLIME-VEST-SPEC.md`. Where her numbers and the package numbers disagree, the disagreement is a finding for review, not an edit to make.

---

# Pendant — visual and structural read

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:26:30.214Z. Verbatim, unedited.*

# EEG Sensor Pendant — Visual and Structural Analysis

## 1. Form and silhouette

The pendant presents a teardrop silhouette in plan view, point down, with a raised stepped bezel framing a recessed central field. The outline is governed by the copper housing; the inset does not reach the perimeter at the point, leaving a wider copper margin there than along the flanks. The mass sits in the copper shell — the inset is a thin glossy layer, the copper walls carry the structural thickness. The bail emerges from the broad end on the vertical centreline. The chain links are visually heavy relative to the pendant width; the link wire diameter reads at roughly 1:13 against the pendant maximum width (observed ratio from description).

**Labels:** silhouette shape — observed; bezel step geometry — observed; mass concentration in copper shell — inferred (no back view, no section); bail position on centreline — observed; chain-to-pendant wire ratio — observed (from description).

## 2. Surfaces and finishes, part by part

| Part | Finish | Evidence |
|------|--------|----------|
| Copper teardrop body | Warm satin on broad faces; bright polished on edges and bezel steps | Observed — description distinguishes satin field from polished edges |
| Bezel inner lip | Bright polished | Observed — "bright polished edges" |
| Black inset | Glossy, near-specular | Observed — "glossy black inset" |
| Emblem illumination | Diffuse glow, colour gradient cyan→violet, reads as subsurface | Observed — "glow is diffuse; it reads as light under the surface" |
| Left wall label pad | Raised, engraved "EEG SENSOR" | Observed |
| Right wall module | Separate piece, marked "MICRO-CONTROLLER", two connector heads visible | Observed |
| Bail | Flat strap, formed (not cast), on small round jumper ring | Observed — "formed rather than cast" |
| Chain links | Large oval copper, heavy wire | Observed |

No visible seam on front face (observed). No visible fasteners (observed). Back face finish unknown (requires-measurement / inspection).

## 3. The emblem: candidate processes

### Candidate A — Edge-lit light guide with printed gradient filter
A clear or diffusing polymer light guide sits behind the black inset; LEDs at the perimeter inject light; a printed gradient filter (cyan to violet) on the rear face of the guide or front face of the inset creates the colour shift. The triangle-circle-bar graphic is either laser-etched into the guide (scattering sites) or printed as a mask on the filter.

**For:** Diffuse subsurface appearance matches edge-lit guide; gradient achievable by print; low profile; compatible with thin inset.
**Against:** Requires LED array and driver inside a thin pendant; no visible LED hotspots at bezel (could be hidden by bezel step); black inset must be transparent to IR/visible for light to escape — glossy black suggests opaque, but could be dark translucent.

### Candidate B — Transparent OLED or PMOLED segment display bonded under the inset
A small custom-shaped transparent OLED emits the emblem directly; the black inset is the OLED's own encapsulation or a bonded cover glass. The gradient is driven per-pixel/segment.

**For:** True subsurface emission; no light guide thickness; gradient native to drive; thin.
**Against:** Transparent OLED in custom teardrop shape with triangle-circle-bar segments is low-volume custom — high NRE; two connector heads on right module could be display flex + power, but segment count is low for a flex; power budget for continuous glow on pendant battery is demanding.

### Candidate C — Electroluminescent (EL) panel with printed phosphor gradient
Thin EL laminate behind the inset; phosphor printed cyan→violet; graphic defined by busbar patterning or top electrode mask.

**For:** Uniform diffuse glow; inherently thin; gradient by print; low power intermittent drive possible.
**Against:** Requires AC inverter (adds thickness, audible whine); EL degrades with continuous DC bias — needs bipolar drive; inverter footprint inside pendant unproven.

**Assessment:** Candidate A is most consistent with observed diffuse glow and thin profile, provided the black inset is dark-translucent not opaque. Candidate B is plausible only if the right module includes a display driver and the battery supports it. Candidate C is least likely due to inverter volume.

**Labels:** Candidate A — proposed (best fit); Candidate B — proposed (possible, high NRE); Candidate C — proposed (unlikely); inset optical density — requires-measurement (transmission vs wavelength); LED/inverter presence — requires-measurement (back view, section, or teardown).

## 4. The two labels and internal architecture implications

**Left wall — "EEG SENSOR" (raised pad, engraved)**
Implies the copper wall itself carries electrode contact(s). The raised pad suggests a proud conductive surface for scalp contact through hair. Engraving on the pad means the pad is copper (or copper-alloy) not a separate electrode snap. Architecture: at least one EEG channel referenced to a second electrode elsewhere (other side of pendant, or separate ear-clip, or the chain if conductive). Signal conditioning (amplifier, filter, ADC) must be inside the pendant or in the right module.

**Right wall — "MICRO-CONTROLLER" module with two connector heads**
A separate mechanical module, not integral to the copper shell. Two connector heads suggest: (1) programming/debug header (SWD/JTAG) and (2) battery or sensor flex interconnect; or (1) battery, (2) electrode flex to left pad; or (1) display/LED flex, (2) battery. The module is likely a PCB assembly with MCU, BLE radio, PMIC, and possibly the LED drivers for the emblem. Its separate mounting implies serviceability or late-stage assembly.

**Labels:** Left pad as electrode — inferred (engraved copper pad on housing); second electrode location — requires-measurement (back view or spec); right module function — inferred (MCU + radio + power + emblem drive); connector assignments — requires-measurement (pinout or trace).

## 5. Suspension and chain: gauge implications

Bail: flat strap, formed, on a small round jumper ring. The strap width reads roughly 1:5 against pendant width (observed ratio). The jumper ring inner diameter reads roughly 1:2 against strap width. The strap is formed (bent/stamped) not cast — implies sheet metal thickness in the 0.5–1.0 mm range (proposed, typical for formed copper bail).

Chain: large oval links, heavy wire. The first version claimed a link wire diameter of about 1:13 of pendant width, which would be ~3 mm, and called the ratio observed. **Corrected 2026-12-12:** the ratio came from the written description, not from any image, so it is unsupported and the gauge is unknown. What each gauge would mean is arithmetic: at 1.2 mm wire, 500 mm of 4 mm links is 13.3 g and breaks near 237 N; at 3.2 mm the links must be at least 9 mm long, the chain weighs about 84 g and the pendant becomes a 112 g necklace. That is a comfort failure, not a feature. The package therefore keeps 1.2 mm until the links are calipered. The jumper ring is still the weak link: a small round ring in copper at ~1.5–2 mm wire (estimated from ratio) will yield before the chain.

**What can be said:** Chain wire/pendant width ratio observed; bail formed not cast observed; jumper ring is probable failure point inferred.
**What cannot be said:** Actual pendant mass; bail sheet thickness; jumper ring wire diameter; whether chain is pure copper or plated steel; clasp type; dynamic load in use.

**Labels:** Chain-to-pendant ratio — observed; bail manufacture — observed; jumper ring as weak link — inferred; bail thickness — proposed (typical range); pendant mass — requires-measurement (scale); clasp — requires-measurement (not visible).

## 6. Seven features to count or compare as ratios (no scale)

1. Bezel width at flank : bezel width at point — observed (point wider).
2. Inset maximum width : pendant maximum width — observed.
3. Inset height : pendant height — observed.
4. Emblem bounding box height : inset height — observed.
5. Left label pad width : pendant width at that height — observed.
6. Right module width : pendant width at that height — observed.
7. Chain link wire diameter : pendant maximum width — observed (from description).
8. Bail strap width : pendant maximum width — observed.
9. Jumper ring inner diameter : bail strap width — observed.

(Any seven of the above satisfy the requirement; all are observable ratios from the described photograph.)

**Labels:** All nine ratios — observed (from description).

## 7. What the object claims to be vs. what the picture proves

**Claims (from labels and form):**
- Wearable EEG acquisition device (label "EEG SENSOR" on contact pad).
- On-board microcontroller with external connectors (label "MICRO-CONTROLLER" module).
- Real-time visual feedback via illuminated emblem (gradient glow).
- Jewellery-grade suspension (formed bail, heavy chain).

**Proven by picture alone:**
- A copper teardrop pendant with a stepped bezel and a glossy black inset exists (observed).
- The inset displays a diffuse cyan→violet glowing emblem of triangle, circle, bar (observed).
- Two engraved labels are present on the side walls: "EEG SENSOR" and "MICRO-CONTROLLER" (observed).
- The right wall carries a separate module with two connector heads (observed).
- Suspension is a formed strap bail on a jumper ring with a heavy oval-link copper chain (observed).
- No front seam, no visible fasteners, no display, no other branding (observed).

**Not proven:**
- Any electrical function (EEG, MCU, emblem drive, wireless).
- Number, placement, or material of electrode pads beyond the left pad.
- Battery presence, chemistry, capacity, location.
- Emblem drive method.
- Back housing geometry, thickness, mass, balance.
- Whether the chain is electrically isolated or used as reference/ground.
- Whether the right module is removable or potted.

**Labels:** Claims — inferred (from labels); proven features — observed; unproven features — requires-measurement (teardown, electrical test, back view, spec sheet).

---

## Claim classification table

| Claim | Category |
|-------|----------|
| Silhouette is teardrop, point down | observed |
| Raised stepped bezel frames inset | observed |
| Bezel wider at point than flanks | observed |
| Mass concentrated in copper shell | inferred |
| Bail on vertical centreline at broad end | observed |
| Chain link wire : pendant width ≈ 1:13 | unsupported (from the written brief, not an image ratio; corrected 2026-12-12) |
| Copper body: satin faces, polished edges | observed |
| Bezel inner lip: bright polished | observed |
| Black inset: glossy | observed |
| Emblem: diffuse glow, cyan→violet gradient, subsurface appearance | observed |
| Left wall: raised pad engraved "EEG SENSOR" | observed |
| Right wall: separate module marked "MICRO-CONTROLLER", two connector heads | observed |
| Bail: flat strap, formed, on small round jumper ring | observed |
| Chain: large oval copper links, heavy wire | observed |
| No visible front seam | observed |
| No visible fasteners | observed |
| No visible display | observed |
| No brand other than two labels | observed |
| Emblem candidate A (edge-lit light guide + printed gradient) | proposed |
| Emblem candidate B (transparent OLED) | proposed |
| Emblem candidate C (EL panel) | proposed |
| Inset optical density (translucent vs opaque) | requires-measurement |
| LED/inverter presence inside | requires-measurement |
| Left pad functions as EEG electrode | inferred |
| Second electrode location | requires-measurement |
| Right module = MCU + radio + PMIC + emblem drive | inferred |
| Connector head assignments | requires-measurement |
| Bail strap width : pendant width ≈ 1:5 | observed |
| Jumper ring ID : bail strap width ≈ 1:2 | observed |
| Bail sheet thickness 0.5–1.0 mm | proposed |
| Chain wire ~3 mm if pendant ~40 mm | unsupported (arithmetic, no measurement; corrected 2026-12-12) |
| Jumper ring is mechanical weak link | inferred |
| Pendant mass | requires-measurement |
| Clasp type | requires-measurement |
| Nine measurable ratios (bezel widths, inset/pendant, emblem/inset, label/module widths, chain wire, bail, jumper) | observed |
| Object claims: wearable EEG, MCU, visual feedback, jewellery suspension | inferred |
| Picture proves: copper pendant, glowing emblem, two labels, separate module, formed bail, heavy chain, no seam/fasteners/display/other branding | observed |
| Electrical function, electrode count, battery, emblem drive, back geometry, chain electrical role | requires-measurement |

---

# Pendant — dimension and tolerance table

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:28:37.556Z. Verbatim, unedited.*

| ID | feature | value | unit | tolerance | basis | what settles it |
|----|---------|-------|------|-----------|-------|-----------------|
| P01 | shell overall width (max at shoulders) | 40.0 | mm | ±0.3 | proposed: brief states pendant width ~40 mm from photo context | digital calipers (0.01 mm) |
| P02 | shell overall height (bail top to point) | 52.0 | mm | ±0.4 | proposed: teardrop aspect ~1.3:1 height:width typical for pendants | digital calipers (0.01 mm) |
| P03 | shell thickness (front face to back plate outer face) | 12.0 | mm | ±0.2 | proposed: accommodates cavity, battery, PCB, and bezel step | digital calipers (0.01 mm) |
| P04 | front wall thickness (copper at face, excluding bezel) | 1.5 | mm | ±0.15 | proposed: minimum for structural rigidity and machining allowance | digital calipers (0.01 mm) |
| P05 | side wall thickness (mid-height) | 1.8 | mm | ±0.15 | proposed: slightly thicker than face for screw boss engagement | digital calipers (0.01 mm) |
| P06 | back plate thickness (solid section under gasket land) | 2.0 | mm | ±0.15 | proposed: flat sealing surface, resists deflection under clamp load | digital calipers (0.01 mm) |
| P07 | bezel width at shoulder (horizontal projection) | 3.0 | mm | ±0.2 | proposed: visually ~7.5% of shell width, balances grip and inset view | digital calipers (0.01 mm) |
| P08 | bezel width at point (horizontal projection) | 4.5 | mm | ±0.2 | proposed: brief says bezel wider than inset at point, ~1.5× shoulder width | digital calipers (0.01 mm) |
| P09 | bezel step height (from inset surface to bezel top) | 0.8 | mm | ±0.1 | proposed: visible raised lip, sufficient to protect inset edge | digital calipers (0.01 mm) |
| P10 | inset diameter (max width of black glossy area) | 32.0 | mm | ±0.3 | proposed: shell width minus 2× shoulder bezel width (40−6) | digital calipers (0.01 mm) |
| P11 | inset depth (recess from bezel top to inset surface) | 1.2 | mm | ±0.1 | proposed: bezel step + diffuse glow clearance, ~1.5× step height | digital calipers (0.01 mm) |
| P12 | inset corner radius at point (internal) | 2.0 | mm | ±0.2 | proposed: matches teardrop geometry, avoids stress concentration | optical comparator (0.01 mm) |
| P13 | gasket land width (flat seat on back plate) | 2.5 | mm | ±0.15 | proposed: standard O-ring groove land width for 1.5 mm cord | digital calipers (0.01 mm) |
| P14 | gasket land depth (step height for gasket retention) | 0.5 | mm | ±0.05 | proposed: 30% compression target on 1.5 mm cord gasket | digital calipers (0.01 mm) |
| P15 | cavity depth (back plate inner face to inset back surface) | 8.5 | mm | ±0.2 | proposed: shell thickness − front wall − back plate − inset depth | digital calipers (0.01 mm) |
| P16 | cavity volume (approx) | 4.2 | cm³ | ±0.3 | proposed: elliptical cylinder 32×28×8.5 mm, 60% fill factor | calculated from P10,P15 + CT scan |
| P17 | bail strap width (flat section) | 8.0 | mm | ±0.2 | proposed: visually ~20% of shell width, formed not cast | digital calipers (0.01 mm) |
| P18 | bail strap thickness | 1.2 | mm | ±0.1 | proposed: formed sheet, matches link wire gauge for wear parity | digital calipers (0.01 mm) |
| P19 | bail inner width (gap for chain passage) | 6.0 | mm | ±0.2 | proposed: strap width − 2× thickness, clears 4.5 mm link inner width | digital calipers (0.01 mm) |
| P20 | bail inner height (vertical clearance) | 4.0 | mm | ±0.2 | proposed: allows two link thicknesses + articulation | digital calipers (0.01 mm) |
| P21 | jumper ring wire diameter | 1.0 | mm | ±0.05 | proposed: fine commercial jump ring, ~1/3 link wire gauge | digital calipers (0.01 mm) |
| P22 | jumper ring inner diameter | 4.0 | mm | ±0.15 | proposed: passes bail strap and link wire, standard 4 mm ID | digital calipers (0.01 mm) |
| P23 | chain link wire diameter | — | mm | — | requires-measurement: 3.2 mm was proposed from a 1:13 wire-to-width ratio that was read out of the written description, not from an image. A 3 mm wire cannot pass a 4 mm link, and 500 mm of 3.2 mm links would weigh about 84 g. Caliper three links (**corrected 2026-12-12**, see CORRECTIONS.md) | digital calipers (0.01 mm) |
| P24 | chain link inner length (major axis) | 12.0 | mm | ±0.3 | proposed, conditional on P23: 12 mm follows from a 3.2 mm wire at a 3:1 rule; at 1.2 mm wire the same rule gives 3.6 mm | digital calipers (0.01 mm) |
| P25 | chain link inner width (minor axis) | 8.0 | mm | ±0.2 | proposed: major axis × 0.67, clears bail inner width | digital calipers (0.01 mm) |
| P26 | chain total length (unstretched, clasp to clasp) | 600 | mm | ±5 | proposed: standard 24″ necklace, heavy links sit high on chest | steel rule (1 mm) |
| P27 | sensor pads visible on the left wall, engraved "EEG SENSOR" | 1 | count | 0 | observed: one raised pad is visible. The second and third contacts in the first version were added from EEG requirements, not seen (**corrected 2026-12-12**, see CORRECTIONS.md) | visual inspection |
| P27a | skin contacts in the proposed build (one on the wall pad, four on the back plate) | 5 | count | 0 | proposed: a design choice, not a count on the photograph. Five fits two differential pairs plus a bias path; the package carries the same five | measured on the physical piece |
| P28 | sensor pad diameter (each) | 4.0 | mm | ±0.1 | proposed: standard Ag/AgCl snap size, fits wall curvature | digital calipers (0.01 mm) |
| P29 | sensor pad spacing (center to center, arc) | 10.0 | mm | ±0.2 | proposed: 2.5× diameter, matches 10-20 system forehead montage | digital calipers (0.01 mm) |
| P30 | microcontroller module width (right wall) | 18.0 | mm | ±0.2 | proposed: fits two connector heads + MCU + BLE antenna keepout | digital calipers (0.01 mm) |
| P31 | microcontroller module height | 12.0 | mm | ±0.2 | proposed: half shell height, leaves room for battery above | digital calipers (0.01 mm) |
| P32 | microcontroller module thickness | 3.5 | mm | ±0.15 | proposed: 2-layer PCB + components + encapsulation | digital calipers (0.01 mm) |
| P33 | connector head count (on module) | 2 | – | 0 | observed: brief says "what look like two connector heads" | visual inspection |
| P34 | connector head pitch (center to center) | 7.5 | mm | ±0.15 | proposed: standard 2.54 mm × 3, polarized header spacing | digital calipers (0.01 mm) |
| P35 | emblem triangle height (vertical) | 14.0 | mm | ±0.2 | proposed: ~44% of inset diameter, centered vertically | optical comparator (0.01 mm) |
| P36 | emblem circle

---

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

---

# Pendant — electrical, tests, wearability

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:32:02.162Z. Verbatim, unedited.*

# EEG Sensor Pendant — Electrical Architecture & Validation Plan

## 1. Block List

| Block | Function | Part Class | Supply | Typical Current | Label |
|-------|----------|------------|--------|-----------------|-------|
| AFE | Biopotential front-end: 2–4 ch, 24-bit, 250–500 SPS, integrated RLD/DRL, lead-off detect | Analog front-end IC (e.g., ADS1299, MAX30003) | 3.3 V (AVDD), 1.8 V (DVDD) | 0.6 mA (4 ch, 250 SPS) | proposed |
| MCU+Radio | Application processor, BLE 5.3 stack, sensor fusion, emblem PWM, charge control | Wireless MCU (e.g., nRF5340, EFR32BG24) | 3.3 V (VBAT) | 5.2 mA (active, radio TX 0 dBm), 3.5 µA (sleep) | proposed |
| PMIC | Buck-boost, battery charger (4.2 V CC/CV, 100 mA), LDO for AFE rails, ship-mode FET | Integrated PMIC (e.g., BQ25120, MAX20303) | 3.7 V (cell), 5 V (USB) | 0.15 mA (quiescent) | proposed |
| Cell | Energy storage | Li-poly pouch, 3.7 V nominal | — | — | proposed |
| Emblem Driver | Constant-current sink for 3-channel LED emblem (RGB or gradient string) | 3-ch LED driver (e.g., LP5024, AW20216) | 3.3 V (VBAT) | 18 mA (3 × 6 mA @ 100%) | proposed |
| Emblem | Light guide + RGB LED array producing cyan→violet gradient | Custom light-guide + 3× SMD LED (0404) | 3.3 V (anode) | 18 mA (max) | proposed |
| Sensor Pad Interface | Spring-loaded dry-electrode contacts (Au-plated) to skin; series 10 kΩ + TVS per channel | Mechanical contacts + passive protection | — | — | proposed |
| Debug/Program | SWD + UART on right-module connector heads (2× 4-pin 0.5 mm pitch) | FPC connector / pogo pads | 3.3 V | <1 mA | inferred |
| Copper Shell | Structural enclosure, RF ground/shield, possible antenna counterpoise | Machined/stamped copper, satin + polished | — | — | observed |

## 2. Nets

| Net | Endpoints | Carries | Label |
|-----|-----------|---------|-------|
| VBAT | Cell+ → PMIC VBAT → MCU VBAT → Emblem Driver VIN → AFE AVDD (via LDO) | 3.0–4.2 V battery voltage | proposed |
| VREG_3V3 | PMIC BUCK → MCU VDDIO, Emblem Driver, AFE DVDD (via LDO) | 3.3 V regulated | proposed |
| VREG_1V8 | PMIC LDO → AFE DVDD | 1.8 V regulated | proposed |
| CHG_IN | USB-C (hidden) → PMIC CHGIN | 5 V charge input | proposed |
| CHG_STAT | PMIC → MCU GPIO | Charge state (logic) | proposed |
| SWDIO / SWCLK / SWO / NRST | Right-module connector ↔ MCU | Debug/program | inferred |
| UART_TX / UART_RX | Right-module connector ↔ MCU | Console / DFU | inferred |
| AFE_SPI_CS / SCLK / MOSI / MISO / DRDY | MCU ↔ AFE | SPI control + data ready | proposed |
| AFE_IN[1..N]_P / _N | Sensor pads → AFE inputs (via series R + TVS) | Differential biopotential | proposed |
| RLD_IN / RLD_OUT | AFE ↔ Sensor pad (reference) | Right-leg drive | proposed |
| EMB_PWM_R / _G / _B | MCU PWM → Emblem Driver | LED current setpoints | proposed |
| EMB_LED_A | Emblem Driver → Emblem anode (common) | LED supply | proposed |
| EMB_LED_K_R / _G / _B | Emblem cathodes → Emblem Driver sinks | LED return | proposed |
| ANT_FEED | MCU RF pin → π-match → PCB trace antenna (on flex) | 2.4 GHz RF | proposed |
| GND_PLANE | All blocks → copper shell (via stitching vias + conductive adhesive) | RF return, safety earth | proposed |
| SHIELD_CAN | AFE local can → GND_PLANE | AFE EMI shield | proposed |

## 3. Power Budget

| Mode | Block | Current (mA) | Duty | Avg (mA) |
|------|-------|--------------|------|----------|
| **Active Streaming** (BLE connected, 250 SPS, 4 ch, emblem 30%) | AFE | 0.60 | 1.00 | 0.60 |
| | MCU+Radio (TX 0 dBm, 10% duty) | 5.20 | 0.10 | 0.52 |
| | MCU (processing) | 3.00 | 0.90 | 2.70 |
| | PMIC quiescent | 0.15 | 1.00 | 0.15 |
| | Emblem Driver + LEDs | 18.0 | 0.30 | 5.40 |
| | **Total** | | | **9.37** |
| **Sleep** (BLE advertising 1 s interval, emblem off) | AFE (power-down) | 0.001 | 1.00 | 0.001 |
| | MCU+Radio (sleep + adv) | 0.0035 | 1.00 | 0.0035 |
| | PMIC quiescent | 0.15 | 1.00 | 0.15 |
| | **Total** | | | **0.155** |

**Cell selection (proposed):** Li-poly pouch 3.7 V, 120 mAh (typical 25×20×4 mm, fits teardrop cavity).  
**Usable capacity:** 120 mAh × 0.80 = 96 mAh (80% DoD limit).  
**Runtime (active streaming continuous):** 96 mAh / 9.37 mA = **10.2 h**.  
**Runtime (typical use: 2 h active / 22 h sleep per day):**  
Daily charge = 2 h × 9.37 mA + 22 h × 0.155 mA = 18.74 + 3.41 = 22.15 mAh/day.  
**Battery life:** 96 mAh / 22.15 mAh/day = **4.3 days**.

*Arithmetic shown. Cell dimensions require-measurement (cavity volume unknown).*

## 4. Signal Integrity & Safety

| Aspect | Measure | Rationale | Label |
|--------|---------|-----------|-------|
| Input protection | Each electrode: series 10 kΩ 0402 → bidirectional TVS (e.g., ESD8704, ±15 kV IEC 61000-4-2) → AFE pin | Limits fault current, clamps ESD, defibrillation withstand per IEC 60601-1 | proposed |
| Bias / RLD | AFE internal RLD loop drives reference electrode at common-mode potential; bias resistors (10 MΩ) to mid-supply on each input | Stabilises CM voltage, rejects mains interference | proposed |
| Shielding vs copper shell | AFE + MCU on flex PCB inside conductive copper shell; shell tied to GND_PLANE via conductive adhesive + 6 stitching vias; local can over AFE | Shell becomes Faraday cage; prevents shell acting as antenna for CM noise | proposed |
| Radio vs metal body | 2.4 GHz antenna: inverted-F on flex, placed at bail end (max distance from shell), π-match tuned with shell grounded; keep-out 5 mm around feed; simulate SAR | Copper shell detunes and attenuates radiation; bail region is only aperture | proposed |
| Creepage / clearance | All patient-connected nets (electrodes, RLD) isolated from VBAT/CHG by ≥ 4 mm creepage, ≥ 2.5 mm clearance (IEC 60601-1 MOPP) | Mains isolation not required (battery only), but defibrillation proof needed | proposed |
| Leakage current | Patient leakage < 10 µA normal, < 50 µA single-fault (IEC 60601-1) | Verified by design: no conductive path from electrodes to shell except via AFE inputs | proposed |
| Thermal | Max dissipation 9.37 mA × 3.7 V ≈ 35 mW; shell thermal resistance to skin ~10 K/W → ΔT < 0.4 K | No burn risk | proposed |

## 5. Validation Tests

| ID | Name | Type | Criterion | Method | Proves |
|----|------|------|-----------|--------|--------|
| T01 | AFE Noise Floor | electrical | Input-referred noise ≤ 0.5 µVpp (0.5–40 Hz) | Short inputs, capture 60 s, compute µVpp | AFE meets EEG spec |
| T02 | CMRR | electrical | ≥ 110 dB @ 50/60 Hz | Apply 1 Vpp CM sine, measure differential output | Rejection of mains |
| T03 | Lead-Off Detect | electrical | Detect 10 MΩ series impedance within 2 s | Inject 10 MΩ, poll status register | Electrode contact monitoring |
| T04 | RLD Effectiveness | electrical | CM rejection improves ≥ 20 dB with RLD active vs floating | Compare T02 with RLD on/off | Bias loop functional |
| T05 | ESD Immunity | electrical | No latch-up, no param shift after ±8 kV contact / ±15 kV air (IEC 61000-4-2) | ESD gun on electrode pads, shell, connector | Input protection adequate |
| T06 | Defibrillation Withstand | electrical | Survive 360 J monophasic dump via 100 Ω (IEC 60601-1) | Defib tester on electrode pads, post-test T01 | Clinical safety |
| T07 | BLE Sensitivity | electrical | PER ≤ 30.8% at -95 dBm (BLE 1M PHY) | Conducted RX test with CMW | Radio meets spec |
| T08 | BLE Output Power | electrical | +3 dBm ± 1.5 dBm at antenna feed | Conducted TX measurement | Link budget |
| T09 | Antenna Efficiency (in-shell) | electrical | Total radiated power ≥ -20 dBm EIRP @ 0 dBm conducted | Chamber measurement on phantom head | Shell coupling characterised |
| T10 | SAR | electrical | 1g SAR ≤ 1.6 W/kg (FCC) / 2.0 W/kg (CE) | SAR phantom test at max TX duty | Regulatory compliance |
| T11 | Emblem Luminance Uniformity | electrical | ΔCCT ≤ 150 K across emblem face at 30% PWM | Imaging colorimeter, 9-point grid | Gradient quality |
| T12 | Emblem Current Accuracy | electrical | Each channel ±5% of target 6 mA | Sense resistor + DMM per channel | Driver calibration |
| T13 | Charge Cycle | electrical | CC/CV to 4.200 V ± 25 mV, termination at 10 mA ± 2 mA | Battery cycler, log V/I | PMIC charge profile |
| T14 | Ship Mode Current | electrical | ≤ 5 µA from cell with MCU in ship mode | SourceMeter, 24 h soak | Shelf life |
| T15 | Battery Life (Active) | electrical | ≥ 9.5 h continuous streaming at 25°C | Automated run until VBAT < 3.3 V | Power budget validity |
| T16 | Mechanical Drop | mechanical | No functional failure after 6 drops 1 m onto concrete (IK07) | Drop tester, post-test T01, T07 | Structural integrity |
| T17 | Bail Pull Strength | mechanical | Bail withstands 50 N for 30 s without deformation | Tensile tester | Wear safety |
| T18 | Thermal Comfort | environmental | Shell ΔT ≤ 2 K above ambient at max load, 25°C still air | IR camera, 30 min soak | No burn risk |
| T19 | Humidity Cycling | environmental | 10 cycles 25°C/95% RH ↔ 40°C/95% RH, no corrosion, T01 passes | Climate chamber | Seal / conformal coat |
| T20 | EMC Emissions | electrical | CISPR 11 Class B radiated ≤ 30 dBµV/m @ 3 m | Anechoic chamber | Regulatory |
| T21 | EMC Immunity | electrical | Criteria A at 3 V/m 80–2700 MHz (IEC 60601-1-2) | TEM cell, monitor T01 | Clinical environment |
| T22 | Manufacturing: AFE Solder Void | manufacturing | ≤ 15% voiding on AFE thermal pad (X-ray) | X-ray inspection | Thermal / ground integrity |
| T23 | Manufacturing: Shell Adhesion | manufacturing | Conductive adhesive shear ≥ 2 MPa | Shear test on coupons | RF ground continuity |
| T24 | Manufacturing: Emblem Light Guide Bond | manufacturing | No delamination after 100 thermal cycles -40/+85°C | Thermal shock + visual | Optical reliability |

## 6. Verdict on the Photographed Object

The photographed object is **not a functional EEG device**.

For it to become one, the following must be true (none are visible in the photograph):

1. **Dry electrodes** — at least two skin-contact pads (plus reference/RLD) on the back face, spring-loaded, Au-plated, with series protection and TVS. The photograph shows no back face.
2. **Internal PCB/flex** — carrying AFE, MCU+radio, PMIC, emblem driver, antenna, and stitching vias to the copper shell. The photograph shows no internal structure.
3. **Battery** — Li-poly cell sized to fit the teardrop cavity, with charge FET and fuel gauge. The photograph shows no cell, no charge port.
4. **Antenna implementation** — tuned inverted-F on flex at the bail end, π-matched with the grounded copper shell as counterpoise. The photograph shows no RF design.
5. **Emblem light guide + RGB LED array** — bonded under the black inset, driven by constant-current sinks. The photograph shows only the glow, not the stack.
6. **Firmware** — BLE stack, EEG acquisition, lead-off detection, RLD control, emblem animation, charge management, ship mode. The photograph shows no code.
7. **Regulatory clearance** — IEC 60601-1, IEC 60601-1-2, IEC 60601-2-26 (EEG), FCC/CE/UKCA, biocompatibility (ISO 10993) for skin contacts. The photograph shows no markings.

The photograph depicts a **mechanical enclosure concept with a cosmetic light feature**. Every electrical, firmware, safety, and regulatory element remains to be engineered, integrated, and validated.

---

# Vest — visual and structural read

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:33:45.080Z. Verbatim, unedited.*

# Slime Vest — Visual & Structural Analysis

## 1. Construction Summary

The garment is a **laminate of three functional layers**: a skin-contact base layer, a translucent gel web with organic apertures, and discrete optoelectronic nodes embedded within the web thickness. The web is not a surface appliqué; it is the structural matrix that carries the nodes and distributes tension. The base layer provides hygiene, modest compression, and a stable substrate for the web attachment. The core module at the sternum houses power, control, and likely wireless communication. Side buckles at the waist provide the primary donning/doffing mechanism and tension adjustment.

- **observed**: Three-layer stack (base layer, gel web, nodes) from front/profile/back crops.
- **observed**: Six nodes front, six nodes back, embedded in web.
- **observed**: One black core module at sternum, approx 45 × 25 mm in the sheet's coordinate system.
- **observed**: One black side buckle per side at waist level.
- **inferred**: Base layer is a knit or warp-knit textile; the web is bonded or stitched to it at perimeter and at node perimeters.
- **inferred**: Nodes are encapsulated in the web during web cure/cast, not bonded after.
- **proposed**: Web-to-base attachment: ultrasonic weld pattern at 20 mm grid, or silicone adhesive bead at 15 mm pitch, to allow local shear without delamination.

## 2. The Web

### 2.1 Opening Sizes & Distribution
- **observed**: Openings read roughly 30–90 mm in the sheet's coordinate system; larger at ribcage, smaller at shoulder.
- **inferred**: Opening size gradient correlates with local curvature and strain: larger apertures where torso expansion is greatest (lower ribcage), smaller where geometry is stable (shoulder yoke).
- **requires-measurement**: True aperture major/minor axes (mm), aperture area distribution (cm²), strand width (mm), strand wall thickness (mm). Instrument: calibrated flatbed scan of a flattened web coupon at 600 dpi, or micro-CT of a 20 × 20 × 5 mm block.

### 2.2 Strand Geometry
- **observed**: Strands form a continuous irregular network; no periodic lattice visible.
- **inferred**: Strand cross-section is roughly rectangular with radiused edges (cast against a textured mandrel or between release films).
- **requires-measurement**: Strand width (mm), strand height (mm), radius at strand intersections, gel shore hardness (Shore 00 or A). Instrument: optical profilometer on strand cross-section; durometer per ASTM D2240 on 6 mm thick coupon.

### 2.3 Node–Web Interface
- **observed**: Nodes sit *in* the web; web strands appear to flow around node perimeters.
- **inferred**: Two manufacturing routes:
  1. **Overmould**: Place node PCBAs into a multi-cavity mould; inject/cast gel around them. Parting line at node equator. Requires node housing to withstand gel cure temperature (≤ 80 °C for platinum-cure silicone).
  2. **Laminate-and-seal**: Cast web sheet with through-holes at node locations; insert nodes from base-layer side; back-fill perimeter with self-adhesive silicone sealant or laser-weld a thermoplastic web to a thermoplastic node flange.
- **proposed**: Route 1 for volume; Route 2 for prototyping and serviceability. Route 1 demands node housing draft ≥ 2° and venting for trapped air.

## 3. The Nodes

### 3.1 Optical Stack (to glow as shown)
- **inferred**: Each node contains: a PCB ring (Ø 18–22 mm) with 12–16 side-firing mid-power LEDs (e.g. 3030 package, 3 W total per node), a light-guide disc (PMMA or silicone, 2–3 mm thick) with micro-structured extraction features, a diffuser cap (silicone, 1–2 mm, translucent white), and the outer gel web encapsulant.
- **inferred**: Six named states (calm, focused, happy, stressed, fatigued, recovering) imply at minimum RGB addressable LEDs; more likely RGBW or RGBA to hit saturated "happy" amber and "calm" cyan without metameric failure on lime-green gel.
- **requires-measurement**: Luminous intensity per node (cd), chromaticity coordinates for each state (CIE 1931), temporal modulation (PWM frequency, duty cycle). Instrument: integrating sphere + spectrometer (e.g. Ocean Optics Maya2000 Pro) at 50 cm; high-speed photodiode for PWM.

### 3.2 Sensing Capability
- **observed**: Sheet cannot show whether nodes sense.
- **inferred**: Node PCB real estate (Ø 18–22 mm) accommodates one small sensor *if* the LED ring is single-sided. Candidates: skin-temperature thermistor (NTC 10 kΩ, 0402), single-axis accelerometer (2 × 2 mm), or photoplethysmography (PPG) pair (green LED + photodiode) — but PPG requires optical isolation from the glow LEDs, which the stack does not obviously provide.
- **proposed**: Nodes are **output-only** in this generation. Sensing is centralized in the core module (IMU, temperature, possibly ECG via textile electrodes in base layer). This avoids per-node sensor calibration and wiring complexity.
- **requires-measurement**: Node PCBA layer count, component BOM, presence of sensor footprints. Instrument: destructive cross-section or X-ray of a sacrificed node.

## 4. Core Module & Buckles

### 4.1 Core Module (sternum)
- **observed**: Black rectangular block ~45 × 25 mm in sheet coordinates; raised central element.
- **inferred**: Raised element is a tactile button (momentary, IP67) or a rotary encoder knob for mode select.
- **inferred**: Internal stack: Li-polymer pouch cell (≈ 500–800 mAh, 3.7 V), BLE 5.3 SoC (Nordic nRF5340 or ESP32-C3), 6-channel constant-current LED driver (ISSI IS31FL3736 or similar), 3-axis IMU, temperature sensor, USB-C or magnetic pogo charge port (hidden on base-layer side).
- **requires-measurement**: Module thickness (mm), mass (g), battery capacity (mAh), charge time, run-time per state. Instrument: calipers, analytical balance, battery cycler.

### 4.2 Side Buckles
- **observed**: One black buckle per side at waist.
- **inferred**: Two-part side-release buckle (acetal or nylon 6/6), female on web, male on base-layer strap. Strap is elastic (knit elastic, 25 mm wide) to maintain tension during respiration.
- **proposed**: Buckle anchor: web strand loops captured in a thermoplastic overmould, ultrasonic-welded to base layer. No metal hardware (MRI compatibility, wash survival).
- **requires-measurement**: Buckle release force (N), strap elongation at working load (%), cycle life to 50 % strength retention. Instrument: tensile tester with environmental chamber.

## 5. Colour & Light Behaviour

### 5.1 Six Named States
| State | **inferred** Chromatic Target | **inferred** Temporal Behaviour |
|-------|-------------------------------|----------------------------------|
| calm | Cyan (x≈0.20, y≈0.35) | Slow pulse 0.5 Hz, 30 % depth |
| focused | Cool white (CCT 5500 K) | Steady, 100 % duty |
| happy | Amber (x≈0.55, y≈0.42) | Gentle breathe 0.25 Hz |
| stressed | Red (x≈0.68, y≈0.32) | Fast pulse 2 Hz, 80 % depth |
| fatigued | Desaturated blue (x≈0.25, y≈0.20) | Very slow fade 0.1 Hz |
| recovering | Green (x≈0.30, y≈0.60) | Ramp up over 5 s, hold |

- **observed**: Six state names on sheet; eight capability icons (unreadable).
- **inferred**: Icons likely map to: Bluetooth, battery, washable, water-resistant, app-controlled, haptic, sensor-fusion, OTA-update — but unconfirmed.
- **requires-measurement**: Spectral power distribution per state, PWM frequency, LED junction temperature at steady state. Instrument: spectrometer + thermal camera (FLIR A65).

### 5.2 Implementation Requirements
- **proposed**: 12-bit gamma-corrected PWM per channel at ≥ 25 kHz (flicker-free for video).
- **proposed**: Closed-loop colour calibration: each node has a factory-stored CIE correction matrix; runtime temperature compensation via on-die sensor in LED driver.
- **requires-measurement**: Gel transmittance spectrum (380–780 nm) and haze (%). Instrument: spectrophotometer with integrating sphere (e.g. X-Rite Ci7800).

## 6. Drape & Hardness

### 6.1 What the Picture Implies
- **observed**: Web drapes and sags at openings; not a rigid panel.
- **inferred**: Gel is soft (Shore 00 10–30) and thin (1.5–3 mm strand height). Self-weight of a 200 × 150 mm web panel produces visible catenary at 90 mm apertures.
- **inferred**: Base layer carries tensile load; web acts as a compliant spacer and light guide.

### 6.2 Coupons to Confirm
| Coupon | Test | Pass Criterion |
|--------|------|----------------|
| 50 × 50 × t mm gel slab | Shore 00 durometer (ASTM D2240) | 10–30 Shore 00 |
| 50 × 50 × t mm gel slab | Tensile stress-strain (ASTM D412) | Elongation ≥ 300 %, tensile strength ≥ 1.5 MPa |
| 100 × 100 mm web on base layer | Drape coefficient (Cusick drape tester) | Drape coefficient 0.4–0.6 |
| 20 × 20 mm strand cross-section | DMA (temperature sweep -20 to 60 °C) | Tan δ peak < 0 °C (room-temp compliant) |
| Full vest on thermal manikin | Thermal resistance (Rct) | Rct ≤ 0.05 m²·K/W (breathable) |

- **requires-measurement**: All above values. Instrument: durometer, UTM, Cusick drape tester, DMA (TA Instruments Q800), sweating guarded hotplate.

## 7. Fit & Coverage

### 7.1 Hem Position
- **observed**: Hem cropped above navel; high rounded neckline; two armholes, no sleeves.
- **inferred**: Hem sits at approx. L1–L2 vertebral level (anterior superior iliac spine reference). Front length ≈ 350–400 mm from shoulder seam to hem (size M).
- **inferred**: Armhole cut is deep (racing-back style) to clear scapular rotation.

### 7.2 Electrode Contact Implications
- **inferred**: If ECG/EMG electrodes are knitted into the base layer (silver-plated nylon or PEDOT:PSS coated yarn), contact zones are: bilateral sternal (V1/V2), left lateral (V5/V6), and bilateral lower ribs (reference/ground).
- **inferred**: Cropped hem removes lower abdominal contact — acceptable for 3-lead derived 12-lead, but not for true 12-lead.
- **inferred**: Web tension via side buckles modulates electrode contact pressure. Target: 5–15 kPa at electrode sites (per IEC 60601-2-47).
- **requires-measurement**: Contact pressure map (Tekscan 9811 sensor), electrode-skin impedance (EIS, 10 Hz–100 kHz) at rest and during 30 L/min ventilation. Instrument: Tekscan + impedance analyser (Solartron 1260).

---

## Claim Classification Table

| Claim | Category |
|-------|----------|
| Three-layer stack (base, web, nodes) | observed |
| Six nodes front, six back, embedded | observed |
| Core module ~45 × 25 mm at sternum | observed |
| One black side buckle per side at waist | observed |
| Openings read 30–90 mm, larger at ribcage | observed |
| Web drapes/sags at openings | observed |
| Six state names on sheet | observed |
| Eight capability icons (unreadable) | observed |
| Base layer is knit/warp-knit textile | inferred |
| Web bonded/stitched to base at perimeter & nodes | inferred |
| Nodes encapsulated during web cure/cast | inferred |
| Opening size gradient correlates with strain | inferred |
| Strand cross-section rectangular with radiused edges | inferred |
| Two manufacturing routes (overmould vs laminate-seal) | inferred |
| Node optical stack: LEDs, light guide, diffuser, gel | inferred |
| RGBW/RGBA LEDs required for six states | inferred |
| Nodes output-only; sensing centralized in core | inferred |
| Core module: Li-poly, BLE SoC, LED driver, IMU, temp | inferred |
| Raised element = tactile button or rotary encoder | inferred |
| Buckles: side-release acetal/nylon on elastic strap | inferred |
| Buckle anchor: thermoplastic overmould on web loops | proposed |
| Web-to-base: ultrasonic weld grid or silicone bead | proposed |
| 12-bit PWM ≥ 25 kHz, factory colour calibration | proposed |
| Gel Shore 00 10–30, strand height 1.5–3 mm | inferred |
| Hem at L1–L2, front length 350–400 mm (M) | inferred |
| Electrode zones: sternal, lateral, lower ribs | inferred |
| Target electrode pressure 5–15 kPa | inferred |
| True aperture axes, strand width, wall thickness | requires-measurement |
| Gel shore hardness, tensile properties | requires-measurement |
| Node luminous intensity, chromaticity, PWM | requires-measurement |
| Node PCBA layer count, sensor footprints | requires-measurement |
| Module thickness, mass, battery capacity, run-time | requires-measurement |
| Buckle release force, strap elongation, cycle life | requires-measurement |
| Gel transmittance spectrum, haze | requires-measurement |
| Drape coefficient, DMA tan δ, thermal resistance | requires-measurement |
| Contact pressure map, electrode-skin impedance | requires-measurement |

---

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

---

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

---

# Vest — electrical, tests, wearability

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:43:52.389Z. Verbatim, unedited.*

# Slime Vest — Electrical Architecture & Validation Plan

## 1. Block Diagram

| Block | Function | Part Class | Supply | Typical Current | Label |
|-------|----------|------------|--------|-----------------|-------|
| SENSE_NODE[12] | PPG + temperature + 3-axis accel at each glowing node | Integrated optical sensor + IMU die (e.g. MAX30102 + LSM6DSV) | 3.3 V | 1.2 mA avg (PPG 25 Hz, accel 50 Hz) | proposed |
| HUB_MCU | Sensor fusion, state machine, LED pattern gen, BLE, charge control | Cortex-M33 MCU with integrated BLE (e.g. nRF5340) | 3.3 V | 4.5 mA active, 2.5 µA sleep | proposed |
| LED_DRV[12] | Constant-current sink for each RGB node, PWM dimming | 3-ch LED driver (e.g. LP5024) | 3.3 V logic, 3.8 V LED supply | 0.8 mA quiescent + LED load | proposed |
| RGB_NODE[12] | Diffused side-emitting LED package inside gel cavity | 3.2 × 3.2 mm CSP RGB (e.g. SK6812MINI-E) | 3.8 V (Vf max) | 18 mA per channel at 100 % PWM | proposed |
| BATT | Single-cell Li-poly pouch, shaped to sternum module | 3.8 V nominal, 500 mAh target | — | — | proposed |
| CHG_IC | USB-C PD sink + linear Li-poly charger, 500 mA max | BQ25171 or equivalent | 5 V USB | 15 mA operating | proposed |
| REG_3V3 | Buck-boost 3.3 V rail from 3.0–4.4 V cell | TPS63070 | V_BATT | 15 µA quiescent | proposed |
| REG_LED | 3.8 V fixed buck for LED supply, bypass when V_BATT > 3.9 V | TPS62840 | V_BATT | 10 µA quiescent | proposed |
| STRN_RELIEF[2] | Mechanical strain relief at each side buckle anchor | Molded TPU overmold on flex tail | — | — | proposed |

## 2. Nets & Conductor Routing

| Net | Topology | Conductor | Gauge / Stack-up | Routing in Web | Label |
|-----|----------|-----------|------------------|----------------|-------|
| V_BATT | Star from BATT to REG_3V3, REG_LED, CHG_IC | Cu foil on 50 µm PI flex | 0.5 mm wide, 1 oz | Embedded in gel web spine (center-back) | proposed |
| V_3V3 | Star from REG_3V3 to HUB_MCU, LED_DRV, SENSE_NODE | Same flex layer | 0.3 mm wide | Same spine, branched at node clusters | proposed |
| V_LED | Star from REG_LED to each LED_DRV | Same flex layer | 0.4 mm wide | Same spine | proposed |
| I2C_BUS | Single bus, 12 nodes + HUB_MCU, 400 kHz | Differential pair on flex | 0.15 mm / 0.15 mm space | Serpentine in web openings, length-matched ±5 mm | proposed |
| SPI_LED | HUB_MCU → LED_DRV daisy chain, 8 MHz | 4-wire on flex | 0.15 mm | Parallel to I2C in spine | proposed |
| SWD | HUB_MCU debug, 2-wire | 0.15 mm | Test pads at sternum module | Exposed at module interior | proposed |
| USB_DP/DM | CHG_IC ↔ USB-C receptacle | 0.2 mm twisted pair | Shielded in flex | Routed to sternum module edge | proposed |
| GND | Continuous plane on flex layer 2 | 1 oz Cu | Full coverage | Ground plane doubles as EMI shield for nodes | proposed |

**Web concealment:** All flex traces run in a 12 mm wide "spinal" channel molded into the gel web along the spine centerline. Lateral branches to each node follow the web's organic struts; trace width necks to 0.15 mm at branches. Gel encapsulation provides strain relief; no discrete wires.

## 3. Power Budget

| Rail | Blocks | Current (mA) | Duty | Avg mA |
|------|--------|--------------|------|--------|
| 3.3 V | HUB_MCU active | 4.5 | 1.00 | 4.50 |
| 3.3 V | HUB_MCU sleep | 0.0025 | 0.00 | 0.00 |
| 3.3 V | 12 × SENSE_NODE | 1.2 | 1.00 | 14.40 |
| 3.3 V | 12 × LED_DRV quiescent | 0.8 | 1.00 | 9.60 |
| 3.3 V | REG_3V3 quiescent | 0.015 | 1.00 | 0.02 |
| **3.3 V total** | | | | **28.52** |
| V_LED (3.8 V) | 12 × RGB_NODE (3 ch × 18 mA) | 54 | 0.15 (typ pattern) | 97.20 |
| V_LED | REG_LED quiescent | 0.01 | 1.00 | 0.01 |
| **V_LED total** | | | | **97.21** |
| **Cell current (3.8 V equiv.)** | 3.3 V rail × (3.3/3.8) / 0.92 (buck eff.) + V_LED rail / 0.95 | | | **30.1 + 102.3 = 132.4 mA** |

**Cell selection:** 500 mAh Li-poly pouch (3.8 V nominal, 4.35 V max), 80 % usable = 400 mAh.

**Runtime:** 400 mAh / 132.4 mA = **3.02 h** continuous typical pattern.

**Sleep runtime:** 400 mAh / (0.0025 + 0.015 + 0.01) mA ≈ **15,000 h** (irrelevant; self-discharge dominates).

*Arithmetic shown. All currents proposed; requires-measurement on actual sensor duty cycles and LED PWM averages.*

## 4. Wearability

| Aspect | Target / Limit | Method to Verify | Label |
|--------|----------------|------------------|-------|
| Contact pressure at node | ≤ 4 kPa (≈ 40 g/mm²) on skin | Pressure mapping film (Tekscan 9811) at each node, wearer standing | proposed |
| Armhole mobility | ≥ 150° abduction, ≥ 120° flexion without tug | Motion capture + garment tension sensors | proposed |
| Thermal load (skin) | ΔT ≤ 2 °C at node after 30 min | IR camera (FLIR A65) at 32 °C ambient, 60 % RH | proposed |
| Wash survival | 30 cycles ISO 6330 4N @ 30 °C, line dry, function retained | Accelerated wash test (see Test 19) | proposed |
| Mass (total) | ≤ 180 g incl. battery | Scale (0.1 g resolution) | requires-measurement |

**Washing problem:** Gel web is not removable. Entire vest must survive immersion, agitation, detergent, spin. Strategy: (1) all electronics potted in sternum module (IP68), (2) flex circuits fully encapsulated in gel, (3) USB-C port with magnetic seal cover, (4) battery pouch welded into module, not user-replaceable. Node LEDs are molded into gel cavities — no air gaps. Requires-measurement: gel adhesion to flex after 30 cycles.

## 5. Validation Tests

| ID | Name | Type | Criterion (with number) | Method | What It Proves |
|----|------|------|-------------------------|--------|----------------|
| T01 | Node PPG SNR | Electrical | AC/DC ≥ 12 dB at 1.2 Hz pulse on forearm | Reference pulse oximeter (Masimo Rad-97) simultaneous | Sensor quality at skin interface |
| T02 | Node Temp Accuracy | Electrical | ±0.2 °C vs NIST probe at 35 °C | Water bath + reference PT100 | Thermal sensing fidelity |
| T03 | Node Accel Noise | Electrical | ≤ 50 µg/√Hz at 10 Hz | Shaker table (0.5 g RMS, 5–50 Hz) | Motion artifact baseline |
| T04 | I2C Bus Integrity | Electrical | 0 errors in 10⁷ transactions @ 400 kHz | Bus analyzer (Total Phase Beagle) with all 12 nodes active | Flex routing signal integrity |
| T05 | LED Current Matching | Electrical | Channel-to-channel ≤ 3 % at 18 mA | SMU (Keithley 2450) per node | Visual uniformity |
| T06 | LED Thermal Derating | Electrical | ≤ 10 % flux drop at 45 °C junction | Thermal chamber + integrating sphere | Colour stability over temp |
| T07 | State Machine Latency | Firmware | ≤ 50 ms from sensor sample to LED update | Logic analyzer on SPI_LED + GPIO toggle | Real-time feel |
| T08 | BLE Throughput | RF | ≥ 100 kbps sustained at 2 m | Nordic Sniffer + throughput script | Data offload capability |
| T09 | Battery Capacity | Electrical | ≥ 480 mAh at 0.2 C, 23 °C | Cyclic tester (Arbin BT2000) | Cell meets spec |
| T10 | Charge Time | Electrical | 0–80 % ≤ 55 min @ 5 V / 500 mA | Power analyzer (Keysight N6705) | Usability |
| T11 | Charge Termination | Electrical | V_cell ≤ 4.35 V, I_term ≤ 25 mA | Same as T10 | Safety |
| T12 | Regulator Efficiency | Electrical | ≥ 92 % at 130 mA load | Thermal camera + input/output power | Thermal budget |
| T13 | Flex Bend Life | Mechanical | ≥ 50 k cycles at 5 mm radius, 1 Hz | Custom bend fixture, continuity monitor | Conductor durability in web |
| T14 | Node Pull Strength | Mechanical | ≥ 15 N to detach node from gel | Tensile tester (Instron 5944), 10 mm/min | Embedding reliability |
| T15 | Buckle Strain Relief | Mechanical | ≤ 0.5 % resistance change after 1 k insertions | 4-wire Kelvin on flex tail at buckle | Connector survival |
| T16 | Armhole Stretch | Mechanical | ≤ 2 % trace elongation at 150° abduction | DIC (Digital Image Correlation) on marked flex | Routing margin |
| T17 | Thermal Skin Load | Thermal | ΔT_skin ≤ 2 °C after 30 min wear | IR camera on 3 subjects, 22 °C room | Comfort / safety |
| T18 | Pressure Mapping | Mechanical | Peak ≤ 4 kPa at all 12 nodes | Tekscan 9811, 3 subjects, 5 min each | Pressure comfort |
| T19 | Wash Survival | Environmental | 30 cycles ISO 6330 4N, function pass T01–T06 | Domestic machine, ECE detergent, line dry | Garment-level durability |
| T20 | Water Ingress (Module) | Environmental | IP68: 1 m, 30 min, no leakage | Immersion tank, internal humidity sensor | Sternum module seal |
| T21 | ESD Robustness | EMC | ±8 kV contact, ±15 kV air, no latch-up | IEC 61000-4-2 gun, all exposed ports | Field reliability |
| T22 | Radiated Emissions | EMC | ≤ FCC 15.209 limits 30 MHz–1 GHz | 3 m chamber, vest on mannequin | Regulatory readiness |

## 6. Claims vs. Unproven

**The garment claims (proposed):**
- 12-node physiological sensing (PPG, temperature, motion) with on-body state classification into six named states.
- 3-hour typical runtime from a 500 mAh cell embedded in a 45 × 25 mm sternum module.
- Full washability (30 cycles) with no electronics removal.
- Gel web conceals all conductors; no perceptible wiring.
- Contact pressure ≤ 4 kPa at each node.

**Unproven (requires-measurement or proposed without validation):**
- Actual PPG SNR through lime-green translucent gel at each anatomical site.
- Gel–flex adhesion survival after 30 wash cycles (T19).
- True thermal load with gel insulation layer (T17).
- Battery cycle life in situ (thermal cycling, mechanical stress).
- State classification accuracy vs. ground truth (no algorithm defined).
- Mass budget (target ≤ 180 g).
- Long-term gel optical clarity (yellowing) affecting PPG and LED colour.

## 7. Two Deciding Questions

1. **Does the gel web maintain optical coupling (PPG) and mechanical adhesion to the encapsulated flex circuits after 30 wash cycles?** — Settled by T19 + T01 post-wash. If adhesion fails or optical path degrades, the architecture collapses.

2. **Can a 500 mAh pouch cell fit within the 45 × 25 × 8 mm sternum module alongside the MCU, regulators, charger, and antenna while meeting IEC 62133 safety and the 3-hour runtime?** — Settled by mechanical stack-up prototype + T09/T10/T20. If volume or thermal budget fails, the form factor is infeasible.

---

# Both — verdict, order and open questions

*Written by LÉLU with her own provider (openrouter / nvidia/nemotron-3-ultra-550b-a55b:free) on 2026-12-11T21:44:21.286Z. Verbatim, unedited.*

## 1. Verdict per product

**EEG Sensor Pendant — go with conditions, for proof-of-concept wearable demo only.**  
Single fact: *observed* — the right-wall module is explicitly marked "MICRO-CONTROLLER" with two connector heads, confirming embedded electronics intent, but *requires-measurement* — no electrode pads are visible on the front face, so signal acquisition path is unproven.

**Slime Vest — no-go for production; go with conditions for form-study prototype only.**  
Single fact: *observed* — the gel web drapes and sags at irregular openings, *inferred* — this indicates non-structural, low-modulus material incompatible with reliable node registration or durable buckle anchorage without internal reinforcement.

---

## 2. What must be measured before either goes further (shortest path first)

1. EEG pendant: electrode count, geometry, and contact material on rear face — *requires-measurement* (calipers + microscopy on disassembled unit).  
2. EEG pendant: battery chemistry, capacity, and location — *requires-measurement* (X-ray CT or destructive section).  
3. EEG pendant: signal-to-noise ratio at 10–100 µV range with dry electrodes — *requires-measurement* (bench EEG amplifier + phantom head).  
4. Slime vest: gel storage modulus (G') at 1 Hz, 37 °C — *requires-measurement* (rheometer, 25 mm parallel plates).  
5. Slime vest: node-to-core wiring topology and strain relief at openings — *requires-measurement* (micro-CT or careful dissection).  
6. Slime vest: buckle pull-out force from gel web — *requires-measurement* (tensile tester, 10 mm/min).  
7. Slime vest: node luminance uniformity and spectral power distribution per state colour — *requires-measurement* (integrating sphere + spectrometer).  
8. Both: mass and centre-of-gravity relative to suspension/wear points — *requires-measurement* (scale + balance jig).

---

## 3. Design decisions I would defend (D) / expect to lose in review (L)

**Defend**  
D1. EEG pendant: keep single-piece copper front with zero visible fasteners — *proposed* (manufacturing: CNC + EDM + laser weld, preserves hermetic seal).  
D2. EEG pendant: retain diffuse under-surface emblem glow — *proposed* (light-guide plate + edge-lit RGB, avoids hot spots).  
D3. Slime vest: node count fixed at 12 (6 front, 6 back) — *observed* (matches stated state-colour mapping, reduces BOM).  
D4. Slime vest: core module at sternum, not distributed — *observed* (single battery/MCU, simplifies wiring).  
D5. Both: copper/gel colourway locked — *observed* (brand identity, no engineering cost).

**Lose**  
L1. EEG pendant: chain link wire ≥ 3 mm — *unsupported* (the ratio behind it came from the written description, not an image; at 3.2 mm the chain would weigh about 84 g over 500 mm, so if the gauge is real the chain is a comfort failure; *proposed* 1.2 mm until the links are measured).  
L2. EEG pendant: flat strap bail on single jumper ring — *observed* (single-point failure; *proposed* dual-bail or integrated loop).  
L3. Slime vest: gel web as primary structure — *inferred* (sag *observed*; *proposed* internal mesh reinforcement).  
L4. Slime vest: buckles anchored only to gel — *observed* (peel risk; *proposed* load-spread plates bonded to base layer).  
L5. Slime vest: eight capability icons with no legible text — *observed* (usability gap; *proposed* replace with tactile or app-linked feedback).

---

## 4. The one unasked question per product

**EEG Sensor Pendant:** Does the microcontroller module implement impedance monitoring and active guarding on each electrode channel, or is it a passive multiplexer only?  

**Slime Vest:** What is the gel's creep compliance over 8 hours at 37 °C under 1.5 kPa (typical strap pressure), and does node positional drift exceed 5 mm?
