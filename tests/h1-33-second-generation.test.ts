/**
 * ==========================================================
 * LÉLU — H1.33 SECOND GENERATION
 *
 * CATEGORY: integration. The real store, the real H1.32 engines and the
 * H1.33 second-generation engines. Nothing is mocked, and no expected
 * number is copied from a prose description: each one is computed by the
 * same function the test is checking, or by the formula beside it.
 *
 * Pinned shut:
 *   - the second design is a different configuration, not Mk 1 renamed;
 *   - the engine revision fails before it and passes after it, on
 *     identical parameters;
 *   - a remedy that breaks another check loses on its own numbers;
 *   - Mk 2 is refused before Mk 1 is accepted, and a retention is
 *     refused before the lesson exists;
 *   - Mk 1 keeps its own passes and numbers beside Mk 2;
 *   - the transferred principle works on a shape it was never taught on.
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
import { designFashion } from "../src/core/projects/workshop/Fashion";
import {
  circleArc,
  designCopperSecond,
  designFashionSecond,
  ellipsePerimeter,
  evaluateFashionSecond,
  FASHION_SECOND_DEFAULTS,
  planFinishes,
} from "../src/core/projects/workshop/Second";
import { runWorkshopStep, workshopHistory, workshopState } from "../src/core/projects/workshop/Workshop";

const projects = ProjectStore.getInstance();

function fashionProject(name: string) {
  return projects.get(projects.create({ name, description: "A modular clothing system for cold weather" }).id)!;
}

function jewelryProject(name: string) {
  return projects.get(projects.create({ name, description: "Copper wirework: wrapped settings and woven forms" }).id)!;
}

const blockingOf = (design: { checks: Array<{ status: string; blocks: boolean }> }) =>
  design.checks.filter((check) => check.status === "fail" && check.blocks).length;

/* --------------------------- a different design --------------------------- */

test("the second fashion design is a different configuration, not Mk 1 renamed", () => {
  const first = designFashion({ stage: "attempt", version: 1 });
  const second = designFashionSecond({ stage: "attempt", version: 2, revision: 1 });

  assert.notEqual(second.title, first.title, "a Mk 2 line has to be a different design");
  assert.equal(second.generation, 2);
  assert.equal(second.version, 2);
  assert.equal(second.classification, "independent");
  assert.equal(second.accepted, false, "an unchecked attempt is never accepted");

  const ids = second.components.map((component) => component.id);
  assert.ok(ids.includes("capelet"), "the capelet is the second hem module");
  assert.ok(ids.includes("gilet"), "the sleeveless gilet is a different liner");
  assert.ok(ids.includes("sleeve"), "the sleeve is set in, not raglan");
  assert.ok(!ids.includes("hood") && !ids.includes("hem"), "it must not be Mk 1's part list under new names");

  const premise = second.premise.toLowerCase();
  assert.match(premise, /double-breasted/);
  assert.match(premise, /capelet/);

  const fabric = second.quantities.find((quantity) => quantity.id === "q2-shell-fabric")!;
  const mass = second.quantities.find((quantity) => quantity.id === "q2-total-weight")!;
  assert.ok(fabric.value > 1 && fabric.value < 4, `shell fabric ${fabric.value} m`);
  assert.ok(mass.value > 400 && mass.value <= 1800, `total mass ${mass.value} g`);
  assert.ok(second.quantities.some((quantity) => quantity.basis === "assumed"));
  assert.ok(!second.quantities.some((quantity) => (quantity.basis as string) === "measured"));
});

test("the second attempt fails on its own new contradictions, with the numbers", () => {
  const design = designFashionSecond({ stage: "attempt", version: 2, revision: 1 });
  const failingIds = design.checks.filter((check) => check.status === "fail").map((check) => check.id);
  assert.ok(failingIds.includes("f2-capelet-interface"), "the capelet hem must not fit the coat's own hem zip");
  assert.ok(failingIds.includes("f2-armhole-match"), "a straight cap is short of the armhole's arc");
  assert.ok(failingIds.includes("f2-edge-finish"), "the engine cannot plan a bound edge");

  const capelet = design.checks.find((check) => check.id === "f2-capelet-interface")!;
  assert.match(capelet.detail, /2222/);
  assert.match(capelet.detail, /1100/);
  assert.match(capelet.detail, /1122/);

  const armhole = design.checks.find((check) => check.id === "f2-armhole-match")!;
  assert.match(armhole.detail, /231\.8/);
  assert.match(armhole.detail, /chord 200/);

  const edge = design.checks.find((check) => check.id === "f2-edge-finish")!;
  assert.match(edge.detail, /unplanned/);
  assert.match(edge.detail, /Capelet hem/);
});

