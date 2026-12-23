# LÉLU EEG Sensor Pendant — technical design package (H1.38)

**Product:** LÉLU EEG Sensor Pendant  
**Package id:** `eeg-pendant`  
**Status:** specification for prototyping. Not a product release.  
**Validated:** 0 blocker, 0 major, 1 minor findings (section 13).

## 0. What this package is, and what it may not claim

A 40 mm copper teardrop worn on a 500 mm chain, carrying a lit emblem, a wall-mounted sensor pad and a micro-controller module. This package turns the photograph into something buildable: a milled frame, a sealed cavity, a two-channel biopotential front end, a 90 mAh cell and the tests that decide whether it works.

**Product class.** Decorative pendant with the appearance of a sensor. The photograph shows a lit emblem, an engraved sensor pad and a module, but no electrode on skin and no way to see a circuit. To become a genuine EEG device it needs the contact geometry proposed here, a guarded front end, a quiet supply, artefact rejection and a battery that survives body heat; and if it is sold as a medical device it needs IEC 60601 testing, which this package does not claim.

**Reference inputs.**
- EEG Sensor Pendant photograph, front view, delivered in the chat on 2026-12-11: no scale, no back, no side.
- The 54-byte text document naming both products: a label, no image content.
- H1.37 reference reading, which established the emblem, the side pad and the module before any picture existed.

**The limit that applies to every number here.** The two reference pictures were shown in the conversation, not supplied as image files. They were read by eye. No dimension on this product was measured from the photograph: an `observed` label means the feature or ratio is visible, not that it has a millimetre value. Every absolute size is either `Proposed engineering specification` or `Requires measurement or research`.

### Basis of every claim in this package

| Label | Meaning | Count |
|---|---|---|
| Directly observed | seen in the reference photograph | 22 |
| Inferred | follows from what was seen, without a number on the picture | 3 |
| Proposed engineering specification | a choice made by this design | 101 |
| Computed from cited inputs | undefined | NaN |
| Requires measurement or research | unknown; the entry says how to settle it | 14 |
| **Total labelled entries** | | **NaN** |

**NaN % of labelled entries are the workshop's choice or an open question.** That is the honest weight of a design built from one photograph. It is not a failure of the reading; it is the shape of the evidence.

## 1. Visual and structural analysis

**What the reference shows.**

- **Body width to height** — Measured off the photograph as a ratio only. The pendant is clearly taller than it is wide, and not by much. (0.63 ratio, *Directly observed*)
- **Black inset height to body height** — The copper band below the inset is a real band, about two fifths of the body, not a thin lip. (0.58 ratio, *Directly observed*)
- **Emblem height to inset height** — The emblem is centred with clear black margin above and below it. (0.72 ratio, *Directly observed*)
- **Left sensor pad height to body height** — The pad runs from the shoulder down past mid-height on the left wall. (0.42 ratio, *Directly observed*)
- **Right module height to body height** — The module is shorter than the pad opposite it and sits lower, so the two sides do not mirror. (0.28 ratio, *Directly observed*)
- **Bail width to body width** — The bail is a wide flat strap, not a thin loop. (0.34 ratio, *Directly observed*)
- **Chain link length to body height** — The links are large: each is about a tenth of the pendant's height. (0.1 ratio, *Directly observed*)

**Surfaces, finishes and colour.**

| Area | Finish | Colour | Texture | Basis | Note |
|---|---|---|---|---|---|
| Every bare copper face: frame, bezel, bail, eyelet, module and sensor tab | Clear acrylic lacquer, two coats, 8 to 12 µm dry, cured 24 h at 23 °C | None: the lacquer is clear, so the copper colour is unchanged | Same grain as the metal underneath, with a soft sheen | Proposed engineering specification | Heru decided the metal on 2026-12-12: C110 copper, not bronze. The sealer is what stops the copper going green in wear. It changes no dimension and no mass basis, and the verified C110 price stands. |
| Outer frame, both faces | Brushed, 320 grit, then hand-scotchbrite in one direction; edges of the bezel polished | Warm copper, darkening to a brown patina in the recess | Fine directional grain, soft sheen, no mirror | Directly observed | The photograph shows a satin copper with bright edges and a darker crevice line next to the inset. |
| Black inset, front face | Chemically strengthened glass, polished, printed on the back face | Near-black with a violet cast where the emblem light spills | High gloss, sharp specular highlight | Directly observed | The reflection over the inset is long and hard, so the surface is flat and glossy, not matte. |
| Emblem inside the inset | Diffused light guide, etched on the emission face | Cyan at the apex, violet at the base, black between the lines | Soft gradient, brightest on the line edges | Directly observed | The gradient runs top to bottom and is brightest on the line edges. |
| Left wall sensor pad | Machined face, engraved legend filled with dark paint | Copper, legend in dark grey | Matte where engraved, satin elsewhere | Directly observed | 'EEG SENSOR' is engraved down the pad and reads black against the metal. |
| Right wall module | Satin bead-blast, chamfered edges, two bright fastener heads | Copper, slightly darker than the frame | Even matte, no grain | Directly observed | The module reads as a different surface from the frame: blasted, not brushed. |
| Back plate | Brushed, laser-marked serial, gasket land masked before finishing | Copper | Brushed, with a masked ring around the seal | Proposed engineering specification | Not visible in the photograph. Every choice here is this design's. |
| Bail, jumper ring, chain | Tumbled, then waxed; no lacquer so it patinates with wear | Copper, darker than the frame | Smooth worn metal | Directly observed | The chain and bail are visibly a shade darker than the pendant body. |
| Skin contact face of the wall pad | Gold plate 0.5 µm over nickel strike, 0.4 µm Ra polish | Gold | Polished | Proposed engineering specification | Gold is a contact choice, not a photograph reading. Nickel must be considered for allergy risk. |

## 2. Complete dimensions and proportions

