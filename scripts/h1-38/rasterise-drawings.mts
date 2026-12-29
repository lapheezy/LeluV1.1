/**
 * H1.38 / H1.39 — rasterise the drawing sheets as real renders of the SVG.
 *
 * This is not a screenshot. It runs the SVG file through sharp (librsvg) and
 * writes the pixels that file produces, so the PNG shows exactly what the
 * sheet says. The SVG source is kept next to every PNG, and the pixel size is
 * printed so the evidence index can record it.
 *
 * The workspace has no system fonts installed, so FONTCONFIG_FILE must point at
 * the local font config, or every label renders as boxes:
 *
 *   FONTCONFIG_FILE=$PWD/tmp/fonts.conf ./node_modules/.bin/tsx \
 *     --tsconfig tsconfig.test.json scripts/h1-38/rasterise-drawings.mts [file.svg ...]
 */

import { basename, dirname, extname, join } from "node:path";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const WIDTH = Number(process.env.RASTER_WIDTH ?? 2000);

const inputs = process.argv.slice(2);
if (inputs.length === 0) {
  console.error("give at least one .svg path");
  process.exit(1);
}

for (const input of inputs) {
  const svg = readFileSync(input, "utf8");
  const out = join(dirname(input), `${basename(input, extname(input))}.png`);
  const buffer = await sharp(Buffer.from(svg), { density: 384 })
    .resize({ width: WIDTH })
    .png()
    .toBuffer();
  writeFileSync(out, buffer);
  const meta = await sharp(out).metadata();
  const bytes = statSync(out).size;
  console.log(
    JSON.stringify({
      svg: input,
      png: out,
      pixels: `${meta.width}×${meta.height}`,
      bytes,
      renderedAt: new Date().toISOString(),
    }),
  );
}