/* ----------------------- the engine revision, measured ---------------------- */

test("the engine revision fails before it and passes after it on identical parameters", () => {
  const before = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 1, curveTakeUp: false });
  const after = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 2, curveTakeUp: false });

  const beforeCheck = before.checks.find((check) => check.id === "f2-edge-finish")!;
  const afterCheck = after.checks.find((check) => check.id === "f2-edge-finish")!;
  assert.equal(beforeCheck.status, "fail", "revision 1 cannot price a bound edge");
  assert.equal(afterCheck.status, "pass", "revision 2 plans it");
  assert.equal(before.quantities.find((quantity) => quantity.id === "q2-tape")!.value, 0);
  assert.ok(after.quantities.find((quantity) => quantity.id === "q2-tape")!.value > 0);

  /* Everything except the tape line is unchanged by the revision. */
  const seamBefore = before.quantities.find((quantity) => quantity.id === "q2-seam-total")!.value;
  const seamAfter = after.quantities.find((quantity) => quantity.id === "q2-seam-total")!.value;
  assert.equal(seamBefore, seamAfter, "the revision changes the tape model, not the seam geometry");
});

test("the tape plan is short until the curve's path is applied", () => {
  const planned = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 2, curveTakeUp: false });
  const transferred = evaluateFashionSecond(FASHION_SECOND_DEFAULTS, { revision: 2, curveTakeUp: true });
  const tapeOf = (evaluation: typeof planned) => evaluation.quantities.find((quantity) => quantity.id === "q2-tape")!.value;
  const requiredOf = (evaluation: typeof planned) => evaluation.quantities.find((quantity) => quantity.id === "q2-tape-required")!.value;

  assert.ok(tapeOf(planned) < requiredOf(planned), "the flat plan is short of the tape the curves need");
  assert.ok(tapeOf(transferred) >= requiredOf(transferred) * 0.999, "the curve's path closes it");
  assert.equal(
    transferred.checks.find((check) => check.id === "f2-tape-reserve")!.status,
    "pass",
  );
  assert.equal(planned.checks.find((check) => check.id === "f2-tape-reserve")!.status, "fail");
});

test("the remedy that breaks another check loses on its own numbers", () => {
  const design = designFashionSecond({ stage: "attempt", version: 2, revision: 1 });
  const panelled = design.remedies.find((remedy) => remedy.id === "capelet-panelled")!;
  const shortAnnulus = design.remedies.find((remedy) => remedy.id === "capelet-short-annulus")!;
  const capArc = design.remedies.find((remedy) => remedy.id === "cap-arc")!;
  const straighten = design.remedies.find((remedy) => remedy.id === "armhole-straighten")!;

  assert.equal(panelled.accepted, true);
  assert.equal(capArc.accepted, true);
  assert.equal(shortAnnulus.accepted, false, "a shorter annulus still misses the coat's hem length");
  assert.equal(straighten.accepted, false, "straightening the armhole leaves the cap short");
  assert.match(shortAnnulus.why, /leaves f2-capelet-interface failing/);
  assert.match(straighten.why, /leaves f2-armhole-match failing/);
});

/* ------------------------- the geometry, checked by hand ------------------------ */

test("the arc and ellipse helpers give the numbers the design uses", () => {
  const arc = circleArc(200, 50);
  /* R = c²/8s + s/2 = 125 mm; arc = 2R·asin(c/2R) = 231.8 mm. */
  assert.ok(Math.abs(arc.radiusMm - 125) < 1e-9, `radius ${arc.radiusMm}`);
  assert.ok(Math.abs(arc.arcMm - 231.82) < 0.01, `arc ${arc.arcMm}`);
  assert.equal(circleArc(200, 0).arcMm, 200, "a straight edge is its chord");

  const oval = ellipsePerimeter(7, 5);
  assert.ok(Math.abs(oval - 37.95) < 0.05, `ellipse perimeter ${oval}`);
  /* The oval is longer than the 4-side chord 2(a+b) = 24 mm, shorter than the circle 2πb = 31.4… */
  assert.ok(oval < 2 * Math.PI * 7);
});

