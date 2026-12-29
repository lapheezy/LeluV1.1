/**
 * P7 — Unified product workflow (Layer 3 cross-tool chain).
 *
 * Real engine, real P4 reference/spec, real P5 Couture construction, real P6
 * local 3D runtime, real couture.design + studio.revise tools. Temp output
 * directories only; the accepted P6 evidence is not touched.
 */
import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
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

import { runVestProductWorkflow, P7_STAGE_ORDER } from "../src/core/projects/ProductWorkflowEngine";
import ProjectStore from "../src/core/projects/ProjectStore";

const root = mkdtempSync(path.join(tmpdir(), "p7-workflow-test-"));
after(() => rmSync(root, { recursive: true, force: true }));

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");

let successResult: Awaited<ReturnType<typeof runVestProductWorkflow>> | null = null;

test("one vest workflow runs all 11 stages, saves files that belong to the run, and delivers only after validation", async () => {
  const outputRoot = path.join(root, "success");
  const result = await runVestProductWorkflow({ outputRoot, projectName: "P7 workflow test project" });
  successResult = result;
  const record = result.record;
  assert.equal(result.ok, true, record.reason ?? "workflow should succeed");
  assert.equal(record.status, "succeeded");
  assert.equal(record.workflow, "vest-product-chain");
  assert.equal(record.product, "slime-vest");
  assert.ok(existsSync(result.runDir), "run directory exists");
  assert.ok(result.manifestPath && existsSync(path.resolve(result.manifestPath)), "manifest exists");
  assert.ok(existsSync(path.resolve(result.recordPath)), "run record exists");

  // All 11 ordered stages, each with input/capability/tool/arguments/outputs/validation/status.
  const stages = record.stages ?? [];
  assert.deepEqual(stages.map((stage) => stage.id), [...P7_STAGE_ORDER]);
  for (const stage of stages) {
    assert.ok(stage.input !== undefined, `${stage.id} has input`);
    assert.ok(stage.capability && stage.capability.length > 0, `${stage.id} has capability`);
    assert.ok(stage.tool && stage.tool.length > 0, `${stage.id} has tool`);
    assert.ok(stage.arguments !== undefined, `${stage.id} has arguments`);
    assert.equal(stage.status, "succeeded", `${stage.id} succeeded`);
    assert.equal(stage.finalStatus, "succeeded");
    assert.ok(stage.outputs !== undefined, `${stage.id} has outputs`);
    assert.ok(stage.validation?.ok === true, `${stage.id} validation passed`);
    assert.ok(Array.isArray(stage.attempts) && stage.attempts.length >= 1, `${stage.id} records attempts`);
    assert.equal(stage.retryAttempts, 0);
    assert.equal(stage.correctiveAction, null);
  }
  assert.equal(stages.length, 11);
  assert.equal(record.steps.length, 11);
  const stageById = new Map(stages.map((stage) => [stage.id, stage]));
  assert.equal(stageById.get("reference-input")?.outputs && (stageById.get("reference-input")!.outputs as { record: { referencePack: { imageCount: number; excludedImageCount: number } } }).record.referencePack.imageCount, 10);
  assert.equal((stageById.get("reference-input")!.outputs as { record: { referencePack: { excludedImageCount: number } } }).record.referencePack.excludedImageCount, 5);
  assert.equal((stageById.get("design-variations")!.outputs as { variants: unknown[] }).variants.length, 3);
  assert.equal((stageById.get("component-construction")!.outputs as { pieces: number }).pieces, 13);
  assert.equal((stageById.get("component-construction")!.outputs as { bomLines: number }).bomLines, 10);
  assert.equal((stageById.get("3d-modeling")!.outputs as { triangles: number }).triangles, 347_246);
  assert.equal((stageById.get("3d-modeling")!.outputs as { genus: number }).genus, 30);
  assert.equal((stageById.get("3d-modeling")!.validation!.checks.filter((check) => check.ok).length), 8);
  assert.equal((stageById.get("technical-documentation")!.outputs as { exports: unknown[] }).exports.length, 2);
  assert.ok((stageById.get("technical-documentation")!.outputs as { revision: number }).revision >= 1);
  assert.equal((stageById.get("validation")!.outputs as { ok: boolean }).ok, true);
  assert.ok((stageById.get("validation")!.outputs as { passed: number }).passed >= 70);
  assert.equal((stageById.get("revision")!.outputs as { revision: number }).revision, 2);
  assert.equal((stageById.get("delivery")!.outputs as { manifestRecordId: string }).manifestRecordId, record.id);

  // Draft and delivery: draft retained and promoted only after verified delivery.
  assert.ok(record.draft, "draft exists");
  assert.equal(record.draft?.retained, true);
  assert.equal(record.draft?.status, "delivered");
  assert.ok((record.draft?.artifacts.length ?? 0) >= 14);
  assert.equal(record.delivery?.delivered, true, "delivery happened");
  assert.equal(record.delivery?.artifacts?.length, record.artifacts.length);
  assert.equal(record.artifacts.length, 39);
  assert.equal(result.files.length, 39);

  // Open the saved files: every delivered path exists, is non-empty, is in the run directory, and matches the manifest.
  const manifest = JSON.parse(readFileSync(path.resolve(result.manifestPath!), "utf8")) as {
    kind: string;
    recordId: string;
    projectId: string;
    runId: string;
    files: Array<{ path: string; sha256: string; bytes: number }>;
    drafts: { retained: boolean };
  };
  assert.equal(manifest.kind, "product-workflow-manifest");
  assert.equal(manifest.recordId, record.id);
  assert.equal(manifest.runId, record.id);
  assert.equal(manifest.projectId, record.projectId);
  assert.equal(manifest.drafts.retained, true);
  assert.equal(manifest.files.length, 39);
  for (const file of manifest.files) {
    const abs = path.isAbsolute(file.path) ? file.path : path.resolve(process.cwd(), file.path);
    assert.ok(existsSync(abs), `delivered file exists: ${file.path}`);
    assert.ok(abs.startsWith(result.runDir + path.sep), `file belongs to run directory: ${file.path}`);
    assert.equal(statSync(abs).size, file.bytes, `bytes match: ${file.path}`);
    assert.equal(sha256(abs), file.sha256, `sha256 matches: ${file.path}`);
  }
  const saved = JSON.parse(readFileSync(path.resolve(result.recordPath), "utf8")) as typeof record;
  assert.equal(saved.id, record.id);
  assert.equal(saved.status, "succeeded");
  assert.equal(saved.delivery?.delivered, true);
  for (const name of ["vest-block-params.json", "requirements.json", "decomposition.json", "design-variations.json", "deliverables/pieces.json", "deliverables/bom.json", "deliverables/validation.json", "deliverables/revision.json"]) {
    const doc = JSON.parse(readFileSync(path.join(result.runDir, name), "utf8")) as { runId?: string; projectId?: string };
    assert.equal(doc.runId, record.id, `${name} carries runId`);
    assert.equal(doc.projectId, record.projectId, `${name} carries projectId`);
  }
  const summary = JSON.parse(readFileSync(path.join(result.runDir, "exports-summary.json"), "utf8")) as {
    kind: string;
    stl: { sha256: string; matches_h1_59_d58: boolean; health: { triangles: number; genus: number; manifold: boolean } };
    glb: { sha256: string; health: { triangles: number; genus: number; manifold: boolean } };
    step: { sha256: string; header_ok: boolean; read_back_ok: boolean };
  };
  assert.equal(summary.kind, "p6-vest-exports");
  assert.equal(summary.stl.sha256, sha256(path.join(result.runDir, "vest-d58.stl")));
  assert.equal(summary.glb.sha256, sha256(path.join(result.runDir, "vest-d58.glb")));
  assert.equal(summary.step.sha256, sha256(path.join(result.runDir, "vest-d58.step")));
  assert.equal(summary.stl.matches_h1_59_d58, true);
  assert.equal(summary.stl.health.triangles, 347_246);
  assert.equal(summary.stl.health.genus, 30);
  assert.equal(summary.stl.health.manifold, true);
  assert.equal(summary.step.header_ok && summary.step.read_back_ok, true);
  assert.equal(sha256(path.join(result.runDir, "vest-d58.stl")), sha256(path.resolve("docs/missions/h1-59/evidence/step8d58/vest-body-d58.stl")), "delivered STL is byte-identical to the H1-59 D58 source");
  for (const name of ["vest-tech-pack.pdf", "vest-tech-pack.docx", "vest-tech-pack-rev2.pdf", "vest-tech-pack-rev2.docx", "vest-pattern-true-scale.svg", "vest-pattern-true-scale.dxf", "tech-pack.md"]) {
    assert.ok(existsSync(path.join(result.runDir, "deliverables", name)), `deliverable exists: ${name}`);
  }
  assert.ok(existsSync(path.join(result.runDir, "vest-pattern-true-scale.pdf")), "P6 true-scale pattern PDF exists at the run root");
  assert.equal(readFileSync(path.join(result.runDir, "vest-pattern-true-scale.pdf")).subarray(0, 5).toString("latin1"), "%PDF-");
  assert.equal(readFileSync(path.join(result.runDir, "deliverables/vest-tech-pack.pdf")).subarray(0, 5).toString("latin1"), "%PDF-");
  assert.equal(readFileSync(path.join(result.runDir, "deliverables/vest-tech-pack-rev2.pdf")).subarray(0, 5).toString("latin1"), "%PDF-");

  // Adopted into the existing project store: workflow item, output items, checkpoint, StudioPipeline.
  const project = ProjectStore.getInstance().get(record.projectId);
  assert.ok(project, "project exists in ProjectStore");
  assert.equal(project!.items.filter((item) => item.meta?.source === "product-workflow-artifact" && item.meta?.workflowId === record.id).length, 39);
  assert.equal(project!.checkpoint?.status, "completed");
  assert.ok(project!.checkpoint?.completed.includes("delivery"));
  assert.ok(record.pipeline, "pipeline record set");
  assert.equal(record.pipeline?.advanced.length, 8);
  assert.equal(record.pipeline?.next, "preview");
  assert.deepEqual(record.pipeline?.advanced, ["understand", "research", "architect", "generate", "build", "integrate", "test", "debug"]);
});

