#!/usr/bin/env node
/**
 * Build LÉLU's Earth and deep-sky textures from NASA satellite data.
 *
 *   node scripts/cosmos/build-earth-textures.mjs [--cache <dir>] [--out public/cosmos/earth]
 *
 * Every pixel comes from a named NASA product (see SOURCES); nothing is painted
 * or generated. Downloads are kept in --cache (outside the repository), so a
 * second run is offline. No key, no spend.
 *
 *   day-{1024,2048,4096}.webp   Blue Marble colour. Land carries shaded relief.
 *   data-{1024,2048}.jpg        R night lights · G water mask · B cloud cover
 *   sky-2048.webp               Deep Star Maps 2020 (diffuse Milky Way)
 *   manifest.json               sources, dates, licence, sizes
 *
 * All maps are plate carrée (EPSG:4326): column 0 is 180°W, row 0 is 90°N.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { EXRLoader } from "three/examples/jsm/loaders/EXRLoader.js";
import { FloatType } from "three";

const arg = (name, fallback) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const cache = arg("--cache", path.join(os.tmpdir(), "lelu-earth-src"));
const out = arg("--out", "public/cosmos/earth");
fs.mkdirSync(cache, { recursive: true });
fs.mkdirSync(out, { recursive: true });

const CLOUD_DATE = "2026-09-22"; // equinox: both poles are lit, so cloud is observed everywhere
const wms = (layer, bbox, w, h, format = "image/jpeg", time = "") =>
  `https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&CRS=EPSG:4326&STYLES=&LAYERS=${layer}&BBOX=${bbox}&WIDTH=${w}&HEIGHT=${h}&FORMAT=${format}${time && `&TIME=${time}`}`;
const WORLD = "-90,-180,90,180";
const WEST = "-90,-180,90,0";
const EAST = "-90,0,90,180";

const SOURCES = {
  "ng_w.jpg": wms("BlueMarble_NextGeneration", WEST, 4096, 4096),
  "ng_e.jpg": wms("BlueMarble_NextGeneration", EAST, 4096, 4096),
  "bm_w.jpg": wms("BlueMarble_ShadedRelief_Bathymetry", WEST, 4096, 4096),
  "bm_e.jpg": wms("BlueMarble_ShadedRelief_Bathymetry", EAST, 4096, 4096),
  "night.jpg": wms("VIIRS_Black_Marble", WORLD, 4096, 2048, "image/jpeg", "2016-01-01"),
  "water.png": wms("OSM_Land_Water_Map", WORLD, 4096, 2048, "image/png"),
  "cl_NOAA20.jpg": wms("VIIRS_NOAA20_CorrectedReflectance_TrueColor", WORLD, 4096, 2048, "image/jpeg", CLOUD_DATE),
  "cl_NOAA21.jpg": wms("VIIRS_NOAA21_CorrectedReflectance_TrueColor", WORLD, 4096, 2048, "image/jpeg", CLOUD_DATE),
  "cl_SNPP.jpg": wms("VIIRS_SNPP_CorrectedReflectance_TrueColor", WORLD, 4096, 2048, "image/jpeg", CLOUD_DATE),
  "m.exr": "https://assets.science.nasa.gov/content/dam/science/cds/svs/a000000/a004800/a004851/milkyway_2020_4k.exr",
};

await Promise.all(
  Object.entries(SOURCES).map(async ([file, url]) => {
    const target = path.join(cache, file);
    if (fs.existsSync(target)) return;
    const res = await fetch(url, { signal: AbortSignal.timeout(120_000) });
    const type = res.headers.get("content-type") ?? "";
    // GIBS answers a failed layer with HTTP 200 and an XML error document.
    if (!res.ok || /xml|html/.test(type)) throw new Error(`${file}: HTTP ${res.status} ${type}`);
    fs.writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    console.log("fetched", file);
  }),
);

const src = (f) => path.join(cache, f);
const raw = (input, w, h) => sharp(input).resize(w, h, { fit: "fill" }).removeAlpha().toColourspace("srgb").raw().toBuffer();
const W = 4096;
const H = 2048;
const clamp = (v, a = 0, b = 255) => (v < a ? a : v > b ? b : v);
const step = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Two hemispheres → one 4096×2048 world. */
async function world(name) {
  const [w, e] = await Promise.all([raw(src(`${name}_w.jpg`), W / 2, H), raw(src(`${name}_e.jpg`), W / 2, H)]);
  const all = Buffer.alloc(W * H * 3);
  for (let y = 0; y < H; y += 1) {
    w.copy(all, y * W * 3, y * (W / 2) * 3, (y + 1) * (W / 2) * 3);
    e.copy(all, y * W * 3 + (W / 2) * 3, y * (W / 2) * 3, (y + 1) * (W / 2) * 3);
  }
  return all;
}

const [ng, bm, night, water, c20, c21, cs] = await Promise.all([
  world("ng"), world("bm"), raw(src("night.jpg"), W, H),
  sharp(src("water.png")).ensureAlpha().resize(W, H, { fit: "fill" }).raw().toBuffer(),
  raw(src("cl_NOAA20.jpg"), W, H), raw(src("cl_NOAA21.jpg"), W, H), raw(src("cl_SNPP.jpg"), W, H),
]);

