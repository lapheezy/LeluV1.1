#!/usr/bin/env python3
"""LELU fast CAD loop engine (H1-59): visible clock, 5-minute hard step limit.

Permanent rules implemented here:
  - edit the part, not the whole model (cut one region box, replace from patch)
  - top view and mirror overlay first, low resolution
  - two candidates in parallel
  - hard clock per step, 300 s timeout, retry smaller, stop after 2 failures
  - automatic reference-photo outline overlay and mirror error before a judge
  - parts library reused, parameters in params.json
  - cheap geometry check before any render, full gate once before commit
  - one owner per job, strong model lane for shape decision (config only)
  - measure minutes per step and report the slowest step
"""
from __future__ import annotations
import contextlib, json, os, signal, sys, time, traceback
import numpy as np
import cv2
import trimesh
import manifold3d
from scipy.spatial import cKDTree
from shapely.affinity import scale
from shapely.geometry import Polygon
from shapely.ops import transform as shp_transform

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(ROOT, "engineering", "workers"))
import parts as P

PARAMS = P.params()
MAX_STEP_S = float(PARAMS["rules"]["max_step_minutes"]) * 60.0
PPM = float(PARAMS["views"]["top_px_per_mm"])


class StepTimeout(Exception):
    pass


class Clock:
    """Visible step clock + timing table + hard 5-minute limit per step."""
    def __init__(self, out_dir, log_name="engine-clock.log", timings_name="timings.json"):
        self.out_dir = out_dir
        os.makedirs(out_dir, exist_ok=True)
        self.log_path = os.path.join(out_dir, log_name)
        self.timings_path = os.path.join(out_dir, timings_name)
        self.t0 = time.time()
        self.rows = []
        self.failures = 0
        self.stopped = False
        open(self.log_path, "w").close()
        self._emit(f"CLOCK START {time.strftime('%H:%M:%S', time.gmtime())}  limit {MAX_STEP_S/60:.0f} min/step")

    def elapsed(self):
        return time.time() - self.t0

    def _emit(self, line):
        with open(self.log_path, "a") as fh:
            fh.write(line + "\n")
        print(line, flush=True)

    def step(self, name, fn, limit_s=None):
        if self.stopped:
            raise RuntimeError("stage stopped after two failures")
        limit_s = float(limit_s or MAX_STEP_S)
        start = time.time()
        self._emit(f"[CLOCK {self.elapsed()/60:6.2f} min] STEP {name} START (limit {limit_s/60:.1f} min)")
        old = signal.getsignal(signal.SIGALRM)

        def _alarm(_sig, _frm):
            raise StepTimeout(f"step {name} exceeded {limit_s:.0f} s")

        signal.signal(signal.SIGALRM, _alarm)
        signal.setitimer(signal.ITIMER_REAL, limit_s)
        status = "ok"; err = None; value = None
        try:
            value = fn()
        except StepTimeout as exc:
            status = "timeout"; err = str(exc); self.failures += 1
        except Exception as exc:
            status = "error"; err = f"{type(exc).__name__}: {exc}"; self.failures += 1
            traceback.print_exc()
        finally:
            signal.setitimer(signal.ITIMER_REAL, 0.0)
            signal.signal(signal.SIGALRM, old)
        dur = time.time() - start
        self._emit(f"[CLOCK {self.elapsed()/60:6.2f} min] STEP {name} {status.upper()} {dur/60:6.2f} min")
        self.rows.append({"step": name, "status": status, "minutes": round(dur / 60.0, 3),
                          "seconds": round(dur, 2), "limit_minutes": round(limit_s / 60.0, 2),
                          "error": err, "clock_total_minutes_at_end": round(self.elapsed() / 60.0, 3)})
        if status in ("timeout", "error") and self.failures >= 2:
            self.stopped = True
            self._emit("STOP: two failures in this stage; showing pictures so far")
        self.save()
        return status == "ok", value, status

    def save(self, slowest=True):
        data = {"timings": self.rows, "total_minutes": round(self.elapsed() / 60.0, 3),
                "max_step_minutes": round(max([r["minutes"] for r in self.rows], default=0.0), 3),
                "slowest_step": max(self.rows, key=lambda r: r["minutes"])["step"] if self.rows else None}
        json.dump(data, open(self.timings_path, "w"), indent=2)
        return data

    def table(self):
        lines = ["| step | result | minutes | limit |", "|---|---|---:|---:|"]
        for r in self.rows:
            lines.append(f"| {r['step']} | {r['status']} | {r['minutes']:.2f} | {r['limit_minutes']:.1f} |")
        slow = max(self.rows, key=lambda r: r["minutes"]) if self.rows else None
        if slow:
            lines.append(f"| **total** | **{self.elapsed()/60:.2f} min** | | **slowest: {slow['step']} {slow['minutes']:.2f} min** |")
        return "\n".join(lines)


