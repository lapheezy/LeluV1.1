/**
 * ==========================================================
 * LÉLU — H1.29 PROJECT ATELIER
 *
 * CATEGORY: integration. The real ProjectStore against a shimmed
 * localStorage, the real atelier, no shim around either.
 *
 * What is pinned shut here:
 *
 *   Fashion and Jewelry used to be two names with an empty item
 *   list. The workspace could store a note and nothing else, so the
 *   only thing it could do with a creative project was ask the user
 *   what to do with it.
 *
 * These tests assert the opposite: a creative project knows its own
 * purpose, offers a concrete first move with no question mark in
 * sight, remembers a decision as project state, and advances to the
 * move that follows it — while never touching another project's
 * knowledge.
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
    setItem: (key: string, value: string) => { store[key] = value; },
    removeItem: (key: string) => { delete store[key]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; },
    get length() { return Object.keys(store).length; },
    key: (i: number) => Object.keys(store)[i] ?? null,
  };
}

import ProjectStore from "../src/core/projects/ProjectStore";
import {
  brief,
  detectDomain,
  ensureDirection,
  nextActionOf,
  recordDecision,
} from "../src/core/projects/ProjectAtelier";

const projects = ProjectStore.getInstance();

function fresh(name: string, patch: { description?: string; objective?: string } = {}) {
  const project = projects.create({ name, description: patch.description });
  if (patch.objective) projects.update(project.id, { objective: patch.objective });
  return projects.get(project.id)!;
}

/* ----------------------------- detection ----------------------------- */

test("Fashion is a fashion atelier and Jewelry is a jewelry atelier", () => {
  assert.equal(detectDomain(fresh("Fashion")), "fashion");
  assert.equal(detectDomain(fresh("Jewelry")), "jewelry");
});

test("a project that is neither is left alone", () => {
  assert.equal(detectDomain(fresh("Ceramics")), null, "no atelier may be invented for it");
  assert.equal(brief(fresh("Ceramics")), null);
});

test("the project's own name outranks a note that mentions another craft", () => {
  const fashion = fresh("Fashion");
  projects.addNote(fashion.id, "Copper buttons", "copper wire pendant reference for the hardware");
  assert.equal(
    detectDomain(projects.get(fashion.id)!),
    "fashion",
    "a copper reference does not turn a clothing project into jewellery",
  );
});

test("a project whose prose states its craft is detected from the prose", () => {
  const project = fresh("Atelier 3", {
    description: "Copper-wrapped cabochons and a woven band in 24 gauge wire",
  });
  assert.equal(detectDomain(project), "jewelry");
});

/* --------------------------- the brief --------------------------- */

test("a creative project states its own purpose", () => {
  const project = fresh("Fashion");
  const summary = brief(project);
  assert.ok(summary);
  assert.equal(summary.domain, "fashion");
  assert.match(summary.purpose, /modular/i);
  assert.match(summary.label, /Fashion atelier/i);
  assert.ok(summary.concepts.length >= 3, "a workspace holds concepts, not only tasks");
});

test("the jewellery workspace starts from copper wirework", () => {
  const summary = brief(fresh("Jewelry"));
  assert.ok(summary);
  assert.match(summary.purpose, /copper/i);
  assert.match(summary.suggestions[0].title + summary.suggestions[0].detail, /(wrap|copper|stone)/i);
});

test("a brand-new project still gets a concrete first move, never a question", () => {
  const summary = brief(fresh("Fashion"));
  assert.ok(summary);
  assert.ok(summary.suggestions.length > 0, "an empty project is not an empty workspace");
  for (const suggestion of summary.suggestions) {
    assert.ok(!/\?\s*$/.test(suggestion.title), `suggestion titled as a question: ${suggestion.title}`);
    assert.ok(!/\?\s*$/.test(suggestion.nextAction), "the next action must be work, not a question");
    assert.ok(suggestion.nextAction.trim().length > 12, "the next action has to be actionable");
    assert.ok(suggestion.detail.trim().length > 40, "the detail has to be specific");
    assert.ok(suggestion.why.trim().length > 0);
  }
  assert.match(summary.suggestions[0].why, /first move/i);
});

test("the same project state always yields the same brief", () => {
  const project = fresh("Fashion");
  assert.deepEqual(brief(project), brief(projects.get(project.id)!));
});

/* --------------------------- decisions --------------------------- */

