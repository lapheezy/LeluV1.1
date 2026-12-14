"""Render a GLB to PNG on the CPU, and measure the mesh.

No GPU and no OpenGL are used: the triangles go through a numpy z-buffer and
Pillow, the same approach as docs/missions/h1-58/models/lelu_render.py. This is
the inspection camera for the benchmark: every picture in shots/ comes from this
script, so a picture is always of the file that is on disk.

    python render_glb.py model.glb shots/name --views front,side,three-quarter,back
    python render_glb.py model.glb --stats-only
"""

import argparse
import json
import math
import os

import numpy as np
import trimesh
from PIL import Image


def load(path):
    scene = trimesh.load(path, force="scene")
    geoms = []
    for name, geom in scene.geometry.items():
        mesh = geom.copy()
        mesh.apply_transform(scene.graph.get(name)[0])
        geoms.append((name, mesh))
    if not geoms:
        raise SystemExit("no geometry in " + path)
    return geoms


def stats(path):
    geoms = load(path)
    all_verts, all_faces, offset = 0, 0, 0
    faces_list, verts_list = [], []
    for _, m in geoms:
        verts_list.append(np.asarray(m.vertices))
        faces_list.append(np.asarray(m.faces) + offset)
        offset += len(m.vertices)
    V = np.vstack(verts_list)
    F = np.vstack(faces_list)
    merged = trimesh.Trimesh(vertices=V, faces=F, process=False)
    bbox = merged.bounds
    # boundary edges = edges used by exactly one triangle: the open rims
    edges = np.sort(merged.edges, axis=1)
    uniq, counts = np.unique(edges, axis=0, return_counts=True)
    boundary = int((counts == 1).sum())
    bodies = len(merged.split(only_watertight=False))
    return {
        "file": path,
        "bytes": os.path.getsize(path),
        "parts_in_scene": len(geoms),
        "part_names": [n for n, _ in geoms][:40],
        "vertices": int(len(merged.vertices)),
        "triangles": int(len(merged.faces)),
        "materials": sorted({str(getattr(m.visual, "material", ""))[:40] for _, m in geoms}),
        "vertex_colors": any(getattr(m.visual, "vertex_colors", None) is not None for _, m in geoms),
        "watertight": bool(merged.is_watertight),
        "winding_consistent": bool(merged.is_winding_consistent),
        "boundary_edges": boundary,
        "components": bodies,
        "bbox_mm": [round(float(x), 2) for x in (bbox[1] - bbox[0])],
        "volume_mm3": round(float(abs(merged.volume)), 1),
        "euler_number": int(merged.euler_number),
    }


def look(eye, target, up=(0, 1, 0)):
    eye = np.asarray(eye, float)
    target = np.asarray(target, float)
    f = target - eye
    f /= np.linalg.norm(f)
    r = np.cross(f, up)
    r /= np.linalg.norm(r) + 1e-12
    u = np.cross(r, f)
    M = np.eye(4)
    M[0, :3], M[1, :3], M[2, :3] = r, u, -f
    M[:3, 3] = -M[:3, :3] @ eye
    return M


