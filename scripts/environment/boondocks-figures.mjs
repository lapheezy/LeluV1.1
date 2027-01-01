/**
 * Round 10: build the full-body Boondocks cut-outs from the native 3840 x 2160 owner photo u08.
 *
 * The photo gives the three faces at native resolution (heads only, cut at the photo frame and at the
 * shoulders). This script:
 *   1. crops each face from u08 at native pixels and scales it DOWN into a 1000 x 1600 figure canvas;
 *   2. clips the face with a hand-traced silhouette polygon and the sky flood-fill, so no photo edge,
 *      no neighbour and no sky enters the figure;
 *   3. paints the rest of each character (hair where the photo cut it, body, legs, shoes) in the cel
 *      style with a dark ink outline, so every figure is whole down to the feet;
 *   4. pads the canvas with transparent pixels all round, so the shader never repeats an edge pixel.
 *
 * Run: node scripts/environment/boondocks-figures.mjs
 * Writes: src/app/scene/worlds/assets/boondocks/{huey,riley,granddad}.png (1000 x 1600 with padding)
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "docs/missions/mission-47-1/references/boondocks/u08-brothers-cloudy-sky.jpg";
const OUT = "src/app/scene/worlds/assets/boondocks";
const W = 1000, H = 1600, PAD = 12;
const INK = "#1a1512";
const svgPng = (body, w = W, h = H) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)).png().toBuffer();

/* ---------- native photo helpers ---------- */
async function rawCrop(r) {
  const { data, info } = await sharp(SRC).extract(r).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
function skyMask({ data, w, h }) {
  const isSky = (r, g, b) => {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    if (mx < 120) return false;
    if (b >= r - 8 && b >= g - 10 && r + g + b > 420) return true;
    if (mx > 215 && mx - mn < 26) return true;
    return false;
  };
  const bg = new Uint8Array(w * h), stack = [];
  const push = (x, y) => { if (x < 0 || y < 0 || x >= w || y >= h) return; const i = y * w + x; if (bg[i]) return; const o = i * 3; if (isSky(data[o], data[o + 1], data[o + 2])) { bg[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); }
  for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
  while (stack.length) { const i = stack.pop(), x = i % w, y = (i / w) | 0; push(x + 1, y); push(x - 1, y); push(x, y + 1); push(x, y - 1); }
  const a = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) a[i] = bg[i] ? 0 : 255;
  return a;
}
function smoothPath(pts) {
  const n = pts.length;
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(2)} ${c1[1].toFixed(2)}, ${c2[0].toFixed(2)} ${c2[1].toFixed(2)}, ${p2[0].toFixed(2)} ${p2[1].toFixed(2)}`;
  }
  return d + " Z";
}
/** Composite img at (left, top), cropping the part that falls outside the base. */
async function compositeAt(base, img, left, top) {
  const m = await sharp(img).metadata();
  const x0 = Math.max(0, -left), y0 = Math.max(0, -top);
  const x1 = Math.min(m.width, W - left), y1 = Math.min(m.height, H - top);
  if (x1 <= x0 || y1 <= y0) return base;
  const part = await sharp(img).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
  return sharp(base).composite([{ input: part, left: left + x0, top: top + y0 }]).png().toBuffer();
}
/**
 * Native face: crop u08, remove sky, clip by silhouette polygon, scale DOWN to the box and place it.
 * poly is in crop-normalised coords (0..1); box = {x, y, w, h} on the figure canvas.
 */
async function faceLayer({ crop, poly, box }) {
  const c = await rawCrop(crop);
  const sky = skyMask(c);
  const d = smoothPath(poly.map(([x, y]) => [x * c.w, y * c.h]));
  const mask = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${c.w}" height="${c.h}"><rect width="${c.w}" height="${c.h}" fill="#000"/><path d="${d}" fill="#fff"/></svg>`)).flatten({ background: "#000000" }).extractChannel(0).raw().toBuffer();
  const rgba = Buffer.alloc(c.w * c.h * 4);
  for (let i = 0; i < c.w * c.h; i++) {
    const a = Math.round((mask[i] * sky[i]) / 255);
    rgba[i * 4] = c.data[i * 3]; rgba[i * 4 + 1] = c.data[i * 3 + 1]; rgba[i * 4 + 2] = c.data[i * 3 + 2]; rgba[i * 4 + 3] = a;
  }
  const raw = { raw: { width: c.w, height: c.h, channels: 4 } };
  const scaled = await sharp(rgba, raw).resize(box.w, box.h, { fit: "fill", kernel: "lanczos3" }).png().toBuffer();
  return { scaled, box };
}
/** Draw a silhouette polygon (fill + thick ink) and return the SVG string. */
const polySvg = (poly, box, fill, stroke = 0, colour = INK) => {
  const pts = poly.map(([x, y]) => [box.x + x * box.w, box.y + y * box.h]);
  return `<path d="${smoothPath(pts)}" fill="${fill}"${stroke ? ` stroke="${colour}" stroke-width="${stroke}" stroke-linejoin="round"` : ""}/>`;
};

