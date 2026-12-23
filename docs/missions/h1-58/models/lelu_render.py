"""H1.58 software renderer.

Rasterised, shaded, shadowed, CPU only (numpy + Pillow). No GPU, no OpenGL and
no Blender: this machine has no libGL and no libX11, so Blender's Python module
cannot load. Geometry is real triangle meshes in millimetres.

Pipeline:
  Mesh -> camera transform -> z-buffer rasteriser -> G-buffer
       -> orthographic shadow map -> soft PCF lookup
       -> screen-space ambient occlusion from the depth buffer
       -> metallic/dielectric shading with an analytic studio environment
       -> filmic tonemap -> PNG

Axes: X right, Y up, Z toward the viewer.
"""

import math
import time

import numpy as np
from PIL import Image

MATERIALS = [
    dict(name="copper_brushed", albedo=(0.945, 0.620, 0.510), metal=1.0, rough=0.34),
    dict(name="copper_dark", albedo=(0.760, 0.470, 0.380), metal=1.0, rough=0.46),
    dict(name="copper_cavity", albedo=(0.560, 0.330, 0.260), metal=1.0, rough=0.62),
    dict(name="copper_satin", albedo=(0.900, 0.600, 0.480), metal=1.0, rough=0.55),
    dict(name="glass_black", albedo=(0.030, 0.028, 0.045), metal=0.0, rough=0.05,
         trans=0.86, ior=1.52),
    dict(name="steel", albedo=(0.870, 0.885, 0.900), metal=1.0, rough=0.22),
    dict(name="charcoal", albedo=(0.115, 0.115, 0.125), metal=0.0, rough=0.58),
    dict(name="black_soft", albedo=(0.030, 0.030, 0.036), metal=0.0, rough=0.44),
    dict(name="pcb", albedo=(0.070, 0.230, 0.120), metal=0.0, rough=0.52),
    dict(name="battery", albedo=(0.640, 0.660, 0.680), metal=0.7, rough=0.40),
    dict(name="gel_lime", albedo=(0.520, 0.850, 0.215), metal=0.0, rough=0.38),
    dict(name="gel_mint", albedo=(0.600, 0.880, 0.470), metal=0.0, rough=0.44),
    # phase B: the neon gel. Two materials, because the sheet is brighter where
    # the gel is thin and deeper jade where it is thick. `alpha` is exported as
    # a blended material; the rasteriser keeps it opaque because its glass path
    # is tuned for the pendant window and would tint a whole garment.
    # item 3: wet gel. Roughness 0.10/0.14 gives the strong tight specular the
    # sheet shows, the emissive term stands in for internal scatter, and alpha
    # 0.78/0.85 is what the GLB carries to the viewer as alphaMode BLEND.
    # B2: the sheet's three measured tones. #8fd41a where the gel is thin,
    # #5c8f0d mid, #33520a deep. Emissive is only a trace of scatter, because at
    # 0.095 the gel read as flat mint plastic with no gloss.
    # B2 round 3: the gel is a transmissive solid. `gel` tells the renderer to
    # take it out of the opaque pass, shade the body first, then composite the
    # gel over it with a transmission that falls as the gel gets thicker, using
    # a per-vertex thickness in mm carried through the rasteriser.
    dict(name="gel_neon", albedo=(0.620, 0.960, 0.120), metal=0.0, rough=0.06,
         emis=(0.004, 0.012, 0.001), alpha=0.55, gel=1),
    dict(name="gel_mid", albedo=(0.400, 0.700, 0.070), metal=0.0, rough=0.08,
         emis=(0.003, 0.008, 0.001), alpha=0.72, gel=1),
    dict(name="gel_deep", albedo=(0.180, 0.380, 0.030), metal=0.0, rough=0.10,
         emis=(0.002, 0.005, 0.000), alpha=0.86, gel=1),
    dict(name="gel_jade", albedo=(0.180, 0.380, 0.030), metal=0.0, rough=0.10,
         emis=(0.002, 0.005, 0.000), alpha=0.86, gel=1),
    # B2 round 3: the pod ring is a light, not a paint: high emissive, and the
    # bloom pass picks it up because the material is in the opaque pass.
    dict(name="ring_glow", albedo=(0.10, 0.90, 0.65), metal=0.0, rough=0.20,
         emis=(0.10, 1.55, 1.10)),
    dict(name="lily_mark", albedo=(0.55, 0.95, 0.85), metal=0.0, rough=0.30,
         emis=(0.06, 0.55, 0.48)),
    dict(name="pod_black", albedo=(0.022, 0.025, 0.024), metal=0.0, rough=0.30),
    # item 5: a lit green centre has to read green, not white. The first value
    # (0.85 emissive) tonemapped to pale mint at the node close-up.
    dict(name="emblem_green", albedo=(0.10, 0.85, 0.22), metal=0.0, rough=0.25,
         emis=(0.02, 0.30, 0.05)),
    dict(name="gold", albedo=(1.000, 0.760, 0.330), metal=1.0, rough=0.16),
    dict(name="form_grey", albedo=(0.300, 0.305, 0.315), metal=0.0, rough=0.85),
    dict(name="gasket", albedo=(0.075, 0.075, 0.080), metal=0.0, rough=0.72),
    dict(name="webbing", albedo=(0.028, 0.028, 0.032), metal=0.0, rough=0.95),
    # phase 9: 0.345 read as frosted glass in the cutaway. A liner is a dark
    # woven matt, and at 0.13 the back panel no longer shows through it.
    dict(name="liner", albedo=(0.130, 0.124, 0.118), metal=0.0, rough=0.96),
    # phase 11: the raised thread of the liner weave, a little lighter than the
    # ground so the rib cells read at 2x on the inside of the garment
    dict(name="liner_thread", albedo=(0.168, 0.160, 0.150), metal=0.0, rough=0.92),
    dict(name="flex_bus", albedo=(0.100, 0.085, 0.060), metal=0.5, rough=0.35),
    dict(name="guide_acrylic", albedo=(0.055, 0.052, 0.070), metal=0.0, rough=0.10),
    # phase 9: the guide's front face, 2 per cent of the emblem's own light in it.
    # On the edge under the glass the face met the rebate and printed a comb of
    # alternating pixels; this lifts it off the black so the edge is a soft band.
    dict(name="guide_face", albedo=(0.040, 0.038, 0.052), metal=0.0, rough=0.30,
         emis=(0.020, 0.018, 0.028)),
    # the glass tint multiplies what is behind it by 0.26, so the emblem has to
    # emit about four times the colour it should read on the outside
    dict(name="emblem_cyan", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.20, 2.60, 3.20)),
    dict(name="emblem_violet", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(1.80, 0.28, 2.80)),
    # a dim fringe behind each element, so the lit shape has a real falloff and
    # does not read as flat neon (phase 5)
    dict(name="emblem_cyan_dim", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.05, 0.62, 0.76)),
    dict(name="emblem_violet_dim", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.58, 0.08, 0.86)),
    # two more steps per colour, so the falloff is a ramp and not one fringe
    dict(name="emblem_cyan_dim2", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.02, 0.26, 0.32)),
    dict(name="emblem_cyan_dim3", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.01, 0.09, 0.11)),
    dict(name="emblem_violet_dim2", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.24, 0.03, 0.36)),
    dict(name="emblem_violet_dim3", albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
         emis=(0.09, 0.01, 0.14)),
    dict(name="led_glow", albedo=(0.30, 0.60, 0.16), metal=0.0, rough=0.20,
         emis=(0.22, 0.62, 0.10)),
]

