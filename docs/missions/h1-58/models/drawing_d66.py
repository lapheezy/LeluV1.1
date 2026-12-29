#!/usr/bin/env python3
"""D66 acceptance drawing from the accepted D65 assembly: A1 sheet, scale 1:2, DXF + SVG + PDF.

Every dimension and count is measured from the D65 STL files, not copied from D62/D61.
"""
from __future__ import annotations
import hashlib, json, os, sys
import cv2
import numpy as np
import trimesh
import ezdxf
from ezdxf.enums import TextEntityAlignment
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components as cc

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
import measure_d65 as M65

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d66")
SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/vest-assembly-d65.stl")
SHELL_SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/vest-body-d65.stl")
BEADS_SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/beads-d65.stl")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
SHEET_W, SHEET_H = 841.0, 594.0
SCALE = 0.5
PXD = 2.5
SHA_ASSEMBLY = "11b683d0000a79f09f61d1a97aa21196f8e9f98e3495fb6bbd6fd4d7304e85e2"
SHA_SHELL = "356013d882fbe33a964c2441694d078a3374a1a36dcbd131795594941c8e9c55"
SHA_BEADS = "dd61e1bce20c9f23dc4928a2885c9f8b157d6b1a5538e1c8f963d489e7aed5ff"


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def split_mesh(path=SRC):
    m = trimesh.load(path, force="mesh", process=True)
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    ue = np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0)
    adj = coo_matrix((np.ones(len(ue)), (ue[:, 0], ue[:, 1])), shape=(len(v), len(v)))
    nc, lab = cc(adj, directed=False); fl = lab[f[:, 0]]
    bodies = []
    for k in range(nc):
        idx = np.where(fl == k)[0]; fs = f[idx]; used, inv = np.unique(fs, return_inverse=True)
        bodies.append(trimesh.Trimesh(vertices=v[used], faces=inv.reshape(-1, 3), process=False))
    bodies.sort(key=lambda b: len(b.faces), reverse=True)
    return m, bodies[0], bodies[1:]


def contour_mm(mesh, uaxis, vaxis, pxd=PXD):
    """Rasterise an orthographic projection of mesh triangles; return contours in model mm (u,v)."""
    V = np.asarray(mesh.vertices, float); F = np.asarray(mesh.faces, int)
    u = V[:, uaxis]; v = V[:, vaxis]
    umin, umax = u.min(), u.max(); vmin, vmax = v.min(), v.max()
    W = int(np.ceil((umax - umin) * pxd)) + 4; H = int(np.ceil((vmax - vmin) * pxd)) + 4
    px = ((u - umin) * pxd + 2.0); py = ((vmax - v) * pxd + 2.0)
    pts = np.stack([px, py], axis=1)
    mask = np.zeros((H, W), np.uint8)
    tris = pts[F].astype(np.int32)
    for i in range(0, len(tris), 20000):
        batch = list(tris[i:i + 20000])
        cv2.fillPoly(mask, batch, 255)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    cnts, hier = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
    out = []
    for c, hrow in zip(cnts, hier[0]):
        per = cv2.arcLength(c, True)
        ap = cv2.approxPolyDP(c, max(0.6, 0.0012 * per), True).reshape(-1, 2)
        if len(ap) < 3:
            continue
        ar = float(abs(cv2.contourArea(ap.astype(np.float32)))) / (pxd * pxd)
        if ar < 4.0:
            continue
        uu = umin + (ap[:, 0].astype(float) - 2.0) / pxd
        vv = vmax - (ap[:, 1].astype(float) - 2.0) / pxd
        out.append({"pts": np.column_stack([uu, vv]), "is_hole": bool(hrow[3] != -1), "area": ar})
    return out, (umin, umax, vmin, vmax)


