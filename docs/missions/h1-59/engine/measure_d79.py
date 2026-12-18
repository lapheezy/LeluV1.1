#!/usr/bin/env python3
"""D79 measure D77 geometry against the corrected back reference mask (whole gel vest, all drips)."""
import json, os, sys, time
import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "docs", "missions", "h1-58", "models"))
import engine as E, job_d71 as J

FAST = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d79-fast")
D77 = os.path.join(ROOT, "docs/missions/h1-59/evidence/step8d77/vest-moulded-d77.stl")
REF_BACK = os.path.join(ROOT, "docs/missions/h1-58/reference/vest-reference-pack/refpack-06-back-elevation.jpg")
MASK = os.path.join(FAST, "D79-back-corrected-mask.png")


def back_metrics_corrected(mesh, ppm=2.0):
    mask, fr = J.sil_mask(mesh, ppm)
    c = J.outer_contour(mask)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    rimg = cv2.imread(REF_BACK)
    rm = cv2.imread(MASK, 0)
    ys, xs = np.where(rm > 0)
    rx0, rx1, ry0, ry1 = xs.min(), xs.max(), ys.min(), ys.max()
    crop = (rm[ry0:ry1 + 1, rx0:rx1 + 1] > 0).astype(np.uint8) * 255
    tw = int(round(x1 - x0)); th = int(round(y1 - y0))
    res = cv2.resize(crop, (tw + 1, th + 1), interpolation=cv2.INTER_NEAREST) > 0
    rmap = np.zeros(mask.shape, bool)
    ox, oy = int(round(x0)), int(round(y0))
    rmap[oy:oy + res.shape[0], ox:ox + res.shape[1]] = res
    rows = []
    for yy in range(int(y0) + 1, int(y1)):
        xs2 = np.where(mask[yy])[0]; rs = np.where(rmap[yy])[0]
        if len(xs2) == 0 or len(rs) == 0:
            continue
        dl = abs(xs2.min() - rs.min()) / ppm; dr = abs(xs2.max() - rs.max()) / ppm
        rows.append((yy, dl, dr, max(dl, dr)))
    rows = np.array(rows)
    cx = int(round((x0 + x1) / 2)); col = np.where(mask[:, cx])[0]
    out = {"outline_error_max_mm": round(float(rows[:, 3].max()), 2),
           "outline_error_mean_mm": round(float(rows[:, 3].mean()), 2),
           "d77_aspect": round(float((x1 - x0) / (y1 - y0)), 3),
           "ref_aspect": round(float((rx1 - rx0) / (ry1 - ry0)), 3),
           "width_mm": round(float((x1 - x0) / ppm), 1),
           "height_mm": round(float((y1 - y0) / ppm), 1),
           "ref_mask_px": int((rm > 0).sum()), "ref_mask_bbox_px": [int(rx0), int(rx1), int(ry0), int(ry1)],
           "mask": mask, "contour": c, "rmap": rmap, "rimg": rimg}
    return out, rows


def diag_rows(rows, mask, ppm=2.0, zmin=0.0, zmax=35.0):
    # yy -> z: sil_mask maps py=(zmax-z)*ppm+10; find bbox z from mesh not available here, use rows range via mask? pass zmax separately
    return rows


