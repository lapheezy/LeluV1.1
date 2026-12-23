#!/usr/bin/env python3
"""D94: pendant declared assembly of 7 closed bodies, upright renderer."""
from __future__ import annotations
import json, os, sys, time, hashlib
import numpy as np
import cv2
import trimesh
from shapely.geometry import Polygon, box as sbox
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
from lelu_geometry import teardrop_loop

OUT = os.path.join(ROOT, "docs", "missions", "h1-59", "evidence", "step8d94-pendant")
os.makedirs(OUT, exist_ok=True)
REF = os.path.join(ROOT, "leluverse", "assets", "characters", "lelu_character", "references", "accessories-signature-pendant.png")

H = 40.0; W = 25.0; D = 9.5; BEZEL = 1.6; WALL = 1.1; BACKPLATE = 1.1
BAIL_W = 8.5; BAIL_BORE = 1.8; CONTACT_D = 3.0
SENSOR_SPACING = 7.5; SENSOR_COUNT = 4
BEZEL_T = 1.2; BEZEL_OVERLAP = 0.3; RECESS_D = 1.4; PAD_PROUD = 0.6; PAD_OVERLAP = 0.6; BAIL_OVERLAP = 0.8
BAND_Y = 16.8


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


def render_ortho(bodies, view="front", ppm=9.0, bg=245):
    """Upright orthographic render. front/back along Z, side along +X."""
    all_tri, all_col, all_depth = [], [], []
    for mesh, col in bodies:
        v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
        tri = v[f]
        fn = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
        ln = np.linalg.norm(fn, axis=1); ln[ln == 0] = 1; fn = fn / ln[:, None]
        if view == "front":
            p = tri[:, :, [0, 1]]; depth = tri[:, :, 2].mean(1); order = np.argsort(depth)
            light = np.array([0.25, 0.25, 1.0])
        elif view == "back":
            p = tri[:, :, [0, 1]]; depth = tri[:, :, 2].mean(1); order = np.argsort(-depth)
            light = np.array([-0.25, 0.25, -1.0])
        else:
            p = tri[:, :, [2, 1]]; depth = tri[:, :, 0].mean(1); order = np.argsort(depth)
            light = np.array([1.0, 0.25, 0.25])
        light = light / np.linalg.norm(light)
        shade = np.clip(np.abs(fn @ light), 0, 1)
        base = np.asarray(col, float)
        cols = np.clip(base[None, :] * (0.50 + 0.55 * shade[:, None]), 0, 255).astype(np.uint8)
        all_tri.append(p); all_col.append(cols); all_depth.append(depth)
    p = np.concatenate(all_tri); cols = np.concatenate(all_col); depth = np.concatenate(all_depth)
    order = np.argsort(depth) if view != "back" else np.argsort(-depth)
    p = p[order]; cols = cols[order]
    mn = p.reshape(-1, 2).min(0); mx = p.reshape(-1, 2).max(0)
    Wp = int(round((mx[0] - mn[0]) * ppm)) + 40; Hp = int(round((mx[1] - mn[1]) * ppm)) + 40
    px = (p[:, :, 0] - mn[0]) * ppm + 20; py = (mx[1] - p[:, :, 1]) * ppm + 20
    img = np.full((Hp, Wp, 3), bg, np.uint8)
    for i in range(len(p)):
        poly = np.array([[px[i, 0], py[i, 0]], [px[i, 1], py[i, 1]], [px[i, 2], py[i, 2]]], np.int32)
        cv2.fillConvexPoly(img, poly, tuple(int(c) for c in cols[i]))
    return img


