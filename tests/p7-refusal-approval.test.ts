/**
 * P7 — Refusal and approval paths.
 *
 * Real ToolDispatcher, real ApprovalGate, real ProviderResolver tool loop.
 * Restricted tools: pending approval dispatches nothing; an approved request
 * runs the exact call once; a rejected request never runs.
 * Refused tools leave no file and no half-saved object.
 */
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { existsSync } from "node:fs";
import path from "node:path";

if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const key of Object.keys(store)) delete store[key]; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
}

import { dispatchToolCall, registerExecutor, toolNameForModel, unregisterExecutor } from "../src/core/tools/ToolDispatcher";
import { registerCoutureTools } from "../src/core/couture/CoutureTools";
import { registerStudioTools } from "../src/core/studio/StudioTools";
import { registerFlagshipTools } from "../src/core/projects/flagship/FlagshipTools";
import CreativeObjects from "../src/core/couture/objects";
import StudioStore from "../src/core/studio/StudioStore";
import ApprovalGate from "../src/core/agentic/ApprovalGate";
import AIRuntime from "../src/core/AIRuntime";
import ProviderResolver from "../src/core/router/ProviderResolver";
import type AIProvider from "../src/providers/AIProvider";
import type { AIRequest, AIResponse, AIProviderHealth } from "../src/providers/AIProvider";
import type { ToolLifecycleEvent } from "../src/providers/AIProvider";
import type RouterContext from "../src/core/router/RouterContext";

if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;

registerCoutureTools();
registerStudioTools();
registerFlagshipTools();

const PROBE_ID = "studio.p7_approval_probe";
const registeredProbe = registerExecutor(
  {
    id: PROBE_ID,
    parameters: {
      type: "object",
      properties: { note: { type: "string" } },
      required: ["note"],
    },
    run: async (args) => {
      probeExecutions += 1;
      return { ok: true, content: `approved probe ran ${String(args.note ?? "")}`, data: { note: args.note ?? null } };
    },
  },
  {
    id: PROBE_ID,
    name: "P7 Approval Probe",
    description: "Restricted approval-gate probe tool for P7 tests; performs no external action.",
    category: "Studio",
    permissions: ["EXTERNAL_ACTION"],
    riskLevel: 3,
    available: true,
  },
);

let probeExecutions = 0;
after(() => {
  if (registeredProbe.ok) unregisterExecutor(PROBE_ID);
});

const FASHION_SCOPE = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product", "flagship"] as const;

test("refused tools leave no file and no half-saved object", async () => {
  const objects = CreativeObjects.getInstance();
  const studio = StudioStore.getInstance();
  const beforeObjects = objects.list().length;
  const beforeDocs = studio.list().length;
  const missingProject = "p7-refused-project-does-not-exist";
  const variantRoot = path.resolve("artifacts/projects", missingProject);
  assert.equal(existsSync(variantRoot), false);

  const badGarment = await dispatchToolCall(
    { id: "p7-refuse-couture", name: toolNameForModel("couture.design"), arguments: { action: "tech-pack", garments: ["not-a-garment"] } },
    "p7-refusal-test",
    { request: { prompt: "P7 refusal test", timestamp: Date.now(), capabilityScope: [...FASHION_SCOPE] } } as never,
    { path: "direct" },
  );
  assert.equal(badGarment.ok, false);
  assert.match(badGarment.content, /No garment I can draft/);
  assert.equal(objects.list().length, beforeObjects, "refused couture call saved no CreativeObject");
  assert.equal(studio.list().length, beforeDocs, "refused couture call created no Studio document");

  const missingProjectCall = await dispatchToolCall(
    { id: "p7-refuse-flagship", name: toolNameForModel("flagship.product"), arguments: { product: "slime-vest", projectId: missingProject } },
    "p7-refusal-test",
    { request: { prompt: "P7 refusal test", timestamp: Date.now(), capabilityScope: [...FASHION_SCOPE] } } as never,
    { path: "direct" },
  );
  assert.equal(missingProjectCall.ok, false);
  assert.match(missingProjectCall.content, /does not exist/);
  assert.equal(existsSync(variantRoot), false, "refused flagship call wrote no files");
  assert.equal(objects.list().length, beforeObjects, "refused flagship call saved no CreativeObject");
  assert.equal(studio.list().length, beforeDocs, "refused flagship call created no Studio document");
});

