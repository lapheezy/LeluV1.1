# Slime Vest — tech pack (size M)

Reference: reference-vest-h1-58

## Body measurements (mm)

| measurement | mm |
|---|---|
| height | 1680 |
| bust | 920 |
| underbust | 780 |
| waist | 740 |
| hip | 980 |
| neck | 370 |
| shoulder | 400 |
| armLength | 590 |
| bicep | 300 |
| wrist | 170 |
| backLength | 415 |
| frontLength | 430 |
| acrossBack | 360 |
| acrossFront | 340 |
| depthRatio | 0.72 |
| hipDepth | 195 |
| waistToKnee | 470 |

## Slime Vest — gel web body with traced front openings, backing, trims and lining

Derived (measure to confirm): chestWidthMm 405 mm, vestLengthMm 571.15 mm, frontLeftWidthMm 215.18 mm, frontRightWidthMm 189.82 mm, frontCombinedWidthMm 405 mm, backWidthMm 405 mm, backPanelHeightMm 491.15 mm, backHemWidthMm 360 mm, seamAllowanceMm 10 mm, shoulderStrapLengthMm 80 mm, hemDripLengthMm 56.8 mm, sideClosureLengthMm 110 mm, necklineTrimLengthMm 330.59 mm

| piece | cut | fabric | seam allowance | area per cut |
|---|---|---|---|---|
| VEST FRONT LEFT | 1 | gel | 10 mm | 0.093 m² |
| VEST FRONT RIGHT | 1 | gel | 10 mm | 0.075 m² |
| VEST BACK | 1 | gel | 10 mm | 0.185 m² |
| VEST FRONT LEFT LINING | 1 | lining | 10 mm | 0.093 m² |
| VEST FRONT RIGHT LINING | 1 | lining | 10 mm | 0.075 m² |
| VEST BACK LINING | 1 | lining | 10 mm | 0.185 m² |
| SHOULDER STRAP | 2 | trim | 10 mm | 0.001 m² |
| NECKLINE TRIM | 1 | trim | 10 mm | 0.009 m² |
| ARMHOLE TRIM LEFT | 1 | trim | 10 mm | 0.002 m² |
| ARMHOLE TRIM RIGHT | 1 | trim | 10 mm | 0.003 m² |
| SIDE CLOSURE | 4 | trim | 10 mm | 0.004 m² |
| HEM DRIP | 3 | gel | 10 mm | 0.001 m² |
| HARDWARE PLACEMENT TEMPLATE | 0 | trim | 10 mm | 0.008 m² |

Sewing order:

1. Cut gel: front left ×1, front right ×1, back ×1, hem drips ×3. Cut each traced front opening from the gel fronts (opening fragments at centre front join when the fronts are closed). Cut lining: front left/right and back ×1, matching every opening. Cut trim: shoulder straps ×2, neckline trim ×1, armhole trims left/right ×1, side closures ×4. Do not cut the hardware placement template.
2. Lay the gel fronts right sides together at centre front; close the centre-front seam with the 10 mm seam allowance, matching the traced opening edges where an opening crosses centre front. Weld or sew the seam and press flat.
3. Sew the lining fronts at centre front the same way, leaving the traced openings clear. Lay each lining front to its gel front wrong sides together and baste around the opening edges and outer edges, keeping every opening cut open.
4. Attach the shoulder straps to the front shoulder edges (10 mm), notch to notch. Join the back panel to the straps at the back shoulders, then close the side seams of the shell (10 mm) and lining (10 mm).
5. Bind the back neckline with the neckline trim (right sides together, 10 mm), turn the trim to the inside and topstitch. Bind each front armhole with its matching armhole trim the same way, matching the armhole notch.
6. Sew the 4 side-closure straps: fold each 38.1 mm strap lengthwise, topstitch both long edges, then set a side buckle at each end through the marked buckle holes. Attach two straps to each side of the vest at the side seam notches.
7. Sew the 3 hem drips to the lower gel hem, centred on their traced drip positions, welding or sewing 10 mm and blending the seam edge.
8. Bind the bagged lining to the shell around the neckline, armholes and side openings; turn through one side opening and close it. Keep all front openings and back panel slots open.
9. Hardware: drill the front node holes and the back core-dock hole using the placement template. Fit: 1 × Core dock (polycarbonate shell + pogo dock), Ø 72 mm, 9 × Biofeedback node modules, Ø 34 mm, 4 × Side buckle / side closure, anodised aluminium with magnetic guide, 4 × Haptic actuator, Ø 10 mm linear resonant, 6 × LED state zone, diffused light guide, 1 × Lumbar battery cell, 3.7 V LiPo 1200 mAh. Connect the lumbar battery and conductor ribbon on the back panel.
10. Final check: measure the 405 mm chest width across the finished front and back, verify the 100 mm test square on the true-scale sheet, check every seam and opening edge, and clean the gel.

