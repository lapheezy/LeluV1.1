/**
 * H1.37 — SHEETS TO FILES.
 *
 * The eight reconstruction views and the three engineering sheets are
 * written as SVG, and as PNG at 1200 px, so the image model can be given
 * the drawing as its controlling source instead of a sentence about the
 * drawing. That is the whole point of the mission's image section: the
 * reconstruction controls the picture, not the prompt.
 *
 * Run: ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-37/sheets.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { baseSpecFor, developmentPackage } from "../../src/core/projects/flagship/Development";

const OUT = "docs/missions/h1-37/sheets";

mkdirSync(OUT, { recursive: true });

for (const id of ["eeg-pendant", "slime-vest"] as const) {
  const spec = baseSpecFor(id);
  const pkg = developmentPackage(spec);
  const folder = join(OUT, id);
  mkdirSync(folder, { recursive: true });
  for (const drawing of pkg.drawings) {
    const name = `${drawing.devView}`;
    writeFileSync(join(folder, `${name}.svg`), drawing.svg);
    await sharp(Buffer.from(drawing.svg), { density: 144 })
      .resize({ width: 1200 })
      .png({ compressionLevel: 9 })
      .toFile(join(folder, `${name}.png`));
  }
  console.log(`${id}: ${pkg.drawings.length} sheets written to ${folder} (spec ${spec.hash})`);
}