function fakeProvider(
  name: string,
  generate: AIProvider["generate"],
  options: { supportsTools?: boolean; priority?: number } = {},
): AIProvider {
  const health: AIProviderHealth = { available: true, initialized: true, lastChecked: Date.now() };
  return {
    name,
    priority: options.priority ?? 1,
    enabled: true,
    timeout: 5_000,
    requiresApiKey: false,
    capabilities: ["chat"],
    supportsTools: options.supportsTools === true,
    async initialize() {},
    async isAvailable() { return true; },
    async health() { return health; },
    canHandle() { return true; },
    generate,
  };
}

function approvalContext(runtime: AIRuntime, taskId: string, prompt: string): RouterContext {
  const base = runtime.toolContext(prompt);
  const request: AIRequest = {
    ...base.request,
    messages: [
      { role: "system", content: "P7 approval test runtime." },
      { role: "user", content: prompt },
    ],
    prompt,
    allowTools: true,
    taskIdOverride: taskId,
    preferredProviders: ["P7ApprovalProvider"],
    maxTokens: 512,
  };
  return { ...base, request } as RouterContext;
}

test("restricted tool: pending approval dispatches nothing, approved runs once, rejected never runs", async () => {
  const runtime = new AIRuntime();
  const baseContext = runtime.toolContext("approval gate test");
  const registry = baseContext.aiProviders;
  const taskId = `p7-approval-test-${Date.now()}`;
  const prompt = "Use the studio restricted approval probe tool with note approval-test.";
  const generate = async (request: AIRequest): Promise<AIResponse> => {
    const toolTurns = (request.messages ?? []).filter((message) => message.role === "tool");
    if (toolTurns.length === 0) {
      return {
        text: "",
        provider: "P7ApprovalProvider",
        model: "approval-test-model",
        processingTime: 1,
        stopReason: "tool_use",
        toolCalls: [{ id: "call-1", name: toolNameForModel(PROBE_ID), arguments: { note: "approval-test" } }],
      };
    }
    return { text: "Approval probe flow finished.", provider: "P7ApprovalProvider", model: "approval-test-model", processingTime: 1 };
  };
  registry.register(fakeProvider("P7ApprovalProvider", generate, { supportsTools: true, priority: 0.1 }));
  const gate = ApprovalGate.getInstance();

  // 1) Pending: nothing dispatched, normal approval request raised.
  const pendingEvents: ToolLifecycleEvent[] = [];
  const ctx1 = approvalContext(runtime, taskId, prompt);
  ctx1.request.onToolEvent = (event) => pendingEvents.push(event);
  const first = await new ProviderResolver().execute(ctx1);
  assert.equal(first.handled, true);
  assert.ok(first.response, "provider answered the turn");
  assert.equal(probeExecutions, 0, "pending approval must dispatch nothing");
  const pending = gate.latestFor(taskId, PROBE_ID, { note: "approval-test" });
  assert.ok(pending, "approval request was created through the normal gate");
  assert.equal(pending!.status, "pending");
  const waiting = pendingEvents.find((event) => event.type === "tool_finished" && event.status === "waiting_approval");
  assert.ok(waiting && waiting.type === "tool_finished" && waiting.approval?.status === "pending", "waiting_approval lifecycle event recorded");
  assert.equal(pendingEvents.some((event) => event.type === "tool_approval" && event.status === "requested"), true);
  assert.equal(probeExecutions, 0, "still nothing dispatched");

  // 2) Approve, run the same task/arguments again: exact call runs once and consumes the approval.
  gate.decide(pending!.id, "approved");
  const approvedEvents: ToolLifecycleEvent[] = [];
  const ctx2 = approvalContext(runtime, taskId, prompt);
  ctx2.request.onToolEvent = (event) => approvedEvents.push(event);
  const second = await new ProviderResolver().execute(ctx2);
  assert.equal(second.handled, true);
  assert.equal(probeExecutions, 1, "approved call ran exactly once");
  const ran = approvedEvents.find((event) => event.type === "tool_finished" && event.status === "succeeded");
  assert.ok(ran && ran.type === "tool_finished" && ran.content.includes("approved probe ran approval-test"), "tool result content recorded");
  const approvedEvent = approvedEvents.find((event) => event.type === "tool_approval" && event.status === "approved");
  assert.ok(approvedEvent, "approved lifecycle event recorded");
  assert.ok(gate.get(pending!.id)?.usedAt, "approval is single-use and marked used");

  // 3) Same task/arguments again: the used approval does not run the tool; a new pending request is raised.
  const ctx3 = approvalContext(runtime, taskId, prompt);
  const third = await new ProviderResolver().execute(ctx3);
  assert.equal(third.handled, true);
  assert.equal(probeExecutions, 1, "a used approval is never reused");
  const secondPending = gate.latestFor(taskId, PROBE_ID, { note: "approval-test" });
  assert.ok(secondPending && secondPending.id !== pending!.id, "a fresh request is created for a second run");
  assert.equal(secondPending!.status, "pending");

  // 4) Reject: nothing runs and the refusal reaches the model.
  gate.decide(secondPending!.id, "rejected");
  const rejectedEvents: ToolLifecycleEvent[] = [];
  const ctx4 = approvalContext(runtime, taskId, prompt);
  ctx4.request.onToolEvent = (event) => rejectedEvents.push(event);
  const fourth = await new ProviderResolver().execute(ctx4);
  assert.equal(fourth.handled, true);
  assert.equal(probeExecutions, 1, "rejected approval never dispatches");
  const rejected = rejectedEvents.find((event) => event.type === "tool_finished" && event.status === "rejected");
  assert.ok(rejected && rejected.type === "tool_finished" && rejected.content.includes("declined by the user"), "rejection refusal recorded");
  assert.equal((fourth.response?.metadata as { approvals?: Array<{ status?: string }> } | undefined)?.approvals?.some((entry) => entry.status === "rejected"), true);
});

