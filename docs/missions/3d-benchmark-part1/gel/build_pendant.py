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
                           poly_above, poly_below, resample_loop, ribbon, ring_strip,
                           teardrop_loop, torus, write_glb)
from lelu_render import HALO_STEPS, MAT, Camera, Mesh, render, save_png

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
PAD_PROUD = 1.10  # part 2: 1.2 was rejected because the pad read as a
#                   card. With the wall run measured and the pad 16.8 x 8.0, a
#                   1.10 mm stand-off reads as a sensor pod and stays inside the
#                   25 mm silhouette. Was 0.45 (dim-pad-proud-proposed) (1.2 read as a card
#                   standing off the wall: from the rear and in the bail close-up
#                   its edge appeared as a pale flap outside the 25 mm silhouette)
MOD_H = 11.2      # dim-module-height         proposed
MOD_W = 12.5      # dim-module-width          proposed
MOD_SETBACK = 0.06  # phase 5 decision 1: the module is inside the body and its
#                   rear face is flush with the back plate; 0.06 mm keeps the two
#                   faces from being coplanar, which is all "flush" needs
BUTTON_D = 6.0    # dim-button-dia            proposed
BAIL_W = 8.5      # dim-bail-width            proposed
BAIL_BORE = 1.8   # dim-bail-bore             proposed
JUMPER_OD = 6.0   # dim-jumper-od             proposed
LINK_L = 4.0      # dim-link-length           proposed
LINK_W = 3.0      # derived: 4.0 outer length by 3.0 outer width
LINK_WIRE = 1.2   # dim-link-wire-proposed    proposed
# phase 11b: the links were spaced 4.0 mm apart, which is their own outer
# length, so no ring could pass through its neighbour and the chain read as a
# row of touching washers. A ring of 4.0 x 3.0 on 1.2 wire threads the next
# when the pitch is 2.4 mm (LINK_L - LINK_WIRE - 0.4), so 500 mm carries 208
# links, not 125. Pitch and count are derived, not a spec row.
LINK_PITCH = 2.4  # derived: 4.0 link on 1.2 wire, rings threaded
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


def slab(mesh, name, run, nrms, proud, ylen, depth, mat):
    """A raised slab on a side wall, sunk 0.4 mm into it so no face is coplanar.

    An earlier wall-following pad left its outer face and the body wall a hair
    apart and printed a moire hatch; a solid box cannot do that.
    """
    run = np.asarray(run, float)[:, :2]
    nrms = np.asarray(nrms, float)[:, :3]
    outer = run + nrms[:, :2] * proud
    inner = run - nrms[:, :2] * 0.06
    for z in (-depth / 2, depth / 2):
        q = []
        for i in range(len(run) - 1):
            q.append([np.r_[inner[i], z], np.r_[inner[i + 1], z],
                      np.r_[outer[i + 1], z], np.r_[outer[i], z]])
        mesh.add_flat_quads(name + "_rim", np.array(q), mat)
    faces = np.stack([np.hstack([outer, np.full((len(run), 1), -depth / 2)]),
                      np.hstack([outer, np.full((len(run), 1), depth / 2)])], 1)
    Nr = np.repeat(nrms[:, None, :], 2, axis=1) * np.array([1.0, 1.0, 0.0])
    mesh.add_grid(name, faces, Nr, mat)
    mesh.add_flat_quads(name + "_end0",
                        np.array([[np.r_[run[0], -depth / 2], np.r_[outer[0], -depth / 2],
                                   np.r_[outer[0], depth / 2], np.r_[run[0], depth / 2]]]), mat)
    mesh.add_flat_quads(name + "_end1",
                        np.array([[np.r_[run[-1], depth / 2], np.r_[outer[-1], depth / 2],
                                   np.r_[outer[-1], -depth / 2], np.r_[run[-1], -depth / 2]]]), mat)
    i = len(run) // 2
    p = np.asarray(run[i], float)[:2]
    n = np.asarray(nrms[i], float)[:3]
    n = n / (np.linalg.norm(n) + 1e-12)
    return np.array([float(p[0]), float(p[1]), 0.0]), n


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


