# Validation report — h1-58-vest

Generated 2026-12-15T19:33:46.619+00:00 after 2 operations and 2 revisions.

## Revisions

| Revision | Verdict | Operation | State hash | Time (UTC) |
| --- | --- | --- | --- | --- |
| 1 | FAIL | mesh.inspect | `0a8d7a40a19d` | 2026-12-15T19:31:58 |
| 2 | FAIL | mesh.defects | `d87419fc126f` | 2026-12-15T19:33:46 |

## Recent operations

| Operation | Verdict | Checks failed | Reasons |
| --- | --- | --- | --- |
| mesh.inspect | FAIL | mesh.watertight, mesh.manifold, mesh.single_component, mesh.no_boundary_edges | mesh.watertight; mesh.manifold; mesh.single_component; mesh.no_boundary_edges |
| mesh.defects | FAIL | mesh.watertight, mesh.manifold, mesh.single_component, mesh.no_boundary_edges | mesh.watertight; mesh.manifold; mesh.single_component; mesh.no_boundary_edges |

## Pictures

- `validation/20261215T193135-mesh-inspect-8eb655/front.png` (mesh.inspect, FAIL)
- `validation/20261215T193135-mesh-inspect-8eb655/3q.png` (mesh.inspect, FAIL)
- `validation/20261215T193135-mesh-inspect-8eb655/diff-vs-previous.png` (mesh.inspect, FAIL)
- `validation/20261215T193323-mesh-defects-e1e3d2/output.png` (mesh.defects, FAIL)
- `validation/20261215T193323-mesh-defects-e1e3d2/front.png` (mesh.defects, FAIL)
- `validation/20261215T193323-mesh-defects-e1e3d2/3q.png` (mesh.defects, FAIL)
- `validation/20261215T193323-mesh-defects-e1e3d2/diff-vs-previous.png` (mesh.defects, FAIL)

## Key numbers (latest operation)

- `source.bytes`: 11138488
- `limits.max_components`: 1
- `limits.max_boundary_edges`: 0
- `limits.max_nonmanifold_edges`: 0
- `limits.max_self_intersections`: 0
- `limits.max_zero_area_triangles`: 0
- `limits.min_wall_mm`: 0.5
- `limits.min_hole_mm`: 1.0
- `limits.max_edge_ragged_mm`: 1.0
- `limits.max_edge_reversals`: 3
- `limits.min_feature_mm`: 0.5
- `health.vertices`: 388780
- `health.triangles`: 140918
- `health.volume_mm3`: 1829555.375707
- `health.area_mm2`: 566276.114001
- `health.watertight`: False
- `health.winding_consistent`: True
- `health.is_volume`: False
- `health.euler_number`: 125766
- `health.component_count`: 125766
