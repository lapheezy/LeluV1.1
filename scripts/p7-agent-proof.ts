/**
 * P7 — Layer 2 real agent supervision proof.
 *
 * Runs two REAL supervised agent tasks through the existing provider lane
 * (Groq gpt-oss-120b -> OpenRouter -> Local), no scripted tool list:
 *   1. Fashion Designer: checks the couture material "unobtanium" (real
 *      refusal), notices it, corrects the call, and produces the Slime Vest
 *      tech pack through real tools.
 *   2. Designer (product-design): produces the flagship Slime Vest product
 *      package for a real project.
 *
 * Each run writes its ProductWorkflow record, manifest, outputs and logs
 * under docs/missions/universal-creative-engineering-autonomy/evidence/p7/
 * agent-runs/<runId>/. A 65 s pause separates the runs so Groq's per-minute
 * token budget can reset.
 */
import "./support/node-browser-shims.ts";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFilesIntoProcess } from "../plugins/loadEnvFiles.ts";

const ROOT = process.cwd();
const EVIDENCE_ROOT = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p7");
const OUTPUT_ROOT = path.join(EVIDENCE_ROOT, "agent-runs");
const SUMMARY_PATH = path.join(OUTPUT_ROOT, "agent-proof-summary.json");
const PAUSE_MS = 65_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function summarizeRun(label: string, result: Awaited<ReturnType<typeof runSupervised>>) {
  const record = result.record;
  const supervision = record.supervision;
  const stages = (record.stages ?? []).map((stage) => ({
    id: stage.id,
    status: stage.status,
    finalStatus: stage.finalStatus,
    tool: stage.tool,
    capability: stage.capability,
    retryAttempts: stage.retryAttempts,
    correctiveAction: stage.correctiveAction,
    validationOk: stage.validation?.ok ?? null,
    errors: stage.errors,
  }));
  const files = result.files.map((file) => ({
    name: file.name,
    path: file.path,
    bytes: file.bytes,
    sha256: file.sha256,
    exists: existsSync(path.isAbsolute(file.path) ? file.path : path.resolve(ROOT, file.path)),
  }));
  return {
    label,
    ok: result.ok,
    runId: record.id,
    projectId: record.projectId,
    agent: result.agent,
    status: record.status,
    reason: record.reason ?? null,
    provider: supervision?.provider ?? record.providerLane?.answeredBy ?? null,
    model: supervision?.model ?? record.providerLane?.model ?? null,
    providerLane: record.providerLane ?? null,
    capabilityScope: supervision?.capabilityScope ?? result.agent.capabilityScope,
    schemasOffered: supervision?.schemasOffered ?? [],
    schemasSent: supervision?.schemasSent ?? [],
    toolAttempts: supervision?.toolAttempts ?? [],
    corrections: supervision?.corrections ?? [],
    followUps: supervision?.followUps ?? [],
    stages,
    delivery: {
      delivered: record.delivery?.delivered ?? false,
      reason: record.delivery?.reason ?? null,
      artifacts: record.delivery?.artifacts?.length ?? 0,
    },
    draft: {
      retained: record.draft?.retained ?? false,
      status: record.draft?.status ?? null,
      artifacts: record.draft?.artifacts?.length ?? 0,
    },
    runDir: result.runDir,
    recordPath: result.recordPath,
    manifestPath: result.manifestPath,
    files,
    recordSummary: {
      id: record.id,
      workflow: record.workflow,
      tool: record.tool,
      status: record.status,
      title: record.title,
      lifecycle: record.lifecycle,
      pipeline: record.pipeline ?? null,
    },
  };
}

let runSupervised: typeof import("../src/core/projects/AgentSupervision").runSupervisedAgentTask;