def main():
    fb = open(os.path.join(FAST, "clock-d79.log"), "a"); fb.write("measure_start " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    m = E.load_mesh(D77)
    fm = J.side_metrics(m, "front")
    bm, rows = back_metrics_corrected(m)
    # z mapping for sil_mask: mn,mx from mesh tri x,z
    mask0, fr0 = J.sil_mask(m, 2.0); mn, mx, ppm = fr0
    z = mx[1] - (rows[:, 0] - 10) / ppm
    d = np.column_stack([z, rows[:, 1], rows[:, 2], rows[:, 3]])
    top = d[np.argsort(d[:, 3])[-10:]][::-1]
    print("old back 220.5 / 25.99 vs corrected back", bm["outline_error_max_mm"], bm["outline_error_mean_mm"], "front", fm["outline_error_max_mm"], fm["outline_error_mean_mm"])
    print("worst corrected back rows (z, dl, dr, max):")
    for r in top: print("z %.1f dl %.1f dr %.1f max %.1f" % tuple(r))
    low = d[(d[:, 0] >= 0) & (d[:, 0] <= 35)]
    print("bottom 0..35 mm rows", len(low), "max", float(low[:, 3].max()) if len(low) else None, "mean", round(float(low[:, 3].mean()), 2) if len(low) else None)
    for zq in [12, 17, 22, 27, 35]:
        if len(low):
            i = np.argmin(abs(low[:, 0] - zq)); print("  z %.1f dl %.1f dr %.1f max %.1f" % tuple(low[i]))
    # pictures: back vs reference and back outline difference with corrected mask
    img = J.render_shaded(m, "back"); rimg = bm["rimg"]; c = bm["contour"]; rmap = bm["rmap"]
    rr_mask = cv2.imread(MASK, 0)
    rys, rxs = np.where(rr_mask > 0)
    rx0, rx1, ry0, ry1 = rxs.min(), rxs.max(), rys.min(), rys.max()
    rmap_ref = np.zeros((rimg.shape[0], rimg.shape[1]), np.uint8)
    tmp = cv2.resize(rmap.astype(np.uint8) * 255, (int(rx1 - rx0 + 1), int(ry1 - ry0 + 1)), interpolation=cv2.INTER_NEAREST)
    rmap_ref[int(ry0):int(ry1) + 1, int(rx0):int(rx1) + 1] = tmp
    cs, _ = cv2.findContours(rmap_ref, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    ov = (rimg * 0.45).astype(np.uint8)
    cv2.drawContours(ov, cs, -1, (245, 245, 245), 2)
    x0, y0 = c[:, 0].min(), c[:, 1].min(); x1, y1 = c[:, 0].max(), c[:, 1].max()
    cx, cy = int(round((x0 + x1) / 2)), int(round((y0 + y1) / 2))
    mm = cv2.resize(mask0.astype(np.uint8) * 255, (rimg.shape[1], rimg.shape[0]))
    H = max(img.shape[0], rimg.shape[0], ov.shape[0])
    def pad(im):
        o = np.full((H, im.shape[1], 3), 18, np.uint8); o[:im.shape[0]] = im; return o
    sbs = np.hstack([pad(img), pad(rimg), pad(ov)])
    bar = np.full((76, sbs.shape[1], 3), 24, np.uint8)
    cv2.putText(bar, f"D79 CORRECTED BACK vs REFERENCE | outline error max {bm['outline_error_max_mm']:.1f} mm mean {bm['outline_error_mean_mm']:.1f} mm | old bad mask gave 220.5 / 25.99", (14, 28), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (245, 245, 245), 2, cv2.LINE_AA)
    cv2.putText(bar, "left: D77 back | middle: back reference | right: white=corrected gel mask outline | width 405.0 mm | same D77 geometry", (14, 54), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (205, 205, 205), 1, cv2.LINE_AA)
    p1 = os.path.join(FAST, "D79-FINAL-back-vs-reference-corrected.png"); cv2.imwrite(p1, np.vstack([bar, sbs]))
    diff = np.full((bm["mask"].shape[0], bm["mask"].shape[1], 3), 18, np.uint8)
    diff[bm["mask"] & bm["rmap"]] = (32, 80, 50); diff[bm["mask"] & ~bm["rmap"]] = (0, 210, 90); diff[bm["rmap"] & ~bm["mask"]] = (230, 55, 55)
    cv2.polylines(diff, [c.astype(np.int32).reshape(-1, 1, 2)], True, (0, 255, 120), 2)
    for cc in cs:
        cv2.polylines(diff, [cc], True, (255, 255, 255), 2)
    bar2 = np.full((56, diff.shape[1], 3), 24, np.uint8)
    cv2.putText(bar2, f"D79 CORRECTED BACK OUTLINE DIFFERENCE: green=model only, red=ref only, teal=overlap | max {bm['outline_error_max_mm']:.1f} mm mean {bm['outline_error_mean_mm']:.1f} mm", (14, 24), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (245, 245, 245), 1, cv2.LINE_AA)
    p2 = os.path.join(FAST, "D79-FINAL-back-outline-difference-corrected.png"); cv2.imwrite(p2, np.vstack([bar2, diff]))
    # save corrected mask preview already exists; JSON
    rep = {"step": "D79", "geometry": "D77 unchanged", "stl": os.path.relpath(D77, ROOT),
           "front_unchanged": {"max_mm": fm["outline_error_max_mm"], "mean_mm": fm["outline_error_mean_mm"]},
           "back_old_bad_mask": {"max_mm": 220.5, "mean_mm": 25.99},
           "back_corrected_mask": {k: bm[k] for k in ("outline_error_max_mm", "outline_error_mean_mm", "width_mm", "height_mm", "d77_aspect", "ref_aspect", "ref_mask_px", "ref_mask_bbox_px")},
           "bottom_0_35mm": {"rows": int(len(low)), "max_mm": round(float(low[:, 3].max()), 2) if len(low) else None, "mean_mm": round(float(low[:, 3].mean()), 2) if len(low) else None},
           "worst_rows": [{"z_mm": round(float(r[0]), 1), "dl_mm": round(float(r[1]), 1), "dr_mm": round(float(r[2]), 1), "max_mm": round(float(r[3]), 1)} for r in top],
           "pictures": {"mask": os.path.relpath(MASK, ROOT), "mask_on_photo": os.path.relpath(os.path.join(FAST, "D79-back-mask-on-photo.png"), ROOT),
                        "back_vs_reference": os.path.relpath(p1, ROOT), "back_difference": os.path.relpath(p2, ROOT)},
           "kept_edit": 0}
    json.dump(rep, open(os.path.join(FAST, "job-d79-report.json"), "w"), indent=2)
    fb.write("measure_stop " + time.strftime("%H:%M:%S", time.gmtime()) + "\n"); fb.flush()
    print(json.dumps(rep["back_corrected_mask"], indent=2))


if __name__ == "__main__":
    main()