# phase 8: a smooth halo ramp for the lit emblem. Four flat steps showed their
# edges at the bezel close-up; 16 levels per colour differ by a few per cent
# each, so the falloff reads as a glow and not as plates.
HALO_STEPS = 16
for _tag, _core in (("cyan", (0.20, 2.60, 3.20)), ("violet", (1.80, 0.28, 2.80))):
    for _i in range(HALO_STEPS):
        # the floor is the level that reads the same as the bare glass behind it
        # through the 0.26 glass tint (0.11 x 1.8 = 0.20 emissive). A floor of 0
        # painted a black frame around the lit shape; 0.02 still showed. The outer
        # band now blends into the glass, so the halo has no visible edge.
        _f = 0.11 + 0.26 * (1.0 - _i / (HALO_STEPS - 1)) ** 2.0
        MATERIALS.append(dict(name=f"emblem_{_tag}_halo{_i:02d}",
                              albedo=(0.02, 0.02, 0.02), metal=0.0, rough=0.30,
                              emis=(_core[0] * _f, _core[1] * _f, _core[2] * _f)))

MAT = {m["name"]: i for i, m in enumerate(MATERIALS)}


class Mesh:
    """Triangle soup with normals and one material index per triangle."""

    def __init__(self):
        self._v, self._n, self._t, self._m, self._a = [], [], [], [], []
        self._nv = self._nt = 0
        self.parts = []

    def add_raw(self, name, verts, norms, tris, mat, attrs=None):
        verts = np.asarray(verts, np.float64).reshape(-1, 3)
        norms = np.asarray(norms, np.float64).reshape(-1, 3)
        tris = np.asarray(tris, np.int64).reshape(-1, 3) + self._nv
        mat = np.full(len(tris), int(mat), np.int32) if np.isscalar(mat) else np.asarray(mat, np.int32)
        # B2 round 3: one scalar per vertex, the local gel thickness in mm.
        a = (np.zeros(len(verts)) if attrs is None
             else np.asarray(attrs, np.float64).reshape(-1))
        if len(a) != len(verts):
            a = np.resize(a, len(verts))
        self.parts.append((name, self._nv, len(verts), self._nt, len(tris)))
        self._v.append(verts)
        self._n.append(norms)
        self._t.append(tris)
        self._m.append(mat)
        self._a.append(a)
        self._nv += len(verts)
        self._nt += len(tris)

    def add_flat_quads(self, name, quads, mat):
        quads = np.asarray(quads, np.float64).reshape(-1, 4, 3)
        if len(quads) == 0:
            return
        v0, v1, v2 = quads[:, 0], quads[:, 1], quads[:, 2]
        fn = np.cross(v1 - v0, v2 - v0)
        fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
        base = (np.arange(len(quads)) * 4)[:, None]
        tris = np.concatenate([np.stack([base[:, 0], base[:, 0] + 1, base[:, 0] + 2], 1),
                               np.stack([base[:, 0], base[:, 0] + 2, base[:, 0] + 3], 1)], 0)
        self.add_raw(name, quads.reshape(-1, 3), np.repeat(fn, 4, axis=0), tris, mat)

    def add_quads(self, name, quads, norms, mat, attrs=None):
        """Quads with one normal per vertex, so the surface shades smoothly."""
        quads = np.asarray(quads, np.float64).reshape(-1, 4, 3)
        norms = np.asarray(norms, np.float64).reshape(-1, 4, 3)
        if len(quads) == 0:
            return
        nq = len(quads)
        base = (np.arange(nq) * 4)[:, None]
        tris = np.concatenate([
            np.stack([base[:, 0], base[:, 0] + 1, base[:, 0] + 2], 1),
            np.stack([base[:, 0], base[:, 0] + 2, base[:, 0] + 3], 1)], 0)
        nl = np.linalg.norm(norms, axis=-1, keepdims=True)
        norms = norms / (nl + 1e-12)
        aa = (None if attrs is None else
              np.asarray(attrs, float).reshape(-1, 4).reshape(-1))
        self.add_raw(name, quads.reshape(-1, 3), norms.reshape(-1, 3), tris, mat,
                     attrs=aa)

    def add_flat_tris(self, name, tris_xyz, mat):
        t = np.asarray(tris_xyz, np.float64).reshape(-1, 3, 3)
        if len(t) == 0:
            return
        fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0])
        fn /= np.linalg.norm(fn, axis=1, keepdims=True) + 1e-12
        self.add_raw(name, t.reshape(-1, 3), np.repeat(fn, 3, axis=0),
                     np.arange(len(t) * 3).reshape(-1, 3), mat)

    def add_grid(self, name, P, N, mat):
        P = np.asarray(P, np.float64)
        N = np.asarray(N, np.float64)
        nu, nv = P.shape[0], P.shape[1]
        idx = np.arange(nu * nv).reshape(nu, nv)
        q = np.stack([idx[:-1, :-1], idx[1:, :-1], idx[1:, 1:], idx[:-1, 1:]], -1).reshape(-1, 4)
        tris = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]], 0)
        self.add_raw(name, P.reshape(-1, 3), N.reshape(-1, 3), tris, mat)

    def build(self):
        self.v = np.concatenate(self._v)
        n = np.concatenate(self._n)
        self.n = n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)
        self.t = np.concatenate(self._t)
        self.m = np.concatenate(self._m)
        self.a = np.concatenate(self._a)
        return self


