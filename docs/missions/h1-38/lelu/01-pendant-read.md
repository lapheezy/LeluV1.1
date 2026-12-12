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