BORE_Y = 43.9          # bore centre: on the eye's arc centre (45.9 - 2.0), derived
BORE_R = BAIL_BORE / 2  # 0.9 mm, dim-bail-bore


def plate_loop(hb, ht, y0, y1, rt, n_side=8, n_arc=24):
    """A tapered plate with a rounded top: the bail strap seen face on."""
    yc = y1 - rt
    pts = []
    for i in range(n_side):
        f = i / n_side
        pts.append((hb + (ht - hb) * f, y0 + (yc - y0) * f))
    for i in range(n_arc):
        a = math.pi * i / n_arc
        pts.append((ht * math.cos(a), yc + rt * math.sin(a)))
    for i in range(n_side):
        f = i / n_side
        pts.append((-ht + (hb - ht) * f, yc + (y0 - yc) * f))
    loop = np.array(pts, float)
    return loop


def radial_pair(outer, centre, inner_r, n=96):
    """Cast n rays from the bore centre: outer plate edge and bore edge on each."""
    ang = np.linspace(0, 2 * math.pi, n, endpoint=False)
    d = np.stack([np.cos(ang), np.sin(ang)], 1)
    P = outer - centre
    E = np.roll(outer, -1, 0) - outer
    den = d[:, None, 0] * E[None, :, 1] - d[:, None, 1] * E[None, :, 0]
    num = P[None, :, 0] * E[None, :, 1] - P[None, :, 1] * E[None, :, 0]
    safe = np.abs(den) < 1e-12
    t = np.where(safe, -1.0, num / np.where(safe, 1.0, den))
    t = np.where(t > 1e-6, t, np.inf)
    return t.min(1), d


def rounded_section(hw, hd, r, m=3):
    """A closed rounded rectangle in (u, v): the bail strap cross-section."""
    pts = []
    for cu, cv, a0 in ((hw - r, hd - r, 0.0), (-(hw - r), hd - r, 0.5 * math.pi),
                       (-(hw - r), -(hd - r), math.pi), (hw - r, -(hd - r), 1.5 * math.pi)):
        for i in range(m + 1):
            a = a0 + 0.5 * math.pi * i / m
            pts.append((cu + r * math.cos(a), cv + r * math.sin(a)))
    return np.array(pts)