class Camera:
    def __init__(self, eye, target, up=(0, 1, 0), fov=32.0):
        eye = np.asarray(eye, float)
        target = np.asarray(target, float)
        f = target - eye
        f /= np.linalg.norm(f)
        up = np.asarray(up, float)
        r = np.cross(f, up)
        r /= np.linalg.norm(r)
        u = np.cross(r, f)
        self.eye, self.f, self.r, self.u = eye, f, r, u
        self.t = math.tan(math.radians(fov) * 0.5)

    def point(self, px, py, depth, W, H):
        aspect = W / H
        x = ((px + 0.5) / W * 2.0 - 1.0) * self.t * aspect
        y = (1.0 - (py + 0.5) / H * 2.0) * self.t
        return (self.eye + depth[..., None]
                * (x[..., None] * self.r + y[..., None] * self.u + self.f))


def _screen(mesh, cam, W, H, y_off=0, h_full=None):
    rel = mesh.v - cam.eye
    d = rel @ cam.f
    xc = rel @ cam.r
    yc = rel @ cam.u
    d = np.maximum(d, 1e-4)
    hf = H if h_full is None else h_full
    aspect = W / hf
    sx = (xc / (d * cam.t * aspect) * 0.5 + 0.5) * W
    sy = (0.5 - yc / (d * cam.t) * 0.5) * hf - y_off
    return sx, sy, d


