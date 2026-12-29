/**
 * H1.32 — headless design workshop run.
 *
 * Runs the real store and the real design engines in Node (localStorage
 * shimmed, no browser, no network, no model) and writes every number the
 * two designs produce to docs/missions/h1-32/evidence/design.json.
 *
 * This is the reproducible calculation record: the same code the panel
 * calls, with the checks, the flaws, the remedy evaluation and the
 * classification of each pass.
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
const { runWorkshopStep, workshopState, lessonsTaught } = await import("../../src/core/projects/workshop/Workshop");

const projects = ProjectStore.getInstance();
const fashion = projects.list().find((project) => project.name === "Fashion");
const jewelry = projects.list().find((project) => project.name === "Jewelry");
if (!fashion || !jewelry) {
  throw new Error("the seeded Fashion and Jewelry projects were not found");
}

const steps: Array<{ project: string; result: unknown; state: unknown }> = [];

function step(projectId: string, label: string) {
  const result = runWorkshopStep(projectId);
  const state = workshopState(projects.get(projectId)!);
  steps.push({
    project: label,
    result,
    state: state
      ? {
          domain: state.domain,
          stage: state.attempt.stage,
          classification: state.attempt.classification,
          accepted: state.attempt.accepted,
          checks: state.attempt.checks.map((check) => ({ id: check.id, status: check.status, detail: check.detail })),
          flaws: state.attempt.flaws.map((flaw) => flaw.title),
          remedies: state.attempt.remedies.map((remedy) => ({ id: remedy.id, target: remedy.target, accepted: remedy.accepted, why: remedy.why })),
          next: state.next,
          quantities: state.attempt.quantities,
          title: state.attempt.title,
        }
      : null,
  });
  console.log(label, JSON.stringify(result));
}

step(jewelry.id, "jewelry attempt");
step(jewelry.id, "jewelry correction");
step(fashion.id, "fashion attempt");
step(fashion.id, "fashion correction");
step(fashion.id, "fashion retention");

const report = {
  ranAt: new Date().toISOString(),
  lessonsTaught: lessonsTaught(),
  projects: { fashion: fashion.id, jewelry: jewelry.id },
  steps,
  finalItems: {
    fashion: projects.get(fashion.id)?.items.map((item) => ({ kind: item.kind, title: item.title, text: item.text })),
    jewelry: projects.get(jewelry.id)?.items.map((item) => ({ kind: item.kind, title: item.title, text: item.text })),
  },
  checkpoints: {
    fashion: projects.get(fashion.id)?.checkpoint ?? null,
    jewelry: projects.get(jewelry.id)?.checkpoint ?? null,
  },
};

const target = resolve("docs/missions/h1-32/evidence/design.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(report, null, 2)}\n`);
console.log(`wrote ${target}`);