def bail(mesh):
    """PN-23: one bent copper strap, 8.5 mm wide, with the real 1.8 mm bore.

    The strap starts 7 mm inside the shoulder (full 5.1 mm section, so the join
    with the body is buried, not a fin) and tapers to the 3.2 mm eye. The eye is
    one solid: chamfered outer wall, bore wall and a face at each side.
    """
    hw = BAIL_W / 2
    # phase 8: the strap used to start at y 30.5, 9 mm down inside the cavity,
    # so the cutaway view showed it as a copper tongue hanging under the top
    # wall. It now starts at 39.0, on the body's top wall, and a root pad fills
    # the join; nothing of the bail is inside the cavity.
    top = np.array([39.0, 39.5, 39.9, 40.2, 40.35, 40.4])
    depth = np.array([3.90, 3.45, 2.90, 2.35, 2.00, 1.80])
    rows = []
    for y, hd in zip(top, depth):
        sec = rounded_section(hw, hd, min(hd * 0.72, 1.35), m=5)
        rows.append(np.hstack([sec[:, :1], np.full((len(sec), 1), y), sec[:, 1:]]))
    P = np.stack(rows)
    P = np.concatenate([P, P[:, :1]], 1)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    rad = P[..., [0, 2]]
    sgn = np.sign(N[..., 0] * rad[..., 0] + N[..., 2] * rad[..., 1])
    sgn[sgn == 0] = 1
    N *= sgn[..., None]
    mesh.add_grid("PN-23 bail strap", P, N, MAT["copper_satin"])
    # the root pad: 6.6 x 2.4 x 6.2, buried in the 25 mm body's top wall, so the
    # strap meets a solid mount instead of a knife edge
    box(mesh, "PN-23 bail root pad", (0.0, 39.3, 0.0), (6.6, 2.4, 6.2),
        MAT["copper_satin"])

    outer = plate_loop(hw, 3.4, 39.8, 45.9, 2.0)
    centre = np.array([0.0, BORE_Y])
    tmin, d = radial_pair(outer, centre, BORE_R, 96)
    z_half, ch = 1.6, 0.35

    def ring(z, inset, r):
        o = centre + d * (tmin - inset)[:, None]
        return np.hstack([o, np.full((96, 1), z)])

    rings = [ring(-z_half, 0.0, 0), ring(-z_half + 0.28, ch, 0),
             ring(z_half - 0.28, ch, 0), ring(z_half, 0.0, 0)]
    P = np.stack(rings)
    N = np.cross(np.gradient(P, axis=1), np.gradient(P, axis=0))
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    radial = np.broadcast_to(d, (4, 96, 2))
    sgn = np.sign((N[:, :, 0] * radial[:, :, 0] + N[:, :, 1] * radial[:, :, 1]))
    sgn[sgn == 0] = 1
    N *= sgn[:, :, None]
    mesh.add_grid("PN-23 bail", P, N, MAT["copper_satin"])

    # bore wall: a cylinder from face to face at the bore radius
    arc = np.linspace(0, 2 * math.pi, 96, endpoint=False)
    cir = np.stack([np.cos(arc), np.sin(arc)], 1) * BORE_R + centre
    Pb = np.stack([np.hstack([cir, np.full((96, 1), z)]) for z in (-z_half, z_half)])
    Nb = np.stack([np.hstack([-np.stack([np.cos(arc), np.sin(arc)], 1),
                             np.zeros((96, 1))]) for _ in range(2)])
    mesh.add_grid("PN-23 bore wall", Pb, Nb, MAT["copper_satin"])

    face_out = centre + d * (tmin - ch)[:, None]
    face_in = centre + d * BORE_R
    for z in (-z_half, z_half):
        ring_strip(mesh, "PN-23 bail face",
                   np.hstack([face_out, np.full((96, 1), z)]),
                   np.hstack([face_in, np.full((96, 1), z)]), MAT["copper_satin"])