async function main(): Promise<void> {
  loadEnvFilesIntoProcess();
  process.env.LELU_REQUEST_CEILING_BYTES = process.env.LELU_REQUEST_CEILING_BYTES || "96000";
  process.env.LELU_PROVIDER_RUNG_BUDGET_MS = process.env.LELU_PROVIDER_RUNG_BUDGET_MS || "120000";
  process.env.LELU_CHAIN_BUDGET_MS = process.env.LELU_CHAIN_BUDGET_MS || "240000";

  mkdirSync(OUTPUT_ROOT, { recursive: true });
  const { default: AIService } = await import("../src/core/AIService");
  const { default: ProjectStore } = await import("../src/core/projects/ProjectStore");
  const supervision = await import("../src/core/projects/AgentSupervision");
  runSupervised = supervision.runSupervisedAgentTask;
  await AIService.getInstance().initialize();

  const fashionProject = ProjectStore.getInstance().create({
    name: "P7 Layer 2 · Fashion Designer vest run",
    description: "Real Fashion Designer supervised run: material refusal noticed and corrected, Slime Vest tech pack produced.",
  });
  const fashionTask = `Fashion Designer task for project ${fashionProject.id}: for the Slime Vest (garment slime-vest, size M, reference reference-vest-h1-58, name Slime Vest, projectId ${fashionProject.id}), first check the couture material "unobtanium" with couture_design using the material action. If the material check is refused, notice the failure and correct your call, then use couture_design with the tech-pack action to produce the Slime Vest tech-pack and report the files.`;
  console.log(`[p7-agent-proof] Fashion Designer run starting (project ${fashionProject.id})`);
  const fashion = await runSupervised({
    templateId: "fashion",
    projectId: fashionProject.id,
    task: fashionTask,
    preferredProviders: ["Groq", "OpenRouter", "Local"],
    product: "slime-vest",
    title: "Layer 2 · Fashion Designer · Slime Vest material check failure noticed and corrected",
  });
  console.log(`[p7-agent-proof] Fashion Designer finished ok=${fashion.ok} provider=${fashion.record.supervision?.provider} model=${fashion.record.supervision?.model} files=${fashion.files.length} attempts=${fashion.record.supervision?.toolAttempts.length ?? 0}`);

  console.log(`[p7-agent-proof] waiting ${Math.round(PAUSE_MS / 1000)}s for the provider per-minute token budget to reset`);
  await sleep(PAUSE_MS);

  const designerProject = ProjectStore.getInstance().create({
    name: "P7 Layer 2 · Designer vest product package run",
    description: "Real Designer (product-design) supervised run on the Slime Vest flagship product package.",
  });
  const designerTask = `Designer task for project ${designerProject.id}: design the Slime Vest garment product package for this project. Use the flagship_product tool (Flagship Product Package) for product slime-vest with projectId ${designerProject.id}; inspect the generated files and report them.`;
  console.log(`[p7-agent-proof] Designer run starting (project ${designerProject.id})`);
  const designer = await runSupervised({
    templateId: "designer",
    projectId: designerProject.id,
    task: designerTask,
    preferredProviders: ["Groq", "OpenRouter", "Local"],
    product: "slime-vest",
    title: "Layer 2 · Designer · Slime Vest flagship product package",
  });
  console.log(`[p7-agent-proof] Designer finished ok=${designer.ok} provider=${designer.record.supervision?.provider} model=${designer.record.supervision?.model} files=${designer.files.length} attempts=${designer.record.supervision?.toolAttempts.length ?? 0}`);

  const fashionSummary = summarizeRun("fashion-designer", fashion);
  const designerSummary = summarizeRun("designer", designer);
  const summary = {
    kind: "p7-layer2-agent-proof",
    startedAt: new Date().toISOString(),
    environment: {
      requestCeilingBytes: process.env.LELU_REQUEST_CEILING_BYTES ?? null,
      providerRungBudgetMs: process.env.LELU_PROVIDER_RUNG_BUDGET_MS ?? null,
      chainBudgetMs: process.env.LELU_CHAIN_BUDGET_MS ?? null,
      providerLane: ["Groq", "OpenRouter", "Local"],
      pauseBetweenRunsMs: PAUSE_MS,
    },
    runs: [fashionSummary, designerSummary],
  };
  writeFileSync(SUMMARY_PATH, JSON.stringify(summary, null, 2));
  console.log(`[p7-agent-proof] summary saved: ${path.relative(ROOT, SUMMARY_PATH)}`);

  // Remove the temporary external flagship workspace copy after it has been
  // copied into the run deliverables (evidence carries the real files).
  if (designer.ok) {
    const external = path.resolve(ROOT, "artifacts/projects", designerProject.id);
    if (existsSync(external)) rmSync(external, { recursive: true, force: true });
  }
  const summaryCheck = JSON.parse(readFileSync(SUMMARY_PATH, "utf8")) as { runs: Array<{ ok: boolean; files: Array<{ exists: boolean }> }> };
  const allOk = summaryCheck.runs.every((run) => run.ok) && summaryCheck.runs.every((run) => run.files.length > 0 && run.files.every((file) => file.exists));
  if (!allOk) {
    console.error("[p7-agent-proof] at least one supervised run did not succeed or has missing output files");
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("[p7-agent-proof] failed:", error);
  process.exitCode = 1;
});