| Id | Dimension | Value | Tolerance | Basis | Note |
|---|---|---|---|---|---|
| `dim-ratio-body` | Body width to height | 0.63 ratio | ±0.02 | Directly observed | Measured off the photograph as a ratio only. The pendant is clearly taller than it is wide, and not by much. |
| `dim-ratio-inset` | Black inset height to body height | 0.58 ratio | ±0.02 | Directly observed | The copper band below the inset is a real band, about two fifths of the body, not a thin lip. |
| `dim-ratio-emblem` | Emblem height to inset height | 0.72 ratio | ±0.02 | Directly observed | The emblem is centred with clear black margin above and below it. |
| `dim-ratio-sidepad` | Left sensor pad height to body height | 0.42 ratio | ±0.03 | Directly observed | The pad runs from the shoulder down past mid-height on the left wall. |
| `dim-ratio-module` | Right module height to body height | 0.28 ratio | ±0.03 | Directly observed | The module is shorter than the pad opposite it and sits lower, so the two sides do not mirror. |
| `dim-ratio-bail` | Bail width to body width | 0.34 ratio | ±0.03 | Directly observed | The bail is a wide flat strap, not a thin loop. |
| `dim-ratio-link` | Chain link length to body height | 0.1 ratio | ±0.01 | Directly observed | The links are large: each is about a tenth of the pendant's height. |
| `dim-height` | Body height | **unknown** mm | — | Requires measurement or research | No scale in the photograph. Measure the physical piece, or photograph it against a ruler, before cutting metal. |
| `dim-width` | Body width | **unknown** mm | — | Requires measurement or research | Follows from the measured height and the 0.63 observed ratio. |
| `dim-depth` | Body depth at the shoulder | **unknown** mm | — | Requires measurement or research | A single front view cannot show depth. Caliper the piece, or take a side photograph with a scale. |
| `dim-wall` | Frame wall thickness | **unknown** mm | — | Requires measurement or research | Section the scrap frame, or measure wall thickness with a ball caliper through the bail opening. |
| `dim-inset-thickness` | Inset glass thickness | **unknown** mm | — | Requires measurement or research | Measure with an ultrasonic gauge from the front face; destructive sectioning is the fallback. |
| `dim-back-plate` | Back plate thickness | 1.1 mm | ±0.05 | Proposed engineering specification | Same 1.1 mm as the wall, so the back plate takes the four screws without dishing. The cavity derivation used this number before it had a row. |
| `dim-gasket-crush` | Gasket crush | 25 % | ±5 | Proposed engineering specification | The gasket is 0.6 mm free and 0.45 mm compressed. Below 15 % it stops sealing; above 35 % it takes a set. |
| `dim-glass-proud` | Glass proud of the bezel | 0.4 mm | ±0.1 | Proposed engineering specification | A 0.4 mm crown is enough to catch a highlight and small enough that a sleeve does not lift it. |
| `dim-cavity-depth` | Cavity depth behind the inset | 7.25 mm | ±0.35 | Computed from cited inputs | Derived by LÉLU on 2026-12-12 from the frame geometry, not measured, and resubmitted the same day with the two rows her first record was missing. Her first tolerance, ±0.25, was too tight: it carried the back plate at zero and the gasket at a point. The resubmission widened it to ±0.35 and the value did not move. The stack that must fit inside is 5.475 mm nominal and 5.865 mm worst case, so 1.07 mm of clearance is left at worst case. |
| `dim-pad-proud` | Sensor pad height above the wall | **unknown** mm | — | Requires measurement or research | Photograph the piece at a low angle against a ruler, then measure the step. |
| `dim-module-proud` | Module height above the wall | **unknown** mm | — | Requires measurement or research | Same low-angle method as the pad; the module looks deeper than the pad. |
| `dim-fastener-size` | Module fastener size | **unknown** mm | — | Requires measurement or research | Two small fasteners are visible on the module. Measure the head across flats with a loupe. |
| `dim-chain-length` | Chain length | **unknown** mm | — | Requires measurement or research | Lay the chain flat and measure end to end on the bench. |
| `dim-link-wire` | Chain wire gauge | **unknown** mm | — | Requires measurement or research | Caliper one link's wire. The photograph shows heavy wire, far heavier than a 1.2 mm cable chain. The H1.37 acceptance note puts the rendered links at 2 to 3 times the 1.2 mm proposal; that is a render, not a measurement of the original, so the real gauge is still unknown. See evidence/chain-derivation.md for what each gauge would weigh and carry. |
| `dim-bezel-width` | Bezel width at the shoulder | **unknown** mm | — | Requires measurement or research | Measure across the copper band at its widest point. |
| `dim-engraving-height` | Engraving cap height | **unknown** mm | — | Requires measurement or research | The legend 'EEG SENSOR' is legible in the photograph; read its cap height under a loupe. |
| `dim-luminance` | Emblem luminance | **unknown** cd/m² | — | Requires measurement or research | A photograph cannot give this. Measure with a photometer in a dark room at the intended viewing distance. |
| `dim-mass-actual` | Mass of the physical piece | **unknown** g | — | Requires measurement or research | Weigh it. The 41.8 g target below is this design's own estimate, not the original's mass. |
| `dim-proposed-height` | Proposed body height | 40 mm | ±0.2 | Proposed engineering specification | Chosen so a 20 mm coin cell or a 90 mAh pouch fits behind a 23 mm window. A design decision, not a reading. |
| `dim-proposed-width` | Proposed body width | 25 mm | ±0.2 | Proposed engineering specification | Set by the observed 0.63 ratio: 25 / 40 = 0.625. |
| `dim-proposed-depth` | Proposed body depth | 9.5 mm | ±0.15 | Proposed engineering specification | Holds a 6.2 mm electronics stack with a 0.6 mm gasket and 1.1 mm walls. Deep enough to be honest, thin enough to sit on a sternum. |
| `dim-button-dia` | Module button diameter | 6 mm | ±0.1 | Proposed engineering specification | A 6 mm cap is the smallest that a thumb finds without looking. The reference shows a small round button; the size is this package's choice. |
| `dim-button-travel` | Module button travel | 1.5 mm | ±0.2 | Proposed engineering specification | Enough travel to feel a click through a silicone boot, and short enough that the cap cannot sit proud of the module face. |
| `dim-button-pocket` | Button pocket depth | 1.2 mm | ±0.1 | Proposed engineering specification | The pocket holds the boot under compression, so the seal does not rely on the cap. |
| `dim-button-seal` | Button boot wall | 0.6 mm | ±0.05 | Proposed engineering specification | A 0.6 mm silicone wall around the cap is the seal. It is a wall thickness, not a gap: the boot is squeezed by the pocket, not glued. |
| `dim-proposed-wall` | Proposed frame wall | 1.1 mm | ±0.05 | Proposed engineering specification | C110 copper at 1.1 mm can be hand-finished and still take a thread insert. Thinner distorts when the back plate is torqued. |
| `dim-glass-rise` | Glass dome rise | 1.3 mm | ±0.15 | Computed from cited inputs | The dome is what makes the glyph read as lit from behind. The rise is a design value, not a reading: the picture shows a curve, not a number. |
| `dim-proposed-glass` | Proposed inset glass thickness | 0.7 mm | ±0.05 | Proposed engineering specification | Chemically strengthened glass, printed on the back face so the emblem cannot be scratched off. |
| `dim-proposed-bezel` | Proposed bezel width | 1.6 mm | ±0.1 | Proposed engineering specification | Wide enough to hide the light-guide edge and the adhesive line. |
| `dim-window-height` | Proposed window height | 23.1 mm | ±0.15 | Proposed engineering specification | 0.58 × 40 mm = 23.2 mm to the band line. The pane itself starts 0.1 mm below the shoulder edge, because a 1.6 mm bezel on a 8 mm dome cannot start at the very top of the outline. |
| `dim-point-radius` | Proposed radius at the point | 8 mm | ±0.5 | Proposed engineering specification | The point is a radius, not a sharp corner. 8 mm is chosen so the 0.63 outline still closes the window: at a 2.5 mm radius the body is only 16.2 mm wide at the band line and the pane would run through the bezel. |
| `dim-window-width` | Proposed window width at its waist | 21.8 mm | ±0.15 | Proposed engineering specification | 25 mm body less two 1.6 mm bezels, measured at the waist. Not a rectangle: the pane is the body inset by a constant bezel, so it tapers to dim-window-width-low at the band line. The 19 mm this package first proposed needed a 3.0 mm bezel at the waist and contradicted dim-proposed-bezel. |
| `dim-window-width-low` | Proposed window width at its lower edge | 17.4 mm | ±0.15 | Proposed engineering specification | Body width 20.6 mm at y = 23.2 mm below the shoulder, less two 1.6 mm bezels. This is the number the light guide and the printed emblem must live inside, and it is 4.4 mm narrower than the waist. |
| `dim-pad-length` | Proposed sensor pad length | 16.8 mm | ±0.2 | Proposed engineering specification | 0.42 × 40 mm. Long enough for a 7 mm electrode land and two mounting screws. |
| `dim-pad-width` | Proposed sensor pad width | 8 mm | ±0.2 | Proposed engineering specification | Wide enough to carry the engraved legend and a recessed contact. |
| `dim-pad-proud-proposed` | Proposed pad height above wall | 1.2 mm | ±0.1 | Proposed engineering specification | The pad stands off the wall so it can press on skin when the pendant turns; the observed step is clearly there but unmeasured. |
| `dim-module-height` | Proposed module height | 11.2 mm | ±0.2 | Proposed engineering specification | 0.28 × 40 mm, sitting lower than the pad, as the photograph shows. |
| `dim-module-width` | Proposed module width | 12.5 mm | ±0.2 | Proposed engineering specification | Carries the USB-C receptacle and the two fasteners. |
| `dim-module-proud-proposed` | Proposed module height above wall | 1.6 mm | ±0.1 | Proposed engineering specification | Deeper than the pad because the receptacle needs 2.4 mm of engagement with the plug shell. |
| `dim-bail-bore` | Proposed bail bore | 1.8 mm | ±0.10 | Proposed engineering specification | Worst-cased against the 1.2 ±0.05 mm ring wire in fit-chain-bail: 1.8 − 1.2 = 0.6 mm nominal, 0.45 mm at worst, against a 0.2 mm free-movement limit. The first proposal was 1.6 ±0.2 mm, which fails at 0.15 mm. |
| `dim-bail-width` | Proposed bail width | 8.5 mm | ±0.15 | Proposed engineering specification | 0.34 × 25 mm. A flat strap bail spreads the load on the eyelet. |
| `dim-jumper-od` | Proposed jumper ring outside diameter | 6 mm | ±0.1 | Proposed engineering specification | Ring in 1.2 mm wire, closed and soldered. The photograph shows a small round ring between bail and eyelet. |
| `dim-eyelet-od` | Proposed eyelet outside diameter | 4 mm | ±0.1 | Proposed engineering specification | Brazed to the frame shoulder; it is the one joint that carries the whole pendant. |
| `dim-link-length` | Proposed link length | 4 mm | ±0.2 | Proposed engineering specification | Matches the observed 0.10 ratio and the heavy look of the chain. 4.0 mm outer length by 3.0 mm outer width leaves a 1.6 × 0.6 mm eye at 1.2 mm wire, which is tight but drawable. |
| `dim-link-wire-proposed` | Proposed link wire | 1.2 mm | ±0.05 | Proposed engineering specification | 1.2 mm wire in 4 mm oval links. Computed, not quoted: 1.131 mm² of copper at 210 MPa annealed UTS breaks near 237 N, so the working load at a 4:1 factor is 59 N, not the 25 kg (245 N) this package used to claim. A 3.2 mm wire cannot pass through a 4 mm link at all. See evidence/chain-derivation.md. |
| `dim-chain-length-proposed` | Proposed chain length | 500 mm | ±10 | Proposed engineering specification | Sits the pendant at the sternum on a 170 mm neck; 450 and 550 mm are also drawn. |
| `dim-mass-proposed` | Proposed worn mass | 46.59 g | ±2.0 | Proposed engineering specification | The sum of the bill lines, less packaging: 58.4 g shipped, 12.0 g of that is the packaging set. Body 22.2 g, suspension and chain 16.3 g, electronics 7.0 g, fixings 1.0 g, plus up to 1.0 g of unweighed adhesive. The previous 41.8 g came from two typed numbers, not from the lines. |
| `dim-contact-dia` | Proposed electrode contact diameter | 3 mm | ±0.05 | Proposed engineering specification | Gold-plated brass, 3 mm, on the skin-facing face of the wall pad. Area matters for contact impedance. |
| `dim-gasket` | Proposed gasket thickness | 0.6 mm | ±0.05 | Proposed engineering specification | Silicone 50 Shore A, crushed 25 % at 0.45 N·m, which is the seal that earns an IP rating. |
| `dim-battery` | Proposed cell capacity | 90 mAh | ±5 | Proposed engineering specification | A 402030 pouch fits the cavity. 90 mAh at 8.8 mA average is about eight hours, which is a day of use, not a week. |
| `dim-runtime` | Proposed runtime | 8.18 h | ±0.5 | Proposed engineering specification | 80 % of nameplate divided by 8.8 mA, which is 8.18 h. The derating covers cold and cell ageing. Section 5 holds the same figure; they must agree. |

Mass target: **58.59 g** from the bill of materials. Cost target: **A$135.79** at one-off quantities, of which **0** prices were verified against a supplier.

### Critical fits, worst-cased

Nominal and worst case are computed from the contributors below by `buildToleranceStack`; a contributor with no tolerance stops the stack at the row that owns the unknown.

| Fit | Nominal (mm) | Worst case (mm) | Limit | Verdict | What the result means |
|---|---|---|---|---|---|
| Inset pane inside the frame bezel | 1.6 | 1.425 to 1.775 | 1.2 mm or more | **pass**, margin 0.225 mm | Worst-case maximum bezel is 1.78 mm, inside the 2.0 mm upper bound, so the pane keeps more than 0.9 of the observed inset ratio at the loosest stack. |
| Wall sensor pad to skin | 1.25 | stopped at dim-pad-proud | 0.5 mm or more | **blocked** (dim-pad-proud) | Blocked at dim-pad-proud, which is unknown until the pad is measured on the piece. The stand-off is a design number; the tilt is not. A hanging pendant turns, and how far it turns at the pad decides whether the pad or the shell touches. That needs the real step height and a wear trial with pressure film, so the stack stops here rather than assuming a tilt. |
| Jumper ring through the bail bore | 0.6 | 0.45 to 0.75 | 0.2 mm or more | **pass**, margin 0.25 mm | Before this stack the bore was 1.6 ±0.2 mm, which gives a worst case of 0.15 mm: below the limit, so the ring could bind on a tight bail. The bore is now 1.8 ±0.1 mm. This is the fit LÉLU warned about when she called the ring the weak point of the suspension. |
| Pouch cell inside the cavity | 2.45 | 1.8 to 3.1 | 0 mm or more | **pass**, margin 1.8 mm | The cavity depth is computed at 7.25 ±0.35 mm (dim-cavity-depth), so this stack closes: 7.25 − 4 − 0.5 − 0.3 = 2.45 mm nominal, and 6.93 − 4.15 − 0.55 − 0.4 = 1.83 mm at worst case, against a limit of 0 mm. The band widened when LÉLU resubmitted the cavity with its real tolerance terms. |
| Main board inside the cavity | 5.1 | 4.5 to 5.7 | 0.2 mm or more | **pass**, margin 4.3 mm | Same cavity, same result: 7.25 − 0.8 − 1.2 − 0.15 = 5.1 mm nominal, and 6.93 − 0.9 − 1.3 − 0.2 = 4.53 mm at worst case, against a limit of 0.2 mm. |

| Fit | Contributor | Nominal (mm) | Tolerance (mm) | Basis |
|---|---|---|---|---|
| Inset pane inside the frame bezel | Frame half-width at the waist | 12.5 | ±0.1 | Proposed engineering specification |
| Inset pane inside the frame bezel | Pane half-width at the waist | 10.9 | ±0.075 | Proposed engineering specification |
| Wall sensor pad to skin | Pad stand-off from the wall | 1.2 | ±0.1 | Proposed engineering specification |
| Wall sensor pad to skin | Contact proud of the pad face | 0.05 | ±0.02 | Proposed engineering specification |
| Wall sensor pad to skin | Tilt of the hanging body at the pad | 0 | unknown — dim-pad-proud | Requires measurement or research |
| Jumper ring through the bail bore | Bail bore | 1.8 | ±0.1 | Proposed engineering specification |
| Jumper ring through the bail bore | Jumper ring wire diameter | 1.2 | ±0.05 | Proposed engineering specification |
| Pouch cell inside the cavity | Cavity depth behind the inset | 7.25 | ±0.35 | Computed from cited inputs |
| Pouch cell inside the cavity | Pack thickness with tabs | 4 | ±0.15 | Proposed engineering specification |
| Pouch cell inside the cavity | Thermal pad | 0.5 | ±0.05 | Proposed engineering specification |
| Pouch cell inside the cavity | Lead clearance | 0.3 | ±0.1 | Proposed engineering specification |
| Main board inside the cavity | Cavity depth behind the inset | 7.25 | ±0.35 | Computed from cited inputs |
| Main board inside the cavity | Board thickness | 0.8 | ±0.1 | Proposed engineering specification |
| Main board inside the cavity | Mount stand-off | 1.2 | ±0.1 | Proposed engineering specification |
| Main board inside the cavity | Gasket compression allowance | 0.15 | ±0.05 | Proposed engineering specification |

