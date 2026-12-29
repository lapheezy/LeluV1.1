/**
 * P7 — run the unified vest workflow from the command line (Layer 3).
 *
 * The committed evidence run is the real browser run wf_32c78b33; this
 * script reproduces the same engine chain outside the UI. By default it
 * writes under evidence/p7/workflow (a new run directory); pass --out <dir>
 * to write somewhere else.
 *
 * Usage: npx tsx scripts/p7-workflow-proof.ts [--out <dir>] [--project <name>]
 */
import "./support/node-browser-shims.ts";
import path from "node:path";
import { loadEnvFilesIntoProcess } from "../plugins/loadEnvFiles.ts";

async function main(): Promise<void> {
  loadEnvFilesIntoProcess();
  const args = process.argv.slice(2);
  const argValue = (flag: string) => {
    const index = args.indexOf(flag);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const outputRoot = path.resolve(process.cwd(), argValue("--out") ?? "docs/missions/universal-creative-engineering-autonomy/evidence/p7/workflow");
  const projectName = argValue("--project") ?? "P7 unified vest workflow proof";
  const { runVestProductWorkflow } = await import("../src/core/projects/ProductWorkflowEngine");
  const result = await runVestProductWorkflow({ outputRoot, projectName });
  const record = result.record;
  console.log(JSON.stringify({
    ok: result.ok,
    runId: record.id,
    projectId: record.projectId,
    status: record.status,
    reason: record.reason ?? null,
    stages: (record.stages ?? []).map((stage) => ({ id: stage.id, status: stage.status, validationOk: stage.validation?.ok ?? false })),
    artifacts: record.artifacts.length,
    delivered: record.delivery?.delivered ?? false,
    deliveredFiles: record.delivery?.artifacts?.length ?? 0,
    draft: { retained: record.draft?.retained ?? false, status: record.draft?.status ?? null, artifacts: record.draft?.artifacts?.length ?? 0 },
    runDir: result.runDir,
    manifestPath: result.manifestPath,
    recordPath: result.recordPath,
    pipeline: record.pipeline ?? null,
  }, null, 2));
  if (!result.ok) process.exitCode = 1;
}

main().catch((error) => {
  console.error("[p7-workflow-proof] failed:", error);
  process.exitCode = 1;
});
