import ast
import json
import math
import os
import struct
import sys
sys.setrecursionlimit(100000)

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
B = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d29/maps/")


def read_npy(path):
    with open(path, "rb") as fh:
        magic = fh.read(6)
        if magic != b"\x93NUMPY":
            raise ValueError("bad npy")
        major, minor = fh.read(2)
        hlen = struct.unpack("<H" if major == 1 else "<I", fh.read(2 if major == 1 else 4))[0]
        header = ast.literal_eval(fh.read(hlen).decode("latin1").strip())
        data = fh.read()
    shape = header["shape"]
    dt = header["descr"]
    if dt == "|u1":
        vals = list(data)
    elif dt == "<f8":
        vals = list(struct.unpack("<" + "d" * (len(data) // 8), data))
    elif dt == "<f4":
        vals = list(struct.unpack("<" + "f" * (len(data) // 4), data))
    else:
        raise ValueError("unsupported dtype " + dt)
    return vals, shape


C, (NU, NZ) = read_npy(B + "C.npy")
L = json.load(open(os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d21/shell/loops.json")))["loops"]
seeds = [(l["name"], l["centre_uz"][0], l["centre_uz"][1]) for l in L if l.get("centre_uz")]


def cov(i, j):
    if i < 0 or j < 0 or i >= NU or j >= NZ:
        return 0
    return 1 if C[i * NZ + j] else 0


for p in range(2):
    N = [0] * (NU * NZ)
    for i in range(NU):
        base = i * NZ
        for j in range(NZ):
            s = 0
            for di in (-1, 0, 1):
                if 0 <= i + di < NU:
                    b2 = (i + di) * NZ
                    for dj in (-1, 0, 1):
                        jj = j + dj
                        if 0 <= jj < NZ and C[b2 + jj]:
                            s += 1
            N[base + j] = 1 if s >= 5 else 0
    C = N
W = NU + 1
edges = {}
outdir = {}


def add(a, b, dx, dz):
    edges.setdefault(a, []).append(b)
    outdir[(a, b)] = (dx, dz)


for j in range(NZ):
    for i in range(NU):
        if not cov(i, j):
            continue
        if not cov(i, j - 1):
            add(j * W + i, j * W + i + 1, 1, 0)
        if not cov(i, j + 1):
            add((j + 1) * W + i + 1, (j + 1) * W + i, -1, 0)
        if not cov(i - 1, j):
            add((j + 1) * W + i, j * W + i, 0, -1)
        if not cov(i + 1, j):
            add(j * W + i + 1, (j + 1) * W + i + 1, 0, 1)
used = set()
loops = []
for a in list(edges.keys()):
    for b in edges[a]:
        if (a, b) in used:
            continue
        used.add((a, b))
        path = [a, b]
        din = outdir[(a, b)]
        cur = b
        closed = False
        while True:
            cands = [c for c in edges.get(cur, ()) if (cur, c) not in used]
            if not cands:
                break
            if len(cands) == 1:
                nxt = cands[0]
            else:
                best = None
                for c in cands:
                    dx, dz = outdir[(cur, c)]
                    t = math.atan2(din[0] * dz - din[1] * dx, din[0] * dx + din[1] * dz)
                    if best is None or t < best[0]:
                        best = (t, c)
                nxt = best[1]
            used.add((cur, nxt))
            din = outdir[(cur, nxt)]
            cur = nxt
            if cur == a:
                closed = True
                break
            path.append(cur)
        if closed and len(path) > 3:
            loops.append([(k % W, k // W) for k in path])


def area(p):
    s = 0
    for k in range(len(p)):
        x1, z1 = p[k]
        x2, z2 = p[(k + 1) % len(p)]
        s += x1 * z2 - x2 * z1
    return s / 2.0


def per(p):
    return sum(math.hypot(p[(k + 1) % len(p)][0] - p[k][0], p[(k + 1) % len(p)][1] - p[k][1]) for k in range(len(p)))


def rdp(pts, eps):
    if len(pts) < 3:
        return pts

    def d(p, a, b):
        ax, bx = a
        ay, by = b
        px, py = p
        dx, dy = bx - ax, by - ay
        if dx == 0 and dy == 0:
            return math.hypot(px - ax, py - ay)
        t = ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)
        t = max(0, min(1, t))
        return math.hypot(px - (ax + t * dx), py - (ay + t * dy))

    dmax = 0
    idx = 0
    for i in range(1, len(pts) - 1):
        dd = d(pts[i], pts[0], pts[-1])
        if dd > dmax:
            dmax = dd
            idx = i
    if dmax > eps:
        return rdp(pts[:idx + 1], eps)[:-1] + rdp(pts[idx:], eps)
    return [pts[0], pts[-1]]


def resample(p, step=0.5):
    out = []
    n = len(p)
    for k in range(n):
        x1, z1 = p[k]
        x2, z2 = p[(k + 1) % n]
        d = math.hypot(x2 - x1, z2 - z1)
        m = max(1, int(math.ceil(d / step)))
        for t in range(m):
            out.append((round(x1 + (x2 - x1) * t / m, 3), round(z1 + (z2 - z1) * t / m, 3)))
    return out


items = []
for p in loops:
    A = area(p)
    P = per(p)
    if P < 20:
        continue
    far = max(range(len(p)), key=lambda k: math.hypot(p[k][0] - p[0][0], p[k][1] - p[0][1]))
    h1 = rdp(p[:far + 1], 1.5)
    h2 = rdp(p[far:] + [p[0]], 1.5)
    s = h1[:-1] + h2[:-1]
    sp = resample(s, 0.5)
    items.append({"pts": sp, "raw_per": P, "sper": per(sp), "area": abs(A), "sign": 1 if A > 0 else -1,
                  "cx": sum(q[0] for q in sp) / len(sp), "cz": sum(q[1] for q in sp) / len(sp)})
items.sort(key=lambda it: -it["area"])
out = []
usednames = set()
for it in items:
    if it["sign"] > 0:
        it["name"] = "outline"
        out.append(it)
        usednames.add("outline")
        continue
    best = None
    for n, x, z in seeds:
        if n in usednames:
            continue
        d = math.hypot(x - it["cx"], z - it["cz"])
        if best is None or d < best[1]:
            best = (n, d)
    if best and best[1] <= 25:
        it["name"] = best[0]
        it["seeddist"] = round(best[1], 2)
        usednames.add(best[0])
    else:
        it["name"] = "unnamed-u%.0f-z%.0f" % (it["cx"], it["cz"])
        it["seeddist"] = None
    out.append(it)
missing = [s[0] for s in seeds if s[0] not in usednames]
print("loops written", len(out))
print("max raw perimeter", max(i["raw_per"] for i in out), "max simplified", max(i["sper"] for i in out))
for it in out:
    print(f"{it['name']:22s} sd={str(it.get('seeddist')):>6s} P_raw={it['raw_per']:8.2f} P_simp={it['sper']:8.2f} A={it['area']:9.1f} pts={len(it['pts'])}")
print("MISSING (no loop in the cover map):", missing)
outdir = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d29/loops")
os.makedirs(outdir, exist_ok=True)
json.dump({"grid": [NU, NZ], "loops": out, "missing": missing}, open(os.path.join(outdir, "loops-d25.json"), "w"))
