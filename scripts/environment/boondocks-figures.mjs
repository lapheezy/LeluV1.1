/**
 * Round 10/11: build the full-body Boondocks cut-outs from the native 3840 x 2160 owner photo u08.
 *
 * The photo gives the three faces at native resolution (heads only, cut at the photo frame and at the
 * shoulders). This script:
 *   1. crops each face from u08 at native pixels, sharpens and lifts it at native size, then scales it
 *      DOWN into a 1000 x 1600 figure canvas (never up);
 *   2. clips the face with a hand-traced silhouette polygon and the sky flood-fill, so no photo edge,
 *      no neighbour and no sky enters the figure;
 *   3. paints the rest of each character (hair where the photo cut it, body, legs, shoes) in the cel
 *      style with the show palette: light side, shadow side, highlights, folds and a dark ink outline;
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
 * Native face: crop u08, remove sky, clip by silhouette polygon, lift and sharpen at native size,
 * scale DOWN to the box and place it.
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
  // Round 11: sharpen the source at NATIVE resolution (an unsharp mask and a small colour lift), never an upsample.
  const tuned = await sharp(rgba, raw)
    .modulate({ brightness: 1.025, saturation: 1.1 })
    .sharpen({ sigma: 1.5, m1: 1.3, m2: 2.7 })
    .raw().toBuffer({ resolveWithObject: true });
  const scaled = await sharp(tuned.data, raw)
    .resize(box.w, box.h, { fit: "fill", kernel: "lanczos3" })
    .sharpen({ sigma: 0.8, m1: 0.85, m2: 1.6 })
    .png().toBuffer();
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
/**
 * Round 11: one cel-shaded shape. A flat base colour, clipped shadow shapes on the far side,
 * clipped light shapes on the sun side, optional bright highlights and ink fold strokes, then the
 * show's ink outline on top (outer weight 14-16 at this 1000 x 1600 size, folds 7-9).
 */
