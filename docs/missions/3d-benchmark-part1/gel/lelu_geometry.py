"""H1.58 geometry helpers: lofts, rings, tori, and a glTF (.glb) writer.

All lengths are millimetres. Axes: X right, Y up, Z toward the viewer.
Every builder below takes its numbers from docs/missions/h1-38.
"""

import json
import math
import struct

import numpy as np

from lelu_render import MATERIALS, Mesh


# ----------------------------------------------------------------------------
# loops and offsets
# ----------------------------------------------------------------------------


def loop_normals(loop):
    """Outward 2D normals of a closed, ordered loop (counter-clockwise)."""
    d = np.roll(loop, -1, axis=0) - np.roll(loop, 1, axis=0)
    n = np.stack([d[:, 1], -d[:, 0]], 1)
    n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12
    return n


def offset_loop(loop, dist):
    return loop + loop_normals(loop) * dist


def loop_area(loop):
    x, y = loop[:, 0], loop[:, 1]
    return 0.5 * float(np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y))


def resample_loop(loop, n):
    """Resample a closed loop to n points by arc length."""
    p = np.vstack([loop, loop[:1]])
    seg = np.linalg.norm(np.diff(p, axis=0), axis=1)
    s = np.concatenate([[0], np.cumsum(seg)])
    total = s[-1]
    t = np.linspace(0, total, n, endpoint=False)
    out = np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1)
    return out


def transform_loop(loop, mtx):
    h = np.hstack([loop, np.ones((len(loop), 1))])
    return (h @ mtx.T)[:, :2]


# ----------------------------------------------------------------------------
# pendant outline
# ----------------------------------------------------------------------------


def teardrop_loop(n_arc=56, n_line=7):
    """The H1.38 teardrop: width 25, height 40, 8 mm point radius.

    Derived, not invented: the body is the convex hull of a 25 mm circle whose
    top is the 40 mm shoulder and an 8 mm circle whose bottom is the point.
    """
    R, cy_top = 25.0 / 2.0, 40.0 - 25.0 / 2.0      # 12.5 at y = 27.5
    r, cy_bot = 8.0, 8.0                            # 8.0 at y = 8.0
    d = cy_top - cy_bot
    ny = (R - r) / d
    nx = math.sqrt(1 - ny * ny)
    a1 = math.atan2(-ny * R, nx * R)                # tangent point on the big circle
    a2 = math.atan2(-ny * r, nx * r)                # tangent point on the small circle
    pts = []
    for i in range(n_arc):
        a = a1 + (math.pi - 2 * a1) * i / (n_arc - 1)
        pts.append((R * math.cos(a), cy_top + R * math.sin(a)))
    for i in range(n_line):
        f = i / (n_line - 1)
        x = (-R * nx) + (r * nx + R * nx) * f
        # straight segment from the left tangent point down to the small circle
        x0, y0 = -R * nx, cy_top - R * ny
        x1, y1 = -r * nx, cy_bot - r * ny
        pts.append((x0 + (x1 - x0) * f, y0 + (y1 - y0) * f))
    for i in range(n_arc):
        a = (math.pi - a2) + (math.pi + 2 * a2) * i / (n_arc - 1)
        pts.append((r * math.cos(a), cy_bot + r * math.sin(a)))
    for i in range(1, n_line - 1):
        f = i / (n_line - 1)
        x0, y0 = r * nx, cy_bot - r * ny
        x1, y1 = R * nx, cy_top - R * ny
        pts.append((x0 + (x1 - x0) * f, y0 + (y1 - y0) * f))
    loop = np.array(pts, float)
    if loop_area(loop) < 0:
        loop = loop[::-1]
    return loop


def poly_below(loop, y_max):
    """The part of a closed loop below a horizontal line, as an open polygon."""
    L = np.asarray(loop, float).copy()
    L[:, 1] = -L[:, 1]
    r = poly_above(L, -y_max)
    r[:, 1] = -r[:, 1]
    return r


