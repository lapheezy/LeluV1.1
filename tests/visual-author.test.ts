import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
if (typeof localStorage === "undefined") {
  const store: Record<string, string> = {};
  (globalThis as Record<string, unknown>).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = String(v); }, removeItem: (k: string) => { delete store[k]; }, clear: () => { for (const k of Object.keys(store)) delete store[k]; }, key: (i: number) => Object.keys(store)[i] ?? null, get length() { return Object.keys(store).length; } };
}
if (typeof globalThis.window === "undefined") (globalThis as Record<string, unknown>).window = globalThis;

import VisualAuthor, { learnedBias, setVisualTester } from "../src/core/environment/VisualAuthor";
import EnvironmentRegistry from "../src/core/environment/EnvironmentRegistry";
import InterfaceOrchestrator from "../src/core/interface/InterfaceOrchestrator";
import EngineeringMemory from "../src/core/selfdev/EngineeringMemory";
import { BUILTIN_ENVIRONMENTS } from "../src/core/environment/worlds";
import { difference, evaluateEnvironment, reviseFor, type Trial } from "../src/core/environment/evaluate";
import { readConcept } from "../src/core/environment/concept";

const good: Trial = { ran: true, overflow: [], smallTargets: 0, textPx: 15, contrast: 9, fontsLoaded: ["Nunito"], fontsMissing: [], buildMs: 12, stage: { ms: 9, baselineMs: 6 } };
beforeEach(() => { localStorage.clear(); InterfaceOrchestrator.resetForTests(); EnvironmentRegistry.resetForTests(); EngineeringMemory.getInstance().clear(); setVisualTester(null); });

test("the six worlds pass the checks her own designs must pass", () => {
  for (const d of BUILTIN_ENVIRONMENTS) {
    const e = evaluateEnvironment(d, BUILTIN_ENVIRONMENTS);
    assert.deepEqual(e.checks.filter((c) => !c.ok).map((c) => `${d.id} ${c.id}: ${c.detail}`), []);
    assert.equal(e.trialRan, false, "a trial that did not run is never reported as run");
  }
});

test("a recoloured copy is not its own place; revising a failed design makes it pass", () => {
  const ocean = BUILTIN_ENVIRONMENTS[0], copy = structuredClone(ocean);
  copy.id = "copy"; copy.palette.accent = "#40e8d0";
  assert.ok(difference(ocean, copy) < 0.1);
  assert.ok(evaluateEnvironment(copy, [ocean]).checks.some((c) => c.id === "own" && !c.ok));
  const heavy = structuredClone(ocean);
  heavy.world.layers = heavy.world.layers.map((l) => (l.kind === "form-galaxy" ? { ...l, params: { ...l.params, points: 12000 } } : l));
  let e = evaluateEnvironment(heavy), d = heavy;
  assert.ok(!e.passed);
  for (let n = 0; n < 3 && !e.passed; n++) { const r = reviseFor(d, e); assert.ok(r.fixes.length); d = r.next; e = evaluateEnvironment(d); }
  assert.ok(e.passed, JSON.stringify(e.checks.filter((c) => !c.ok)));
});

test("words become a brief that says which words decided what, and which it did not know", () => {
  const r = readConcept("a coral library at dusk, with zorblax");
  assert.equal(r.forms[0].form, "fluid");
  assert.equal(r.light, false);
  assert.ok(r.because.some((b) => b.includes("library")));
  assert.deepEqual(r.unknown, ["zorblax"]);
});

