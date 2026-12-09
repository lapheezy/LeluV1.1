/**
 * H1.33 — second-generation design run, headless.
 *
 * Runs the real ProjectStore and the real engines in Node (localStorage
 * shimmed, no browser, no network, no model) and writes every number to
 * docs/missions/h1-33/evidence/design.json.
 *
 * The order is the order a project lives in: the first designs are
 * finished first, because the second design is built from their recorded
 * lessons. Nothing here is scripted prose: each step calls the same
 * runWorkshopStep the panel calls.
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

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
const { lessonsTaught, runWorkshopStep, workshopHistory, workshopState } = await import("../../src/core/projects/workshop/Workshop");
const { evaluateFashionSecond, planFinishes, FASHION_SECOND_DEFAULTS, ENGINE_FINDINGS, circleArc, ellipsePerimeter } = await import(
  "../../src/core/projects/workshop/Second"
);

const projects = ProjectStore.getInstance();
const fashion = projects.list().find((project) => project.name === "Fashion");
const jewelry = projects.list().find((project) => project.name === "Jewelry");
if (!fashion || !jewelry) throw new Error("the seeded Fashion and Jewelry projects were not found");

const steps: Array<Record<string, unknown>> = [];

function step(label: string, projectId: string) {
  const result = runWorkshopStep(projectId);
  const state = workshopState(projects.get(projectId)!);
  steps.push({
    label,
    project: label.startsWith("fashion") ? "fashion" : "jewelry",
    result,
    state: state
      ? {
          generation: state.attempt.generation ?? 1,
          revision: state.attempt.engineRevision ?? null,
          title: state.attempt.title,
          classification: state.attempt.classification,
          accepted: state.attempt.accepted,
          stage: state.attempt.stage,
          checks: state.attempt.checks.map((check) => ({ id: check.id, status: check.status, blocks: check.blocks, detail: check.detail })),
          flaws: state.attempt.flaws.map((flaw) => ({ title: flaw.title, evidence: flaw.evidence })),
          remedies: state.attempt.remedies.map((remedy) => ({ id: remedy.id, target: remedy.target, accepted: remedy.accepted, why: remedy.why, change: remedy.change })),
          quantities: state.attempt.quantities,
          next: state.next,
          history: state.history,
          engineFinding: state.engineFinding,
          earlier: state.earlier.map((design) => ({ title: design.title, classification: design.classification, accepted: design.accepted })),
        }
      : null,
  });
  console.log(label, JSON.stringify(result));
}

/* ---- the engine revision, measured on identical parameters ---- */
const rev1 = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 1, curveTakeUp: false });
const rev2 = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 2, curveTakeUp: false });
const revision = {
  finding: ENGINE_FINDINGS["f-edge-finish"],
  before: {
    revision: 1,
    edgeFinish: rev1.checks.find((check) => check.id === "f2-edge-finish"),
    tapePlannedM: rev1.quantities.find((quantity) => quantity.id === "q2-tape")?.value,
  },
  after: {
    revision: 2,
    edgeFinish: rev2.checks.find((check) => check.id === "f2-edge-finish"),
    tapePlannedM: rev2.quantities.find((quantity) => quantity.id === "q2-tape")?.value,
  },
  curvePlan: planFinishes(
    [
      { id: "probe-arc", name: "Probe armhole", lengthMm: 231.8, radiusMm: 125, finish: "binding" },
      { id: "probe-straight", name: "Probe straight edge", lengthMm: 400, radiusMm: null, finish: "binding" },
    ],
    { revision: 2, curveTakeUp: true },
  ),
};

/* ---- independent geometry checks, done here rather than stated ---- */
const geometry = {
  arc200x50: circleArc(200, 50),
  arc200x0: circleArc(200, 0),
  ellipse14x10: ellipsePerimeter(7, 5),
};

step("jewelry-mk1-attempt", jewelry.id);
step("jewelry-mk1-correction", jewelry.id);
step("fashion-mk1-attempt", fashion.id);
step("fashion-mk1-correction", fashion.id);
step("fashion-mk1-retention", fashion.id);
step("fashion-mk2-attempt", fashion.id);
step("fashion-mk2-improvement", fashion.id);
step("fashion-mk2-correction", fashion.id);
step("fashion-mk2-retention", fashion.id);
step("jewelry-mk2-attempt", jewelry.id);
step("jewelry-mk2-correction", jewelry.id);
step("jewelry-mk2-retention", jewelry.id);

const report = {
  ranAt: new Date().toISOString(),
  lessonsTaught: lessonsTaught(),
  projects: { fashion: fashion.id, jewelry: jewelry.id },
  revision,
  geometry,
  steps,
  finalItems: {
    fashion: projects.get(fashion.id)?.items.map((item) => ({ kind: item.kind, title: item.title, text: item.text })),
    jewelry: projects.get(jewelry.id)?.items.map((item) => ({ kind: item.kind, title: item.title, text: item.text })),
  },
  history: {
    fashion: workshopHistory(projects.get(fashion.id)!),
    jewelry: workshopHistory(projects.get(jewelry.id)!),
  },
  checkpoints: {
    fashion: projects.get(fashion.id)?.checkpoint ?? null,
    jewelry: projects.get(jewelry.id)?.checkpoint ?? null,
  },
};

const target = resolve("docs/missions/h1-33/evidence/design.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`);
console.log(`wrote ${target}`);
