"""H1.58 one-shot build: final renders, evidence renders, .glb exports, manifest.

Writes:
  models/pendant-assembled.png   1600 x 2000, shaded
  models/vest-assembled.png      1600 x 2000, shaded
  models/pendant.glb, vest.glb   the editable geometry
  evidence/*.png                 progressive views, cutaway, back, G-buffer
  models/MANIFEST.json           part list, counts, and every dimension used
"""

import datetime
import json
import math
import os
import sys
import time

import numpy as np

import build_pendant
import build_vest
from lelu_geometry import write_glb
from lelu_render import render, save_png

HERE = os.path.dirname(os.path.abspath(__file__))
EV = os.path.abspath(os.path.join(HERE, "..", "evidence"))
os.makedirs(EV, exist_ok=True)
STAMP = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")


def dims_manifest():
    return {
        "pendant": {
            "source": "docs/missions/h1-38/EEG-PENDANT-SPEC.md section 2",
            "rows": {
                "body height": ["dim-proposed-height", 40.0, "proposed"],
                "body width": ["dim-proposed-width", 25.0, "proposed"],
                "body depth": ["dim-proposed-depth", 9.5, "proposed"],
                "bezel width": ["dim-proposed-bezel", 1.6, "proposed"],
                "glass thickness": ["dim-proposed-glass", 0.7, "proposed"],
                "glass proud": ["dim-glass-proud", 0.4, "proposed"],
                "dome rise": ["dim-glass-rise", 1.3, "computed"],
                "cavity depth": ["dim-cavity-depth", 7.25, "computed"],
                "back plate": ["dim-back-plate", 1.1, "proposed"],
                "window height": ["dim-window-height", 23.1, "proposed / UNRESOLVED"],
                "pad": ["dim-pad-length x dim-pad-width", [16.8, 8.0], "proposed"],
                "module": ["dim-module-height x dim-module-width", [11.2, 12.5], "proposed"],
                "button": ["dim-button-dia", 6.0, "proposed"],
                "bail": ["dim-bail-width", 8.5, "proposed"],
                "bail bore": ["dim-bail-bore", 1.8, "proposed"],
                "jumper ring": ["dim-jumper-od", 6.0, "proposed"],
                "chain": ["dim-chain-length-proposed", 500.0, "proposed"],
                "chain link": ["dim-link-length x width x wire", [4.0, 3.0, 1.2], "proposed"],
            },
            "observed_ratios_used": {
                "body width:height 0.63": "dim-ratio-body, satisfied by 25 / 40 = 0.625",
                "bail width 0.34 of body": "8.5 / 25 = 0.34",
                "link length 0.10 of body": "4.0 / 40 = 0.10",
            },
        },
        "vest": {
            "source": "docs/missions/h1-38/SLIME-VEST-SPEC.md section 2 and FINAL-REPORT 13.3",
            "rows": {
                "chest circumference": ["d-v-101", 980.0, "proposed"],
                "centre-front length": ["d-v-102", 330.0, "proposed"],
                "side seam height": ["d-v-103", 250.0, "proposed"],
                "shoulder strap width": ["d-v-104", 55.0, "proposed"],
                "armhole depth": ["d-v-105", 240.0, "proposed / UNRESOLVED"],
                "neckline width": ["d-v-106", 170.0, "proposed"],
                "strand width": ["d-v-107", 16.0, "proposed"],
                "gel skin": ["d-v-109", 3.5, "proposed"],
                "node": ["d-v-111/112", [34.0, 11.0, 4.0], "proposed"],
                "node pitch": ["d-v-113", 92.0, "proposed"],
                "core module": ["d-v-114/115/116", [25.0, 45.0, 14.0], "proposed"],
                "electrode dome": ["d-v-123/124", [9.0, 0.8], "proposed"],
                "segment": ["d-v-139 x d-v-140", [281.0, 177.0], "derived"],
                "lap": ["d-v-138", 12.0, "derived"],
                "panel": ["538 x 330", [538.0, 330.0], "derived"],
                "side seam width": ["d-v-seam-width", 48.0, "computed"],
            },
            "derived_in_model": {
                "torso section": f"{2 * build_vest.A:.1f} x {2 * build_vest.B:.1f} mm ellipse, "
                                 f"perimeter {build_vest.ellipse_perimeter(build_vest.A, build_vest.B):.1f} mm",
                "panel minus lap": "538 - 48 = 490 mm of finished front arc, and 490 mm of back, "
                                   "which is the 980 mm circumference",
            },
            "proposed_in_model": {
                "chest depth": "0.5 x width: no H1.38 row states chest depth",
                "shoulder taper": "section narrows 22 % above the 250 mm seam",
                "neckline depths": "front 268 mm, back 300 mm from the hem",
            },
        },
    }


