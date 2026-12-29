/**
 * H1.37 — GEOMETRY PLATES FOR THE IMAGE MODEL.
 *
 * The image model cannot be given a sentence and told it is a reference. It
 * is given the reconstruction drawing: the same sheet the studio shows,
 * with the lettering stripped, so the outline, the component positions and
 * the material areas are the controlling source and the words in the prompt
 * only set light, lens and finish.
 *
 * The plate keeps every shape the drawing computed — silhouette, display,
 * mark, pads, web cells, node ring, core dock — and removes only text. What
 * the model does with it is recorded per file in renders/briefs.json, and
 * the plate it was given is kept beside the result.
 *
 * Run: ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-37/plates.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { baseSpecFor, developmentPackage } from "../../src/core/projects/flagship/Development";

const OUT = "docs/missions/h1-37/plates";

/** Which sheets are worth giving to the image model. */
const PLATES: Record<string, string[]> = {
  "eeg-pendant": ["front", "rear", "profile", "detail", "exploded"],
  "slime-vest": ["front", "rear", "profile", "detail", "exploded"],
};

mkdirSync(OUT, { recursive: true });

for (const id of ["eeg-pendant", "slime-vest"] as const) {
  const spec = baseSpecFor(id);
  const pkg = developmentPackage(spec);
  const folder = join(OUT, id);
  mkdirSync(folder, { recursive: true });
  for (const view of PLATES[id]) {
    const drawing = pkg.drawings.find((entry) => entry.devView === view);
    if (!drawing) continue;
    /* Text out: shapes, gradients and outlines stay. */
    const svg = drawing.svg
      .replace(/<text[\s\S]*?<\/text>/g, "")
      .replace(/<g stroke="rgba\(232,228,220,0\.55\)"[\s\S]*?<\/g>/g, "");
    writeFileSync(join(folder, `${view}.svg`), svg);
    await sharp(Buffer.from(svg), { density: 160 })
      .resize({ width: 1024 })
      .flatten({ background: "#0a0b0d" })
      .png({ compressionLevel: 9 })
      .toFile(join(folder, `${view}.png`));
    console.log(`${id}/${view}.png`);
  }
}