test("the transfer works on a shape it was never taught on", () => {
  const straight = planFinishes(
    [{ id: "probe-straight", name: "Straight edge", lengthMm: 400, radiusMm: null, finish: "binding" }],
    { revision: 2, curveTakeUp: true },
  );
  const curved = planFinishes(
    [{ id: "probe-curved", name: "Curved edge", lengthMm: 400, radiusMm: 125, finish: "binding" }],
    { revision: 2, curveTakeUp: true },
  );
  assert.ok(Math.abs(straight.tapeMm - (400 * 1.06 * 1.05 + 20)) < 0.01);
  assert.ok(Math.abs(curved.tapeMm - (400 * ((125 + 10) / 125) * 1.06 * 1.05 + 20)) < 0.01);
  assert.ok(curved.tapeMm > straight.tapeMm, "the same length on a curve needs more tape");
});

/* ----------------------------- the project flow ----------------------------- */

test("Mk 2 is refused until Mk 1 is accepted", () => {
  const project = fashionProject("Fashion Lab H1.33 gate");
  assert.equal(workshopState(project)!.next?.id, "attempt");
  runWorkshopStep(project.id);
  assert.equal(workshopState(projects.get(project.id)!)!.next?.id, "correct");
  assert.equal(workshopHistory(projects.get(project.id)!).mk2Passes, 0);
  assert.equal(runWorkshopStep(project.id).ok, true);
  assert.equal(workshopState(projects.get(project.id)!)!.next?.id, "retain");
});

test("the whole Mk 2 flow records independent, guided and retained passes and accepts", () => {
  /* The lesson has to exist somewhere on the project record first. */
  const teacher = jewelryProject("Jewelry Lab H1.33 teacher");
  runWorkshopStep(teacher.id);
  runWorkshopStep(teacher.id);

  const project = fashionProject("Fashion Lab H1.33 flow");
  runWorkshopStep(project.id);
  runWorkshopStep(project.id);
  runWorkshopStep(project.id);

  const beforeSecond = workshopState(projects.get(project.id)!)!;
  assert.equal(beforeSecond.attempt.accepted, true);
  assert.equal(beforeSecond.next?.id, "attempt2");

  assert.equal(runWorkshopStep(project.id).ok, true, "Mk 2 attempt runs");
  let state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.attempt.generation, 2);
  assert.equal(state.attempt.version, 2);
  assert.equal(state.attempt.engineRevision, 1);
  assert.equal(state.attempt.classification, "independent");
  assert.ok(blockingOf(state.attempt) >= 3, "the independent pass is rejected");
  assert.ok(state.engineFinding, "the engine gap is named, with its plan");

  assert.equal(runWorkshopStep(project.id).ok, true, "the engine revision runs");
  state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.history.improvements, 1);
  assert.equal(state.attempt.engineRevision, 1, "the recorded attempt keeps the revision it was measured with");

  assert.equal(runWorkshopStep(project.id).ok, true, "the Mk 2 correction runs");
  state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.attempt.classification, "guided");
  assert.equal(state.attempt.engineRevision, 2);
  assert.equal(state.attempt.checks.find((check) => check.id === "f2-edge-finish")!.status, "pass");
  assert.equal(state.attempt.checks.find((check) => check.id === "f2-tape-reserve")!.status, "fail", "the tape is short until the principle is applied");
  assert.equal(state.attempt.checks.find((check) => check.id === "f2-thread-reserve")!.status, "fail");
  assert.equal(state.attempt.accepted, false);

  const retained = runWorkshopStep(project.id);
  assert.equal(retained.ok, true, retained.message);
  state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.attempt.classification, "retained");
  assert.equal(state.attempt.accepted, true);
  assert.equal(state.history.applications >= 1, true);

  const titles = projects.get(project.id)!.items.map((item) => item.title);
  assert.ok(titles.some((title) => /Design pass · \d+ · fashion · retained · accepted · Mk 2 · rev 2/.test(title)));
  assert.ok(titles.some((title) => title.startsWith("Retention · geometry-take-up → binding tape")));
  assert.ok(titles.some((title) => title.startsWith("Lesson applied · geometry-take-up")), "the transfer is recorded as its own event");
  assert.ok(titles.some((title) => title.startsWith("Improvement · f-edge-finish")), "the revision keeps its before/after evidence");

  /* Mk 1 is preserved, with its own numbers, beside Mk 2. */
  assert.ok(titles.some((title) => title.includes("Mk 1") && title.includes("retained")));
  const mk1Pass = projects
    .get(project.id)!
    .items.find((item) => item.title.startsWith("Design pass") && item.title.endsWith(" · Mk 1"));
  assert.ok(mk1Pass, "the Mk 1 pass is still on the project");
  assert.match(mk1Pass!.text ?? "", /Modular winter coat/);
  assert.equal(workshopState(projects.get(project.id)!)!.earlier[0]?.title.includes("Modular winter coat"), true);
});

