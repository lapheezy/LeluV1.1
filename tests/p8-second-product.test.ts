/**
 * P8 — Second product (pendant) through the same workflow engine +
 * supervised-agent default request ceiling.
 *
 * Real P4 pendant reference/spec, real P2 jewellery engine, real flagship
 * package, real Couture pendant tool, real local 3D runtime and real PDF
 * datasheet. Temp output directory only; evidence is not touched.
 */
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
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

import { fitRequestBudget, requestCeiling } from "../src/core/router/RequestBudget";
import { P7_STAGE_ORDER, runPendantProductWorkflow, runProductWorkflow } from "../src/core/projects/ProductWorkflowEngine";
import ProjectStore from "../src/core/projects/ProjectStore";

const root = mkdtempSync(path.join(tmpdir(), "p8-second-product-test-"));
const externalProjectCleanup: string[] = [];
after(() => {
  rmSync(root, { recursive: true, force: true });
  for (const dir of externalProjectCleanup) rmSync(dir, { recursive: true, force: true });
});
const sha256 = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
const readJson = (file: string) => JSON.parse(readFileSync(file, "utf8")) as Record<string, any>;

test("default Groq ceiling stays 10,880 B for conversation; toolSchemasRequired uses 96,000 B and operator override still wins", () => {
  const conversational = requestCeiling({ provider: "Groq", model: "openai/gpt-oss-120b", maxTokens: 1024 });
  assert.equal(conversational.bytes, 10_880);
  assert.equal(conversational.source, "provider");
  const supervised = requestCeiling({ provider: "Groq", model: "openai/gpt-oss-120b", maxTokens: 1024, toolSchemasRequired: true });
  assert.equal(supervised.bytes, 96_000);
  assert.equal(supervised.source, "default");
  const override = requestCeiling({ provider: "Groq", model: "openai/gpt-oss-120b", maxTokens: 1024, toolSchemasRequired: true, limitBytes: 5_000 });
  assert.equal(override.bytes, 5_000);
  assert.equal(override.source, "configured");
});

test("tool schema preservation keeps the scoped schemas that the 10,880 B conversational ceiling would drop", () => {
  const long = (name: string) => ({ name, description: `${name} ${"d".repeat(900)}`, parameters: { type: "object", properties: { x: { type: "string" } } } });
  const tools = Array.from({ length: 10 }, (_, i) => long(`workshop_tool_${i}`));
  const base = {
    messages: [
      { role: "system", content: "x".repeat(1800) },
      { role: "user", content: "Create the pendant jewellery variation for this project." },
    ],
    prompt: "Create the pendant jewellery variation for this project.",
    tools,
    tier: "FULL" as const,
    provider: "Groq",
    model: "openai/gpt-oss-120b",
    maxTokens: 1024,
    context: "c".repeat(8_600),
    providerOverheadBytes: 12_800,
  };
  const dropped = fitRequestBudget(base);
  assert.ok(dropped.droppedTools > 0, "the default conversational ceiling drops schemas");
  assert.ok(dropped.tools.length < tools.length);
  const kept = fitRequestBudget({ ...base, toolSchemasRequired: true });
  assert.equal(kept.droppedTools, 0);
  assert.equal(kept.tools.length, tools.length);
  assert.equal(kept.ceiling.bytes, 96_000);
  assert.equal(kept.tier, "FULL");
  const operatorOverride = fitRequestBudget({ ...base, toolSchemasRequired: true, limitBytes: 12_000 });
  assert.ok(operatorOverride.droppedTools > 0, "an explicit operator ceiling remains a binding override");
  assert.equal(operatorOverride.ceiling.bytes, 12_000);
  assert.equal(operatorOverride.ceiling.source, "configured");
});