def parts(mesh):
    out = []
    for (name, v0, vc, t0, tc) in mesh.parts:
        out.append({"name": name, "verts": int(vc), "tris": int(tc)})
    return out


def main():
    t0 = time.time()
    log = {}

    print("[1/4] pendant geometry")
    p = build_pendant.build().build()
    print("[1/4] vest geometry")
    v = build_vest.build().build()                     # product only, goes in vest.glb
    vf = build_vest.build(with_form=True).build()      # adds the display form, render only
    write_glb(p, os.path.join(HERE, "pendant.glb"), "lelu-eeg-pendant")
    write_glb(v, os.path.join(HERE, "vest.glb"), "lelu-slime-vest")

    print("[2/4] final renders 1600x2000 ss=2")
    cam = build_pendant.camera(1600, 2000)
    img = render(p, cam, 1600, 2000, ss=2, label="pendant final")
    log["pendant_px"] = save_png(img, os.path.join(HERE, "pendant-assembled.png"))
    save_png(img, os.path.join(EV, f"{STAMP}-pendant-assembled.png"))

    camv = build_vest.camera(1600, 2000)
    img = render(vf, camv, 1600, 2000, ss=2, label="vest final")
    log["vest_px"] = save_png(img, os.path.join(HERE, "vest-assembled.png"))
    save_png(img, os.path.join(EV, f"{STAMP}-vest-assembled.png"))

    print("[3/4] evidence renders")
    n = 0

    def ev(name, mesh, camera, w, h, **kw):
        nonlocal n
        n += 1
        out = os.path.join(EV, f"{STAMP}-{n:02d}-{name}.png")
        save_png(render(mesh, camera, w, h, label=name, **kw), out)

    # progressive low-resolution views, kept as working evidence
    ev("pendant-preview-800", p, build_pendant.camera(800, 1000), 800, 1000, ss=1)
    ev("vest-preview-800", vf, build_vest.camera(800, 1000), 800, 1000, ss=1)
    # G-buffer views: these prove the render is geometry, not a drawing
    ev("pendant-gbuffer-normals", p, build_pendant.camera(900, 1125), 900, 1125, ss=1,
       mode="normals", shadows=False)
    ev("vest-gbuffer-normals", v, build_vest.camera(900, 1125), 900, 1125, ss=1,
       mode="normals", shadows=False)
    ev("pendant-gbuffer-depth", p, build_pendant.camera(900, 1125), 900, 1125, ss=1,
       mode="depth", shadows=False)
    # the pendant cavity, back plate off, seen from behind
    pc = build_pendant.build(with_back=False).build()
    ev("pendant-cavity-backplate-off",
       pc, build_pendant.camera(1000, 1250, target=(0, 26, 0), dist=105, az=200.0, el=12.0),
       1000, 1250, ss=1)
    # the vest from behind: six back nodes and the four cast segments
    ev("vest-back-no-form", v,
       build_vest.camera(1000, 1250, az_deg=197.0, el_deg=8.0, dist=1085.0), 1000, 1250, ss=1)

    print("[4/4] manifest")
    man = {
        "mission": "H1.58",
        "generated_utc": STAMP,
        "renderer": "docs/missions/h1-58/models/lelu_render.py (numpy rasteriser, CPU)",
        "units": "millimetres",
        "pendant": {
            "tris": int(len(p.t)), "verts": int(len(p.v)),
            "camera": "fov 30, azimuth 20 deg, elevation 8 deg, distance 142 mm",
            "parts": parts(p),
        },
        "vest": {
            "tris": int(len(v.t)), "verts": int(len(v.v)),
            "camera": "fov 30, azimuth 17 deg, elevation 8 deg, distance 1085 mm",
            "parts": parts(v),
        },
        "dimensions": dims_manifest(),
        "pixels": log,
        "build_seconds": round(time.time() - t0, 1),
    }
    with open(os.path.join(HERE, "MANIFEST.json"), "w") as f:
        json.dump(man, f, indent=1)
    print("done", man["build_seconds"], "s")


if __name__ == "__main__":
    main()
