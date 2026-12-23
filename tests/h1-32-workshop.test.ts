/**
 * ==========================================================
 * LÉLU — H1.32 DESIGN WORKSHOP
 *
 * CATEGORY: integration. The real ProjectStore against a shimmed
 * localStorage and the real design engines. No design is mocked.
 *
 * Pinned shut:
 *   - an independent attempt is recorded, rejected by its own numbers,
 *     and never presented as accepted;
 *   - the reported failures are computed contradictions in the design,
 *     not scripted strings;
 *   - a correction is recorded as guided, cites the lesson, and keeps
 *     the remedies that lost;
 *   - the retention pass refuses to run before the lesson exists, and
 *     applies the same principle to a different design once it does;
 *   - projects keep separate histories and designs, and a project with
 *     no atelier gets no workshop.
 * ==========================================================
 */

import assert from "node:assert/strict";
import test from "node:test";

if (typeof globalThis.window === "undefined") {
  (globalThis as Record<string, unknown>).window = globalThis;
}
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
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
}

import ProjectStore from "../src/core/projects/ProjectStore";
import { designCopper } from "../src/core/projects/workshop/Copper";
import { designFashion } from "../src/core/projects/workshop/Fashion";
import { lessonsTaught, runWorkshopStep, temperatureTarget, workshopHistory, workshopState } from "../src/core/projects/workshop/Workshop";

const projects = ProjectStore.getInstance();

function fashionProject(name: string) {
  const project = projects.create({ name, description: "A modular clothing system for cold weather" });
  return projects.get(project.id)!;
}

function jewelryProject(name: string) {
  const project = projects.create({ name, description: "Copper wirework: a woven cuff with a wrapped stone" });
  return projects.get(project.id)!;
}

/* --------------------------- independent attempt --------------------------- */

test("the fashion attempt is independent, computed, and rejected by its own checks", () => {
  const project = fashionProject("Fashion Lab attempt");
  const design = designFashion({ stage: "attempt", version: 1 });

  assert.equal(design.classification, "independent");
  assert.equal(design.accepted, false, "an unchecked attempt may not be accepted");
  const blocking = design.checks.filter((check) => check.status === "fail" && check.blocks);
  assert.equal(blocking.length, 3, `expected the hood, liner and hem contradictions, got ${blocking.map((check) => check.id).join(", ")}`);
  assert.ok(blocking.some((check) => check.id === "f-hood-neckline"), "the hood neckline must fail against the collar stand");
  assert.ok(blocking.some((check) => check.id === "f-liner-clearance"));
  assert.ok(blocking.some((check) => check.id === "f-skirt-layering"));

  const fabric = design.quantities.find((quantity) => quantity.id === "q-shell-fabric")!;
  const mass = design.quantities.find((quantity) => quantity.id === "q-total-weight")!;
  assert.ok(fabric.value > 1, "a coat uses more than one metre of shell fabric");
  assert.ok(mass.value > 500 && mass.value < 1800, `total mass ${mass.value} g must be inside the design's own limit`);
  assert.equal(fabric.basis, "derived");
  assert.ok(design.quantities.some((quantity) => quantity.basis === "assumed"), "the inputs must be labelled as assumptions");
  assert.ok(!design.quantities.some((quantity) => (quantity.basis as string) === "measured"), "nothing here is measured");

  const stored = projects.get(project.id)!;
  assert.equal(stored.items.length, 0, "a pure design does not write project state by itself");
});

test("the fashion attempt's contradictions are numbers, not prose", () => {
  const design = designFashion({ stage: "attempt", version: 1 });
  const hood = design.checks.find((check) => check.id === "f-hood-neckline")!;
  assert.match(hood.detail, /660/);
  assert.match(hood.detail, /400/);
  const liner = design.checks.find((check) => check.id === "f-liner-clearance")!;
  assert.match(liner.detail, /1120/);
});

test("the remedies are evaluated by revalidating the whole design", () => {
  const design = designFashion({ stage: "attempt", version: 1 });
  const pleat = design.remedies.find((remedy) => remedy.id === "hood-pleat")!;
  const extend = design.remedies.find((remedy) => remedy.id === "hood-extend-stand")!;
  const recut = design.remedies.find((remedy) => remedy.id === "hood-recut")!;
  assert.equal(pleat.accepted, true);
  assert.equal(extend.accepted, false, "a 660 mm stand gaps off a 380 mm neck");
  assert.equal(recut.accepted, false, "two 200 mm hood halves cannot clear a 560 mm head");
  assert.match(extend.why, /gaps away from the neck/);
});

