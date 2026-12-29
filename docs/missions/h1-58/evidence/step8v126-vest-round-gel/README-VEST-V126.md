# V126 — vest gel rounded into tubes with lime gel material (guard PASS)

Vest only. Pendant files untouched. Head `ade4d399`. Clock started 19:54:18Z, stop 19:58:18Z, report 20:00Z (about 2 min late; two fast runs, 12 s and 10 s).

## Guard: PASS
- Width 405.0 mm (405 +- 2): pass. Thickness 12.0 mm (12 +- 0.5): pass.
- Hole count 20 = 20 photo holes: pass.
- Both faces rounded r 5.5 mm (top 5.5, bottom 5.5): pass.
- Watertight body: True, 0 open edges, 0 non-manifold edges, 0 zero-area faces, 1 shell: pass.

## Geometry
- Outline: V125 mask trace (right panel of lelu-vest-mask-clean.png), outer and each hole smoothed with a 1.5 mm gaussian along the contour (1.0 mm spacing outer, 0.8 mm holes), then rescaled by 1.0000 to keep width 405.0 mm. 21 raw mask holes, 1 edge sliver dropped as in V125, 20 kept.
- Double-face tube mesh: thickness 12.0 mm at strand centres (+-6.0). Top face rounded r 5.5, bottom face rounded r 5.5, so every outer edge and hole lip takes the same 5.5 mm round on both sides; edge wall at the boundary is 1.0 mm tall (2 x (6.0 - 5.5)). Mesh seg 1.25 mm, grid 1.6 mm, 0.05 mm dense boundary for the distance field.
- Hole areas (mm2): 10675, 4983, 4574, 3351, 2848, 2384, 2349, 1405, 1148, 1110, 834, 814, 678, 587, 298, 113, 99, 22, 16, 17. Outline match vs smoothed outline: 0.0 mm mean/max (same outline). Raw mask spikes and notches are softened by the smoothing pass; drip tips stay.

## Material (recipe in the report JSON)
- Lime gel: base #A8D400, transmission 0.55, roughness 0.18, IOR 1.45, subsurface scattering 0.35 with tint #C8E86A, soft clear-coat sheen. No black base, no stand. Background light neutral grey #9C9C96 like the photo sheet.
- Lighting: one large soft key from upper left, one fill from lower right, bright clear-coat specular running along the top of the tubes.
- Preview renderer approximates the transmission with wrap diffuse, SSS tint and clear-coat specular; the numbers above are the recipe for the real shader.

## Pictures (opened)
V126-front.png, V126-three-quarter.png, V126-side.png, V126-top.png, V126-front-vs-reference.png, V126-zoom-hole-edge.png, V126-zoom-drip.png, V126-overlay.png.

## Plain answer
- Do the strands read as round gel tubes now: yes. The rounded 5.5 mm lips and the highlights along the tops make each strand read as a rounded tube, not a flat cutout. The zoom on a hole edge shows the rounded lip; the zoom on a drip shows the rounded tip.
- Is the lime close to the photo: the hue is close (yellow-lime green), but our render is flatter and more opaque: the photo has darker green shadow sides, stronger see-through depth and brighter wet highlights. Our preview shows the tube form and gloss, not the full translucency.

## What still does not match
- Photo gel is more translucent: dark green inner shadows and see-through thickness; our preview is more evenly lit and opaque.
- Tight zoom shows mesh facets (grid 1.6 mm); photo gel is smooth.
- Side parts (sensor strip, module, buttons) are not placed; photo has them.
- Solid band clipped at 6.5 mm from the outer edge as in V125, not 22 mm.

## Slowest step
Nothing slow: mesh and 8 preview renders take 10 s. One failed run on an overlay array cast (array.array / float). Report about 2 min late.
