D16 shell run (subagent GeometryD16)
- Built from build_whole_grid.py at finer outline shell.
- Read-back STL: watertight true, 1 component, 0 boundary, 0 nonmanifold, 0 zero-area.
- bbox 408.38 x 201.80 x 570.00 mm, volume 703,487.5 mm3.
- Normals now oriented outward by radial dot test before inner offset.
- Volume is still ~703k, not ~400k. No doubled sheet was found (1 component), but wall thickness samples and internal sheet count are not completed.
- (u,z) rim table written to rims-uz.json; it fails badly because selection picked surface vertices near the loops, not a clean rim loop. Reversals total 2.
- Flat discs and opening 2/8 sheets were not removed from the D15 outline builder.
