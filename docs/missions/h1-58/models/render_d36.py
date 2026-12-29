import hashlib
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
import render_whole_vest as R
import render_worker

OUT = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d36")
PICS = os.path.join(OUT, "pics")
os.makedirs(PICS, exist_ok=True)
asm = trimesh.load(os.path.join(OUT, "vest-assembly-d36.stl"), force="mesh")
beads = trimesh.load(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d35/bead-set-d35.stl"), force="mesh")
views = {
    "assembly-front": render_worker._camera("front", None, None, up_axis="z"),
    "assembly-back": render_worker._camera("back", None, None, up_axis="z"),
    "assembly-3q": render_worker._camera(None, 35.0, 15.0, up_axis="z"),
}
paths = []
for name, cam in views.items():
    img = R.render_view(asm, cam, mm_per_px=1.0 / 4.0)
    cv2.putText(img, f"D36 assembly {name}  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
    p = os.path.join(PICS, f"step8d36-{name}.png")
    cv2.imwrite(p, img)
    paths.append(p)
img = R.render_view(beads, render_worker._camera("front", None, None, up_axis="z"), mm_per_px=1.0 / 4.0)
cv2.putText(img, "D36 bead set  4 px = 1 mm", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (255, 255, 255), 2, cv2.LINE_AA)
p = os.path.join(PICS, "step8d36-bead-set.png")
cv2.imwrite(p, img)
paths.append(p)
chain = {}
for p in paths + [os.path.join(OUT, "gate-d36.json"), os.path.join(OUT, "vest-assembly-d36.stl")]:
    chain[os.path.relpath(p, ROOT)] = hashlib.sha256(open(p, "rb").read()).hexdigest()
json.dump(chain, open(os.path.join(OUT, "hash-chain-d36.json"), "w"), indent=2)
print(json.dumps(chain, indent=2))
