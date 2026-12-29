/**
 * P8 — real pendant product workflow proof.
 *
 * Runs the product-agnostic workflow engine with product "pendant" through
 * the same 11 stages as P7: P4 pendant reference/spec -> jewellery variations
 * (workshop.jewellery.variation lineage) -> flagship eeg-pendant package +
 * Couture pendant construction -> local 3D runtime STL/GLB -> datasheet
 * JSON/Markdown/PDF -> validation -> revision -> delivery.
 *
 * Usage:
 *   npx tsx scripts/p8-workflow-proof.ts [--output <dir>] [--no-project]
 * Default output: docs/missions/universal-creative-engineering-autonomy/evidence/p8/pendant
 */
import "./support/node-browser-shims.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFilesIntoProcess } from "../plugins/loadEnvFiles.ts";

const ROOT = process.cwd();
const args = process.argv.slice(2);
const outputArgIndex = args.indexOf("--output");
const OUTPUT_ROOT = path.resolve(
  ROOT,
  outputArgIndex >= 0 && args[outputArgIndex + 1]
    ? args[outputArgIndex + 1]
    : "docs/missions/universal-creative-engineering-autonomy/evidence/p8/pendant",
);

async function main(): Promise<void> {
  loadEnvFilesIntoProcess();
  mkdirSync(OUTPUT_ROOT, { recursive: true });
  const { runPendantProductWorkflow } = await import("../src/core/projects/ProductWorkflowEngine.ts");
  const { default: ProjectStore } = await import("../src/core/projects/ProjectStore.ts");
  const project = ProjectStore.getInstance().create({
    name: "P8 · LÉLU EEG pendant unified workflow",
    description: "Real pendant product workflow: P4 reference/spec -> P2 jewellery variations -> flagship package + Couture -> local 3D -> datasheet PDF -> delivery.",
  });
  const started = Date.now();
  console.log(`[p8-workflow-proof] pendant workflow starting (project ${project.id})`);
  const result = await runPendantProductWorkflow({
    product: "pendant",
    projectId: project.id,
    workspaceRoot: ROOT,
    outputRoot: OUTPUT_ROOT,
    title: "P8 · LÉLU EEG pendant unified workflow",
  });
  const durationMs = Date.now() - started;
  const record = result.record;
  const stages = (record.stages ?? []).map((stage) => ({
    id: stage.id,
    status: stage.status,
    finalStatus: stage.finalStatus,
    tool: stage.tool,
    capability: stage.capability,
    retryAttempts: stage.retryAttempts,
    correctiveAction: stage.correctiveAction,
    validationOk: stage.validation?.ok ?? null,
    validationChecks: stage.validation?.checks?.length ?? 0,
    artifacts: stage.artifacts?.length ?? 0,
    errors: stage.errors,
  }));
  const summary = {
    kind: "p8-pendant-workflow-proof",
    startedAt: new Date(started).toISOString(),
    finishedAt: new Date().toISOString(),
    durationMs,
    ok: result.ok,
    runId: record.id,
    projectId: project.id,
    status: record.status,
    reason: record.reason ?? null,
    workflow: record.workflow,
    product: record.product,
    tool: record.tool,
    runDir: path.relative(ROOT, result.runDir).split(path.sep).join("/"),
    recordPath: result.recordPath,
    manifestPath: result.manifestPath,
    stages,
    delivery: {
      delivered: record.delivery?.delivered ?? false,
      reason: record.delivery?.reason ?? null,
      files: record.delivery?.artifacts?.length ?? 0,
      bytes: (record.delivery?.artifacts ?? []).reduce((sum, file) => sum + file.bytes, 0),
    },
    draft: {
      retained: record.draft?.retained ?? false,
      status: record.draft?.status ?? null,
      artifacts: record.draft?.artifacts?.length ?? 0,
    },
    pipeline: record.pipeline ?? null,
  };
  const summaryPath = path.join(OUTPUT_ROOT, "workflow-proof-summary.json");
  writeFileSync(summaryPath, JSON.stringify(summary, null, 2) + "\n");
  console.log(`[p8-workflow-proof] run ${record.id} ok=${result.ok} status=${record.status} stages=${stages.filter((stage) => stage.status === "succeeded").length}/${stages.length} delivered=${summary.delivery.files} files ${summary.delivery.bytes} bytes in ${durationMs} ms`);
  if (!result.ok) {
    console.error(`[p8-workflow-proof] failed: ${record.reason ?? "workflow did not deliver"}`);
    for (const stage of stages.filter((item) => item.status !== "succeeded")) console.error(`  ${stage.id}: ${stage.status} · ${stage.errors.join("; ")}`);
    process.exitCode = 1;
  }
  if (!existsSync(path.join(result.runDir, "run.json"))) {
    console.error("[p8-workflow-proof] run.json missing after engine returned");
    process.exitCode = 1;
  }
  // Read-back sanity on the saved record.
  const saved = JSON.parse(readFileSync(path.join(result.runDir, "run.json"), "utf8")) as { id?: string; status?: string };
  if (saved.id !== record.id || saved.status !== "succeeded") {
    console.error(`[p8-workflow-proof] saved run.json does not match returned success (${String(saved.id)} ${String(saved.status)})`);
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("[p8-workflow-proof] failed:", error);
  process.exitCode = 1;
});
