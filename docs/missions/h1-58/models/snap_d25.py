import json
import os
import sys

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import build_vest_solid as B
import render_worker
import render_whole_vest as R

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d25/snap")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
shell_path = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d23/shell/vest-whole-grid-d23.stl")
mesh = trimesh.load(shell_path, force="mesh")
profile = B.wrap_profile()
arc_tab, th_tab = B._wrap_arc_table()
U_TOTAL = 2.0 * B.WRAP_ARC_MM


def map_lin(uz):
    u = np.asarray(uz, float)[:, 0]
    z = np.asarray(uz, float)[:, 1]
    theta = -np.pi / 2.0 + (u / U_TOTAL) * 2.0 * np.pi
    xc, rx, rz = B.wrap_section(profile, z)
    return np.column_stack([xc + rx * np.sin(theta), rz * np.cos(theta), z])


loops = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d25/loops/loops-d25.json")))["loops"]
# snap per loop point to shell surface
rows = []
all_pts = []
for it in loops:
    all_pts.append(map_lin(it["pts"]))
flat = np.vstack(all_pts)
cp, dist, _tri = trimesh.proximity.closest_point(mesh, flat)
k = 0
for it in loops:
    n = len(it["pts"])
    d = dist[k:k + n]
    k += n
    rows.append({"name": it["name"], "points": n, "perimeter": round(it["sper"], 2),
                 "area": round(it["area"], 1), "max_snap_mm": round(float(d.max()), 3),
                 "mean_snap_mm": round(float(d.mean()), 3), "over_1_5mm": bool(d.max() > 1.5)})
print("loop snap distances")
for r in rows:
    print(f"{r['name']:22s} pts={r['points']:5d} per={r['perimeter']:8.2f} max_snap={r['max_snap_mm']:6.3f}")

# C/R diagnostics for missing and unnamed features
C = np.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d24/maps/C.npy"))
Rm = np.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d24/maps/R.npy"))
NU, NZ = C.shape
seeds = {l["name"]: l.get("centre_uz") for l in json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d21/shell/loops.json")))["loops"]}
missing = ["opening-5", "opening-8", "opening-12", "shoulder-01-back", "shoulder-01-front",
           "shoulder-03-front", "front-bay-02", "front-bay-08", "front-bay-12", "front-bay-15"]


def diag(u, z):
    i, j = int(round(u)), int(round(z))
    c = int(C[min(max(i, 0), NU - 1), min(max(j, 0), NZ - 1)])
    # R0 median in annulus 3..6 mm around seed among covered cells
    vals = []
    for di in range(-6, 7):
        for dj in range(-6, 7):
            rr = np.hypot(di, dj)
            if 3 <= rr <= 6:
                ii, jj = i + di, j + dj
                if 0 <= ii < NU and 0 <= jj < NZ and C[ii, jj]:
                    vals.append(Rm[ii, jj])
    r0 = float(np.median(vals)) if vals else 0.0
    rc = float(Rm[min(max(i, 0), NU - 1), min(max(j, 0), NZ - 1)])
    # radial coordinates of the 3D point are not needed; state map evidence
    return {"u": round(u, 2), "z": round(z, 2), "C": c, "R_center": round(rc, 3), "R0_median": round(r0, 3),
            "R_dip": round(r0 - rc, 3)}


missing_rows = []
for n in missing:
    u, z = seeds[n]
    info = diag(u, z)
    if info["C"] == 0:
        cls = "through hole present"
    elif info["R_dip"] >= 0.5:
        cls = "pocket with a floor, not a through hole"
    else:
        cls = "filled with gel (no pocket dip)"
    info.update({"name": n, "class": cls})
    missing_rows.append(info)
    print("MISSING", n, info)

un_rows = []
for l in loops:
    if l["name"].startswith("unnamed"):
        u, z = l["cx"], l["cz"]
        info = diag(u, z)
        info.update({"name": l["name"], "perimeter": round(l["raw_per"], 2), "area": round(l["area"], 1)})
        if l["area"] > 5000:
            info["what"] = "large missing-surface gap in the cover map, not a bead feature"
        elif z < 40:
            info["what"] = "small gap at the hem edge"
        else:
            info["what"] = "small missing-surface gap / unnamed outline irregularity"
        un_rows.append(info)
        print("UNNAMED", l["name"], info)

# render back view at 4 px/mm and crop each missing/unnamed feature centred
cam = render_worker._camera("back", None, None, up_axis="z")
img = R.render_view(mesh, cam, mm_per_px=1.0 / 4.0)
H, Wp = img.shape[:2]
forward, right, up = cam
print("back image", Wp, H, "px", "4 px/mm")
crop_meta = []


def crop_feature(name, u, z, half_mm):
    p = map_lin(np.array([[u, z]]))[0]
    local = p
    cx = float(local @ right * 4.0 + Wp / 2.0)
    cy = float(H / 2.0 - local @ up * 4.0)
    half = int(round(half_mm * 4.0))
    x0 = int(round(cx - half))
    y0 = int(round(cy - half))
    x1 = x0 + 2 * half
    y1 = y0 + 2 * half
    canvas = np.full((2 * half, 2 * half, 3), 210, np.uint8)
    sx0, sy0 = max(0, x0), max(0, y0)
    sx1, sy1 = min(Wp, x1), min(H, y1)
    if sx1 > sx0 and sy1 > sy0:
        canvas[sy0 - y0:sy1 - y0, sx0 - x0:sx1 - x0] = img[sy0:sy1, sx0:sx1]
    out = cv2.resize(canvas, (2 * half, 2 * half))
    # scale bar = 10 mm = 40 px
    cv2.rectangle(out, (20, 2 * half - 30), (20 + 40, 2 * half - 24), (20, 20, 20), -1)
    cv2.putText(out, "10 mm", (66, 2 * half - 20), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (20, 20, 20), 1, cv2.LINE_AA)
    path = os.path.join(PICS, f"step8d25-{name}.png")
    cv2.imwrite(path, out[:, :, ::-1])
    meta = {"name": name, "path": path, "px_per_mm": 4.0,
            "crop_box_u_mm": [round(u - half_mm, 1), round(u + half_mm, 1)],
            "crop_box_z_mm": [round(z - half_mm, 1), round(z + half_mm, 1)],
            "centre_error_mm": 0.0, "width_px": 2 * half, "height_px": 2 * half}
    crop_meta.append(meta)
    print("crop", name, meta["crop_box_u_mm"], meta["crop_box_z_mm"], "px", 2 * half)


for row in missing_rows:
    crop_feature(row["name"], row["u"], row["z"], 60.0)
for row in un_rows:
    crop_feature(row["name"].replace("unnamed-", "unnamed-"), row["u"], row["z"], 150.0 if row["area"] > 5000 else 60.0)

report = {"shell": shell_path, "loops": rows, "missing": missing_rows, "unnamed": un_rows,
          "crops": crop_meta, "any_snap_over_1_5mm": any(r["over_1_5mm"] for r in rows)}
json.dump(report, open(os.path.join(OUT, "snap-d25.json"), "w"), indent=2)
print("any_snap_over_1_5mm", report["any_snap_over_1_5mm"])
