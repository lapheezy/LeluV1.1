"""H1.58 view set: seven views per product, plus exploded and internal views.

Every image is 1600 x 2000 and shaded by lelu_render.py. Run:

  python3 render_views.py                 # everything
  python3 render_views.py pendant          # one product's views
  python3 render_views.py exploded internal
"""

import math
import os
import sys
import time

import numpy as np

import build_pendant
import build_vest
from lelu_geometry import Mesh, filtered_copy, shifted_copy
from lelu_render import Camera, render, render_tiles, save_png

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(os.path.join(HERE, "..", "views"))
os.makedirs(OUT, exist_ok=True)
W, H = 1600, 2000


def cam(az, el, dist, target, fov=30.0):
    target = np.array(target, float)
    a, e = math.radians(az), math.radians(el)
    eye = target + dist * np.array([math.sin(a) * math.cos(e), math.sin(e),
                                    math.cos(a) * math.cos(e)])
    return Camera(eye, target, fov=fov)


PENDANT_VIEWS = [
    ("01-front", (0, 0, 105, (0, 24, 0))),
    ("02-rear", (180, 0, 105, (0, 24, 0))),
    ("03-side", (90, 0, 105, (0, 24, 0))),
    ("04-three-quarter", (28, 12, 112, (0, 24, 0))),
    ("05-closeup-bezel-emblem", (8, 2, 82, (0, 25, 0))),
    # phase 10: the crop cut a bezel highlight at the top-left corner, which read
    # as a bright sliver. Lower, further back and 1 mm higher on the bail, so the
    # bezel's top edge is inside the frame.
    ("06-closeup-bail-chain", (10, 20, 72, (0, 45, 0))),
    ("07-human-scale", (12, 4, 620, (0, 130, 0))),
]

VEST_VIEWS = [
    ("01-front", (0, 0, 1085, (0, 168, 8))),
    ("02-rear", (180, 0, 1085, (0, 168, 8))),
    ("03-side", (90, 0, 1085, (0, 168, 8))),
    ("04-three-quarter", (17, 8, 1085, (0, 168, 8))),
    ("05-closeup-sternum-module", (8, 6, 360, (0, 200, 96))),
    # phase 11c: this frame shows a node, its bezel and the hole rims, not the
    # seam, so the name says what the picture shows.
    ("06-closeup-node-and-rims", (285, 6, 340, "SEAM")),
    ("07-human-scale", (12, 3, 1450, (0, 200, 0))),
    # phase 11: this view was re-shot by hand in earlier phases with no camera
    # recorded. It is the front from above, which is where the shoulder slope
    # and the neck scoop read, so it is in the list and on record now.
    # phase 11c: it frames the front from above, where the shoulder slope and
    # the neck scoop read, so the name says front and not back.
    ("10-high-front", (12, 22, 1085, (0, 168, 8))),
]

# two axes, so every layer clears the one below it and stays on its own joint
PENDANT_EXPLODE = [
    # the module leaves through the rear, which is the only face it is flush with
    # phase 11c: the service port sits on the body at z -5, so a module that only
    # slid back stood between the camera and the port. It slides aside instead.
    ("PN-20 module", (-52.0, -2.0, -6.0)),
    ("PN-21 button", (-52.0, -2.0, -6.0)),
    ("PN-22 fastener", (-52.0, -2.0, -6.0)),
    # phase 8: the ring and the chain had no rule, so the 500 mm loop stayed in
    # place and passed through the back plate that moved back 27 mm.
    ("PN-27 chain link", (0.0, 34.0, 46.0)),
    ("PN-24 jumper ring", (0.0, 20.0, 26.0)),
    ("PN-02 glass", (-74.0, 30.0, 10.0)),
    ("PN-03 light guide", (-74.0, 8.0, 5.0)),
    ("PN-05 main PCB", (-74.0, -14.0, 0.0)),
    # phase 11c: the stack fanned out along the rear axis hidden itself behind
    # the body, so the four layers step aside and the port stays in view.
    ("PN-11 pouch cell", (-74.0, -36.0, -4.0)),
    # phase 8: the gasket kept its own offset 9 mm in front of the plate, so it
    # hung around the plate like a hoop. It now travels with the plate and sits
    # 1.35 mm off its near face, concentric.
# phase 11c: the back plate sat between the camera and the service port, and
    # the port is on the module cavity floor, so the plate drops clear of it.
    ("PN-30 gasket", (-12.0, -86.0, -29.0)),
    ("PN-29 back plate", (-12.0, -86.0, -27.0)),
]

