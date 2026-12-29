/**
 * ==========================================================
 * H1.8 — VERIFY THAT A PLAN'S DEPENDENCIES ARE GROUNDED
 *
 * The plan stage writes `docs/missions/h1-8/evidence/plan.json`.
 * This re-grounds the same plan against the current tree, from
 * scratch, so the evidence is not trusted because it says so:
 * a file, symbol or alias that the plan asserts and the tree
 * does not answer to is printed and makes the check fail.
 *
 * Usage: tsx scripts/h1-8/verify-source-grounding.ts
 * ==========================================================
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { existsSync } from "node:fs";
import { DEFAULT_IMPORT_ALIASES, type SourceFile } from "../../src/core/selfdev/RepositoryAnalyzers.ts";
import { groundPlan } from "../../src/core/selfdev/PlanGrounding.ts";

const PLAN_PATH = "docs/missions/h1-8/evidence/plan.json";

function trackedSources(): SourceFile[] {
  const listed = execFileSync("git", ["ls-files", "src", "tests"], { encoding: "utf8" })
    .split("\n")
    .filter((path) => /\.(ts|tsx)$/.test(path));
  return listed.map((path) => ({ path, content: readFileSync(path, "utf8") }));
}

if (!existsSync(PLAN_PATH)) {
  console.error(`No plan evidence at ${PLAN_PATH}; run the plan stage first.`);
  process.exit(1);
}

const evidence = JSON.parse(readFileSync(PLAN_PATH, "utf8")) as { plan?: unknown };
const files = trackedSources();
const grounding = groundPlan(evidence.plan, { files, aliases: DEFAULT_IMPORT_ALIASES });

for (const claim of grounding.claims) {
  console.log(`${claim.kind.padEnd(15)} ${claim.raw}${claim.symbol ? ` (${claim.symbol})` : ""}`);
  console.log(`  ${claim.reason}`);
}
console.log(
  `\nexisting-file ${grounding.summary.existingFile}, existing-export ${grounding.summary.existingExport}, ` +
    `proposed-new ${grounding.summary.proposedNew}, unresolved ${grounding.summary.unresolved}`,
);
console.log(`aliases: ${JSON.stringify(grounding.aliases)}`);

if (grounding.fabricated.length > 0) {
  console.error(`\nFABRICATED (asserted as real, absent from the tree):`);
  for (const claim of grounding.fabricated) console.error(`  ${claim.raw} — ${claim.reason}`);
  process.exit(1);
}
if (grounding.summary.unresolved > 0) {
  console.error(`\nUNRESOLVED dependencies: ${grounding.summary.unresolved}. A plan is grounded only when none remain.`);
  process.exit(1);
}
console.log("\nGrounded: every dependency either exists or is explicitly proposed.");