/* ---------- shared body helpers ---------- */
const limb = (d, fill, lw = 13) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${lw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const seam = (d, lw = 9, colour = INK, op = 0.9) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round" opacity="${op}"/>`;
const ell = (cx, cy, rx, ry, fill, lw = 13) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${INK}" stroke-width="${lw}"/>`;

/* ================================================================== HUEY */
async function buildHuey() {
  const crop = { left: 0, top: 0, width: 1680, height: 1900 };
  // face clip: rounded hairline on top, cheek and jaw contour, open neck at the bottom
  const poly = [
    [0.125, 0.33], [0.145, 0.19], [0.185, 0.115], [0.29, 0.065], [0.46, 0.045], [0.65, 0.05], [0.80, 0.075], [0.868, 0.13],
    [0.898, 0.20], [0.906, 0.30], [0.908, 0.44], [0.902, 0.56], [0.886, 0.655], [0.832, 0.733], [0.75, 0.795], [0.66, 0.84], [0.54, 0.875],
    [0.45, 0.885], [0.35, 0.865], [0.26, 0.81], [0.20, 0.73], [0.155, 0.62], [0.13, 0.47],
  ];
  const box = { x: 140, y: 40, w: 720, h: 814 };
  const face = await faceLayer({ crop, poly, box });

  // afro cloud: ink silhouette, then dark fill, then curls
  const lobes = [];
  const cx = 500, cy = 430, RX = 330, RY = 278;
  for (let i = 0; i < 17; i++) {
    const a = (i / 17) * Math.PI * 2 + 0.15;
    const rx = 98 + 20 * Math.sin(i * 2.3);
    lobes.push([cx + Math.cos(a) * RX, cy + Math.sin(a) * RY, rx, rx * 0.96]);
  }
  lobes.push([500, 420, 350, 285]);
  const lobeEll = (l, extra) => `<ellipse cx="${l[0]}" cy="${l[1]}" rx="${l[2] + extra}" ry="${l[3] + extra}"/>`;
  const afroInk = `<g fill="${INK}">${lobes.map((l) => lobeEll(l, 9)).join("")}</g>`;
  const afroFill = `<g fill="#211b17">${lobes.map((l) => lobeEll(l, 0)).join("")}</g>`;
  const curls = [];
  for (let i = 0; i < 46; i++) {
    const a = (i * 2.399) % (Math.PI * 2), rr = 60 + ((i * 53) % 290);
    const x = cx + Math.cos(a) * rr * 0.95, y = cy + Math.sin(a) * rr * 0.82;
    if (y > 560) continue;
    curls.push(`<path d="M ${x - 17} ${y + 4} q 17 -21 34 0" fill="none" stroke="#3a2e26" stroke-width="8" stroke-linecap="round" opacity="0.65"/>`);
  }
  const headBack = afroInk + afroFill + curls.join("");
  // front outline arc of the afro over the face top (keeps the hairline crisp)
  const hairline = `<path d="M 230 306 C 232 250 236 220 244 195 C 252 162 260 140 273 134 C 296 112 322 98 349 93 C 388 84 432 78 471 77 C 516 76 566 77 608 81 C 650 87 690 92 716 101 C 744 110 758 126 765 146 C 778 165 784 188 787 203" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>`;

  const body = `
    <!-- shadow under the figure is drawn in the scene; neck -->
    ${limb("M 428 700 L 572 700 L 585 830 L 415 830 Z", "#8a614a", 12)}
    ${limb("M 430 760 C 470 800 540 800 575 760 L 580 800 C 540 830 460 830 425 800 Z", "#6f4c39", 0)}
    <!-- legs -->
    ${limb("M 352 1120 L 482 1120 L 470 1280 L 462 1490 L 360 1490 L 350 1270 Z", "#2c2e27")}
    ${limb("M 518 1120 L 648 1120 L 650 1270 L 640 1490 L 538 1490 L 530 1280 Z", "#31332b")}
    ${seam("M 414 1180 L 408 1460", 7, "#1b1d18", 0.7)}
    ${seam("M 590 1180 L 596 1460", 7, "#1b1d18", 0.7)}
    <!-- shoes -->
    ${limb("M 348 1478 L 474 1478 L 486 1520 C 500 1540 502 1568 480 1574 L 336 1574 C 312 1574 310 1545 326 1524 Z", "#e9e1cd")}
    ${limb("M 526 1478 L 652 1478 L 674 1524 C 690 1545 688 1574 664 1574 L 520 1574 C 498 1568 500 1540 514 1520 Z", "#e9e1cd")}
    <path d="M 318 1556 L 488 1556 L 484 1576 L 324 1576 Z" fill="#23201d"/>
    <path d="M 506 1556 L 680 1556 L 676 1576 L 512 1576 Z" fill="#23201d"/>
    ${seam("M 372 1502 L 452 1502 M 548 1502 L 630 1502", 8, INK, 0.85)}
    <!-- torso: olive jacket over a black shirt -->
    ${limb("M 320 760 C 350 725 420 715 500 715 C 580 715 650 725 680 760 L 700 980 L 680 1150 C 600 1172 400 1172 320 1150 L 300 980 Z", "#34432b")}
    <path d="M 315 1020 L 350 1150 C 420 1165 580 1165 650 1150 L 685 1020 L 680 1150 C 600 1172 400 1172 320 1150 Z" fill="#283522" opacity="0.9"/>
    <path d="M 330 780 C 360 750 430 738 500 738 C 570 738 640 750 670 780 L 650 830 C 590 800 410 800 350 830 Z" fill="#445636" opacity="0.8"/>
    <!-- black shirt in the open jacket -->
    <path d="M 445 760 L 555 760 L 540 1080 L 460 1080 Z" fill="#1b1c19" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <!-- jacket lapels -->
    ${limb("M 440 745 L 500 790 L 465 880 L 420 800 Z", "#3d4e32")}
    ${limb("M 560 745 L 500 790 L 535 880 L 580 800 Z", "#3d4e32")}
    ${seam("M 500 800 L 500 1075", 8, "#151812", 0.95)}
    <!-- zipper / button hint and pocket seams -->
    ${seam("M 380 980 L 380 1060 M 620 980 L 620 1060", 7, "#1d2619", 0.85)}
    <!-- sleeves -->
    ${limb("M 318 762 C 270 800 252 930 250 1040 L 258 1120 L 342 1120 L 340 1000 L 350 850 Z", "#2f3d28")}
    ${limb("M 682 762 C 730 800 748 930 750 1040 L 742 1120 L 658 1120 L 660 1000 L 650 850 Z", "#38482e")}
    <!-- hands in pockets -->
    ${limb("M 286 1112 C 280 1150 296 1180 322 1186 C 344 1178 350 1148 342 1112 Z", "#b17f60", 11)}
    ${limb("M 714 1112 C 720 1150 704 1180 678 1186 C 656 1178 650 1148 658 1112 Z", "#b17f60", 11)}
    ${seam("M 276 1150 L 340 1160 M 724 1150 L 660 1160", 9, "#1d2619", 0.9)}
  `;

  let img = await svgPng(headBack);
  img = await compositeAt(img, await svgPng(body), 0, 0);
  img = await compositeAt(img, face.scaled, face.box.x, face.box.y);
  img = await compositeAt(img, await svgPng(hairline), 0, 0);
  // transparent padding
  img = await sharp(img).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(img).toFile(`${OUT}/huey.png`);
}

/* ================================================================== RILEY */
async function buildRiley() {
  const crop = { left: 1300, top: 150, width: 1380, height: 1950 };
  const poly = [
    [0.33, 0.115], [0.39, 0.098], [0.46, 0.092], [0.53, 0.098], [0.59, 0.105], [0.65, 0.118], [0.71, 0.15], [0.775, 0.19],
    [0.812, 0.24], [0.832, 0.30], [0.84, 0.37], [0.862, 0.405], [0.878, 0.44], [0.862, 0.485], [0.842, 0.505], [0.802, 0.555],
    [0.762, 0.605], [0.715, 0.64], [0.67, 0.655], [0.615, 0.645], [0.545, 0.62], [0.46, 0.585], [0.365, 0.55], [0.305, 0.54],
    [0.255, 0.535], [0.21, 0.552], [0.168, 0.578], [0.192, 0.602], [0.232, 0.598], [0.24, 0.56], [0.244, 0.47], [0.236, 0.39],
    [0.23, 0.31], [0.222, 0.235], [0.25, 0.175], [0.29, 0.14],
  ];
  const box = { x: 24, y: -101, w: 952, h: 1345 };
  const face = await faceLayer({ crop, poly, box });
  const headerBack = polySvg(poly, box, "#3d201b", 22);
  const headerLine = polySvg(poly, box, "none", 10);

  const body = `
    <!-- neck under the jaw -->
    ${limb("M 392 720 C 404 696 432 686 462 690 L 556 690 L 604 840 L 388 840 Z", "#8a614a", 12)}
    ${limb("M 420 770 C 460 812 528 812 566 772 L 578 830 C 530 862 464 862 416 828 Z", "#6f4c39", 0)}
    <!-- grey hood bunched behind the neckline -->
    ${limb("M 318 792 C 378 768 440 778 468 828 L 532 828 C 560 778 622 768 682 792 C 704 835 690 902 660 918 L 340 918 C 310 902 296 835 318 792 Z", "#454a4d")}
    <!-- legs: dark jeans -->
    ${limb("M 348 1170 L 482 1170 L 472 1310 L 462 1478 L 356 1478 L 346 1300 Z", "#2a3247")}
    ${limb("M 518 1170 L 652 1170 L 654 1300 L 644 1478 L 538 1478 L 528 1310 Z", "#2f3850")}
    ${seam("M 414 1220 L 408 1450 M 590 1220 L 596 1450", 7, "#1a2032", 0.75)}
    <!-- sneakers -->
    ${limb("M 342 1468 L 474 1468 L 488 1512 C 502 1534 504 1562 480 1568 L 328 1568 C 304 1568 302 1538 320 1516 Z", "#e6dfcc")}
    ${limb("M 526 1468 L 656 1468 L 680 1516 C 696 1538 694 1568 668 1568 L 520 1568 C 496 1562 498 1534 512 1512 Z", "#e6dfcc")}
    <path d="M 306 1550 L 488 1550 L 484 1570 L 314 1570 Z" fill="#26272b"/>
    <path d="M 500 1550 L 684 1550 L 680 1570 L 510 1570 Z" fill="#26272b"/>
    ${seam("M 370 1492 L 450 1492 M 550 1492 L 628 1492", 8, INK, 0.85)}
    <!-- hoodie torso with a neckline dip -->
    ${limb("M 300 800 C 346 778 392 770 430 772 C 450 802 474 830 500 842 C 526 830 550 802 570 772 C 608 770 654 778 700 800 L 720 1010 L 690 1210 C 600 1232 400 1232 310 1210 L 280 1010 Z", "#585d60")}
    <path d="M 285 960 L 320 1205 C 420 1225 580 1225 682 1205 L 715 960 L 690 1210 C 600 1232 400 1232 310 1210 Z" fill="#3c4043" opacity="0.85"/>
    <!-- cream chest band -->
    <path d="M 330 1010 C 430 970 560 900 668 845 L 690 900 C 580 960 450 1030 340 1070 Z" fill="#e8e1ca" stroke="${INK}" stroke-width="0" opacity="0.95"/>
    <path d="M 310 1060 C 420 1020 560 950 688 890 L 696 925 C 570 990 430 1060 315 1100 Z" fill="#c9c2ab" opacity="0.9"/>
    <!-- hoodie pocket and drawstrings -->
    ${seam("M 390 1110 L 610 1110 M 390 1110 L 360 1190 M 610 1110 L 640 1190", 8, "#2c2f31", 0.9)}
    ${seam("M 468 800 C 468 846 472 878 478 905", 10, "#ded8c2", 1)}
    ${seam("M 532 800 C 532 846 528 878 522 905", 10, "#ded8c2", 1)}
    <!-- sleeves -->
    ${limb("M 300 802 C 250 840 232 960 232 1050 L 240 1150 L 330 1150 L 326 1030 L 334 870 Z", "#4a4f52")}
    ${limb("M 700 802 C 750 840 768 960 768 1050 L 760 1150 L 670 1150 L 674 1030 L 666 870 Z", "#5f6467")}
    <!-- cream cuff bands -->
    ${limb("M 240 1110 L 330 1110 L 330 1152 L 242 1152 Z", "#d8d1ba", 11)}
    ${limb("M 670 1110 L 760 1110 L 758 1152 L 670 1152 Z", "#d8d1ba", 11)}
    <!-- hands -->
    ${limb("M 256 1148 C 248 1190 262 1220 288 1226 C 310 1220 316 1188 312 1148 Z", "#b17f60", 11)}
    ${limb("M 744 1148 C 752 1190 738 1220 712 1226 C 690 1220 684 1188 688 1148 Z", "#b17f60", 11)}
  `;

  let img = await svgPng(headerBack);
  img = await compositeAt(img, await svgPng(body), 0, 0);
  img = await compositeAt(img, face.scaled, face.box.x, face.box.y);
  img = await compositeAt(img, await svgPng(headerLine), 0, 0);
  img = await sharp(img).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(img).toFile(`${OUT}/riley.png`);
}

/* ================================================================== GRANDDAD */
async function buildGranddad() {
  const crop = { left: 2620, top: 620, width: 1220, height: 1540 };
  const poly = [
    [0.44, 0.045], [0.52, 0.06], [0.62, 0.075], [0.70, 0.11], [0.82, 0.165], [0.92, 0.26], [0.965, 0.38], [0.98, 0.50],
    [0.978, 0.61], [0.978, 0.66], [0.955, 0.70], [0.90, 0.73], [0.885, 0.79], [0.845, 0.87], [0.785, 0.925],
    [0.705, 0.975], [0.63, 0.985], [0.56, 0.965], [0.52, 0.905], [0.44, 0.865], [0.38, 0.825], [0.33, 0.79],
    [0.30, 0.765], [0.21, 0.77], [0.17, 0.70], [0.11, 0.665], [0.12, 0.60], [0.045, 0.555], [0.02, 0.47], [0.012, 0.39],
    [0.03, 0.28], [0.07, 0.21], [0.09, 0.175], [0.15, 0.145], [0.175, 0.095], [0.23, 0.08], [0.27, 0.095], [0.30, 0.06], [0.37, 0.075],
  ];
  const box = { x: 165, y: -15, w: 683, h: 862 };
  const face = await faceLayer({ crop, poly, box });
  const headerBack = polySvg(poly, box, "#9c9c98", 22);
  const headerLine = polySvg(poly, box, "none", 10);

  const body = `
    <!-- neck and jaw base -->
    ${limb("M 388 790 C 398 720 428 668 468 642 L 556 660 L 580 860 L 404 860 Z", "#8a614a", 12)}
    ${limb("M 420 730 L 568 730 L 580 870 L 410 870 Z", "#9b7057", 0)}
    ${limb("M 430 775 C 470 815 530 815 570 775 L 574 822 C 530 850 470 850 426 822 Z", "#6f4c39", 0)}
    <!-- trousers -->
    ${limb("M 340 1210 L 486 1210 L 476 1340 L 464 1490 L 352 1490 L 340 1330 Z", "#3c3431")}
    ${limb("M 514 1210 L 660 1210 L 660 1330 L 648 1490 L 536 1490 L 524 1340 Z", "#443b37")}
    ${seam("M 412 1260 L 408 1460 M 590 1260 L 594 1460", 7, "#231e1c", 0.75)}
    <!-- loafers -->
    ${limb("M 344 1480 L 468 1480 L 486 1524 C 502 1546 500 1572 474 1576 L 330 1576 C 306 1576 302 1548 320 1526 Z", "#5c3a26")}
    ${limb("M 530 1480 L 654 1480 L 680 1526 C 698 1548 694 1576 670 1576 L 526 1576 C 500 1572 498 1546 514 1524 Z", "#5c3a26")}
    <path d="M 308 1556 L 486 1556 L 482 1578 L 318 1578 Z" fill="#2a1c14"/>
    <path d="M 506 1556 L 684 1556 L 680 1578 L 512 1578 Z" fill="#2a1c14"/>
    ${seam("M 372 1504 L 452 1504 M 550 1504 L 630 1504", 8, "#2a1c14", 0.9)}
    <!-- cardigan torso -->
    ${limb("M 300 790 C 350 760 420 748 500 748 C 580 748 650 760 700 790 L 716 1020 L 690 1230 C 600 1252 400 1252 310 1230 L 284 1020 Z", "#8f6547")}
    <path d="M 288 980 L 320 1226 C 420 1246 580 1246 682 1226 L 712 980 L 690 1230 C 600 1252 400 1252 310 1230 Z" fill="#6f4d36" opacity="0.9"/>
    <!-- cream shirt V -->
    <path d="M 440 755 L 560 755 L 530 990 L 500 1030 L 470 990 Z" fill="#efe7d2" stroke="${INK}" stroke-width="10" stroke-linejoin="round"/>
    <!-- cardigan lapels -->
    ${limb("M 442 748 L 498 792 L 462 900 L 414 810 Z", "#9c7050")}
    ${limb("M 558 748 L 502 792 L 538 900 L 586 810 Z", "#9c7050")}
    ${seam("M 500 1030 L 500 1215", 8, "#5e402c", 0.95)}
    <!-- buttons -->
    ${[1070, 1130, 1190].map((y) => ell(500, y, 11, 11, "#e0d6bf", 6)).join("")}
    <!-- cardigan rib hem -->
    ${seam("M 322 1208 L 678 1208 M 330 1228 L 670 1228", 6, "#5e402c", 0.7)}
    <!-- sleeves -->
    ${limb("M 300 794 C 250 832 232 950 232 1040 L 240 1150 L 332 1150 L 328 1020 L 336 868 Z", "#836044")}
    ${limb("M 700 794 C 750 832 768 950 768 1040 L 760 1150 L 668 1150 L 672 1020 L 664 868 Z", "#98704f")}
    <!-- cream cuffs -->
    ${limb("M 240 1114 L 332 1114 L 332 1152 L 242 1152 Z", "#e8dfc6", 11)}
    ${limb("M 668 1114 L 760 1114 L 758 1152 L 668 1152 Z", "#e8dfc6", 11)}
    <!-- hands -->
    ${limb("M 256 1148 C 248 1190 262 1220 288 1226 C 310 1220 316 1188 312 1148 Z", "#b17f60", 11)}
    ${limb("M 744 1148 C 752 1190 738 1220 712 1226 C 690 1220 684 1188 688 1148 Z", "#b17f60", 11)}
  `;

  let img = await svgPng(headerBack);
  img = await compositeAt(img, await svgPng(body), 0, 0);
  img = await compositeAt(img, face.scaled, face.box.x, face.box.y);
  img = await compositeAt(img, await svgPng(headerLine), 0, 0);
  img = await sharp(img).extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  await sharp(img).toFile(`${OUT}/granddad.png`);
}

mkdirSync(OUT, { recursive: true });
await buildHuey();
await buildRiley();
await buildGranddad();
for (const n of ["huey", "riley", "granddad"]) {
  const f = `${OUT}/${n}.png`, m = await sharp(f).metadata();
  console.log(n, m.width + "x" + m.height, m.channels, m.hasAlpha);
}
