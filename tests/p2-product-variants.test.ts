/**
 * ==========================================================
 * LÉLU — P2 PRODUCT ENGINE TOOLS
 *
 * CATEGORY: integration. Real ToolRegistry, real ToolDispatcher and the
 * real workshop/flagship engines. No engine is mocked.
 *
 * What is pinned:
 *   - fashion and jewellery variation tools run through the real
 *     dispatcher, preserve the engine's product identity, and record
 *     parent, id and changed axes;
 *   - every variant writes real spec, BOM, mass and drawing files;
 *   - flagship product and variant tools run through the real dispatcher
 *     and keep the existing FlagshipSpec product id;
 *   - in-scope calls execute and out-of-scope calls are refused, even
 *     with an approval id;
 *   - the new families reach only the fitting agent scopes and hints
 *     can offer the new tools.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test, { after } from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";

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

import { dispatchToolCall, toolPermitted, toolScopePermitted } from "../src/core/tools/ToolDispatcher";
import { toolSchemasForModel, toolSchemasForRequest } from "../src/core/tools/ToolSchemas";
import { AGENT_TEMPLATES, agentFromTemplate } from "../src/core/agents/AgentTemplates";
import { registerWorkshopTools, type WorkshopVariantRecord } from "../src/core/projects/workshop/WorkshopTools";
import { registerFlagshipTools, type FlagshipVariantRecord } from "../src/core/projects/flagship/FlagshipTools";
import type { CapabilityFamily } from "../src/core/tools/CapabilityFamilies";
import ProjectStore from "../src/core/projects/ProjectStore";

registerWorkshopTools();
registerFlagshipTools();
const projectId = ProjectStore.getInstance().create({ name: "P2 product tools test" }).id;

const tmpRoot = mkdtempSync(join(process.cwd(), ".p2-test-"));
after(() => rmSync(tmpRoot, { recursive: true, force: true }));

const FASHION_SCOPE: CapabilityFamily[] = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product"];
const DESIGNER_SCOPE: CapabilityFamily[] = ["core", "creative", "product", "flagship"];
const BUILDER_SCOPE: CapabilityFamily[] = ["core", "engineering", "projects", "studio"];

const contextFor = (scope: CapabilityFamily[], prompt = "design a product variation") => ({
  request: { prompt, timestamp: Date.now(), capabilityScope: scope },
}) as never;

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

function assertVariantFiles(root: string, id: string, kind: "workshop" | "flagship"): void {
  const directory = join(root, id);
  const names = kind === "workshop"
    ? ["variant.json", "spec.json", "bom.json", "mass.json", "drawing.svg"]
    : ["variant.json", "spec.json", "bom.json", "mass.json", "drawing.svg"];
  for (const name of names) {
    assert.ok(existsSync(join(directory, name)), `${id}/${name} must be written`);
  }
  const svg = readFileSync(join(directory, "drawing.svg"), "utf8");
  assert.match(svg, /^<svg[\s>]/);
  assert.ok(svg.length > 500, "the drawing is real SVG geometry");
}

test("fashion variation tool chains three variants through the real dispatcher and writes real files", async () => {
  const ctx = contextFor(FASHION_SCOPE, "create a fashion variation with lineage");
  const v1 = await dispatchToolCall(
    {
      id: "p2-fashion-1",
      name: "workshop_fashion_variation",
      arguments: {
        id: "test-fashion-v1",
        projectId, outputRoot: tmpRoot,
        axes: { generation: 1, stage: "attempt", version: 1, temperatureC: 10, interfaceMm: 30, colorway: "midnight", configuration: "shell" },
      },
    },
    "t-p2-fashion",
    ctx,
  );
  assert.equal(v1.ok, true, v1.content);
  const r1 = v1.data as WorkshopVariantRecord;
  assert.equal(r1.id, "test-fashion-v1");
  assert.equal(r1.parent, null);
  assert.deepEqual(r1.identity, { domain: "fashion", title: "Modular winter coat, Mk 1" });
  assert.deepEqual(r1.changedAxes, ["temperatureC"]);
  assert.ok(r1.mass.totalMassG && r1.mass.totalMassG > 0);
  assertVariantFiles(tmpRoot, r1.id, "workshop");
  const spec1 = readJson<{ domain: string; title: string; quantities: Array<{ id: string; value: number }> }>(join(tmpRoot, r1.id, "spec.json"));
  assert.equal(spec1.domain, "fashion");
  assert.equal(spec1.title, "Modular winter coat, Mk 1");
  const bom1 = readJson<{ components: unknown[]; quantities: unknown[] }>(join(tmpRoot, r1.id, "bom.json"));
  assert.ok(bom1.components.length >= 4);
  assert.ok(bom1.quantities.length > 0);
  const mass1 = readJson<{ totalMassG: number; limitG: number }>(join(tmpRoot, r1.id, "mass.json"));
  assert.equal(mass1.totalMassG, r1.mass.totalMassG);
  assert.equal(mass1.limitG, 1800);

  const v2 = await dispatchToolCall(
    {
      id: "p2-fashion-2",
      name: "workshop_fashion_variation",
      arguments: {
        id: "test-fashion-v2",
        parent: "test-fashion-v1",
        projectId, outputRoot: tmpRoot,
        axes: { stage: "corrected", temperatureC: 5, colorway: "moss" },
      },
    },
    "t-p2-fashion",
    ctx,
  );
  assert.equal(v2.ok, true, v2.content);
  const r2 = v2.data as WorkshopVariantRecord;
  assert.equal(r2.parent, "test-fashion-v1");
  assert.deepEqual(r2.identity, r1.identity, "the product identity stays the same across the lineage");
  assert.deepEqual(r2.changedAxes, ["colorway", "stage", "temperatureC"]);
  assert.equal(r2.axes.generation, 1, "unchanged axes inherit from the parent");
  assert.ok(r2.checks.fail < r1.checks.fail, "the corrected stage clears blocking checks");
  assertVariantFiles(tmpRoot, r2.id, "workshop");
  assert.notEqual(r2.mass.totalMassG, r1.mass.totalMassG, "temperature and body length change mass");

  const v3 = await dispatchToolCall(
    {
      id: "p2-fashion-3",
      name: "workshop_fashion_variation",
      arguments: {
        id: "test-fashion-v3",
        parent: "test-fashion-v2",
        projectId, outputRoot: tmpRoot,
        axes: { stage: "retained", temperatureC: 0, colorway: "sand" },
      },
    },
    "t-p2-fashion",
    ctx,
  );
  assert.equal(v3.ok, true, v3.content);
  const r3 = v3.data as WorkshopVariantRecord;
  assert.equal(r3.parent, "test-fashion-v2");
  assert.deepEqual(r3.identity, r1.identity);
  assert.deepEqual(r3.changedAxes, ["colorway", "stage", "temperatureC"]);
  assert.equal(r3.classification, "retained");
  assertVariantFiles(tmpRoot, r3.id, "workshop");

  const wrongIdentity = await dispatchToolCall(
    {
      id: "p2-fashion-bad",
      name: "workshop_fashion_variation",
      arguments: { parent: "test-fashion-v1", projectId, outputRoot: tmpRoot, axes: { generation: 2, stage: "attempt" } },
    },
    "t-p2-fashion",
    ctx,
  );
  assert.equal(wrongIdentity.ok, false);
  assert.match(wrongIdentity.content, /cannot change generation|product identity/i);
  assert.equal(existsSync(join(tmpRoot, "test-fashion-bad")), false, "a refused variant writes no files");
});

test("jewellery variation tool chains three variants through the real dispatcher and writes real files", async () => {
  const ctx = contextFor(FASHION_SCOPE, "create a jewellery variation with lineage");
  const j1 = await dispatchToolCall(
    {
      id: "p2-jewellery-1",
      name: "workshop_jewellery_variation",
      arguments: {
        id: "test-jewellery-v1",
        projectId, outputRoot: tmpRoot,
        axes: { generation: 2, stage: "attempt", version: 2, finish: "copper", configuration: "oval" },
      },
    },
    "t-p2-jewellery",
    ctx,
  );
  assert.equal(j1.ok, true, j1.content);
  const r1 = j1.data as WorkshopVariantRecord;
  assert.equal(r1.parent, null);
  assert.deepEqual(r1.identity, { domain: "jewelry", title: "Coiled bail pendant, Mk 2" });
  assert.deepEqual(r1.changedAxes, []);
  assertVariantFiles(tmpRoot, r1.id, "workshop");
  const spec1 = readJson<{ domain: string; title: string }>(join(tmpRoot, r1.id, "spec.json"));
  assert.equal(spec1.domain, "jewelry");
  assert.equal(spec1.title, "Coiled bail pendant, Mk 2");

  const j2 = await dispatchToolCall(
    {
      id: "p2-jewellery-2",
      name: "workshop_jewellery_variation",
      arguments: { id: "test-jewellery-v2", parent: "test-jewellery-v1", projectId, outputRoot: tmpRoot, axes: { stage: "corrected", finish: "oxidised" } },
    },
    "t-p2-jewellery",
    ctx,
  );
  assert.equal(j2.ok, true, j2.content);
  const r2 = j2.data as WorkshopVariantRecord;
  assert.equal(r2.parent, "test-jewellery-v1");
  assert.deepEqual(r2.identity, r1.identity);
  assert.deepEqual(r2.changedAxes, ["finish", "stage"]);
  assertVariantFiles(tmpRoot, r2.id, "workshop");

  const j3 = await dispatchToolCall(
    {
      id: "p2-jewellery-3",
      name: "workshop_jewellery_variation",
      arguments: { id: "test-jewellery-v3", parent: "test-jewellery-v2", projectId, outputRoot: tmpRoot, axes: { stage: "retained", finish: "brass" } },
    },
    "t-p2-jewellery",
    ctx,
  );
  assert.equal(j3.ok, true, j3.content);
  const r3 = j3.data as WorkshopVariantRecord;
  assert.equal(r3.parent, "test-jewellery-v2");
  assert.deepEqual(r3.identity, r1.identity);
  assert.equal(r3.classification, "retained");
  assert.ok(r3.lessons.length > 0 || r1.lessons.length > 0, "Workshop.ts lesson lookup is used for flaws");
  assertVariantFiles(tmpRoot, r3.id, "workshop");

  const crossKind = await dispatchToolCall(
    {
      id: "p2-jewellery-cross",
      name: "workshop_jewellery_variation",
      arguments: { parent: "test-fashion-v1", projectId, outputRoot: tmpRoot, axes: { generation: 2, stage: "attempt" } },
    },
    "t-p2-jewellery",
    ctx,
  );
  assert.equal(crossKind.ok, false);
  assert.match(crossKind.content, /parent variant|product identity/i);
});

test("flagship product and variant tools run through the real dispatcher and keep the product identity", async () => {
  const ctx = contextFor(DESIGNER_SCOPE, "flagship product design variant with lineage");
  const packageResult = await dispatchToolCall(
    { id: "p2-flagship-product", name: "flagship_product", arguments: { product: "eeg-pendant", projectId, outputRoot: tmpRoot } },
    "t-p2-flagship",
    ctx,
  );
  assert.equal(packageResult.ok, true, packageResult.content);
  const pkg = packageResult.data as { id: string; identity: { id: string }; artifacts: Record<string, string>; massG: number };
  assert.equal(pkg.id, "eeg-pendant");
  assert.equal(pkg.identity.id, "eeg-pendant");
  assert.equal(pkg.massG, 58.59);
  for (const key of ["spec", "bom", "mass", "drawing"]) {
    assert.ok(existsSync(pkg.artifacts[key]!), `${key} file must exist`);
  }
  const packageSpec = readJson<{ id: string }>(join(tmpRoot, "flagship-eeg-pendant-package", "spec.json"));
  assert.equal(packageSpec.id, "eeg-pendant");

  const v1 = await dispatchToolCall(
    {
      id: "p2-flagship-1",
      name: "flagship_variant",
      arguments: { id: "test-flagship-v1", product: "eeg-pendant", projectId, outputRoot: tmpRoot, axes: { teardropHeightMm: 40 } },
    },
    "t-p2-flagship",
    ctx,
  );
  assert.equal(v1.ok, true, v1.content);
  const r1 = v1.data as FlagshipVariantRecord;
  assert.equal(r1.parent, null);
  assert.equal(r1.identity.id, "eeg-pendant");
  assert.deepEqual(r1.changedAxes, ["teardropHeightMm"]);
  assertVariantFiles(tmpRoot, r1.id, "flagship");
  const spec1 = readJson<{ id: string; hash: string; params: Record<string, number> }>(join(tmpRoot, r1.id, "spec.json"));
  assert.equal(spec1.id, "eeg-pendant");
  assert.equal(spec1.params.teardropHeightMm, 40);
  assert.equal(spec1.hash.length, 8);

  const v2 = await dispatchToolCall(
    {
      id: "p2-flagship-2",
      name: "flagship_variant",
      arguments: {
        id: "test-flagship-v2",
        product: "eeg-pendant",
        parent: "test-flagship-v1",
        projectId, outputRoot: tmpRoot,
        axes: { wallMm: 1.2, sensorCount: 5 },
      },
    },
    "t-p2-flagship",
    ctx,
  );
  assert.equal(v2.ok, true, v2.content);
  const r2 = v2.data as FlagshipVariantRecord;
  assert.equal(r2.parent, "test-flagship-v1");
  assert.equal(r2.identity.id, "eeg-pendant");
  assert.deepEqual(r2.changedAxes, ["sensorCount", "wallMm"]);
  assert.equal(r2.axes.teardropHeightMm, 40, "unchanged axes inherit from the parent");
  assertVariantFiles(tmpRoot, r2.id, "flagship");

  const outOfRange = await dispatchToolCall(
    {
      id: "p2-flagship-range",
      name: "flagship_variant",
      arguments: { product: "eeg-pendant", projectId, outputRoot: tmpRoot, axes: { wallMm: 99 } },
    },
    "t-p2-flagship",
    ctx,
  );
  assert.equal(outOfRange.ok, false);
  assert.match(outOfRange.content, /outside \[0\.8, 2\]/);
});

test("new families reach only fitting agent scopes and hints offer the new tools", () => {
  const fashion = AGENT_TEMPLATES.find((template) => template.id === "fashion")!;
  const jewelry = AGENT_TEMPLATES.find((template) => template.id === "jewelry")!;
  const designer = AGENT_TEMPLATES.find((template) => template.id === "designer")!;
  const builder = AGENT_TEMPLATES.find((template) => template.id === "builder")!;
  assert.ok(fashion.capabilityScope!.includes("fashion"));
  assert.ok(fashion.capabilityScope!.includes("jewellery"));
  assert.ok(jewelry.capabilityScope!.includes("jewellery"));
  assert.ok(designer.capabilityScope!.includes("flagship"));
  assert.equal(fashion.capabilityScope!.includes("flagship"), false);
  assert.equal(designer.capabilityScope!.includes("jewellery"), false);
  assert.equal(toolScopePermitted("workshop.fashion.variation", fashion.capabilityScope), true);
  assert.equal(toolScopePermitted("workshop.jewellery.variation", fashion.capabilityScope), true);
  assert.equal(toolScopePermitted("flagship.product", fashion.capabilityScope), false);
  assert.equal(toolScopePermitted("flagship.variant", fashion.capabilityScope), false);
  assert.equal(toolScopePermitted("workshop.fashion.variation", designer.capabilityScope), false);
  assert.equal(toolScopePermitted("workshop.jewellery.variation", designer.capabilityScope), false);
  assert.equal(toolScopePermitted("flagship.product", designer.capabilityScope), true);
  assert.equal(toolScopePermitted("flagship.variant", designer.capabilityScope), true);
  assert.equal(toolPermitted("flagship.variant", designer.capabilityScope), true);
  assert.equal(toolPermitted("workshop.jewellery.variation", builder.capabilityScope), false);

  const fashionModel = toolSchemasForModel(fashion.capabilityScope).map((schema) => schema.name);
  assert.ok(fashionModel.includes("workshop_fashion_variation"));
  assert.ok(fashionModel.includes("workshop_jewellery_variation"));
  assert.equal(fashionModel.includes("flagship_variant"), false);
  const designerModel = toolSchemasForModel(designer.capabilityScope).map((schema) => schema.name);
  assert.ok(designerModel.includes("flagship_product"));
  assert.ok(designerModel.includes("flagship_variant"));
  assert.equal(designerModel.includes("workshop_fashion_variation"), false);

  const fashionHinted = toolSchemasForRequest("create a fashion variation with lineage and a parent", undefined, fashion.capabilityScope).map((schema) => schema.name);
  assert.ok(fashionHinted.includes("workshop_fashion_variation"), `fashion hint offered: ${fashionHinted.join(", ")}`);
  const jewelleryHinted = toolSchemasForRequest("create a jewellery cuff variation with lineage", undefined, fashion.capabilityScope).map((schema) => schema.name);
  assert.ok(jewelleryHinted.includes("workshop_jewellery_variation"), `jewellery hint offered: ${jewelleryHinted.join(", ")}`);
  const flagshipHinted = toolSchemasForRequest("make a flagship product design variant with lineage", undefined, designer.capabilityScope).map((schema) => schema.name);
  assert.ok(flagshipHinted.includes("flagship_variant"), `flagship hint offered: ${flagshipHinted.join(", ")}`);
});

test("out-of-scope calls to the new tools are refused through the real dispatcher, even with an approval id", async () => {
  const negRoot = join(tmpRoot, "negatives");
  const fashionCtx = contextFor(FASHION_SCOPE, "try a flagship variant from a fashion agent");
  const fashionRefused = await dispatchToolCall(
    {
      id: "p2-neg-fashion-flagship",
      name: "flagship_variant",
      arguments: { product: "eeg-pendant", projectId, outputRoot: negRoot, axes: { teardropHeightMm: 40 } },
    },
    "t-p2-neg",
    fashionCtx,
  );
  assert.equal(fashionRefused.ok, false);
  assert.match(fashionRefused.content, /outside this agent's capability scope/i);
  assert.match(fashionRefused.content, /Nothing was executed/);
  assert.equal(existsSync(join(negRoot, "flagship-eeg-pendant-package")), false, "a refused flagship call writes nothing");

  const designerCtx = contextFor(DESIGNER_SCOPE, "try a fashion variation from the product designer");
  const designerRefused = await dispatchToolCall(
    {
      id: "p2-neg-designer-fashion",
      name: "workshop_fashion_variation",
      arguments: { id: "test-refused-fashion", projectId, outputRoot: negRoot, axes: { generation: 1, stage: "attempt" } },
    },
    "t-p2-neg",
    designerCtx,
    { approvalId: "approval-for-designer" },
  );
  assert.equal(designerRefused.ok, false);
  assert.match(designerRefused.content, /outside this agent's capability scope/i);
  assert.equal(existsSync(join(negRoot, "test-refused-fashion")), false, "refused variation writes no files");

  const builderCtx = contextFor(BUILDER_SCOPE, "try jewellery variation from the Builder");
  const builderRefused = await dispatchToolCall(
    {
      id: "p2-neg-builder-jewellery",
      name: "workshop_jewellery_variation",
      arguments: { id: "test-refused-jewellery", projectId, outputRoot: negRoot, axes: { generation: 2, stage: "attempt" } },
    },
    "t-p2-neg",
    builderCtx,
  );
  assert.equal(builderRefused.ok, false);
  assert.match(builderRefused.content, /outside this agent's capability scope/i);
  assert.equal(existsSync(join(negRoot, "test-refused-jewellery")), false);
});

test("templates copy the new scopes to agents", () => {
  const fashion = agentFromTemplate(AGENT_TEMPLATES.find((template) => template.id === "fashion")!);
  const designer = agentFromTemplate(AGENT_TEMPLATES.find((template) => template.id === "designer")!);
  assert.ok(fashion.capabilityScope!.includes("jewellery"));
  assert.ok(designer.capabilityScope!.includes("flagship"));
});
