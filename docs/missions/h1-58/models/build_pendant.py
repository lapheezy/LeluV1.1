"""H1.58 LÉLU EEG pendant: assembled low-detail model, from docs/missions/h1-38.

Dimensions come from EEG-PENDANT-SPEC.md. Each number below names the row it
uses, and the basis label used by H1.38 is repeated in the comment:
  observed  = read off the reference photograph
  derived   = computed from cited rows here in the model
  proposed  = H1.38 design decision
  unresolved= the rows do not agree, or nobody has measured it

Run:  python3 build_models.py pendant --width 1600 --height 2000
"""

import math
import sys

import numpy as np

from lelu_geometry import (box, cylinder, fan_normal, loft, loop_normals, offset_loop,
                           poly_above, resample_loop, ribbon, ring_strip, teardrop_loop,
                           torus, write_glb)
from lelu_render import MAT, Camera, Mesh, render, save_png

# ---------------------------------------------------------------------------
# rows (mm) from EEG-PENDANT-SPEC.md section 2
# ---------------------------------------------------------------------------
H = 40.0          # dim-proposed-height        proposed
W = 25.0          # dim-proposed-width         proposed (0.63 observed ratio)
D = 9.5           # dim-proposed-depth         proposed
BEZEL = 1.6       # dim-proposed-bezel         proposed
GLASS_T = 0.7     # dim-proposed-glass         proposed
GLASS_PROUD = 0.4  # dim-glass-proud           proposed
DOME_RISE = 1.3   # dim-glass-rise             computed
CAVITY = 7.25     # dim-cavity-depth          computed
BACKPLATE = 1.1   # dim-back-plate            proposed
SEAT = 0.7 - GLASS_PROUD          # derived: glass sits 0.3 below the bezel face
RIM_Z = (D / 2) - SEAT + GLASS_T  # derived: glass rim, 0.4 mm proud (5.15)
APEX_Z = (D / 2) + DOME_RISE      # derived: dome apex 1.3 above the bezel face
BAND_Y = 16.8     # dim-window-height 23.1 less the 39.9 top -> derived band line
PAD_LEN = 16.8    # dim-pad-length            proposed
PAD_W = 8.0       # dim-pad-width             proposed
PAD_PROUD = 1.2   # dim-pad-proud-proposed    proposed
MOD_H = 11.2      # dim-module-height         proposed
MOD_W = 12.5      # dim-module-width          proposed (wider than the depth: flagged)
MOD_PROUD = 1.6   # dim-module-proud-proposed proposed
BUTTON_D = 6.0    # dim-button-dia            proposed
BAIL_W = 8.5      # dim-bail-width            proposed
BAIL_BORE = 1.8   # dim-bail-bore            proposed
JUMPER_OD = 6.0   # dim-jumper-od             proposed
EYELET_OD = 4.0   # dim-eyelet-od             proposed
LINK_L = 4.0      # dim-link-length           proposed
LINK_W = 3.0      # derived: 4.0 outer length by 3.0 outer width
LINK_WIRE = 1.2   # dim-link-wire-proposed    proposed
CHAIN_L = 500.0   # dim-chain-length-proposed proposed
CONTACT_D = 3.0   # dim-contact-dia           proposed