def render(path, out_png, view, size=(900, 1100), fov=32.0):
    geoms = load(path)
    verts, faces, cols = [], [], []
    offset = 0
    for _, m in geoms:
        V = np.asarray(m.vertices, float)
        F = np.asarray(m.faces)
        verts.append(V)
        faces.append(F + offset)
        n = len(F)
        if getattr(m.visual, "vertex_colors", None) is not None:
            vc = np.asarray(m.visual.vertex_colors)[:, :3].astype(float) / 255.0
            cols.append(vc[F].mean(1))
        else:
            mat = getattr(m.visual, "material", None)
            base = np.array([0.72, 0.72, 0.75])
            try:
                bc = np.asarray(mat.baseColorFactor)[:3]
                if bc.max() <= 1.0:
                    base = bc
            except Exception:
                pass
            cols.append(np.tile(base, (n, 1)))
        offset += len(V)
    V = np.vstack(verts)
    F = np.vstack(faces)
    C = np.vstack(cols)

    lo, hi = V.min(0), V.max(0)
    centre = (lo + hi) / 2
    radius = float(np.linalg.norm(hi - lo) / 2) + 1e-6
    az = {"front": 0, "rear": 180, "back": 180, "side": 90, "left": 90,
          "right": -90, "three-quarter": 35}[view]
    el = {"front": 0, "rear": 5, "back": 5, "side": 0, "left": 0,
          "right": 0, "three-quarter": 12}[view]
    a, e = math.radians(az), math.radians(el)
    dist = radius * 2.9
    eye = centre + dist * np.array([math.sin(a) * math.cos(e), math.sin(e),
                                    math.cos(a) * math.cos(e)])
    M = look(eye, centre)
    Vh = np.hstack([V, np.ones((len(V), 1))]) @ M.T
    depth = -Vh[:, 2]
    focal = (size[1] / 2) / math.tan(math.radians(fov) / 2)
    x = size[0] / 2 + focal * Vh[:, 0] / np.maximum(depth, 1e-6)
    y = size[1] / 2 - focal * Vh[:, 1] / np.maximum(depth, 1e-6)

    # face normals in camera space, for a three-light studio look
    P3 = Vh[:, :3]
    n = np.cross(P3[F[:, 1]] - P3[F[:, 0]], P3[F[:, 2]] - P3[F[:, 0]])
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    flip = n[:, 2] > 0
    n[flip] *= -1
    lights = [np.array([-0.45, 0.55, -0.70]), np.array([0.60, 0.35, -0.55]),
              np.array([0.0, -0.30, -0.95])]
    strength = [1.00, 0.55, 0.25]
    shade = np.full(len(F), 0.16)
    for L, s in zip(lights, strength):
        L = L / np.linalg.norm(L)
        shade += s * np.clip(-(n @ L), 0.0, 1.0)
    rim = np.clip(1.0 - np.abs(n[:, 2]), 0, 1) ** 2 * 0.22
    shade = np.clip(shade + rim, 0, 1.6)
    colour = np.clip(C * 1.20 * shade[:, None], 0, 1)

    img = np.ones((size[1], size[0], 3), float) * 0.82
    zbuf = np.full((size[1], size[0]), np.inf)
    order = np.argsort(-depth[F].mean(1))
    for fi in order:
        f = F[fi]
        px, py, pz = x[f], y[f], depth[f]
        if pz.min() <= 0:
            continue
        x0, x1 = int(max(0, np.floor(px.min()))), int(min(size[0] - 1, np.ceil(px.max())))
        y0, y1 = int(max(0, np.floor(py.min()))), int(min(size[1] - 1, np.ceil(py.max())))
        if x1 < x0 or y1 < y0:
            continue
        xs = np.arange(x0, x1 + 1) + 0.5
        ys = np.arange(y0, y1 + 1) + 0.5
        gx, gy = np.meshgrid(xs, ys)
        d = (py[1] - py[2]) * (px[0] - px[2]) + (px[2] - px[1]) * (py[0] - py[2])
        if abs(d) < 1e-12:
            continue
        w0 = ((py[1] - py[2]) * (gx - px[2]) + (px[2] - px[1]) * (gy - py[2])) / d
        w1 = ((py[2] - py[0]) * (gx - px[2]) + (px[0] - px[2]) * (gy - py[2])) / d
        w2 = 1 - w0 - w1
        inside = (w0 >= -0.001) & (w1 >= -0.001) & (w2 >= -0.001)
        if not inside.any():
            continue
        z = w0 * pz[0] + w1 * pz[1] + w2 * pz[2]
        sub = zbuf[y0:y1 + 1, x0:x1 + 1]
        closer = inside & (z < sub)
        if not closer.any():
            continue
        sub[closer] = z[closer]
        tile = img[y0:y1 + 1, x0:x1 + 1]
        tile[closer] = colour[fi]
    os.makedirs(os.path.dirname(out_png) or ".", exist_ok=True)
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(out_png)
    print("wrote", out_png)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("glb")
    ap.add_argument("out", nargs="?", default=None)
    ap.add_argument("--views", default="front,side,three-quarter,back")
    ap.add_argument("--stats-only", action="store_true")
    args = ap.parse_args()
    info = stats(args.glb)
    print(json.dumps(info, indent=1))
    if not args.stats_only:
        base = args.out or os.path.join("shots", os.path.basename(args.glb).replace(".glb", ""))
        for view in args.views.split(","):
            render(args.glb, f"{base}-{view}.png", view)


if __name__ == "__main__":
    main()