VEST_EXPLODE = [
    # the module's own parts leave along its stack, so its inside is visible
    ("V-20 cover", (30.0, 0, 150.0)),
    ("V-20 board", (30.0, 0, 126.0)),
    ("V-20 cell", (30.0, 0, 116.0)),
    ("V-20", (30.0, 0, 96.0)),
    ("V-03 closure left", (86.0, 0, 18.0)),
    ("V-04 closure right", (-86.0, 0, 18.0)),
    ("V-01/V-02 shoulder strap", (0, 26.0, 0)),
    ("V-01 front panel", (18.0, 0, 62.0)),
    ("V-02 back panel", (-18.0, 0, -62.0)),
]


def exploded_pendant(mesh, rules):
    """Exploded copy, except the chain.

    Phase 11: the 500 mm loop cannot be framed beside the body at any distance
    that still reads, so the parts view lays it out as one flat spiral in the
    plane that faces this camera: 4.5 turns, radius 7 to 28 mm, radial pitch
    4.7 mm. Phase 11b: the links are 2.4 mm apart on the spiral, their own
    threading pitch, so each ring passes through the next and the spiral reads
    as one chain and not as a scatter of rings. Every link keeps its place in
    the run and alternates flat / upright.
    """
    links = [p for p in mesh.parts if p[0].startswith("PN-27 chain link")]
    index = {p[0]: i for i, p in enumerate(links)}
    n = max(1, len(links) - 1)
    # phase 11c: the service port carries the story, so the parts view is seen
    # from the port side and the fanned stack sits beside it, not behind it.
    az, el = math.radians(196.0), math.radians(16.0)
    nrm = np.array([math.sin(az) * math.cos(el), math.sin(el),
                    math.cos(az) * math.cos(el)])
    nrm /= np.linalg.norm(nrm)
    uax = np.cross(nrm, [0.0, 0.0, 1.0])
    uax /= np.linalg.norm(uax)
    vax = np.cross(nrm, uax)
    vax /= np.linalg.norm(vax)
    C = np.array([-30.0, 80.0, 10.0])
    turns, r0, r1 = 4.5, 7.0, 28.0
    # the run's own directions, so each link can be turned from its hanging
    # orientation into its place on the spiral
    cpts, ctang, _ = build_pendant.chain_path(len(links),
                                              start_y=build_pendant.BORE_Y
                                              + build_pendant.JUMPER_OD / 2)
    out = Mesh()
    for (name, v0, vc, t0, tc) in mesh.parts:
        V = mesh.v[v0:v0 + vc]
        Nv = mesh.n[v0:v0 + vc]
        tris = mesh.t[t0:t0 + tc] - v0
        if name in index:
            i = index[name]
            f = i / n
            th = 2.0 * math.pi * turns * f
            r = r0 + (r1 - r0) * f
            radial = math.cos(th) * uax + math.sin(th) * vax
            tang = -math.sin(th) * uax + math.cos(th) * vax
            tg = np.r_[ctang[i], 0.0]
            tg /= np.linalg.norm(tg)
            e2_old = (np.cross(tg, [0.0, 0.0, 1.0]) if i % 2 == 0
                      else np.array([0.0, 0.0, 1.0]))
            e2_old /= np.linalg.norm(e2_old)
            Mold = np.stack([tg, e2_old, np.cross(tg, e2_old)], 1)
            e2_new = radial if i % 2 == 0 else nrm
            Mnew = np.stack([tang, e2_new, np.cross(tang, e2_new)], 1)
            R = Mnew @ Mold.T
            c = V.mean(0)
            V = (V - c) @ R.T + C + r * radial
            Nv = Nv @ R.T
        else:
            d = np.zeros(3)
            for pref, dd in rules:
                if name.startswith(pref):
                    d = np.asarray(dd, float)
                    break
            V = V + d
        out.add_raw(name, V, Nv, tris, mesh.m[t0:t0 + tc])
    return out.build()