let gid = 0;
const cel = (d, base, o = {}) => {
  const id = "cel" + (++gid);
  const { sh = [], li = [], hi = [], folds = "", lw = 15, shCol = "#00000055", liCol = "#ffffff", foldW = 8 } = o;
  const shapes = (arr, col, op) => arr.map((sd) => `<path d="${sd}" fill="${col}"${op ? ` opacity="${op}"` : ""}/>`).join("");
  const foldSvg = folds ? `<g fill="none" stroke="${INK}" stroke-width="${foldW}" stroke-linecap="round" stroke-linejoin="round" opacity="0.82">${folds}</g>` : "";
  return `<defs><clipPath id="${id}"><path d="${d}"/></clipPath></defs>`
    + `<path d="${d}" fill="${base}"/>`
    + `<g clip-path="url(#${id})">${shapes(sh, shCol)}${shapes(li, liCol)}${shapes(hi, liCol, 0.72)}${foldSvg}</g>`
    + `<path d="${d}" fill="none" stroke="${INK}" stroke-width="${lw}" stroke-linejoin="round" stroke-linecap="round"/>`;
};
/** Fold stroke markup: a list of "M ... C ..." paths joined with the fill none group. */
const creases = (...ds) => ds.map((s) => `<path d="${s}"/>`).join("");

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
  const curlsLit = [];
  for (let i = 0; i < 12; i++) {
    const a = -0.9 + i * 0.22, rr = 210 + (i % 3) * 26;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    curlsLit.push(`<path d="M ${x - 16} ${y + 4} q 16 -20 32 0" fill="none" stroke="#ffb45e" stroke-width="7" stroke-linecap="round" opacity="0.55"/>`);
  }
  const headBack = afroInk + afroFill + curls.join("") + curlsLit.join("");
  // front outline arc of the afro over the face top (keeps the hairline crisp)
  const hairline = `<path d="M 230 306 C 232 250 236 220 244 195 C 252 162 260 140 273 134 C 296 112 322 98 349 93 C 388 84 432 78 471 77 C 516 76 566 77 608 81 C 650 87 690 92 716 101 C 744 110 758 126 765 146 C 778 165 784 188 787 203" fill="none" stroke="${INK}" stroke-width="14" stroke-linecap="round"/>`;

  const body = `
    <!-- neck: lit on the sun side, shaded under the jaw -->
    ${cel("M 428 700 L 572 700 L 586 832 L 414 832 Z", "#8a614a", { lw: 13, sh: ["M 414 756 L 588 764 L 588 836 L 414 836 Z"], li: ["M 538 700 L 592 700 L 592 832 L 538 832 Z"], shCol: "#664534", liCol: "#a4765a" })}
    <!-- legs: dark trousers with shadow side, lit edge and knee folds -->
    ${cel("M 350 1118 L 482 1118 L 470 1280 L 462 1490 L 360 1490 L 348 1272 Z", "#2c2e27", { lw: 14, sh: ["M 346 1118 L 414 1118 L 428 1490 L 360 1490 L 348 1272 Z"], li: ["M 448 1118 L 484 1118 L 474 1290 L 470 1490 L 450 1490 Z"], hi: ["M 458 1150 L 471 1150 L 464 1420 L 455 1420 Z"], shCol: "#1a1c17", liCol: "#3f4338", folds: creases("M 384 1186 L 380 1268", "M 424 1302 L 432 1384", "M 384 1320 L 398 1354"), foldW: 7 })}
    ${cel("M 518 1118 L 650 1118 L 652 1272 L 640 1490 L 538 1490 L 528 1280 Z", "#31332b", { lw: 14, sh: ["M 516 1118 L 574 1118 L 572 1490 L 538 1490 L 528 1280 Z"], li: ["M 618 1118 L 654 1118 L 648 1490 L 620 1490 Z"], hi: ["M 630 1150 L 643 1150 L 637 1420 L 628 1420 Z"], shCol: "#1d1f1a", liCol: "#44483d", folds: creases("M 552 1190 L 556 1272", "M 590 1300 L 584 1390", "M 552 1330 L 566 1362"), foldW: 7 })}
    <!-- shoes: cream sneakers with shaded underside and a lit toe cap -->
    ${cel("M 348 1478 L 474 1478 L 486 1520 C 500 1540 502 1568 480 1574 L 336 1574 C 312 1574 310 1545 326 1524 Z", "#e9e1cd", { lw: 14, sh: ["M 308 1542 L 504 1542 L 504 1580 L 308 1580 Z"], li: ["M 432 1478 L 488 1478 L 502 1542 L 454 1542 Z"], hi: ["M 444 1486 L 480 1486 L 486 1516 L 452 1516 Z"], shCol: "#ada28a", liCol: "#fffaf0", folds: creases("M 356 1502 L 444 1502", "M 326 1546 L 494 1546"), foldW: 7 })}
    ${cel("M 526 1478 L 652 1478 L 674 1524 C 690 1545 688 1574 664 1574 L 520 1574 C 498 1568 500 1540 514 1520 Z", "#e9e1cd", { lw: 14, sh: ["M 496 1542 L 692 1542 L 692 1580 L 496 1580 Z"], li: ["M 612 1478 L 656 1478 L 690 1542 L 632 1542 Z"], hi: ["M 622 1486 L 650 1486 L 672 1516 L 640 1516 Z"], shCol: "#ada28a", liCol: "#fffaf0", folds: creases("M 538 1502 L 630 1502", "M 514 1546 L 684 1546"), foldW: 7 })}
    <path d="M 318 1560 L 486 1560 L 483 1577 L 322 1577 Z" fill="#23201d" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M 510 1560 L 678 1560 L 675 1577 L 514 1577 Z" fill="#23201d" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <!-- torso: olive jacket, shadow on the left and hem, light on the right shoulder, chest highlight and waist folds -->
    ${cel("M 320 760 C 350 725 420 715 500 715 C 580 715 650 725 680 760 L 700 980 L 680 1150 C 600 1172 400 1172 320 1150 L 300 980 Z", "#34432b", { lw: 16,
      sh: ["M 294 742 L 420 742 L 388 1180 L 296 1180 Z", "M 300 1092 L 706 1092 L 690 1178 L 314 1178 Z"],
      li: ["M 566 710 L 706 736 L 706 1004 L 660 952 Z", "M 468 714 L 662 722 L 642 792 L 480 782 Z"],
      hi: ["M 604 762 L 668 782 L 684 1012 L 660 1012 Z"],
      shCol: "#212f1d", liCol: "#48603a",
      folds: creases("M 350 862 C 372 902 368 950 352 992", "M 378 1060 C 420 1078 470 1082 516 1080", "M 640 872 C 622 920 630 968 652 1004", "M 560 1066 C 590 1080 620 1084 654 1078") })}
    <!-- black shirt in the open jacket -->
    ${cel("M 446 762 L 554 762 L 540 1080 L 460 1080 Z", "#1b1c19", { lw: 11, sh: ["M 440 762 L 488 762 L 488 1084 L 450 1084 Z"], li: ["M 522 762 L 560 762 L 544 1084 L 522 1084 Z"], shCol: "#0e0f0d", liCol: "#2d322b" })}
    <!-- jacket lapels, zip seam, pocket seams -->
    ${cel("M 440 745 L 500 790 L 465 880 L 420 800 Z", "#3d4e32", { lw: 12, sh: ["M 414 745 L 462 745 L 448 890 L 410 890 Z"], li: ["M 480 760 L 504 792 L 492 832 L 474 802 Z"], shCol: "#283623", liCol: "#567046" })}
    ${cel("M 560 745 L 500 790 L 535 880 L 580 800 Z", "#3d4e32", { lw: 12, sh: ["M 538 745 L 588 745 L 588 890 L 548 890 Z"], li: ["M 560 748 L 580 790 L 560 822 L 544 792 Z"], shCol: "#2a3924", liCol: "#5d7649" })}
    ${seam("M 500 800 L 500 1075", 8, "#151812", 0.95)}
    ${seam("M 380 980 L 380 1060 M 620 980 L 620 1060", 7, "#1d2619", 0.85)}
    <!-- sleeves: shaded inner side, lit outer side, folds at the elbow and cuff -->
    ${cel("M 318 762 C 270 800 252 930 250 1040 L 258 1120 L 342 1120 L 340 1000 L 350 850 Z", "#2f3d28", { lw: 15, sh: ["M 244 796 L 306 796 L 300 1124 L 244 1124 Z"], li: ["M 318 796 L 354 796 L 348 1124 L 316 1124 Z"], hi: ["M 326 860 L 340 860 L 338 1090 L 324 1090 Z"], shCol: "#1c281a", liCol: "#425937", folds: creases("M 274 906 C 292 930 312 934 330 920", "M 262 982 C 284 1000 306 1002 328 992", "M 262 1088 L 332 1088") })}
    ${cel("M 682 762 C 730 800 748 930 750 1040 L 742 1120 L 658 1120 L 660 1000 L 650 850 Z", "#38482e", { lw: 15, sh: ["M 646 796 L 694 796 L 694 1124 L 652 1124 Z"], li: ["M 710 796 L 758 796 L 752 1124 L 706 1124 Z"], hi: ["M 722 822 L 744 822 L 744 1062 L 726 1062 Z"], shCol: "#22301f", liCol: "#506942", folds: creases("M 722 900 C 700 928 682 932 664 918", "M 736 980 C 714 1000 692 1002 670 992", "M 740 1088 L 668 1088") })}
    <!-- hands in pockets: knuckles and shaded palm -->
    ${cel("M 286 1112 C 280 1150 296 1180 322 1186 C 344 1178 350 1148 342 1112 Z", "#b17f60", { lw: 12, sh: ["M 278 1118 L 314 1118 L 310 1188 L 284 1188 Z"], li: ["M 322 1112 L 348 1112 L 346 1172 L 326 1172 Z"], hi: ["M 330 1122 L 342 1122 L 340 1156 L 332 1156 Z"], shCol: "#875c45", liCol: "#c99b7b", folds: creases("M 306 1128 L 308 1164", "M 324 1126 L 324 1162"), foldW: 6 })}
    ${cel("M 714 1112 C 720 1150 704 1180 678 1186 C 656 1178 650 1148 658 1112 Z", "#b17f60", { lw: 12, sh: ["M 652 1118 L 688 1118 L 690 1188 L 676 1188 Z"], li: ["M 704 1112 L 722 1112 L 720 1172 L 698 1172 Z"], hi: ["M 708 1122 L 720 1122 L 718 1156 L 710 1156 Z"], shCol: "#875c45", liCol: "#c99b7b", folds: creases("M 680 1128 L 680 1164", "M 698 1126 L 696 1162"), foldW: 6 })}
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
    <!-- neck under the jaw, lit on the right -->
    ${cel("M 392 720 C 404 696 432 686 462 690 L 556 690 L 604 840 L 388 840 Z", "#8a614a", { lw: 12, sh: ["M 386 770 L 610 780 L 610 844 L 386 844 Z"], li: ["M 540 690 L 608 690 L 608 840 L 540 840 Z"], shCol: "#664534", liCol: "#a4765a" })}
    <!-- grey hood bunched behind the neckline -->
    ${cel("M 318 792 C 378 768 440 778 468 828 L 532 828 C 560 778 622 768 682 792 C 704 835 690 902 660 918 L 340 918 C 310 902 296 835 318 792 Z", "#454a4d", { lw: 14, sh: ["M 294 790 L 388 790 L 366 924 L 306 924 Z"], li: ["M 612 772 L 702 786 L 696 924 L 630 924 Z"], shCol: "#2e3235", liCol: "#646a6e", folds: creases("M 380 800 C 400 838 398 880 380 906", "M 620 800 C 600 838 602 880 620 906") })}
    <!-- legs: dark blue jeans, shaded inner side and knee folds -->
    ${cel("M 350 1168 L 482 1168 L 472 1310 L 462 1478 L 356 1478 L 346 1300 Z", "#2a3247", { lw: 14, sh: ["M 344 1168 L 412 1168 L 424 1478 L 356 1478 L 346 1300 Z"], li: ["M 452 1168 L 484 1168 L 474 1310 L 470 1478 L 450 1478 Z"], hi: ["M 456 1200 L 470 1200 L 463 1420 L 453 1420 Z"], shCol: "#1a2132", liCol: "#3d4966", folds: creases("M 384 1236 L 380 1314", "M 424 1334 L 432 1404", "M 384 1350 L 398 1382"), foldW: 7 })}
    ${cel("M 518 1168 L 652 1168 L 654 1300 L 644 1478 L 538 1478 L 528 1310 Z", "#2f3850", { lw: 14, sh: ["M 516 1168 L 576 1168 L 572 1478 L 538 1478 L 528 1310 Z"], li: ["M 620 1168 L 654 1168 L 648 1478 L 622 1478 Z"], hi: ["M 630 1200 L 643 1200 L 638 1420 L 628 1420 Z"], shCol: "#1d2539", liCol: "#44516f", folds: creases("M 552 1240 L 556 1318", "M 590 1330 L 584 1406", "M 552 1356 L 566 1386"), foldW: 7 })}
    <!-- sneakers: cream uppers, shaded soles and lit toe caps -->
    ${cel("M 342 1468 L 474 1468 L 488 1512 C 502 1534 504 1562 480 1568 L 328 1568 C 304 1568 302 1538 320 1516 Z", "#e6dfcc", { lw: 14, sh: ["M 300 1538 L 506 1538 L 506 1574 L 300 1574 Z"], li: ["M 430 1468 L 486 1468 L 502 1536 L 452 1536 Z"], hi: ["M 442 1476 L 478 1476 L 486 1508 L 450 1508 Z"], shCol: "#a79c85", liCol: "#fffbf1", folds: creases("M 356 1492 L 444 1492", "M 320 1542 L 494 1542"), foldW: 7 })}
    ${cel("M 526 1468 L 656 1468 L 680 1516 C 696 1538 694 1568 668 1568 L 520 1568 C 496 1562 498 1534 512 1512 Z", "#e6dfcc", { lw: 14, sh: ["M 494 1538 L 698 1538 L 698 1574 L 494 1574 Z"], li: ["M 614 1468 L 660 1468 L 694 1536 L 636 1536 Z"], hi: ["M 624 1476 L 654 1476 L 676 1508 L 642 1508 Z"], shCol: "#a79c85", liCol: "#fffbf1", folds: creases("M 538 1492 L 628 1492", "M 512 1542 L 686 1542"), foldW: 7 })}
    <path d="M 310 1552 L 488 1552 L 485 1569 L 314 1569 Z" fill="#26272b" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M 502 1552 L 682 1552 L 679 1569 L 506 1569 Z" fill="#26272b" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <!-- hoodie torso: grey with a lit right side, shaded left side, hem shadow and folds -->
    ${cel("M 300 800 C 346 778 392 770 430 772 C 450 802 474 830 500 842 C 526 830 550 802 570 772 C 608 770 654 778 700 800 L 720 1010 L 690 1210 C 600 1232 400 1232 310 1210 L 280 1010 Z", "#585d60", { lw: 16,
      sh: ["M 274 790 L 392 790 L 366 1236 L 300 1236 Z", "M 284 1148 L 714 1148 L 696 1236 L 306 1236 Z"],
      li: ["M 590 770 L 726 796 L 726 1040 L 676 986 Z", "M 480 782 L 640 786 L 630 850 L 486 844 Z"],
      hi: ["M 636 836 L 700 852 L 712 1060 L 688 1060 Z"],
      shCol: "#383d40", liCol: "#757c80",
      folds: creases("M 320 920 C 340 966 340 1030 322 1076", "M 356 1132 C 410 1152 470 1158 522 1156", "M 676 930 C 656 972 660 1020 682 1062", "M 560 1136 C 594 1152 628 1156 664 1150") })}
    <!-- cream chest band: horizontal stripe across the hoodie chest, lit top strip and shaded lower strip -->
    ${cel("M 318 952 C 420 968 560 968 686 950 L 684 1014 C 560 1032 420 1032 316 1016 Z", "#e8e1ca", { lw: 0, sh: ["M 310 996 C 420 1016 560 1016 690 996 L 688 1026 C 560 1046 420 1046 312 1026 Z"], li: ["M 318 952 C 420 968 560 968 686 950 L 686 966 C 560 984 420 984 318 968 Z"], shCol: "#c6bea6", liCol: "#fbf6e6" })}
    <!-- hoodie pocket and drawstrings -->
    ${seam("M 390 1132 L 610 1132 M 390 1132 L 360 1200 M 610 1132 L 640 1200", 8, "#2c2f31", 0.9)}
    ${seam("M 468 800 C 468 846 472 878 478 905", 10, "#ded8c2", 1)}
    ${seam("M 532 800 C 532 846 528 878 522 905", 10, "#ded8c2", 1)}
    <!-- sleeves: shaded inner and lit outer sides, elbow folds and cream cuffs -->
    ${cel("M 300 802 C 250 840 232 960 232 1050 L 240 1150 L 330 1150 L 326 1030 L 334 870 Z", "#4a4f52", { lw: 15, sh: ["M 226 836 L 292 836 L 286 1154 L 228 1154 Z"], li: ["M 302 836 L 338 836 L 334 1154 L 300 1154 Z"], hi: ["M 310 900 L 326 900 L 324 1080 L 310 1080 Z"], shCol: "#303437", liCol: "#656b6f", folds: creases("M 258 950 C 278 976 300 980 320 964", "M 244 1030 C 268 1050 292 1052 316 1040") })}
    ${cel("M 700 802 C 750 840 768 960 768 1050 L 760 1150 L 670 1150 L 674 1030 L 666 870 Z", "#5f6467", { lw: 15, sh: ["M 662 836 L 712 836 L 712 1154 L 668 1154 Z"], li: ["M 734 836 L 774 836 L 770 1154 L 730 1154 Z"], hi: ["M 742 900 L 760 900 L 758 1080 L 742 1080 Z"], shCol: "#41474b", liCol: "#8b9296", folds: creases("M 742 950 C 720 976 698 980 680 964", "M 758 1030 C 734 1050 710 1052 688 1040") })}
    ${cel("M 240 1110 L 330 1110 L 330 1152 L 242 1152 Z", "#d8d1ba", { lw: 11, sh: ["M 236 1136 L 334 1136 L 334 1156 L 236 1156 Z"], li: ["M 286 1110 L 334 1110 L 334 1136 L 286 1136 Z"], shCol: "#a89f88", liCol: "#f7f2e2" })}
    ${cel("M 670 1110 L 760 1110 L 758 1152 L 670 1152 Z", "#d8d1ba", { lw: 11, sh: ["M 666 1136 L 764 1136 L 764 1156 L 666 1156 Z"], li: ["M 716 1110 L 764 1110 L 764 1136 L 716 1136 Z"], shCol: "#a89f88", liCol: "#f7f2e2" })}
    <!-- hands: knuckles and shaded palm -->
    ${cel("M 256 1148 C 248 1190 262 1220 288 1226 C 310 1220 316 1188 312 1148 Z", "#b17f60", { lw: 11, sh: ["M 248 1154 L 282 1154 L 280 1228 L 256 1228 Z"], li: ["M 292 1148 L 318 1148 L 316 1210 L 296 1210 Z"], shCol: "#875c45", liCol: "#c99b7b", folds: creases("M 276 1166 L 278 1204", "M 294 1164 L 294 1202"), foldW: 6 })}
    ${cel("M 744 1148 C 752 1190 738 1220 712 1226 C 690 1220 684 1188 688 1148 Z", "#b17f60", { lw: 11, sh: ["M 682 1154 L 716 1154 L 718 1228 L 704 1228 Z"], li: ["M 734 1148 L 750 1148 L 748 1210 L 728 1210 Z"], shCol: "#875c45", liCol: "#c99b7b", folds: creases("M 714 1166 L 714 1204", "M 732 1164 L 730 1202"), foldW: 6 })}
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
    <!-- neck and jaw base, shaded under the chin and lit on the right -->
    ${cel("M 388 790 C 398 720 428 668 468 642 L 556 660 L 580 860 L 404 860 Z", "#8a614a", { lw: 13, sh: ["M 402 730 L 470 700 L 480 866 L 404 866 Z", "M 414 790 L 586 800 L 586 866 L 414 866 Z"], li: ["M 528 660 L 590 660 L 590 860 L 528 860 Z"], shCol: "#634333", liCol: "#a4765a" })}
    <!-- trousers: dark brown-grey with lit right edge, shadow side and knee folds -->
    ${cel("M 340 1208 L 486 1208 L 476 1340 L 464 1490 L 352 1490 L 340 1330 Z", "#3c3431", { lw: 14, sh: ["M 336 1208 L 408 1208 L 422 1490 L 352 1490 L 340 1330 Z"], li: ["M 452 1208 L 488 1208 L 478 1340 L 472 1490 L 450 1490 Z"], hi: ["M 456 1240 L 470 1240 L 463 1420 L 453 1420 Z"], shCol: "#262120", liCol: "#574c47", folds: creases("M 382 1262 L 378 1338", "M 424 1352 L 432 1418", "M 384 1366 L 398 1396"), foldW: 7 })}
    ${cel("M 514 1208 L 660 1208 L 660 1330 L 648 1490 L 536 1490 L 524 1340 Z", "#443b37", { lw: 14, sh: ["M 512 1208 L 572 1208 L 570 1490 L 536 1490 L 524 1340 Z"], li: ["M 626 1208 L 662 1208 L 656 1490 L 628 1490 Z"], hi: ["M 634 1240 L 648 1240 L 642 1420 L 630 1420 Z"], shCol: "#2b2522", liCol: "#645750", folds: creases("M 552 1264 L 556 1340", "M 592 1354 L 586 1420", "M 554 1368 L 568 1398"), foldW: 7 })}
    <!-- loafers: brown leather with shaded heel, lit toe and stitched seam -->
    ${cel("M 344 1480 L 468 1480 L 486 1524 C 502 1546 500 1572 474 1576 L 330 1576 C 306 1576 302 1548 320 1526 Z", "#5c3a26", { lw: 14, sh: ["M 300 1548 L 504 1548 L 504 1580 L 300 1580 Z", "M 302 1480 L 372 1480 L 356 1578 L 304 1578 Z"], li: ["M 428 1480 L 486 1480 L 502 1548 L 450 1548 Z"], hi: ["M 442 1488 L 478 1488 L 486 1522 L 454 1522 Z"], shCol: "#3a2418", liCol: "#966a48", folds: creases("M 360 1506 L 452 1506", "M 328 1550 L 494 1550"), foldW: 7 })}
    ${cel("M 530 1480 L 654 1480 L 680 1526 C 698 1548 694 1576 670 1576 L 526 1576 C 500 1572 498 1546 514 1524 Z", "#5c3a26", { lw: 14, sh: ["M 496 1548 L 700 1548 L 700 1580 L 496 1580 Z", "M 498 1480 L 566 1480 L 552 1578 L 498 1578 Z"], li: ["M 614 1480 L 660 1480 L 694 1548 L 636 1548 Z"], hi: ["M 624 1488 L 652 1488 L 676 1522 L 642 1522 Z"], shCol: "#3a2418", liCol: "#966a48", folds: creases("M 546 1506 L 636 1506", "M 516 1550 L 686 1550"), foldW: 7 })}
    <path d="M 308 1560 L 484 1560 L 481 1578 L 314 1578 Z" fill="#2a1c14" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <path d="M 506 1560 L 682 1560 L 679 1578 L 512 1578 Z" fill="#2a1c14" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>
    <!-- cardigan torso: tan-brown with shadow left and hem, light on the right shoulder, ribbed hem folds -->
    ${cel("M 300 790 C 350 760 420 748 500 748 C 580 748 650 760 700 790 L 716 1020 L 690 1230 C 600 1252 400 1252 310 1230 L 284 1020 Z", "#8f6547", { lw: 16,
      sh: ["M 278 786 L 396 786 L 372 1256 L 304 1256 Z", "M 300 1168 L 704 1168 L 692 1256 L 312 1256 Z"],
      li: ["M 594 746 L 724 778 L 724 1030 L 676 976 Z", "M 480 750 L 636 754 L 624 818 L 488 812 Z"],
      hi: ["M 640 820 L 700 836 L 712 1050 L 688 1050 Z"],
      shCol: "#644732", liCol: "#b2835f",
      folds: creases("M 326 900 C 348 946 346 1010 328 1058", "M 356 1146 C 412 1166 470 1170 524 1168", "M 676 910 C 656 952 660 1000 682 1044", "M 562 1150 C 596 1166 632 1170 666 1164", "M 330 1210 L 670 1210", "M 336 1230 L 664 1230"), foldW: 7 })}
    <!-- cream shirt V with a shaded fold and a lit edge -->
    ${cel("M 440 755 L 560 755 L 530 990 L 500 1030 L 470 990 Z", "#efe7d2", { lw: 11, sh: ["M 440 755 L 490 755 L 500 1040 L 462 1000 Z"], li: ["M 524 755 L 566 755 L 540 1000 L 516 1000 Z"], hi: ["M 500 760 L 528 760 L 510 960 L 500 960 Z"], shCol: "#c0b59c", liCol: "#fffaf0", folds: creases("M 506 790 C 512 840 510 900 500 960"), foldW: 6 })}
    <!-- cardigan lapels and button band -->
    ${cel("M 442 748 L 498 792 L 462 900 L 414 810 Z", "#9c7050", { lw: 12, sh: ["M 410 748 L 454 748 L 446 906 L 404 906 Z"], li: ["M 476 772 L 502 792 L 490 840 L 468 810 Z"], shCol: "#744f37", liCol: "#b98a64" })}
    ${cel("M 558 748 L 502 792 L 538 900 L 586 810 Z", "#9c7050", { lw: 12, sh: ["M 534 748 L 588 748 L 588 906 L 544 906 Z"], li: ["M 556 760 L 580 800 L 560 840 L 540 798 Z"], shCol: "#76513a", liCol: "#bd8e68" })}
    ${seam("M 500 1030 L 500 1215", 8, "#5e402c", 0.95)}
    ${[1070, 1130, 1190].map((y) => ell(500, y, 11, 11, "#e0d6bf", 6)).join("")}
    <!-- sleeves: shaded inner side, lit outer side, elbow folds and cream cuffs -->
    ${cel("M 300 794 C 250 832 232 950 232 1040 L 240 1150 L 332 1150 L 328 1020 L 336 868 Z", "#836044", { lw: 15, sh: ["M 226 830 L 292 830 L 286 1154 L 228 1154 Z"], li: ["M 304 830 L 340 830 L 336 1154 L 302 1154 Z"], hi: ["M 312 890 L 328 890 L 326 1076 L 312 1076 Z"], shCol: "#5c422f", liCol: "#a17a58", folds: creases("M 258 942 C 278 968 300 972 320 956", "M 244 1024 C 268 1044 292 1046 316 1034") })}
    ${cel("M 700 794 C 750 832 768 950 768 1040 L 760 1150 L 668 1150 L 672 1020 L 664 868 Z", "#98704f", { lw: 15, sh: ["M 660 830 L 712 830 L 712 1154 L 666 1154 Z"], li: ["M 734 830 L 774 830 L 770 1154 L 730 1154 Z"], hi: ["M 742 890 L 760 890 L 758 1076 L 742 1076 Z"], shCol: "#6d4e37", liCol: "#bd9168", folds: creases("M 742 942 C 720 968 698 972 680 956", "M 758 1024 C 734 1044 710 1046 688 1034") })}
    ${cel("M 240 1114 L 332 1114 L 332 1152 L 242 1152 Z", "#e8dfc6", { lw: 11, sh: ["M 236 1138 L 336 1138 L 336 1156 L 236 1156 Z"], li: ["M 286 1114 L 336 1114 L 336 1138 L 286 1138 Z"], shCol: "#b3a88d", liCol: "#fcf7e8" })}
    ${cel("M 668 1114 L 760 1114 L 758 1152 L 668 1152 Z", "#e8dfc6", { lw: 11, sh: ["M 664 1138 L 764 1138 L 764 1156 L 664 1156 Z"], li: ["M 716 1114 L 764 1114 L 764 1138 L 716 1138 Z"], shCol: "#b3a88d", liCol: "#fcf7e8" })}
    <!-- hands: knuckles and shaded palm -->
    ${cel("M 256 1148 C 248 1190 262 1220 288 1226 C 310 1220 316 1188 312 1148 Z", "#b17f60", { lw: 11, sh: ["M 248 1154 L 282 1154 L 280 1228 L 256 1228 Z"], li: ["M 292 1148 L 318 1148 L 316 1210 L 296 1210 Z"], shCol: "#875c45", liCol: "#c99b7b", folds: creases("M 276 1166 L 278 1204", "M 294 1164 L 294 1202"), foldW: 6 })}
    ${cel("M 744 1148 C 752 1190 738 1220 712 1226 C 690 1220 684 1188 688 1148 Z", "#b17f60", { lw: 11, sh: ["M 682 1154 L 716 1154 L 718 1228 L 704 1228 Z"], li: ["M 734 1148 L 750 1148 L 748 1210 L 728 1210 Z"], shCol: "#875c45", liCol: "#c99b7b", folds: creases("M 714 1166 L 714 1204", "M 732 1164 L 730 1202"), foldW: 6 })}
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