test("provider lane records every refusal word for word and keeps the refusing provider enabled", async () => {
  const runtime = new AIRuntime();
  const base = runtime.toolContext("provider lane refusal test");
  const exactRefusal = '429 rate limit: exact refusal "quota spent; try later" (code TPM-0042)';
  const refusing = fakeProvider("P7Refusing", async () => { throw new Error(exactRefusal); }, { supportsTools: false, priority: 0.1 });
  const backup = fakeProvider(
    "P7Backup",
    async () => ({ text: "Backup provider answered.", provider: "P7Backup", model: "backup-model", processingTime: 1 }),
    { supportsTools: false, priority: 0.2 },
  );
  base.aiProviders.register(refusing);
  base.aiProviders.register(backup);
  const ctx = {
    ...base,
    request: {
      ...base.request,
      prompt: "provider lane refusal test",
      messages: [{ role: "user", content: "provider lane refusal test" }],
      allowTools: true,
      preferredProviders: ["P7Refusing", "P7Backup"],
    },
  } as RouterContext;
  const result = await new ProviderResolver().execute(ctx);
  assert.equal(result.handled, true);
  assert.equal(result.response?.provider, "P7Backup");
  const lane = (result.response?.metadata as { providerLane?: { attempts?: Array<{ provider: string; status: string; refusal?: string; error?: string }>; answeredBy?: string; requested?: string[]; ordered?: string[] } } | undefined)?.providerLane;
  assert.ok(lane, "providerLane metadata attached");
  assert.deepEqual(lane!.requested, ["P7Refusing", "P7Backup"]);
  assert.deepEqual(lane!.ordered?.slice(0, 2), ["P7Refusing", "P7Backup"]);
  assert.equal(lane!.answeredBy, "P7Backup");
  const refused = lane!.attempts?.find((attempt) => attempt.provider === "P7Refusing");
  assert.ok(refused, "refusing attempt recorded");
  assert.equal(refused!.status, "failed");
  assert.equal(refused!.error, exactRefusal, "refusal error is kept word for word");
  assert.equal(refused!.refusal, exactRefusal, "refusal field is kept word for word");
  assert.equal(base.aiProviders.all().find((provider) => provider.name === "P7Refusing")?.enabled, true, "refusing provider stays enabled");
});
