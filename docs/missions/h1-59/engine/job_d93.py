#!/usr/bin/env python3
"""D93: copper-bezel EEG pendant solid model from the existing pendant spec."""
from __future__ import annotations
import json, os, sys, time, hashlib
import numpy as np
import cv2
import trimesh
from shapely.geometry import Polygon, Point, box as sbox
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
from lelu_geometry import teardrop_loop

OUT = os.path.join(ROOT, "docs", "missions", "h1-59", "evidence", "step8d93-pendant")
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, "leluverse", "assets", "characters", "lelu_character", "references", "accessories-signature-pendant.png")

# Values from src/core/projects/flagship/spec/PendantSpecification.ts
H = 40.0          # dim-proposed-height
W = 25.0          # dim-proposed-width
D = 9.5           # dim-proposed-depth
BEZEL = 1.6       # dim-proposed-bezel
WALL = 1.1        # dim-proposed-wall
BACKPLATE = 1.1   # dim-back-plate
BAIL_W = 8.5      # dim-bail-width
BAIL_BORE = 1.8   # dim-bail-bore
CONTACT_D = 3.0   # dim-contact-dia
SENSOR_SPACING = 7.5  # p4 pendant-spec.json sensorSpacingMm
SENSOR_COUNT = 4      # p4 pendant-spec.json sensorCount
BEZEL_T = 1.2     # bezel proud thickness (design choice, not a spec row)
RECESS_D = 1.4    # display recess depth (design choice, not a spec row)
PAD_PROUD = 0.6   # back pad proud height (design choice, not a spec row)


def sha256(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for b in iter(lambda: f.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def extrude(poly, z0, z1):
    m = trimesh.creation.extrude_polygon(poly, height=z1 - z0)
    m.apply_translation([0, 0, z0])
    return m


def render_scene(bodies, view="front", ppm=8.0, angle=0.0, bg=242):
    all_tri, all_col, all_depth = [], [], []
    for mesh, col in bodies:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        tri = v[f]
        if angle:
            a = np.deg2rad(angle); c, s = np.cos(a), np.sin(a)
            R = np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
            tri = tri @ R.T
        fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        ln = np.linalg.norm(fn, axis=1); ln[ln == 0] = 1; fn = fn / ln[:, None]
        depth = tri[:, :, 1].mean(1)
        light = np.array([0.25, -0.85, 0.45]) if view != "back" else np.array([-0.25, 0.85, 0.45])
        light = light / np.linalg.norm(light)
        shade = np.clip(np.abs(fn @ light), 0, 1)
        base = np.asarray(col, float)
        cols = np.clip(base[None, :] * (0.45 + 0.65 * shade[:, None]), 0, 255).astype(np.uint8)
        all_tri.append(tri); all_col.append(cols); all_depth.append(depth)
    tri = np.concatenate(all_tri); cols = np.concatenate(all_col); depth = np.concatenate(all_depth)
    p = tri[:, :, [0, 2]]
    mn = p.reshape(-1, 2).min(0); mx = p.reshape(-1, 2).max(0)
    Wp = int(round((mx[0] - mn[0]) * ppm)) + 40; Hp = int(round((mx[1] - mn[1]) * ppm)) + 40
    px = (p[:, :, 0] - mn[0]) * ppm + 20; py = (mx[1] - p[:, :, 1]) * ppm + 20
    img = np.full((Hp, Wp, 3), bg, np.uint8)
    order = np.argsort(-depth) if view != "back" else np.argsort(depth)
    for i in order:
        poly = np.array([[px[i, 0], py[i, 0]], [px[i, 1], py[i, 1]], [px[i, 2], py[i, 2]]], np.int32)
        cv2.fillConvexPoly(img, poly, tuple(int(c) for c in cols[i]))
    return img


def component_info(mesh):
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int); n = len(v)
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]])
    g = coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(n, n))
    nc, lab = connected_components(g, directed=False)
    out = []
    for c in range(nc):
        fc = f[lab[f[:, 0]] == c]
        edges = np.sort(np.vstack([fc[:, [0, 1]], fc[:, [1, 2]], fc[:, [2, 0]]]), axis=1)
        uniq, cnt = np.unique(edges, axis=0, return_counts=True)
        tri = v[fc]
        area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
        vol = float(np.einsum("ij,ij->i", tri[:, 0], np.cross(tri[:, 1], tri[:, 2])).sum() / 6.0)
        out.append({"faces": int(len(fc)), "watertight": bool((cnt == 2).all()),
                    "boundary_edges": int((cnt == 1).sum()), "nonmanifold_edges": int((cnt > 2).sum()),
                    "zero_area_triangles": int((area < 1e-12).sum()), "volume": round(vol, 3),
                    "bounds_min": [round(float(x), 3) for x in v[fc].reshape(-1, 3).min(0)],
                    "bounds_max": [round(float(x), 3) for x in v[fc].reshape(-1, 3).max(0)]})
    return out


