/**
 * H1.39 — print the mass rollup for both packages, and fail loudly if a stated
 * total is not the sum of its lines.
 *
 * This exists so nobody has to type a total. It prints the shipped mass, the
 * worn mass, the unknown remainder and the per-group rollup, and it exits 1 when
 * a package disagrees with its own bill.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-39/mass-report.mts
 */

import {
  massRollup,
  sumMassG,
  unknownMassMaxG,
  lineMassG,
  type ProductSpecification,
} from "../../src/core/projects/flagship/Specification";
import { PENDANT_SPECIFICATION } from "../../src/core/projects/flagship/spec/PendantSpecification";
import { VEST_SPECIFICATION } from "../../src/core/projects/flagship/spec/VestSpecification";

let failed = false;

for (const spec of [PENDANT_SPECIFICATION, VEST_SPECIFICATION] as ProductSpecification[]) {
  const total = sumMassG(spec.bom);
  const unknown = unknownMassMaxG(spec.bom);
  const packaging = spec.bom
    .filter((entry) => entry.massGroup === "packaging")
    .reduce((sum, entry) => sum + lineMassG(entry), 0);
  const worn = Number((total - packaging).toFixed(2));
  console.log(`\n${spec.title} (${spec.id})`);
  console.log(`  lines              ${spec.bom.length}`);
  console.log(`  shipped mass       ${total.toFixed(2)} g   stated ${spec.massG} g`);
  console.log(`  worn mass          ${worn.toFixed(2)} g   stated ${spec.wornMassG} g`);
  console.log(`  unknown remainder  up to ${unknown.toFixed(2)} g   stated ${spec.massUnknownMaxG} g`);
  for (const row of massRollup(spec.bom)) {
    console.log(`  ${row.group.padEnd(12)} ${String(row.lines).padStart(2)} lines  ${row.grams.toFixed(2).padStart(7)} g  ${row.share.toFixed(1).padStart(5)} %`);
  }
  const unknownLines = spec.bom.filter((entry) => entry.massG === null || entry.massG === undefined);
  for (const entry of unknownLines) {
    console.log(`  unknown line: ${entry.ref} qty ${entry.qty}, up to ${entry.massMaxG} g each — ${entry.massMeasurement?.quantity ?? "no plan"}`);
  }
  if (Math.abs(total - spec.massG) > 0.05 || Math.abs(worn - spec.wornMassG) > 0.05 || Math.abs(unknown - spec.massUnknownMaxG) > 0.05) {
    failed = true;
    console.log("  MISMATCH: a stated total is not the sum of its lines");
  }
}

process.exit(failed ? 1 : 0);