def emblem(mesh, centre, z):
    """PN-03 emblem: triangle, circle and bar, cyan at the apex, violet at base.

    Height 15.55 mm is derived from dim-ratio-emblem 0.72 x the 21.6 mm window.
    The three element sizes are proposed to fit inside the 17.4 mm low window.

    Phase 6: each element is drawn as four steps of growing size and falling
    emission, behind the core, so the edge is a ramp from the lit colour to the
    dark glass. Two steps read as a fringe; four read as a glow.
    """
    # phase 8: the emblem sat 1.1 mm too high. Measured: the triangle's apex was
    # at y 39.53 and its outer halo band at 40.73, past the window's 39.9 top and
    # past the 25 x 40 body, so a cyan tip showed on the bezel in the close-up.
    # The element is 0.90 x and 0.5 mm lower now: apex 38.25, halo inside the
    # window. Height 14.0 mm, 0.65 x the 21.6 mm window.
    S = 0.90
    cy = float(centre[1]) - 0.5
    tri_h, gap, circ_d, bar_h, bar_w, tri_w = (5.6 * S, 1.0 * S, 6.0 * S,
                                               1.95 * S, 12.0 * S, 8.4 * S)
    apex = cy + 7.775 * S
    tri = np.array([[0.0, apex, z], [tri_w / 2, apex - tri_h, z],
                    [-tri_w / 2, apex - tri_h, z]])
    cc = np.array([0.0, apex - tri_h - gap - circ_d / 2])
    by = cc[1] - circ_d / 2 - gap
    bar = np.array([[bar_w / 2, by, z], [-bar_w / 2, by, z],
                    [-bar_w / 2, by - bar_h, z], [bar_w / 2, by - bar_h, z]])
    a = np.linspace(0, 2 * math.pi, 40, endpoint=False)

    # phase 8: the glow is 16 concentric BANDS per element, drawn as annuli on
    # one plane 1 um in front of the core. Flat filled plates could not work:
    # the space between the light guide's front face (4.40) and the glass seat
    # (4.45) is 0.05 mm, so a stack of filled rings either sat inside the guide
    # (and vanished) or in front of the core (and hid it). Annuli tile the area
    # around the core with no overlap, so one plane is enough, and the emission
    # falls by a few per cent per band: a ramp, not four plates.
    ctr = tri.mean(0)

    def tri_at(u):
        sc = 1.0 + 0.34 * u
        return ctr + (tri - ctr) * np.array([sc, 1.0 + 0.30 * u, 1.0])

    # behind the cores (so a neighbour's core always wins) and in front of the
    # guide face. The bands do not overlap each other, so one plane is enough.
    zf8 = z - 0.0015
    for k in range(HALO_STEPS):
        u0, u1 = k / (HALO_STEPS - 1), (k + 1) / (HALO_STEPS - 1)
        a_in = tri_at(u0).copy(); a_in[:, 2] = zf8
        a_out = tri_at(u1).copy(); a_out[:, 2] = zf8
        ring_strip(mesh, f"PN-03 emblem triangle glow {k:02d}", a_out, a_in,
                   MAT[f"emblem_cyan_halo{k:02d}"])
    mesh.add_flat_tris("PN-03 emblem triangle", tri[None], MAT["emblem_cyan"])

    def circ(r):
        return np.stack([cc[0] + np.cos(a) * r, cc[1] + np.sin(a) * r,
                         np.full_like(a, zf8)], 1)

    for k in range(HALO_STEPS):
        u0, u1 = k / (HALO_STEPS - 1), (k + 1) / (HALO_STEPS - 1)
        ring_strip(mesh, f"PN-03 emblem circle glow {k:02d}",
                   circ(circ_d / 2 + 1.60 * u1), circ(circ_d / 2 + 1.60 * u0),
                   MAT[f"emblem_violet_halo{k:02d}"])
    disc = np.stack([cc[0] + np.cos(a) * circ_d / 2, cc[1] + np.sin(a) * circ_d / 2,
                     np.full_like(a, z)], 1)
    fan_normal(mesh, "PN-03 emblem circle", disc, [0, 0, 1], MAT["emblem_violet"])

    cyb = (by + by - bar_h) / 2

    def bar_at(dw, dh):
        return np.array([[bar_w / 2 + dw, by + dh, zf8], [-bar_w / 2 - dw, by + dh, zf8],
                         [-bar_w / 2 - dw, by - bar_h - dh, zf8],
                         [bar_w / 2 + dw, by - bar_h - dh, zf8]])

    for k in range(HALO_STEPS):
        u0, u1 = k / (HALO_STEPS - 1), (k + 1) / (HALO_STEPS - 1)
        ring_strip(mesh, f"PN-03 emblem bar glow {k:02d}",
                   bar_at(1.70 * u1, 0.88 * u1), bar_at(1.70 * u0, 0.88 * u0),
                   MAT[f"emblem_violet_halo{k:02d}"])
    mesh.add_flat_quads("PN-03 emblem bar", bar[None], MAT["emblem_violet"])