def rasterise(mesh, cam, W, H, zbuf=None, normal_buf=None, mat_buf=None,
              depth_only=False, ortho=None, y_off=0, h_full=None, attr_buf=None):
    if ortho is None:
        zbuf = np.full((H, W), np.inf, np.float32) if zbuf is None else zbuf
        sx, sy, d = _screen(mesh, cam, W, H, y_off, h_full)
    else:
        zbuf = np.full((H, W), -1e18, np.float32) if zbuf is None else zbuf
        o, r, u, dv, half = ortho
        rel = mesh.v - o
        sx = (rel @ r / (2 * half) + 0.5) * W
        sy = (0.5 - rel @ u / (2 * half)) * H
        d = rel @ dv
    nbuf = np.zeros((H, W, 3), np.float32) if (normal_buf is None and not depth_only) else normal_buf
    mbuf = np.zeros((H, W), np.int16) if (mat_buf is None and not depth_only) else mat_buf
    abuf = (np.zeros((H, W), np.float32)
            if (attr_buf is None and not depth_only) else attr_buf)

    tri = mesh.t
    tz = d[tri].mean(1)
    order = np.argsort(tz if ortho is None else -tz)

    inv_z = 1.0 / np.maximum(d, 1e-6)
    for ti in order:
        a, b, c = tri[ti]
        x0, x1, x2 = sx[a], sx[b], sx[c]
        y0, y1, y2 = sy[a], sy[b], sy[c]
        px0 = int(max(0, math.floor(min(x0, x1, x2))))
        px1 = int(min(W - 1, math.ceil(max(x0, x1, x2))))
        py0 = int(max(0, math.floor(min(y0, y1, y2))))
        py1 = int(min(H - 1, math.ceil(max(y0, y1, y2))))
        if px1 < px0 or py1 < py0:
            continue
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-12:
            continue
        ys, xs = np.mgrid[py0:py1 + 1, px0:px1 + 1]
        gx = xs + 0.5
        gy = ys + 0.5
        w0 = ((x1 - gx) * (y2 - gy) - (x2 - gx) * (y1 - gy)) / area
        w1 = ((x2 - gx) * (y0 - gy) - (x0 - gx) * (y2 - gy)) / area
        w2 = 1.0 - w0 - w1
        inside = (w0 >= -1e-9) & (w1 >= -1e-9) & (w2 >= -1e-9)
        if not inside.any():
            continue
        if ortho is None:
            iz = w0 * inv_z[a] + w1 * inv_z[b] + w2 * inv_z[c]
            zz = 1.0 / np.maximum(iz, 1e-12)
        else:
            zz = w0 * d[a] + w1 * d[b] + w2 * d[c]
        sub = zbuf[py0:py1 + 1, px0:px1 + 1]
        win = inside & (zz < sub) if ortho is None else inside & (zz > sub)
        if not win.any():
            continue
        sub[win] = zz[win]
        if depth_only:
            continue
        nv = mesh.n
        na, nb, nc = nv[a], nv[b], nv[c]
        wa, wb, wc = w0[win], w1[win], w2[win]
        if ortho is None:
            ia, ib, ic = inv_z[a], inv_z[b], inv_z[c]
            sa, sb, sc = wa * ia, wb * ib, wc * ic
            tot = sa + sb + sc + 1e-12
            sa, sb, sc = sa / tot, sb / tot, sc / tot
        else:
            sa, sb, sc = wa, wb, wc
        nx = sa * na[0] + sb * nb[0] + sc * nc[0]
        ny = sa * na[1] + sb * nb[1] + sc * nc[1]
        nz = sa * na[2] + sb * nb[2] + sc * nc[2]
        ln = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-12
        ywin, xwin = ys[win], xs[win]
        nbuf[ywin, xwin, 0] = nx / ln
        nbuf[ywin, xwin, 1] = ny / ln
        nbuf[ywin, xwin, 2] = nz / ln
        mbuf[ywin, xwin] = mesh.m[ti]
        if abuf is not None and getattr(mesh, "a", None) is not None:
            av = mesh.a
            abuf[ywin, xwin] = (sa * av[a] + sb * av[b] + sc * av[c])
    return zbuf, nbuf, mbuf, abuf


KEY_DIR = np.array([-0.42, 0.62, 0.66])
KEY_DIR /= np.linalg.norm(KEY_DIR)
FILL_DIR = np.array([0.78, 0.10, 0.32])
FILL_DIR /= np.linalg.norm(FILL_DIR)
RIM_DIR = np.array([0.22, 0.55, -0.80])
BACK_DIR = np.array([-0.18, 0.42, -0.89])
RIM_DIR /= np.linalg.norm(RIM_DIR)


def environment(d):
    d = d / (np.linalg.norm(d, axis=-1, keepdims=True) + 1e-12)
    up = np.clip(d[..., 1] * 0.5 + 0.5, 0, 1)
    sky = 0.26 + 0.80 * up ** 1.4
    floor = 0.20 * np.clip(-d[..., 1], 0, 1) ** 0.6
    env = (sky[..., None] * np.array([1.00, 1.00, 1.02]) * 0.60
           + floor[..., None] * np.array([0.92, 0.92, 0.94]))
    for direction, size, gain, tint in (
            (KEY_DIR, 0.90, 11.0, (1.00, 0.98, 0.94)),
            (FILL_DIR, 0.86, 3.0, (0.86, 0.92, 1.00)),
            (RIM_DIR, 0.94, 5.0, (0.95, 0.97, 1.00))):
        c = np.clip(d @ direction, -1, 1)
        lobe = np.clip((c - size) / (1 - size), 0, 1) ** 2.0
        env = env + lobe[..., None] * gain * np.array(tint)
    return env


def shadow_lookup(smap, ortho, P, bias, radius=1.0):
    o, r, u, dv, half = ortho
    H, W = smap.shape
    rel = P - o
    sx = (rel @ r / (2 * half) + 0.5) * W
    sy = (0.5 - rel @ u / (2 * half)) * H
    sd = rel @ dv
    lit = np.zeros(P.shape[:-1], np.float32)
    taps = 0
    for dy in (-radius, 0.0, radius):
        for dx in (-radius, 0.0, radius):
            xi = np.clip((sx + dx).astype(np.int32), 0, W - 1)
            yi = np.clip((sy + dy).astype(np.int32), 0, H - 1)
            lit += (smap[yi, xi] <= sd + bias).astype(np.float32)
            taps += 1
    return lit / taps