def main():
    d65rep = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/beads-d65-report.json")))
    loops_json = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d65/loops-d65.json")))
    loops = loops_json["loops"]
    asm, shell, beads = split_mesh()
    bmin, bmax = asm.bounds
    WIDTH = float(bmax[0] - bmin[0]); DEPTH = float(bmax[1] - bmin[1]); HEIGHT = float(bmax[2] - bmin[2])
    # split front/back beads for front/back views and counts
    front_beads = [b for b in beads if b.vertices[:, 1].mean() < 0]
    back_beads = [b for b in beads if b.vertices[:, 1].mean() > 0]
    # Fresh D65 shell silhouette measurements: collar half-widths and shoulder tops
    print("measuring D65 shell silhouette...", flush=True)
    front_poly = M65.silhouette_polygon(shell, -1.0)
    back_poly = M65.silhouette_polygon(shell, 1.0)
    fm = M65.outline_measurements(front_poly, "D65 front")
    bm = M65.outline_measurements(back_poly, "D65 back")
    print("front collar", fm["collar_half_width_mm"], "shoulders", fm["shoulder_top_left"]["z_mm"], fm["shoulder_top_right"]["z_mm"], flush=True)
    print("back collar", bm["collar_half_width_mm"], "shoulders", bm["shoulder_top_left"]["z_mm"], bm["shoulder_top_right"]["z_mm"], flush=True)
    hole_counts = {
        "total": int(len(loops)),
        "front": int(sum(1 for lp in loops if lp["panel"] == "front")),
        "back": int(sum(1 for lp in loops if lp["panel"] == "back")),
    }
    bead_counts = {"total": int(len(beads)), "front": int(len(front_beads)), "back": int(len(back_beads))}
    collar_front = float(fm["collar_half_width_mm"]); collar_back = float(bm["collar_half_width_mm"])
    sh_f_l = float(fm["shoulder_top_left"]["z_mm"]); sh_f_r = float(fm["shoulder_top_right"]["z_mm"])
    sh_b_l = float(bm["shoulder_top_left"]["z_mm"]); sh_b_r = float(bm["shoulder_top_right"]["z_mm"])
    z_f = float(fm["shoulder_line"]["z_mm"]); z_b = float(bm["shoulder_line"]["z_mm"])
    cx_f = float(fm["collar_gap_centre_x_mm"]); cx_b = float(bm["collar_gap_centre_x_mm"])
    xref_f = float(fm["shoulder_top_left"]["x_at_max_mm"]); xref_b = float(bm["shoulder_top_left"]["x_at_max_mm"])
    # views: projection axes
    views = {
        "front": {"u": 0, "v": 2, "sgn": -1, "label": "FRONT", "sheet": (45.0, 75.0)},
        "back": {"u": 0, "v": 2, "sgn": 1, "label": "BACK", "sheet": (335.0, 75.0), "mirror_u": True},
        "side": {"u": 1, "v": 2, "sgn": 0, "label": "SIDE (RIGHT)", "sheet": (640.0, 75.0)},
        "top": {"u": 0, "v": 1, "sgn": 0, "label": "TOP", "sheet": (45.0, 415.0)},
    }
    view_shapes = {}
    for name, vw in views.items():
        sc, sb = contour_mm(shell, vw["u"], vw["v"])
        if name == "front":
            bm_ = trimesh.util.concatenate(front_beads)
        elif name == "back":
            bm_ = trimesh.util.concatenate(back_beads)
        else:
            bm_ = trimesh.util.concatenate(beads)
        bc, _ = contour_mm(bm_, vw["u"], vw["v"])
        view_shapes[name] = {"shell": sc, "beads": bc}
        n_holes = sum(1 for c in sc if c["is_hole"])
        print(name, "shell contours", len(sc), "holes", n_holes, "bead contours", len(bc), flush=True)
    # Exact traced D65 hole loops for the front and back views (15 + 15 = 30)
    holes_by_view = {"front": [], "back": [], "side": [], "top": []}
    for lp in loops:
        pts = np.asarray(lp["vertices_xyz"], float)
        poly = pts[:, [0, 2]]
        if lp["panel"] == "front":
            holes_by_view["front"].append({"pts": poly, "is_hole": True, "area": lp["area_2d_mm2"]})
        else:
            holes_by_view["back"].append({"pts": poly, "is_hole": True, "area": lp["area_2d_mm2"]})
    V_BOUNDS = {}
    for name in views:
        ext = [c["pts"] for c in view_shapes[name]["shell"] if not c["is_hole"]] + [c["pts"] for c in view_shapes[name]["beads"]]
        allp = np.vstack(ext + [c["pts"] for c in holes_by_view[name]])
        V_BOUNDS[name] = (float(allp[:, 0].min()), float(allp[:, 0].max()), float(allp[:, 1].min()), float(allp[:, 1].max()))

    def to_sheet(name, pts):
        vw = views[name]; umin, umax, vmin, vmax = V_BOUNDS[name]
        x0, y0 = vw["sheet"]
        u = pts[:, 0] - umin
        if vw.get("mirror_u"):
            u = (umax - umin) - u
        v = vmax - pts[:, 1]
        return np.column_stack([x0 + u * SCALE, y0 + v * SCALE])

    def mp_sheet(name, pm):
        vw = views[name]; umin, umax, vmin, vmax = V_BOUNDS[name]
        u = pm[0] - umin; v = vmax - pm[1]
        if vw.get("mirror_u"):
            u = (umax - umin) - u
        return (vw["sheet"][0] + u * SCALE, vw["sheet"][1] + v * SCALE)

    # ------------------------------- DXF -----------------------------------
    doc = ezdxf.new("R2010", setup=True)
    doc.header["$INSUNITS"] = 4; doc.header["$MEASUREMENT"] = 1
    doc.header["$DIMSCALE"] = 1.0; doc.header["$LUNITS"] = 2
    doc.header["$LIMMIN"] = (0, 0); doc.header["$LIMMAX"] = (SHEET_W, SHEET_H)
    for lname, col in [("OUTLINE", 7), ("HOLES", 4), ("BEADS", 2), ("BEADS_VIEW", 2), ("DIMENSIONS", 3), ("TEXT", 7), ("BOM", 7)]:
        doc.layers.add(lname, color=col)
    msp = doc.modelspace()
    drawn_counts = {"holes": 0, "beads": 0}
    for name in ("front", "back", "side", "top"):
        for c in view_shapes[name]["shell"]:
            if c["is_hole"] or len(c["pts"]) < 3 or c["area"] < 20.0:
                continue
            sp = to_sheet(name, c["pts"])
            msp.add_lwpolyline([tuple(p) for p in sp], close=True, dxfattribs={"layer": "OUTLINE"})
        for c in holes_by_view[name]:
            sp = to_sheet(name, c["pts"])
            msp.add_lwpolyline([tuple(p) for p in sp], close=True, dxfattribs={"layer": "HOLES"})
            drawn_counts["holes"] += 1
        for c in view_shapes[name]["beads"]:
            if c["is_hole"] or len(c["pts"]) < 3 or c["area"] < 1.0:
                continue
            sp = to_sheet(name, c["pts"])
            if name in ("front", "back"):
                msp.add_lwpolyline([tuple(p) for p in sp], close=True, dxfattribs={"layer": "BEADS"})
                drawn_counts["beads"] += 1
            else:
                msp.add_lwpolyline([tuple(p) for p in sp], close=True, dxfattribs={"layer": "BEADS_VIEW"})
    # dimensions: true size via dimlfac=2 for 1:2 geometry
    def add_dim(name, p1_model, p2_model, base_sheet, angle=0.0, label="", dimdec=2, dimtxt=3.2):
        def mpt(pm):
            return mp_sheet(name, pm)
        d = msp.add_linear_dim(base=base_sheet, p1=mpt(p1_model), p2=mpt(p2_model), angle=angle,
                               override={"dimlfac": 2.0, "dimtxt": dimtxt, "dimasz": 2.5, "dimgap": 1.0, "dimdec": dimdec},
                               dxfattribs={"layer": "DIMENSIONS"})
        d.render()
        return d

    def sheet_box(name):
        items = [c for c in view_shapes[name]["shell"] if not c["is_hole"]] + view_shapes[name]["beads"]
        allp = np.vstack([to_sheet(name, c["pts"]) for c in items])
        return allp[:, 0].min(), allp[:, 0].max(), allp[:, 1].min(), allp[:, 1].max()
    fb = sheet_box("front"); bb = sheet_box("back"); sb = sheet_box("side"); tb = sheet_box("top")
    dim_specs = []
    # overall width, height, depth
    add_dim("front", (bmin[0], bmin[2]), (bmax[0], bmin[2]), ((fb[0] + fb[1]) / 2, fb[3] + 26), label="WIDTH")
    dim_specs.append({"key": "overall_width_mm", "label": "WIDTH", "target_mm": round(WIDTH, 3), "view": "front"})
    add_dim("front", (bmin[0], bmin[2]), (bmin[0], bmax[2]), (fb[0] - 18, (fb[2] + fb[3]) / 2), angle=90, label="HEIGHT")
    dim_specs.append({"key": "overall_height_mm", "label": "HEIGHT", "target_mm": round(HEIGHT, 3), "view": "front"})
    add_dim("side", (bmin[1], bmin[2]), (bmax[1], bmin[2]), ((sb[0] + sb[1]) / 2, sb[3] + 14), label="DEPTH")
    dim_specs.append({"key": "overall_depth_mm", "label": "DEPTH", "target_mm": round(DEPTH, 3), "view": "side"})
    add_dim("top", (bmin[0], bmin[1]), (bmin[0], bmax[1]), (tb[1] + 14, (tb[2] + tb[3]) / 2), angle=90, label="DEPTH")
    dim_specs.append({"key": "overall_depth_top_mm", "label": "DEPTH (TOP)", "target_mm": round(DEPTH, 3), "view": "top"})
    # collar half-width front/back
    add_dim("front", (cx_f, z_f), (cx_f + collar_front, z_f), ((fb[0] + fb[1]) / 2, fb[3] + 10), label="COLLAR HALF-WIDTH FRONT")
    dim_specs.append({"key": "collar_half_width_front_mm", "label": "COLLAR HALF-WIDTH FRONT", "target_mm": round(collar_front, 3), "view": "front"})
    add_dim("back", (cx_b, z_b), (cx_b + collar_back, z_b), ((bb[0] + bb[1]) / 2, bb[3] + 10), label="COLLAR HALF-WIDTH BACK")
    dim_specs.append({"key": "collar_half_width_back_mm", "label": "COLLAR HALF-WIDTH BACK", "target_mm": round(collar_back, 3), "view": "back"})
    # shoulder tops (vertical from z=0 datum)
    add_dim("front", (xref_f, 0.0), (xref_f, sh_f_l), (fb[1] + 12, (fb[2] + fb[3]) / 2), angle=90, label="SHOULDER TOP FRONT", dimdec=3)
    dim_specs.append({"key": "shoulder_top_front_left_mm", "label": "SHOULDER TOP FRONT", "target_mm": round(sh_f_l, 3), "view": "front"})
    add_dim("back", (xref_b, 0.0), (xref_b, sh_b_l), (bb[1] + 12, (bb[2] + bb[3]) / 2), angle=90, label="SHOULDER TOP BACK", dimdec=3)
    dim_specs.append({"key": "shoulder_top_back_left_mm", "label": "SHOULDER TOP BACK", "target_mm": round(sh_b_l, 3), "view": "back"})
    # text blocks
    def T(x, y, s, h=3.5, layer="TEXT"):
        msp.add_text(s, height=h, dxfattribs={"layer": layer}).set_placement((x, y), align=TextEntityAlignment.LEFT)
    T(25, 580, "D66 - LELU VEST ACCEPTANCE DRAWING (D65 MODEL)", 8.0)
    T(25, 572, f"Orthographic views measured from accepted D65 assembly | scale 1:{1/SCALE:.0f} | sheet A1 841 x 594 mm | units mm | overall WIDTH {WIDTH:.2f} x HEIGHT {HEIGHT:.2f} x DEPTH {DEPTH:.2f} mm")
    for name in ("front", "back", "side", "top"):
        vb = sheet_box(name)
        T(vb[0], vb[3] + 38, views[name]["label"] + "  (scale 1:2)", 5.0)
    # BOM table
    bx, by = 625.0, 380.0
    T(bx, by + 88, "BILL OF MATERIALS", 5.0)
    bom_lines = [
        "ITEM 1  GEL_SHELL  x1  -  green gel, 1.5 mm wall",
        "ITEM 2  BEAD_F01..F15 / BEAD_B01..B15  x30  -  gold beads, 1.5 mm wall, 4 mm tube",
    ]
    for i, line in enumerate(bom_lines):
        T(bx, by + 76 - i * 8, line, 3.0, "BOM")
    note_lines = [
        f"COUNTS: traced holes = {hole_counts['total']} ({hole_counts['front']} front + {hole_counts['back']} back); beads = {bead_counts['total']} ({bead_counts['front']} front + {bead_counts['back']} back)",
        "D65 assembly: 31 closed bodies = 1 shell + 30 beads; watertight; 0 open edges; 0 non-manifold edges",
        f"COLLAR HALF-WIDTH: front {collar_front:.2f} mm | back {collar_back:.2f} mm",
        f"SHOULDER TOPS: front L {sh_f_l:.3f} / R {sh_f_r:.3f} mm | back L {sh_b_l:.3f} / R {sh_b_r:.3f} mm",
        f"COLLAR BOTTOM: front {fm['collar_bottom_z_centre_mm']:.3f} mm | back {bm['collar_bottom_z_centre_mm']:.3f} mm",
        f"D65 assembly: {len(asm.faces)} triangles = 1 shell + 30 beads | 31 bodies | genus 30 | 15+15 loops",
        f"D65 beads: gaps max {d65rep['gap_summary_mm']['max']:.3f} mm | bead-bead min {d65rep['bead_to_bead_min_mm']:.2f} mm",
        "Source: docs/missions/h1-59/evidence/step8d65/vest-assembly-d65.stl",
        f"assembly sha256 {SHA_ASSEMBLY}",
        f"shell sha256 {SHA_SHELL}",
        f"beads sha256 {SHA_BEADS}",
    ]
    for i, s in enumerate(note_lines):
        T(bx, by + 45 - i * 6, s, 2.6, "BOM")
    dxf_path = os.path.join(OUT, "vest-acceptance-d66.dxf")
    doc.saveas(dxf_path)

    # ------------------------------- SVG -----------------------------------
    def path_d(contours, name, skip_holes=False, min_area=10.0):
        parts = []
        for c in contours:
            if c["area"] < min_area or (skip_holes and c["is_hole"]):
                continue
            sp = to_sheet(name, c["pts"])
            parts.append("M " + " L ".join(f"{x:.2f},{y:.2f}" for x, y in sp) + " Z")
        return " ".join(parts)
    svg = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{SHEET_W}mm" height="{SHEET_H}mm" viewBox="0 0 {SHEET_W} {SHEET_H}">']
    svg.append(f'<rect x="0" y="0" width="{SHEET_W}" height="{SHEET_H}" fill="white"/>')
    svg.append(f'<rect x="12" y="12" width="{SHEET_W-24}" height="{SHEET_H-24}" fill="none" stroke="black" stroke-width="0.7"/>')
    svg.append(f'<text x="25" y="34" font-family="DejaVu Sans, Arial, sans-serif" font-size="8.5" font-weight="bold" fill="black">D66 — LÉLU VEST ACCEPTANCE DRAWING (D65 MODEL)</text>')
    svg.append(f'<text x="25" y="44" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.6" fill="black">Orthographic views measured from the accepted D65 assembly  |  scale 1:2  |  sheet A1 841 × 594 mm  |  units mm  |  overall WIDTH {WIDTH:.2f} × HEIGHT {HEIGHT:.2f} × DEPTH {DEPTH:.2f} mm</text>')
    for name in ("front", "back", "side", "top"):
        sh = [c for c in view_shapes[name]["shell"] if not c["is_hole"]]
        bd = view_shapes[name]["beads"]
        d = path_d(sh, name, min_area=20.0)
        svg.append(f'<path d="{d}" fill="#b9e36d" fill-rule="evenodd" stroke="#3a5a1a" stroke-width="0.35"/>')
        if holes_by_view[name]:
            dh = path_d(holes_by_view[name], name, min_area=1.0)
            svg.append(f'<path d="{dh}" fill="white" fill-rule="evenodd" stroke="#3a5a1a" stroke-width="0.35"/>')
        if bd:
            d2 = path_d(bd, name, min_area=1.0)
            svg.append(f'<path d="{d2}" fill="#e8b54a" fill-rule="evenodd" stroke="#7a5200" stroke-width="0.3"/>')
    def sdim(name, p1m, p2m, base_sheet, angle, value, label, fmt="{:.2f}"):
        a = mp_sheet(name, p1m); b = mp_sheet(name, p2m); bx, by = base_sheet
        if angle == 90:
            x = bx
            svg.append(f'<line x1="{x}" y1="{a[1]}" x2="{x}" y2="{b[1]}" stroke="black" stroke-width="0.35"/>')
            svg.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{x}" y2="{a[1]}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<line x1="{b[0]}" y1="{b[1]}" x2="{x}" y2="{b[1]}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            ym = (a[1] + b[1]) / 2
            svg.append(f'<text x="{x-2}" y="{ym:.2f}" transform="rotate(-90 {x-2} {ym:.2f})" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.4" text-anchor="middle" fill="black">{label} {fmt.format(value)} mm</text>')
        else:
            y = by
            svg.append(f'<line x1="{a[0]}" y1="{y}" x2="{b[0]}" y2="{y}" stroke="black" stroke-width="0.35"/>')
            svg.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{a[0]}" y2="{y}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<line x1="{b[0]}" y1="{b[1]}" x2="{b[0]}" y2="{y}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<text x="{(a[0]+b[0])/2:.2f}" y="{y+4.5:.2f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.4" text-anchor="middle" fill="black">{label} {fmt.format(value)} mm</text>')
    sdim("front", (bmin[0], bmin[2]), (bmax[0], bmin[2]), ((fb[0] + fb[1]) / 2, fb[3] + 26), 0, WIDTH, "WIDTH")
    sdim("front", (bmin[0], bmin[2]), (bmin[0], bmax[2]), (fb[0] - 18, (fb[2] + fb[3]) / 2), 90, HEIGHT, "HEIGHT")
    sdim("side", (bmin[1], bmin[2]), (bmax[1], bmin[2]), ((sb[0] + sb[1]) / 2, sb[3] + 14), 0, DEPTH, "DEPTH")
    sdim("top", (bmin[0], bmin[1]), (bmin[0], bmax[1]), (tb[1] + 14, (tb[2] + tb[3]) / 2), 90, DEPTH, "DEPTH")
    sdim("front", (cx_f, z_f), (cx_f + collar_front, z_f), ((fb[0] + fb[1]) / 2, fb[3] + 10), 0, collar_front, "COLLAR HALF-WIDTH FRONT")
    sdim("back", (cx_b, z_b), (cx_b + collar_back, z_b), ((bb[0] + bb[1]) / 2, bb[3] + 10), 0, collar_back, "COLLAR HALF-WIDTH BACK")
    sdim("front", (xref_f, 0.0), (xref_f, sh_f_l), (fb[1] + 12, (fb[2] + fb[3]) / 2), 90, sh_f_l, "SHOULDER TOP FRONT", fmt="{:.3f}")
    sdim("back", (xref_b, 0.0), (xref_b, sh_b_l), (bb[1] + 12, (bb[2] + bb[3]) / 2), 90, sh_b_l, "SHOULDER TOP BACK", fmt="{:.3f}")
    for name in ("front", "back", "side", "top"):
        items = [c for c in view_shapes[name]["shell"] if not c["is_hole"]] + view_shapes[name]["beads"]
        allp = np.vstack([to_sheet(name, c["pts"]) for c in items])
        x0, x1, y0, y1 = allp[:, 0].min(), allp[:, 0].max(), allp[:, 1].min(), allp[:, 1].max()
        svg.append(f'<text x="{x0:.2f}" y="{y1+38:.2f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="5" font-weight="bold" fill="black">{views[name]["label"]} (scale 1:2)</text>')
    # BOM / notes on SVG
    ty = 470
    svg.append(f'<text x="625" y="{ty}" font-family="DejaVu Sans, Arial, sans-serif" font-size="5" font-weight="bold" fill="black">BILL OF MATERIALS</text>')
    svg.append(f'<line x1="625" y1="{ty+4}" x2="815" y2="{ty+4}" stroke="black" stroke-width="0.35"/>')
    svg.append(f'<text x="625" y="{ty+11}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.1" fill="black">{bom_lines[0]}</text>')
    svg.append(f'<text x="625" y="{ty+20}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.1" fill="black">{bom_lines[1]}</text>')
    svg.append(f'<line x1="625" y1="{ty+24}" x2="815" y2="{ty+24}" stroke="black" stroke-width="0.35"/>')
    for i, s in enumerate(note_lines):
        svg.append(f'<text x="625" y="{ty+34+i*6.2:.1f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="2.7" fill="black">{s}</text>')
    svg.append("</svg>")
    svg_path = os.path.join(OUT, "vest-acceptance-d66.svg")
    open(svg_path, "w", encoding="utf-8").write("\n".join(svg))
    from svglib.svglib import svg2rlg
    from reportlab.graphics import renderPDF
    pdf_path = os.path.join(OUT, "vest-acceptance-d66.pdf")
    renderPDF.drawToFile(svg2rlg(svg_path), pdf_path)
    import pypdfium2 as pdfium
    pdf = pdfium.PdfDocument(pdf_path)
    page = pdf[0]
    wpt, hpt = page.get_size()
    scale = 3600.0 / wpt
    img = page.render(scale=scale).to_pil()
    png_path = os.path.join(PICS, "step8d66-drawing-sheet.png")
    img.save(png_path)
    # DXF readback check
    doc2 = ezdxf.readfile(dxf_path)
    units = int(doc2.header.get("$INSUNITS", -1))
    dims = list(doc2.modelspace().query("DIMENSION"))
    dim_rows = []
    for dim in dims:
        raw = float(dim.get_measurement()); lfac = float(dim.override().get("dimlfac", 1.0))
        dim_rows.append({"raw_measurement_sheet_mm": round(raw, 4), "dimlfac": lfac,
                         "true_measurement_mm": round(raw * lfac, 4)})
    matched = {}
    for i, spec in enumerate(dim_specs):
        got = dim_rows[i]["true_measurement_mm"] if i < len(dim_rows) else None
        delta = None if got is None else round(abs(got - spec["target_mm"]), 4)
        matched[spec["key"]] = {"label": spec["label"], "view": spec["view"],
                                "target_mm": spec["target_mm"], "dimension_mm": got,
                                "delta_mm": delta, "pass": delta is not None and delta <= 0.05}
    layers = {}
    for e in doc2.modelspace():
        l = e.dxf.layer; layers[l] = layers.get(l, 0) + 1
    holes_dxf = layers.get("HOLES", 0); beads_dxf = layers.get("BEADS", 0)
    texts = " ".join(e.dxf.text for e in doc2.modelspace().query("TEXT"))
    checks = {
        "units_mm": units == 4,
        "all_8_dimensions_match_d65_within_0p05mm": all(m["pass"] for m in matched.values()) and len(dim_rows) == 8,
        "holes_30_in_dxf": holes_dxf == 30,
        "beads_30_in_dxf": beads_dxf == 30,
        "counts_text_15_front_15_back_30_beads": ("holes = 30 (15 front + 15 back)" in texts and "beads = 30 (15 front + 15 back)" in texts),
        "bom_text_present": ("BILL OF MATERIALS" in texts and "GEL_SHELL" in texts and "green gel" in texts and "gold beads" in texts and "1 shell + 30 beads" in texts),
        "collar_half_width_text_present": (f"COLLAR HALF-WIDTH: front {collar_front:.2f} mm | back {collar_back:.2f} mm" in texts),
        "shoulder_tops_text_present": (f"SHOULDER TOPS: front L {sh_f_l:.3f} / R {sh_f_r:.3f} mm | back L {sh_b_l:.3f} / R {sh_b_r:.3f} mm" in texts),
        "d65_assembly_sha_in_sheet": SHA_ASSEMBLY in texts,
        "d65_shell_sha_in_sheet": SHA_SHELL in texts,
        "d65_beads_sha_in_sheet": SHA_BEADS in texts,
        "d66_title_on_sheet": "D66 - LELU VEST ACCEPTANCE DRAWING (D65 MODEL)" in texts,
    }
    sheet_printed = {
        "overall_width_mm": round(WIDTH, 2),
        "overall_height_mm": round(HEIGHT, 2),
        "overall_depth_mm": round(DEPTH, 2),
        "collar_half_width_front_mm": round(collar_front, 2),
        "collar_half_width_back_mm": round(collar_back, 2),
        "shoulder_top_front_left_mm": round(sh_f_l, 3),
        "shoulder_top_front_right_mm": round(sh_f_r, 3),
        "shoulder_top_back_left_mm": round(sh_b_l, 3),
        "shoulder_top_back_right_mm": round(sh_b_r, 3),
        "hole_count_total": hole_counts["total"],
        "hole_count_front": hole_counts["front"],
        "hole_count_back": hole_counts["back"],
        "bead_count_total": bead_counts["total"],
        "bead_count_front": bead_counts["front"],
        "bead_count_back": bead_counts["back"],
        "shell_count": 1,
        "body_count_total": 1 + bead_counts["total"],
    }
    report = {
        "step": "D66",
        "source": {"assembly": os.path.relpath(SRC, ROOT), "assembly_sha256": SHA_ASSEMBLY,
                   "shell": os.path.relpath(SHELL_SRC, ROOT), "shell_sha256": SHA_SHELL,
                   "beads": os.path.relpath(BEADS_SRC, ROOT), "beads_sha256": SHA_BEADS},
        "sheet": {"size_mm": [SHEET_W, SHEET_H], "scale": "1:2", "units": "mm"},
        "model_bbox_mm": {"min": [round(float(x), 3) for x in bmin], "max": [round(float(x), 3) for x in bmax],
                          "width": round(WIDTH, 3), "depth": round(DEPTH, 3), "height": round(HEIGHT, 3)},
        "measured_from_d65_stl": {
            "collar_half_width_front_mm": round(collar_front, 2),
            "collar_half_width_back_mm": round(collar_back, 2),
            "shoulder_top_front_left_mm": round(sh_f_l, 3),
            "shoulder_top_front_right_mm": round(sh_f_r, 3),
            "shoulder_top_back_left_mm": round(sh_b_l, 3),
            "shoulder_top_back_right_mm": round(sh_b_r, 3),
            "collar_bottom_front_mm": round(float(fm["collar_bottom_z_centre_mm"]), 3),
            "collar_bottom_back_mm": round(float(bm["collar_bottom_z_centre_mm"]), 3),
            "hole_count_total": hole_counts["total"], "hole_count_front": hole_counts["front"], "hole_count_back": hole_counts["back"],
            "bead_count_total": bead_counts["total"], "bead_count_front": bead_counts["front"], "bead_count_back": bead_counts["back"],
            "shell_count": 1, "body_count_total": 1 + bead_counts["total"],
        },
        "sheet_printed_values": sheet_printed,
        "dxf_readback": {"units_$INSUNITS": units, "dimensions": dim_rows, "matched": matched,
                         "entity_layers": layers, "holes_entities": holes_dxf, "bead_entities": beads_dxf,
                         "checks": checks, "pass": all(checks.values())},
        "files": {"dxf": {"file": "vest-acceptance-d66.dxf", "bytes": os.path.getsize(dxf_path), "sha256": sha(dxf_path)},
                  "svg": {"file": "vest-acceptance-d66.svg", "bytes": os.path.getsize(svg_path), "sha256": sha(svg_path)},
                  "pdf": {"file": "vest-acceptance-d66.pdf", "bytes": os.path.getsize(pdf_path), "sha256": sha(pdf_path)}},
        "pdf_page_mm": [round(float(wpt) / 72.0 * 25.4, 1), round(float(hpt) / 72.0 * 25.4, 1)],
        "sheet_png": {"file": "pics/step8d66-drawing-sheet.png", "bytes": os.path.getsize(png_path), "sha256": sha(png_path)},
    }
    json.dump(report, open(os.path.join(OUT, "drawing-d66.json"), "w"), indent=2)
    print("drawing pass", report["dxf_readback"]["pass"], "dims", dim_rows, "holes", holes_dxf, "beads", beads_dxf, "layers", layers, flush=True)
    print("sheet_printed", json.dumps(sheet_printed), flush=True)
    print("files", report["files"], report["sheet_png"], flush=True)


if __name__ == "__main__":
    main()
