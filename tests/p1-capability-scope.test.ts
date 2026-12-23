/**
 * ==========================================================
 * LÉLU — P1 CAPABILITY SCOPE, CATALOG, AND HINTS
 *
 * CATEGORY: integration. Real ToolRegistry, real ToolDispatcher,
 * real tools.catalog and the real ProviderResolver tool loop.
 *
 * What is pinned:
 *   - every registered tool has capability-family metadata;
 *   - a template's explicit scope fits its job (the Fashion
 *     Designer gets fashion/couture/creative/forge/product and no
 *     engineering source-code tools);
 *   - tools.catalog returns structured, scope-filtered metadata
 *     and profiles, including all nine creative.build builders;
 *   - schema selection and dispatch both honour request.capabilityScope;
 *   - an out-of-scope tool is refused for a narrow agent even when an
 *     approval id is supplied, while an in-scope tool executes;
 *   - forge.approve stays gated by autonomy, not lifted by scope.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test, { after } from "node:test";

// KvStore / CapabilityActivation / AgentStore use localStorage in Node.
if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
}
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

import SelfChangeAwareness from "../src/core/cognition/SelfChangeAwareness";
import ToolRegistry from "../src/core/tools/ToolRegistry";
import { registerEarthTools } from "../src/core/earth/EarthTools";
import { registerForgeTools } from "../src/core/forge/ForgeTools";
import { registerAsreTools } from "../src/core/asre/AsreTools";
import { registerFoundryTools } from "../src/core/asre/foundry/FoundryTools";
import { registerSelfTools } from "../src/core/cognition/SelfTools";
import { registerWorldTools } from "../src/core/world/WorldTools";
import { registerAgenticTools } from "../src/core/agentic/AgenticTools";
import { registerInterfaceTools } from "../src/core/interface/InterfaceTools";
import { registerEnvironmentTools } from "../src/core/orchestrator/EnvironmentTools";
import { registerStudioTools } from "../src/core/studio/StudioTools";
import { registerAtelierTools } from "../src/core/atelier/AtelierTools";
import { registerWorkshopTools } from "../src/core/projects/workshop/WorkshopTools";
import { registerFlagshipTools } from "../src/core/projects/flagship/FlagshipTools";
import { registerCreativeKitTools } from "../src/core/creative/kit/CreativeKitTools";
import { registerCosmosObjectTools } from "../src/core/cosmos/objects/CosmosObjectTools";
import { registerCosmosTools } from "../src/core/cosmos/CosmosTools";
import { registerInterfaceCompositionTools } from "../src/core/interface/InterfaceCompositionTools";
import { registerNeuralMapTools } from "../src/core/neural/NeuralMapTools";
import { registerCoutureTools } from "../src/core/couture/CoutureTools";
import { registerContinuityTools } from "../src/core/cognition/ContinuityTools";
import { registerUsageTools } from "../src/core/observability/UsageTools";
import { registerStewardTools } from "../src/core/selfdev/NeuralMapSteward";
import { registerReferenceTools } from "../src/core/references/ReferenceTools";
import { registerDiagnosticsTools } from "../src/core/diagnostics/DiagnosticsTools";
import { registerNeuralTools } from "../src/core/neural/NeuralTools";
import { registerPerformanceTools } from "../src/core/performance/PerformanceTools";
import { registerThemeTools } from "../src/core/worlds/ThemeTools";
import { registerWorkspaceFormatTools } from "../src/core/workspace/WorkspaceFormatTools";
import {
  dispatchToolCall,
  toolNameForModel,
  toolPermitted,
  toolScopePermitted,
} from "../src/core/tools/ToolDispatcher";
import {
  toolSchemasForModel,
  toolSchemasForRequest,
  reducedToolSchemas,
} from "../src/core/tools/ToolSchemas";
import AutonomyGate from "../src/core/cognition/AutonomyGate";
import ProviderResolver from "../src/core/router/ProviderResolver";
import ExecutionLogger from "../src/core/ExecutionLogger";
import AgentStore from "../src/core/agents/AgentStore";
import {
  AGENT_TEMPLATES,
  EXECUTIVE_AGENT_TEMPLATES,
  SCIENTIFIC_AGENT_TEMPLATES,
  agentFromTemplate,
} from "../src/core/agents/AgentTemplates";
import { capabilityScopeForTools } from "../src/core/agents/AgentTypes";
import type { CapabilityFamily } from "../src/core/tools/CapabilityFamilies";

// Stop the self-change timer started by registerSelfTools.
after(() => SelfChangeAwareness.getInstance().stop());

const REGISTRARS: Array<() => void> = [
  registerEarthTools,
  registerForgeTools,
  registerAsreTools,
  registerFoundryTools,
  registerSelfTools,
  registerWorldTools,
  registerAgenticTools,
  registerInterfaceTools,
  registerEnvironmentTools,
  registerStudioTools,
  registerAtelierTools,
  registerWorkshopTools,
  registerFlagshipTools,
  registerCreativeKitTools,
  registerCosmosObjectTools,
  registerCosmosTools,
  registerInterfaceCompositionTools,
  registerNeuralMapTools,
  registerCoutureTools,
  () => void registerContinuityTools(),
  registerUsageTools,
  registerStewardTools,
  registerReferenceTools,
  registerDiagnosticsTools,
  registerNeuralTools,
  registerPerformanceTools,
  registerThemeTools,
  registerWorkspaceFormatTools,
];
for (const register of REGISTRARS) register();

const FASHION_SCOPE: CapabilityFamily[] = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product"];
const BUILDER_IDS = ["gearbox", "v8", "cabin", "molecule", "circuit", "cell", "fabric", "furniture", "garment"];

const fashionContext = () => ({
  request: { prompt: "design a couture garment", timestamp: Date.now(), capabilityScope: FASHION_SCOPE },
}) as never;

test("every registered tool carries non-empty capability-family metadata", () => {
  const registry = ToolRegistry.getInstance();
  const all = registry.all();
  assert.ok(all.length >= 270, `expected the full registry, got ${all.length}`);
  for (const tool of all) {
    const families = registry.capabilityFamiliesOf(tool.id);
    assert.ok(families.length > 0, `${tool.id} has no capability families`);
    assert.deepEqual(tool.capabilityFamilies, families, `${tool.id} metadata disagrees with resolver`);
    assert.equal(JSON.stringify(tool).includes("capabilityFamilies"), false, `${tool.id} metadata must stay non-enumerable`);
  }
});

test("template scopes fit each job; no template gets everything", () => {
  const allFamilies = new Set(ToolRegistry.getInstance().all().flatMap((t) => ToolRegistry.getInstance().capabilityFamiliesOf(t.id)));
  for (const template of [...AGENT_TEMPLATES, ...EXECUTIVE_AGENT_TEMPLATES, ...SCIENTIFIC_AGENT_TEMPLATES]) {
    assert.ok(template.capabilityScope && template.capabilityScope.length > 0, `${template.id} has no scope`);
    assert.ok(template.capabilityScope!.length < allFamilies.size, `${template.id} must not receive every family`);
    const agent = agentFromTemplate(template);
    assert.deepEqual(agent.capabilityScope, template.capabilityScope, `${template.id} scope was not copied to the agent`);
  }

  const fashion = AGENT_TEMPLATES.find((t) => t.id === "fashion")!;
  assert.deepEqual(fashion.capabilityScope, FASHION_SCOPE);
  assert.equal(fashion.capabilityScope!.includes("engineering"), false, "the Fashion Designer must not get engineering tools");
  assert.equal(toolPermitted("couture.design", fashion.capabilityScope), true);
  assert.equal(toolPermitted("project.write", fashion.capabilityScope), false);
  assert.equal(toolPermitted("sandbox.execute", fashion.capabilityScope), false);
  assert.equal(toolPermitted("workspace.typecheck", fashion.capabilityScope), false);

  const builder = AGENT_TEMPLATES.find((t) => t.id === "builder")!;
  assert.ok(builder.capabilityScope!.includes("engineering"), "the Builder/Coder needs engineering tools");
  assert.ok(!builder.capabilityScope!.includes("couture"), "the Builder/Coder does not need couture");

  const researcher = AGENT_TEMPLATES.find((t) => t.id === "researcher")!;
  assert.equal(researcher.capabilityScope!.includes("engineering"), false);
  assert.ok(researcher.capabilityScope!.includes("research"));

  const custom = AgentStore.getInstance().create({ name: "Custom Sandbox Agent", tools: ["chat", "sandbox"] });
  assert.deepEqual(custom.capabilityScope, capabilityScopeForTools(["chat", "sandbox"]));
  assert.ok(custom.capabilityScope!.includes("core"));
  assert.ok(custom.capabilityScope!.includes("engineering"));
  assert.equal(custom.capabilityScope!.includes("fashion"), false);
});

test("creative.build describes and profiles all nine builders", () => {
  const definition = ToolRegistry.getInstance().get("creative.build");
  assert.ok(definition, "creative.build is registered");
  for (const builder of BUILDER_IDS) {
    assert.match(definition!.description, new RegExp(`\\b${builder}\\b`), `description must list ${builder}`);
    assert.match(String(definition!.profile?.limits ?? ""), new RegExp(`\\b${builder}\\b`), `profile limits must list ${builder}`);
  }
});

test("tools.catalog returns structured, scoped metadata through the real dispatcher", async () => {
  const result = await dispatchToolCall(
    { id: "catalog-1", name: toolNameForModel("tools.catalog"), arguments: {} },
    "t-p1-catalog",
    fashionContext(),
  );
  assert.equal(result.ok, true, result.content);
  const data = result.data as {
    scope: CapabilityFamily[] | null;
    total: number;
    count: number;
    tools: Array<Record<string, unknown>>;
  };
  assert.deepEqual(data.scope, FASHION_SCOPE);
  assert.ok(data.total >= 270, `catalog total ${data.total}`);
  assert.equal(data.count, data.tools.length);
  assert.ok(data.tools.length > 0 && data.tools.length < data.total, "a scoped catalog is narrower than the registry");

  const byId = new Map(data.tools.map((row) => [String(row.id), row]));
  for (const id of ["tools.catalog", "couture.design", "creative.build", "creative.modify", "forge.plan", "atelier.project", "references.search", "creative.inspect", "workshop.fashion.variation", "workshop.jewellery.variation"]) {
    const row = byId.get(id);
    assert.ok(row, `${id} must be discoverable by a fashion-scoped agent`);
    assert.equal(row!.permitted, true, `${id} must be permitted for a fashion-scoped agent`);
    assert.ok(Array.isArray(row!.families) && (row!.families as string[]).length > 0, `${id} needs family metadata`);
  }
  for (const id of ["project.write", "sandbox.execute", "workspace.typecheck", "repo.commit", "github.prs", "research.web"]) {
    assert.equal(byId.has(id), false, `${id} must not appear in a fashion-scoped catalog`);
  }

  const build = byId.get("creative.build")! as { purpose?: string; limits?: string; hasProfile?: boolean };
  assert.equal(build.hasProfile, true);
  assert.ok(build.purpose, "profile fields are spread into the catalog row");
  for (const builder of BUILDER_IDS) assert.match(String(build.limits), new RegExp(`\\b${builder}\\b`));

  const filtered = await dispatchToolCall(
    { id: "catalog-2", name: "tools_catalog", arguments: { family: "engineering" } },
    "t-p1-catalog",
    fashionContext(),
  );
  assert.equal(filtered.ok, true);
  const filteredData = filtered.data as { tools: Array<Record<string, unknown>> };
  assert.equal(filteredData.tools.length, 0, "no engineering tools leak through the family filter for a fashion scope");

  const unscoped = await dispatchToolCall(
    { id: "catalog-3", name: "tools_catalog", arguments: { filter: "engineering" } },
    "t-p1-catalog",
  );
  assert.equal(unscoped.ok, true);
  const unscopedData = unscoped.data as { scope: null; tools: Array<Record<string, unknown>> };
  assert.equal(unscopedData.scope, null);
  assert.ok(unscopedData.tools.some((row) => row.id === "project.write"));
});

test("scope filters offered schemas and request hints without leaking engineering tools", () => {
  const fashionModel = toolSchemasForModel(FASHION_SCOPE).map((s) => s.name);
  for (const id of ["couture_design", "couture_objects", "creative_build", "creative_modify", "forge_plan", "atelier_project", "tools_catalog"]) {
    assert.ok(fashionModel.includes(id), `${id} must be offered to a fashion-scoped agent`);
  }
  for (const id of ["project_write", "sandbox_execute", "workspace_typecheck", "repo_commit", "research_web"]) {
    assert.equal(fashionModel.includes(id), false, `${id} must not be offered to a fashion-scoped agent`);
  }

  const garmentTurn = toolSchemasForRequest("design a couture garment, then build and modify the garment", undefined, FASHION_SCOPE).map((s) => s.name);
  assert.ok(garmentTurn.includes("couture_design"), "couture intent reaches a fashion agent");
  assert.ok(garmentTurn.includes("creative_build") || garmentTurn.includes("creative_modify"), "creative build/modify hints reach a fashion agent");
  assert.equal(garmentTurn.some((name) => name.startsWith("project_") || name.startsWith("sandbox_") || name.startsWith("workspace_")), false);

  const codeTurn = toolSchemasForRequest("write source code and typecheck the repository", undefined, FASHION_SCOPE).map((s) => s.name);
  assert.equal(codeTurn.some((name) => name.startsWith("project_") || name.startsWith("sandbox_") || name.startsWith("workspace_")), false, "engineering hints cannot bypass the scope");

  const reduced = reducedToolSchemas("design a couture garment", undefined, FASHION_SCOPE).map((s) => s.name);
  assert.ok(reduced.length > 0);
  assert.equal(reduced.some((name) => name.startsWith("project_") || name.startsWith("sandbox_")), false);

  // Unscoped main runtime keeps engineering tools available.
  const unscoped = toolSchemasForModel().map((s) => s.name);
  assert.ok(unscoped.includes("project_manage"));
  assert.ok(unscoped.includes("sandbox_read"));
});

test("real dispatch executes in-scope tools with structured results", async () => {
  const ctx = fashionContext();
  const materials = await dispatchToolCall(
    { id: "mat-1", name: "couture_design", arguments: { action: "materials", name: "silk" } },
    "t-p1-exec",
    ctx,
  );
  assert.equal(materials.ok, true, materials.content);
  assert.ok(Array.isArray((materials.data as { materials?: unknown[] }).materials), "materials structured data");

  const objects = await dispatchToolCall(
    { id: "obj-1", name: "couture_objects", arguments: { action: "list" } },
    "t-p1-exec",
    ctx,
  );
  assert.equal(objects.ok, true, objects.content);
  assert.ok(objects.data && typeof objects.data === "object", "objects structured data");

  const project = await dispatchToolCall(
    { id: "atelier-1", name: "atelier_project", arguments: { title: "P1 Scope Test", brief: "A small test project for capability scope proof." } },
    "t-p1-exec",
    ctx,
  );
  assert.equal(project.ok, true, project.content);
  assert.ok(typeof (project.data as { id?: unknown }).id === "string", "atelier project id");

  const domains = await dispatchToolCall(
    { id: "domains-1", name: "creative_domains", arguments: {} },
    "t-p1-exec",
    ctx,
  );
  assert.equal(domains.ok, true, domains.content);
  assert.ok(Array.isArray(domains.data) || (domains.data && typeof domains.data === "object"), "creative domains structured data");

  const build = await dispatchToolCall(
    { id: "build-1", name: "creative_build", arguments: { builder: "gearbox" } },
    "t-p1-exec",
    ctx,
  );
  assert.equal(build.ok, true, build.content);
  assert.ok(build.data && typeof build.data === "object", "creative build structured data");

  const modify = await dispatchToolCall(
    { id: "modify-1", name: "creative_modify", arguments: { request: "make the output gear bigger" } },
    "t-p1-exec",
    ctx,
  );
  assert.equal(modify.ok, true, modify.content);
  assert.ok(modify.data && typeof modify.data === "object", "creative modify structured data");
});

test("out-of-scope dispatch is refused for a narrow agent, in-scope goes through, and approval cannot lift scope", async () => {
  assert.equal(toolScopePermitted("project.write", FASHION_SCOPE), false);
  assert.equal(toolScopePermitted("couture.design", FASHION_SCOPE), true);
  assert.equal(toolScopePermitted("project.write", undefined), true);

  const refused = await dispatchToolCall(
    { id: "neg-1", name: "sandbox_read", arguments: { path: "p1-scope-denied.txt" } },
    "t-p1-neg",
    fashionContext(),
  );
  assert.equal(refused.ok, false);
  assert.match(refused.content, /outside this agent's capability scope/i);
  assert.match(refused.content, /Nothing was executed/);

  const refusedEvenWithApproval = await dispatchToolCall(
    { id: "neg-2", name: "sandbox_read", arguments: { path: "p1-scope-denied-2.txt" } },
    "t-p1-neg",
    fashionContext(),
    { approvalId: "approval-for-narrow-agent" },
  );
  assert.equal(refusedEvenWithApproval.ok, false);
  assert.match(refusedEvenWithApproval.content, /outside this agent's capability scope/i);

  const allowed = await dispatchToolCall(
    { id: "pos-1", name: "couture_design", arguments: { action: "materials" } },
    "t-p1-neg",
    fashionContext(),
  );
  assert.equal(allowed.ok, true, allowed.content);
  assert.ok(Array.isArray((allowed.data as { materials?: unknown[] }).materials));
});

test("request capabilityScope travels through ProviderResolver into offered schemas and dispatch", async () => {
  interface ScriptedTurn {
    toolCalls?: Array<{ id: string; name: string; arguments?: Record<string, unknown> }>;
    text?: string;
  }
  const run = async (turns: ScriptedTurn[]) => {
    const requests: Array<Record<string, unknown>> = [];
    let index = 0;
    const provider = {
      name: "ScriptedP1",
      priority: 1,
      enabled: true,
      timeout: 10_000,
      requiresApiKey: false,
      capabilities: ["chat"] as const,
      supportsTools: true,
      initialize: async () => {},
      isAvailable: async () => true,
      health: async () => ({ available: true, initialized: true, lastChecked: Date.now() }),
      canHandle: () => true,
      generate: async (request: Record<string, unknown>) => {
        requests.push(request);
        const turn = turns[Math.min(index, turns.length - 1)];
        index += 1;
        return {
          text: turn.text ?? "",
          provider: "scripted",
          model: "scripted-1",
          processingTime: 1,
          ...(turn.toolCalls ? { toolCalls: turn.toolCalls } : {}),
        };
      },
    };
    const harness = {
      request: {
        prompt: "design a couture garment",
        messages: [],
        timestamp: Date.now(),
        allowTools: true,
        capabilityScope: FASHION_SCOPE,
      },
      started: Date.now(),
      logger: new ExecutionLogger(),
      aiProviders: {
        available: async () => [provider],
        names: () => ["scripted"],
        markFailure: () => {},
        markSuccess: () => {},
        all: () => [provider],
        get: () => provider,
      },
    } as never;
    const result = (await new ProviderResolver().execute(harness)) as unknown as {
      handled: boolean;
      response: { text: string };
    };
    const toolMessages = (request: Record<string, unknown>) =>
      ((request.messages ?? []) as Array<Record<string, unknown>>).filter((message) => message.role === "tool");
    return { result, requests, toolMessages };
  };

  const positive = await run([
    { toolCalls: [{ id: "tc-pos", name: "couture_design", arguments: { action: "materials" } }] },
    { text: "Materials reported." },
  ]);
  assert.equal(positive.result.handled, true);
  const offered = ((positive.requests[0].tools ?? []) as Array<{ name: string }>).map((tool) => tool.name);
  assert.ok(offered.includes("couture_design"), "in-scope tool is offered");
  assert.equal(offered.includes("project_manage"), false, "engineering tool is not offered to a fashion agent");
  assert.equal(offered.includes("sandbox_read"), false, "sandbox tool is not offered to a fashion agent");
  const positiveResults = positive.toolMessages(positive.requests[1]);
  assert.equal(positiveResults.length, 1);
  assert.match(String(positiveResults[0].content), /material\(s\)/i);
  assert.doesNotMatch(String(positiveResults[0].content), /outside this agent's capability scope|not permitted/i);

  const negative = await run([
    { toolCalls: [{ id: "tc-neg", name: "sandbox_read", arguments: { path: "package.json" } }] },
    { text: "Refused as expected." },
  ]);
  assert.equal(negative.result.handled, true);
  const negativeResults = negative.toolMessages(negative.requests[1]);
  assert.equal(negativeResults.length, 1);
  assert.match(String(negativeResults[0].content), /outside this agent's capability scope/i);
});

test("forge.approve stays gated and cannot be lifted by an agent scope", async () => {
  const definition = ToolRegistry.getInstance().get("forge.approve");
  assert.ok(definition, "forge.approve is registered");
  assert.equal(definition!.riskLevel, 3);
  const gate = AutonomyGate.getInstance();
  const previousLevel = gate.getLevel();
  try {
    gate.setLevel(2);
    assert.equal(toolPermitted("forge.approve", FASHION_SCOPE), false, "scope includes forge but autonomy still blocks spending");
    const refused = await dispatchToolCall(
      { id: "forge-approve-neg", name: "forge_approve", arguments: { jobId: "job-does-not-exist" } },
      "t-p1-forge",
      fashionContext(),
    );
    assert.equal(refused.ok, false);
    assert.match(refused.content, /not permitted at the current autonomy level/i);
  } finally {
    gate.setLevel(previousLevel);
  }
});
