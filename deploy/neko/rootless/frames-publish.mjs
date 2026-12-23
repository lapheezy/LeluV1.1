// Turn each new raw BGRA frame from frames-capture.py into a 960x540 JPEG for
// /neko/frame.jpg and /neko/stream.mjpeg. Raw Xvfb pixels are 4-channel BGRA;
// swap red and blue, drop alpha, resize, encode JPEG q55. Unchanged screens
// never reach this process because the capture loop skips them.
import { stat, readFile, writeFile, rename } from "node:fs/promises";
import sharp from "sharp";

const DIR = process.env.NEKO_FRAME_DIR || "/tmp/neko-frames";
const SRC = `${DIR}/frame.bgra`;
const OUT = `${DIR}/frame.jpg`;
const TMP = `${DIR}/frame.jpg.tmp`;
const WIDTH = 1280;
const HEIGHT = 720;
const OUT_W = Number(process.env.NEKO_FRAME_WIDTH || 960);
const OUT_H = Number(process.env.NEKO_FRAME_HEIGHT || 540);
const QUALITY = Number(process.env.NEKO_FRAME_QUALITY || 55);
let lastKey = "";
let encoded = 0;
let encodeMs = 0;

async function tick() {
  try {
    const info = await stat(SRC);
    const key = `${info.ino}:${info.mtimeMs}:${info.size}`;
    if (info.size >= WIDTH * HEIGHT * 4 && key !== lastKey) {
      lastKey = key;
      const started = performance.now();
      const raw = await readFile(SRC);
      const jpeg = await sharp(raw, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
        .removeAlpha()
        .recomb([
          [0, 0, 1],
          [0, 1, 0],
          [1, 0, 0],
        ])
        .resize(OUT_W, OUT_H, { fit: "fill", kernel: "nearest" })
        .jpeg({ quality: QUALITY, chromaSubsampling: "4:2:0" })
        .toBuffer();
      await writeFile(TMP, jpeg);
      await rename(TMP, OUT);
      encoded += 1;
      encodeMs = performance.now() - started;
    }
  } catch {
    // no frame yet; keep polling
  } finally {
    // Poll quickly so a new screen frame is encoded within a few milliseconds.
    setTimeout(() => void tick(), 8);
  }
}

setInterval(() => {
  console.log(JSON.stringify({ encoded, lastEncodeMs: Number(encodeMs.toFixed(1)), out: [OUT_W, OUT_H], quality: QUALITY }));
}, 10000).unref();

console.log(`frames-publish watching ${SRC} -> ${OUT_W}x${OUT_H} q${QUALITY}`);
void tick();
