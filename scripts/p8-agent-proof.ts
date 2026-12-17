/**
 * P8 — Layer 2 real supervised jewellery agent proof with DEFAULT operator env.
 *
 * Runs the existing AgentRunner / ProviderResolver / AgentSupervision lane with
 * no LELU_REQUEST_CEILING_BYTES, LELU_PROVIDER_RUNG_BUDGET_MS or
 * LELU_CHAIN_BUDGET_MS set. The jewelry agent chooses its own scoped tool and
 * creates a real pendant jewellery variation whose files land under
 * evidence/p8/agent-runs/<runId>/.
 */
import "./support/node-browser-shims.ts";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnvFilesIntoProcess } from "../plugins/loadEnvFiles.ts";

const ROOT = process.cwd();
const OUTPUT_ROOT = path.resolve(ROOT, "docs/missions/universal-creative-engineering-autonomy/evidence/p8/agent-runs");
const SUMMARY_PATH = path.join(OUTPUT_ROOT, "agent-proof-summary.json");

async function main(): Promise<void> {
  loadEnvFilesIntoProcess();
  // Prove the default operator path: remove any manually-set knobs (none are in .env).
  const envBefore = {
    requestCeilingBytes: process.env.LELU_REQUEST_CEILING_BYTES ?? null,
    providerRungBudgetMs: process.env.LELU_PROVIDER_RUNG_BUDGET_MS ?? null,
    chainBudgetMs: process.env.LELU_CHAIN_BUDGET_MS ?? null,
  };
  delete process.env.LELU_REQUEST_CEILING_BYTES;
  delete process.env.LELU_PROVIDER_RUNG_BUDGET_MS;
  delete process.env.LELU_CHAIN_BUDGET_MS;
  const envAfter = {
    requestCeilingBytes: process.env.LELU_REQUEST_CEILING_BYTES ?? null,
    providerRungBudgetMs: process.env.LELU_PROVIDER_RUNG_BUDGET_MS ?? null,
    chainBudgetMs: process.env.LELU_CHAIN_BUDGET_MS ?? null,
  };
  mkdirSync(OUTPUT_ROOT, { recursive: true });

  const { default: AIService } = await import("../src/core/AIService.ts");
  const { default: ProjectStore } = await import("../src/core/projects/ProjectStore.ts");
  const { runSupervisedAgentTask } = await import("../src/core/projects/AgentSupervision.ts");
  await AIService.getInstance().initialize();

  const project = ProjectStore.getInstance().create({
    name: "P8 Layer 2 · Jewelry Designer pendant variation (default env)",
    description: "Real supervised jewelry agent run with default operator settings: agent chooses scoped jewellery variation tool and delivers real pendant files.",
  });
  const task = `Jewelry Designer task for project ${project.id}: create the copper pendant jewellery variation for this project using the jewellery variation tool (workshop_jewellery_variation). Use generation 2, stage attempt, version 2, finish copper, configuration oval and variant id p8-agent-pendant. Inspect the result and report the files it wrote.`;
  console.log(`[p8-agent-proof] default env: ${JSON.stringify(envAfter)}; starting jewelry run for project ${project.id}`);
  const started = Date.now();
  const result = await runSupervisedAgentTask({
    templateId: "jewelry",
    projectId: project.id,
    task,
    preferredProviders: ["Groq", "OpenRouter", "Local"],
    product: "eeg-pendant",
    outputRoot: OUTPUT_ROOT,
    title: "P8 Layer 2 · Jewelry Designer · pendant jewellery variation on default env",
  });
  const durationMs = Date.now() - started;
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
    name: path.basename(file.path),
    path: file.path,
    bytes: file.bytes,
    sha256: file.sha256,
    exists: existsSync(path.isAbsolute(file.path) ? file.path : path.resolve(ROOT, file.path)),
  }));
  const summary = {
    kind: "p8-layer2-agent-proof",
    verifiedAt: new Date().toISOString(),
    durationMs,
    environment: {
      envBefore,
      envAfter,
      defaultOperatorSettingsUsed: envAfter.requestCeilingBytes === null && envAfter.providerRungBudgetMs === null && envAfter.chainBudgetMs === null,
      supportsDefaultEnvProof: envAfter.requestCeilingBytes === null && envAfter.providerRungBudgetMs === null && envAfter.chainBudgetMs === null,
      providerLane: ["Groq", "OpenRouter", "Local"],
    },
    run: {
      ok: result.ok,
      runId: record.id,
      projectId: record.projectId,
      status: record.status,
      reason: record.reason ?? null,
      agent: result.agent,
      agentTemplateId: result.agent.templateId ?? null,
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
        bytes: record.delivery?.artifacts?.reduce((sum, file) => sum + file.bytes, 0) ?? 0,
      },
      draft: { retained: record.draft?.retained ?? false, status: record.draft?.status ?? null, artifacts: record.draft?.artifacts?.length ?? 0 },
      runDir: path.relative(ROOT, result.runDir).split(path.sep).join("/"),
      recordPath: result.recordPath,
      manifestPath: result.manifestPath,
      files,
    },
  };
  writeFileSync(SUMMARY_PATH, JSON.stringify(summary, null, 2) + "\n");
  const saved = JSON.parse(readFileSync(SUMMARY_PATH, "utf8")) as typeof summary;
  console.log(`[p8-agent-proof] run ${record.id} ok=${result.ok} provider=${String(summary.run.provider)} model=${String(summary.run.model)} tools=${summary.run.toolAttempts.length} files=${files.length} bytes=${summary.run.delivery.bytes} in ${durationMs} ms`);
  console.log(`[p8-agent-proof] schemas offered=${summary.run.schemasOffered.length} sent=${summary.run.schemasSent.length} (${summary.run.schemasSent.join(", ")})`);
  console.log(`[p8-agent-proof] default env ceiling=${String(envAfter.requestCeilingBytes)} rung=${String(envAfter.providerRungBudgetMs)} chain=${String(envAfter.chainBudgetMs)}`);
  if (!result.ok || !summary.environment.supportsDefaultEnvProof || files.length === 0 || files.some((file) => !file.exists)) {
    console.error("[p8-agent-proof] supervised jewelry run did not succeed with default env or has missing files");
    for (const attempt of summary.run.toolAttempts) console.error(`  ${attempt.registryId} ${attempt.status}: ${String(attempt.content).slice(0, 200)}`);
    process.exitCode = 1;
  }
  if (saved.run.runId !== record.id) {
    console.error("[p8-agent-proof] saved summary does not match the returned run");
    process.exitCode = 1;
  }
}

main().catch((error) => {
  console.error("[p8-agent-proof] failed:", error);
  process.exitCode = 1;
});