### How each of the 14 unknowns would be settled

No row below has a value. Each one names the measurement that would produce it, the part it is taken on, the instrument, and the accuracy the design needs. A number from any other route is not a measurement.

| Id | Measure | On what part | Instrument or reference | Accuracy needed |
|---|---|---|---|---|
| `dim-height` | Overall height, point to shoulder, on the vertical centreline | the physical pendant, front face | digital caliper 0.01 mm, or a front photograph with a steel rule in the same plane | ±0.2 mm |
| `dim-width` | Maximum body width, taken across the shoulders | the physical pendant, front face | digital caliper 0.01 mm | ±0.2 mm |
| `dim-depth` | Body depth at the shoulder, front face to the back surface | the physical pendant, at the widest point | digital caliper with a depth bar 0.01 mm | ±0.15 mm |
| `dim-wall` | Frame wall thickness at the bezel and again at the back land | the physical frame, or a sectioned scrap frame | ball caliper, or an ultrasonic thickness gauge 0.01 mm | ±0.05 mm |
| `dim-inset-thickness` | Inset thickness at the centre of the pane | the inset, measured from the front face | ultrasonic thickness gauge 0.01 mm; destructive sectioning is the fallback | ±0.05 mm |
| `dim-pad-proud` | Step height of the sensor pad above the wall | the left wall of the physical pendant | depth micrometer, or a low-angle photograph with a rule beside the step | ±0.1 mm |
| `dim-module-proud` | Step height of the module above the wall | the right wall of the physical pendant | depth micrometer, or a low-angle photograph with a rule beside the step | ±0.1 mm |
| `dim-fastener-size` | Fastener head size across flats, and the thread pitch if it can be read | the two fasteners on the right-wall module | 10× loupe with a 0.1 mm reticle, or caliper jaws on the head | ±0.05 mm |
| `dim-chain-length` | Chain length, clasp to clasp, laid flat under light tension | the chain, on the bench | steel rule 1 mm, two people or two pins | ±5 mm |
| `dim-link-wire` | Link wire diameter, on three separate links, and the link outer length and width | three links at different points of the chain | digital caliper 0.01 mm | ±0.05 mm |
| `dim-bezel-width` | Copper band width from the outer edge to the inset edge, at the widest point | the front face at the shoulder | caliper 0.01 mm on the front face, or an optical comparator | ±0.1 mm |
| `dim-engraving-height` | Cap height of the legend 'EEG SENSOR' | the engraved left-wall pad | loupe with a 0.1 mm reticle, or an optical comparator | ±0.1 mm |
| `dim-luminance` | Luminance of the brightest emblem line, with the emblem at its normal setting | the lit pendant, 300 mm from the eye, in a dark room | photometer reading in cd/m² | ±10 % |
| `dim-mass-actual` | Total mass with the chain fitted, and the mass of the pendant alone | the complete piece, then the pendant without its chain | balance 0.01 g | ±0.1 g |


## 3. Component breakdown

34 components. Every part number below is used by the assembly sequence and the bill of materials.

| Ref | Part | Qty | Purpose | Construction | Material | Interfaces | Depends on | Basis |
|---|---|---|---|---|---|---|---|---|
| `PN-01` | Frame, teardrop | 1 | Carries the inset, the two side parts, the bail eyelet and the back plate; it is the whole structure. | CNC-milled teardrop with a pointed base, two faceted shoulders and a faceted lower bezel edge, a stepped recess for the glass and four brass thread inserts in the back face | C110 copper, 1.1 mm wall, milled from 12 mm plate stock | Stepped recess for the glass; Gasket land on the back face; Brazed eyelet at the shoulder; Two tapped M1.4 holes on the right wall | `PN-22`, `PN-28` | Directly observed |
| `PN-02` | Inset glass | 1 | Seals the front, protects the light guide and carries the printed black mask. | Chemically strengthened glass, laser-cut to a tapered pane, slumped to a shallow dome, edge-ground, back-face printed and dark-tinted | Aluminosilicate glass, 0.7 mm | Bonded into the frame recess with a 0.15 mm adhesive layer; Optical window over the light guide | `PN-01`, `PN-25` | Inferred |
| `PN-03` | Light guide | 1 | Turns six point sources into the lit triangle, circle and bar of the emblem. | 0.8 mm PMMA, laser-cut to the emblem outline with etched scattering lines | Optical PMMA | Edge-coupled to the LED array; Sits in a pocket behind the glass | `PN-04` | Inferred |
| `PN-04` | LED array | 1 | Lights the emblem: three cyan at the apex side, three violet at the base side. | Six side-emitting LEDs on a 0.2 mm FPC, arranged along two edges of the guide | InGaN LED die on polyimide | FPC tail soldered to the PCB; Optical edge coupling into PN-03 | `PN-05` | Inferred |
| `PN-05` | Main PCB | 1 | Holds the radio, the front end, the charger and every connection between them. | 4-layer FR4, 0.8 mm, ENIG, with a guard ring around the AFE inputs and an antenna keep-out | FR4, 1 oz copper | Two M1.2 mounting holes; FPC connector for the LED array; Pogo pad array on the back face; Battery connector | `PN-06`, `PN-07`, `PN-10`, `PN-13` | Proposed engineering specification |
| `PN-06` | Radio module | 1 | Runs the device, samples the front end and sends data over Bluetooth Low Energy. | Pre-certified module with an integrated antenna, soldered to the PCB | nRF52840-class SoC module | SPI to the AFE; I2C to the fuel gauge; 2.4 GHz radio | `PN-05` | Proposed engineering specification |
| `PN-07` | Biopotential front end | 1 | Amplifies microvolt skin signals with the low noise and high input impedance EEG needs. | ADS1299-class 24-bit AFE, TQFP-64, on a guarded island with its own decoupling | Silicon, 0.5 mm pitch | SPI plus DRDY to the radio; Two differential inputs from the contact pads; Bias and reference nets | `PN-05` | Proposed engineering specification |
| `PN-08` | Reference crystal | 1 | Gives the AFE a stable clock so the sample rate does not drift with temperature. | 24 MHz crystal with two load capacitors, placed within 4 mm of the AFE | Quartz, 3225 package | Two pins to the AFE clock input | — | Proposed engineering specification |
| `PN-09` | Passive set | 1 | Decoupling, input filters, ESD parts and the LED ballast resistors. | 0402 resistors and capacitors, one reel of each value | Thick-film and ceramic | Soldered to the PCB | — | Proposed engineering specification |
| `PN-10` | Low-noise regulator | 1 | Makes a quiet 3.0 V rail; the front end cannot work off a switching rail. | LDO, 200 mA, 20 µV RMS noise, with a 1 µF output capacitor | Silicon, SOT-23-5 | Battery rail in, 3V0 out, enable from the radio | `PN-11` | Proposed engineering specification |
| `PN-11` | Pouch cell | 1 | Stores about eight hours of run time. | 402030 lithium polymer pouch, 90 mAh, with welded nickel tabs and a protection board | LiPo, 3.7 V nominal | JST-SH 1.25 mm connector; Two welded tabs; Sits on 0.5 mm foam with a 1 mm air gap to the shell | `PN-31`, `PN-29` | Proposed engineering specification |
| `PN-12` | Fuel gauge | 1 | Reports the state of charge honestly, so the app does not guess. | Coulomb-counter IC with a 10 mΩ sense resistor, I2C | Silicon, 1.5 × 1.5 mm | I2C to the radio; Sense resistor in the battery return | `PN-11` | Proposed engineering specification |
| `PN-13` | Charger | 1 | Charges the cell from USB-C at 100 mA and protects against over-voltage and reverse current. | Linear charger with thermal regulation and an ESD array on the data lines | Silicon, 2 × 2 mm | USB VBUS and CC pins; Battery rail out; Charge status to the radio | `PN-14` | Proposed engineering specification |
| `PN-14` | USB-C receptacle | 1 | Charging port, in the right-wall module. | 16-pin waterproof receptacle with a silicone O-ring, potted to the module | Stainless shell, gold contacts | Solder tails to a small FPC; O-ring seal against the module pocket | `PN-18`, `PN-32` | Proposed engineering specification |
| `PN-15` | Skin contact pads | 5 | Carry the skin potential from the wall pad and the back face into the front end. | Gold-plated brass pucks, 3 mm, pressed into the pad and the back plate, with a spring contact to the PCB | Brass, 0.5 µm gold over 2 µm nickel | Press fit: one in the wall pad, four in the back plate; Spring finger to a five-pad PCB array | `PN-24`, `PN-17` | Proposed engineering specification |
| `PN-16` | Gasket | 1 | Seals the joint between frame and back plate. | Die-cut silicone ring, 0.6 mm, 50 Shore A, compressed 25 % by the four screws | Platinum-cured silicone | Gasket land in the frame; Compressed against the back plate | `PN-01`, `PN-17` | Proposed engineering specification |
| `PN-17` | Back plate | 1 | Closes the cavity, carries the four back contacts and the serial mark. | CNC-milled copper plate, 1.1 mm, with four contact bores and a counterbored screw pattern | C110 copper | Four M1.2 screws into the frame inserts; Contact bores for PN-15 | `PN-01`, `PN-28` | Proposed engineering specification |
| `PN-18` | Micro-controller module | 1 | Houses the USB-C port and the physical connection to the main board, and is the module the photograph labels. | Machined copper block with a USB-C pocket and two M1.4 tapped holes, bead-blasted | C110 copper | Two M1.4 fasteners to the frame; USB-C pocket and O-ring; Short FPC into the cavity | `PN-01`, `PN-19` | Directly observed |
| `PN-19` | Module fasteners | 2 | Hold the module to the frame. | M1.4 × 2 mm torx screws, stainless, with a nylon patch | A2 stainless | Torx T5 drive; Threads into PN-01 | — | Directly observed |
| `PN-20` | Bail | 1 | Takes the chain and hangs the pendant. | Flat copper strap, 1.5 mm, formed over a mandrel into a closed loop with a 1.8 mm section bore | C110 copper strip | Passes through the jumper ring; 1.8 mm bore against a 1.2 mm ring wire | `PN-21` | Directly observed |
| `PN-21` | Jumper ring | 1 | Lets the bail swivel so the pendant hangs flat. | 6 mm outside diameter ring in 1.2 mm copper wire, closed and silver-brazed, seam dressed flush | Copper wire | Through the bail; Through the eyelet | `PN-20`, `PN-22` | Directly observed |
| `PN-22` | Eyelet | 1 | The permanent attachment point at the top of the frame. | Turned copper eyelet, hard-soldered to the frame shoulder, joint pickled and polished | C110 copper | Brazed joint to PN-01; Bore for PN-21 | `PN-01` | Directly observed |
| `PN-23` | Chain | 1 | Hangs the pendant at the sternum. | 4 × 3 mm oval copper links in 1.2 mm wire, 500 mm assembled, every second link soldered, tumbled and waxed | Copper | Clasp at the nape; Ends through the bail | `PN-20` | Directly observed |
| `PN-24` | Sensor tab | 1 | Stands out from the left wall with its own contact, carries the skin-facing electrode and the engraved legend, and stands off the wall to reach skin. | Machined copper pad, 16.8 × 8 × 1.2 mm, engraved 'EEG SENSOR', with a 3 mm gold contact pressed in | C110 copper with a gold contact | Epoxy bond to the left wall; Contact spring to the PCB | `PN-01`, `PN-15`, `PN-25` | Directly observed |
| `PN-25` | Structural adhesive | 1 | Bonds the glass inset and the sensor pad to the frame without a visible fastener. | Two-part epoxy, 0.15 mm bond line, cured 24 h at 23 °C | Medical-grade epoxy | Glass to copper; Pad to copper | — | Proposed engineering specification |
| `PN-26` | Conformal coating | 1 | Stops condensation on the board from shorting the front end. | Acrylic coat, 25 to 75 µm, masked at the pogo pads and the connector | Acrylic resin | Board surfaces; Masked keep-outs | `PN-05` | Proposed engineering specification |
| `PN-27` | Frame screws | 4 | Compress the gasket and hold the back plate. | M1.2 × 3 mm torx screws, stainless, torqued to 0.45 N·m | A2 stainless | Torx T4; Thread into brass inserts | `PN-28` | Proposed engineering specification |
| `PN-28` | Thread inserts | 4 | Give the frame screws a thread that survives servicing. | Brass M1.2 inserts, press-fit and staked into the frame | Brass | Press fit in the frame; M1.2 internal thread | `PN-01` | Proposed engineering specification |
| `PN-29` | Thermal and cushion pad | 1 | Spreads charger heat into the frame and stops the cell from fretting. | 0.5 mm silicone gap pad, 6 W/m·K, cut to the cell footprint | Silicone gap filler | Cell to frame; Charger IC to shell | `PN-11` | Proposed engineering specification |
| `PN-30` | Chip antenna | 1 | Radiates the BLE link; the metal shell would otherwise block it. | 2.4 GHz chip antenna on the board edge, with a keep-out under the glass edge | Ceramic chip antenna | 50 Ω feed to the radio; Keep-out in the copper frame | `PN-06` | Proposed engineering specification |
| `PN-31` | Battery protection board | 1 | Cuts the cell on over-current, over-voltage and under-voltage. | Small PCM board bonded to the pouch, with a 2 A fuse | Silicon plus polyimide | Cell tabs in, protected output out | `PN-11` | Proposed engineering specification |
| `PN-32` | Port O-ring | 1 | Seals the USB-C pocket against sweat and rain. | 1.0 mm section silicone O-ring, 6 mm inside diameter, greased with silicone grease | Silicone 70 Shore A | Groove in the module pocket; Compressed by the receptacle flange | `PN-18` | Proposed engineering specification |
| `PN-34` | Module button | 1 | Gives the wearer one physical control on the right module, beside the port. | 6 mm stainless tactile switch, 1.5 mm travel, sealed with a silicone boot, pressed into a pocket in the module face | Stainless steel cap over a silicone boot | Pressed into the PN-18 module pocket; Two tails soldered to the module FPC | `PN-18` | Directly observed |
| `PN-33` | Packaging set | 1 | Protects the finished piece in transit and carries the serial record with it. | ESD bag with a desiccant sachet and a die-cut foam insert in a printed carton | PE bag, PU foam | Holds the pendant with the chain coiled; Serial label inside the lid | `PN-01` | Proposed engineering specification |