test("she designs, tests, saves and presents, and the live environment is untouched until the person decides", async () => {
  const seen: string[] = [];
  setVisualTester(async (d) => { seen.push(`${d.geometry.form}/${d.browser.form}`); return good; });
  const o = InterfaceOrchestrator.getInstance();
  o.applyDirect({ description: "ocean", definition: BUILTIN_ENVIRONMENTS[0] });
  const stop = VisualAuthor.watchDecisions(), version = o.view().live.version;
  const r = await VisualAuthor.design({ concept: "a mushroom forest at midnight" });
  assert.ok(r.ok, r.reason);
  assert.ok(new Set(seen).size >= 3, `three different variants are built: ${seen}`);
  assert.equal(r.study.outcome, "presented");
  assert.equal(r.study.trialRan, true);
  assert.equal(o.view().live.version, version);
  assert.equal(o.view().live.environment?.id, "ocean");
  assert.equal(o.view().effective.environment?.id, r.definition!.id, "the person sees it as a preview");
  assert.ok(EnvironmentRegistry.get(r.definition!.id), "the version is saved");
  assert.ok(o.decide(r.study.proposalId!, "approved").ok);
  assert.equal(o.view().live.environment?.id, r.definition!.id);
  const after = VisualAuthor.study(r.study.id)!;
  assert.equal(after.outcome, "approved");
  assert.ok(learnedBias(after.variants[0].form).bias > 0);
  assert.ok(EngineeringMemory.getInstance().list().some((m) => m.topic.startsWith("visual-") && /approved/.test(m.summary)));
  stop();
});

test("a design that keeps failing is recorded as a failed experiment and never shown", async () => {
  setVisualTester(async () => ({ ...good, stage: { ms: 400, baselineMs: 6 } }));
  const o = InterfaceOrchestrator.getInstance(), before = o.view().live.version;
  const r = await VisualAuthor.design({ concept: "a neon city" });
  assert.equal(r.ok, false);
  assert.equal(r.study.outcome, "failed");
  assert.ok(r.study.revisions.length > 1, "it was revised before giving up");
  assert.equal(o.view().previewing, null);
  assert.equal(o.view().live.version, before);
  assert.ok(EngineeringMemory.getInstance().list().some((m) => m.outcome === "failure"));
  assert.equal(o.view().live.environment, null);
});

test("without an isolated preview it says so; a preview that breaks does not stop the work", async () => {
  const a = await VisualAuthor.design({ concept: "honeycomb of amber glass" });
  assert.ok(a.ok);
  assert.equal(a.study.trialRan, false);
  assert.ok(a.study.lessons.some((l) => /on paper only/.test(l)));
  setVisualTester(async () => { throw new Error("no canvas"); });
  const b = await VisualAuthor.design({ concept: "a red desert at dawn", present: false });
  assert.ok(b.ok);
  assert.ok(b.study.lessons.some((l) => /no canvas/.test(l)));
  assert.equal(b.study.outcome, "saved");
});

test("feedback makes a new version of the same design; refusal is remembered", async () => {
  setVisualTester(async () => good);
  const o = InterfaceOrchestrator.getInstance(), stop = VisualAuthor.watchDecisions();
  const a = await VisualAuthor.design({ concept: "a lotus garden" });
  const b = await VisualAuthor.revise(a.study.id, "darker, and calmer");
  assert.ok(b.ok, b.reason);
  assert.equal(b.definition!.id, a.definition!.id);
  assert.ok(b.definition!.version > a.definition!.version);
  assert.equal(b.definition!.tone, "dark");
  assert.equal(VisualAuthor.study(a.study.id)!.outcome, "superseded");
  o.decide(b.study!.proposalId!, "rejected");
  assert.equal(VisualAuthor.study(b.study!.id)!.outcome, "rejected");
  assert.equal(o.view().live.environment, null);
  assert.ok(learnedBias("petal").bias < 0);
  stop();
});

test("opportunities carry evidence and disappear once they are used", () => {
  const list = VisualAuthor.opportunities();
  assert.ok(list.length > 0);
  assert.ok(list.every((o) => o.evidence.length > 10));
  const filed = VisualAuthor.fileOpportunities();
  assert.equal(filed.length, list.length);
  assert.equal(VisualAuthor.fileOpportunities().length, 0, "the same idea is not filed twice");
});
