import json
import os
import sys

import numpy as np
import trimesh

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import build_vest_solid as B

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "..", ".."))
m = trimesh.load(
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d23/shell/vest-whole-grid-d23.stl"),
    force="mesh",
)
V, F = m.vertices, m.faces
x, y, z = V[:, 0], V[:, 1], V[:, 2]
prof = B.wrap_profile()
xc, rx, rz = B.wrap_section(prof, z)
s = np.clip((x - xc) / np.maximum(rx, 1e-9), -1, 1)
c = np.clip(y / np.maximum(rz, 1e-9), -1, 1)
th = np.arctan2(s, c)
u = ((th + np.pi / 2) % (2 * np.pi)) / (2 * np.pi) * 2 * B.WRAP_ARC_MM
uz = np.column_stack([u, z])
cent = uz[F].mean(axis=1)
gap = ((cent[:, 0] >= 398) & (cent[:, 0] <= 614) & (cent[:, 1] >= 273) & (cent[:, 1] <= 498)).sum()
ctrl = ((cent[:, 0] >= 100) & (cent[:, 0] <= 200) & (cent[:, 1] >= 200) & (cent[:, 1] <= 300)).sum()
# largest triangle (u,z) area
a = uz[F[:, 0]]
b = uz[F[:, 1]]
c2 = uz[F[:, 2]]
area = 0.5 * np.abs((b[:, 0] - a[:, 0]) * (c2[:, 1] - a[:, 1]) - (b[:, 1] - a[:, 1]) * (c2[:, 0] - a[:, 0]))
outside = ((cent[:, 0] < 0) | (cent[:, 0] > 980) | (cent[:, 1] < 0) | (cent[:, 1] > 568)).sum()
res = {
    "gap_triangles": int(gap),
    "control_triangles": int(ctrl),
    "largest_triangle_uz_area_mm2": float(area.max()),
    "centroids_outside_0_980_0_568": int(outside),
    "total_triangles": int(len(F)),
}
print(json.dumps(res, indent=2))
out = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d26")
os.makedirs(out, exist_ok=True)
with open(os.path.join(out, "triangle-counts-d26.json"), "w") as fh:
    json.dump(res, fh, indent=2)
