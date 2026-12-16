import hashlib
import json
import os
import sys
from collections import Counter

import cv2
import numpy as np
import trimesh

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import render_whole_vest as R
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d42")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)

shell = trimesh.load(
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d41/shell-d41.stl"),
    force="mesh",
)
beads = trimesh.load(
    os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d37/bead-set-d37.stl"),
    force="mesh",
)
# Keep the accepted shell and bead set as separate closed bodies; no union.
asm = trimesh.util.concatenate([shell, beads])
shell_path = os.path.join(OUT, "shell-d42.stl")
asm_path = os.path.join(OUT, "vest-assembly-d42.stl")
shell.export(shell_path)
asm.export(asm_path)

read_shell = trimesh.load(shell_path, force="mesh")
read_asm = trimesh.load(asm_path, force="mesh")
shell_stats = {
    "triangles": int(len(read_shell.faces)),
    "vertices": int(len(read_shell.vertices)),
    "watertight": bool(read_shell.is_watertight),
    "components": int(len(read_shell.split(only_watertight=False))),
    "boundary_edges": int(sum(1 for v in Counter(map(tuple, read_shell.edges_sorted)).values() if v == 1)),
    "nonmanifold_edges": int(sum(1 for v in Counter(map(tuple, read_shell.edges_sorted)).values() if v > 2)),
    "zero_area_triangles": int(np.sum(read_shell.area_faces < 1e-12)),
    "volume_mm3": round(float(read_shell.volume), 3),
    "bounds_mm": [round(float(x), 2) for x in read_shell.bounds.flatten()],
}
asm_stats = {
    "triangles": int(len(read_asm.faces)),
    "watertight": bool(read_asm.is_watertight),
    "components": int(len(read_asm.split(only_watertight=False))),
    "boundary_edges": int(sum(1 for v in Counter(map(tuple, read_asm.edges_sorted)).values() if v == 1)),
    "nonmanifold_edges": int(sum(1 for v in Counter(map(tuple, read_asm.edges_sorted)).values() if v > 2)),
    "zero_area_triangles": int(np.sum(read_asm.area_faces < 1e-12)),
    "volume_mm3": round(float(read_asm.volume), 3),
}
bead_vol = round(float(beads.volume), 3)
bead_bodies = len(beads.split(only_watertight=False))
gate = {
    "bead_count": bead_bodies,
    "bead_total_volume_mm3": bead_vol,
    "assembly_bodies": asm_stats["components"],
    "shell_watertight": shell_stats["watertight"],
    "assembly_watertight": asm_stats["watertight"],
    "gate_exit": 0 if (shell_stats["watertight"] and asm_stats["watertight"] and bead_bodies == 42 and asm_stats["components"] == 43 and abs(bead_vol - 42290.107) < 0.01) else 1,
}

views = {
    "assembly-front": render_worker._camera("front", None, None, up_axis="z"),
    "assembly-back": render_worker._camera("back", None, None, up_axis="z"),
    "assembly-3q": render_worker._camera(None, 35.0, 15.0, up_axis="z"),
}
paths = []
for name, cam in views.items():
    img = R.render_view(asm, cam, mm_per_px=1.0 / 4.0)
    cv2.putText(img, f"D42 assembly {name}  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
    p = os.path.join(PICS, f"step8d42-{name}.png")
    cv2.imwrite(p, img)
    paths.append(p)
img = R.render_view(beads, render_worker._camera("front", None, None, up_axis="z"), mm_per_px=1.0 / 4.0)
cv2.putText(img, "D42 bead set  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
p = os.path.join(PICS, "step8d42-bead-set.png")
cv2.imwrite(p, img)
paths.append(p)

hem_cam = render_worker._camera(None, 0.0, -25.0, up_axis="z")
hem_centre = np.array([0.0, 0.0, 60.0])
hem_img, hem_px, _ = R.render_closeup(shell, hem_cam, hem_centre, 220.0, 70.0, min_px=1760)
hem_img = R.decorate_closeup(hem_img, "D42 hem, z 0-120, camera below front", hem_px, bar_mm=20)
p = os.path.join(PICS, "step8d42-hem.png")
cv2.imwrite(p, hem_img)
paths.append(p)

report = {
    "shell": os.path.relpath(shell_path, ROOT),
    "assembly": os.path.relpath(asm_path, ROOT),
    "shell_stats": shell_stats,
    "assembly_stats": asm_stats,
    "gate": gate,
    "hem_camera": {
        "centre_mm": hem_centre.tolist(),
        "position_mm": [0.0, -200.0, 60.0],
        "look_direction": [round(float(v), 4) for v in hem_cam[0]],
        "up": [round(float(v), 4) for v in hem_cam[2]],
        "crop_box_mm": {"x": [-220.0, 220.0], "z": [0.0, 120.0]},
        "px_per_mm": round(float(hem_px), 4),
    },
    "pictures": [os.path.relpath(p, ROOT) for p in paths],
}
json.dump(report, open(os.path.join(OUT, "render-d42.json"), "w"), indent=2)

# Hash chain over every D42 file made by this piece.
files = []
for base, dirs, names in os.walk(OUT):
    for n in sorted(names):
        fp = os.path.join(base, n)
        if os.path.abspath(fp) == os.path.abspath(os.path.join(OUT, "hash-chain-d42.json")):
            continue
        files.append(fp)
chain = []
for fp in sorted(files):
    chain.append({
        "path": os.path.relpath(fp, ROOT),
        "bytes": os.path.getsize(fp),
        "sha256": hashlib.sha256(open(fp, "rb").read()).hexdigest(),
    })
json.dump({"files": chain}, open(os.path.join(OUT, "hash-chain-d42.json"), "w"), indent=2)
print(json.dumps({"gate": gate, "shell_stats": shell_stats, "assembly_stats": asm_stats, "hem_camera": report["hem_camera"], "pictures": report["pictures"]}, indent=2))
