/**
 * H1.6 — adopt a verified run into a workspace and verify its change set.
 *
 * Reads the run record the runtime wrote, materialises its files into an
 * engineering workspace through the real adapter, freezes the change set and
 * re-verifies it against the files as they are NOW. It never applies: that
 * needs an owner grant bound to the digest.
 *
 *   npx tsx scripts/h1-6/adopt-run.ts <runId>
 */

import { writeFileSync, mkdirSync } from "node:fs";

import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters.ts";
import { createEngineeringApply } from "../../plugins/engineeringApply.ts";

const runId = process.argv[2] ?? "";
if (!/^internal-[A-Za-z0-9-]{4,80}$/.test(runId)) {
  console.error("usage: npx tsx scripts/h1-6/adopt-run.ts <internal-runId>");
  process.exit(2);
}

const adapter = createNodeEngineerAdapter("h1-6-adopt");
const apply = createEngineeringApply({ adapter });
const runFile = `.lelu-runtime/self-engineering/runs/${runId}.json`;

const adopted = await apply.adoptRun(runId, runFile);
if (!adopted.ok) {
  console.error(JSON.stringify({ ok: false, code: adopted.code, error: adopted.error }, null, 2));
  process.exit(1);
}

const verified = await apply.verify(adopted.changeSet);
const report = {
  ok: verified.ok,
  runId,
  workspaceId: adopted.workspaceId,
  changeSet: {
    id: adopted.changeSet.id,
    digest: adopted.changeSet.digest,
    patchSha256: adopted.changeSet.patchSha256,
    runId: adopted.changeSet.runId,
    workspaceId: adopted.changeSet.workspaceId,
    files: adopted.changeSet.files,
    addedLines: adopted.changeSet.addedLines,
    removedLines: adopted.changeSet.removedLines,
  },
  verification: verified,
  applied: false,
  note: "Adoption and verification only. Applying needs an owner grant bound to this digest.",
};

mkdirSync("docs/missions/h1-6/evidence", { recursive: true });
writeFileSync(`docs/missions/h1-6/evidence/adopted-${runId}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(verified.ok ? 0 : 1);