def ao_band(zbuf, cam, W, H, y0, y1, radius, samples=12, strength=0.8, rng=None,
            y_off=0, h_full=None):
    """Screen-space occlusion for one band of rows.

    Phase 9: the sample directions used to come from one generator that advanced
    band by band, so each 512-row band saw a different set of directions and the
    estimate stepped at every band boundary: the horizontal tone bands across the
    pendant's side. The rotation is now a hash of the pixel coordinate, so the
    result is a pure function of the depth buffer and two bands agree exactly on
    the rows they share. 12 samples instead of 10 for less grain.
    """
    ys, xs = np.mgrid[y0:y1, 0:W]
    hf = H if h_full is None else h_full
    P = cam.point(xs.astype(float), ys + y_off, zbuf[y0:y1], W, hf)
    occ = np.zeros((y1 - y0, W), np.float32)
    lim = radius * 4.0
    # phase 11: the global row, so a tile's occlusion equals the whole frame's
    h = ((xs * 73856093) ^ ((ys + y_off) * 19349663)) & 0xffff
    rot = h / 65536.0 * 2.0 * math.pi
    ga = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(samples):
        a = rot + i * ga
        rad = radius * math.sqrt((i + 0.5) / samples)
        # per-pixel rotation makes these arrays, not scalars
        dx = np.round(rad * np.cos(a)).astype(np.int32)
        dy = np.round(rad * np.sin(a)).astype(np.int32)
        xi = np.clip(xs + dx, 0, W - 1)
        yi = np.clip(ys + dy, 0, H - 1)
        sdep = zbuf[yi, xi]
        sdep = np.where(np.isfinite(sdep), sdep, 1e6).astype(np.float64)
        sp = cam.point(xi.astype(float), yi + y_off, sdep, W, hf)
        dist = np.linalg.norm(sp - P, axis=-1)
        occ += np.clip(1.0 - dist / lim, 0, 1) * (sdep < zbuf[y0:y1] - 1e-3)
    return np.clip(1.0 - strength * occ / samples, 0.06, 1.0)


def shade(P, nbuf, mbuf, V, shadow, ao):
    N = nbuf.astype(np.float64)
    N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    flip = (N * V).sum(-1) < 0
    N[flip] *= -1

    alb = np.zeros_like(P)
    metal = np.zeros(P.shape[:2])
    rough = np.ones(P.shape[:2])
    emis = np.zeros_like(P)
    for i, m in enumerate(MATERIALS):
        sel = mbuf == i
        if not sel.any():
            continue
        alb[sel] = m["albedo"]
        metal[sel] = m["metal"]
        rough[sel] = m["rough"]
        if m.get("emis"):
            emis[sel] = m["emis"]

    sh = shadow.astype(np.float64)[..., None]
    ao3 = ao.astype(np.float64)[..., None]

    ndl_k = np.clip((N * KEY_DIR).sum(-1), 0, 1)[..., None]
    ndl_f = np.clip((N * FILL_DIR).sum(-1), 0, 1)[..., None]
    ndl_r = np.clip((N * RIM_DIR).sum(-1), 0, 1)[..., None]
    ndl_b = np.clip((N * BACK_DIR).sum(-1), 0, 1)[..., None]

    Hk = KEY_DIR + V
    Hk /= np.linalg.norm(Hk, axis=-1, keepdims=True) + 1e-12
    ndh = np.clip((N * Hk).sum(-1), 0, 1)[..., None]
    shin = (2.0 / np.maximum(rough, 0.03) ** 2)[..., None]
    spec_k = np.power(ndh, shin) * (shin + 8.0) / (8 * math.pi)

    diff_col = alb * (1 - metal)[..., None]
    spec_col = (0.04 * (1 - metal))[..., None] + alb * metal[..., None]

    col = diff_col * (ndl_k * sh * 1.15)
    col += diff_col * (ndl_f * 0.20)
    col += diff_col * (ndl_r * 0.28)
    col += diff_col * (ndl_b * 0.32)
    col += spec_col * (spec_k * (ndl_k > 0) * (0.2 + 0.8 * sh) * 0.60)
    col += spec_col * (ndl_r ** 30 * 0.10)

    refl = 2 * (N * V).sum(-1, keepdims=True) * N - V
    env = environment(refl)
    fres = (0.04 + 0.96 * (1 - np.clip((N * V).sum(-1), 0, 1)) ** 5)[..., None]
    env_w = metal[..., None] * 0.90 + (1 - metal)[..., None] * fres * 0.55
    # a metal tints its own reflection; a dielectric does not
    env_tint = env * (alb * metal[..., None] + (1 - metal[..., None]) * 0.92)
    col += env_tint * env_w * (1 - rough[..., None] * 0.5) * (0.30 + 0.70 * ao3)

    col += diff_col * (env.mean(-1)[..., None] * (0.18 + 0.82 * ao3) * 0.42)

    col = col + emis * 0.95
    x = col * 1.05
    x = x / (x + 0.80) * 1.80
    return np.clip(x, 0, 1) ** (1 / 2.2)


def add_bloom(img, mbuf, W, H, strength=0.60):
    """Soft glow around every emissive part, so a lit element has a falloff."""
    e = np.zeros((H, W, 3))
    for i, m in enumerate(MATERIALS):
        if m.get("emis"):
            sel = mbuf == i
            if sel.any():
                e[sel] = m["emis"]
    if not e.any():
        return img
    k = 4
    h, w = H // k, W // k
    small = e[:h * k, :w * k].reshape(h, k, w, k, 3).mean((1, 3))
    for _ in range(6):
        small = (small + np.roll(small, 1, 0) + np.roll(small, -1, 0)
                 + np.roll(small, 1, 1) + np.roll(small, -1, 1)) / 5.0
    big = np.repeat(np.repeat(small, k, 0), k, 1)
    out = img.copy()
    out[:h * k, :w * k] += big * strength
    return np.clip(out, 0, 4.0)


