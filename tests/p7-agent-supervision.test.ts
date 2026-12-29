/**
 * P7 — Agent supervision through the real provider lane and real tools.
 *
 * Uses a deterministic test provider registered in the real runtime registry
 * (no network/keys in tests) that asks for two real tool calls: the first is
 * refused by couture.design (unknown material), the second corrects it and
 * produces the real Slime Vest tech pack. The existing Fashion Designer agent
 * selects the calls through ProviderResolver; AgentSupervision records the
 * failure, correction, scoped discovery, provider/model and output files.
 */
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import "../scripts/support/node-browser-shims";

import AIService from "../src/core/AIService";
import ProjectStore from "../src/core/projects/ProjectStore";
import { runSupervisedAgentTask } from "../src/core/projects/AgentSupervision";
import type AIProvider from "../src/providers/AIProvider";
import type { AIRequest, AIResponse, AIProviderHealth } from "../src/providers/AIProvider";

const ORIGINAL_FETCH = globalThis.fetch;
// Keep the test offline: the runtime's optional Supabase checks must not reach the network.
globalThis.fetch = (async () => new Response("{}", { status: 503 })) as typeof fetch;

const root = mkdtempSync(path.join(tmpdir(), "p7-supervision-test-"));
after(() => {
  globalThis.fetch = ORIGINAL_FETCH;
  rmSync(root, { recursive: true, force: true });
});

function testProvider(projectId: string): AIProvider {
  let round = 0;
  const health: AIProviderHealth = { available: true, initialized: true, lastChecked: Date.now() };
  return {
    name: "P7TestProvider",
    priority: 0.1,
    enabled: true,
    timeout: 15_000,
    requiresApiKey: false,
    capabilities: ["chat"],
    supportsTools: true,
    async initialize() {},
    async isAvailable() { return true; },
    async health() { return health; },
    canHandle() { return true; },
    async generate(request: AIRequest): Promise<AIResponse> {
      round += 1;
      const base = { provider: "P7TestProvider", model: "p7-scripted-tool-model", processingTime: 1 };
      const last = request.messages[request.messages.length - 1];
      if (round === 1) {
        return {
          ...base,
          text: "",
          stopReason: "tool_use",
          toolCalls: [{ id: "call-material", name: "couture_design", arguments: { action: "material", material: "unobtanium" } }],
        };
      }
      if (round === 2) {
        assert.ok(last && last.role === "tool", "second round receives the real refusal as a tool result");
        assert.match(last.content, /no material "unobtanium"/);
        return {
          ...base,
          text: "",
          stopReason: "tool_use",
          toolCalls: [{
            id: "call-techpack",
            name: "couture_design",
            arguments: {
              action: "tech-pack",
              garments: ["slime-vest"],
              size: "M",
              reference: "reference-vest-h1-58",
              name: "Slime Vest",
              projectId,
            },
          }],
        };
      }
      assert.ok(last && last.role === "tool", "final round receives the real tech-pack tool result");
      assert.match(last.content, /Tech pack for Slime Vest/);
      return { ...base, text: "The material check was refused, I corrected the call, and the Slime Vest tech pack was produced." };
    },
  };
}

