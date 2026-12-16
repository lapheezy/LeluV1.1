import json, os, sys
import numpy as np
import trimesh
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d25")
PICS = os.path.join(OUT, "pics"); os.makedirs(PICS, exist_ok=True)

def render(mesh, path, view="front", crop=None, px=1.0, size=(900, 1000)):
    V = mesh.vertices; F = mesh.faces; N = mesh.face_normals
    if view == "front":
        X = V[:, 0]; Y = V[:, 2]; depth = -V[:, 1]
    elif view == "back":
        X = -V[:, 0]; Y = V[:, 2]; depth = V[:, 1]
    else:
        X = (V[:, 0] * 0.75 + V[:, 1] * 0.65); Y = V[:, 2]; depth = V[:, 0] * 0.65 - V[:, 1] * 0.75
    if crop is None:
        x0, x1 = float(X.min()) - 10, float(X.max()) + 10
        y0, y1 = float(Y.min()) - 10, float(Y.max()) + 10
    else:
        x0, x1, y0, y1 = crop
    w = max(200, min(2600, int((x1 - x0) * px)))
    h = max(200, min(2600, int((y1 - y0) * px)))
    img = Image.new("RGB", (w, h), (245, 245, 248)); dr = ImageDraw.Draw(img)
    order = np.argsort(depth[F].mean(axis=1))
    for fi in order:
        f = F[fi]
        pts = [((X[k] - x0) * px, h - (Y[k] - y0) * px) for k in f]
        n = N[fi]
        shade = int(145 + 80 * abs(float(np.dot(n, [0.3, -0.8, 0.5]))))
        shade = max(60, min(235, shade))
        dr.polygon(pts, fill=(shade, shade, max(60, shade - 10)))
    # scale bar 20 mm
    bx, by = 16, h - 20
    dr.line([(bx, by), (bx + 20 * px, by)], fill=(20, 20, 20), width=3)
    dr.text((bx, by - 14), "20 mm", fill=(20, 20, 20))
    img.save(path)

shell = trimesh.load(os.path.join(OUT, "assembly", "vest-assembly-d25.stl"), force="mesh")
beads = trimesh.load(os.path.join(OUT, "beads", "bead-set-d25.stl"), force="mesh")
render(beads, os.path.join(PICS, "step8d25-beads-4px.png"), "front", px=4.0)
render(shell, os.path.join(PICS, "step8d25-assembly-front.png"), "front", px=1.5)
render(shell, os.path.join(PICS, "step8d25-assembly-back.png"), "back", px=1.5)
render(shell, os.path.join(PICS, "step8d25-assembly-3q.png"), "3q", px=1.5)
loops = json.load(open(os.path.join(OUT, "loops", "loops-d25.json")))["loops"]
l2 = next(l for l in loops if l["name"] == "opening-2")
pts = np.array(l2["pts"])
# map opening 2 loop to x,z via same map used in beads_d25
import build_whole_grid as G, build_vest_solid as B
prof = B.wrap_profile(); at, tt = B._wrap_arc_table()
xyz = G.map_full(pts, prof, at, tt)
cx = (xyz[:, 0].min() + xyz[:, 0].max()) / 2; cz = (xyz[:, 2].min() + xyz[:, 2].max()) / 2
wx = xyz[:, 0].max() - xyz[:, 0].min(); wz = xyz[:, 2].max() - xyz[:, 2].min()
crop = (cx - wx / 2 - 10, cx + wx / 2 + 10, cz - wz / 2 - 10, cz + wz / 2 + 10)
render(shell, os.path.join(PICS, "step8d25-opening-2-closeup.png"), "back", crop=crop, px=4.0)
print("crop_box_mm", [round(float(v), 3) for v in crop], "image", Image.open(os.path.join(PICS, "step8d25-opening-2-closeup.png")).size)