test("a failed stage records retries/corrective action, skips the rest, keeps the draft and never claims delivery", async () => {
  const outputRoot = path.join(root, "failure");
  const missingScript = path.join(root, "missing-p6-script.py");
  const result = await runVestProductWorkflow({
    outputRoot,
    projectName: "P7 workflow failure project",
    p6ScriptPath: missingScript,
  });
  const record = result.record;
  assert.equal(result.ok, false);
  assert.equal(record.status, "failed");
  assert.ok(record.reason && /3d-modeling failed/.test(record.reason), `failure reason names the stage: ${record.reason}`);
  const stages = record.stages ?? [];
  assert.equal(stages.length, 11);
  assert.deepEqual(stages.map((stage) => stage.status), [
    "succeeded", "succeeded", "succeeded", "succeeded", "succeeded", "succeeded",
    "failed", "skipped", "skipped", "skipped", "skipped",
  ]);
  const failed = stages.find((stage) => stage.id === "3d-modeling")!;
  assert.equal(failed.status, "failed");
  assert.equal(failed.finalStatus, "failed");
  assert.equal(failed.attempts.length, 2, "3D modeling retried once with the same real runtime");
  assert.equal(failed.retryAttempts, 1);
  assert.ok(failed.correctiveAction && /Attempt 2: retried "3d-modeling"/.test(failed.correctiveAction), `corrective action recorded: ${String(failed.correctiveAction)}`);
  assert.ok(failed.errors.length > 0 && failed.errors.some((error) => error.includes("P6 runtime exited 0") || error.includes("all P6 export files exist") || error.includes("spawn")), `real errors recorded: ${failed.errors.join(" | ")}`);
  assert.equal(failed.validation?.ok, false);
  assert.equal(failed.outputs && (failed.outputs as { exitCode: number }).exitCode === 0, false, "failed tool call is never recorded as success");
  for (const skipped of stages.slice(7)) {
    assert.equal(skipped.status, "skipped", `${skipped.id} skipped`);
    assert.ok((skipped.errors?.[0] ?? "").includes("not run"), "skip reason recorded");
  }
  assert.ok(!existsSync(path.join(result.runDir, "run-manifest.json")), "no delivery manifest after a failed run");
  assert.ok(existsSync(path.resolve(result.recordPath)), "failed record is saved");
  assert.equal(record.delivery?.delivered, false);
  assert.ok(record.delivery?.reason && record.delivery.reason.includes("3d-modeling"), "delivery failure reason recorded");
  assert.equal(record.draft?.retained, true, "draft is retained when delivery did not happen");
  assert.equal(record.draft?.status, "draft", "draft is not promoted to delivered");
  const constructionOutputs = stages.find((stage) => stage.id === "component-construction")!.outputs as { files: string[] };
  assert.equal(record.draft?.artifacts.length, constructionOutputs.files.length, "draft keeps all component-construction artifacts");
  assert.ok((record.draft?.artifacts.length ?? 0) >= 12, `draft keeps the component-construction artifacts (got ${record.draft?.artifacts.length ?? 0})`);
  assert.ok(record.draft?.artifacts.some((artifact) => artifact.endsWith("deliverables/pieces.json")));
  assert.ok(record.draft?.artifacts.some((artifact) => artifact.endsWith("deliverables/tech-pack.md")));
  for (const artifact of record.draft?.artifacts ?? []) {
    const abs = path.isAbsolute(artifact) ? artifact : path.resolve(process.cwd(), artifact);
    assert.ok(existsSync(abs), `retained draft file exists: ${artifact}`);
  }
  assert.equal(record.delivery?.artifacts?.length ?? 0, 0, "no delivered files claimed");
  const project = ProjectStore.getInstance().get(record.projectId);
  assert.equal(project?.checkpoint?.status, "failed");
  assert.equal(record.pipeline?.advanced.length ?? 0, 0, "StudioPipeline must not advance on a failed workflow");
  assert.ok(record.id && record.id.length > 0);
});
