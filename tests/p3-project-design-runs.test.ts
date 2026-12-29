/**
 * ==========================================================
 * LÉLU — P3 PROJECT DESIGN RUNS
 *
 * Real stores, real ToolDispatcher, real product engines. No engine or
 * store is mocked.
 *
 * Pinned:
 *   - every product variation belongs to a project: its artefact files,
 *     CreativeObject, ProductWorkflow record and ProjectStore item all hold
 *     the same projectId;
 *   - projects A and B show only their own objects and run records;
 *   - StudioStore, StudioLibrary, StudioPipeline and creative objects accept
 *     and persist projectId links through the existing stores;
 *   - a refused or invalid tool writes no file, leaves no creative object,
 *     and records why its run stopped.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
}
if (typeof localStorage === "undefined") {
  const values: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = {
    getItem: (key: string) => values[key] ?? null,
    setItem: (key: string, value: string) => {
      values[key] = value;
    },
    removeItem: (key: string) => {
      delete values[key];
    },
    clear: () => {
      for (const key of Object.keys(values)) delete values[key];
    },
    get length() {
      return Object.keys(values).length;
    },
    key: (index: number) => Object.keys(values)[index] ?? null,
  };
}

import ProjectStore from "../src/core/projects/ProjectStore";
import { dispatchToolCall } from "../src/core/tools/ToolDispatcher";
import type { CapabilityFamily } from "../src/core/tools/CapabilityFamilies";
import { registerWorkshopTools, type WorkshopVariantRecord } from "../src/core/projects/workshop/WorkshopTools";
import { registerFlagshipTools } from "../src/core/projects/flagship/FlagshipTools";
import { registerStudioTools } from "../src/core/studio/StudioTools";
import CreativeObjects from "../src/core/couture/objects";
import StudioStore from "../src/core/studio/StudioStore";
import StudioLibrary from "../src/core/studio/StudioLibrary";
import StudioPipeline from "../src/core/studio/StudioPipeline";

registerWorkshopTools();
registerFlagshipTools();
registerStudioTools();
CreativeObjects.resetShared();

const tmpRoot = mkdtempSync(join(process.cwd(), ".p3-test-"));
test.after(() => rmSync(tmpRoot, { recursive: true, force: true }));

const FASHION_SCOPE: CapabilityFamily[] = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product"];
const contextFor = (scope: CapabilityFamily[], prompt = "run a product variation") =>
  ({ request: { prompt, timestamp: Date.now(), capabilityScope: scope } }) as never;

function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, "utf8")) as T;
}

test("projects A and B isolate their objects, run records and saved files", async () => {
  const projects = ProjectStore.getInstance();
  const projectA = projects.create({ name: "P3 fashion project A" });
  const projectB = projects.create({ name: "P3 jewellery project B" });

  const rootA = join(tmpRoot, "A");
  const rootB = join(tmpRoot, "B");
  const ctx = contextFor(FASHION_SCOPE);

  const fashionResult = await dispatchToolCall(
    {
      id: "p3-fashion-A",
      name: "workshop_fashion_variation",
      arguments: { projectId: projectA.id, id: "p3-fashion-A-v1", outputRoot: rootA, axes: { generation: 1, stage: "attempt", version: 1 } },
    },
    "t-p3-A",
    ctx,
  );
  assert.equal(fashionResult.ok, true, fashionResult.content);
  const fashion = fashionResult.data as WorkshopVariantRecord;
  assert.equal(fashion.projectId, projectA.id);
  assert.equal(fashion.creativeObjectId !== undefined, true, "the design run saves a creative object");
  assert.equal(fashion.workflowId.length > 0, true);

  const jewelleryResult = await dispatchToolCall(
    {
      id: "p3-jewellery-B",
      name: "workshop_jewellery_variation",
      arguments: {
        projectId: projectB.id,
        id: "p3-jewellery-B-v1",
        outputRoot: rootB,
        axes: { generation: 2, stage: "attempt", version: 2, finish: "copper", configuration: "oval" },
      },
    },
    "t-p3-B",
    ctx,
  );
  assert.equal(jewelleryResult.ok, true, jewelleryResult.content);
  const jewellery = jewelleryResult.data as WorkshopVariantRecord;
  assert.equal(jewellery.projectId, projectB.id);
  assert.notEqual(fashion.creativeObjectId, jewellery.creativeObjectId);

  // Saved files hold the right projectId.
  for (const file of ["variant.json", "spec.json", "bom.json", "mass.json"]) {
    const fashionFile = readJson<{ projectId: string }>(join(rootA, fashion.id, file));
    assert.equal(fashionFile.projectId, projectA.id, `A ${file} holds project A`);
    const jewelleryFile = readJson<{ projectId: string }>(join(rootB, jewellery.id, file));
    assert.equal(jewelleryFile.projectId, projectB.id, `B ${file} holds project B`);
  }

  // Creative objects are filtered by project and hold projectId.
  const objects = CreativeObjects.getInstance();
  const objectsA = objects.list({ projectId: projectA.id });
  const objectsB = objects.list({ projectId: projectB.id });
  assert.equal(objectsA.length, 1);
  assert.equal(objectsB.length, 1);
  assert.equal(objectsA[0].id, fashion.creativeObjectId);
  assert.equal(objectsA[0].projectId, projectA.id);
  assert.equal(objectsB[0].id, jewellery.creativeObjectId);
  assert.equal(objectsB[0].projectId, projectB.id);
  assert.equal(objectsA.some((object) => object.projectId === projectB.id), false);
  assert.equal(objectsB.some((object) => object.projectId === projectA.id), false);

  // One workflow record per run, saved through ProjectStore with projectId.
  const savedA = ProjectStore.getInstance().workflowRuns(projectA.id);
  const savedB = ProjectStore.getInstance().workflowRuns(projectB.id);
  assert.equal(savedA.length, 1);
  assert.equal(savedB.length, 1);
  assert.equal(savedA[0].projectId, projectA.id);
  assert.equal(savedB[0].projectId, projectB.id);
  const runA = savedA[0].data as { id: string; projectId: string; status: string; steps: unknown[]; artifacts: string[]; received?: unknown };
  const runB = savedB[0].data as { id: string; projectId: string; status: string; steps: unknown[]; artifacts: string[] };
  assert.equal(runA.id, fashion.workflowId);
  assert.equal(runA.projectId, projectA.id);
  assert.equal(runA.status, "succeeded");
  assert.equal(runB.projectId, projectB.id);
  assert.equal(runB.status, "succeeded");
  assert.equal(runA.steps.length >= 5, true, "engine, render, file and store steps are recorded");
  assert.equal(runA.artifacts.length, 5);
  assert.ok(runA.artifacts.some((path) => path.endsWith("variant.json")));
  assert.ok(runB.artifacts.every((path) => !path.includes("p3-fashion-A-v1")));
  assert.equal(projects.workflowRuns(projectA.id).some((item) => item.projectId === projectB.id), false);

  // Modify one saved object; the change is saved and stays project-scoped.
  const savedObject = objects.setName(fashion.creativeObjectId!, "Modular winter coat — owner edit");
  assert.ok(savedObject);
  assert.equal(savedObject!.projectId, projectA.id);
  assert.equal(objects.get(jewellery.creativeObjectId!)!.name.includes("owner edit"), false);
  assert.equal(objects.list({ projectId: projectA.id })[0].name, "Modular winter coat — owner edit");
});

test("refused and invalid tools write no file and leave no half-saved object", async () => {
  const projects = ProjectStore.getInstance();
  const project = projects.create({ name: "P3 refusal project" });
  const objects = CreativeObjects.getInstance();
  const objectsBefore = objects.list({ projectId: project.id }).length;
  const runsBefore = projects.workflowRuns(project.id).length;
  const root = join(tmpRoot, "refused");

  const refused = await dispatchToolCall(
    {
      id: "p3-refused-flagship",
      name: "flagship_variant",
      arguments: { projectId: project.id, id: "p3-refused", product: "eeg-pendant", outputRoot: root, axes: { teardropHeightMm: 40 } },
    },
    "t-p3-refused",
    contextFor(FASHION_SCOPE),
  );
  assert.equal(refused.ok, false);
  assert.match(refused.content, /outside this agent's capability scope/i);
  assert.equal(existsSync(join(root, "p3-refused")), false, "out-of-scope tool writes no file");
  assert.equal(objects.list({ projectId: project.id }).length, objectsBefore, "no creative object is left behind");
  const afterRefusal = projects.workflowRuns(project.id);
  assert.equal(afterRefusal.length, runsBefore + 1);
  const refusedRun = afterRefusal[0].data as { status: string; reason?: string; steps: Array<{ status: string }> };
  assert.equal(refusedRun.status, "stopped");
  assert.match(refusedRun.reason ?? "", /outside this agent's capability scope/i);
  assert.equal(refusedRun.steps.some((step) => step.status === "stopped"), true);

  const invalid = await dispatchToolCall(
    {
      id: "p3-invalid-axis",
      name: "workshop_fashion_variation",
      arguments: { projectId: project.id, id: "p3-invalid", outputRoot: root, axes: { generation: 1, stage: "attempt", colorway: "not-a-colour" } },
    },
    "t-p3-invalid",
    contextFor(FASHION_SCOPE),
  );
  assert.equal(invalid.ok, false);
  assert.match(invalid.content, /colorway must be one of/i);
  assert.equal(existsSync(join(root, "p3-invalid")), false, "invalid tool writes no file");
  assert.equal(objects.list({ projectId: project.id }).length, objectsBefore, "invalid tool leaves no object");
  const afterInvalid = projects.workflowRuns(project.id);
  assert.equal(afterInvalid.length, runsBefore + 2);
  const failedRun = afterInvalid[0].data as { status: string; reason?: string };
  assert.equal(failedRun.status, "stopped");
  assert.match(failedRun.reason ?? "", /colorway must be one of/i);

  const missingProject = await dispatchToolCall(
    {
      id: "p3-missing-project",
      name: "workshop_fashion_variation",
      arguments: { projectId: "project-that-does-not-exist", id: "p3-orphan", outputRoot: root, axes: { generation: 1, stage: "attempt" } },
    },
    "t-p3-orphan",
    contextFor(FASHION_SCOPE),
  );
  assert.equal(missingProject.ok, false);
  assert.match(missingProject.content, /does not exist/i);
  assert.equal(existsSync(join(root, "p3-orphan")), false);
  assert.equal(projects.get("project-that-does-not-exist"), undefined);
});

test("a filesystem failure records a failed run and leaves no creative object", async () => {
  const projects = ProjectStore.getInstance();
  const project = projects.create({ name: "P3 failed run project" });
  const objects = CreativeObjects.getInstance();
  const blocker = join(tmpRoot, "not-a-directory");
  writeFileSync(blocker, "blocks the output root");

  const result = await dispatchToolCall(
    {
      id: "p3-write-failure",
      name: "workshop_fashion_variation",
      arguments: { projectId: project.id, id: "p3-failed-write", outputRoot: join(blocker, "out"), axes: { generation: 1, stage: "attempt" } },
    },
    "t-p3-failed",
    contextFor(FASHION_SCOPE),
  );
  assert.equal(result.ok, false);
  assert.match(result.content, /Could not write variant files/i);
  assert.equal(objects.list({ projectId: project.id }).length, 0, "no creative object is left behind");
  const runs = projects.workflowRuns(project.id);
  assert.equal(runs.length, 1);
  const failedRun = runs[0].data as { status: string; reason?: string; steps: Array<{ status: string; reason?: string }> };
  assert.equal(failedRun.status, "failed");
  assert.match(failedRun.reason ?? "", /Could not write variant files/i);
  assert.equal(failedRun.steps.some((step) => step.status === "failed" && /Could not write variant files/i.test(step.reason ?? "")), true);
});

test("existing stores carry projectId links", () => {
  const projects = ProjectStore.getInstance();
  const project = projects.create({ name: "P3 store links" });

  // StudioStore: artifact saved with projectId and filtered by project.
  const studio = StudioStore.createIsolated();
  const made = studio.create(
    { kind: "document", title: "Project A brief", blocks: [{ type: "paragraph", text: "owned" }] },
    { by: "lelu", projectId: project.id },
  );
  assert.equal(made.ok, true);
  if (!made.ok) return;
  assert.equal(made.artifact.projectId, project.id);
  assert.equal(studio.listForProject(project.id).length, 1);
  assert.equal(studio.list().length, 1);
  assert.equal(studio.listForProject("another-project").length, 0);

  // StudioLibrary: studio project records projectId.
  const library = StudioLibrary.resetForTests({
    get: <T>() => null,
    set: () => undefined,
  });
  const libraryProject = library.create({
    name: "P3 linked studio project",
    kind: "website",
    engine: "web",
    stack: "vite",
    root: ".lelu-studio/p3-linked",
    projectId: project.id,
  });
  assert.equal(libraryProject.projectId, project.id);
  assert.equal(library.listForProject(project.id).length, 1);
  assert.equal(library.listForProject("another-project").length, 0);

  // StudioPipeline: stage records projectId and stays separate per project.
  const pipelineStore: Record<string, unknown> = {};
  const pipeline = StudioPipeline.resetForTests({
    get: <T>(key: string) => (pipelineStore[key] as T) ?? null,
    set: (key: string, value: unknown) => {
      pipelineStore[key] = value;
    },
  });
  const advanced = pipeline.advance({ projectId: project.id, phase: "understand", evidence: { requirements: "one project" } });
  assert.equal(advanced.ok, true);
  if (advanced.ok) {
    assert.equal(advanced.stage.projectId, project.id);
    assert.equal(advanced.state.projectId, project.id);
  }
  assert.equal(pipeline.state("other-project").stages.length, 0);

  // ProjectStore: every newly added item records its projectId explicitly.
  const item = projects.addItem(project.id, { kind: "note", title: "linked note", text: "owned" });
  assert.ok(item);
  assert.equal(item!.projectId, project.id);
});

test("studio.create records projectId and refuses an unknown project before saving", async () => {
  const projects = ProjectStore.getInstance();
  const project = projects.create({ name: "P3 studio create project" });
  const ctx = contextFor(["core", "studio", "creative"]);
  const created = await dispatchToolCall(
    {
      id: "p3-studio-create",
      name: "studio_create",
      arguments: { kind: "document", title: "Project design note", blocks: [{ type: "paragraph", text: "linked" }], projectId: project.id },
    },
    "t-p3-studio",
    ctx,
  );
  assert.equal(created.ok, true, created.content);
  const artifact = StudioStore.getInstance().listForProject(project.id).find((entry) => entry.title === "Project design note");
  assert.ok(artifact, "the saved artifact records the project");
  assert.equal(artifact!.projectId, project.id);

  const before = StudioStore.getInstance().list().length;
  const refused = await dispatchToolCall(
    {
      id: "p3-studio-create-bad-project",
      name: "studio_create",
      arguments: { kind: "document", title: "Orphan note", blocks: [{ type: "paragraph", text: "no project" }], projectId: "no-such-project" },
    },
    "t-p3-studio-bad",
    ctx,
  );
  assert.equal(refused.ok, false);
  assert.match(refused.content, /no project with id/i);
  assert.equal(StudioStore.getInstance().list().length, before, "nothing is half-saved");
});