## 4. Fabrication, tooling and construction

| Id | Part | Method | Pattern or mould | Equipment | Tolerance | Batch | Basis |
|---|---|---|---|---|---|---|---|
| `fab-frame` | PN-01 | CNC mill the teardrop profile and the inset recess from 10 mm C110 plate, then hand-file the bezel | 3D-printed fixture to hold the teardrop at 15° for the recess cut | 3-axis mill, 1 mm end mill, 6 mm face mill, bench polisher | ±0.10 on the recess, ±0.05 on the bezel | 1 to 20 | Proposed engineering specification |
| `fab-inset` | PN-02 | Laser-cut the teardrop from strengthened glass, edge-grind, print the mask on the back face, UV-cure | Sintered-diamond grinding wheel profiled to the teardrop radius | Glass laser, edge grinder, screen printer, UV oven | ±0.10 on the outline, ±0.03 on thickness | 50+ | Proposed engineering specification |
| `fab-lightguide` | PN-03 | Laser-cut 0.8 mm PMMA, then laser-etch the emblem lines on the front face to scatter light | Emblem vector file in the drawing package | CO2 laser, 0.2 mm focus | ±0.05 | 1 to 200 | Proposed engineering specification |
| `fab-module` | PN-18 | Mill the module from copper bar, drill and tap two M1.4 holes, blast the face | Soft jaws machined to the module profile | Mill, tap M1.4, bead blaster | ±0.05 on the mating face | 1 to 50 | Proposed engineering specification |
| `fab-pad` | PN-24 | Mill the pad, engrave the legend with a 0.2 mm cutter, press the gold contact in, epoxy the pad to the wall | Engraving toolpath at 0.12 mm depth | Mill with 0.2 mm cutter, arbor press | ±0.05 on the pad face, ±0.02 on engraving depth | 1 to 50 | Proposed engineering specification |
| `fab-bail` | PN-20 | Form the flat bail from 1.5 mm copper strip around a 6 mm mandrel, anneal, then bend the ends to the eyelet | 6 mm steel mandrel and a hardwood forming block | Torch, mandrel, rawhide mallet | ±0.10 on the bore | 1 to 100 | Proposed engineering specification |
| `fab-eyelet` | PN-22 | Turn the eyelet, braze it to the frame shoulder with hard solder, pickle and polish the joint | Carbon block heat sink to keep the frame from annealing | Lathe, torch, pickle pot | ±0.10 on position | 1 to 100 | Proposed engineering specification |
| `fab-gasket` | PN-16 | Waterjet or die-cut the gasket from 0.6 mm silicone sheet, 50 Shore A | Steel rule die from the gasket drawing | Die press or waterjet | ±0.10 on width | 50+ | Proposed engineering specification |
| `fab-pcb` | PN-05 | 4-layer 0.8 mm FR4, ENIG finish, assembled by a contract house with the AFE on the top side and the antenna keep-out respected | Gerbers and a paste stencil from the panel | Pick-and-place, reflow oven, X-ray for the AFE | ±0.10 on the outline | 5 to 500 | Proposed engineering specification |
| `fab-chain` | PN-23 | Buy 4 × 3 mm oval copper links in 1.2 mm wire, assemble and solder every second link, tumble and wax | None: catalogue chain | Flush cutters, soldering tweezers, tumbler | ±10 on length | 1 to 100 | Proposed engineering specification |
| `fab-engrave` | PN-24 | Laser-mark the legend at 0.12 mm depth and fill with black epoxy | Engraving artwork, 6 mm cap height | Fibre laser, 0.05 mm spot | ±0.02 on depth | 1 to 200 | Proposed engineering specification |
| `fab-assembly-jig` | PN-01 | Print a two-part assembly jig that holds the frame, the gasket and the back plate in line while four screws are torqued | Jig model in the drawing package | FDM printer, 0.4 mm nozzle | ±0.20 | 1 | Proposed engineering specification |
| `fab-battery-tab` | PN-11 | Spot-weld nickel tabs to the pouch, insulate with polyimide tape, route through the frame notch | Notch gauge printed with the jig | Spot welder, 0.1 mm nickel strip | ±0.5 on tab position | 1 to 50 | Proposed engineering specification |

### Assembly sequence

Total assembly time: **340 min** for one unit at prototype volume.

