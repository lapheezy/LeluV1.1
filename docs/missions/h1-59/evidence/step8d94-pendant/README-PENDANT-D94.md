# D94 pendant — declared assembly of 7 closed bodies

Copper bezel pendant built from the existing pendant spec. No boolean union of the whole pendant. Each body is its own closed solid and all 7 are saved in one STL.

## Values and sources
- `src/core/projects/flagship/spec/PendantSpecification.ts`: height 40 mm (dim-proposed-height), width 25 mm (dim-proposed-width), depth 9.5 mm (dim-proposed-depth), bezel width 1.6 mm (dim-proposed-bezel), wall 1.1 mm (dim-proposed-wall), back plate 1.1 mm (dim-back-plate), bail width 8.5 mm (dim-bail-width), bail bore 1.8 mm (dim-bail-bore), contact diameter 3.0 mm (dim-contact-dia).
- `docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-spec.json`: sensor spacing 7.5 mm (sensorSpacingMm), sensor count 4 (sensorCount).
- Design choices, not spec rows: bezel proud thickness 1.2 mm, bezel overlap 0.3 mm, display recess depth 1.4 mm, pad proud 0.6 mm, pad overlap 0.6 mm, bail overlap 0.8 mm.

## Bodies (7)
1. body: teardrop extrusion with front display recess, closed, watertight.
2. bezel: closed copper ring around front rim, 1.6 mm wide, overlaps body 0.3 mm.
3. bail_ring: closed strap ring with real 1.8 mm bore, overlaps body 0.8 mm.
4-7. pad_1..pad_4: closed cylinders, diameter 3.0 mm, spacing 7.5 mm, proud 0.6 mm from back, overlap body 0.6 mm.

## Checks
- Saved STL: 7 components, all watertight, 0 boundary edges, 0 non-manifold edges, 0 zero-area triangles.
- Bezel-to-body gap 0.0 mm (overlap 0.3 mm); pad-to-body gap 0.0 mm (overlap 0.6 mm); bail overlap 0.8 mm.
- Bail bore ray through bore centre along Z: clear (true through-hole).
- Overall bbox: 25.0 x 45.2 x 11.3 mm. Bezel width 1.6 mm.

## Files
- `docs/missions/h1-59/engine/job_d94.py`
- `docs/missions/h1-59/evidence/step8d94-pendant/pendant-copper-bezel-d94.stl`
- `docs/missions/h1-59/evidence/step8d94-pendant/job-d94-report.json`
- `docs/missions/h1-59/evidence/step8d94-pendant/D94-pendant-front.png`
- `docs/missions/h1-59/evidence/step8d94-pendant/D94-pendant-back.png`
- `docs/missions/h1-59/evidence/step8d94-pendant/D94-pendant-side.png`
- `docs/missions/h1-59/evidence/step8d94-pendant/D94-pendant-front-vs-reference.png`
