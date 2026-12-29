/**
 * ==========================================================
 * LÉLU — H1.34 VISUAL WORKSHOP
 *
 * CATEGORY: integration. The real store, the real engines, the real
 * renderer. Nothing is mocked.
 *
 * Pinned shut:
 *   - a drawing is vector geometry with its numbers attached, not a
 *     description or a placeholder;
 *   - every view and colourway is a different picture;
 *   - passing checks do not make a design visually complete;
 *   - drawings are stored on the project and survive a re-read;
 *   - a revision is drawn beside the original and never replaces it.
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
import { designCopperSecond, designFashionSecond } from "../src/core/projects/workshop/Second";
import { passKey, runWorkshopStep, workshopState, workshopVisuals } from "../src/core/projects/workshop/Workshop";
import { renderDesign, visualPlan, visualRevision } from "../src/core/projects/workshop/Visual";

const projects = ProjectStore.getInstance();

function fashionProject(name: string) {
  return projects.get(projects.create({ name, description: "A modular clothing system for cold weather" }).id)!;
}

function jewelryProject(name: string) {
  return projects.get(projects.create({ name, description: "Copper wirework: wrapped settings and woven forms" }).id)!;
}

/**
 * The take-up lesson has to exist somewhere before a fashion seam plan may use it.
 *
 * The teacher's name must not carry the word "fashion": a project's domain is
 * read from its own text, and a name is text.
 */
let teacherId: string | null = null;
function teachTakeUp(): void {
  if (teacherId) return;
  const teacher = jewelryProject("Jewelry Lab H1.34 teacher");
  runWorkshopStep(teacher.id);
  runWorkshopStep(teacher.id);
  teacherId = teacher.id;
}

/** Drive a project to its accepted Mk 2 design, using only the workshop's own steps. */
function acceptedFashion(name: string): string {
  teachTakeUp();
  const project = fashionProject(name);
  for (let step = 0; step < 7; step += 1) {
    const result = runWorkshopStep(project.id);
    assert.equal(result.ok, true, result.message);
  }
  const state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.attempt.accepted, true, "the fixture design must be accepted before it can be drawn");
  return project.id;
}

function acceptedJewelry(name: string): string {
  const project = jewelryProject(name);
  for (let step = 0; step < 5; step += 1) {
    const result = runWorkshopStep(project.id);
    assert.equal(result.ok, true, result.message);
  }
  const state = workshopState(projects.get(project.id)!)!;
  assert.equal(state.attempt.accepted, true);
  return project.id;
}

/* --------------------------- real drawings --------------------------- */