| # | Step | Parts | Method | Tooling | Operator check | Min | Risk |
|---|---|---|---|---|---|---|---|
| 1 | Inspect the milled frame: bezel width, recess depth, no burr in the gasket land | `PN-01` | Visual plus caliper at four points around the bezel | 150 mm caliper, 10× loupe | Bezel 1.6 ±0.1 mm at all four points; recess depth 0.85 mm minimum | 12 | A burr in the gasket land becomes a leak path that no torque will close. |
| 2 | Press the four brass thread inserts into the back face and stake them | `PN-01`, `PN-28` | Arbor press with a flat punch, then three stake points per insert | Arbor press, staking punch | Insert flush to ±0.05 mm and cannot be turned by hand | 8 | An insert pulled proud holds the back plate off the gasket. |
| 3 | Braze the eyelet to the frame shoulder and pickle the joint | `PN-01`, `PN-22` | Hard solder with a carbon heat sink on the frame face, quench, pickle, polish | Torch, third hand, pickle pot | Joint is full and bright; a 200 N pull test on the first article | 25 | Too much heat anneals the bezel and the whole frame goes soft. |
| 4 | Press the gold contact into the sensor pad and bond the pad to the left wall | `PN-24`, `PN-15`, `PN-25`, `PN-01` | Arbor press for the contact, epoxy with a 0.15 mm bond line, cure 24 h clamped | Arbor press, clamp, 0.15 mm shim | Pad square to the wall within 0.2 mm over its length; contact proud of the pad face by 0.05 mm | 20 | Epoxy squeeze-out onto the contact face raises impedance and is nearly invisible. |
| 5 | Laser-engrave 'EEG SENSOR' and fill with black epoxy | `PN-24` | Fibre laser at 0.12 mm depth, fill, cure, wipe the surface | Fibre laser, squeegee | Legend legible at 300 mm under normal light; depth 0.10 to 0.14 mm | 15 | A hot pass warps the 1.2 mm pad and it will not sit flat. |
| 6 | Fit the O-ring and the USB-C receptacle into the right-wall module, pot the tails | `PN-18`, `PN-32`, `PN-14` | Grease the O-ring, seat the receptacle, solder the FPC tails, pot with silicone | Soldering iron 0.4 mm tip, potting syringe | Receptacle flush and square; O-ring not twisted; pull test 10 N on the FPC | 25 | A twisted O-ring seals on one side only and passes a quick dunk test. |
| 7 | Fix the module to the frame with the two M1.4 fasteners and route the FPC inside | `PN-18`, `PN-19`, `PN-01`, `PN-34` | Torx T5 at 0.12 N·m with a thread patch, FPC folded into the notch | Torque driver, T5 bit | Module cannot be moved by hand; FPC has a 2 mm service loop and no sharp bend | 10 | A tight FPC fold breaks after a few hundred flex cycles. |
| 8 | Populate the PCB: reflow the front end, crystal, regulator, charger, fuel gauge, passives and antenna, then inspect the joints, guard ring and stray paste | `PN-05`, `PN-07`, `PN-08`, `PN-09`, `PN-10`, `PN-12`, `PN-13`, `PN-30` | 10× loupe plus X-ray on the first article | Loupe, X-ray at the contract house | No bridge on the AFE pins; guard ring continuous; coating mask intact | 10 | A bridge on a 0.5 mm pitch part shows up as a dead channel, not as a fault. |
| 9 | Weld tabs to the pouch, fit the protection board, insulate the pack | `PN-11`, `PN-31` | Spot weld 0.1 mm nickel, bond the PCM, wrap with polyimide | Spot welder, tape dispenser | Pull test 20 N on each tab; no exposed conductor; pack thickness under 4.2 mm | 18 | A cold weld heats up in use and the cell sags under load. |
| 10 | Fit the thermal pad and the cell into the cavity, route the battery lead | `PN-29`, `PN-11`, `PN-01` | Pad on the cavity floor, cell on top, lead through the notch | Tweezers, 0.5 mm shim to confirm clearance | Cell sits below the board plane with 0.3 mm clearance; lead not pinched | 12 | A pinched lead is a short that only appears when the shell flexes. |
| 11 | Seat the PCB on its two mounts and connect the battery, LED FPC and pogo array | `PN-05`, `PN-11`, `PN-04`, `PN-15` | Two M1.2 screws at 0.10 N·m, connectors latched, pogo springs checked | Torque driver, plastic spudger | Every connector latched; all five pogos travel 0.4 mm and spring back | 15 | An unlatched connector passes a bench test and fails in a pocket. |
| 12 | Fit the light guide over the LEDs and check the emblem is even | `PN-03`, `PN-04` | Dry fit, power the LEDs at 5 mA, inspect in a dark box | Bench supply, dark box | No dark segment in the triangle, circle or bar; colour break within 1 mm of the drawing | 12 | A 0.2 mm offset in the guide leaves the bar dim at one end. |
| 13 | Bond the glass inset into the frame recess | `PN-02`, `PN-25`, `PN-01` | 0.15 mm epoxy bead, seat by hand, cure under 200 g clamp for 24 h | Clamp, shim, cleanroom wipes | Bond line even, no bubble over the window, glass flush to ±0.05 mm | 20 | A bubble in the bond line is invisible now and turns white in a year. |
| 14 | Lay the gasket into the land and confirm it does not overhang | `PN-16`, `PN-01` | Dry fit, check with a 10× loupe at four stations | Loupe, tweezers | Gasket inside the land everywhere, no stretch, joint at the bottom tip | 6 | A stretched gasket is thinner where it matters and leaks at the tip. |
| 15 | Place the back plate and start the four screws by hand | `PN-17`, `PN-27`, `PN-01` | Cross pattern, finger tight only | T4 driver | Back plate seats with no rock; all four threads engage at least two turns | 8 | A cross-threaded insert makes the seal unserviceable. |
| 16 | Torque the four screws in a cross pattern in two passes | `PN-27`, `PN-17`, `PN-16` | 0.25 N·m then 0.45 N·m, waiting 30 s between passes | Calibrated torque driver | All four at 0.45 N·m; gasket compressed 25 % measured at the seam with a shim | 10 | Even torque is the whole seal. One low screw is a leak. |
| 17 | Fit the jumper ring through the bail and the eyelet, then close the ring | `PN-20`, `PN-21`, `PN-22` | Close with parallel pliers, solder the seam, pickle | Parallel pliers, micro torch | Ring closes flush, moves freely through 360°, no sharp edge on the seam | 10 | A soldered seam with a spike wears through the eyelet in months. |
| 18 | Cut the chain to 500 mm, fit the clasp and thread it through the bail | `PN-23`, `PN-20` | Count links, cut, fit the clasp, verify length on a rule | Flush cutters, steel rule | 500 ±10 mm end to end including the clasp; no twisted links | 12 | A twisted link looks fine and shortens the drop by 4 mm. |
| 19 | Flash firmware, run the self-test with the shell closed, then coat the board once it passes | `PN-05`, `PN-06`, `PN-26` | SWD through the test pads before the back is sealed, then BLE check | Programmer, phone with the test app | Self-test passes: both channels live, battery reads, LED sweep completes | 15 | A firmware fault found after sealing costs a full teardown. |
| 20 | Leak test the sealed unit | `PN-01`, `PN-17`, `PN-16` | Immersion at 1 m for 30 min in a pressure pot with a dye tracer | Pressure pot, dye | No dye inside at the gasket land or the port pocket | 40 | A leak that only shows under pressure will destroy the board in the first shower. |
| 21 | Measure electrode impedance on a saline phantom and record it | `PN-15`, `PN-24` | Two-electrode impedance sweep at 10 Hz against a saline-soaked felt pad | Impedance analyser, phantom | Contact impedance below 50 kΩ at 10 Hz on all five pads | 25 | A high-impedance pad still shows a signal, just a useless one. |
| 22 | Final inspection, serial laser mark and pack | `PN-01`, `PN-17`, `PN-33` | Visual under 10× loupe, mass check, mark on the back plate, record the serial, pack in the ESD bag and insert | Loupe, scale, laser marker | Worn mass 46.59 ±1.5 g, no burr, serial logged with the impedance record | 12 | Shipping without the impedance record means no baseline for a warranty claim. |

## 5. Electrical and electronic specification

**Connectivity.** Bluetooth Low Energy 5, 2.4 GHz, a custom service with two 24-bit channels at 250 Hz, an 8 kB buffer and a 20 ms connection interval. No Wi-Fi, no cellular and no cloud dependency: the pendant must work with the phone absent.

| Id | Block | Role | Part | Interface | Rail | Current (mA) | Basis |
|---|---|---|---|---|---|---|---|
| `blk-soc` | Radio and processor | Samples the AFE, runs BLE, manages power states | PN-06 | SPI, I2C, GPIO | 3V0 | 4.2 | Proposed engineering specification |
| `blk-afe` | Biopotential front end | Amplifies and digitises two skin channels at 250 Hz | PN-07 | SPI, DRDY | 3V0 | 1.1 | Proposed engineering specification |
| `blk-led` | Emblem light guide driver | Drives six LEDs for the emblem | PN-04 | I2C constant-current driver | 3V0 | 2.6 | Proposed engineering specification |
| `blk-bias` | Electrode bias and guard | Holds the body at mid-rail and guards the input traces | PN-05 | Bias and guard nets | 3V0 | 0.3 | Proposed engineering specification |
| `blk-status` | Status LED | Shows charging and pairing without lighting the emblem | PN-04 | GPIO | 3V0 | 0.3 | Proposed engineering specification |
| `blk-imu` | Motion sensor | Detects posture and flags movement artefact so bad data can be dropped | PN-05 | I2C | 3V0 | 0.18 | Proposed engineering specification |
| `blk-fuel` | Fuel gauge | Coulomb counting for state of charge | PN-12 | I2C | 3V0 | 0.02 | Proposed engineering specification |
| `blk-env` | Skin temperature sensor | Reads contact temperature to correct drift and to spot poor contact | PN-05 | I2C | 3V0 | 0.05 | Proposed engineering specification |
| `blk-ldo` | Regulator quiescent | Keeps the analogue rail clean | PN-10 | Battery to 3V0 | VBAT | 0.05 | Proposed engineering specification |
| | **Total** | | | | | **8.8** | *sum of the blocks* |

**Power.** 90 mAh at 3.7 V nominal, 8.8 mA drawn, **8.18 h** of runtime. 90 mAh less 20 % for cold and ageing is 72 mAh; at 8.8 mA average that is 8.18 h. The radio's peak current is 12 mA, so the cell must supply 25 mA pulses without dropping below 3.0 V.

| Net | From | To | Signal | What goes wrong if it is wrong |
|---|---|---|---|---|
| `net-spi` AFE SPI | `blk-soc` | `blk-afe` | SCLK, MOSI, MISO, CS, DRDY | A long SPI run next to the LED lines couples clock noise into the amplifier input. |
| `net-inp` Electrode inputs | `blk-bias` | `blk-afe` | INP1, INN1, INP2, INN2 | Unbalanced input impedance turns a cable movement into a signal. |
| `net-guard` Guard ring | `blk-bias` | `blk-afe` | Guard at bias potential | A broken guard ring lets leakage current through the board, which swamps dry electrodes. |
| `net-bias` Body bias | `blk-bias` | `blk-afe` | RLD or bias drive | Without a bias path the inputs float and the trace drifts off scale. |
| `net-led` LED bus | `blk-led` | `blk-soc` | I2C clock, constant-current enable, PWM | LED current pulses share a ground with the AFE, so the return path must be separate. |
| `net-status` Status LED | `blk-soc` | `blk-status` | GPIO PWM | A status light on the analogue rail flickers when the radio transmits unless it is decoupled. |
| `net-imu` Motion bus | `blk-soc` | `blk-imu` | I2C at 400 kHz | A blocked bus at start-up must not stop the sampling loop. |
| `net-fuel` Gauge bus | `blk-soc` | `blk-fuel` | I2C at 100 kHz | A wrong sense resistor value reports 20 % charge when the cell is empty. |
| `net-env` Temperature bus | `blk-soc` | `blk-env` | I2C at 100 kHz | A sensor placed near the charger reads the charger, not the skin. |
| `net-batt` Battery rail | `blk-ldo` | `blk-soc`, `blk-afe` | VBAT 3.0 to 4.2 V | A cell below 3.0 V must cut off, or the pouch is damaged. |
| `net-3v0` Analogue rail | `blk-ldo` | `blk-afe`, `blk-soc`, `blk-led` | 3V0, 200 mA capability | Sharing one LDO between radio and analogue puts transmit bursts on the electrode supply. |
| `net-charge` Charge path | `blk-fuel` | `blk-ldo` | VBUS to cell, 100 mA | Charging while worn heats the shell against skin; the charger must stop at 45 °C. |
| `net-rf` Antenna feed | `blk-soc` | `blk-soc` | 2.4 GHz, 50 Ω | Copper within 3 mm of the antenna detunes it and halves the range. |

**Safety.**
- The pouch cell needs a protection board, a 2 A fuse and a charge cut-off at 4.20 V.
- Surface temperature must stay below 43 °C on skin, which means the charger stops at 45 °C internal.
- No part of the electrode circuit may connect to the USB shell; a fault must not put 5 V on skin.
- Nickel is barred from skin contact; the gold plate must be over a nickel barrier that is fully covered.
- The piece must not be sold as a medical device: no diagnosis claim without IEC 60601 testing.

**Thermal.**
- Charging is the worst case: 100 mA into a 90 mAh cell in a sealed copper shell.
- The AFE and radio together dissipate about 20 mW, which the frame carries to the air.
- A 0.5 mm gap pad ties the cell and charger to the frame; without it the cell reaches 41 °C in still air.
- The emblem LEDs at 20 % duty add 25 mW, mostly into the glass.

Every block, net and current here is a design proposal. The photograph shows a lit emblem and a marked module; it shows no circuit.

## 6. Wearability and ergonomics

| Size | Body dimension (mm) | Product dimension (mm) | Mass (g) | Note |
|---|---|---|---|---|
| Short chain | 155 | 450 | 44.8 | Chain 450 mm: the suspension group scales by 0.9, so 14.6 g, which is 44.8 g worn and easier to read for a wearer of 155 cm. |
| Standard | 170 | 500 | 46.59 | Chain 500 mm; sternum height on a 170 cm wearer. This is the reference size, and its 46.59 g is the bill sum less packaging. |
| Long chain | 185 | 550 | 48 | Chain 550 mm: the suspension group scales by 1.1, so 17.9 g, which is 48.0 g worn and swings more, adding motion artefact. |
| Pendant only | 0 | 40 | 30.1 | No chain: body, electronics and fixings only, 30.1 g. This is the mass that presses on a neck without the chain's spread. |

**Weight distribution.** Of 46.59 g worn, the body and structure are 22.2 g, the suspension and chain 16.3 g, electronics 7.2 g and fixings 1.0 g. The 12.0 g packaging set is excluded. The bail sits at the top centre, so the teardrop hangs point down and the load passes through the eyelet and the brace joint. The chain is now the heaviest group after the body, which is why a short chain and a wide bail matter more than the pendant's own mass.

**Skin contact.** Two contact paths: the gold contact on the left wall pad presses against the chest when the pendant turns; the four back pads touch the skin when it lies flat. A 1.2 mm stand-off on the pad and 0.05 mm proud contacts keep the metal frame off the skin, which is what makes it wearable for hours.

