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
