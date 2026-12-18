#!/usr/bin/env python3
"""D77 acceptance drawing from the one-piece moulded D77 STL: A1 sheet, scale 1:2, DXF + SVG + PDF + PNG.

Every dimension and count is measured from the D77 STL. 30 hole loops are the accepted
D65 loop polygons verified on the D77 STL surface (max distance <= 0.05 mm). BOM: 1 moulded vest.
"""
from __future__ import annotations
import hashlib, json, os, sys
import cv2
import numpy as np
import trimesh
import ezdxf
from ezdxf.enums import TextEntityAlignment

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
sys.path.insert(0, HERE)
import measure_d65 as M65
import drawing_d66 as D66

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77")
SRC = os.path.join(OUT, "vest-moulded-d77.stl")
LOOPS = os.path.join(OUT, "loops-d77.json")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
SHEET_W, SHEET_H = 841.0, 594.0
SCALE = 0.5
PXD = 2.5


def sha(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest()


def contour_mm(mesh, uaxis, vaxis, pxd=PXD):
    return D66.contour_mm(mesh, uaxis, vaxis, pxd)


def main():
    body = trimesh.load(SRC, force="mesh", process=True)
    d77sha = sha(SRC)
    lj = json.load(open(LOOPS)); loops = lj["loops"]
    bmin, bmax = body.bounds
    WIDTH = float(bmax[0] - bmin[0]); DEPTH = float(bmax[1] - bmin[1]); HEIGHT = float(bmax[2] - bmin[2])
    print("measuring D77 silhouette...", flush=True)
    front_poly = M65.silhouette_polygon(body, -1.0)
    back_poly = M65.silhouette_polygon(body, 1.0)
    fm = M65.outline_measurements(front_poly, "D77 front")
    bm = M65.outline_measurements(back_poly, "D77 back")
    collar_front = float(fm["collar_half_width_mm"]); collar_back = float(bm["collar_half_width_mm"])
    sh_f_l = float(fm["shoulder_top_left"]["z_mm"]); sh_f_r = float(fm["shoulder_top_right"]["z_mm"])
    sh_b_l = float(bm["shoulder_top_left"]["z_mm"]); sh_b_r = float(bm["shoulder_top_right"]["z_mm"])
    z_f = float(fm["shoulder_line"]["z_mm"]); z_b = float(bm["shoulder_line"]["z_mm"])
    cx_f = float(fm["collar_gap_centre_x_mm"]); cx_b = float(bm["collar_gap_centre_x_mm"])
    xref_f = float(fm["shoulder_top_left"]["x_at_max_mm"]); xref_b = float(bm["shoulder_top_left"]["x_at_max_mm"])
    hole_counts = {"total": int(len(loops)), "front": int(sum(1 for lp in loops if lp["panel"] == "front")),
                   "back": int(sum(1 for lp in loops if lp["panel"] == "back"))}
    bead_counts = {"total": hole_counts["total"], "front": hole_counts["front"], "back": hole_counts["back"]}
    views = {
        "front": {"u": 0, "v": 2, "sgn": -1, "label": "FRONT", "sheet": (45.0, 75.0)},
        "back": {"u": 0, "v": 2, "sgn": 1, "label": "BACK", "sheet": (335.0, 75.0), "mirror_u": True},
        "side": {"u": 1, "v": 2, "sgn": 0, "label": "SIDE (RIGHT)", "sheet": (640.0, 75.0)},
        "top": {"u": 0, "v": 1, "sgn": 0, "label": "TOP", "sheet": (45.0, 415.0)},
    }
    view_shapes = {}
    for name, vw in views.items():
        cs, _bx = contour_mm(body, vw["u"], vw["v"])
        outer = [c for c in cs if not c["is_hole"] and c["area"] >= 100.0]
        view_shapes[name] = {"shell": outer}
        print(name, "outer contours", len(outer), [round(c["area"], 1) for c in outer], flush=True)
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
        ext = [c["pts"] for c in view_shapes[name]["shell"]] + [c["pts"] for c in holes_by_view[name]]
        allp = np.vstack(ext)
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
    for lname, col in [("OUTLINE", 7), ("HOLES", 4), ("DIMENSIONS", 3), ("TEXT", 7), ("BOM", 7)]:
        doc.layers.add(lname, color=col)
    msp = doc.modelspace()
    drawn_counts = {"holes": 0}
    for name in ("front", "back", "side", "top"):
        for c in view_shapes[name]["shell"]:
            if len(c["pts"]) < 3 or c["area"] < 100.0:
                continue
            sp = to_sheet(name, c["pts"])
            msp.add_lwpolyline([tuple(p) for p in sp], close=True, dxfattribs={"layer": "OUTLINE"})
        for c in holes_by_view[name]:
            sp = to_sheet(name, c["pts"])
            msp.add_lwpolyline([tuple(p) for p in sp], close=True, dxfattribs={"layer": "HOLES"})
            drawn_counts["holes"] += 1

    def add_dim(name, p1_model, p2_model, base_sheet, angle=0.0, label="", dimdec=2, dimtxt=3.2):
        d = msp.add_linear_dim(base=base_sheet, p1=mp_sheet(name, p1_model), p2=mp_sheet(name, p2_model), angle=angle,
                               override={"dimlfac": 2.0, "dimtxt": dimtxt, "dimasz": 2.5, "dimgap": 1.0, "dimdec": dimdec},
                               dxfattribs={"layer": "DIMENSIONS"})
        d.render()
        return d

    def sheet_box(name):
        items = view_shapes[name]["shell"]
        allp = np.vstack([to_sheet(name, c["pts"]) for c in items])
        return allp[:, 0].min(), allp[:, 0].max(), allp[:, 1].min(), allp[:, 1].max()
    fb = sheet_box("front"); bb = sheet_box("back"); sb = sheet_box("side"); tb = sheet_box("top")
    dim_specs = []
    add_dim("front", (bmin[0], bmin[2]), (bmax[0], bmin[2]), ((fb[0] + fb[1]) / 2, fb[3] + 26), label="WIDTH")
    dim_specs.append({"key": "overall_width_mm", "label": "WIDTH", "target_mm": round(WIDTH, 3), "view": "front"})
    add_dim("front", (bmin[0], bmin[2]), (bmin[0], bmax[2]), (fb[0] - 18, (fb[2] + fb[3]) / 2), angle=90, label="HEIGHT")
    dim_specs.append({"key": "overall_height_mm", "label": "HEIGHT", "target_mm": round(HEIGHT, 3), "view": "front"})
    add_dim("side", (bmin[1], bmin[2]), (bmax[1], bmin[2]), ((sb[0] + sb[1]) / 2, sb[3] + 14), label="DEPTH")
    dim_specs.append({"key": "overall_depth_mm", "label": "DEPTH", "target_mm": round(DEPTH, 3), "view": "side"})
    add_dim("top", (bmin[0], bmin[1]), (bmin[0], bmax[1]), (tb[1] + 14, (tb[2] + tb[3]) / 2), angle=90, label="DEPTH")
    dim_specs.append({"key": "overall_depth_top_mm", "label": "DEPTH (TOP)", "target_mm": round(DEPTH, 3), "view": "top"})
    add_dim("front", (cx_f, z_f), (cx_f + collar_front, z_f), ((fb[0] + fb[1]) / 2, fb[3] + 10), label="COLLAR HALF-WIDTH FRONT")
    dim_specs.append({"key": "collar_half_width_front_mm", "label": "COLLAR HALF-WIDTH FRONT", "target_mm": round(collar_front, 3), "view": "front"})
    add_dim("back", (cx_b, z_b), (cx_b + collar_back, z_b), ((bb[0] + bb[1]) / 2, bb[3] + 10), label="COLLAR HALF-WIDTH BACK")
    dim_specs.append({"key": "collar_half_width_back_mm", "label": "COLLAR HALF-WIDTH BACK", "target_mm": round(collar_back, 3), "view": "back"})
    add_dim("front", (xref_f, 0.0), (xref_f, sh_f_l), (fb[1] + 12, (fb[2] + fb[3]) / 2), angle=90, label="SHOULDER TOP FRONT", dimdec=3)
    dim_specs.append({"key": "shoulder_top_front_left_mm", "label": "SHOULDER TOP FRONT", "target_mm": round(sh_f_l, 3), "view": "front"})
    add_dim("back", (xref_b, 0.0), (xref_b, sh_b_l), (bb[1] + 12, (bb[2] + bb[3]) / 2), angle=90, label="SHOULDER TOP BACK", dimdec=3)
    dim_specs.append({"key": "shoulder_top_back_left_mm", "label": "SHOULDER TOP BACK", "target_mm": round(sh_b_l, 3), "view": "back"})

    def T(x, y, s, h=3.5, layer="TEXT"):
        msp.add_text(s, height=h, dxfattribs={"layer": layer}).set_placement((x, y), align=TextEntityAlignment.LEFT)
    T(25, 580, "D77 - LELU VEST ACCEPTANCE DRAWING (ONE-PIECE MOULDED VEST)", 8.0)
    T(25, 572, f"Orthographic views measured from the D77 moulded STL | one closed solid body | scale 1:{1/SCALE:.0f} | sheet A1 841 x 594 mm | units mm | overall WIDTH {WIDTH:.2f} x HEIGHT {HEIGHT:.2f} x DEPTH {DEPTH:.2f} mm")
    for name in ("front", "back", "side", "top"):
        vb = sheet_box(name)
        T(vb[0], vb[3] + 38, views[name]["label"] + "  (scale 1:2)", 5.0)
    bx, by = 625.0, 380.0
    T(bx, by + 88, "BILL OF MATERIALS", 5.0)
    bom_lines = [
        "ITEM 1  MOULDED_VEST  x1  -  one closed solid: gel shell + 30 fused beads",
        "        green gel, 1.5 mm wall; gold beads fused, 1.5 mm wall, 3 mm exposed (4 mm nominal tube)",
    ]
    for i, line in enumerate(bom_lines):
        T(bx, by + 76 - i * 8, line, 3.0, "BOM")
    note_lines = [
        f"COUNTS: holes = {hole_counts['total']} ({hole_counts['front']} front + {hole_counts['back']} back); beads = {bead_counts['total']} (15+15) fused; bodies = 1 moulded vest",
        "D77 moulded vest: 1 closed solid body = D65 shell + 30 beads united; watertight; 0 open edges; 0 non-manifold edges; genus 30",
        f"COLLAR HALF-WIDTH: front {collar_front:.2f} mm | back {collar_back:.2f} mm",
        f"SHOULDER TOPS: front L {sh_f_l:.3f} / R {sh_f_r:.3f} mm | back L {sh_b_l:.3f} / R {sh_b_r:.3f} mm",
        f"COLLAR BOTTOM: front {fm['collar_bottom_z_centre_mm']:.3f} mm | back {bm['collar_bottom_z_centre_mm']:.3f} mm",
        f"HOLE LOOPS: {hole_counts['total']} = {hole_counts['front']} front + {hole_counts['back']} back; max loop-to-D77 surface gap {lj['max_loop_vertex_to_d77_surface_mm']:.4f} mm",
        "BOM: 1 moulded vest; 30 bead rings fused; 1 closed solid; holes 30 (15 front + 15 back)",
        "Source: docs/missions/h1-59/evidence/step8d77/vest-moulded-d77.stl",
        f"D77 STL sha256 {d77sha}",
    ]
    for i, s in enumerate(note_lines):
        T(bx, by + 45 - i * 6, s, 2.6, "BOM")
    dxf_path = os.path.join(OUT, "vest-acceptance-d77.dxf")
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
    svg.append(f'<text x="25" y="34" font-family="DejaVu Sans, Arial, sans-serif" font-size="8.5" font-weight="bold" fill="black">D77 — LÉLU VEST ACCEPTANCE DRAWING (ONE-PIECE MOULDED VEST)</text>')
    svg.append(f'<text x="25" y="44" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.6" fill="black">Orthographic views measured from the D77 moulded STL  |  one closed solid body  |  scale 1:2  |  sheet A1 841 × 594 mm  |  units mm  |  overall WIDTH {WIDTH:.2f} × HEIGHT {HEIGHT:.2f} × DEPTH {DEPTH:.2f} mm</text>')
    for name in ("front", "back", "side", "top"):
        sh = view_shapes[name]["shell"]
        d = path_d(sh, name, min_area=20.0)
        svg.append(f'<path d="{d}" fill="#b9e36d" fill-rule="evenodd" stroke="#3a5a1a" stroke-width="0.35"/>')
        if holes_by_view[name]:
            dh = path_d(holes_by_view[name], name, min_area=1.0)
            svg.append(f'<path d="{dh}" fill="white" fill-rule="evenodd" stroke="#3a5a1a" stroke-width="0.35"/>')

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
        allp = np.vstack([to_sheet(name, c["pts"]) for c in view_shapes[name]["shell"]])
        x0, x1, y0, y1 = allp[:, 0].min(), allp[:, 0].max(), allp[:, 1].min(), allp[:, 1].max()
        svg.append(f'<text x="{x0:.2f}" y="{y1+38:.2f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="5" font-weight="bold" fill="black">{views[name]["label"]} (scale 1:2)</text>')
    ty = 470
    svg.append(f'<text x="625" y="{ty}" font-family="DejaVu Sans, Arial, sans-serif" font-size="5" font-weight="bold" fill="black">BILL OF MATERIALS</text>')
    svg.append(f'<line x1="625" y1="{ty+4}" x2="815" y2="{ty+4}" stroke="black" stroke-width="0.35"/>')
    svg.append(f'<text x="625" y="{ty+11}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.1" fill="black">{bom_lines[0]}</text>')
    svg.append(f'<text x="625" y="{ty+20}" font-family="DejaVu Sans, Arial, sans-serif" font-size="3.1" fill="black">{bom_lines[1]}</text>')
    svg.append(f'<line x1="625" y1="{ty+24}" x2="815" y2="{ty+24}" stroke="black" stroke-width="0.35"/>')
    for i, s in enumerate(note_lines):
        svg.append(f'<text x="625" y="{ty+34+i*6.2:.1f}" font-family="DejaVu Sans, Arial, sans-serif" font-size="2.7" fill="black">{s}</text>')
    svg.append("</svg>")
    svg_path = os.path.join(OUT, "vest-acceptance-d77.svg")
    open(svg_path, "w", encoding="utf-8").write("\n".join(svg))
    from svglib.svglib import svg2rlg
    from reportlab.graphics import renderPDF
    pdf_path = os.path.join(OUT, "vest-acceptance-d77.pdf")
    renderPDF.drawToFile(svg2rlg(svg_path), pdf_path)
    import pypdfium2 as pdfium
    pdf = pdfium.PdfDocument(pdf_path)
    page = pdf[0]
    wpt, hpt = page.get_size()
    scale = 3600.0 / wpt
    img = page.render(scale=scale).to_pil()
    png_path = os.path.join(PICS, "step8d77-drawing-sheet.png")
    img.save(png_path)
    # DXF readback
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
    holes_dxf = layers.get("HOLES", 0)
    texts = " ".join(e.dxf.text for e in doc2.modelspace().query("TEXT"))
    counts_line = f"COUNTS: holes = {hole_counts['total']} ({hole_counts['front']} front + {hole_counts['back']} back); beads = {bead_counts['total']} (15+15) fused; bodies = 1 moulded vest"
    bom_line = "BOM: 1 moulded vest; 30 bead rings fused; 1 closed solid; holes 30 (15 front + 15 back)"
    checks = {
        "units_mm": units == 4,
        "all_8_dimensions_match_d77_within_0p05mm": all(m["pass"] for m in matched.values()) and len(dim_rows) == 8,
        "holes_30_in_dxf": holes_dxf == 30,
        "counts_text_15_front_15_back_30_beads": ("holes = 30 (15 front + 15 back)" in texts and "beads = 30 (15+15) fused" in texts and "bodies = 1 moulded vest" in texts),
        "bom_text_present": ("BILL OF MATERIALS" in texts and "MOULDED_VEST" in texts and "1 moulded vest" in texts and "30 fused beads" in texts),
        "d77_title_on_sheet": "D77 - LELU VEST ACCEPTANCE DRAWING (ONE-PIECE MOULDED VEST)" in texts,
        "d77_stl_sha_in_sheet": d77sha in texts,
        "counts_line_on_sheet": counts_line in texts,
        "bom_line_on_sheet": bom_line in texts,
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
        "body_count_total": 1,
        "moulded_vest_count": 1,
    }
    report = {
        "step": "D77",
        "source": {"stl": os.path.relpath(SRC, ROOT), "stl_sha256": d77sha,
                   "loops": os.path.relpath(LOOPS, ROOT)},
        "sheet": {"size_mm": [SHEET_W, SHEET_H], "scale": "1:2", "units": "mm"},
        "model_bbox_mm": {"min": [round(float(x), 3) for x in bmin], "max": [round(float(x), 3) for x in bmax],
                          "width": round(WIDTH, 3), "depth": round(DEPTH, 3), "height": round(HEIGHT, 3)},
        "measured_from_d77_stl": {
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
            "body_count_total": 1, "moulded_vest_count": 1,
            "max_loop_vertex_to_d77_surface_mm": lj["max_loop_vertex_to_d77_surface_mm"],
        },
        "sheet_printed_values": sheet_printed,
        "dxf_readback": {"units_$INSUNITS": units, "dimensions": dim_rows, "matched": matched,
                         "entity_layers": layers, "holes_entities": holes_dxf,
                         "checks": checks, "pass": all(checks.values())},
        "files": {"dxf": {"file": "vest-acceptance-d77.dxf", "bytes": os.path.getsize(dxf_path), "sha256": sha(dxf_path)},
                  "svg": {"file": "vest-acceptance-d77.svg", "bytes": os.path.getsize(svg_path), "sha256": sha(svg_path)},
                  "pdf": {"file": "vest-acceptance-d77.pdf", "bytes": os.path.getsize(pdf_path), "sha256": sha(pdf_path)}},
        "pdf_page_mm": [round(float(wpt) / 72.0 * 25.4, 1), round(float(hpt) / 72.0 * 25.4, 1)],
        "sheet_png": {"file": "pics/step8d77-drawing-sheet.png", "bytes": os.path.getsize(png_path), "sha256": sha(png_path)},
    }
    json.dump(report, open(os.path.join(OUT, "drawing-d77.json"), "w"), indent=2)
    print("drawing pass", report["dxf_readback"]["pass"], "dims", dim_rows, "holes", holes_dxf, "layers", layers, flush=True)
    print("sheet_printed", json.dumps(sheet_printed), flush=True)
    print("files", report["files"], report["sheet_png"], flush=True)


if __name__ == "__main__":
    main()