test("recording a decision is real project state, not a display", () => {
  const project = fresh("Fashion");
  const before = brief(project)!;
  const chosen = before.suggestions[0];

  const after = recordDecision(project.id, chosen.id);
  const stored = projects.get(project.id)!;

  assert.ok(after);
  assert.equal(after.decisions.length, 1, "the decision is remembered");
  assert.equal(after.decisions[0].title, chosen.title);
  assert.ok(
    stored.items.some((item) => item.title === `Decision · ${chosen.title}`),
    "the decision is an item on the project",
  );
  assert.equal(stored.objective, before.purpose, "the project's direction is written down");
  assert.equal(stored.checkpoint?.nextAction, after.nextAction.detail);
  assert.equal(stored.actionableTasks?.[0], after.nextAction.detail);
  assert.match(projects.contextFor(project.id), /Decision · /);
});

test("the workspace advances to what follows the decision", () => {
  const project = fresh("Jewelry");
  const before = brief(project)!;
  const chosen = before.suggestions[0];
  const after = recordDecision(project.id, chosen.id)!;

  assert.notEqual(after.suggestions[0].id, before.suggestions[0].id, "the plan moved forward");
  assert.notEqual(after.suggestions[0].title, before.suggestions[0].title);
  assert.deepEqual(after.suggestions[0].basedOn, [after.decisions[0].id], "the new move cites the decision it builds on");
  assert.match(after.suggestions[0].why, new RegExp(chosen.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
});

test("concepts become committed from what was actually decided", () => {
  const project = fresh("Fashion");
  const summary = brief(project)!;
  assert.ok(summary.concepts.every((concept) => concept.status === "exploring"));

  recordDecision(project.id, summary.suggestions[0].id);
  const next = brief(projects.get(project.id)!)!;
  assert.ok(
    next.concepts.some((concept) => concept.status === "committed"),
    "the concept the first move advanced is now part of the design",
  );
});

test("an unknown suggestion is refused without writing anything", () => {
  const project = fresh("Fashion");
  const before = JSON.stringify(projects.get(project.id));
  assert.equal(recordDecision(project.id, "fashion:nope:0"), null);
  assert.equal(recordDecision("no-such-project", "x"), null);
  assert.equal(JSON.stringify(projects.get(project.id)), before);
});

/* --------------------------- direction --------------------------- */

test("opening an empty creative project gives it a direction once", () => {
  const project = fresh("Jewelry");
  const first = ensureDirection(project.id);
  const stored = projects.get(project.id)!;
  assert.equal(first, true);
  assert.match(stored.objective ?? "", /copper/i);
  assert.ok((stored.checkpoint?.nextAction ?? "").length > 10);
  assert.equal(ensureDirection(project.id), false, "a second open must not rewrite the direction");
});

test("a direction already chosen is never overwritten", () => {
  const project = fresh("Fashion", { objective: "A linen capsule for spring" });
  ensureDirection(project.id);
  assert.equal(projects.get(project.id)?.objective, "A linen capsule for spring");
});

test("a project with no creative domain is never given one", () => {
  const project = fresh("Ceramics");
  assert.equal(ensureDirection(project.id), false);
  assert.equal(projects.get(project.id)?.objective, undefined);
  assert.equal(nextActionOf(projects.get(project.id)!), null);
});

/* --------------------------- separation --------------------------- */

test("one project's decisions never reach another project", () => {
  const fashion = fresh("Fashion");
  const jewelry = fresh("Jewelry");
  const jewelryBefore = JSON.stringify(projects.get(jewelry.id));

  recordDecision(fashion.id, brief(fashion)!.suggestions[0].id);

  assert.equal(JSON.stringify(projects.get(jewelry.id)), jewelryBefore);
  assert.equal(brief(projects.get(jewelry.id)!)!.decisions.length, 0);
  assert.equal(projects.get(jewelry.id)?.items.length, 0);
});

test("two projects of the same craft keep separate histories", () => {
  const a = fresh("Fashion");
  const b = fresh("Fashion Two");
  recordDecision(a.id, brief(a)!.suggestions[0].id);

  assert.equal(brief(projects.get(b.id)!)!.decisions.length, 0);
  assert.equal(brief(projects.get(a.id)!)!.decisions.length, 1);
  assert.notEqual(a.id, b.id, "same name is not the same project");
});

test("the next action is what another system reads, not a label", () => {
  const project = fresh("Fashion");
  ensureDirection(project.id);
  const summary = brief(projects.get(project.id)!)!;
  assert.equal(nextActionOf(projects.get(project.id)!), summary.nextAction.detail);
  assert.equal(projects.get(project.id)?.checkpoint?.nextAction, summary.nextAction.detail);
});