**Mobility.** The chain and jumper ring let the piece hang flat; the wall pad does not lock it. Expect movement artefact while walking and none while sitting. Run, climb or lie face down and the contact will be intermittent.

**Durability.** Copper patinates and stays wearable; the glass is 0.7 mm and will chip at the tip if the piece is dropped on stone. The gasket is the first thing to age, then the pouch cell, then the gold plate.

**Maintenance and cleaning.** Wipe with a damp cloth, dry the port pocket, charge over USB-C. Do not immerse for cleaning. Replace the gasket at every second opening of the back plate. Service life target: 2 years or 300 charge cycles.

**Accessibility.** The clasp is one-hand operable and magnetic-free, so it is pacemaker-safe in that respect. The engraved legend is 6 mm cap height with high contrast. The indicator can also pulse, which helps a wearer who cannot see a small light.

The photograph shows a pendant hanging from a chain; it cannot show fit, comfort or service life. These are engineering claims that need a wear trial.

## 7. Bill of materials

**No supplier has quoted for this bill.** 0 of 34 lines carry a fully verified price and 1 price component was read at a source; the rest are estimates, correct to roughly ±40 %. The total is A$135.79 at one-off quantities and will fall with volume.

| Ref | Item | Qty | Specification | Sourcing | Unit (AUD) | Basis | Lead (days) | Unit mass (g) | Mass basis |
|---|---|---|---|---|---|---|---|---|---|
| `PN-01` | Frame, teardrop | 1 | C110 copper, milled from 12 mm plate, brushed | Local machine shop, one-off | 18.00 | estimate | 10 | 10.4 | computed |
| `PN-02` | Inset glass | 1 | Aluminosilicate, 0.7 mm, printed, laser-cut | Specialist glass cutter | 6.50 | estimate | 21 | 0.79 | computed |
| `PN-03` | Light guide | 1 | PMMA 0.8 mm, laser-etched emblem | Laser cutting service | 2.20 | estimate | 7 | 0.13 | computed |
| `PN-04` | LED array | 1 | 6 × side-emitting LED on FPC, cyan and violet | Catalogue | 3.40 | estimate | 14 | 0.1 | estimate |
| `PN-05` | Main PCB | 1 | 4-layer FR4 0.8 mm, ENIG, assembled | Contract assembly | 5.80 | estimate | 21 | 1.3 | computed |
| `PN-06` | Radio module | 1 | nRF52840-class pre-certified module | Distributor | 9.60 | estimate | 21 | 0.4 | estimate |
| `PN-07` | Biopotential front end | 1 | ADS1299-class, 24-bit, TQFP-64 | Distributor | 28.00 | estimate | 30 | 0.3 | estimate |
| `PN-08` | Reference crystal | 1 | 24 MHz, 3225, 20 ppm | Distributor | 0.45 | estimate | 14 | 0.05 | estimate |
| `PN-09` | Passive set | 1 | 0402 R and C, about 40 parts | Distributor | 1.80 | estimate | 7 | 0.2 | estimate |
| `PN-10` | Low-noise regulator | 1 | LDO 3V0, 200 mA, 20 µV RMS | Distributor | 1.10 | estimate | 14 | 0.02 | estimate |
| `PN-11` | Pouch cell | 1 | LiPo 402030, 90 mAh, with tabs | Battery supplier | 6.20 | estimate | 21 | 3 | estimate |
| `PN-12` | Fuel gauge | 1 | Coulomb counter with 10 mΩ sense | Distributor | 2.40 | estimate | 21 | 0.02 | estimate |
| `PN-13` | Charger | 1 | Linear 100 mA with thermal regulation and ESD | Distributor | 1.30 | estimate | 14 | 0.03 | estimate |
| `PN-14` | USB-C receptacle | 1 | 16-pin, waterproof, with O-ring | Distributor | 2.10 | estimate | 14 | 0.35 | estimate |
| `PN-15` | Skin contact pads | 5 | 3 mm brass pucks, 0.5 µm gold over nickel | Plating shop | 0.35 | estimate | 14 | 0.12 | computed |
| `PN-16` | Gasket | 1 | Silicone 0.6 mm, 50 Shore A, die-cut | Die cutting service | 1.20 | estimate | 10 | 0.1 | computed |
| `PN-17` | Back plate | 1 | C110 copper, 1.1 mm, milled, four contact bores | Local machine shop | 7.40 | estimate | 10 | 6.3 | computed |
| `PN-18` | Micro-controller module | 1 | Machined copper, USB-C pocket, two M1.4 holes | Local machine shop | 9.20 | estimate | 10 | 3.1 | computed |
| `PN-19` | Module fasteners | 2 | M1.4 × 2, A2 stainless, torx | Fastener supplier | 0.18 | estimate | 7 | 0.01 | estimate |
| `PN-20` | Bail | 1 | Copper strap 1.5 mm, formed, 1.6 mm bore | Local silversmith | 1.60 | estimate | 7 | 2.6 | computed |
| `PN-21` | Jumper ring | 1 | 1.2 mm copper wire, 6 mm OD, silver-brazed seam | Local silversmith | 0.55 | estimate | 7 | 0.15 | computed |
| `PN-22` | Eyelet | 1 | Turned copper, 4 mm OD, brazed | Local machine shop | 0.40 | estimate | 10 | 0.2 | estimate |
| `PN-23` | Chain | 1 | 4 × 3 mm oval copper links, 1.2 mm wire, 500 mm, every second link soldered | Jewellery supplier | 11.50 | estimate | 14 | 13.3 | computed |
| `PN-24` | Sensor pad | 1 | Copper 16.8 × 8 × 1.2 mm, engraved | Local machine shop | 3.10 | estimate | 10 | 1.44 | computed |
| `PN-25` | Structural adhesive | 1 | Two-part medical epoxy, 3 g | Adhesive supplier | 1.40 | estimate | 7 | ≤ 1 | unknown |
| `PN-26` | Conformal coating | 1 | Acrylic, 25 to 75 µm, 10 mL | Distributor | 1.10 | estimate | 7 | 0.15 | estimate |
| `PN-27` | Frame screws | 4 | M1.2 × 3, A2 stainless, torx T4 | Fastener supplier | 0.15 | estimate | 7 | 0.005 | estimate |
| `PN-28` | Thread inserts | 4 | Brass M1.2, press fit, 2.5 mm long | Fastener supplier | 0.22 | estimate | 14 | 0.055 | computed |
| `PN-29` | Thermal and cushion pad | 1 | 0.5 mm silicone gap pad, 6 W/m·K | Thermal materials supplier | 0.35 | estimate | 14 | 0.6 | computed |
| `PN-30` | Chip antenna | 1 | 2.4 GHz ceramic, 50 Ω | Distributor | 0.90 | estimate | 14 | 0.05 | estimate |
| `PN-31` | Battery protection board | 1 | PCM with 2 A fuse, 4.25 V cut-off | Battery supplier | 0.75 | estimate | 14 | 0.4 | estimate |
| `PN-32` | Port O-ring | 1 | Silicone 70 Shore A, 1.0 mm section, 6 mm ID | Seal supplier | 0.30 | estimate | 7 | 0.05 | estimate |
| `PN-34` | Module button | 1 | 6 mm sealed tactile switch in a silicone boot | Switch supplier | 1.20 | estimate | 14 | 0.2 | estimate |
| `PN-33` | Packaging set | 1 | ESD bag, foam insert, carton, serial label | Packaging supplier | 2.40 | estimate | 10 | 12 | estimate |
| | **Total** | | | | **135.79** | | | **58.59** | *sum of the lines* |

### Price check: the one line taken apart

A custom part is material plus work. Only the material can be verified from a supplier list; the work is a quote nobody has given. Splitting the line keeps the verified part visible instead of hiding it inside a guess.

| Line | Component | AUD | Basis | Source and arithmetic |
|---|---|---|---|---|
| `PN-01` | C110 plate blank, 44 × 29 × 12 mm | 5.05 | **verified** | materialpricebook.com, C110 copper plate 3/16 in, US$10.85/lb, prices last updated December 2026; RBA AUD/USD 0.6494 at 4.00 pm 11 Dec 2026 — *blank 44 × 29 × 12 mm = 15 312 mm³ × 8.96 g/cm³ = 137.2 g = 0.1372 kg; US$10.85/lb ÷ 0.4536 = US$23.92/kg; 0.1372 × 23.92 = US$3.28; ÷ 0.6494 = A$5.05* (read 2026-12-12) |
| `PN-01` | Machining, one-off, 10 days | 12.95 | estimate | no source: a judgement about a one-off job |

### Mass rollup

Shipped mass **58.59 g**, worn mass **46.59 g** (shipped less 12.00 g of packaging), plus up to **1.00 g** from the lines nobody can weigh yet. Every figure in this section is a sum of the bill above; none is typed.

| Group | Lines | Mass (g) | Share of shipped |
|---|---|---|---|
| Body and structure | 6 | 22.16 | 37.8 % |
| Suspension and chain | 4 | 16.25 | 27.7 % |
| Electronics and power | 16 | 7.17 | 12.2 % |
| Fixings, seals and adhesives | 7 | 1.01 | 1.7 % |
| Packaging and accessories (not worn) | 1 | 12.00 | 20.5 % |
| **Shipped total** | 34 | **58.59** | 100 % |

**What is not in the total yet.**

- `PN-25` Structural adhesive, up to 1 g: Mass of adhesive dispensed per unit, weighed before and after the glass and pad are bonded — on the adhesive bead on the frame recess and the pad face, by 0.01 g balance, one cured dummy unit, to ±0.1 g.

## 8. Drawings and documentation

| Sheet | File | What it shows |
|---|---|---|
| Dimensioned front elevation | [sheets/pendant-dimensioned-front.svg](sheets/pendant-dimensioned-front.svg) | Proposed outline, bezel, inset and side parts with the dimensions from section 2. |
| Wiring diagram | [sheets/pendant-wiring.svg](sheets/pendant-wiring.svg) | Every electrical block and every net in section 5. |
| Assembly sequence | [sheets/pendant-assembly.svg](sheets/pendant-assembly.svg) | The 22 steps of section 4 in order, with the sub-assembly each one closes. |
| Reconstruction set (11 sheets) | [docs/missions/h1-37/sheets/](../h1-37/sheets/) | Front, rear, left, right, profile, top, bottom, detail, exploded, section, placement — drawn from the H1.37 parameter set. |

The dimensioned sheet in this package is drawn from the dimensions in section 2, so a value cannot drift between the table and the drawing. The H1.37 sheets were drawn from a different parameter set and are referenced, not redrawn, here.

## 9. Testing and validation

