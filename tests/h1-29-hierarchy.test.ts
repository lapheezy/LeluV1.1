/**
 * ==========================================================
 * LÉLU — H1.29 PROJECT HIERARCHY
 *
 * Every project is a peer. Nothing in the registry may mark one as
 * primary, reorder the list around a domain, let one project's write
 * reach another, or answer an unnamed command by guessing.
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

const projects = ProjectStore.getInstance();

test("no project is selected just because the workspace opened", () => {
  projects.create({ name: "Fashion" });
  projects.create({ name: "Jewelry" });
  assert.equal(
    projects.focusedProject(),
    null,
    "opening the workspace must not adopt one project as the primary",
  );
});

test("focus accepts a real project and refuses an invented one", () => {
  const project = projects.create({ name: "Ceramics" });
  projects.focus(project.id);
  assert.equal(projects.focusedProject()?.id, project.id);

  projects.focus("no-such-project");
  assert.equal(projects.focusedProject()?.id, project.id, "a bad id does not clear or change focus");
});

test("focusing a project changes no project data", () => {
  const project = projects.create({ name: "Textiles" });
  const before = JSON.stringify(projects.get(project.id));
  projects.focus(project.id);
  assert.equal(JSON.stringify(projects.get(project.id)), before);
});

test("the list is ordered by real activity, never by domain", () => {
  const older = projects.create({ name: "Cabinetmaking" });
  const newer = projects.create({ name: "Fashion" });
  const order = projects.list().map((project) => project.id);
  assert.ok(
    order.indexOf(newer.id) < order.indexOf(older.id),
    "the most recently created project comes first, whichever craft it belongs to",
  );
});

test("writing to one project cannot reach another", () => {
  const a = projects.create({ name: "Fashion" });
  const b = projects.create({ name: "Jewelry" });
  const bBefore = JSON.stringify(projects.get(b.id));

  projects.update(a.id, {
    objective: "Modular shell and zip-off leg on one interface",
    actionableTasks: ["Cut two test joins"],
  });
  projects.addNote(a.id, "Interface", "30 mm two-way zip with a 12 mm storm flap");

  assert.equal(JSON.stringify(projects.get(b.id)), bBefore);
  assert.notEqual(projects.get(a.id)?.objective, undefined);
});

test("a project's identity survives every write", () => {
  const project = projects.create({ name: "Fashion" });
  const created = project.createdAt;
  projects.update(project.id, { name: "Fashion (modular)", description: "shells and liners" });
  // A patch that tries to change identity is not allowed to.
  projects.update(project.id, { id: "hijacked", createdAt: 1 });
  const stored = projects.get(project.id);
  assert.ok(stored, "the project is still addressable by its own id");
  assert.equal(stored?.createdAt, created);
  assert.equal(projects.get("hijacked"), undefined);
});

test("two projects may share a name and remain distinct", () => {
  const first = projects.create({ name: "Fashion" });
  const second = projects.create({ name: "Fashion" });
  assert.notEqual(first.id, second.id);
  projects.update(second.id, { objective: "second one only" });
  assert.notEqual(projects.get(first.id)?.objective, "second one only");
  assert.equal(projects.findByName("Fashion")?.name, "Fashion");
});

test("archiving removes a project from active work without destroying it", () => {
  const project = projects.create({ name: "Fashion" });
  projects.addNote(project.id, "Note", "keep me");
  projects.archive(project.id);
  const stored = projects.get(project.id);
  assert.equal(stored?.status, "archived");
  assert.equal(stored?.items.length, 1, "archiving is not deleting");
  assert.ok(projects.list().some((entry) => entry.id === project.id), "the record is still in the registry");
});

test("a new project of any craft is created equal to the seeded ones", () => {
  const created = projects.create({ name: "Sound Design", description: "field recordings and modular synthesis" });
  const stored = projects.get(created.id)!;
  assert.equal(stored.status, "active");
  assert.equal(stored.scope, "user-persistent");
  assert.equal(stored.ownerId, null);
  assert.equal(stored.items.length, 0);
  assert.equal(
    Object.keys(stored).includes("primary"),
    false,
    "there is no primary flag to set",
  );
});
