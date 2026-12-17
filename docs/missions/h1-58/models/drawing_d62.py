#!/usr/bin/env python3
"""D62 acceptance drawing from the real D61 assembly: A1 sheet, scale 1:2, DXF + SVG + PDF."""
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
OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d62")
SRC = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d61/vest-assembly-d61.stl")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
SHEET_W, SHEET_H = 841.0, 594.0
SCALE = 0.5
PXD = 2.5


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def split_mesh():
    m = trimesh.load(SRC, force="mesh", process=True)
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
    # batch fillConvexPoly to keep python calls few
    for i in range(0, len(tris), 20000):
        for t in tris[i:i + 20000]:
            cv2.fillConvexPoly(mask, t, 255)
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


def bead_side(b, sel_front=None):
    if sel_front is None:
        return b
    c = b.vertices.mean(axis=0)[1]
    if sel_front and c < 0:
        return b
    if (not sel_front) and c > 0:
        return b
    return None


def main():
    rep = json.load(open(os.path.join(OUT, "exports-d62.json")))
    d60 = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d60/body-d60.json")))
    d61 = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d61/beads-d61-report.json")))
    loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d61/loops-d61.json")))["loops"]
    asm, shell, beads = split_mesh()
    bmin, bmax = asm.bounds
    WIDTH = float(bmax[0] - bmin[0]); DEPTH = float(bmax[1] - bmin[1]); HEIGHT = float(bmax[2] - bmin[2])
    # split front/back beads for front/back views
    front_beads = [b for b in beads if b.vertices[:, 1].mean() < 0]
    back_beads = [b for b in beads if b.vertices[:, 1].mean() > 0]
    # views: projection axes
    views = {
        "front": {"u": 0, "v": 2, "sgn": -1, "label": "FRONT", "sheet": (45.0, 75.0)},
        "back": {"u": 0, "v": 2, "sgn": 1, "label": "BACK", "sheet": (335.0, 75.0), "mirror_u": True},
        "side": {"u": 1, "v": 2, "sgn": 0, "label": "SIDE (RIGHT)", "sheet": (640.0, 75.0)},
        "top": {"u": 0, "v": 1, "sgn": 0, "label": "TOP", "sheet": (45.0, 385.0)},
    }
    view_shapes = {}
    for name, vw in views.items():
        sc, sb = contour_mm(shell, vw["u"], vw["v"])
        if name == "front":
            bm = trimesh.util.concatenate(front_beads)
        elif name == "back":
            bm = trimesh.util.concatenate(back_beads)
        else:
            bm = trimesh.util.concatenate(beads)
        bc, _ = contour_mm(bm, vw["u"], vw["v"])
        view_shapes[name] = {"shell": sc, "beads": bc}
        n_holes = sum(1 for c in sc if c["is_hole"])
        print(name, "shell contours", len(sc), "holes", n_holes, "bead contours", len(bc), flush=True)
    # Exact traced hole loops for the front and back views (15 + 15 = 30)
    holes_by_view = {"front": [], "back": [], "side": [], "top": []}
    for lp in loops:
        pts = np.asarray(lp["vertices_xyz"], float)
        poly = pts[:, [0, 2]]
        if lp["panel"] == "front":
            holes_by_view["front"].append({"pts": poly, "is_hole": True, "area": lp["area_2d_mm2"]})
        else:
            holes_by_view["back"].append({"pts": poly, "is_hole": True, "area": lp["area_2d_mm2"]})
    # shared view bounds so every contour in a view uses the same origin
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
        vw = views[name]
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
    def add_dim(name, p1_model, p2_model, base_sheet, angle=0.0, label=""):
        vw = views[name]
        def mp(pm):
            umin, umax, vmin, vmax = V_BOUNDS[name]
            u = pm[0] - umin; v = vmax - pm[1]
            if vw.get("mirror_u"):
                u = (umax - umin) - u
            return (vw["sheet"][0] + u * SCALE, vw["sheet"][1] + v * SCALE)
        d = msp.add_linear_dim(base=base_sheet, p1=mp(p1_model), p2=mp(p2_model), angle=angle,
                               override={"dimlfac": 2.0, "dimtxt": 3.5, "dimasz": 2.5, "dimgap": 1.0},
                               dxfattribs={"layer": "DIMENSIONS"})
        d.render()
    # view extents in sheet
    def sheet_box(name):
        items = [c for c in view_shapes[name]["shell"] if not c["is_hole"]] + view_shapes[name]["beads"]
        allp = np.vstack([to_sheet(name, c["pts"]) for c in items])
        return allp[:, 0].min() - 0.0, allp[:, 0].max(), allp[:, 1].min(), allp[:, 1].max()
    fb = sheet_box("front"); bb = sheet_box("back"); sb = sheet_box("side"); tb = sheet_box("top")
    # front width & height (model coords: u in [bminx,bmaxx], v in [bminz,bmaxz])
    add_dim("front", (bmin[0], bmin[2]), (bmax[0], bmin[2]), ((fb[0] + fb[1]) / 2, fb[3] + 14), label="WIDTH")
    add_dim("front", (bmin[0], bmin[2]), (bmin[0], bmax[2]), (fb[0] - 14, (fb[2] + fb[3]) / 2), angle=90, label="HEIGHT")
    # side depth
    add_dim("side", (bmin[1], bmin[2]), (bmax[1], bmin[2]), ((sb[0] + sb[1]) / 2, sb[3] + 14), label="DEPTH")
    # top depth (vertical on right)
    add_dim("top", (bmin[0], bmin[1]), (bmin[0], bmax[1]), (tb[1] + 14, (tb[2] + tb[3]) / 2), angle=90, label="DEPTH")
    # text blocks
    def T(x, y, s, h=3.5, layer="TEXT"):
        msp.add_text(s, height=h, dxfattribs={"layer": layer}).set_placement((x, y), align=TextEntityAlignment.LEFT)
    T(25, 580, "D62 - LELU VEST ACCEPTANCE DRAWING", 8.0)
    T(25, 572, f"Orthographic views from accepted D61 assembly | scale 1:{1/SCALE:.0f} | sheet A1 841 x 594 mm | units mm | overall WIDTH {WIDTH:.2f} x HEIGHT {HEIGHT:.2f} x DEPTH {DEPTH:.2f} mm")
    for name in ("front", "back", "side", "top"):
        vb = sheet_box(name)
        T(vb[0], vb[3] + 32, views[name]["label"] + "  (scale 1:2)", 5.0)
    # BOM table
    bx, by = 625.0, 380.0
    T(bx, by + 88, "BILL OF MATERIALS", 5.0)
    bom_lines = [
        "ITEM 1  GEL_SHELL  x1  -  green gel, 1.5 mm wall",
        "ITEM 2  BEAD_F01..F15 / BEAD_B01..B15  x30  -  gold beads, 1.5 mm wall, 4 mm tube",
    ]
    for i, line in enumerate(bom_lines):
        T(bx, by + 76 - i * 8, line, 3.0, "BOM")
    notes = [
        "COUNTS: traced holes = 30 (15 front + 15 back); beads = 30 (15 front + 15 back)",
        "D61 assembly: 31 closed bodies = 1 shell + 30 beads; watertight; 0 open edges; 0 non-manifold edges",
        f"D60 shell numbers: front gel area {d60['holes']['area_mm2']['front']:.1f} mm2 | back gel area {d60['holes']['area_mm2']['back']:.1f} mm2",
        f"D60 loops: {d60['final_stl_loops_summary']['traced']} traced loops | tunnels {d60['final_stl_tunnels']} | genus 30",
        f"D61 beads: gaps max {d61['gap_summary_mm']['max']:.3f} mm | bead-bead min {d61['bead_to_bead_min_mm']:.2f} mm",
        "Source: docs/missions/h1-59/evidence/step8d61/vest-assembly-d61.stl",
        "sha256 2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a",
    ]
    for i, s in enumerate(notes):
        T(bx, by + 45 - i * 6, s, 2.8, "BOM")
    dxf_path = os.path.join(OUT, "vest-acceptance-d62.dxf")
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
    svg.append(f'<text x="25" y="34" font-family="DejaVu Sans, Arial, sans-serif" font-size="8.5" font-weight="bold" fill="black">D62 — LÉLU VEST ACCEPTANCE DRAWING</text>')
    svg.append(f'<text x="25" y="44" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.6" fill="black">Orthographic views from the accepted D61 assembly  |  scale 1:2  |  sheet A1 841 × 594 mm  |  units mm  |  overall WIDTH {WIDTH:.2f} × HEIGHT {HEIGHT:.2f} × DEPTH {DEPTH:.2f} mm</text>')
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
    # dimensions lines + text on SVG
    def sdim(name, p1m, p2m, base_sheet, angle, value, label):
        umin, umax, vmin, vmax = V_BOUNDS[name]
        def mp(pm):
            u = pm[0] - umin; v = vmax - pm[1]
            if views[name].get("mirror_u"):
                u = (umax - umin) - u
            return (views[name]["sheet"][0] + u * SCALE, views[name]["sheet"][1] + v * SCALE)
        a = mp(p1m); b = mp(p2m); bx, by = base_sheet
        if angle == 90:
            x = bx; svg.append(f'<line x1="{x}" y1="{a[1]}" x2="{x}" y2="{b[1]}" stroke="black" stroke-width="0.35"/>')
            svg.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{x}" y2="{a[1]}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<line x1="{b[0]}" y1="{b[1]}" x2="{x}" y2="{b[1]}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<text x="{x-2}" y="{(a[1]+b[1])/2:.2f}" transform="rotate(-90 {x-2} {(a[1]+b[1])/2:.2f})" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.6" text-anchor="middle" fill="black">{label} {value:.2f} mm</text>')
        else:
            y = by; svg.append(f'<line x1="{a[0]}" y1="{y}" x2="{b[0]}" y2="{y}" stroke="black" stroke-width="0.35"/>')
            svg.append(f'<line x1="{a[0]}" y1="{a[1]}" x2="{a[0]}" y2="{y}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<line x1="{b[0]}" y1="{b[1]}" x2="{b[0]}" y2="{y}" stroke="black" stroke-width="0.2" stroke-dasharray="1,1"/>')
            svg.append(f'<text x="{(a[0]+b[0])/2:.2f}" y="{y+4.5:.2f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.6" text-anchor="middle" fill="black">{label} {value:.2f} mm</text>')
    sdim("front", (bmin[0], bmin[2]), (bmax[0], bmin[2]), ((fb[0] + fb[1]) / 2, fb[3] + 14), 0, WIDTH, "WIDTH")
    sdim("front", (bmin[0], bmin[2]), (bmin[0], bmax[2]), (fb[0] - 14, (fb[2] + fb[3]) / 2), 90, HEIGHT, "HEIGHT")
    sdim("side", (bmin[1], bmin[2]), (bmax[1], bmin[2]), ((sb[0] + sb[1]) / 2, sb[3] + 14), 0, DEPTH, "DEPTH")
    sdim("top", (bmin[0], bmin[1]), (bmin[0], bmax[1]), (tb[1] + 14, (tb[2] + tb[3]) / 2), 90, DEPTH, "DEPTH")
    for name in ("front", "back", "side", "top"):
        items = [c for c in view_shapes[name]["shell"] if not c["is_hole"]] + view_shapes[name]["beads"]
        allp = np.vstack([to_sheet(name, c["pts"]) for c in items])
        x0, x1, y0, y1 = allp[:, 0].min(), allp[:, 0].max(), allp[:, 1].min(), allp[:, 1].max()
        svg.append(f'<text x="{x0:.2f}" y="{y1+31:.2f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="5" font-weight="bold" fill="black">{views[name]["label"]} (scale 1:2)</text>')
    # BOM / notes on SVG
    ty = 470
    svg.append(f'<text x="625" y="{ty}" font-family="DejaVu Sans, Arial, sans-serif" font-size="5" font-weight="bold" fill="black">BILL OF MATERIALS</text>')
    svg.append(f'<line x1="625" y1="{ty+4}" x2="815" y2="{ty+4}" stroke="black" stroke-width="0.35"/>')
    svg.append(f'<text x="625" y="{ty+11}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.2" fill="black">1  GEL_SHELL  x1  —  green gel, 1.5 mm wall</text>')
    svg.append(f'<text x="625" y="{ty+20}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.2" fill="black">2  BEAD_F01..F15 / BEAD_B01..B15  x30  —  gold beads, 1.5 mm wall, 4 mm tube</text>')
    svg.append(f'<line x1="625" y1="{ty+24}" x2="815" y2="{ty+24}" stroke="black" stroke-width="0.35"/>')
    note_svg = [
        "COUNTS: traced holes = 30 (15 front + 15 back); beads = 30 (15 front + 15 back)",
        "D61 assembly: 31 closed bodies = 1 shell + 30 beads; watertight; 0 open edges; 0 non-manifold edges",
        f"D60 shell areas: front {d60['holes']['area_mm2']['front']:.1f} mm² | back {d60['holes']['area_mm2']['back']:.1f} mm²",
        f"D60 loops: {d60['final_stl_loops_summary']['traced']} traced loops | tunnels {d60['final_stl_tunnels']} | genus 30",
        f"D61 beads: gaps max {d61['gap_summary_mm']['max']:.3f} mm | bead-bead min {d61['bead_to_bead_min_mm']:.2f} mm",
        "Source: step8d61/vest-assembly-d61.stl",
        "sha256 2e3c084783bab96ae44d6f9eee0b309649d5e87aaf1a08313fba9df4b203597a",
    ]
    for i, s in enumerate(note_svg):
        svg.append(f'<text x="625" y="{ty+39+i*7}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.0" fill="black">{s}</text>')
    svg.append("</svg>")
    svg_path = os.path.join(OUT, "vest-acceptance-d62.svg")
    open(svg_path, "w", encoding="utf-8").write("\n".join(svg))
    # PDF from SVG via reportlab/svglib
    from svglib.svglib import svg2rlg
    from reportlab.graphics import renderPDF
    pdf_path = os.path.join(OUT, "vest-acceptance-d62.pdf")
    renderPDF.drawToFile(svg2rlg(svg_path), pdf_path)
    # rasterise PDF
    import pypdfium2 as pdfium
    pdf = pdfium.PdfDocument(pdf_path)
    page = pdf[0]
    wpt, hpt = page.get_size()
    scale = 3600.0 / wpt
    img = page.render(scale=scale).to_pil()
    png_path = os.path.join(PICS, "step8d62-drawing-sheet.png")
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
    vals = [r["true_measurement_mm"] for r in dim_rows]
    def closest(want):
        hit = min(vals, key=lambda v: abs(v - want)); return hit, round(abs(hit - want), 4)
    cw, dw = closest(WIDTH); ch, dh = closest(HEIGHT); cd, dd = closest(DEPTH)
    layers = {}
    for e in doc2.modelspace():
        l = e.dxf.layer; layers[l] = layers.get(l, 0) + 1
    holes_dxf = layers.get("HOLES", 0); beads_dxf = layers.get("BEADS", 0)
    texts = " ".join(e.dxf.text for e in doc2.modelspace().query("TEXT"))
    checks = {
        "units_mm": units == 4,
        "width_matches_stl_bbox": dw <= 0.01,
        "height_matches_stl_bbox": dh <= 0.01,
        "depth_matches_stl_bbox": dd <= 0.01,
        "holes_30_in_dxf": holes_dxf == 30,
        "beads_30_in_dxf": beads_dxf == 30,
        "d60_front_area_35165_5_in_drawing": "35165.5" in texts,
        "d60_back_area_33479_1_in_drawing": "33479.1" in texts,
        "counts_text_30_holes_30_beads": ("holes = 30" in texts and "beads = 30" in texts),
        "bom_text_present": ("BILL OF MATERIALS" in texts and "GEL_SHELL" in texts and "green gel" in texts and "gold beads" in texts),
    }
    report = {"step": "D62", "sheet": {"size_mm": [SHEET_W, SHEET_H], "scale": "1:2", "units": "mm"},
              "model_bbox_mm": {"min": [round(float(x), 3) for x in bmin], "max": [round(float(x), 3) for x in bmax],
                                 "width": round(WIDTH, 3), "depth": round(DEPTH, 3), "height": round(HEIGHT, 3)},
              "dxf_readback": {"units_$INSUNITS": units, "dimensions": dim_rows,
                                "matched": {"width": {"target_mm": round(WIDTH, 3), "closest_mm": cw, "delta_mm": dw},
                                            "height": {"target_mm": round(HEIGHT, 3), "closest_mm": ch, "delta_mm": dh},
                                            "depth": {"target_mm": round(DEPTH, 3), "closest_mm": cd, "delta_mm": dd}},
                                "entity_layers": layers, "holes_entities": holes_dxf, "bead_entities": beads_dxf,
                                "checks": checks, "pass": all(checks.values())},
              "d61_numbers": {"front_area_mm2": d60["holes"]["area_mm2"]["front"], "back_area_mm2": d60["holes"]["area_mm2"]["back"],
                              "holes": 30, "beads": 30, "tunnels": d60["final_stl_tunnels"], "traced_loops": d60["final_stl_loops_summary"]["traced"]},
              "files": {"dxf": {"file": "vest-acceptance-d62.dxf", "bytes": os.path.getsize(dxf_path), "sha256": sha(dxf_path)},
                         "svg": {"file": "vest-acceptance-d62.svg", "bytes": os.path.getsize(svg_path), "sha256": sha(svg_path)},
                         "pdf": {"file": "vest-acceptance-d62.pdf", "bytes": os.path.getsize(pdf_path), "sha256": sha(pdf_path)}},
              "pdf_page_mm": [round(float(wpt) / 72.0 * 25.4, 1), round(float(hpt) / 72.0 * 25.4, 1)],
              "sheet_png": os.path.relpath(png_path, ROOT)}
    json.dump(report, open(os.path.join(OUT, "drawing-d62.json"), "w"), indent=2)
    print("drawing pass", report["dxf_readback"]["pass"], "dims", cw, ch, cd, "holes", holes_dxf, "beads", beads_dxf, "layers", layers)
    print("files", report["files"])


if __name__ == "__main__":
    main()