def poly_above(loop, y_min):
    """The part of a closed loop above a horizontal line, as an open polygon."""
    above = loop[:, 1] > y_min
    n = len(loop)
    start = None
    for i in range(n):
        if above[i] and not above[i - 1]:
            start = i
            break
    if start is None:
        return None
    run = []
    i = start
    while above[i % n]:
        run.append(loop[i % n])
        i += 1
        if i - start > n:
            break
    run = np.array(run)
    prev = loop[(start - 1) % n]
    nxt = loop[i % n]
    # line crossings, interpolated
    def cross(p, q):
        t = (y_min - p[1]) / (q[1] - p[1] + 1e-12)
        return np.array([p[0] + (q[0] - p[0]) * t, y_min])
    return np.vstack([[cross(prev, run[0])], run, [cross(run[-1], nxt)]])


# ----------------------------------------------------------------------------
# builders
# ----------------------------------------------------------------------------


def ring_strip(mesh, name, loop_a, loop_b, mat):
    """Quads between two equal-length loops (flat shaded)."""
    a, b = np.asarray(loop_a, float), np.asarray(loop_b, float)
    q = np.stack([a, np.roll(a, -1, 0), np.roll(b, -1, 0), b], 1)
    mesh.add_flat_quads(name, q, mat)


def loop_at(loop2d, z, offset=0.0):
    p = offset_loop(loop2d, offset) if offset else loop2d
    return np.hstack([p, np.full((len(p), 1), z)])


def loft(mesh, name, loop2d, z_list, offsets, mat, inward=False):
    """Loft a 2D loop through z values with a per-ring outward offset.

    Ring normals are taken from the surface itself, so a bevel shades correctly.
    """
    rings = [loop_at(loop2d, z, o) for z, o in zip(z_list, offsets)]
    P = np.stack(rings)                                  # (nz, n, 3)
    da = np.gradient(P, axis=1)
    db = np.gradient(P, axis=0)
    N = np.cross(da, db)
    ln = np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    N /= ln
    # orient outward from the vertical axis through the loop centre
    c = loop2d.mean(0)
    radial = P[:, :, :2] - c[None, None, :]
    sgn = np.sign((N[:, :, 0] * radial[:, :, 0] + N[:, :, 1] * radial[:, :, 1]))
    sgn[sgn == 0] = 1
    N *= sgn[:, :, None]
    if inward:
        N = -N
    # phase 7: a closed loop must be closed again before it becomes a grid.
    # add_grid makes quads for i in 0..n-2 only, so the last column back to the
    # first was never built and every loft had a one-quad gap. In the pendant
    # side view that gap was the "green slot": 3.1 mm tall, 9.5 mm deep, on the
    # right edge at y 21.5..24.6, straight through the frame wall and the cavity
    # wall to the PCB edge (pcb) and the pouch cell end (battery).
    P = np.concatenate([P, P[:, :1]], 1)
    N = np.concatenate([N, N[:, :1]], 1)
    mesh.add_grid(name, P, N, mat)
    return rings


def fan(mesh, name, poly3d, mat, reverse=False):
    poly3d = np.asarray(poly3d, float)
    c = poly3d.mean(0)
    n = len(poly3d)
    a = poly3d
    b = np.roll(poly3d, -1, 0)
    tris = []
    for i in range(n):
        t = [c, a[i], b[i]] if not reverse else [c, b[i], a[i]]
        tris.append(t)
    mesh.add_flat_tris(name, tris, mat)


def fan_normal(mesh, name, poly3d, normal, mat, reverse=False):
    poly3d = np.asarray(poly3d, float)
    c = poly3d.mean(0)
    tris = []
    for i in range(len(poly3d)):
        a = poly3d[i]
        b = poly3d[(i + 1) % len(poly3d)]
        tris.append([c, b, a] if reverse else [c, a, b])
    mesh.add_flat_tris(name, tris, mat)


def box(mesh, name, centre, size, mat, axes=None):
    """Axis-aligned (or framed) box."""
    c = np.asarray(centre, float)
    s = np.asarray(size, float) * 0.5
    if axes is None:
        axes = np.eye(3)
    axes = np.asarray(axes, float)
    corners = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (-1, 1):
                corners.append(c + axes @ np.array([sx * s[0], sy * s[1], sz * s[2]]))
    v = np.array(corners)
    idx = {
        (-1, -1, -1): 0, (1, -1, -1): 1, (-1, 1, -1): 2, (1, 1, -1): 3,
        (-1, -1, 1): 4, (1, -1, 1): 5, (-1, 1, 1): 6, (1, 1, 1): 7,
    }
    faces = [
        [(-1, -1, -1), (1, -1, -1), (1, 1, -1), (-1, 1, -1)],   # -z
        [(-1, -1, 1), (-1, 1, 1), (1, 1, 1), (1, -1, 1)],       # +z
        [(-1, -1, -1), (-1, 1, -1), (-1, 1, 1), (-1, -1, 1)],   # -x
        [(1, -1, -1), (1, -1, 1), (1, 1, 1), (1, 1, -1)],       # +x
        [(-1, -1, -1), (-1, -1, 1), (1, -1, 1), (1, -1, -1)],   # -y
        [(-1, 1, -1), (1, 1, -1), (1, 1, 1), (-1, 1, 1)],       # +y
    ]
    quads = [np.array([v[idx[k]] for k in f]) for f in faces]
    mesh.add_flat_quads(name, np.stack(quads), mat)


