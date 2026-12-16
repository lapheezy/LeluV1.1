# P2 measured numbers — opened files

Every number below was read back from the files written by the real dispatcher runs in this directory. `variant-records.json` holds the full records; `measurements.json` holds the same opened-file numbers in machine-readable form.

## Fashion chain — `Modular winter coat, Mk 1` (identity `fashion`)

| Variant | Parent | Changed axes | Spec classification / stage | Checks | BOM | Mass file | Drawing file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `fashion-v1-attempt` | `null` | `temperatureC` (5 → 10) | `independent` / stage 1 | 10/14 pass; failures `f-hood-neckline`, `f-liner-clearance`, `f-skirt-layering`, `f-thread-reserve`; blocking `f-hood-neckline`, `f-liner-clearance`, `f-skirt-layering` | 4 components, 16 quantities: Shell, Detachable hood, Reversible liner, Zip-off hem module | `totalMassG=1229.5`, `limitG=1800`, `withinLimit=true`, quantity `q-total-weight` | `drawing.svg` 6,898 bytes, 420×560, viewBox `0 0 420 560`, hash `5f8d3ca1` |
| `fashion-v2-corrected` | `fashion-v1-attempt` | `colorway` (midnight → moss), `stage` (attempt → corrected), `temperatureC` (10 → 5) | `guided` / stage 2 | 13/14 pass; failure `f-thread-reserve`; blocking none | 4 components, 16 quantities: same four components | `totalMassG=1343.6`, `limitG=1800`, `withinLimit=true`, quantity `q-total-weight` | `drawing.svg` 7,421 bytes, 420×560, viewBox `0 0 420 560`, hash `c4976f6d` |
| `fashion-v3-retained` | `fashion-v2-corrected` | `colorway` (moss → sand), `stage` (corrected → retained), `temperatureC` (5 → 0) | `retained` / stage 3 | 14/14 pass; failures none | 4 components, 16 quantities: same four components | `totalMassG=1421.2`, `limitG=1800`, `withinLimit=true`, quantity `q-total-weight` | `drawing.svg` 7,597 bytes, 420×560, viewBox `0 0 420 560`, hash `b82f987b` |

Spec quantities opened from `spec.json` (same engine ids for all three variants):

| Quantity | `fashion-v1-attempt` | `fashion-v2-corrected` | `fashion-v3-retained` |
| --- | --- | --- | --- |
| `q-body-length` | 950 mm | 1050 mm | 1150 mm |
| `q-shell-area` | 2.04 m² | 2.17 m² | 2.29 m² |
| `q-shell-fabric` | 1.95 m | 2.05 m | 2.15 m |
| `q-thread` | 8.88 m | 8.87 m | 22.53 m |
| `q-total-weight` | 1229.5 g | 1343.6 g | 1421.2 g |

Drawing text and geometry opened from `drawing.svg` / `variant.json`: title line `Storm coat — front`, subline `concept · colourway`; geometry `q-half-bust=560 mm`, `q-body-length` = 950 / 1050 / 1150 mm, `drawing-q2-capelet-hem=1100 mm`, `drawing-q2-capelet-depth=290 mm`, `drawing-q2-armhole-arc=231.8 mm`, `drawing-q2-gather-ratio=1:1`. Workshop lessons returned: 3 on v1 (`edge-length-matching`, `layer-clearance`, `geometry-take-up`), 1 on v2 (`geometry-take-up`), 0 on v3.

## Jewellery chain — `Coiled bail pendant, Mk 2` (identity `jewelry`)

| Variant | Parent | Changed axes | Spec classification / stage | Checks | BOM | Mass file | Drawing file |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `jewellery-v1-attempt` | `null` | none (`axisChanges={}`) | `independent` / stage 1, generation 2, version 2 | 8/11 pass; failures `j2-collar-takeup`, `j2-bail-bore`, `j2-joint-wraps`; all three blocking | 5 components, 14 quantities: Four-bind bezel, Coiled bail, Wrap-locked join, Three-strand braided collar, Finish | `totalMassG=5.5`, `limitG=35`, `withinLimit=true`, quantity `q2-total-mass` | `drawing.svg` 4,266 bytes, 420×560, viewBox `0 0 420 560`, hash `70a51471` |
| `jewellery-v2-corrected` | `jewellery-v1-attempt` | `finish` (copper → oxidised), `stage` (attempt → corrected) | `guided` / stage 2, generation 2, version 2 | 10/11 pass; failure `j2-collar-takeup`; blocking `j2-collar-takeup` | 5 components, 14 quantities: same five components | `totalMassG=5.8`, `limitG=35`, `withinLimit=true`, quantity `q2-total-mass` | `drawing.svg` 4,275 bytes, 420×560, viewBox `0 0 420 560`, hash `25e0dd07` |
| `jewellery-v3-retained` | `jewellery-v2-corrected` | `finish` (oxidised → brass), `stage` (corrected → retained) | `retained` / stage 3, generation 2, version 2 | 11/11 pass; failures none | 5 components, 14 quantities: same five components | `totalMassG=7.1`, `limitG=35`, `withinLimit=true`, quantity `q2-total-mass` | `drawing.svg` 4,275 bytes, 420×560, viewBox `0 0 420 560`, hash `8a00ab5b` |

Spec quantities opened from `spec.json` (same engine ids for all three variants):

| Quantity | `jewellery-v1-attempt` | `jewellery-v2-corrected` | `jewellery-v3-retained` |
| --- | --- | --- | --- |
| `q2-collar-length` | 420 mm | 420 mm | 420 mm |
| `q2-collar-wire` | 1.45 m | 1.45 m | 1.96 m |
| `q2-bezel-wire` | 199.85 mm | 199.85 mm | 199.85 mm |
| `q2-bail-bore` | 1.6 mm | 3.6 mm | 3.6 mm |
| `q2-joint-wire` | 45.13 mm | 57.7 mm | 57.7 mm |
| `q2-total-mass` | 5.5 g | 5.8 g | 7.1 g |

Drawing text and geometry opened from `drawing.svg` / `variant.json`: title line `Pendant — front`, subline `concept · finish`, `38 mm perimeter`; geometry `q2-stone-perimeter=37.96 mm`, `drawing-q2-stone-a=11.1 mm`, `drawing-q2-stone-b=7.9 mm`, `q2-bezel-wire=199.85 mm`, `q2-bail-bore` = 1.6 / 3.6 / 3.6 mm, `drawing-q2-bezel-binds=4 binds`, `q2-total-mass` = 5.5 / 5.8 / 7.1 g; SVG caption `bore 1.6 mm · 4 binds · 5.5 g`, `bore 3.6 mm · 4 binds · 5.8 g`, `bore 3.6 mm · 4 binds · 7.1 g`. Workshop lessons returned: 3 on v1 (`geometry-take-up`, `material-clearance`, `joint-wall`), 1 on v2 (`geometry-take-up`), 0 on v3.

## Identity and lineage check

- Fashion variants keep the same engine identity `{ domain: "fashion", title: "Modular winter coat, Mk 1" }` across all three files; jewellery variants keep `{ domain: "jewelry", title: "Coiled bail pendant, Mk 2" }` across all three files.
- Each child's `parent` points to the previous variant id; `axisChanges` records `{ from, to }` for every changed axis; unchanged axes (for example `generation`, `version`, `interfaceMm`, `configuration`) inherit from the parent.
- All six directories contain `variant.json`, `spec.json`, `bom.json`, `mass.json` and `drawing.svg`.