# ---------------------------- geometry helpers ----------------------------

def top_mask(mesh, ppm=None):
    ppm = float(ppm or PPM)
    X0, X1 = PARAMS["views"]["top_frame_x"]; Y0, Y1 = PARAMS["views"]["top_frame_y"]
    W = int(round((X1 - X0) * ppm)); H = int(round((Y1 - Y0) * ppm))
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    tri = v[f][:, :, :2]
    px = np.empty_like(tri)
    px[:, :, 0] = (tri[:, :, 0] - X0) * ppm - 0.5
    px[:, :, 1] = (Y1 - tri[:, :, 1]) * ppm - 0.5
    m = np.zeros((H, W), np.uint8)
    for i in range(0, len(px), 5000):
        cv2.fillPoly(m, [np.round(p).astype(np.int32) for p in px[i:i + 5000]], 255)
    return m > 0, (X0, X1, Y0, Y1, ppm)


def outer_contour(mask):
    cs, _h = cv2.findContours(mask.astype(np.uint8) * 255, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    cs = [c for c in cs if cv2.contourArea(c) > 4.0]
    geoms = []
    for c in cs:
        g = Polygon(c[:, 0, :].astype(float)).buffer(0)
        if g.area > 0.1:
            geoms.append(g)
    if not geoms:
        return None
    from shapely.ops import unary_union
    g = geoms[0] if len(geoms) == 1 else unary_union(geoms).buffer(0)
    if g.geom_type == "MultiPolygon":
        g = max(g.geoms, key=lambda x: x.area)
    return g


def sample_ring(poly, step=0.4):
    if poly.geom_type == "MultiPolygon":
        poly = max(poly.geoms, key=lambda x: x.area)
    r = poly.exterior; n = max(int(r.length / step), 8)
    return np.array([[r.interpolate(float(t)).x, r.interpolate(float(t)).y]
                     for t in np.linspace(0, r.length, n, endpoint=False)])


def mirror_error(mesh, ppm=None):
    mask, frame = top_mask(mesh, ppm)
    poly_px = outer_contour(mask)
    if poly_px is None:
        return {"mirror_max_mm": None, "mirror_mean_mm": None, "iou": 0.0}
    X0, X1, Y0, Y1, p = frame
    # convert pixel polygon -> millimetres (x right, y back/up)
    poly = shp_transform(lambda x, y, z=None: (X0 + (x + 0.5) / p, Y1 - (y + 0.5) / p), poly_px)
    mp = scale(poly, xfact=-1.0, origin=(0.0, 0.0))
    a = sample_ring(poly); b = sample_ring(mp)
    da, _ = cKDTree(b).query(a); db, _ = cKDTree(a).query(b)
    mm = (mask & mask[:, ::-1]).sum() / max((mask | mask[:, ::-1]).sum(), 1)
    # row extents in the shoulder band, in mm
    rows = []
    rows = []
    for y in np.arange(-110, 110.1, 2.0):
        row = int(round((Y1 - y) * p - 0.5))
        if 0 <= row < mask.shape[0]:
            cols = np.where(mask[row])[0]
            if len(cols):
                xl = X0 + (cols.min() + 0.5) / p; xr = X0 + (cols.max() + 0.5) / p
                rows.append(abs(xl + xr))
    return {"mirror_max_mm": round(float(max(da.max(), db.max())), 3),
            "mirror_mean_mm": round(float(max(da.mean(), db.mean())), 3),
            "row_max_mm": round(float(max(rows)), 3) if rows else None,
            "material_iou": round(float(mm), 4),
            "outline_area_mm2": round(float(poly.area), 1),
            "outline_bounds_mm": [round(float(x), 2) for x in poly.bounds]}


def quick_top_picture(mesh, tag, out_dir, ppm=None):
    """Fast shaded orthographic top view (straight down -Z) at low resolution."""
    ppm = float(ppm or PPM)
    X0, X1 = PARAMS["views"]["top_frame_x"]; Y0, Y1 = PARAMS["views"]["top_frame_y"]
    W = int(round((X1 - X0) * ppm)); H = int(round((Y1 - Y0) * ppm))
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    tri = v[f]
    sx = (tri[:, :, 0] - X0) * ppm - 0.5
    sy = (Y1 - tri[:, :, 1]) * ppm - 0.5
    # colour by height z (green low -> bright yellow-green top)
    zc = tri[:, :, 2].mean(axis=1)
    zn = np.clip((zc - zc.min()) / max(zc.max() - zc.min(), 1e-9), 0, 1)
    cols = np.zeros((len(tri), 3), dtype=np.uint8)
    cols[:, 0] = (40 + 80 * zn).astype(np.uint8)
    cols[:, 1] = (150 + 95 * zn).astype(np.uint8)
    cols[:, 2] = (35 + 25 * zn).astype(np.uint8)
    img = np.empty((H, W, 3), dtype=np.uint8); img[:, :] = (18, 18, 22)
    # paint triangles sorted low z first; fast cv2 fill
    order = np.argsort(zc)
    for i in order:
        p = np.array([[sx[i, 0], sy[i, 0]], [sx[i, 1], sy[i, 1]], [sx[i, 2], sy[i, 2]]], np.int32)
        cv2.fillConvexPoly(img, p, tuple(int(c) for c in cols[i]))
    # mirror overlay next to it: green actual, red mirrored, teal overlap, yellow x=0
    mask, _fr = top_mask(mesh, ppm)
    mm = mask[:, ::-1]
    ov = np.full((H, W, 3), 18, dtype=np.uint8)
    ov[mask & mm] = (32, 74, 46); ov[mask & ~mm] = (0, 205, 90); ov[mm & ~mask] = (230, 55, 55)
    for x in np.arange(-240, 240.1, 20):
        c = int(round((x - X0) * ppm - 0.5));
        if 0 <= c < W: cv2.line(ov, (c, 0), (c, H - 1), (58, 58, 64), 1)
    for y in np.arange(-120, 120.1, 20):
        r = int(round((Y1 - y) * ppm - 0.5));
        if 0 <= r < H: cv2.line(ov, (0, r), (W - 1, r), (52, 52, 58), 1)
    c0 = int(round((0 - X0) * ppm - 0.5)); cv2.line(ov, (c0, 0), (c0, H - 1), (255, 230, 30), 1)
    bar_h = 64
    top = np.full((bar_h, W, 3), 24, np.uint8)
    cv2.putText(top, f"{tag}  TOP VIEW  (-Z orthographic, {ppm:.0f} px/mm)", (14, 26),
                cv2.FONT_HERSHEY_SIMPLEX, 0.72, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(top, "left=-X  up=+Y (back)  |  quick low-res picture before any full render", (14, 50),
                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 200), 1, cv2.LINE_AA)
    top_png = os.path.join(out_dir, f"{tag}-top.png")
    cv2.imwrite(top_png, cv2.cvtColor(np.vstack([top, img]), cv2.COLOR_RGB2BGR))
    # overlay picture with metrics in its header
    me = mirror_error(mesh, ppm)
    bar = np.full((bar_h, W, 3), 24, np.uint8)
    cv2.putText(bar, f"{tag}  TOP MIRROR OVERLAY (x -> -x)  mirror error {me['mirror_max_mm']} mm", (14, 26),
                cv2.FONT_HERSHEY_SIMPLEX, 0.68, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, f"green actual | red mirrored | teal overlap | yellow x=0 | IoU {me['material_iou']} | row max {me.get('row_max_mm')} mm", (14, 50),
                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (200, 200, 200), 1, cv2.LINE_AA)
    ov_png = os.path.join(out_dir, f"{tag}-mirror-overlay.png")
    cv2.imwrite(ov_png, cv2.cvtColor(np.vstack([bar, ov]), cv2.COLOR_RGB2BGR))
    return {"top_png": top_png, "overlay_png": ov_png, "mirror": me}


def reference_photo_overlay(mesh, tag, out_dir):
    """Cut the shoulder outline from the reference photo; draw the render outline on top."""
    root = ROOT
    photo_path = os.path.join(root, PARAMS["reference_overlay"]["photo"])
    img = cv2.imread(photo_path)
    if img is None:
        raise RuntimeError(f"reference photo missing: {photo_path}")
    # green gel mask + shoulder outline (largest external contour)
    b, g, r = img[:, :, 0].astype(float), img[:, :, 1].astype(float), img[:, :, 2].astype(float)
    mask = ((g > r * 1.06) & (g > b * 1.20) & (g > 35)).astype(np.uint8) * 255
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8), iterations=2)
    cs, _h = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)[:, 0, :].astype(float)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    # candidate render outline: front orthographic silhouette projected to xz at 2 px/mm
    v = np.asarray(mesh.vertices, float); f = np.asarray(mesh.faces, int)
    tri = v[f][:, :, [0, 2]]
    Wc, Hc = 640, 520
    mn = tri.reshape(-1, 2).min(axis=0); mx = tri.reshape(-1, 2).max(axis=0)
    sc = min((Wc - 80) / max(mx[0] - mn[0], 1), (Hc - 80) / max(mx[1] - mn[1], 1))
    px = (tri[:, :, 0] - mn[0]) * sc + 40
    py = (mx[1] - tri[:, :, 1]) * sc + 40
    rmask = np.zeros((Hc, Wc), np.uint8)
    for i in range(0, len(px), 4000):
        polys = [np.stack([px[j], py[j]], axis=1).astype(np.int32) for j in range(i, min(i + 4000, len(px)))]
        cv2.fillPoly(rmask, polys, 255)
    rcs, _h = cv2.findContours(rmask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    rc = max(rcs, key=cv2.contourArea)[:, 0, :].astype(float)
    # map render contour into reference photo bbox (shoulder photo frame), matching bbox width/height
    rxn = (rc[:, 0] - rc[:, 0].min()) / max(rc[:, 0].max() - rc[:, 0].min(), 1)
    ryn = (rc[:, 1] - rc[:, 1].min()) / max(rc[:, 1].max() - rc[:, 1].min(), 1)
    ox = x0 + rxn * (x1 - x0); oy = y0 + ryn * (y1 - y0)
    canvas = (img * 0.45).astype(np.uint8)
    # reference green outline (cut from photo) in white; render outline in yellow/cyan
    cv2.polylines(canvas, [c.astype(np.int32).reshape(-1, 1, 2)], True, (245, 245, 245), 3, cv2.LINE_AA)
    cv2.polylines(canvas, [np.stack([ox, oy], axis=1).astype(np.int32).reshape(-1, 1, 2)], True, (40, 230, 255), 3, cv2.LINE_AA)
    me = mirror_error(mesh, PPM)
    bh = 64
    bar = np.full((bh, canvas.shape[1], 3), 24, np.uint8)
    cv2.putText(bar, f"{tag}  REFERENCE-PHOTO SHOULDER OUTLINE OVERLAY", (14, 26),
                cv2.FONT_HERSHEY_SIMPLEX, 0.7, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, f"white = green shoulder outline cut from refpack-07 | yellow = render outline | top-view left/right mirror error {me['mirror_max_mm']} mm", (14, 50),
                cv2.FONT_HERSHEY_SIMPLEX, 0.48, (205, 205, 205), 1, cv2.LINE_AA)
    out_png = os.path.join(out_dir, f"{tag}-reference-overlay.png")
    cv2.imwrite(out_png, np.vstack([bar, canvas]))
    return {"reference_overlay_png": out_png, "reference_photo": os.path.relpath(photo_path, root),
            "white_outline": "reference photo green shoulder/upper outline", "yellow_outline": "render front outline",
            "mirror_error_mm": me["mirror_max_mm"]}


# --------------------------- incremental patch -----------------------------

def to_man(m):
    return manifold3d.Manifold(manifold3d.Mesh64(
        vert_properties=np.asarray(m.vertices, dtype=np.float64),
        tri_verts=np.asarray(m.faces, dtype=np.uint32)))


def from_man(man):
    me = man.to_mesh64()
    return trimesh.Trimesh(vertices=np.asarray(me.vert_properties)[:, :3].astype(float),
                           faces=np.asarray(me.tri_verts).astype(int), process=False)


def mirror_mesh(m):
    v = np.asarray(m.vertices, float).copy(); v[:, 0] *= -1.0
    f = np.asarray(m.faces, int)[:, ::-1].copy()
    return trimesh.Trimesh(vertices=v, faces=f, process=False)


def save_mesh_exact(mesh, path):
    """Intermediate candidates: exact float64 arrays in .npz (no float32 STL loss)."""
    np.savez_compressed(path, vertices=np.asarray(mesh.vertices, float), faces=np.asarray(mesh.faces, int))


def load_mesh(path):
    if str(path).endswith(".npz"):
        d = np.load(path)
        return trimesh.Trimesh(vertices=d["vertices"], faces=d["faces"], process=False)
    return trimesh.load(path, force="mesh", process=True)


def region_box(man=True):
    lo = np.asarray(PARAMS["faulty_region"]["box_min"], float)
    hi = np.asarray(PARAMS["faulty_region"]["box_max"], float)
    boxm = trimesh.creation.box(extents=hi - lo)
    boxm.apply_translation(0.5 * (lo + hi))
    return to_man(boxm) if man else boxm


def build_candidate(base_stl, mode, out_stl, clock=None):
    """Incremental patch: keep everything outside the faulty region; replace region only.
    mode='trim'    : region patch = intersection of base and its x-mirror (common symmetric core)
    mode='envelope': region patch = union of base and its x-mirror (symmetric full envelope)
    """
    t0 = time.time()
    base_m = trimesh.load(base_stl, force="mesh", process=True)
    base = to_man(base_m)
    mir = to_man(mirror_mesh(base_m))
    box = region_box(True)
    keep = base - box
    if mode == "trim":
        patch = (base ^ mir) ^ box
    elif mode == "envelope":
        patch = (base + mir) ^ box
    else:
        raise ValueError(mode)
    out = keep + patch
    out_m = from_man(out)
    if out_stl.endswith(".npz"):
        save_mesh_exact(out_m, out_stl)
    else:
        out_m.export(out_stl)
    return {"mode": mode, "out_stl": out_stl, "seconds": round(time.time() - t0, 2),
            "triangles": int(len(out_m.faces)), "bytes": os.path.getsize(out_stl),
            "watertight": bool(out_m.is_watertight), "genus_manifold": int(out.genus())}


def cheap_check(mesh_or_path, label=""):
    """Cheap geometry check before any render: topology + bounds + mirror error, no heavy gate."""
    t0 = time.time()
    m = load_mesh(mesh_or_path) if isinstance(mesh_or_path, str) else mesh_or_path
    v = np.asarray(m.vertices, float); f = np.asarray(m.faces, int)
    tri = v[f]
    area = 0.5 * np.linalg.norm(np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0]), axis=1)
    e = np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]); e.sort(axis=1)
    ue, cnt = np.unique(e, axis=0, return_counts=True)
    euler = len(v) - len(ue) + len(f)
    # connected components without networkx: union-find on vertex edge pairs
    parent = np.arange(len(v))
    def find(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]; a = parent[a]
        return a
    for a, b in np.unique(np.sort(np.vstack([f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]), axis=1), axis=0):
        ra, rb = find(int(a)), find(int(b))
        if ra != rb: parent[ra] = rb
    comps = len({find(i) for i in range(len(v))})
    return {"label": label, "seconds": round(time.time() - t0, 2), "watertight": bool(m.is_watertight),
            "components": comps, "triangles": int(len(f)),
            "boundary_edges": int((cnt == 1).sum()), "edges_gt2": int((cnt > 2).sum()),
            "zero_area_triangles": int((area < 1e-12).sum()), "genus_euler": (2 - euler) / 2.0,
            "bounds_min": [round(float(x), 2) for x in v.min(axis=0)],
            "bounds_max": [round(float(x), 2) for x in v.max(axis=0)]}