def cylinder(mesh, name, p0, p1, radius, mat, seg=24, caps=True, dome=0.0):
    """Capped cylinder from p0 to p1, optionally with a domed far end."""
    p0 = np.asarray(p0, float)
    p1 = np.asarray(p1, float)
    ax = p1 - p0
    L = float(np.linalg.norm(ax))
    ax = ax / max(L, 1e-9)
    u = np.cross(ax, [0, 1.0, 0])
    if np.linalg.norm(u) < 1e-6:
        u = np.cross(ax, [1.0, 0, 0])
    u /= np.linalg.norm(u)
    w = np.cross(ax, u)
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)

    def ring(t, rad):
        return p0 + ax * t + np.outer(np.cos(a) * rad, u) + np.outer(np.sin(a) * rad, w)

    ts, radii = [0.0, L], [radius, radius]
    if dome > 0:
        for k in range(1, 6):
            f = k / 5.0
            ts.append(L + dome * math.sin(f * math.pi / 2))
            radii.append(radius * math.cos(f * math.pi / 2))
    P = np.stack([ring(t, r) for t, r in zip(ts, radii)])
    N = P - (p0 + ax * np.array(ts)[:, None])[:, None, :]
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid(name, np.concatenate([P, P[:1]]), np.concatenate([N, N[:1]]), mat)
    if caps:
        fan_normal(mesh, name + "_cap0", ring(0.0, radius), -ax, mat)
        if dome == 0:
            fan_normal(mesh, name + "_cap1", ring(L, radius), ax, mat, reverse=True)


def torus(mesh, name, centre, e1, e2, r1, r2, minor, mat, nu=18, nv=8):
    """Oval ring in the plane spanned by e1 and e2, with a round tube."""
    c = np.asarray(centre, float)
    e1 = np.asarray(e1, float)
    e1 = e1 / np.linalg.norm(e1)
    e2 = np.asarray(e2, float)
    e2 = e2 - e1 * (e2 @ e1)
    e2 /= np.linalg.norm(e2) + 1e-12
    n = np.cross(e1, e2)
    a = np.linspace(0, 2 * math.pi, nu, endpoint=False)
    b = np.linspace(0, 2 * math.pi, nv, endpoint=False)
    _, B = np.meshgrid(a, b, indexing="ij")
    ring_c = c + np.outer(np.cos(a) * r1, e1) + np.outer(np.sin(a) * r2, e2)
    radial = (np.outer(np.cos(a), e1) + np.outer(np.sin(a), e2))
    radial /= np.linalg.norm(radial, axis=1, keepdims=True) + 1e-12
    P = ring_c[:, None, :] + minor * (np.cos(B)[..., None] * radial[:, None, :]
                                      + np.sin(B)[..., None] * n)
    N = np.cos(B)[..., None] * radial[:, None, :] + np.sin(B)[..., None] * n
    mesh.add_grid(name, np.concatenate([P, P[:1]]), np.concatenate([N, N[:1]]), mat)


def tube_along(mesh, name, path, radius, mat, seg=10, up=(0, 0, 1)):
    """Round tube along a polyline (used for strands and the binder)."""
    path = np.asarray(path, float)
    t = np.gradient(path, axis=0)
    t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-12
    up = np.asarray(up, float)
    pure = []
    for i in range(len(path)):
        u = up - t[i] * (up @ t[i])
        if np.linalg.norm(u) < 1e-6:
            u = np.cross(t[i], [1.0, 0, 0])
        u /= np.linalg.norm(u)
        pure.append(u)
    pure = np.array(pure)
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    P = np.stack([path[i] + radius * (np.outer(np.cos(a), pure[i])
                                      + np.outer(np.sin(a), np.cross(t[i], pure[i])))
                  for i in range(len(path))])
    N = P - path[:, None, :]
    N /= np.linalg.norm(N, axis=2, keepdims=True) + 1e-12
    mesh.add_grid(name, P, N, mat)