test("the copper attempt plans the weave as flat and is short by metres", () => {
  const design = designCopper({ stage: "attempt", version: 1 });
  assert.equal(design.classification, "independent");
  assert.equal(design.accepted, false);
  const blocking = design.checks.filter((check) => check.status === "fail" && check.blocks).map((check) => check.id);
  assert.deepEqual(blocking.sort(), ["j-rivet-wall", "j-stone-clearance", "j-wire-reserve"].sort());
  const reserve = design.checks.find((check) => check.id === "j-wire-reserve")!;
  assert.match(reserve.detail, /0\.67 m/);
  assert.match(reserve.detail, /6\.41 m/);
  const clearance = design.checks.find((check) => check.id === "j-stone-clearance")!;
  assert.match(clearance.detail, /12\.8/);
});

/* ------------------------- the lesson and correction ------------------------ */

test("a fresh project shows no accepted design before any pass is recorded", () => {
  const project = fashionProject("Fashion Lab gating");
  const state = workshopState(project)!;
  assert.equal(state.attempt.classification, "independent");
  assert.equal(state.attempt.accepted, false);
  assert.equal(state.history.passes, 0);
  assert.equal(state.next?.id, "attempt");
});

test("the fashion correction is guided, cites the lesson, and keeps the alternatives that lost", () => {
  const project = fashionProject("Fashion Lab guided");
  assert.equal(runWorkshopStep(project.id).ok, true, "the attempt runs");
  assert.equal(runWorkshopStep(project.id).ok, true, "the correction runs");

  const stored = projects.get(project.id)!;
  const titles = stored.items.map((item) => item.title);
  assert.ok(titles.some((title) => title.startsWith("Design pass · 1") && title.includes("not accepted")));
  assert.ok(titles.some((title) => title.startsWith("Design pass · 2") && title.includes("not accepted")), "the thread plan still fails after correction");
  assert.ok(titles.some((title) => title.startsWith("Lesson · edge-length-matching")), "the lesson is recorded with the correction");
  assert.ok(titles.some((title) => title.startsWith("Correction · ")), "each flaw keeps the remedy that cleared it");
  const correction = stored.items.find((item) => item.title.startsWith("Correction · "))!;
  assert.match(correction.text ?? "", /Rejected: /, "the alternatives stay on the record");

  const state = workshopState(stored)!;
  assert.equal(state.attempt.classification, "guided");
  assert.equal(state.history.corrections, 3, "one correction recorded per flaw, with its rejected alternatives");
  assert.equal(state.history.passes, 2);
  assert.equal(state.attempt.accepted, false);
  assert.equal(state.next?.id, "retain");
});

test("retention refuses before the take-up lesson has been taught anywhere", () => {
  const fashion = fashionProject("Fashion Lab retention gate");
  runWorkshopStep(fashion.id);
  runWorkshopStep(fashion.id);
  if (lessonsTaught().includes("geometry-take-up")) return; // earlier copper correction taught it
  const refused = runWorkshopStep(fashion.id);
  assert.equal(refused.ok, false);
  assert.match(refused.message, /has not been taught/i);
});

test("the copper correction is guided, accepted, and keeps its rejected remedies", () => {
  const project = jewelryProject("Jewelry Lab guided");
  assert.equal(runWorkshopStep(project.id).ok, true);
  const corrected = runWorkshopStep(project.id);
  assert.equal(corrected.ok, true);
  assert.match(corrected.message, /15\/15/);

  const design = designCopper({ stage: "corrected", version: 1 });
  assert.equal(design.classification, "guided");
  assert.equal(design.accepted, true);
  assert.equal(design.checks.filter((check) => check.status === "fail").length, 0);

  const band = design.quantities.find((quantity) => quantity.id === "q-weave-total")!;
  assert.ok(band.value > 7, `the weave plan must be metres, not centimetres: ${band.value}`);
  assert.ok(design.remedies.some((remedy) => remedy.id === "rivet-solder" && !remedy.accepted));
  assert.ok(design.remedies.some((remedy) => remedy.id === "weave-two-pass" && !remedy.accepted));
  assert.ok(lessonsTaught().includes("geometry-take-up"));
  assert.ok(lessonsTaught().includes("joint-wall"));
});