test("a design is drawn as vector geometry with the numbers it was drawn from", () => {
  const design = designFashionSecond({ stage: "retained", version: 2, revision: 2 });
  const renders = renderDesign(design);

  assert.equal(renders.length, 7, "front, back, side, two flats, detail and configurations");
  const labels = renders.map((render) => render.viewLabel);
  for (const expected of ["Front", "Back", "Side", "Front flat", "Back flat", "Capelet detail", "Configurations"]) {
    assert.ok(labels.includes(expected), `${expected} is missing`);
  }

  for (const render of renders) {
    assert.match(render.svg, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    assert.match(render.svg, /viewBox="0 0 420 560"/);
    assert.match(render.svg, /<path/, `${render.viewLabel} has no path geometry`);
    assert.match(render.svg, /<text/, `${render.viewLabel} carries no labels`);
    assert.ok(render.svg.length > 1_600, `${render.viewLabel} svg is only ${render.svg.length} chars`);
    assert.ok(render.geometry.length >= 5);
    assert.match(render.hash, /^[0-9a-f]{8}$/);
  }

  const halfBust = design.quantities.find((quantity) => quantity.id === "q2-half-bust")!;
  const front = renders.find((render) => render.viewLabel === "Front flat")!;
  const geometryHalfBust = front.geometry.find((entry) => entry.id === "q2-half-bust")!;
  assert.equal(geometryHalfBust.value, halfBust.value, "the drawing uses the design's own half bust");
  assert.equal(geometryHalfBust.source, "quantity q2-half-bust");
  assert.match(front.svg, new RegExp(`${Math.round(halfBust.value)} mm`), "the dimension on the flat is the record's number");
});

test("each view is a different picture, and a colourway changes the drawing", () => {
  const design = designCopperSecond({ stage: "retained", version: 2 });
  const renders = renderDesign(design);
  assert.equal(renders.length, 5);
  const hashes = new Set(renders.map((render) => render.hash));
  assert.equal(hashes.size, renders.length, "two views sharing a hash would be the same drawing");

  const midnight = renderDesign(designFashionSecond({ stage: "retained", version: 2, revision: 2 }), { variant: "midnight" });
  const moss = renderDesign(designFashionSecond({ stage: "retained", version: 2, revision: 2 }), { variant: "moss" });
  assert.notEqual(midnight[0]!.svg, moss[0]!.svg, "a colourway has to change the drawing, not the caption");
  assert.match(midnight[0]!.svg, /#1f2a44/);
  assert.match(moss[0]!.svg, /#33452f/);

  const gilet = renderDesign(designFashionSecond({ stage: "retained", version: 2, revision: 2 }), { configuration: "gilet-alone" });
  const alternate = gilet.find((render) => render.view === "alternate")!;
  assert.match(alternate.svg, /Gilet alone/);
});

test("Mk 1 and Mk 2 are drawn from their own numbers, not from one shared shape", () => {
  const first = designFashion({ stage: "retained", version: 1 });
  const second = designFashionSecond({ stage: "retained", version: 2, revision: 2 });
  const a = renderDesign(first).find((render) => render.viewLabel === "Front flat")!;
  const b = renderDesign(second).find((render) => render.viewLabel === "Front flat")!;
  assert.notEqual(a.svg, b.svg);
  assert.match(a.svg, /Modular winter coat|Storm coat/, "the drawing names the design it belongs to");
  assert.match(b.svg, /Storm coat/);
});

/* --------------------------- the project flow --------------------------- */

test("passing checks do not make a design visually complete", () => {
  const id = acceptedFashion("Fashion Lab H1.34 gate");
  const state = workshopState(projects.get(id)!)!;
  assert.equal(state.attempt.accepted, true);
  assert.equal(state.visuals.length, 0, "accepted by maths, with nothing drawn");
  assert.equal(state.visuallyComplete, false);
  assert.equal(state.next?.id, "render");
});

test("rendering records every view on the project, tied to that pass", () => {
  const id = acceptedFashion("Fashion Lab H1.34 render");
  const before = workshopState(projects.get(id)!)!;
  const key = passKey(before.attempt);
  const result = runWorkshopStep(id);
  assert.equal(result.ok, true, result.message);

  const project = projects.get(id)!;
  const stored = workshopVisuals(project, key);
  assert.equal(stored.length, visualPlan(before.attempt).views.length);
  assert.ok(project.items.filter((item) => item.kind === "render").every((item) => (item.ref ?? "").startsWith("<svg")));

  /* A re-read is what a reload does: the store reads its own bytes back. */
  const reloaded = projects.get(id)!;
  const again = workshopVisuals(reloaded, key);
  assert.equal(again.length, stored.length, "drawings survive a reload");
  assert.deepEqual(again.map((entry) => entry.svg), stored.map((entry) => entry.svg));

  const state = workshopState(reloaded)!;
  assert.equal(state.visuallyComplete, false, "the drawings raise a revision that is still open");
  assert.equal(state.next?.id, "visualise");
  assert.ok(state.revision, "the render inspection produced a proposal with numbers");
  assert.match(state.revision!.evidence, /\d/);
});

test("a visual revision is drawn beside the original and never replaces it", () => {
  const id = acceptedFashion("Fashion Lab H1.34 revision");
  runWorkshopStep(id);
  const beforeRun = projects.get(id)!;
  const originals = workshopVisuals(beforeRun);
  const originalBytes = originals.map((entry) => entry.svg);
  const revision = workshopState(beforeRun)!.revision!;

  const result = runWorkshopStep(id);
  assert.equal(result.ok, true, result.message);
  assert.match(result.message, /Visual revision recorded/);

  const after = projects.get(id)!;
  const all = workshopVisuals(after);
  assert.equal(all.length > originals.length, true, "the revision adds drawings; it does not overwrite them");
  for (const entry of originals) {
    const still = after.items.find((item) => item.id === entry.itemId);
    assert.ok(still, "an original drawing was removed");
    assert.equal(still!.ref, entry.svg, "an original drawing was changed");
  }
  assert.deepEqual(originalBytes, originals.map((entry) => entry.svg));

  const revised = all.filter((entry) => entry.revision === revision.id);
  assert.ok(revised.length >= 2, "the revised views are recorded");
  assert.match(revised[0]!.note, /Revision:/);

  /* The revision is a different drawing, not the same picture with a new caption. */
  const originalFront = originals.find((entry) => entry.viewLabel === "Front")!;
  const revisedFront = revised.find((entry) => entry.viewLabel === "Front")!;
  assert.notEqual(revisedFront.svg, originalFront.svg, "the revised front view must be drawn again");
  const originalFlat = originals.find((entry) => entry.viewLabel === "Front flat")!;
  const revisedFlat = revised.find((entry) => entry.viewLabel === "Front flat")!;
  assert.match(revisedFlat.svg, /1140 mm/, "the flat carries the revised capelet hem");
  assert.match(originalFlat.svg, /1100 mm/, "the original carries the recorded hem");
  assert.notEqual(revisedFlat.svg, originalFlat.svg);

  const note = after.items.find((item) => item.title.startsWith("Visual revision ·"));
  assert.ok(note, "the revision keeps its own record");
  assert.match(note!.text ?? "", /Observation:/);
  assert.match(note!.text ?? "", /Evidence:/);
  assert.match(note!.text ?? "", /Ownership: .*guided/);

  const state = workshopState(after)!;
  assert.equal(state.revisionRecorded, true);
  assert.equal(state.visuallyComplete, true);
  assert.equal(state.next, null);
});

test("the jewellery drawings show the bail bore and the bezel binds, and the revision adds binds", () => {
  const id = acceptedJewelry("Jewelry Lab H1.34 render");
  const design = workshopState(projects.get(id)!)!.attempt;
  const renders = renderDesign(design);
  const front = renders.find((render) => render.viewLabel === "Front")!;
  const bore = design.quantities.find((quantity) => quantity.id === "q2-bail-bore")!;
  assert.match(front.svg, new RegExp(`bore ${bore.value} mm`));

  const proposal = visualRevision(design)!;
  assert.equal(proposal.id, "v-bezel-binds");
  assert.match(proposal.evidence, /37\.9\d mm/);
  assert.match(proposal.change, /4 → 6|4 → 6 binds/);

  assert.equal(runWorkshopStep(id).ok, true, "render");
  assert.equal(runWorkshopStep(id).ok, true, "visualise");
  const state = workshopState(projects.get(id)!)!;
  assert.equal(state.visuallyComplete, true);
  const revised = workshopVisuals(projects.get(id)!).filter((entry) => entry.revision);
  assert.ok(revised.length >= 2);
  const detail = revised.find((entry) => entry.view === "detail")!;
  assert.match(detail.svg, /6 binds/, "the revised bezel is drawn with six binds");
  const originalDetail = workshopVisuals(projects.get(id)!).find((entry) => entry.view === "detail" && !entry.revision)!;
  assert.match(originalDetail.svg, /4 binds/);
  assert.notEqual(detail.svg, originalDetail.svg);
});