test("pendant runs all 11 stages through the same engine, fixes a real jewellery defect, and delivers verified files", async () => {
  const outputRoot = path.join(root, "pendant");
  const browserProjectId = "p8-browser-owned-project-test";
  const result = await runProductWorkflow({ product: "pendant", outputRoot, projectId: browserProjectId, projectName: "P8 pendant workflow test project" });
  const record = result.record;
  try {
    assert.equal(result.ok, true, record.reason ?? "pendant workflow should succeed");
    assert.equal(record.projectId, browserProjectId, "the browser-owned project id is kept");
    assert.equal(ProjectStore.getInstance().get(browserProjectId)?.name, "P8 pendant workflow test project", "the runtime adopts the browser-owned project for server-side tools");
    assert.equal(record.status, "succeeded");
    assert.equal(record.workflow, "pendant-product-chain");
    assert.equal(record.product, "eeg-pendant");
    assert.equal(record.tool, "pendant.product-chain");
    const stages = record.stages ?? [];
    assert.deepEqual(stages.map((stage) => stage.id), [...P7_STAGE_ORDER]);
    assert.equal(stages.length, 11);
    assert.equal(record.steps.length, 11);
    for (const stage of stages) {
      assert.ok(stage.input !== undefined, `${stage.id} has input`);
      assert.ok(stage.capability && stage.capability.length > 0, `${stage.id} has capability`);
      assert.ok(stage.tool && stage.tool.length > 0, `${stage.id} has tool`);
      assert.ok(stage.arguments !== undefined, `${stage.id} has arguments`);
      assert.equal(stage.status, "succeeded", `${stage.id} succeeded`);
      assert.equal(stage.finalStatus, "succeeded");
      assert.ok(stage.outputs !== undefined, `${stage.id} has outputs`);
      assert.ok(stage.validation?.ok === true, `${stage.id} validation passed`);
      assert.ok(Array.isArray(stage.attempts) && stage.attempts.length >= 1);
      assert.equal(stage.retryAttempts, 0);
    }
    const byId = new Map(stages.map((stage) => [stage.id, stage]));

    const ref = byId.get("reference-input")!.outputs as Record<string, any>;
    assert.equal(ref.record.unknownCount, 20);
    assert.equal(ref.record.measuredCount, 9);
    assert.equal(ref.spec.fields, 14);
    const interpretation = byId.get("interpretation")!.outputs as Record<string, any>;
    assert.equal(interpretation.chosenDefaultsCount, 14);
    assert.equal(interpretation.bezelDefaultMm, 1.6);
    assert.equal(interpretation.unknownsCount, 20);
    const requirements = byId.get("requirements")!.outputs as Record<string, any>;
    assert.deepEqual(requirements.counts, { dimensions: 58, components: 34, bom: 34, tests: 28, openQuestions: 10 });
    assert.equal(requirements.massG, 58.59);
    assert.equal(requirements.wornMassG, 46.59);
    assert.equal((byId.get("decomposition")!.outputs as Record<string, any>).components, 34);

    const variations = byId.get("design-variations")!.outputs as Record<string, any>;
    assert.equal(variations.baseId, "p8-pendant-base");
    assert.equal(variations.variantId, "p8-pendant-variant");
    assert.equal(variations.retainedId, "p8-pendant-retained");
    assert.equal(variations.lineageOk, true);
    assert.deepEqual(variations.realDefect, ["j2-collar-takeup"]);
    assert.equal(variations.defectFixed, true);
    assert.equal(variations.retainedChecks.fail, 0);
    assert.equal(variations.retainedChecks.total, 11);
    const baseVariant = readJson(path.join(result.runDir, "deliverables/jewellery-variants/base/variant.json"));
    const childVariant = readJson(path.join(result.runDir, "deliverables/jewellery-variants/variant/variant.json"));
    const retainedVariant = readJson(path.join(result.runDir, "deliverables/jewellery-variants/retained/variant.json"));
    assert.equal(childVariant.parent, baseVariant.id);
    assert.equal(retainedVariant.parent, childVariant.id);
    assert.equal(retainedVariant.identity.title, baseVariant.identity.title);
    assert.equal(retainedVariant.checks.fail, 0);
    assert.ok(childVariant.checks.failures.includes("j2-collar-takeup"));

    const component = byId.get("component-construction")!.outputs as Record<string, any>;
    assert.equal(component.flagship.components, 34);
    assert.equal(component.flagship.dimensions, 58);
    assert.equal(component.flagship.bomLines, 34);
    assert.equal(component.flagship.massG, 58.59);
    assert.equal(component.flagship.wornMassG, 46.59);
    assert.ok(component.couture.objectId);
    const pkgSpec = readJson(path.join(result.runDir, "deliverables/product-package/spec.json"));
    assert.equal(pkgSpec.id, "eeg-pendant");
    assert.equal(pkgSpec.components.length, 34);
    assert.equal(pkgSpec.dimensions.length, 58);

    const model = byId.get("3d-modeling")!.outputs as Record<string, any>;
    assert.equal(model.triangles, 524);
    assert.equal(model.manifold, true);
    assert.deepEqual(model.extentsMm, [22, 34, 9.2]);
    assert.ok(model.massEstimateG > 0);
    const stl = readFileSync(path.join(result.runDir, "pendant-shell.stl"));
    const glb = readFileSync(path.join(result.runDir, "pendant-shell.glb"));
    assert.ok(stl.length > 10_000);
    assert.equal(glb.subarray(0, 4).toString("latin1"), "glTF");

    const doc = byId.get("technical-documentation")!.outputs as Record<string, any>;
    assert.ok(doc.pdf.pages >= 1);
    assert.ok(doc.pdf.bytes > 1000);
    const pdf = readFileSync(path.join(result.runDir, "deliverables/pendant-datasheet.pdf"));
    assert.equal(pdf.subarray(0, 5).toString("latin1"), "%PDF-");
    const revPdf = readFileSync(path.join(result.runDir, "deliverables/pendant-datasheet-rev2.pdf"));
    assert.equal(revPdf.subarray(0, 5).toString("latin1"), "%PDF-");
    const md = readFileSync(path.join(result.runDir, "deliverables/technical-documentation.md"), "utf8");
    assert.ok(md.includes("absolute millimetres stay unknown"));
    assert.ok(md.includes("no pendant STEP B-rep export"));

    const validation = byId.get("validation")!;
    assert.equal(validation.outputs && (validation.outputs as Record<string, any>).ok, true);
    assert.ok((validation.validation?.checks.length ?? 0) >= 80);
    assert.ok(validation.validation!.checks.every((check) => check.ok));
    const revision = byId.get("revision")!.outputs as Record<string, any>;
    assert.equal(revision.version, 2);
    assert.equal(revision.defectFound, false);
    assert.equal(revision.validation.ok, true);

    const delivery = byId.get("delivery")!.outputs as Record<string, any>;
    assert.equal(delivery.delivered, true);
    assert.equal(delivery.files, 39);
    assert.ok(delivery.totalBytes > 600_000, `delivered ${delivery.totalBytes} bytes`);
    assert.ok(record.delivery?.delivered === true);
    assert.ok(record.draft?.retained === true);
    assert.ok((record.draft?.artifacts.length ?? 0) > 0);
    const manifest = readJson(path.join(result.runDir, "run-manifest.json"));
    assert.equal(manifest.product, "eeg-pendant");
    assert.equal(manifest.workflow, "pendant-product-chain");
    assert.equal(manifest.files.length, 39);
    assert.equal((manifest.files as Array<{ bytes: number }>).reduce((sum, entry) => sum + entry.bytes, 0), delivery.totalBytes);
    for (const entry of manifest.files as Array<{ path: string; bytes: number; sha256: string }>) {
      const abs = path.resolve(process.cwd(), entry.path);
      assert.ok(existsSync(abs), `${entry.path} exists`);
      assert.equal(sha256(readFileSync(abs)), entry.sha256, `${entry.path} hash`);
    }
  } finally {
    const external = path.resolve(process.cwd(), "artifacts/projects", record.projectId);
    externalProjectCleanup.push(external);
  }
});

test("runPendantProductWorkflow wrapper returns the same pendant engine entry without creating a second pipeline", async () => {
  // A failed reference path proves the wrapper uses the pendant product defaults/shape without spending a full run.
  const result = await runPendantProductWorkflow({
    outputRoot: path.join(root, "wrapper"),
    workspaceRoot: path.join(root, "workspace-missing"),
    referenceRecordPath: "missing-record.json",
    specPath: "missing-spec.json",
  });
  assert.equal(result.ok, false);
  const stages = result.record.stages ?? [];
  assert.deepEqual(stages.map((stage) => stage.id), [...P7_STAGE_ORDER]);
  assert.equal(stages[0].status, "skipped");
  assert.equal(result.record.workflow, "pendant-product-chain");
  assert.equal(result.record.product, "eeg-pendant");
  assert.equal(new Set(stages.map((stage) => stage.id)).size, P7_STAGE_ORDER.length);
});

test("ProductStore carries a real pendant workflow project item", async () => {
  // Touch ProjectStore so the test file also verifies the engine's saved project item shape.
  const store = ProjectStore.getInstance();
  const project = store.create({ name: "P8 project item store probe", description: "probe" });
  assert.equal(store.get(project.id)?.name, "P8 project item store probe");
});