def split_by_material(mesh, ids, keep):
    """A copy of the mesh with only the triangles whose material is (or is not) in ids."""
    sub = Mesh()
    mask = np.isin(mesh.m, ids)
    if not keep:
        mask = ~mask
    for (name, v0, vc, t0, tc) in mesh.parts:
        tm = mask[t0:t0 + tc]
        if not tm.any():
            continue
        tris = mesh.t[t0:t0 + tc][tm]
        local = tris - v0
        used = np.unique(local)
        remap = np.zeros(vc, np.int64)
        remap[used] = np.arange(len(used))
        sub.add_raw(name, mesh.v[v0:v0 + vc][used], mesh.n[v0:v0 + vc][used],
                    remap[local], mesh.m[t0:t0 + tc][tm],
                    attrs=mesh.a[v0:v0 + vc][used])
    return sub.build() if sub.parts else None


def glass_composite(img, gmesh, cam, W, H, band=400, strength=50.0,
                    smoke=(0.26, 0.24, 0.36), depth=None, y_off=0, h_full=None):
    """Screen-space glass: refraction of what is behind, Fresnel, and a highlight.

    A rasteriser cannot trace a refraction ray, so the refracted direction is
    projected to a screen offset and the already-shaded image is read there. The
    Fresnel term and the reflection come from the environment, so edges go bright
    and the middle shows the lit emblem.
    """
    zb, nb, mb, _ab = rasterise(gmesh, cam, W, H, y_off=y_off, h_full=h_full)
    near = np.isfinite(zb)
    if depth is not None:
        # Only draw the glass where it is really the nearest surface. Without
        # this the glass shell painted over the back plate from a rear view.
        solid = np.isfinite(depth)
        closer = zb <= np.where(solid, depth, np.inf) * 1.0005 + 1e-3
        near &= ~solid | closer
    if not near.any():
        return img
    out = img.copy()
    for y0 in range(0, H, band):
        y1 = min(y0 + band, H)
        m = near[y0:y1]
        if not m.any():
            continue
        ys, xs = np.mgrid[y0:y1, 0:W]
        dep = np.where(np.isfinite(zb[y0:y1]), zb[y0:y1], 1e6)
        P = cam.point(xs.astype(float), ys + y_off, dep, W, H if h_full is None else h_full)
        V = cam.eye - P
        V /= np.linalg.norm(V, axis=-1, keepdims=True) + 1e-12
        N = nb[y0:y1].astype(np.float64)
        N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
        flip = (N * V).sum(-1) < 0
        N[flip] *= -1
        ndv = np.clip((N * V).sum(-1), 0, 1)
        F = (0.04 + 0.96 * (1 - ndv) ** 5)[..., None]
        refl = 2 * ndv[..., None] * N - V
        env = environment(refl)

        d = -V
        eta = 1.0 / 1.52
        ci = np.clip((N * d).sum(-1, keepdims=True), -1, 1)
        k = np.clip(1 - eta * eta * (1 - ci * ci), 0, 1)
        t = eta * d - (eta * ci + np.sqrt(k)) * N
        sx = np.clip(xs + (t * cam.r).sum(-1) * strength, 0, W - 1).astype(np.int32)
        sy = np.clip(ys - (t * cam.u).sum(-1) * strength, 0, H - 1).astype(np.int32)
        src = img[sy, sx]
        # the tint alone would dim a lit emblem into a printed mark, so the
        # bright part of what is behind the glass bleeds through it
        glow = np.clip(src - 0.55, 0, 1) * 1.15
        bg = src * np.array(smoke) + glow

        Hk = KEY_DIR + V
        Hk /= np.linalg.norm(Hk, axis=-1, keepdims=True) + 1e-12
        ndh = np.clip((N * Hk).sum(-1), 0, 1)[..., None]
        spec = (ndh ** 600) * 2.4 + (ndh ** 90) * 0.55 + (ndh ** 18) * 0.05
        col = bg * (1 - F) + env * (F * 0.95 + 0.05) + spec
        sub = out[y0:y1]
        sub[m] = np.clip(col[m], 0, 1)
    print("  glass composite: refraction + Fresnel + highlight")
    return out