test("supervised Fashion Designer discovers scoped tools, fails, corrects itself, and delivers real files", async () => {
  const ai = AIService.getInstance();
  await ai.initialize();
  const runtime = (ai as unknown as { runtime: { toolContext: (prompt: string) => { aiProviders: { register: (provider: AIProvider) => void } } } }).runtime;
  const project = ProjectStore.getInstance().create({ name: "P7 supervision test project", description: "Layer 2 supervision test" });
  runtime.toolContext("supervision test").aiProviders.register(testProvider(project.id));

  const task = `Fashion Designer task in project ${project.id}: check the couture material "unobtanium", notice and correct any refusal, then produce the Slime Vest tech-pack (garment slime-vest, size M, reference reference-vest-h1-58, name Slime Vest, projectId ${project.id}).`;
  const result = await runSupervisedAgentTask({
    templateId: "fashion",
    projectId: project.id,
    task,
    preferredProviders: ["P7TestProvider"],
    outputRoot: path.join(root, "runs"),
    maxFollowUps: 0,
  });
  const record = result.record;
  assert.equal(result.ok, true, record.reason ?? "supervision run should succeed");
  assert.equal(record.status, "succeeded");
  assert.equal(record.workflow, "agent-supervision");
  assert.equal(result.agent.templateId, "fashion");
  assert.equal(result.agent.name, "Fashion Designer");
  assert.equal(result.agent.capabilityScope.includes("couture"), true);
  assert.equal(result.agent.capabilityScope.includes("engineering"), false, "Fashion Designer keeps its narrow scope");

  const supervision = record.supervision;
  assert.ok(supervision, "supervision record attached");
  assert.equal(supervision!.agentName, "Fashion Designer");
  assert.equal(supervision!.provider, "P7TestProvider");
  assert.equal(supervision!.model, "p7-scripted-tool-model");
  assert.deepEqual(supervision!.capabilityScope, result.agent.capabilityScope);
  assert.ok(supervision!.schemasSent && supervision!.schemasSent.length > 0, "scoped schemas were offered");
  assert.ok(supervision!.schemasSent!.includes("tools_catalog"), "discovery tool in offered schemas");
  assert.ok(supervision!.schemasSent!.includes("couture_design"), "couture_design offered to the Fashion Designer");
  assert.equal(supervision!.toolAttempts.length, 2, "agent selected and called tools itself (two calls)");
  const [firstAttempt, secondAttempt] = supervision!.toolAttempts;
  assert.equal(firstAttempt.registryId, "couture.design");
  assert.deepEqual(firstAttempt.arguments, { action: "material", material: "unobtanium" });
  assert.equal(firstAttempt.status, "failed");
  assert.equal(firstAttempt.ok, false);
  assert.equal(firstAttempt.content, 'no material "unobtanium"', "tool refusal recorded word for word");
  assert.equal(secondAttempt.registryId, "couture.design");
  assert.equal(secondAttempt.arguments?.action, "tech-pack");
  assert.equal(secondAttempt.status, "succeeded");
  assert.equal(secondAttempt.ok, true);
  assert.match(secondAttempt.content ?? "", /Tech pack for Slime Vest/);
  assert.equal(supervision!.corrections.length, 1, "failure noticed and corrected");
  assert.match(supervision!.corrections![0], /no material "unobtanium"/);
  assert.match(supervision!.corrections![0], /corrected the arguments/);

  const messages = record.title;
  assert.ok(messages.length > 0);
  const stages = record.stages ?? [];
  const discovery = stages.find((stage) => stage.id === "capability-discovery")!;
  assert.equal(discovery.status, "succeeded");
  assert.equal((discovery.outputs as { sent: string[] }).sent.includes("tools_catalog"), true);
  assert.equal(discovery.validation?.ok, true);
  const toolStage = stages.find((stage) => stage.id.startsWith("tool-1-couture-design"))!;
  assert.equal(toolStage.status, "succeeded");
  assert.equal(toolStage.retryAttempts, 1, "retry attempt counted in the run record");
  assert.equal(toolStage.attempts.length, 2);
  assert.equal(toolStage.attempts[0].status, "failed");
  assert.equal(toolStage.attempts[1].status, "succeeded");
  assert.ok(toolStage.correctiveAction?.includes("no material"), "corrective action stored on the stage");
  assert.ok(toolStage.errors.includes('no material "unobtanium"'), "failed attempt error kept on the stage");
  const review = stages.find((stage) => stage.id === "supervision-review")!;
  assert.equal(review.status, "succeeded");
  assert.equal(review.validation?.ok, true);
  assert.equal((review.outputs as { corrections: string[] }).corrections.length, 1);
  const deliveryStage = stages.find((stage) => stage.id === "delivery")!;
  assert.equal(deliveryStage.status, "succeeded");
  assert.equal(deliveryStage.validation?.ok, true);

  // Provider lane record names the provider/model and contains the request order.
  const lane = record.providerLane;
  assert.ok(lane, "provider lane recorded");
  assert.equal(lane!.answeredBy, "P7TestProvider");
  assert.equal(lane!.model, "p7-scripted-tool-model");
  assert.deepEqual(lane!.requested, ["P7TestProvider"]);
  assert.equal(lane!.attempts.some((attempt) => attempt.provider === "P7TestProvider" && attempt.status === "succeeded"), true);

  // Real output files exist, belong to the run, and the manifest lists them.
  assert.ok(record.delivery?.delivered === true, "delivery verified");
  assert.ok(result.files.length >= 8, `real output files delivered: ${result.files.length}`);
  const manifestAbs = path.resolve(result.manifestPath!);
  assert.ok(existsSync(manifestAbs), "manifest exists");
  const manifest = JSON.parse(readFileSync(manifestAbs, "utf8")) as { recordId: string; projectId: string; agent: { name: string }; files: Array<{ path: string; bytes: number }> };
  assert.equal(manifest.recordId, record.id);
  assert.equal(manifest.projectId, project.id);
  assert.equal(manifest.agent.name, "Fashion Designer");
  assert.equal(manifest.files.length, result.files.length);
  for (const file of manifest.files) {
    const abs = path.isAbsolute(file.path) ? file.path : path.resolve(process.cwd(), file.path);
    assert.ok(existsSync(abs), `output file exists: ${file.path}`);
    assert.ok(abs.startsWith(path.join(root, "runs")), `output is inside the evidence output root: ${file.path}`);
  }
  const files = manifest.files.map((file) => path.basename(file.path));
  assert.ok(files.includes("vest-tech-pack.pdf"));
  assert.ok(files.includes("vest-tech-pack.docx"));
  assert.ok(files.includes("tech-pack.md"));
  assert.ok(files.includes("slime-vest-pattern-true-scale.svg"));
  const pdf = path.join(result.runDir, "deliverables/couture-tool/vest-tech-pack.pdf");
  const docx = path.join(result.runDir, "deliverables/couture-tool/vest-tech-pack.docx");
  assert.equal(readFileSync(pdf).subarray(0, 5).toString("latin1"), "%PDF-");
  assert.equal(readFileSync(docx)[0], 0x50);
  assert.equal(readFileSync(docx)[1], 0x4b);
  assert.ok(readFileSync(path.join(result.runDir, "deliverables/couture-tool/tech-pack.md"), "utf8").includes("Slime Vest"));
  assert.ok(existsSync(path.resolve(result.recordPath)), "run record saved");

  assert.equal(record.draft?.retained, true);
  assert.equal(record.draft?.status, "delivered");

  // Adopted into the existing project store.
  const stored = ProjectStore.getInstance().get(project.id)!;
  assert.ok(stored.items.some((item) => item.kind === "workflow" && item.ref === record.id), "workflow item saved on the project");
  assert.ok(stored.items.some((item) => item.kind === "output" && item.meta?.source === "product-workflow-artifact" && item.meta?.workflowId === record.id), "output items saved on the project");
  assert.equal(stored.checkpoint?.status, "completed");
});