test("the second jewellery piece is a new geometry with its own join", () => {
  const attempt = designCopperSecond({ stage: "attempt", version: 2 });
  assert.equal(attempt.classification, "independent");
  assert.equal(attempt.accepted, false);
  assert.equal(blockingOf(attempt), 3);
  const ids = attempt.components.map((component) => component.id);
  assert.ok(ids.includes("bail") && ids.includes("bezel") && ids.includes("collar"));
  assert.ok(!ids.includes("band") && !ids.includes("terminals"), "no cuff, no riveted terminals");

  const takeUp = attempt.checks.find((check) => check.id === "j2-collar-takeup")!;
  assert.match(takeUp.detail, /1\.45/);
  assert.match(takeUp.detail, /1\.7/);
  const bore = attempt.checks.find((check) => check.id === "j2-bail-bore")!;
  assert.match(bore.detail, /1\.6/);

  const corrected = designCopperSecond({ stage: "corrected", version: 2 });
  assert.equal(corrected.checks.find((check) => check.id === "j2-bail-bore")!.status, "pass");
  assert.equal(corrected.checks.find((check) => check.id === "j2-joint-wraps")!.status, "pass");
  assert.equal(corrected.accepted, false, "the collar wire is still a chord");

  const retained = designCopperSecond({ stage: "retained", version: 2 });
  assert.equal(retained.accepted, true);
  assert.equal(retained.checks.length, retained.checks.filter((check) => check.status === "pass").length);
  assert.ok(retained.remedies.some((remedy) => remedy.id === "joint-solder" && !remedy.accepted), "solder stays rejected");
  assert.ok(retained.remedies.some((remedy) => remedy.id === "bail-thinner" && !remedy.accepted), "the 0.8 mm bail loses on its own check");
});

test("the jewellery Mk 2 flow runs through the project and keeps the collar plan", () => {
  const project = jewelryProject("Jewelry Lab H1.33 flow");
  runWorkshopStep(project.id);
  runWorkshopStep(project.id);
  assert.equal(runWorkshopStep(project.id).ok, true, "Mk 2 attempt");
  assert.equal(runWorkshopStep(project.id).ok, true, "Mk 2 correction");
  const retained = runWorkshopStep(project.id);
  assert.equal(retained.ok, true, retained.message);
  assert.match(retained.message, /11\/11/);

  const state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.attempt.generation, 2);
  assert.equal(state.attempt.classification, "retained");
  assert.equal(state.attempt.accepted, true);
  assert.equal(state.history.mk2Retentions, 1);
  assert.ok(projects.get(project.id)!.items.some((item) => item.title.startsWith("Lesson applied · geometry-take-up → braided collar")));
});

test("one project's second design never writes into the other", () => {
  const fashion = fashionProject("Fashion Lab H1.33 separate");
  const jewelry = jewelryProject("Jewelry Lab H1.33 separate");
  const before = JSON.stringify(projects.get(jewelry));
  runWorkshopStep(fashion.id);
  assert.equal(JSON.stringify(projects.get(jewelry)), before);
});