def gel_composite(img, gmesh, cam, W, H, solid_depth, band=400, y_off=0,
                  h_full=None, refract=0.010):
    """Two-pass gel: the body is already shaded, now lay a transmissive gel on it.

    A rasteriser has no refraction ray, so the refracted direction is projected
    to a small screen offset and the shaded body is read there. The gel's own
    per-vertex thickness (attributes, in mm) sets both the tint and how much of
    the body shows: 1 mm of gel passes 70 per cent of what is behind it, 8 mm
    passes 22 per cent, so a thin strand is clear and a thick one is deep.
    """
    zb, nb, mb, ab = rasterise(gmesh, cam, W, H, y_off=y_off, h_full=h_full,
                               attr_buf=None, depth_only=False)
    near = np.isfinite(zb)
    if solid_depth is not None:
        closer = zb <= np.where(np.isfinite(solid_depth), solid_depth, np.inf) * 1.0005 + 1e-3
        near &= closer
    if not near.any():
        return img
    hf = H if h_full is None else h_full
    out = img.copy()
    # B2 round 4: the refracted sample is read from a blurred copy of the shaded
    # body. A 1-pixel line behind the gel (a strand edge, the webbing) was being
    # sampled as a 1-pixel line in front of it, which is what made the vertical
    # streaks across the chest. Two 5-tap passes widen the sample to about 6 px,
    # so a line that thin cannot come through, while the body still does.
    blur = img
    for _ in range(2):
        blur = (blur * 0.40
                + np.roll(blur, 1, 0) * 0.15 + np.roll(blur, -1, 0) * 0.15
                + np.roll(blur, 1, 1) * 0.15 + np.roll(blur, -1, 1) * 0.15)
    for y0 in range(0, H, band):
        y1 = min(y0 + band, H)
        m = near[y0:y1]
        if not m.any():
            continue
        ys, xs = np.mgrid[y0:y1, 0:W]
        dep = np.where(np.isfinite(zb[y0:y1]), zb[y0:y1], 1e6)
        P = cam.point(xs.astype(float), ys + y_off, dep, W, hf)
        V = cam.eye - P
        V /= np.linalg.norm(V, axis=-1, keepdims=True) + 1e-12
        N = nb[y0:y1].astype(np.float64)
        N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
        flip = (N * V).sum(-1) < 0
        N[flip] *= -1
        ndv = np.clip((N * V).sum(-1), 0, 1)
        thick = np.clip(ab[y0:y1], 0.0, 14.0)

        d = -V
        eta = 1.0 / 1.45
        ci = np.clip((N * d).sum(-1, keepdims=True), -1, 1)
        k = np.clip(1 - eta * eta * (1 - ci * ci), 0, 1)
        t = eta * d - (eta * ci + np.sqrt(k)) * N
        # offsets are in pixels: 0.9 per mm of gel, so a 7 mm strand shifts the
        # background about 6 px and the body stays recognisable behind it.
        # B2 round 4: 0.55 px per mm and no more than 2.5 px of shift, because a
        # bigger shift pulls a neighbouring strand into the sample.
        off = np.clip(0.55 * thick, 0.5, 2.5)
        sx = np.clip(xs + (t * cam.r).sum(-1) * off, 0, W - 1).astype(np.int32)
        sy = np.clip(ys - (t * cam.u).sum(-1) * off, 0, H - 1).astype(np.int32)
        behind = blur[sy, sx]

        # tint: neon where thin, deep olive where thick (the sheet's own ramp)
        f = np.clip((thick - 1.0) / 7.0, 0, 1)[..., None]
        tint = np.array([0.46, 0.98, 0.06]) * (1 - f) + np.array([0.10, 0.26, 0.02]) * f
        # how much of the body survives a given thickness of gel
        pass_t = np.clip(0.62 - 0.055 * thick, 0.16, 0.62)[..., None]
        body = behind

        F = (0.05 + 0.95 * (1 - ndv) ** 5)[..., None]
        refl = 2 * ndv[..., None] * N - V
        env = environment(refl)
        Hk = KEY_DIR + V
        Hk /= np.linalg.norm(Hk, axis=-1, keepdims=True) + 1e-12
        ndh = np.clip((N * Hk).sum(-1), 0, 1)[..., None]
        spec = (ndh ** 420) * 2.6 + (ndh ** 70) * 0.45 + (ndh ** 14) * 0.04

        col = body * pass_t + tint * (1 - pass_t)
        col = col + tint * 0.05
        col = col * (1 - F) + env * (F * 0.9 + 0.10) + spec
        sub = out[y0:y1]
        sub[m] = np.clip(col[m], 0, 3.0)
    print("  gel composite: transmission through the body, thickness tint")
    return out


def background(H, W, y_off=0, h_full=None):
    hf = H if h_full is None else h_full
    yy = (np.arange(y_off, y_off + H) + 0.5)[:, None] / hf
    base = 0.870 - 0.075 * yy
    img = np.repeat(np.repeat(base, W, 1)[..., None], 3, 2)
    return img * np.array([1.0, 0.997, 0.990])