def ribbon(mesh, name, centre_path, width_dir, half_width, thickness_dir, half_thick,
           mat, seg=14):
    """A moulded strip: an elliptical section, width in the surface, thickness out.

    A cast gel strand is not flat tape; the elliptical section is what makes it
    read as one.
    """
    path = np.asarray(centre_path, float)
    wd = np.asarray(width_dir, float)
    td = np.asarray(thickness_dir, float)
    a = np.linspace(0, 2 * math.pi, seg, endpoint=False)
    P, N = [], []
    for i in range(len(path)):
        w = wd[i] / np.linalg.norm(wd[i])
        t = td[i] / np.linalg.norm(td[i])
        c = path[i]
        P.append(c + np.outer(np.cos(a) * half_width, w) + np.outer(np.sin(a) * half_thick, t))
        n = (np.outer(np.cos(a) / half_width, w) + np.outer(np.sin(a) / half_thick, t))
        N.append(n / np.linalg.norm(n, axis=1, keepdims=True))
    P = np.array(P)                                # (n, seg, 3)
    N = np.array(N)
    P = np.concatenate([P, P[:1]], 0)
    N = np.concatenate([N, N[:1]], 0)
    mesh.add_grid(name, P, N, mat)
    fan_normal(mesh, name + "_end0", P[0, :-1], -td[0], mat)
    fan_normal(mesh, name + "_end1", P[-2, :-1], td[-1], mat)


# ----------------------------------------------------------------------------
# glTF export
# ----------------------------------------------------------------------------


def shifted_copy(mesh, rules):
    """Exploded copy: each part is moved by the first rule whose prefix matches."""
    out = Mesh()
    for (name, v0, vc, t0, tc) in mesh.parts:
        d = np.zeros(3)
        for pref, dd in rules:
            if name.startswith(pref):
                d = np.asarray(dd, float)
                break
        tris = mesh.t[t0:t0 + tc] - v0
        out.add_raw(name, mesh.v[v0:v0 + vc] + d, mesh.n[v0:v0 + vc], tris, mesh.m[t0:t0 + tc])
    return out.build()


def filtered_copy(mesh, drop_prefixes):
    """A copy without the parts whose name starts with any of these prefixes."""
    out = Mesh()
    for (name, v0, vc, t0, tc) in mesh.parts:
        if any(name.startswith(p) for p in drop_prefixes):
            continue
        tris = mesh.t[t0:t0 + tc] - v0
        out.add_raw(name, mesh.v[v0:v0 + vc], mesh.n[v0:v0 + vc], tris, mesh.m[t0:t0 + tc])
    return out.build()


