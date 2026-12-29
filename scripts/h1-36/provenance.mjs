/**
 * H1.36 — RENDER PROVENANCE.
 *
 * Every raster on disk is matched to the brief that asked for it, its
 * SHA-256, its pixel size and the specification hash it was made from.
 * A file with no brief is reported, not silently accepted.
 *
 * Run: node scripts/h1-36/provenance.mjs
 */

import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = "docs/missions/h1-36";
const briefs = JSON.parse(readFileSync(join(ROOT, "renders/briefs.json"), "utf8"));

const entries = [];
const unmatched = [];

for (const [key, folder] of [["pendant", "pendant"], ["vest", "vest"]]) {
  const group = briefs[key];
  const spec = JSON.parse(readFileSync(group.spec, "utf8"));
  const files = readdirSync(join(ROOT, "renders", folder)).filter((file) => file.endsWith(".jpg"));
  /* Longest id first, so "p-turnaround-v2" claims its file before "p-turnaround". */
  const ordered = [...group.entries].sort((a, b) => b.id.length - a.id.length);
  for (const file of files) {
    const path = join(ROOT, "renders", folder, file);
    const bytes = readFileSync(path);
    const brief = ordered.find((entry) => file.startsWith(entry.id));
    if (!brief) unmatched.push(path);
    entries.push({
      file: `renders/${folder}/${file}`,
      briefId: brief?.id ?? null,
      view: brief?.view ?? null,
      spec: `v${spec.spec.version} ${spec.spec.hash}`,
      bytes: statSync(path).size,
      sha256: createHash("sha256").update(bytes).digest("hex"),
      renderer: briefs.renderer,
    });
  }
}

const record = {
  note: briefs.note,
  renderer: briefs.renderer,
  renderedAt: new Date().toISOString(),
  specs: {
    pendant: briefs.pendant.specHash,
    vest: briefs.vest.specHash,
  },
  entries,
  unmatched,
};
writeFileSync(join(ROOT, "renders/provenance.json"), JSON.stringify(record, null, 2));
console.log(JSON.stringify({ files: entries.length, unmatched: unmatched.length }));