def render(mesh, cam, W, H, ss=2, shadows=True, band=512, shadow_res=1800,
           shadow_half=None, label="", mode="shade", ao_samples=12,
           shadow_bias=None, win=None):
    """Shade one image. `win=(a, b)` draws display rows a..b only.

    Phase 11: a window is the same camera and the same full H, so a row band is
    pixel-identical to the same rows of the whole image. It exists so a long
    render can be split into tiles (render_tiles) without moving the frame.
    """
    t0 = time.time()
    y0w, y1w = (0, H) if win is None else (int(win[0]), int(win[1]))
    RW, RH = W * ss, (y1w - y0w) * ss
    FULL_H = H * ss
    yoff = y0w * ss
    glass_ids = [i for i, mm in enumerate(MATERIALS) if mm.get("trans")]
    gel_ids = [i for i, mm in enumerate(MATERIALS) if mm.get("gel")]
    glass = None
    gel = None
    solid = mesh
    if glass_ids and mode == "shade":
        glass = split_by_material(mesh, glass_ids, keep=True)
        solid = split_by_material(mesh, glass_ids, keep=False) or mesh
    if gel_ids and mode == "shade":
        # B2 round 3: the gel leaves the opaque pass, so the body is shaded first
        gel = split_by_material(mesh, gel_ids, keep=True)
        solid = split_by_material(solid, gel_ids, keep=False) or solid
    zbuf, nbuf, mbuf, abuf = rasterise(solid, cam, RW, RH, y_off=yoff, h_full=FULL_H)

    if mode in ("normals", "depth"):
        near = np.isfinite(zbuf)
        if mode == "normals":
            g = np.clip(nbuf.astype(np.float64) * 0.5 + 0.5, 0, 1)
        else:
            d = np.where(near, zbuf, np.nan)
            lo, hi = np.nanmin(d), np.nanmax(d)
            v = np.clip((d - lo) / (hi - lo + 1e-9), 0, 1)
            g = np.repeat((1.0 - v)[..., None], 3, 2)
        out = np.where(near[..., None], g, background(RH, RW, yoff, FULL_H))
        out = out.reshape(y1w - y0w, ss, W, ss, 3).mean((1, 3))
        print(f"  render {label or mode} {W}x{H} {mode} tris={len(mesh.t):,} "
              f"{time.time()-t0:.1f}s")
        return out

    ortho = None
    smap = None
    if shadows:
        lo, hi = solid.v.min(0), solid.v.max(0)
        centre = (lo + hi) * 0.5
        half = shadow_half if shadow_half is not None else float(np.max(hi - lo)) * 0.60
        r = np.cross(KEY_DIR, [0, 1.0, 0])
        if np.linalg.norm(r) < 1e-6:
            r = np.cross(KEY_DIR, [1.0, 0, 0])
        r /= np.linalg.norm(r)
        u = np.cross(r, KEY_DIR)
        ortho = (centre, r, u, KEY_DIR, half)
        smap = np.full((shadow_res, shadow_res), -1e18, np.float32)
        rasterise(solid, cam, shadow_res, shadow_res, zbuf=smap, depth_only=True, ortho=ortho)
        bias = half * (0.0090 if shadow_bias is None else shadow_bias)

    img = np.zeros((RH, RW, 3), np.float64)
    mask = np.zeros((RH, RW), bool)
    rng = np.random.default_rng(5)
    for y0 in range(0, RH, band):
        y1 = min(y0 + band, RH)
        ys, xs = np.mgrid[y0:y1, 0:RW]
        dep = np.where(np.isfinite(zbuf[y0:y1]), zbuf[y0:y1], 1e6).astype(np.float64)
        P = cam.point(xs.astype(float), ys + yoff, dep, RW, FULL_H)
        near = np.isfinite(zbuf[y0:y1])
        V = cam.eye - P
        V /= np.linalg.norm(V, axis=-1, keepdims=True) + 1e-12
        if shadows:
            sh = shadow_lookup(smap, ortho, P, bias, radius=1.0)
        else:
            sh = np.ones((y1 - y0, RW), np.float32)
        ao = ao_band(zbuf, cam, RW, RH, y0, y1, radius=max(3, int(8 * ss)),
                     samples=ao_samples, rng=rng, y_off=yoff, h_full=FULL_H)
        ao[~near] = 1.0
        img[y0:y1] = shade(P, nbuf[y0:y1], mbuf[y0:y1], V, sh, ao)
        mask[y0:y1] = near
        print(f"    band {y0:5d}-{y1:5d}  {time.time()-t0:6.1f}s", end="\r")
    print()
    b = background(RH, RW, yoff, FULL_H)
    img = np.where(mask[..., None], img, b)
    if glass is not None:
        img = glass_composite(img, glass, cam, RW, RH, depth=zbuf, y_off=yoff,
                              h_full=FULL_H)
    if gel is not None:
        img = gel_composite(img, gel, cam, RW, RH, zbuf, y_off=yoff, h_full=FULL_H)
    img = add_bloom(img, mbuf, RW, RH)
    out = img.reshape(y1w - y0w, ss, W, ss, 3).mean((1, 3))
    print(f"  render {label or 'image'} {W}x{H} ss={ss} tris={len(mesh.t):,} {time.time()-t0:.1f}s")
    return out


def render_tiles(mesh, cam, W, H, ss=2, tiles=3, overlap=72, label="", **kw):
    """The same image as render(), drawn in row tiles with an overlap.

    Each tile is rendered with rows above and below its own slice and then cut
    back, so the bloom, the occlusion and the glass refraction read the same
    pixels they would in a whole-frame render. Framing and resolution do not
    change: same camera, same W x H, same ss.
    """
    out = np.zeros((H, W, 3))
    step = (H + tiles - 1) // tiles
    for k in range(tiles):
        a = k * step
        b = min(H, a + step)
        if a >= b:
            break
        a0, b0 = max(0, a - overlap), min(H, b + overlap)
        t0 = time.time()
        img = render(mesh, cam, W, H, ss=ss, win=(a0, b0),
                     label=f"{label} tile {k + 1}/{tiles}", **kw)
        out[a:b] = img[a - a0:b - a0]
        print(f"  tile {k + 1}/{tiles} rows {a}-{b}: {time.time() - t0:.1f}s", flush=True)
    return out


def save_png(img, path):
    arr = (np.clip(img, 0, 1) * 255.0 + 0.5).astype(np.uint8)
    Image.fromarray(arr, "RGB").save(path, optimize=True)
    print(f"  wrote {path}  {arr.shape[1]}x{arr.shape[0]}")
    return arr.shape[1], arr.shape[0]
