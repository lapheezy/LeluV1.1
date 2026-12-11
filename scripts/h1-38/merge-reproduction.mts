/**
 * H1.38 — put her nine stage files back into one document.
 *
 * The run writes one file per stage so a failed stage cannot cost the others.
 * Two stages failed on the first pass with an empty answer, were re-run, and are
 * merged here with the rest in document order. Nothing is edited; the only text
 * added is the header and the separators.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/merge-reproduction.mts
 */

import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const DIR = join("docs", "missions", "h1-38", "lelu");
const ORDER = [
  "01-pendant-read",
  "02-pendant-dimensions",
  "03-pendant-components",
  "04-pendant-electrical",
  "05-vest-read",
  "06-vest-dimensions",
  "07-vest-components",
  "08-vest-electrical",
  "09-verdict",
];

const parts: string[] = [];
const missing: string[] = [];
for (const id of ORDER) {
  const path = join(DIR, `${id}.md`);
  if (!existsSync(path)) {
    missing.push(id);
    continue;
  }
  parts.push(readFileSync(path, "utf8").trim());
}

const words = parts.join(" ").split(/\s+/).filter(Boolean).length;
const header = `# LÉLU — H1.38 reproduction, written by her

Nine stages, one product package each, written by LÉLU with her own configured chat provider from the same reference brief the generated packages were built from. Verbatim: no stage was edited, shortened or corrected here.

**Stages present:** ${parts.length} of ${ORDER.length}${missing.length ? ` — missing: ${missing.join(", ")}` : ""}
**Words:** ${words.toLocaleString("en-AU")}

This document is deliberately separate from \`EEG-PENDANT-SPEC.md\` and \`SLIME-VEST-SPEC.md\`. Where her numbers and the package numbers disagree, the disagreement is a finding for review, not an edit to make.

---

`;

writeFileSync(join(DIR, "LELU-REPRODUCTION.md"), header + parts.join("\n\n---\n\n") + "\n", "utf8");
console.log(`merged ${parts.length}/${ORDER.length} stages, ${words} words${missing.length ? `, missing ${missing.join(",")}` : ""}`);
