# P177 — photo band measured, glass at photo width with fixed body fails band guard (no commit)

Pendant only. Vest files untouched. Head `91f64e2f`. Clock started 21:18:55Z, stop edits 21:22:55Z, report 21:26Z (about 1 min late). No commit. No STL/renders were built this turn; only the band measurement picture and json exist in this folder.

## Photo band measured (right side, mm; copper outer edge to first non-copper pixel inward = groove/glass rim; 0.019646 mm/px)
| row y | copper outer half | inner rim half | photo band | T-G at same row | diff |
|---|---|---|---|---|---|
| 3 | 3.12 | 1.69 | 1.43 | 1.44 | 0.01 |
| 6 | 6.01 | 4.70 | 1.32 | 1.22 | 0.10 |
| 9 | 8.86 | 7.11 | 1.75 | 1.54 | 0.21 |
| 12 | 11.04 | 9.23 | (1.81) | 1.36 | row crosses side lug/strip, not usable |
| 15 | 9.17 | 7.80 | (1.38) | 0.96 | row near strip edge, diff 0.42 |
| 18 | 8.13 | 7.01 | 1.12 | 0.94 | 0.18 |
| 21 | 6.80 | 5.68 | 1.12 | 1.27 | 0.15 |
| 24 | 5.09 | 3.91 | 1.18 | 1.23 | 0.05 |
| 27 | 3.06 | 1.91 | 1.16 | 1.22 | 0.06 |
| widest row 9.8 | 10.77 (includes side lug) | 9.29 | (1.47) | 2.64 | row crosses side lug, not usable |

Measured photo band numbers (usable rows): y3 1.43, y6 1.32, y9 1.75, y18 1.12, y21 1.12, y24 1.18, y27 1.16; y15 1.38 (strip edge); y12 and widest row 9.8 cross the side lug/strip, so the pixel band there is the lug copper, not the frame band. The photo frame band is 1.12 to 1.75 mm, not 1.9.

## Guard result with photo body T and photo glass G kept (no change possible without moving body or glass)
- Band row checks (usable rows): y3 0.01, y6 0.10, y9 0.21, y18 0.18, y21 0.15, y24 0.05, y27 0.06 -> within 0.25 PASS.
- FAIL: y18 band 0.94 mm, under the 1.1 mm floor. y15 diff 0.42 (>0.25). Widest row 9.8: T-G 2.64 vs photo lug-row reading 1.47, diff 1.17.
- The P158 body contour T is 0.42 mm inside the photo copper outer edge at y15 and 0.19 mm at y18; the photo glass G is the photo contour. So the model band is thinner than the photo band at y15 and y18, and wider at the widest row (where T excludes the side lug but the glass trace stays narrow).
- Fix needs the body or the glass to move: either body = photo copper outer contour at the side rows (grow up to 0.42 mm, which improves body-to-photo), or glass narrowed at y18 to keep band >= 1.1 (violates glass width 15.953). Not done in this turn.

## Pictures
P177-band-measure.png (photo body crop, yellow bar = measured photo band, red tick = current T-G at the outer edge, text = photo band vs T-G). It was written, not opened this turn.

## What still does not match
- Model band with fixed T and G: fails floor at y18 (0.94 < 1.1) and row diff at y15 (0.42) and widest row (1.17).
- Photo band itself is 1.12 to 1.75 mm on usable rows, below the 1.9 target.

## Slowest step
Photo band measurement script and reading the row table; report about 1 min late. No commit; no STL/renders this turn.