def main():
    t0 = time.time()
    loop = np.asarray(teardrop_loop(), float)
    outline = Polygon(loop).buffer(0)
    # normalise to exact 25 x 40 mm envelope
    minx, miny, maxx, maxy = outline.bounds
    sx = W / (maxx - minx); sy = H / (maxy - miny)
    outline = Polygon(np.column_stack([(loop[:, 0] - minx) * sx, (loop[:, 1] - miny) * sy])).buffer(0).simplify(0.01)
    print("outline bounds", [round(x, 2) for x in outline.bounds], flush=True)
    zf, zb = D / 2, -D / 2
    # body blank
    body = extrude(outline, zb, zf)
    # front display recess: inset by bezel width, above band line
    win = outline.buffer(-BEZEL)
    band_y = 16.8  # dim-window-height 23.1 less top 39.9 -> band line
    win = win.intersection(sbox(-W, band_y, W, H + 1))
    recess = extrude(win, zf - RECESS_D, zf + 0.5)
    body = trimesh.boolean.difference([body, recess], engine="manifold")
    # bail: flat strap loop at top with real through bore along Z
    bail_outer = sbox(-BAIL_W / 2, H - 1.0, BAIL_W / 2, H + 5.0).buffer(1.2).buffer(-1.2)
    bail = extrude(bail_outer, -1.2, 1.2)
    bore = trimesh.creation.cylinder(radius=BAIL_BORE / 2, height=6.0, sections=48)
    bore.apply_translation([0, H + 2.0, 0])
    bail = trimesh.boolean.difference([bail, bore], engine="manifold")
    body = trimesh.boolean.union([body, bail], engine="manifold")
    # back sensor pads: 4 gold pucks, 3 mm dia, 7.5 mm spacing, proud of back face
    pads = []
    xs = [-SENSOR_SPACING / 2, SENSOR_SPACING / 2]
    ys = [14.0, 14.0 + SENSOR_SPACING]
    for x in xs:
        for y in ys:
            c = trimesh.creation.cylinder(radius=CONTACT_D / 2, height=PAD_PROUD + 0.4, sections=48)
            c.apply_translation([x, y, zb - PAD_PROUD + (PAD_PROUD + 0.4) / 2 - 0.4])
            pads.append(c)
    body = trimesh.boolean.union([body] + pads, engine="manifold")
    # copper bezel: separate closed ring around front rim, width 1.6 mm
    bezel_poly = outline.difference(outline.buffer(-BEZEL))
    bezel = extrude(bezel_poly, zf, zf + BEZEL_T)
    print("built body faces", len(body.faces), "bezel faces", len(bezel.faces), flush=True)
    # save assembly
    asm = trimesh.util.concatenate([body, bezel])
    stl = os.path.join(OUT, "pendant-copper-bezel-d93.stl")
    asm.export(stl)
    chk = trimesh.load(stl, force="mesh", process=True)
    comps = component_info(chk)
    print("components", len(comps), flush=True)
    for c in comps:
        print("  comp", c["faces"], "wt", c["watertight"], "bnd", c["boundary_edges"], "nm", c["nonmanifold_edges"], "zero", c["zero_area_triangles"], "vol", c["volume"], flush=True)
    # bezel gap to body at interface (bezel bottom vertices)
    bv = np.asarray(bezel.vertices, float)
    bottom = bv[bv[:, 2] <= zf + 1e-4]
    cp, dist, tid = trimesh.proximity.closest_point(body, bottom)
    gap_min, gap_max = float(dist.min()), float(dist.max())
    # bail bore through-hole: ray along Z through bore centre must miss
    ri = trimesh.ray.ray_triangle.RayMeshIntersector(body)
    loc, idx, _ = ri.intersects_location([[0, H + 2.0, -10.0]], [[0, 0, 1]], multiple_hits=False)
    bore_clear = len(loc) == 0
    print("bezel gap", round(gap_min, 4), round(gap_max, 4), "bore_clear", bore_clear, flush=True)
    bmin = np.asarray(asm.bounds[0], float); bmax = np.asarray(asm.bounds[1], float)
    bbox = [round(float(x), 3) for x in (bmax - bmin)]
    print("bbox", bbox, flush=True)
    # pictures
    copper = (184, 115, 51); bezel_col = (214, 128, 52); gold = (212, 175, 55)
    # split pads from body for colour: render body copper, bezel copper, pads gold
    bodies = [(body, copper), (bezel, bezel_col)]
    # add pad cylinders as gold overlay (same geometry, visible on back)
    for x in xs:
        for y in ys:
            c = trimesh.creation.cylinder(radius=CONTACT_D / 2, height=PAD_PROUD, sections=48)
            c.apply_translation([x, y, zb - PAD_PROUD / 2])
            bodies.append((c, gold))
    pics = {}
    for name, view, ang in [("front", "front", 0.0), ("back", "back", 0.0), ("side", "front", 90.0)]:
        img = render_scene(bodies, view=view, ppm=8.0, angle=ang, bg=242)
        p = os.path.join(OUT, f"D93-pendant-{name}.png"); cv2.imwrite(p, img); pics[name] = p
    # front beside reference at same height
    front = render_scene(bodies, view="front", ppm=8.0, angle=0.0, bg=242)
    ref = cv2.imread(REF)
    if ref is not None:
        h = front.shape[0]
        rw = int(round(ref.shape[1] * h / ref.shape[0]))
        refr = cv2.resize(ref, (rw, h))
        canvas = np.full((h, front.shape[1] + rw + 20, 3), 242, np.uint8)
        canvas[:, :front.shape[1]] = front
        canvas[:, front.shape[1] + 20:] = refr
    else:
        canvas = front
    p = os.path.join(OUT, "D93-pendant-front-vs-reference.png"); cv2.imwrite(p, canvas); pics["front_vs_reference"] = p
    rep = {
        "job": "D93 copper-bezel EEG pendant solid model",
        "spec_source": "src/core/projects/flagship/spec/PendantSpecification.ts",
        "params_source": "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-spec.json",
        "values": {"height_mm": H, "width_mm": W, "depth_mm": D, "bezel_width_mm": BEZEL, "wall_mm": WALL,
                   "back_plate_mm": BACKPLATE, "bail_width_mm": BAIL_W, "bail_bore_mm": BAIL_BORE,
                   "contact_dia_mm": CONTACT_D, "sensor_spacing_mm": SENSOR_SPACING, "sensor_count": SENSOR_COUNT,
                   "bezel_thickness_mm": BEZEL_T, "recess_depth_mm": RECESS_D, "pad_proud_mm": PAD_PROUD},
        "stl": os.path.relpath(stl, ROOT), "stl_sha256": sha256(stl), "stl_bytes": os.path.getsize(stl),
        "components": comps, "bodies": len(comps),
        "bezel_gap_min_mm": round(gap_min, 4), "bezel_gap_max_mm": round(gap_max, 4),
        "bail_bore_through_hole": bool(bore_clear), "overall_bbox_mm": bbox,
        "bezel_width_mm": BEZEL, "pictures": {k: os.path.relpath(v, ROOT) for k, v in pics.items()},
        "seconds": round(time.time() - t0, 2),
    }
    json.dump(rep, open(os.path.join(OUT, "job-d93-report.json"), "w"), indent=1)
    print("DONE seconds", rep["seconds"], flush=True)


if __name__ == "__main__":
    main()