def dome(mesh, name, poly2, z_rim, z_apex, mat, rings=9):
    """Domed grid from a closed 2D loop up to an apex."""
    c = poly2.mean(0)
    S = np.linspace(1.0, 0.03, rings)
    rows = []
    for s in S:
        pts = c + (poly2 - c) * s
        z = z_rim + (z_apex - z_rim) * (1 - s * s)
        rows.append(np.hstack([pts, np.full((len(pts), 1), z)]))
    P = np.stack(rows)
    P = np.concatenate([P, P[:, :1]], 1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid(name, P, N, mat)
    fan_normal(mesh, name + "_apex", P[-1, :-1], [0, 0, 1], mat)


def wall_part(mesh, name, run, nrms, proud, half_depth, mat):
    """A pad that follows the body wall: outer face, two z rims, two end caps."""
    run = np.asarray(run, float)[:, :2]
    nrms = np.asarray(nrms, float)[:, :3]
    outer = run + nrms[:, :2] * proud
    for z in (-half_depth, half_depth):
        q = []
        for i in range(len(run) - 1):
            q.append([np.r_[run[i], z], np.r_[run[i + 1], z],
                      np.r_[outer[i + 1], z], np.r_[outer[i], z]])
        mesh.add_flat_quads(name + "_rim", np.array(q), mat)
    faces = np.stack([np.hstack([outer, np.full((len(run), 1), -half_depth)]),
                      np.hstack([outer, np.full((len(run), 1), half_depth)])], 1)
    Nr = np.repeat(nrms[:, None, :], 2, axis=1) * np.array([1.0, 1.0, 0.0])
    mesh.add_grid(name, faces, Nr, mat)
    mesh.add_flat_quads(name + "_end0",
                        np.array([[np.r_[run[0], -half_depth], np.r_[outer[0], -half_depth],
                                   np.r_[outer[0], half_depth], np.r_[run[0], half_depth]]]), mat)
    mesh.add_flat_quads(name + "_end1",
                        np.array([[np.r_[run[-1], half_depth], np.r_[outer[-1], half_depth],
                                   np.r_[outer[-1], -half_depth], np.r_[run[-1], -half_depth]]]), mat)


def pendant_runs(outline, nrms):
    """The wall runs the pad and the module sit on, from their stated spans."""
    pad = [(outline[:, 0] < 0) & (outline[:, 1] > 20.0) & (outline[:, 1] < 20.0 + PAD_LEN)]
    mod = [(outline[:, 0] > 0) & (outline[:, 1] > 15.0) & (outline[:, 1] < 15.0 + MOD_H)]
    out = []
    for mask in (pad, mod):
        idx = np.sort(np.where(mask[0])[0])
        n3 = np.hstack([nrms[idx], np.zeros((len(idx), 1))])
        out.append((outline[idx], n3))
    return out


def chain_path(n_links):
    """500 mm necklace: an oval 30 x 115.5 mm whose perimeter is 500 mm."""
    a, b = 30.0, 115.5
    t = np.linspace(0, 2 * math.pi, 2000)
    p = np.stack([a * np.sin(t), 162.5 - b * np.cos(t)], 1)
    seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    total = s[-1]
    ts = np.interp(np.linspace(0, total * (1 - 1e-6), n_links), s, t)
    pts = np.stack([a * np.sin(ts), 162.5 - b * np.cos(ts)], 1)
    tang = np.stack([a * np.cos(ts), b * np.sin(ts)], 1)
    tang /= np.linalg.norm(tang, axis=1, keepdims=True)
    return np.hstack([pts, np.zeros((len(pts), 1))]), tang, total


def build(with_full_chain=True, with_back=True):
    m = Mesh()
    outline = teardrop_loop()
    nrms = loop_normals(outline)
    zf, zb = D / 2, -D / 2

    # 1. frame wall: sharp front edge, 0.8 mm rounded back edge (derived)
    bevel = 0.8
    zs = [zf, 2.4, 0.0, -2.4, zb + bevel, zb + 0.6, zb + 0.3, zb + 0.1, zb]
    offs = [0.0, 0.0, 0.0, 0.0, 0.0,
            bevel - math.sqrt(max(0.0, bevel ** 2 - 0.6 ** 2)),
            bevel - math.sqrt(max(0.0, bevel ** 2 - 0.3 ** 2)),
            bevel - math.sqrt(max(0.0, bevel ** 2 - 0.1 ** 2)),
            bevel]
    loft(m, "PN-01 frame wall", outline, zs, offs, MAT["copper_brushed"])

    # 2. window ring and bezel face
    win2 = offset_loop(outline, BEZEL)
    win2[:, 1] = np.clip(win2[:, 1], BAND_Y, H - 0.1)
    ring_strip(m, "PN-01 bezel face",
               np.hstack([outline, np.full((len(outline), 1), zf)]),
               np.hstack([win2, np.full((len(win2), 1), zf)]), MAT["copper_brushed"])

    # 3. cavity: rebate to the glass seat, then the wall and the floor
    loft(m, "PN-01 cavity wall", win2, [zf, zf - SEAT, 0.0, -1.8, -2.8],
         [0, 0, 0, 0, 0], MAT["copper_cavity"], inward=True)
    if with_back:      # the cutaway view leaves the cavity open to show its contents
        fan_normal(m, "PN-01 cavity floor",
                   np.hstack([win2, np.full((len(win2), 1), -2.8)]), [0, 0, 1],
                   MAT["charcoal"])

    # 4. rear rim and back plate
    back2 = offset_loop(outline, bevel)
    plate2 = offset_loop(outline, bevel + 0.2)
    if with_back:
        ring_strip(m, "PN-01 rear rim",
                   np.hstack([back2, np.full((len(back2), 1), zb)]),
                   np.hstack([plate2, np.full((len(plate2), 1), zb)]), MAT["copper_dark"])
        loft(m, "PN-29 back plate rim", plate2, [zb, zb + BACKPLATE], [0, 0], MAT["copper_dark"])
        fan_normal(m, "PN-29 back plate",
                   np.hstack([plate2, np.full((len(plate2), 1), zb)]), [0, 0, -1],
                   MAT["copper_dark"])

    # 5. inset glass: seat, rim wall, domed front
    pane2 = poly_above(win2, BAND_Y + 1e-6)
    fan_normal(m, "PN-02 glass seat",
               np.hstack([pane2, np.full((len(pane2), 1), zf - SEAT)]), [0, 0, 1],
               MAT["glass_black"])
    loft(m, "PN-02 glass rim", pane2, [zf - SEAT, RIM_Z], [0, 0], MAT["glass_black"])
    dome(m, "PN-02 glass dome", pane2, RIM_Z, APEX_Z, MAT["glass_black"])

    # 6. light guide and the electronics mass inside the cavity
    c = pane2.mean(0)
    guide2 = c + (pane2 - c) * 0.93
    loft(m, "PN-03 light guide", guide2, [zf - SEAT - 0.05, zf - SEAT - 0.85], [0, 0],
         MAT["glass_black"])
    box(m, "PN-05 main PCB", (0, 26, 1.9), (18, 12, 0.8), MAT["pcb"])
    box(m, "PN-11 pouch cell", (0, 26.5, -0.6), (20, 14, 4.0), MAT["battery"])

    # 7. sensor pad (left wall) and reference contact
    (pad_run, pad_n), (mod_run, mod_n) = pendant_runs(outline, nrms)
    wall_part(m, "PN-12 sensor pad", pad_run, pad_n, PAD_PROUD, PAD_W / 2,
              MAT["copper_satin"])
    pn = pad_n[len(pad_run) // 2]
    pn = pn / np.linalg.norm(pn)
    pc = np.r_[pad_run[len(pad_run) // 2], 0.0] + pn * PAD_PROUD
    cylinder(m, "PN-13 gold contact", pc, pc + pn * 0.08, CONTACT_D / 2, MAT["gold"],
             seg=28, caps=True)

    # 8. module (right wall), button and two fasteners
    wall_part(m, "PN-20 module", mod_run, mod_n, MOD_PROUD, MOD_W / 2, MAT["copper_satin"])
    mi = len(mod_run) // 2
    mn = mod_n[mi] / np.linalg.norm(mod_n[mi])
    mc = np.r_[mod_run[mi], 0.0] + mn * MOD_PROUD
    cylinder(m, "PN-21 button", mc + mn * 0.0, mc + mn * 0.8, BUTTON_D / 2, MAT["black_soft"],
             seg=28, dome=0.5)
    for k, sgn in ((-1, -1), (1, 1)):
        mc2 = mc + np.array([0, sgn * 4.0, 0])
        cylinder(m, "PN-22 fastener", mc2, mc2 + mn * 0.45, 1.0, MAT["steel"], seg=14)

    # 9. bail, eyelet and jumper ring
    box(m, "PN-23 bail foot", (0, 39.6, 0), (BAIL_W, 4.2, 1.6), MAT["copper_satin"])
    for sx in (-1, 1):
        box(m, "PN-23 bail post", (sx * (BAIL_W / 2 - 0.65), 42.0, 0), (1.3, 9.0, 1.6),
            MAT["copper_satin"])
    box(m, "PN-23 bail top", (0, 45.2, 0), (BAIL_W, 1.7, 1.6), MAT["copper_satin"])
    # bore between the foot (top 41.7) and the top bar (bottom 44.35) = 2.65 mm
    ring_y = 41.7 + (44.35 - 41.7) / 2.0
    torus(m, "PN-24 jumper ring", (0, ring_y, 0), [1, 0, 0], [0, 1, 0],
          (JUMPER_OD - LINK_WIRE) / 2, (JUMPER_OD - LINK_WIRE) / 2,
          LINK_WIRE / 2, MAT["copper_dark"])
    torus(m, "PN-25 eyelet", (0, 41.0, -4.6), [1, 0, 0], [0, 1, 0],
          (EYELET_OD - 1.2) / 2, (EYELET_OD - 1.2) / 2, 0.6, MAT["copper_dark"])

    # 10. chain: 500 mm, 4 mm links, 1.2 mm wire (500 / 4 = 125 links)
    pts, tang, total = chain_path(int(round(CHAIN_L / LINK_L)))
    t = np.array([0.0, -1.0, 0.0])
    for i in range(len(pts)):
        tg = np.r_[tang[i], 0.0]
        tg /= np.linalg.norm(tg)
        perp = np.cross(tg, [0, 0, 1.0])
        e2 = perp if i % 2 == 0 else np.array([0.0, 0.0, 1.0])
        torus(m, f"PN-27 chain link {i:03d}", pts[i], tg, e2,
              (LINK_L - LINK_WIRE) / 2, (LINK_W - LINK_WIRE) / 2, LINK_WIRE / 2,
              MAT["copper_dark"], nu=12, nv=6)
    return m


def scene():
    return dict(target=(0.0, 32.0, 0.0), dist=142.0, az=20.0, el=8.0, fov=30.0)


def camera(W, H, target=None, dist=None, az=None, el=None, fov=None):
    s = scene()
    target = np.array(target if target is not None else s["target"], float)
    dist = dist if dist is not None else s["dist"]
    az = math.radians(az if az is not None else s["az"])
    el = math.radians(el if el is not None else s["el"])
    fov = fov if fov is not None else s["fov"]
    eye = target + dist * np.array([math.sin(az) * math.cos(el),
                                    math.sin(el),
                                    math.cos(az) * math.cos(el)])
    return Camera(eye, target, fov=fov)


def main(argv):
    W = 1600
    Hh = 2000
    ss = 2
    out = "pendant-assembled.png"
    for i, a in enumerate(argv):
        if a == "--width":
            W = int(argv[i + 1])
        if a == "--height":
            Hh = int(argv[i + 1])
        if a == "--ss":
            ss = int(argv[i + 1])
        if a == "--out":
            out = argv[i + 1]
    m = build().build()
    cam = camera(W, Hh)
    img = render(m, cam, W, Hh, ss=ss, label="pendant")
    save_png(img, out)
    return m


if __name__ == "__main__":
    main(sys.argv[1:])
