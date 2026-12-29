/**
 * H1.34 — visual workshop run, headless.
 *
 * Drives the real ProjectStore and the real renderer in Node (localStorage
 * shimmed, no browser, no network, no model) for both seeded workshop
 * projects, then writes every drawing as an SVG file and every number to
 * docs/missions/h1-34/evidence/design.json.
 *
 * The order is the order a project lives in: the design passes first, then
 * the drawings, then the revision the drawings asked for. Nothing is
 * scripted prose: each step calls the same runWorkshopStep the panel calls.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const store: Record<string, string> = {};
(globalThis as Record<string, unknown>).window = globalThis;
(globalThis as Record<string, unknown>).localStorage = {
  getItem: (key: string) => store[key] ?? null,
  setItem: (key: string, value: string) => {
    store[key] = value;
  },
  removeItem: (key: string) => {
    delete store[key];
  },
  clear: () => {
    for (const key of Object.keys(store)) delete store[key];
  },
  get length() {
    return Object.keys(store).length;
  },
  key: (index: number) => Object.keys(store)[index] ?? null,
};

const ProjectStore = (await import("../../src/core/projects/ProjectStore")).default;
const { lessonsTaught, passKey, runWorkshopStep, workshopState, workshopVisuals } = await import("../../src/core/projects/workshop/Workshop");
const { renderDesign, visualPlan, visualRevision } = await import("../../src/core/projects/workshop/Visual");

const projects = ProjectStore.getInstance();
const fashion = projects.list().find((project) => project.name === "Fashion");
const jewelry = projects.list().find((project) => project.name === "Jewelry");
if (!fashion || !jewelry) throw new Error("the seeded Fashion and Jewelry projects were not found");

const outDir = resolve("docs/missions/h1-34/evidence");
mkdirSync(outDir, { recursive: true });
mkdirSync(resolve(outDir, "svg"), { recursive: true });

const steps: Array<Record<string, unknown>> = [];

function step(label: string, projectId: string) {
  const before = workshopState(projects.get(projectId)!);
  const result = runWorkshopStep(projectId);
  const after = workshopState(projects.get(projectId)!);
  steps.push({
    label,
    actionWas: before?.next?.id ?? null,
    result,
    after: after
      ? {
          title: after.attempt.title,
          generation: after.attempt.generation ?? 1,
          revision: after.attempt.engineRevision ?? null,
          stage: after.attempt.stage,
          classification: after.attempt.classification,
          accepted: after.attempt.accepted,
          checks: `${after.attempt.checks.filter((check) => check.status === "pass").length}/${after.attempt.checks.length}`,
          visuals: after.visuals.length,
          visuallyComplete: after.visuallyComplete,
          revisionRecorded: after.revisionRecorded,
          next: after.next,
          passKey: passKey(after.attempt),
        }
      : null,
  });
  console.log(label, JSON.stringify(result));
}

/* The take-up lesson must exist before the fashion seam plan may use it. */
for (let index = 0; index < 5; index += 1) step(`jewelry · ${index + 1}`, jewelry.id);
for (let index = 0; index < 7; index += 1) step(`fashion · ${index + 1}`, fashion.id);
console.log("lessons:", lessonsTaught());

/* ------------------------- drawings and revisions ------------------------- */

const drawings: Array<Record<string, unknown>> = [];

for (const [domain, project] of [
  ["fashion", fashion],
  ["jewelry", jewelry],
] as const) {
  const before = workshopState(projects.get(project.id)!)!;
  const plan = visualPlan(before.attempt);
  const rendered = renderDesign(before.attempt);
  const proposal = visualRevision(before.attempt);
  drawings.push({
    domain,
    design: before.attempt.title,
    passKey: passKey(before.attempt),
    plan: { views: plan.views.map((view) => view.label), variants: plan.variants, configurations: plan.configurations },
    previews: rendered.map((render) => ({
      viewLabel: render.viewLabel,
      view: render.view,
      kind: render.kind,
      variant: render.variant,
      configuration: render.configuration,
      hash: render.hash,
      bytes: render.svg.length,
      geometry: render.geometry,
    })),
    proposal,
  });

  step(`${domain} · render`, project.id);
  step(`${domain} · visual revision`, project.id);

  const after = workshopState(projects.get(project.id)!)!;
  const stored = workshopVisuals(projects.get(project.id)!);
  for (const [index, entry] of stored.entries()) {
    const name = `${domain}-${String(index + 1).padStart(2, "0")}-${entry.viewLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-")}${entry.revision ? "-revised" : ""}.svg`;
    writeFileSync(resolve(outDir, "svg", name), entry.svg);
  }
  drawings[drawings.length - 1] = {
    ...drawings[drawings.length - 1],
    after: {
      visuals: after.visuals.length,
      visuallyComplete: after.visuallyComplete,
      revisionRecorded: after.revisionRecorded,
      recorded: stored.map((entry) => ({ viewLabel: entry.viewLabel, revision: entry.revision, bytes: entry.svg.length })),
    },
  };
}

const report = {
  mission: "H1.34",
  generatedAt: new Date().toISOString(),
  renderer: "in-process SVG geometry (src/core/projects/workshop/Visual.ts); no image model, no network",
  steps,
  drawings,
};
writeFileSync(resolve(outDir, "design.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(`wrote ${resolve(outDir, "design.json")}`);