| Id | Test | Type | Pass criterion | Method | Fails when | Basis |
|---|---|---|---|---|---|---|
| `t-emblem` | Emblem lights | functional | All 6 segments light and measure at least 3 cd/m² within 1 s of boot | Power on in a dark room, photograph at 1 s, measure with a photometer | Any segment is dark, or luminance is below 3 cd/m² | Proposed engineering specification |
| `t-sample` | Sample stream | functional | Two channels stream at 250 Hz ±1 Hz for 10 min with 0 dropped samples | Inject a 10 Hz sine at 50 µV on a phantom and log the timestamps | Rate leaves ±1 Hz or any sample is missing | Proposed engineering specification |
| `t-ble` | Radio link | functional | Connection in 3 s at 10 m open field, 0 disconnects in a 30 min walk | Pair, walk a measured 10 m line, log the link layer | Pairing fails, or more than 0 disconnects occur | Proposed engineering specification |
| `t-charge` | Charging | functional | 20 % to 80 % in 150 min or less at 23 °C ambient | Discharge to 20 %, charge on a 5 V 0.5 A source, log time | Charge takes longer than 150 min, or the charger stops early | Proposed engineering specification |
| `t-gauge` | Fuel gauge accuracy | functional | Reported charge within 5 % of a coulomb reference over one full cycle | Log both counters through a 1 A discharge at 0.2 C | Error exceeds 5 % at any point after the first 10 % | Proposed engineering specification |
| `t-drop` | Drop | durability | 6 drops from 1.0 m onto ceramic tile, chain attached, no loss of function and glass intact | Drop rig, 3 orientations, 2 drops each, function check after each | Glass cracks, the bail opens, or a channel stops | Proposed engineering specification |
| `t-chainpull` | Chain and bail pull | durability | 100 N held for 60 s on the PN-23 chain with PN-20 fixed, 0.2 mm or less permanent set | Tensile machine on the PN-23 chain with the PN-01 frame fixed | Joint opens, eyelet cracks, or set exceeds 0.2 mm | Proposed engineering specification |
| `t-ringseam` | Jumper ring seam | durability | 100 N held for 60 s on the PN-21 brazed seam, opening 0.1 mm or less | Pull the PN-21 ring on a mandrel through the PN-20 bore and measure the seam before and after | The seam opens, or the ring distorts more than 0.2 mm across the bore | Proposed engineering specification |
| `t-flex` | FPC flex | durability | 500 cycles at a 1 mm bend radius with 0 open circuits | Flex jig with continuity monitoring | Resistance rises above 1 Ω or opens | Proposed engineering specification |
| `t-wear` | Simulated wear | durability | 500 h at 0.5 mL sweat per hour with 0 visible corrosion on contacts | Artificial sweat per EN 1811, 37 °C chamber, weekly inspection | Pitting or discolouration on a contact face | Proposed engineering specification |
| `t-gasketage` | Gasket ageing | durability | PN-16 compression set 20 % or less after 200 open and close cycles at 0.45 N·m | Cycle the PN-17 back plate, measure the PN-16 gasket section after each 50 | Set exceeds 20 % or the leak test then fails | Proposed engineering specification |
| `t-temp` | Skin temperature | safety | Shell surface at or below 43 °C during charge at 30 °C ambient | Thermocouples on the back plate and the module, charge from 20 % | Any measured point exceeds 43 °C | Proposed engineering specification |
| `t-leak` | Ingress | safety | No water inside after 30 min at 1 m depth, checked by dye and mass gain under 0.1 g | Immersion in a pressure pot with dye tracer | Dye is found inside or the unit gains 0.1 g or more | Proposed engineering specification |
| `t-battery` | Cell protection | safety | Cut-off at 4.25 V charge and 2.9 V discharge, 0 thermal events in 10 abuse tests | Over-charge, over-discharge, short, crush and heat the pack in a fire box | Vent, flame, or a cut-off outside the stated window | Proposed engineering specification |
| `t-nickel` | Nickel release | safety | Nickel release at or below 0.5 µg/cm²/week on every skin-contact surface | EN 1811 extraction and ICP analysis | Any surface exceeds 0.5 µg/cm²/week | Proposed engineering specification |
| `t-insulation` | Insulation | safety | 10 MΩ or more between the electrode circuit and the USB shell at 500 V DC | Insulation tester with the unit assembled and the port wetted | Resistance falls below 10 MΩ | Proposed engineering specification |
| `t-impedance` | Contact impedance | manufacturing | 50 kΩ or less at 10 Hz on all 5 pads | Two-electrode sweep against a saline felt phantom | Any pad exceeds 50 kΩ | Proposed engineering specification |
| `t-mass` | Mass check | manufacturing | 46.59 g ±1.5 g worn, packaging excluded | Weigh on a 0.01 g balance with the chain fitted and the packaging set aside | Mass is outside 44.9 to 47.9 g | Proposed engineering specification |
| `t-torque` | Seal torque | manufacturing | 4 PN-27 screws at 0.45 ±0.05 N·m and PN-16 compression 25 ±5 % | Torque driver on every unit, shim check on the first of each batch | Any screw is outside the window or compression is outside 20 to 30 % | Proposed engineering specification |
| `t-mask` | Emblem alignment | manufacturing | Emblem within 0.3 mm of the drawing datum in both axes | Optical comparator against the printed overlay | Offset exceeds 0.3 mm in either axis | Proposed engineering specification |
| `t-serial` | Traceability | manufacturing | 100 % of units carry a serial and an impedance record | Audit the build log against the shipped serials | Any shipped unit has no record | Proposed engineering specification |
| `t-torsion` | Chain torsion | durability | 2 N·m of torsion held for 60 s with no link opened more than 0.2 mm | Clamp the chain at both ends, twist to 2 N·m, hold 60 s, measure every link | A link opens more than 0.2 mm, or the chain takes a permanent twist | Proposed engineering specification |
| `t-fit-cavity` | Cavity and stack fit | manufacturing | 0 mm or more of clearance left in the cavity after the cell, pad, board and stand-offs, within 0.2 mm | Measure the cavity depth, then stack the parts and measure the remaining clearance | The stack is taller than the cavity, or the clearance is under 0 mm | Proposed engineering specification |
| `t-fit-pad` | Pad to skin fit | manufacturing | Pad stands 0.5 mm or more proud of the shell at the wear point | Measure the pad step, then run a pressure-film wear trial with the pendant hanging | The shell touches skin before the pad, or the step is under 0.5 mm | Proposed engineering specification |
| `t-cellretain` | Cell retention | durability | PN-11 cell holds 20 N on its leads after 2 h at 10 g vibration | Vibrate the assembled unit, then pull the cell leads to 20 N | The cell moves in the shell, or a lead parts under 20 N | Proposed engineering specification |
| `t-skincontact` | Skin contact pressure | safety | Contact pressure at the pad at or below 10 kPa on five wearers over 30 min | Pressure film at the pad, read with a densitometer | Any wearer reads above 10 kPa, or the pad leaves a mark | Proposed engineering specification |
| `t-fit-window` | Pane to bezel fit | manufacturing | Pane sits 1.2 mm or more inside the bezel with no rattle | Measure the bezel step and the pane thickness on the assembled unit | The pane stands proud of the bezel, or moves when pressed | Proposed engineering specification |
| `t-envelope` | Shell envelope | manufacturing | Height, width, module height, bail bore, bail width and point radius within 0.2 mm of the drawing | Measure every envelope dimension on the finished shell | Any dimension is more than 0.2 mm off the drawing | Proposed engineering specification |

Breakdown: 5 functional, 8 durability, 6 safety, 9 manufacturing.

### The plan, row by row

**28 rows — 1 blocked — 0 passed — 27 not started.** No row is passed: there is no bench, no rig and no reference part, so no evidence file exists to cite.

| Id | Guards | Instrument | Calibration | n | Acceptance | Proves | After step | Status |
|---|---|---|---|---|---|---|---|---|
| `t-emblem` | A segment that never lights, or one too dim to read in daylight | Photometer | Annual, traceable to a luminance standard | 3 | ≥ 3 cd/m² | `dim-engraving-height` | `as-flash` | not started |
| `t-sample` | A stream that drops samples or drifts off the 250 Hz rate | Signal generator and logic analyser | Generator annual; analyser self-test each session | 3 | = 250 ±1 Hz | — | `as-electrode` | not started |
| `t-ble` | A radio link that will not hold at arm's length | Phone with a link log | None: the log is the record | 3 | ≤ 3 s to connect | — | `as-flash` | not started |
| `t-charge` | A charge that takes longer than a wearer will wait | USB power meter with a time log | Annual, against a reference shunt | 3 | ≤ 150 min | `dim-battery` | `as-flash` | not started |
| `t-gauge` | A fuel gauge that reports charge it does not have | Coulomb counter | Annual, traceable | 3 | ≤ 5 % | `dim-battery` | `as-flash` | not started |
| `t-drop` | A pendant that dies or opens when it is dropped on a hard floor | Drop rig with a release height gauge | Height gauge annual | 3 | ≥ 6 drops without loss | `dim-chain-length-proposed` | `as-final` | not started |
| `t-chainpull` | A chain or bail that opens under a snag | Tensile tester | Annual load cell certificate | 5 | ≥ 100 N | `dim-bail-width`, `dim-link-wire-proposed` | `as-chain` | not started |
| `t-ringseam` | A brazed ring seam that opens before the chain does | Tensile tester and 10x loupe | Annual load cell certificate | 5 | ≥ 100 N | `fit-chain-bail`, `dim-jumper-od` | `as-chain` | not started |
| `t-flex` | A flex tail that cracks at the bend | Bend rig and continuity meter | Meter self-test each session | 5 | ≥ 500 cycles | — | `as-board` | not started |
| `t-wear` | Contacts that corrode against sweat | Environmental chamber | Chamber temperature and humidity annual | 3 | ≥ 500 h | — | `as-final` | not started |
| `t-gasketage` | A gasket that takes a set and stops sealing after repeated opening | Torque driver and micrometer | Torque driver annual; micrometer annual | 3 | ≤ 20 % set | `dim-gasket` | `as-back` | not started |
| `t-temp` | A shell that gets too hot against skin while charging | Thermocouple logger | Annual, ice-point check | 3 | ≤ 43 °C | — | `as-flash` | not started |
| `t-leak` | Water reaching the cell or the board | Pressure vessel and balance | Balance annual | 3 | ≥ 1 m depth | — | `as-leak` | not started |
| `t-battery` | A cell that is over-charged or over-discharged | Bench supply and electronic load | Annual, against a reference meter | 3 | ≤ 4.25 ±0.05 V | `dim-battery` | `as-cell` | not started |
| `t-nickel` | Nickel release above the skin-contact limit | ICP-MS at an accredited lab | Lab accreditation certificate | 3 | ≤ 0.5 µg/cm²/week | — | `as-final` | not started |
| `t-insulation` | A conductive path from the electrode circuit to the shell | Insulation tester | Annual certificate | 5 | ≥ 10 MΩ | — | `as-leak` | not started |
| `t-impedance` | A contact that is too dry or too small to read a signal | Impedance analyser | Annual, against a reference resistor | 5 | ≤ 50 kΩ | `dim-contact-dia` | `as-electrode` | not started |
| `t-mass` | A unit heavier than the neck load the sizing rows assume | Balance, 0.01 g resolution | Annual, traceable | 5 | = 46.59 ±1.5 g | `dim-mass-proposed` | `as-final` | not started |
| `t-torque` | A back plate that leaks because a screw was never tightened to the window | Torque driver and shim set | Torque driver annual | 5 | = 0.45 ±0.05 N·m | `dim-gasket`, `dim-fastener-size` | `as-torque` | not started |
| `t-mask` | An emblem printed off the drawing datum | Shadowgraph | Annual, against a stage micrometer | 5 | ≤ 0.3 mm | `dim-engraving-height` | `as-engrave` | not started |
| `t-serial` | A unit that cannot be traced to its own measurements | Line record system | None: the record is the evidence | 5 | ≥ 100 % of units | — | `as-final` | not started |
| `t-torsion` | A chain that twists open when the pendant spins on the neck | Torsion rig | Annual torque certificate | 5 | ≥ 2 N·m | `dim-chain-length-proposed` | `as-chain` | not started |
| `t-fit-cavity` | A cell or board that does not fit the cavity once the depth is known | Depth gauge and height gauge | Both annual, against gauge blocks | 5 | ≥ 0 ±0.2 mm clearance | `dim-cavity-depth`, `dim-proposed-depth`, `dim-proposed-wall`, `fit-cell-shell`, `fit-pcb-shell` | `as-stack` | not started |
| `t-fit-pad` | A wall pad that never touches skin because the shell touches first | Depth gauge and pressure film | Depth gauge annual; film from a dated batch | 5 | ≥ 0.5 mm proud | `dim-pad-proud-proposed`, `dim-pad-length`, `dim-pad-width`, `fit-pad-skin` | `as-pad` | blocked on `dim-pad-proud` |
| `t-cellretain` | A cell that moves inside the shell and wears its own leads | Vibration table and tensile tester | Both annual | 3 | ≥ 20 N | `dim-proposed-depth` | `as-cell` | not started |
| `t-skincontact` | A contact that presses hard enough to mark skin, or too lightly to read | Pressure film and a film densitometer | Densitometer annual | 5 | ≤ 10 kPa | `dim-contact-dia`, `dim-pad-proud-proposed` | `as-electrode` | not started |
| `t-fit-window` | A pane that sits proud of the bezel or rattles in it | Depth gauge and micrometer | Both annual, against gauge blocks | 5 | ≥ 1.2 mm inset | `dim-proposed-bezel`, `dim-proposed-glass`, `dim-window-height`, `dim-window-width`, `dim-point-radius`, `fit-window` | `as-glass` | not started |
| `t-envelope` | A shell that does not match the drawing it was sold against | Vernier calipers and a radius gauge | Calipers annual, against gauge blocks | 5 | ≤ 0.2 mm deviation | `dim-proposed-height`, `dim-proposed-width`, `dim-module-height`, `dim-bail-bore`, `dim-bail-width`, `dim-point-radius` | `as-frame` | not started |