test("retention applies the take-up lesson to the thread plan and accepts the design", () => {
  const project = fashionProject("Fashion Lab retention");
  runWorkshopStep(project.id);
  runWorkshopStep(project.id);
  const retained = runWorkshopStep(project.id);
  assert.equal(retained.ok, true, retained.message);
  assert.match(retained.message, /thread/);

  const stored = projects.get(project.id)!;
  const state = workshopState(stored)!;
  assert.equal(state.attempt.classification, "retained");
  assert.equal(state.attempt.accepted, true, "every check passes after retention");
  assert.equal(state.history.retentions, 1);
  assert.ok(stored.items.some((item) => item.title.startsWith("Retention · geometry-take-up")));

  const thread = state.attempt.quantities.find((quantity) => quantity.id === "q-thread")!;
  const seams = state.attempt.quantities.find((quantity) => quantity.id === "q-seam-total")!;
  assert.ok(Math.abs(thread.value - (seams.value * 2 * 1.08 * 1.15) / 1000) < 0.05, "thread = seam × 2 threads × 1.08 take-up × 1.15 waste");
  /* H1.33 adds the next generation, so after acceptance the next action is a
     NEW design, not a re-run of the accepted one. */
  assert.equal(workshopState(projects.get(project.id)!)!.next?.id, "attempt2");
  assert.equal(workshopHistory(projects.get(project.id)!).mk2Passes, 0, "nothing of the next generation is recorded yet");
});

/* ----------------------------- continuity ----------------------------- */

test("a recorded cold target changes the next design instead of sitting beside it", () => {
  const project = fashionProject("Fashion Lab target");
  projects.addNote(project.id, "Cold target", "This system must work at -5 °C for a winter commute.");
  const target = temperatureTarget(projects.get(project.id)!);
  assert.equal(target.celsius, -5);
  const design = designFashion({ stage: "attempt", version: 1, temperatureC: target.celsius });
  const length = design.quantities.find((quantity) => quantity.id === "q-body-length")!;
  assert.equal(length.value, 1150, "a colder target lengthens the shell");
  const shell = design.quantities.find((quantity) => quantity.id === "q-shell-fabric")!;
  const warm = designFashion({ stage: "attempt", version: 1, temperatureC: 12 });
  assert.ok(shell.value > warm.quantities.find((quantity) => quantity.id === "q-shell-fabric")!.value);
});

test("the project checkpoint and tasks carry the design state to cognition", () => {
  const project = fashionProject("Fashion Lab checkpoint");
  runWorkshopStep(project.id);
  const stored = projects.get(project.id)!;
  assert.match(stored.objective ?? "", /Modular winter coat/);
  assert.ok((stored.actionableTasks ?? []).length > 0);
  assert.ok((stored.checkpoint?.nextAction ?? "").length > 0);
  assert.ok((stored.checkpoint?.blockers ?? []).length >= 3, "the open contradictions are visible as blockers");
  assert.match(projects.contextFor(project.id), /Design pass|Modular winter coat/);
});

/* ---------------------------- separation ---------------------------- */

test("one project's design never writes into another", () => {
  const fashion = fashionProject("Fashion Lab separate");
  const jewelry = jewelryProject("Jewelry Lab separate");
  const jewelryBefore = JSON.stringify(projects.get(jewelry.id));
  runWorkshopStep(fashion.id);
  assert.equal(JSON.stringify(projects.get(jewelry.id)), jewelryBefore);
  assert.equal(workshopHistory(projects.get(jewelry.id)!).passes, 0);
});

test("two projects of the same craft keep their own designs", () => {
  const a = fashionProject("Fashion Lab one");
  const b = fashionProject("Fashion Lab two");
  runWorkshopStep(a.id);
  assert.equal(workshopHistory(projects.get(a.id)!).passes, 1);
  assert.equal(workshopHistory(projects.get(b.id)!).passes, 0);
  assert.equal(projects.get(b.id)?.items.length, 0);
});

test("a project with no atelier gets no workshop and refuses to run one", () => {
  const ceramics = projects.create({ name: "Ceramics Lab", description: "Glazes and kiln schedules" });
  assert.equal(workshopState(projects.get(ceramics.id)!), null);
  const result = runWorkshopStep(ceramics.id);
  assert.equal(result.ok, false);
  assert.match(result.message, /no design workshop/i);
});