def chain_path(n_links, start_y=47.0):
    """500 mm necklace: an oval loop whose perimeter is exactly 500 mm.

    Half-width 58 mm is the width the loop needs to sit around a neck; the
    half-height then follows from the stated 500 mm length.
    """
    a = 58.0
    lo, hi = 20.0, 260.0
    for _ in range(80):
        mid = (lo + hi) / 2
        if math.pi * (3 * (a + mid) - math.sqrt((3 * a + mid) * (a + 3 * mid))) < CHAIN_L:
            lo = mid
        else:
            hi = mid
    b = (lo + hi) / 2
    t = np.linspace(0, 2 * math.pi, 2000)
    p = np.stack([a * np.sin(t), start_y + b - b * np.cos(t)], 1)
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
    # phase 8: the back edge rounds INWARD, like the front bezel. The offsets
    # were positive, so the wall flared 0.8 mm out at the back face and the rear
    # rim, the back plate and the gasket all sat outside the 25 x 40 mm body.
    offs = [0.0, 0.0, 0.0, 0.0, 0.0,
            -(bevel - math.sqrt(max(0.0, bevel ** 2 - 0.6 ** 2))),
            -(bevel - math.sqrt(max(0.0, bevel ** 2 - 0.3 ** 2))),
            -(bevel - math.sqrt(max(0.0, bevel ** 2 - 0.1 ** 2))),
            -bevel]
    loft(m, "PN-01 frame wall", outline, zs, offs, MAT["copper_brushed"])

    # 2. window ring and bezel face
    # phase 7: BEZEL is the width of the copper border, so the window edge is
    # INWARD from the outline. The offset was positive, which put the window ring
    # 1.6 mm outside the body: the bezel face, the glass (xmax 14.09), the light
    # guide (14.51) and the cavity wall all overhung the 25 mm body, and the
    # guide's edge showed past the frame wall in the side view.
    win2 = offset_loop(outline, -BEZEL)
    win2[:, 1] = np.clip(win2[:, 1], BAND_Y, H - 0.1)
    ring_strip(m, "PN-01 bezel face",
               np.hstack([outline, np.full((len(outline), 1), zf)]),
               np.hstack([win2, np.full((len(win2), 1), zf)]), MAT["copper_brushed"])

    # 2a. front face below the window: without it the window's lower edge opened
    #     into the empty shell and read as a black band under the glass
    lower = poly_below(outline, BAND_Y)
    if lower is not None and len(lower) > 2:
        fan_normal(m, "PN-01 lower front face",
                   np.hstack([lower, np.full((len(lower), 1), zf)]), [0, 0, 1],
                   MAT["copper_brushed"])

    # 2b. inner skirt: closes the shell between the outer wall and the cavity
    #     wall, so no cavity part shows at a grazing angle (found in the H1.58
    #     side view: the PCB was visible through the body's side).
    ring_strip(m, "PN-01 inner skirt",
               np.hstack([outline, np.zeros((len(outline), 1))]),
               np.hstack([win2, np.zeros((len(win2), 1))]), MAT["copper_cavity"])

    # 3. cavity: rebate to the glass seat, then the wall and the floor
    loft(m, "PN-01 cavity wall", win2, [zf, zf - SEAT, 0.0, -1.8, -2.8],
         [0, 0, 0, 0, 0], MAT["copper_cavity"], inward=True)
    if with_back:      # the cutaway view leaves the cavity open to show its contents
        fan_normal(m, "PN-01 cavity floor",
                   np.hstack([win2, np.full((len(win2), 1), -2.8)]), [0, 0, 1],
                   MAT["charcoal"])

    # 4. rear rim and back plate
    back2 = offset_loop(outline, -bevel)
    plate2 = offset_loop(outline, -bevel - 0.2)
    if with_back:
        ring_strip(m, "PN-01 rear rim",
                   np.hstack([back2, np.full((len(back2), 1), zb)]),
                   np.hstack([plate2, np.full((len(plate2), 1), zb)]), MAT["copper_dark"])
        loft(m, "PN-29 back plate rim", plate2, [zb, zb + BACKPLATE], [0, 0], MAT["copper_dark"])
        fan_normal(m, "PN-29 back plate",
                   np.hstack([plate2, np.full((len(plate2), 1), zb)]), [0, 0, -1],
                   MAT["copper_dark"])
        # a mark, so the back is not a blank disc (phase 5): a triangle outline
        # and three rules, 0.12 mm off the plate, in the darker copper
        zm = zb - 0.12
        tri_o = np.array([[0.0, 13.8], [4.0, 8.8], [-4.0, 8.8]])
        c_t = tri_o.mean(0)
        tri_i = c_t + (tri_o - c_t) * 0.72
        ring_strip(m, "PN-29 engraved mark",
                   np.hstack([tri_o, np.full((3, 1), zm)]),
                   np.hstack([tri_i, np.full((3, 1), zm)]), MAT["copper_dark"])
        for k, (yy, ww) in enumerate(((6.0, 6.4), (4.6, 4.6), (3.2, 3.4))):
            box(m, "PN-29 mark rule", (0.0, yy, zm + 0.06), (ww, 0.55, 0.12),
                MAT["copper_dark"])

    # 5. inset glass: seat, rim wall, domed front. The material carries a
    #    transmittance, so it is drawn by the glass pass, not the opaque pass.
    pane2 = poly_above(win2, BAND_Y + 1e-6)
    c = pane2.mean(0)
    fan_normal(m, "PN-02 glass seat",
               np.hstack([pane2, np.full((len(pane2), 1), zf - SEAT)]), [0, 0, 1],
               MAT["glass_black"])
    loft(m, "PN-02 glass rim", pane2, [zf - SEAT, RIM_Z], [0, 0], MAT["glass_black"])
    # phase 6: a 0.4 mm copper rebate around the glass rim. The glass is
    # transmissive, so from the side its edge showed the board as a green slot;
    # a metal rebate is how a sealed glass seat is built, and it blocks that view.
    lip_z = 5.75
    ring_strip(m, "PN-01 glass lip", np.hstack([win2, np.full((len(win2), 1), zf)]),
               np.hstack([win2, np.full((len(win2), 1), lip_z)]), MAT["copper_brushed"])
    lip_out = win2 + (win2 - win2.mean(0)) * 0.012
    ring_strip(m, "PN-01 glass lip top",
               np.hstack([win2, np.full((len(win2), 1), lip_z)]),
               np.hstack([lip_out, np.full((len(win2), 1), lip_z)]),
               MAT["copper_brushed"])
    reb = pane2 + (pane2 - pane2.mean(0)) * 0.006
    for k, (za, zb_) in enumerate(((RIM_Z - 0.05, RIM_Z + 0.30),)):
        ring_strip(m, "PN-02 glass rebate",
                   np.hstack([pane2, np.full((len(pane2), 1), za)]),
                   np.hstack([reb, np.full((len(reb), 1), zb_)]),
                   MAT["copper_brushed"])
    dome(m, "PN-02 glass dome", pane2, RIM_Z, APEX_Z, MAT["glass_black"])

    # 6. light guide with the lit emblem, and the electronics mass in the cavity
    guide2 = c + (pane2 - c) * 0.995      # 0.05 mm inside the window edge
    # phase 8: 0.09 mm, not 0.05, so the emblem's halo bands sit in front of the
    # guide face and behind the emblem cores. At 0.05 the bands were level with
    # the guide face and disappeared into it.
    gz0, gz1 = 3.55, zf - SEAT - 0.09          # guide face behind the glass seat
    loft(m, "PN-03 light guide", guide2, [gz0, gz1], [0, 0], MAT["guide_acrylic"])
    # 3 um proud of the guide's top ring: coplanar, the two printed a moire comb
    # along the window's lower edge
    fan_normal(m, "PN-03 light guide face",
               np.hstack([guide2, np.full((len(guide2), 1), gz1 + 0.003)]), [0, 0, 1],
               MAT["guide_face"])
    emblem(m, c, gz1 + 0.02)
    # a board with parts and a connector, not a slab (PN-05)
    box(m, "PN-05 main PCB", (0, 26, 1.9), (15.0, 11.0, 0.8), MAT["pcb"])
    for (bx, by, bw, bh, bz) in ((-4.6, 29.6, 3.2, 2.4, 0.9), (0.4, 30.6, 4.0, 1.6, 1.1),
                                 (4.9, 29.0, 2.6, 3.0, 0.8), (-4.0, 22.4, 2.2, 1.8, 0.7),
                                 (4.4, 22.2, 3.2, 2.0, 0.9)):
        box(m, "PN-05 component", (bx, by, 2.3 + bz / 2), (bw, bh, bz), MAT["charcoal"])
    box(m, "PN-05 flex connector", (0.0, 19.4, 2.3), (7.0, 1.6, 1.2), MAT["black_soft"])
    for k in range(1, 5):
        px = -3.0 + k * 1.5
        box(m, "PN-05 connector pin", (px, 18.4 + 0.0, 2.35), (0.5, 0.8, 0.5), MAT["gold"])

    # a pouch cell with a foil tab and a wrap seam (PN-11), not a plain box
    box(m, "PN-11 pouch cell", (0, 26.5, -0.6), (15.4, 12.6, 3.6), MAT["battery"])
    box(m, "PN-11 cell seam", (0, 26.5, -0.6), (16.4, 13.6, 0.5), MAT["steel"])
    box(m, "PN-11 cell tab", (3.6, 33.6, -0.6), (4.4, 2.4, 0.4), MAT["gold"])
    # gasket land: 0.6 mm silicone under the back plate (dim-gasket)
    ring_strip(m, "PN-30 gasket",
               np.hstack([offset_loop(outline, -1.05), np.full((len(outline), 1), zb + BACKPLATE)]),
               np.hstack([offset_loop(outline, -1.55), np.full((len(outline), 1), zb + BACKPLATE)]),
               MAT["gasket"])

    # 7. sensor pad (left wall) and reference contact
    (pad_run, pad_n), _ = pendant_runs(outline, nrms)
    pc, pn = slab(m, "PN-12 sensor pad", pad_run, pad_n, PAD_PROUD, PAD_LEN, PAD_W,
                  MAT["copper_satin"])
    pc = pc + pn * PAD_PROUD
    cylinder(m, "PN-13 gold contact", pc, pc + pn * 0.08, CONTACT_D / 2, MAT["gold"],
             seg=28, caps=True)

    # 8. module: inside the body, flush with the rear face, 12.5 mm across the
    #    cavity only (phase 5 decision 1). No part of it stands proud of the
    #    front, the sides or the silhouette, and the 9.5 mm body depth is not
    #    changed: contradiction 3 is closed by this, not by a deeper body.
    mz1 = -2.8                            # against the cavity floor
    mz0 = -D / 2 - MOD_SETBACK            # rear face at the back plate
    mcy = 26.5
    box(m, "PN-20 module", (0.0, mcy, (mz0 + mz1) / 2),
        (MOD_W, MOD_H, mz1 - mz0), MAT["copper_satin"])
    # the button is a sealed disc sunk into the rear face, so it does not stand
    # proud either; the two screws are 0.06 mm heads in the same face
    bc = np.array([0.0, mcy - 1.2, 0.0])
    cylinder(m, "PN-21 button", bc + np.array([0, 0, mz0 - 0.05]),
             bc + np.array([0, 0, mz0 + 0.30]), BUTTON_D / 2, MAT["black_soft"], seg=28)
    for sgn in (-1, 1):
        c = np.array([sgn * 4.6, mcy + 3.8, mz0 - 0.02])
        cylinder(m, "PN-22 fastener", c, c + np.array([0.0, 0.0, -0.07]), 0.75,
                 MAT["charcoal"], seg=14)

    # phase 10 (proposed): the rear module panel was a blank plate. A sealed
    # module carries a service port: a raised steel bezel, a USB-C mouth set
    # 0.15 mm back inside it, a gold tongue, and a charge LED above it. The mouth
    # is the USB-C shell size (8.4 x 2.6 mm); the module is 12.5 mm wide and the
    # button and screws already use the top half of the face.
    zp = mz0 - 0.24                      # bezel face stands 0.24 mm proud
    # the bezel is four bars, not a plate, so the mouth reads as an opening
    for bx in (-4.05, 4.05):
        box(m, "PN-20 port bezel", (bx, 22.6, zp + 0.10), (0.50, 2.4, 0.20),
            MAT["steel"])
    for by in (21.55, 23.65):
        box(m, "PN-20 port bezel", (0.0, by, zp + 0.10), (8.6, 0.50, 0.20),
            MAT["steel"])
    box(m, "PN-20 port mouth", (0.0, 22.6, zp + 0.20), (6.9, 1.8, 0.06),
        MAT["black_soft"])
    box(m, "PN-20 port tongue", (0.0, 22.6, zp + 0.22), (4.6, 0.70, 0.05),
        MAT["gold"])
    box(m, "PN-20 charge led", (4.6, 24.7, zp + 0.18), (1.2, 0.8, 0.12),
        MAT["led_glow"])

    # 9. bail: one bent strap with a real 1.8 mm bore, not a frame of boxes
    bail(m)
    # The jumper ring threads the bore: its plane holds the bore axis, and its
    # centre sits one ring radius in front, so the ring's top arc passes through
    # the 1.8 mm bore and nothing else touches the eye.
    ring_r = (JUMPER_OD - LINK_WIRE) / 2
    torus(m, "PN-24 jumper ring", (0, BORE_Y, ring_r), [0, 1, 0], [0, 0, 1],
          ring_r, ring_r, LINK_WIRE / 2, MAT["copper_dark"])
    # phase 5: the separate eyelet is gone. It sat behind the bail, duplicated the
    # jumper ring and read as a blob in the close-up, so the ring through the bore
    # is the only link and the chain hangs from it.

    # 10. chain: 500 mm, 4 mm links, 1.2 mm wire (500 / 4 = 125 links),
    #     hung from the top of the jumper ring
    pts, tang, total = chain_path(int(round(CHAIN_L / LINK_PITCH)),
                                  start_y=BORE_Y + JUMPER_OD / 2)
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