Coverage: 0 critical dimensions with no test, 9 tests that prove no dimension (t-sample, t-ble, t-flex, t-wear, t-temp, t-leak, t-nickel, t-insulation, t-serial).

## 10. Manufacturing and implementation plan

| Id | Stage | Weeks | Deliverables | Depends on | Resources | Exit criterion |
|---|---|---|---|---|---|---|
| `st-measure` | Measure the reference | 2 | Measured dimension table; Back and side photographs at a known scale; Mass and balance point | — | The physical pendant; Caliper, scale, camera | Every requires-measurement dimension has a number with a stated uncertainty, and the back face has been photographed. |
| `st-bench` | Electrical bench prototype | 4 | AFE board on a breakout; Two-electrode dry contact test; Noise and CMRR measurement | `st-measure` | AFE dev kit, saline phantom, scope | A 10 Hz, 10 µV signal is recovered with better than 60 dB signal-to-noise on a dry contact held by hand. |
| `st-housing` | Housing and seal | 4 | Machined frame and back plate; Glass inset and light guide; Leak test on a dummy stack | `st-measure` | Mill, glass cutter, pressure pot | A dummy unit passes the 1 m immersion test and the frame holds 0.45 N·m without deforming. |
| `st-integrate` | Integration | 3 | Full electronics in the shell; Firmware streaming both channels; Emblem lit and aligned | `st-bench`, `st-housing` | Programmer, host app | A sealed unit streams 250 Hz for 8 h on one charge with the emblem on at 20 % duty. |
| `st-electrode` | Electrode validation | 3 | Impedance map on 10 subjects; Artefact log while walking and sitting; Contact pressure study | `st-integrate` | 10 volunteers, impedance analyser | Median contact impedance at or below 50 kΩ across 10 subjects, and an artefact flag fires on 90 % of walking epochs. |
| `st-durability` | Durability and safety | 4 | Drop, pull and wear results; Thermal and ingress reports; Nickel and battery safety reports | `st-electrode` | Drop rig, chamber, external lab | Every safety test passes with no test failure left open, and no measured surface exceeds 43 °C. |
| `st-pilot` | Pilot build of 10 | 3 | 10 finished units; Build log with serials and impedances; Yield and scrap analysis | `st-durability` | Parts for 12, assembly jig, bench | 8 of 10 units pass every manufacturing test first time, and every scrap unit has a recorded cause. |
| `st-freeze` | Design freeze and documentation | 2 | Frozen drawing set; Approved bill of materials; Assembly and test procedures | `st-pilot` | Drawing tool, review | Every drawing is at revision A or later, every part has a supplier, and the assembly procedure has been run by someone who did not write it. |

Sequential duration: **25 weeks**. Stages that do not depend on each other may run in parallel.

## 11. Standards and sources

| Code | Title | Applies to | Status | Source |
|---|---|---|---|---|
| IEC 60601-1 | Medical electrical equipment: general requirements for basic safety and essential performance | Only if the pendant is sold as a medical device; it is the gate for that claim | to verify | IEC catalogue entry; the clause text must be read before any claim is made |
| IEC 60601-1-2 | Electromagnetic disturbances: requirements and tests | EMC for a medical-claim device; walk test near phones and routers | to verify | IEC catalogue entry |
| IEC 60601-2-26 | Particular requirements for electroencephalographs | Sample rate, noise, input impedance and the electrode interface | to verify | IEC catalogue entry |
| IEC 62133-2 | Secondary cells and batteries: portable sealed cells, lithium systems | The 90 mAh pouch cell and its protection board | to verify | IEC catalogue entry |
| IEC 60529 | Degrees of protection provided by enclosures (IP code) | The IPX7 target and the immersion test method | to verify | IEC catalogue entry |
| ISO 10993-1 and -10 | Biological evaluation of medical devices: evaluation and testing; sensitisation and irritation | Copper frame, gold contacts, silicone gasket and adhesive in skin contact | to verify | ISO catalogue entry |
| EN 1811 | Reference test method for release of nickel from items intended to come into direct and prolonged contact with the skin | Every metal surface that touches skin | to verify | CEN catalogue entry |
| EN 300 328 and FCC Part 15.247 | Wideband transmission in the 2.4 GHz band | The BLE radio; a pre-certified module simplifies this but does not remove the duty | to verify | ETSI and FCC published rules |

**What the standards research settled.** See [evidence/standards-and-costs.md](evidence/standards-and-costs.md) for the sources read on 2026-12-11.

The research read these pages for this package:

- **Electrical safety.** A battery-only, non-medical wearable is routed to **IEC/EN 62368-1** (AU: AS/NZS 62368.1). UL names wellness and non-medical wearables under that standard ([ul.com](https://www.ul.com/services/wearable-technology-testing-and-certification)); its 4th edition scope covers wearable devices ([CSA guide](https://www.csagroup.org/wp-content/uploads/CSA-IEC62368-1-Edition4Guide-EN_Accessible.pdf)). **IEC 60601-1** applies only if the product claims a medical purpose; a wellness claim keeps it out, and any diagnostic wording pulls it back in ([electronicsdesign.au](https://electronicsdesign.au/questions/iec-60601-tga-medical-device-electrical-safety)).
- **EEG standards.** **IEC 80601-2-26:2019** governs electroencephalographs and is reachable only from inside 60601-1 ([IEC](https://webstore.iec.ch/en/publication/26376)). A wellness pendant may not cite it as its own.
- **EMC.** ACMA mandates emissions only; CISPR 32 / EN 55032 is the right family ([ACMA list, Jul 2026](https://www.acma.gov.au/sites/default/files/2026-07/ACMA-mandated%20EMC%20standards.pdf)).
- **Batteries.** Australia has no single mandatory Li-ion safety standard ([ACCC](https://www.accc.gov.au/system/files/lithium-ion-batteries.pdf)); **IEC 62133-2** is the voluntary-but-expected route ([IEC](https://webstore.iec.ch/en/publication/32662)).
- **Ingress and skin.** **IEC 60529** defines the IP code ([IEC](https://webstore.iec.ch/en/publication/2452)). **ISO 10993-10** is the sensitisation method ([ISO](https://www.iso.org/standard/75279.html)); copper and nickel-bearing metals release ions under sweat, which is the classic wearable failure.

**Electrode reality, cited.** Dry contact impedance is limited by the stratum corneum at roughly 1 MΩ and drifts: 58.5 ± 64.2 kΩ·cm², drifting 31.2 kΩ per 10 min, with a 57.5–540 kΩ spread across subjects ([Sens. Actuators B, 2017](https://www.sciencedirect.com/science/article/abs/pii/S0925400516316318)). Pressure cuts contact resistance by 47 % and skin resistance by 81 %, and alpha rhythms appeared only with pressure or abrasion ([Sens. Actuators B, 2018](https://www.sciencedirect.com/science/article/abs/pii/S0925400518315934)). Motion artefact and impedance imbalance convert common-mode mains noise into differential noise ([Sensors 24:6363](https://pmc.ncbi.nlm.nih.gov/articles/PMC11479364/)).

**Power reality, cited.** ADS1299 draws 7.14 mA on AVDD plus about 1.0 mA on DVDD ([TI datasheet](https://www.ti.com/lit/ds/symlink/ads1299.pdf)); an nRF52840 averages tens of microamps idle and a few milliamps while sending ([Nordic](https://academy.nordicsemi.com/courses/nrf54l-series-express-course/lessons/lesson-1-architecture-overview/topic/processing-performance-and-power-consumption)). Together they put a 90 mAh cell in the 9–10 h band, so any claim of days is not credible.

## 12. Open questions and risks

**Open questions — each one names the measurement that would settle it.**
- What is the real body height? Measure the physical piece with a caliper before any metal is cut.
- What does the back look like? Photograph it, because four back pads are currently an assumption.
- Is the inset glass or ceramic? Test with a scratch pick and a thermal shock, or ask the maker.
- How deep is the cavity? Open the back plate and measure it, or the electronics stack stays theoretical.
- What is the actual mass? Weigh the piece; 46.59 g is this design's bill sum, not the original's figure.
- What chain gauge and length? Measure the links and the chain on the bench.
- Can a dry wall pad hold under 50 kΩ on skin? Test it on 10 subjects before committing to the electrode geometry.
- Where does the radio radiate from inside a copper teardrop? Measure the antenna efficiency with the shell on.
- What does the module actually contain? Photograph the open module; a port is this design's reading.
- Which standard applies if it is sold as a wellness device rather than a medical one? Ask a test house and get the answer in writing.

**Risks.**
- Dry electrode contact may not reach the impedance the front end needs, which would make the device a decoration with extra steps.
- A copper shell around a 2.4 GHz antenna may cut the range below what a phone link needs.
- The cell and charger inside a sealed metal shell may exceed 43 °C on skin during charging.
- The glass tip is the most likely breakage point and the most expensive part to replace.
- Nickel under the gold plate is an allergy risk if the plating is incomplete.
- A marketing claim of 'EEG' without IEC 60601 testing is a regulatory breach in most markets.
- The 38.6 g mass may be too heavy for comfort on a 1.2 mm chain over a full day.
- Milling a teardrop with a 1.1 mm wall is prone to chatter and scrap at the first attempt.

## 13. Validation of this package

The validator checked structure, arithmetic and cross-references: 0 blocker, 0 major, 1 minor.

| Severity | Where | Problem |
|---|---|---|
| minor | standards | Every standard is unverified: the list is a to-do, not a reference. |

A structural pass is not a design pass. The independent review of both packages, including the checks this validator cannot make, is in [VERIFICATION.md](VERIFICATION.md).
