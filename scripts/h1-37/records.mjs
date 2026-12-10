/**
 * H1.37 — THE RENDER TRAIL.
 *
 * Two files, both generated rather than typed:
 *
 *   renders/briefs.json      what each image was asked for, and the drawing
 *                            it was given as its controlling source
 *   renders/provenance.json  the SHA-256 of every raster, so "this file came
 *                            from that plate" can be checked later
 *
 * Run: node scripts/h1-37/records.mjs
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = "docs/missions/h1-37";

const briefs = {
  note:
    "Every image below was made by giving a hosted image model a geometry plate from the reconstruction as its controlling source, and a prompt that set only material, light and finish. The plate is kept beside the result. No original photograph exists, so none of these images can be compared against one.",
  plates: {},
  renders: [
    {
      file: "pendant/p-hero.jpg",
      plate: "plates/eeg-pendant/front.png",
      prompt:
        "Use the supplied technical plate as the exact controlling geometry. Photorealistic studio photograph of the same copper teardrop pendant: identical silhouette, one round dark display centred on the upper face, three-bar illuminated blue mark, one coil bail. Do not add parts or move the display. Hand-planished C110 copper, macro lens, soft key.",
      verdict: "accepted",
    },
    {
      file: "pendant/p-turnaround.jpg",
      plate: "plates/eeg-pendant/turnaround.png",
      prompt:
        "Four-view plate of ONE pendant. Render the same object four times in the same order on one background: front, back, side, contact detail. All four views must agree on silhouette, display, back pads and profile.",
      verdict: "rejected",
    },
    {
      file: "pendant/p-rear.jpg",
      plate: "plates/eeg-pendant/rear.png",
      prompt: "Photorealistic back of the same pendant: flat copper back plate with exactly four gold contact pads in one row inside the body outline.",
      verdict: "rejected",
    },
    {
      file: "pendant/p-exploded.jpg",
      plate: "plates/eeg-pendant/exploded.png",
      prompt: "Exploded assembly in the plate's vertical order: shell, cover glass, light guide, board and cell, gasket, back plate, bail, chain.",
      verdict: "rejected",
    },
    {
      file: "pendant/p-profile.jpg",
      plate: "plates/eeg-pendant/profile.png",
      prompt: "Side profile: convex copper dome on the display side, flat skin back with one gold pad standing proud.",
      verdict: "superseded",
    },
    {
      file: "vest/v-hero-v2.jpg",
      plate: "plates/slime-vest/turnaround.png",
      prompt:
        "Photorealistic editorial photograph of the same translucent green gel vest on a woman: web of thin strands around large flowing openings, one large core node at the sternum, nine smaller nodes, two closures per side.",
      verdict: "accepted",
    },
    {
      file: "vest/v-turnaround.jpg",
      plate: "plates/slime-vest/turnaround.png",
      prompt: "Four-view plate of ONE vest: same garment and same woman in all four quarters, front, back, side, core detail.",
      verdict: "accepted",
    },
    {
      file: "vest/v-hero.jpg",
      plate: "plates/slime-vest/front.png",
      prompt: "Photorealistic editorial photograph of the same vest on a woman, web of strands and flowing openings, one core node, nine nodes.",
      verdict: "rejected",
    },
    {
      file: "vest/v-rear.jpg",
      plate: "plates/slime-vest/rear.png",
      prompt: "Back of the same vest on the same woman: the same web and small nodes, no core dock on the back.",
      verdict: "rejected",
    },
    {
      file: "vest/v-exploded.jpg",
      plate: "plates/slime-vest/exploded.png",
      prompt: "Exploded assembly in the plate's order: gel panels, conductor ribbon, node housings, core hub and cell, haptics, LED guides, closures, liner.",
      verdict: "rejected",
    },
    {
      file: "vest/v-profile.jpg",
      plate: "plates/slime-vest/profile.png",
      prompt: "Side profile of the same vest: the gel as a five millimetre skin, hem below the waist, two closures per side.",
      verdict: "superseded",
    },
  ],
};

const hash = (path) => createHash("sha256").update(readFileSync(path)).digest("hex");

const provenance = {
  note: "SHA-256 of every raster this mission made, with the plate it was made from. The plates are themselves generated from the specification by scripts/h1-37/plates.ts, so the chain from parameter to photograph is complete.",
  plates: [],
  renders: [],
  missing: [],
  unmatched: [],
};

for (const id of ["eeg-pendant", "slime-vest"]) {
  const dir = join(ROOT, "plates", id);
  if (existsSync(dir)) {
    for (const file of readdirSync(dir).filter((name) => name.endsWith(".png")).sort()) {
      provenance.plates.push({ product: id, file: `plates/${id}/${file}`, sha256: hash(join(dir, file)) });
    }
  }
}

for (const entry of briefs.renders) {
  const path = join(ROOT, "renders", entry.file);
  if (!existsSync(path)) {
    provenance.missing.push(entry.file);
    continue;
  }
  provenance.renders.push({
    file: entry.file,
    plate: entry.plate,
    verdict: entry.verdict,
    bytes: readFileSync(path).length,
    sha256: hash(path),
  });
  if (!existsSync(join(ROOT, entry.plate))) provenance.unmatched.push(entry.file);
}

writeFileSync(join(ROOT, "renders/briefs.json"), JSON.stringify(briefs, null, 2));
writeFileSync(join(ROOT, "renders/provenance.json"), JSON.stringify(provenance, null, 2));
console.log(
  JSON.stringify({
    renders: provenance.renders.length,
    plates: provenance.plates.length,
    missing: provenance.missing,
    unmatched: provenance.unmatched,
  }),
);