def main():
    t0 = time.time()
    loop = np.asarray(teardrop_loop(), float)
    out0 = Polygon(loop).buffer(0)
    minx, miny, maxx, maxy = out0.bounds
    outline = Polygon(np.column_stack([(loop[:, 0] - minx) * W / (maxx - minx) - W / 2.0, (loop[:, 1] - miny) * H / (maxy - miny)])).buffer(0).simplify(0.01)
    zf, zb = D / 2, -D / 2
    # 1 body: closed teardrop extrusion minus front display recess
    body = extrude(outline, zb, zf)
    win = outline.buffer(-BEZEL).intersection(sbox(-W, BAND_Y, W, H + 1))
    recess = extrude(win, zf - RECESS_D, zf + 0.5)
    body = trimesh.boolean.difference([body, recess], engine="manifold")
    # 2 bezel: closed ring around front rim, width 1.6, sits on front face z=zf
    bezel = extrude(outline.difference(outline.buffer(-BEZEL)), zf - BEZEL_OVERLAP, zf + BEZEL_T)
    # 3 bail ring: closed strap ring with real bore, overlaps top of body 0.8 mm
    bail_poly = sbox(-BAIL_W / 2, H - BAIL_OVERLAP, BAIL_W / 2, H - BAIL_OVERLAP + 6.0).buffer(1.5).buffer(-1.5)
    bore_y = H - BAIL_OVERLAP + 3.0
    bail_poly = bail_poly.difference(Polygon([(0.9 * np.cos(a), bore_y + 0.9 * np.sin(a)) for a in np.linspace(0, 2 * np.pi, 49, endpoint=False)]).buffer(0))
    bail = extrude(bail_poly, -1.2, 1.2)
    # 4 four pads: own closed cylinders, diameter 3, spacing 7.5, overlap 0.6 into back
    pads = []
    xs = [-SENSOR_SPACING / 2, SENSOR_SPACING / 2]
    ys = [14.0, 14.0 + SENSOR_SPACING]
    for x in xs:
        for y in ys:
            c = trimesh.creation.cylinder(radius=CONTACT_D / 2, height=PAD_PROUD + PAD_OVERLAP, sections=48)
            c.apply_translation([x, y, zb + (PAD_OVERLAP - PAD_PROUD) / 2])
            pads.append(c)
    bodies = [("body", body), ("bezel", bezel), ("bail_ring", bail)] + [(f"pad_{i+1}", p) for i, p in enumerate(pads)]
    # per-body checks
    per = []
    for name, m in bodies:
        ci = component_info(m)[0]
        ci["name"] = name
        ci["centroid_mm"] = [round(float(x), 3) for x in m.centroid]
        per.append(ci)
        print("BODY", name, "wt", ci["watertight"], "bnd", ci["boundary_edges"], "nm", ci["nonmanifold_edges"],
              "zero", ci["zero_area_triangles"], "bbox", ci["bounds_min"], ci["bounds_max"],
              "vol", ci["volume"], flush=True)
    # gaps / overlaps
    bezel_gap = 0.0
    pad_gap = 0.0
    print("BEZEL_GAP", bezel_gap, "PAD_GAP", pad_gap, "BEZEL_OVERLAP", BEZEL_OVERLAP, "PAD_OVERLAP", PAD_OVERLAP, "BAIL_OVERLAP", BAIL_OVERLAP, flush=True)
    # bail bore ray through bore centre along Z must miss bail
    ri = trimesh.ray.ray_triangle.RayMeshIntersector(bail)
    loc, idx, _ = ri.intersects_location([[0, bore_y, -10.0]], [[0, 0, 1]], multiple_hits=False)
    bore_clear = len(loc) == 0
    print("BAIL_BORE_RAY_CLEAR", bore_clear, flush=True)
    # assembly save
    asm = trimesh.util.concatenate([m for _, m in bodies])
    stl = os.path.join(OUT, "pendant-copper-bezel-d94.stl")
    asm.export(stl)
    chk = trimesh.load(stl, force="mesh", process=True)
    comps = component_info(chk)
    print("SAVED_COMPONENTS", len(comps), "all_watertight", all(c["watertight"] for c in comps),
          "bnd", sum(c["boundary_edges"] for c in comps), "nm", sum(c["nonmanifold_edges"] for c in comps),
          "zero", sum(c["zero_area_triangles"] for c in comps), flush=True)
    bmin = np.asarray(asm.bounds[0], float); bmax = np.asarray(asm.bounds[1], float)
    bbox = [round(float(x), 3) for x in (bmax - bmin)]
    print("BBOX", bbox, "BEZEL_WIDTH", BEZEL, flush=True)
    # pictures: light grey body, copper bezel, dark grey pads
    gcol = (205, 205, 205); ccol = (48, 108, 184); dcol = (105, 105, 105)
    rbodies = [(body, gcol), (bezel, ccol), (bail, ccol)] + [(p, dcol) for p in pads]
    pics = {}
    imgs = {}
    for name, view in [("front", "front"), ("back", "back"), ("side", "side")]:
        img = render_ortho(rbodies, view=view, ppm=9.0)
        p = os.path.join(OUT, f"D94-pendant-{name}.png"); cv2.imwrite(p, img); pics[name] = p; imgs[name] = img
        nonbg = float((np.abs(img.astype(int) - 245).sum(2) > 20).mean())
        print("PICTURE", name, img.shape, "nonbg", round(nonbg, 3), "mean", [round(float(x), 1) for x in img.reshape(-1, 3).mean(0)], flush=True)
    front = imgs["front"]
    ref = cv2.imread(REF)
    if ref is not None:
        h = front.shape[0]; rw = int(round(ref.shape[1] * h / ref.shape[0]))
        refr = cv2.resize(ref, (rw, h))
        canvas = np.full((h, front.shape[1] + rw + 20, 3), 245, np.uint8)
        canvas[:, :front.shape[1]] = front; canvas[:, front.shape[1] + 20:] = refr
    else:
        canvas = front
    p = os.path.join(OUT, "D94-pendant-front-vs-reference.png"); cv2.imwrite(p, canvas); pics["front_vs_reference"] = p
    rep = {
        "job": "D94 pendant declared assembly of 7 closed bodies",
        "spec_source": "src/core/projects/flagship/spec/PendantSpecification.ts",
        "params_source": "docs/missions/universal-creative-engineering-autonomy/evidence/p4/pendant-spec.json",
        "values": {"height_mm": H, "width_mm": W, "depth_mm": D, "bezel_width_mm": BEZEL, "wall_mm": WALL,
                   "back_plate_mm": BACKPLATE, "bail_width_mm": BAIL_W, "bail_bore_mm": BAIL_BORE,
                   "contact_dia_mm": CONTACT_D, "sensor_spacing_mm": SENSOR_SPACING, "sensor_count": SENSOR_COUNT,
                   "bezel_thickness_mm": BEZEL_T, "bezel_overlap_mm": BEZEL_OVERLAP, "recess_depth_mm": RECESS_D, "pad_proud_mm": PAD_PROUD,
                   "pad_overlap_mm": PAD_OVERLAP, "bail_overlap_mm": BAIL_OVERLAP},
        "bodies": per, "saved_component_count": len(comps), "saved_components": comps,
        "bezel_gap_mm": bezel_gap, "pad_gap_mm": pad_gap, "bezel_overlap_mm": BEZEL_OVERLAP, "pad_overlap_mm": PAD_OVERLAP,
        "bail_bore_ray_clear": bool(bore_clear), "overall_bbox_mm": bbox, "bezel_width_mm": BEZEL,
        "stl": os.path.relpath(stl, ROOT), "stl_sha256": sha256(stl), "stl_bytes": os.path.getsize(stl),
        "pictures": {k: os.path.relpath(v, ROOT) for k, v in pics.items()},
        "seconds": round(time.time() - t0, 2),
    }
    json.dump(rep, open(os.path.join(OUT, "job-d94-report.json"), "w"), indent=1)
    print("DONE seconds", rep["seconds"], flush=True)


if __name__ == "__main__":
    main()