def write_glb(mesh, path, name="model"):
    mesh.build()
    parts = []
    idx = 0
    blob = bytearray()
    views, accessors = [], []

    def add_view(data, target):
        nonlocal idx
        while len(blob) % 4:
            blob.append(0)
        off = len(blob)
        blob.extend(data.tobytes())
        views.append({"buffer": 0, "byteOffset": off, "byteLength": len(data.tobytes()),
                      "target": target})
        idx += 1
        return idx - 1

    prims = []
    for (pname, v0, vc, t0, tc) in mesh.parts:
        pos = mesh.v[v0:v0 + vc].astype(np.float32)
        nrm = mesh.n[v0:v0 + vc].astype(np.float32)
        i0 = mesh.t[t0:t0 + tc].reshape(-1).astype(np.uint32)
        i0 = (i0 - v0).astype(np.uint32)
        vp = add_view(pos, 34962)
        vn = add_view(nrm, 34962)
        vi = add_view(i0, 34963)
        mn = pos.min(0).tolist()
        mx = pos.max(0).tolist()
        accessors.append({"bufferView": vp, "componentType": 5126, "count": int(vc),
                          "type": "VEC3", "min": mn, "max": mx})
        ap = len(accessors) - 1
        accessors.append({"bufferView": vn, "componentType": 5126, "count": int(vc),
                          "type": "VEC3"})
        an = len(accessors) - 1
        accessors.append({"bufferView": vi, "componentType": 5125, "count": int(len(i0)),
                          "type": "SCALAR"})
        ai = len(accessors) - 1
        mat = int(mesh.m[t0])
        prims.append({"pname": pname, "attributes": {"POSITION": ap, "NORMAL": an},
                      "indices": ai, "material": mat, "mesh_index": len(prims)})

    meshes = [{"name": p["pname"],
               "primitives": [{"attributes": p["attributes"], "indices": p["indices"],
                               "material": p["material"]}]} for p in prims]
    nodes = [{"mesh": i, "name": m["name"]} for i, m in enumerate(meshes)]

    # glTF carries the same look the rasteriser uses: emissive parts glow and the
    # cover glass is transmissive, so a viewer shows glass and not a dark panel.
    mats = []
    ext_used = set()
    for m in MATERIALS:
        entry = {"name": m["name"],
                 "pbrMetallicRoughness": {
                     "baseColorFactor": [float(m["albedo"][0]), float(m["albedo"][1]),
                                         float(m["albedo"][2]), 1.0],
                     "metallicFactor": float(m["metal"]),
                     "roughnessFactor": float(m["rough"])},
                 "doubleSided": True}
        emis = m.get("emis")
        if emis and max(emis) > 0.001:
            peak = max(emis)
            entry["emissiveFactor"] = [float(min(1.0, c / peak)) for c in emis]
            if peak > 1.0:
                entry["extensions"] = {"KHR_materials_emissive_strength":
                                       {"emissiveStrength": round(float(peak), 3)}}
                ext_used.add("KHR_materials_emissive_strength")
        # part 2: a gel is a transparent solid, not a blended decal. A glTF
        # viewer that reads KHR_materials_transmission can bend light through it;
        # transmissionFactor, a thickness and an attenuation colour say how much.
        # This is set BEFORE the alpha branch on purpose: a material with both
        # keys must be exported as transmission, never as alphaMode BLEND.
        if m.get("transmission"):
            entry.setdefault("extensions", {})
            entry["extensions"]["KHR_materials_transmission"] = {
                "transmissionFactor": float(m["transmission"])}
            if m.get("thickness"):
                att = m.get("attenuation_color", (1.0, 1.0, 1.0))
                entry["extensions"]["KHR_materials_volume"] = {
                    "thicknessFactor": float(m["thickness"]),
                    "attenuationDistance": float(m.get("attenuation", 10.0)),
                    "attenuationColor": [float(att[0]), float(att[1]), float(att[2])],
                }
                ext_used.add("KHR_materials_volume")
            entry["extensions"]["KHR_materials_ior"] = {
                "ior": float(m.get("ior", 1.42))}
            ext_used.add("KHR_materials_transmission")
            ext_used.add("KHR_materials_ior")
        elif m.get("trans") or m.get("alpha"):
            # Blended transparency rather than transmission: a viewer's
            # transmission pass samples the bright backdrop and the dark cover
            # glass came out as a milky white panel. Blended alpha keeps the
            # tint, the highlight, and the lit emblem behind it.
            entry["alphaMode"] = "BLEND"
            entry["pbrMetallicRoughness"]["baseColorFactor"][3] = float(
                m.get("alpha", 0.42))
            if m.get("trans"):
                entry["extensions"] = {"KHR_materials_ior": {"ior": float(m.get("ior", 1.5))}}
                ext_used.add("KHR_materials_ior")
        mats.append(entry)

    while len(blob) % 4:
        blob.append(0)
    gltf = {
        "asset": {"version": "2.0", "generator": "H1.58 build_models.py (lelu_geometry.write_glb)"},
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": mats,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    if ext_used:
        gltf["extensionsUsed"] = sorted(ext_used)
    js = json.dumps(gltf, separators=(",", ":")).encode()
    while len(js) % 4:
        js += b" "
    total = 12 + 8 + len(js) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, total))
        f.write(struct.pack("<II", len(js), 0x4E4F534A))
        f.write(js)
        f.write(struct.pack("<II", len(blob), 0x004E4942))
        f.write(bytes(blob))
    print(f"  wrote {path}  parts={len(meshes)} verts={len(mesh.v):,} tris={len(mesh.t):,}")