- P4 reference record reference-vest-h1-58, vest-spec hash 48214550; mask /workspace/chats/03d84718c8a2f416c3834644/docs/missions/h1-58/reference/lelu-vest-mask-clean.png.
- Front openings: 18 enclosed openings >= 200 px traced from the mask; 18 unique opening ids cut across front left/right (19 cut fragments).
- Chest width 405 mm across the traced front (split 215.18 + 189.82 mm) and the back panel; overall vest length 571.15 mm.
- Chosen defaults where P4 is unknown: vest depth 160 mm — Chosen default for P5 construction: the P4 reference marks vest depth unknown. This is an explicit design choice, not a measurement, and is not taken from H1-59.
- Chosen default wall thickness 6 mm — Chosen default for P5 construction: the P4 reference marks wall thickness unknown. This is an explicit design choice, not a measurement, and is not taken from H1-59.; seam allowance 10 mm follows the chosen wall + 4 mm.
- Chosen default back opening count 6 — Chosen default for P5 construction: the P4 reference marks back opening count unknown. This is an explicit design choice, not a measurement, and is not taken from H1-59.
- Chosen default back arc 360 mm — Chosen default for P5 construction: the P4 reference marks back arc unknown. This is an explicit design choice, not a measurement, and is not taken from H1-59.
- Hardware: core dock on the back, node drill holes on the fronts, buckle holes on side closures, haptic/LED/battery hardware listed in the BOM.
- True scale: use vest-pattern-true-scale.svg / .dxf, 1 unit = 1 mm, check the 100 mm test square.

## Cutting

- gel: 0.58 m of 1200 mm wide, 51 % utilised, 6 pieces
- lining: 0.58 m of 1400 mm wide, 43 % utilised, 3 pieces
- trim: 0.18 m of 800 mm wide, 23 % utilised, 9 pieces

## Bill of materials

| item | quantity | for | note |
|---|---|---|---|
| Gel body: platinum-cured silicone gel sheet, translucent green (thickness from the P4 vest-spec choice) | 0.64 m at 1200 mm wide | slime-vest | includes 10 % for cutting and shrinkage; gel sheet and lining laid on the standard roll width |
| Lining: stretch liner fabric for the gel body, slate | 0.64 m at 1400 mm wide | slime-vest | includes 10 % for cutting and shrinkage; gel sheet and lining laid on the standard roll width |
| Trim: gel edge binding / strap stock, translucent green | 0.20 m at 800 mm wide | slime-vest | includes 10 % for cutting and shrinkage; gel sheet and lining laid on the standard roll width |
| Core dock (polycarbonate shell + pogo dock), Ø 72 mm | 1 | slime-vest | vest-back at (170.1, 422.39) mm drill hole; Hardware item; diameter and position are construction choices from vest-spec values. |
| Biofeedback node modules, Ø 34 mm | 9 | slime-vest | vest-front-left (5) and vest-front-right (4) drill holes; Hardware items; placements marked as drill holes on the front panels. |
| Side buckle / side closure, anodised aluminium with magnetic guide | 4 | slime-vest | vest-side-closure pieces, two buckle holes per strap; Hardware items; one buckle at each end of each side-closure strap. |
| Haptic actuator, Ø 10 mm linear resonant | 4 | slime-vest | under node modules on front panels |
| LED state zone, diffused light guide | 6 | slime-vest | traced gel strands, six zones |
| Lumbar battery cell, 3.7 V LiPo 1200 mAh | 1 | slime-vest | back panel lower channel |
| Silicone adhesive and translucent gel-welding thread | 1 kit | slime-vest | gel seams, trim binding and hardware seating |

## Checks: 111/111 pass


---
P7 unified workflow run wf_27724f12 · project 9e2854f2-ef11-4f0c-86cd-a0f53883e5e1
Size M · 13 pattern pieces · 10 BOM lines · 10 sewing steps