/* The water map's palette is read from two known points, not assumed. */
const at = (lat, lon) => (Math.round(((90 - lat) / 180) * (H - 1)) * W + Math.round(((lon + 180) / 360) * (W - 1))) * 4;
const seaPx = [0, 1, 2, 3].map((k) => water[at(0, -30) + k]);
const landPx = [0, 1, 2, 3].map((k) => water[at(23, 10) + k]);
const span = seaPx.reduce((s, v, k) => s + (v - landPx[k]) ** 2, 0);
if (span < 100) throw new Error("water mask: sea and land look the same");

const day = Buffer.alloc(W * H * 3);
const data = Buffer.alloc(W * H * 3);
for (let i = 0; i < W * H; i += 1) {
  const o = i * 3;
  const p = i * 4;
  let sea = 0;
  for (let k = 0; k < 4; k += 1) sea += (water[p + k] - landPx[k]) * (seaPx[k] - landPx[k]);
  const lat = 90 - ((Math.floor(i / W) + 0.5) / H) * 180;
  // The water map has no data over the Antarctic interior: that is ice sheet, not sea.
  sea = lat < -79 ? 0 : clamp(sea / span, 0, 1);
  // Land: shaded relief. Sea: mostly true ocean colour with a trace of the sea floor.
  for (let k = 0; k < 3; k += 1) day[o + k] = bm[o + k] * (1 - sea) + (ng[o + k] * 0.62 + bm[o + k] * 0.38) * sea;

  // City lights: Black Marble also shows moonlit land in blue; only warm light is a light.
  const lights = clamp((night[o] - night[o + 2] * 0.72 - 12) * 1.5);
  // Cloud: neutral brightness above the cloud-free surface. Two of three passes
  // must agree, which removes each satellite's own sun-glint streaks.
  const w = [c20, c21, cs].map((c) => Math.min(c[o], c[o + 1], c[o + 2])).sort((a, b) => a - b);
  const bright = w[0] * 0.55 + w[1] * 0.45;
  const base = Math.min(ng[o], ng[o + 1], ng[o + 2]);
  // Snow and sea ice are as white as cloud: fade the estimate where they dominate.
  const ice = Math.max(step(120, 205, base), step(66, 80, lat), step(60, 70, -lat));
  const cloud = step(58 + base * 0.75, 232, bright) * (1 - ice * 0.92);
  data[o] = lights;
  data[o + 1] = sea * 255;
  data[o + 2] = cloud * 255;
}
const rgb = (buf) => sharp(buf, { raw: { width: W, height: H, channels: 3 } });
const made = [];
for (const size of [1024, 2048, 4096]) {
  await rgb(day).resize(size, size / 2, { kernel: "lanczos3" }).webp({ quality: size === 1024 ? 72 : 80, effort: 5 }).toFile(path.join(out, `day-${size}.webp`));
  made.push(`day-${size}.webp`);
}
for (const size of [1024, 2048]) {
  // 4:4:4 — each channel is independent data and must not share chroma blocks.
  await rgb(data).resize(size, size / 2).jpeg({ quality: 80, chromaSubsampling: "4:4:4", mozjpeg: true }).toFile(path.join(out, `data-${size}.jpg`));
  made.push(`data-${size}.jpg`);
}

/* Deep sky: linear HDR → display, gentle curve, no added stars. */
const file = fs.readFileSync(src("m.exr"));
const exr = new EXRLoader().setDataType(FloatType).parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const ch = exr.data.length / (exr.width * exr.height);
const lum = [];
for (let i = 0; i < exr.data.length; i += ch * 97) lum.push(exr.data[i + 1]);
lum.sort((a, b) => a - b);
const floor = lum[Math.floor(lum.length * 0.3)];
const top = lum[Math.floor(lum.length * 0.995)];
const sky = Buffer.alloc(exr.width * exr.height * 3);
for (let y = 0; y < exr.height; y += 1) {
  for (let x = 0; x < exr.width; x += 1) {
    // EXRLoader returns rows bottom-up.
    const s = ((exr.height - 1 - y) * exr.width + x) * ch;
    const o = (y * exr.width + x) * 3;
    for (let k = 0; k < 3; k += 1) sky[o + k] = clamp(255 * Math.pow(clamp((exr.data[s + k] - floor * 1.6) / (top - floor * 1.6), 0, 1), 0.95));
  }
}
await sharp(sky, { raw: { width: exr.width, height: exr.height, channels: 3 } }).resize(2048, 1024).webp({ quality: 74, effort: 5 }).toFile(path.join(out, "sky-2048.webp"));
made.push("sky-2048.webp");

fs.writeFileSync(path.join(out, "manifest.json"), `${JSON.stringify({
  projection: "EPSG:4326, column 0 = 180°W, row 0 = 90°N",
  licence: "NASA imagery: public domain, credit requested. Water mask: © OpenStreetMap contributors, ODbL.",
  cloudObservation: CLOUD_DATE,
  sources: Object.fromEntries(Object.entries(SOURCES)),
  files: Object.fromEntries(made.map((f) => [f, fs.statSync(path.join(out, f)).size])),
}, null, 2)}\n`);
console.log(made.map((f) => `${f} ${Math.round(fs.statSync(path.join(out, f)).size / 1024)} KB`).join("\n"));