def main(argv):
    want = argv or ["pendant", "vest", "exploded", "internal"]
    t0 = time.time()
    print("building geometry")
    pendant = build_pendant.build().build()
    vest = build_vest.build().build()
    # phase 5: no display form in any product view. The vest is a rigid cast gel
    # and stands on its own, and the form's shoulder no longer pokes through the
    # gel at the top left of the rear view.
    vest_form = vest

    if "pendant" in want:
        for name, (az, el, d, tgt) in PENDANT_VIEWS:
            path = os.path.join(OUT, f"pendant-{name}.png")
            print(f"[pendant] {name}")
            # phase 11: the two views that need 3x supersampling are drawn in
            # row tiles, so no single render runs over 90 s. Same camera, same
            # 1600 x 2000, same 4800 x 6000 samples: only the drawing order
            # changes. Phase 11b: 208 links instead of 125 add 47 % more
            # triangles, so the split is four tiles and not three.
            if name in ("01-front", "05-closeup-bezel-emblem"):
                img = render_tiles(pendant, cam(az, el, d, tgt), W, H, ss=3,
                                   tiles=4, label=f"pendant {name}")
            else:
                img = render(pendant, cam(az, el, d, tgt), W, H, ss=2,
                             label=f"pendant {name}")
            save_png(img, path)

    if "vest" in want:
        for name, (az, el, d, tgt) in VEST_VIEWS:
            if isinstance(tgt, str):
                tgt = tuple(build_vest.point_u(-190.0, 150.0))
            path = os.path.join(OUT, f"vest-{name}.png")
            print(f"[vest] {name}")
            save_png(render(vest_form, cam(az, el, d, tgt), W, H, ss=2,
                            label=f"vest {name}",
                            shadow_bias=0.022 if name.startswith("06") else None),
                     path)

    if "exploded" in want:
        print("[pendant] exploded")
        pe = exploded_pendant(pendant, PENDANT_EXPLODE)
        save_png(render(pe, cam(196, 16, 420, (-34, 26, 2)), W, H, ss=2,
                        label="pendant exploded"),
                 os.path.join(OUT, "pendant-08-exploded.png"))
        print("[vest] exploded")
        ve = shifted_copy(vest, VEST_EXPLODE)
        save_png(render(ve, cam(24, 10, 1560, (0, 172, 0)), W, H, ss=2,
                        label="vest exploded"),
                 os.path.join(OUT, "vest-08-exploded.png"))

    if "internal" in want:
        # the cover glass is left unbuilt, so the inside of the window is open:
        # guide, lit emblem, board with its parts and the cell are all visible
        print("[pendant] internal (cover glass off)")
        pi = build_pendant.build(with_back=True).build()
        pi = filtered_copy(pi, ["PN-02 glass", "PN-03 light guide", "PN-03 emblem"])
        save_png(render(pi, cam(22, 16, 92, (0, 25, 0)), W, H, ss=2,
                        label="pendant internal"),
                 os.path.join(OUT, "pendant-09-internal.png"))
        print("[vest] internal (front gel sheets removed)")
        vi = filtered_copy(vest, ["V-01 front panel gel", "V-01 front panel rib",
                                  "V-01 front panel liner", "V-01 front panel binder",
                                  # phase 6: the module's shell and cover are left out
                                  # so its board, connectors and cell are the subject
                                  "V-20 cover", "V-20 shell", "V-20 gasket", "V-20 wall"])
        save_png(render(vi, cam(14, 7, 900, (0, 172, 90)), W, H, ss=2,
                        label="vest internal"),
                 os.path.join(OUT, "vest-09-internal.png"))

    print(f"done in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main(sys.argv[1:])
