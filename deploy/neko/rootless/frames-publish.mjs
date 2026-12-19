// Turn each raw BGRA frame from frames-capture.py into a JPEG for /neko/frame.jpg.
// Raw Xvfb pixels are 4-channel BGRA; swap red and blue, drop alpha, encode JPEG.
import { stat, readFile, writeFile, rename } from "node:fs/promises";
import sharp from "sharp";

const DIR = process.env.NEKO_FRAME_DIR || "/tmp/neko-frames";
const SRC = `${DIR}/frame.bgra`;
const OUT = `${DIR}/frame.jpg`;
const TMP = `${DIR}/frame.jpg.tmp`;
const WIDTH = 1280;
const HEIGHT = 720;
let lastMtime = 0;
let busy = false;

async function tick() {
  if (busy) return;
  busy = true;
  try {
    const info = await stat(SRC);
    if (info.mtimeMs !== lastMtime && info.size >= WIDTH * HEIGHT * 4) {
      lastMtime = info.mtimeMs;
      const raw = await readFile(SRC);
      const jpeg = await sharp(raw, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } })
        .removeAlpha()
        .recomb([
          [0, 0, 1],
          [0, 1, 0],
          [1, 0, 0],
        ])
        .jpeg({ quality: 72, chromaSubsampling: "4:2:0" })
        .toBuffer();
      await writeFile(TMP, jpeg);
      await rename(TMP, OUT);
    }
  } catch {
    // no frame yet; keep polling
  } finally {
    busy = false;
  }
}

console.log(`frames-publish watching ${SRC}`);
setInterval(() => void tick(), 150);
void tick();
