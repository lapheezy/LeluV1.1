#!/usr/bin/env python3
"""D59 F8 close-up: reference vs model at 8 px/mm, camera numbers printed."""
import cv2, numpy as np
D = "docs/missions/h1-59/evidence/step8d59"
cmp = cv2.imread(D + "/pics/step8d59-compare-front.png")
def rect(ox):
    return ox + 680 - 460, 122 + 670 - int((330 - 292.5) * 2), ox + 680 - 140, 122 + 670 - int((150 - 292.5) * 2)
parts = []
for side, title in [("ref", "REFERENCE front - F8 area - 8.0 px/mm"), ("model", "D59 BODY front - F8 area - 8.0 px/mm")]:
    x0, y0, x1, y1 = rect(0 if side == "ref" else 1370)
    crop = cmp[y0:y1, x0:x1]
    parts.append((cv2.resize(crop, (crop.shape[1] * 4, crop.shape[0] * 4), interpolation=cv2.INTER_CUBIC), title))
h, w = parts[0][0].shape[:2]
bars = [np.full((70, w, 3), 24, np.uint8) for _ in range(2)]
for b, (_, t) in zip(bars, parts):
    cv2.putText(b, t, (16, 44), cv2.FONT_HERSHEY_SIMPLEX, 0.9, (245, 245, 245), 2, cv2.LINE_AA)
both = np.hstack([np.vstack([bars[0], parts[0][0]]), np.full((70 + h, 12, 3), 245, np.uint8), np.vstack([bars[1], parts[1][0]])])
top = np.full((56, both.shape[1], 3), 28, np.uint8)
cv2.putText(top, "D59 F8 close-up  |  reference vs model at same scale  |  8.0 px = 1 mm  |  orange = outline  |  cyan = traced holes", (16, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.78, (245, 245, 245), 2, cv2.LINE_AA)
bot = np.full((92, both.shape[1], 3), 24, np.uint8)
cv2.putText(bot, "Orthographic front camera: forward [0, 1, 0], right [1, 0, 0], up [0, 0, 1]; centre_x 0.0 mm, centre_z 292.5 mm; crop centre x -150 mm, z 240 mm; px_per_mm 8.0", (16, 34), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (220, 220, 220), 1, cv2.LINE_AA)
cv2.putText(bot, "Crop window: x -230..-70 mm, z 150..330 mm (160 x 180 mm -> 1280 x 1440 px per panel). Source: 2 px/mm compare panels enlarged x4.", (16, 68), cv2.FONT_HERSHEY_SIMPLEX, 0.62, (220, 220, 220), 1, cv2.LINE_AA)
cv2.imwrite(D + "/pics/step8d59-f8-closeup-8px.png", np.vstack([top, both, bot]))