def keep_only(mesh, prefixes):
    """A copy with only the parts whose name starts with one of these prefixes."""
    out = Mesh()
    for (name, v0, vc, t0, tc) in mesh.parts:
        if any(name.startswith(p) for p in prefixes):
            out.add_raw(name, mesh.v[v0:v0 + vc], mesh.n[v0:v0 + vc],
                        mesh.t[t0:t0 + tc] - v0, mesh.m[t0:t0 + tc])
    return out.build()


def debug_side(tag="before", W=800, Hh=1000):
    """Debug switch for the side view: glass only, glass with the board hidden,
    and the frame alone. The side camera is the one pendant-03 uses."""
    import render_views as rv
    from lelu_geometry import filtered_copy
    from lelu_render import render, save_png
    m = build().build()
    c = rv.cam(90, 0, 105, (0, 24, 0))
    cases = (
        ("glass", keep_only(m, ["PN-02"])),
        ("noboard", filtered_copy(m, ["PN-05", "PN-11", "PN-03"])),
        ("frame", keep_only(m, ["PN-01"])),
    )
    for name, mesh in cases:
        out = f"../views/debug-side-{tag}-{name}.png"
        save_png(render(mesh, c, W, Hh, ss=2, label=f"side {tag} {name}"), out)
        print(f"  debug {tag}: {name} {len(mesh.t):,} tris -> {out}")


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
    if "--debug-side" in argv:
        tag = argv[argv.index("--debug-side") + 1] if len(argv) > argv.index("--debug-side") + 1 else "before"
        debug_side(tag)
        return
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
