/**
 * ==========================================================
 * LÉLU — H1.6 WP02 AUTONOMOUS ENGINEERING COGNITION
 *
 * CATEGORY: unit + real-tree inspection (no model, no network).
 *
 * What is pinned:
 *  · each detector reacts to the construct it claims to detect,
 *    and stops reacting when the construct is removed — so the
 *    finding set is content-driven, not hardcoded;
 *  · the ranking's four axes are bounded and move with their
 *    measured inputs;
 *  · speculation is never selected while a measured defect
 *    exists, and the exclusion is recorded;
 *  · on the REAL tree: at least three findings of at least three
 *    kinds, every evidence line resolvable, deterministic
 *    ranking and selection, numeric before/after criteria, and a
 *    plan that names files, owners, risks, dependencies and
 *    verification;
 *  · the selected improvement, its reasoning and its journal
 *    entry land in the existing queue, memory and journal.
 * ==========================================================
 */

import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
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

import AutonomousEngineeringCognition, {
  scoreFinding,
  selectFinding,
} from "../src/core/selfdev/AutonomousEngineeringCognition";
import {
  analyzeRepository,
  buildImportGraph,
  duplicatedHelperBodies,
  fanInOf,
  persistenceBypassSites,
  silentCatchSites,
  testedModules,
  type SourceFile,
} from "../src/core/selfdev/RepositoryAnalyzers";
import EngineeringMemory from "../src/core/selfdev/EngineeringMemory";
import DevelopmentJournal from "../src/core/selfdev/DevelopmentJournal";
import ImprovementQueue from "../src/core/selfdev/ImprovementQueue";
import type {
  EngineeringRepositoryPort,
  RepositoryFinding,
} from "../src/core/selfdev/EngineeringCognitionTypes";

const ROOT = process.cwd();

function fixture(files: Record<string, string>): EngineeringRepositoryPort {
  return {
    list: async (prefix) => Object.keys(files).filter((entry) => entry.startsWith(`${prefix}/`)).sort(),
    read: async (entry) => files[entry] ?? null,
    describe: () => "FIXTURE — an in-memory tree created by the test",
  };
}

function filesOf(files: Record<string, string>, prefix: string): SourceFile[] {
  return Object.entries(files)
    .filter(([entry]) => entry.startsWith(`${prefix}/`))
    .map(([entry, content]) => ({ path: entry, content }));
}

const NO_RUNTIME = {
  typecheck: async () => ({
    available: false,
    command: "typecheck",
    exitCode: null,
    durationMs: 0,
    summary: "not available in this test",
  }),
};

/* ---------------------------- detectors ------------------------------ */

test("a catch that records nothing is a silent site; a stated reason is not", () => {
  const content = [
    "function run() {", // 1
    "  try { risky(); } catch {}", // 2 — silent
    "  try { risky(); } catch (error) { /* ignored: permissions absent */ }", // 3 — justified
    "  try { risky(); } catch (error) { report(error); }", // 4 — handled
    "  try { risky(); } catch (error) {", // 5 — comment without a reason
    "    // already stopped", // 6
    "  }", // 7
    "  try { risky(); } catch (error) { const label = \"}\"; }", // 8 — brace inside a string
    "  try { risky(); } catch (error) { const label = `catch {}`; }", // 9 — template literal
    "}", // 10
  ].join("\n");
  const sites = silentCatchSites([{ path: "src/core/fixture/Runner.ts", content }]);
  assert.deepEqual(
    sites.map((site) => site.line),
    [2, 3, 5],
  );
  /* Documentation is the objective rule: a comment is a decision on record. */
  assert.deepEqual(
    sites.map((site) => site.justified),
    [false, true, true],
  );
  assert.match(sites[2].comment ?? "", /already stopped/);

  /* The finding lists only the undocumented site; documented ones are
     counted in the facts but not listed as work. */
  const finding = analyzeRepository({
    files: [{ path: "src/core/fixture/Runner.ts", content }],
    tests: [],
  }).findings.find((entry) => entry.id === "silent-failure@src/core/fixture/Runner.ts");
  assert.ok(finding);
  assert.equal(finding!.siteCount, 1);
  assert.deepEqual(finding!.sites.map((site) => site.line), [2]);
  assert.equal(finding!.facts.justified, 2);

  const documented = silentCatchSites([
    { path: "src/core/fixture/Runner.ts", content: "try { a(); } catch { /* best-effort: optional */ }" },
  ]);
  assert.equal(documented.length, 1);
  assert.equal(documented[0].justified, true);
});

test("storage calls outside the owner are bypasses; the owner's own calls are not", () => {
  const sites = persistenceBypassSites([
    {
      path: "src/app/thing/Panel.tsx",
      content: [
        'const raw = window.localStorage.getItem("lelu.panel.v1");',
        'window.sessionStorage.removeItem("lelu.panel.pending");',
        "// localStorage.setItem is not called here",
        'const quoted = "window.localStorage.getItem(\\"x\\")";',
      ].join("\n"),
    },
    {
      path: "src/core/storage/KvStore.ts",
      content: 'const raw = window.localStorage.getItem("lelu.kv");',
    },
    {
      path: "src/core/persistence/LocalPersistenceProvider.ts",
      content: 'globalThis.localStorage?.setItem("lelu.persistence.x", raw);',
    },
  ]);
  assert.deepEqual(
    sites.map((site) => `${site.path}:${site.line}:${site.api}:${site.key ?? ""}`),
    [
      "src/app/thing/Panel.tsx:1:localStorage:lelu.panel.v1",
      "src/app/thing/Panel.tsx:2:sessionStorage:lelu.panel.pending",
    ],
  );
});

test("identical helper bodies in different files are one duplication group", () => {
  const body = [
    "  const parts = String(input).split(\"/\").filter(Boolean);",
    "  const cleaned = parts.map((part) => part.replace(/[^a-z0-9-]/gi, \"-\"));",
    "  if (cleaned.length === 0) {",
    "    return \"\";",
    "  }",
    "  return cleaned.join(\"/\").toLowerCase().slice(0, 120);",
  ].join("\n");
  const groups = duplicatedHelperBodies([
    { path: "src/core/a/One.ts", content: `export function normalizePath(input: string): string {\n${body}\n}` },
    { path: "src/core/b/Two.ts", content: `export function normalizePath(input: string): string {\n${body}\n}` },
    { path: "src/core/c/Three.ts", content: "export function normalizePath(input: string): string {\n  return input;\n}" },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].occurrences.length, 2);
  assert.equal(groups[0].symbol, "normalizePath");
});

test("fan-in and test imports decide an untested module", () => {
  const files: SourceFile[] = [
    { path: "src/core/fixture/Store.ts", content: "export function get(key: string) { try { return JSON.parse(key); } catch { return null; } }" },
    { path: "src/core/a.ts", content: 'import { get } from "./fixture/Store"; export const a = get;' },
    { path: "src/core/b.ts", content: 'import { get } from "./fixture/Store"; export const b = get;' },
    { path: "src/core/c.ts", content: 'import { get } from "./fixture/Store"; export const c = get;' },
    { path: "src/core/d.ts", content: 'import { get } from "./fixture/Store"; export const d = get;' },
    { path: "src/core/e.ts", content: 'import { get } from "./fixture/Store"; export const e = get;' },
  ];
  const graph = buildImportGraph(files);
  assert.equal(fanInOf(graph, "src/core/fixture/Store.ts"), 5);
  assert.equal(testedModules([], files).has("src/core/fixture/Store.ts"), false);

  const withTest = analyzeRepository({
    files,
    tests: [{ path: "tests/fixture-store.test.ts", content: 'import { get } from "../src/core/fixture/Store";' }],
  });
  assert.equal(
    withTest.findings.some((finding) => finding.id === "untested-module@src/core/fixture/Store.ts"),
    false,
    "a module imported by a test is no longer untested",
  );
  const withoutTest = analyzeRepository({ files, tests: [] });
  assert.equal(
    withoutTest.findings.some((finding) => finding.id === "untested-module@src/core/fixture/Store.ts"),
    true,
  );
});

test("findings follow the code: adding a defect adds it, removing one removes it", () => {
  const clean = [
    "export function guard(): void {",
    "  try { risky(); } catch (error) { report(error); }",
    "}",
  ].join("\n");
  const before = analyzeRepository({
    files: [{ path: "src/core/fixture/Guard.ts", content: clean }],
    tests: [],
  });
  assert.equal(before.findings.some((finding) => finding.kind === "silent-failure"), false);

  const defective = `${clean}\nexport function silent(): void {\n  try { risky(); } catch {}\n}\n`;
  const after = analyzeRepository({
    files: [{ path: "src/core/fixture/Guard.ts", content: defective }],
    tests: [],
  });
  const finding = after.findings.find((entry) => entry.id === "silent-failure@src/core/fixture/Guard.ts");
  assert.ok(finding, "the injected defect produced a finding");
  assert.equal(finding!.siteCount, 1);
  assert.equal(finding!.sites[0].line, 5);
});

/* ----------------------------- ranking ------------------------------- */

test("the ranking's four axes are bounded, additive and respond to their inputs", () => {
  const base = {
    kind: "silent-failure" as const,
    siteCount: 10,
    modules: 1,
    maxSitesPerModule: 10,
    reach: 50,
    maxFanIn: 10,
    largestModuleLines: 400,
    distinctFamilies: 1,
    ownerModuleExists: true,
  };
  const score = scoreFinding(base);
  assert.deepEqual(
    score.axes.map((axis) => [axis.axis, axis.max]),
    [
      ["severity", 30],
      ["impact", 30],
      ["feasibility", 25],
      ["dependencies", 15],
    ],
  );
  for (const axis of score.axes) {
    assert.ok(axis.value >= 0 && axis.value <= axis.max, `${axis.axis} left its range`);
    assert.ok(axis.reason.length > 20, `${axis.axis} does not explain itself`);
    assert.ok(Object.keys(axis.inputs).length > 0, `${axis.axis} carries no measured input`);
  }
  assert.equal(score.total, score.axes.reduce((total, axis) => total + axis.value, 0));
  assert.ok(score.total <= 100 && score.total >= 0);

  const concentrated = scoreFinding({ ...base, siteCount: 24, maxSitesPerModule: 24 });
  const spreadOut = scoreFinding({ ...base, siteCount: 4, modules: 4, maxSitesPerModule: 1 });
  assert.ok(
    concentrated.axes[0].value > spreadOut.axes[0].value,
    "more sites in one module is more severe than a flat spread",
  );
  assert.ok(
    scoreFinding({ ...base, siteCount: 40 }).axes[2].value < score.axes[2].value,
    "more work is less feasible",
  );
  assert.ok(
    scoreFinding({ ...base, ownerModuleExists: false }).axes[3].value < score.axes[3].value,
    "no existing owner is a heavier dependency burden",
  );
});

test("selection excludes speculation while a measured defect exists, and records why", () => {
  const make = (overrides: Partial<RepositoryFinding>): RepositoryFinding => ({
    id: "silent-failure@src/core/x/A.ts",
    kind: "silent-failure",
    family: "src/core/x/A.ts",
    title: "fixture",
    confidence: "verified",
    confidenceReason: "fixture",
    summary: "fixture",
    metric: { name: "sites", value: 1, scope: "fixture" },
    facts: { sites: 1, unjustified: 1, justified: 0, modules: 1, maxPerModule: 1 },
    sites: [{ path: "src/core/x/A.ts", line: 1, excerpt: "fixture" }],
    siteCount: 1,
    modules: ["src/core/x/A.ts"],
    reach: 1,
    maxFanIn: 1,
    coreShare: 1,
    owner: {
      id: "x",
      name: "Fixture",
      kind: "core",
      dependents: [],
      capabilities: [],
      matchedFiles: ["src/core/x/A.ts"],
      curated: false,
    },
    score: scoreFinding({
      kind: "silent-failure",
      siteCount: 1,
      modules: 1,
      maxSitesPerModule: 1,
      reach: 1,
      maxFanIn: 1,
      largestModuleLines: 10,
      distinctFamilies: 1,
      ownerModuleExists: true,
    }),
    rank: 1,
    ...overrides,
  });
  const verified = make({});
  const speculative = make({
    id: "structural-hotspot@src/core/x/A.ts",
    kind: "structural-hotspot",
    confidence: "speculative",
    score: scoreFinding({
      kind: "structural-hotspot",
      siteCount: 1,
      modules: 1,
      maxSitesPerModule: 1,
      reach: 1,
      maxFanIn: 1,
      largestModuleLines: 2000,
      distinctFamilies: 1,
      ownerModuleExists: false,
    }),
  });
  const selection = selectFinding([speculative, verified]);
  assert.equal(selection.findingId, verified.id);
  assert.ok(selection.excluded.some((entry) => entry.id === speculative.id && /speculative/i.test(entry.reason)));
  assert.match(selection.rule, /highest total/);
});

/* ---------------------------- real tree ------------------------------ */

function walk(directory: string, acc: string[] = []): string[] {
  for (const name of readdirSync(directory)) {
    if (name === "node_modules" || name === ".git") continue;
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) {
      acc.push(path.relative(ROOT, full).split(path.sep).join("/"));
    }
  }
  return acc.sort();
}

function realRepository(): EngineeringRepositoryPort {
  return {
    list: async (prefix) => walk(path.join(ROOT, prefix)),
    read: async (entry) => {
      try {
        return readFileSync(path.join(ROOT, entry), "utf8");
      } catch {
        return null;
      }
    },
    describe: () => "REAL WORKING TREE — read from disk by the test",
  };
}

const realCognition = AutonomousEngineeringCognition.getInstance();
const realRun = await realCognition.run({ repository: realRepository(), runtime: NO_RUNTIME, persist: false });
const realAgain = await realCognition.run({ repository: realRepository(), runtime: NO_RUNTIME, persist: false });

test("the real repository yields at least three findings of at least three kinds, each with resolvable evidence", () => {
  assert.ok(realRun.findings.length >= 3, `only ${realRun.findings.length} finding(s)`);
  const kinds = new Set(realRun.findings.map((finding) => finding.kind));
  assert.ok(kinds.size >= 3, `only ${kinds.size} kind(s): ${[...kinds].join(", ")}`);
  assert.ok(realRun.inspection.repository.files > 500, "the whole source tree was inspected");
  assert.ok(realRun.inspection.repository.tests > 100, "the test tree was inspected too");
  assert.ok(realRun.inspection.performance.scanMs >= 0);

  for (const finding of realRun.findings) {
    assert.ok(finding.sites.length > 0, `${finding.id} has no evidence site`);
    assert.equal(finding.sites.length, Math.min(finding.siteCount, 24));
    for (const site of finding.sites.slice(0, 3)) {
      assert.ok(site.excerpt.trim().length > 0, `${finding.id} has an empty excerpt`);
      const file = path.join(ROOT, site.path);
      const content = readFileSync(file, "utf8");
      const lines = content.split("\n");
      assert.ok(site.line >= 1 && site.line <= lines.length, `${finding.id} line ${site.line} is outside ${site.path}`);
    }
  }
});

test("the record distinguishes verified defects from speculation", () => {
  const counts = { verified: 0, observed: 0, speculative: 0 };
  for (const finding of realRun.findings) counts[finding.confidence] += 1;
  assert.ok(counts.verified > 0, "verified defects exist");
  assert.ok(counts.speculative > 0, "structural risks are recorded as speculation");
  for (const finding of realRun.findings) {
    if (finding.kind === "structural-hotspot") assert.equal(finding.confidence, "speculative");
    if (finding.kind === "silent-failure") assert.equal(finding.confidence, "verified");
    assert.ok(finding.confidenceReason.length > 20, `${finding.id} does not say what its evidence supports`);
  }
});

test("ranking and selection are deterministic and ordered", () => {
  assert.equal(realRun.treeDigest, realAgain.treeDigest);
  assert.deepEqual(realRun.ranked, realAgain.ranked);
  assert.equal(realRun.selected, realAgain.selected);
  assert.equal(realRun.selection.rule, realAgain.selection.rule);

  const totals = realRun.findings.map((finding) => finding.score.total);
  assert.deepEqual(totals, [...totals].sort((a, b) => b - a), "findings are ordered by total, descending");
  realRun.findings.forEach((finding, index) => assert.equal(finding.rank, index + 1));

  const selected = realRun.findings[0];
  assert.equal(realRun.selected, selected.id, "the selected finding is the top-ranked one");
  assert.notEqual(selected.confidence, "speculative");
  assert.ok(realRun.selection.excluded.length > 0, "competitors and exclusions are recorded");
});

test("the selected finding carries a grounded hypothesis with numeric before/after criteria", () => {
  const selected = realRun.findings.find((finding) => finding.id === realRun.selected)!;
  const hypothesis = realRun.hypothesis;
  assert.ok(hypothesis.statement.includes(selected.family), "the statement names the measured subject");
  assert.ok(hypothesis.statement.includes(String(selected.facts.unjustified ?? selected.siteCount)));
  assert.ok(hypothesis.mechanism.length > 40);
  assert.ok(hypothesis.proposedSolution.length > 40);
  assert.ok(hypothesis.expectedOutcome.length > 30);
  assert.ok(hypothesis.falsification.length > 30, "there is a way to prove the hypothesis wrong");

  assert.ok(hypothesis.successCriteria.length >= 4);
  for (const criterion of hypothesis.successCriteria) {
    assert.ok(Number.isFinite(criterion.baseline), criterion.metric);
    assert.ok(Number.isFinite(criterion.target), criterion.metric);
    assert.ok(criterion.method.length > 10, criterion.metric);
  }
  const moving = hypothesis.successCriteria.filter((criterion) => criterion.target !== criterion.baseline);
  assert.ok(moving.length >= 2, "at least two criteria measure a change, not a constant");
  assert.equal(hypothesis.successCriteria[0].target, 0);
  assert.ok(hypothesis.successCriteria[0].baseline > 0);
});

test("the plan names affected files, owners, risks, dependencies and verification", () => {
  const selected = realRun.findings.find((finding) => finding.id === realRun.selected)!;
  const plan = realRun.plan;
  assert.equal(plan.findingId, selected.id);
  assert.ok(plan.affectedFiles.length >= 1);
  assert.equal(plan.estimatedSites, selected.siteCount);
  for (const file of plan.affectedFiles) {
    assert.ok(selected.modules.includes(file.path), `${file.path} is not part of the finding`);
    assert.ok(file.sites > 0);
    assert.ok(file.lines.length > 0);
    assert.ok(file.role.length > 10);
  }
  assert.ok(plan.owners.length >= 1);
  assert.ok(plan.owners[0].id.length > 0);
  assert.ok(plan.owners[0].capabilities.length + plan.owners[0].matchedFiles.length > 0);
  assert.ok(plan.risks.length >= 2);
  for (const risk of plan.risks) assert.ok(risk.evidence.length > 10, risk.risk);
  assert.ok(plan.dependencies.some((dependency) => /no new package dependency/.test(dependency)));
  assert.ok(plan.verification.length >= 3);
  assert.ok(plan.verification.some((step) => /tsc -b/.test(step.command)));
  assert.ok(plan.verification.every((step) => step.expectation.length > 10));
  assert.ok(plan.outOfScope.length >= 2);
});

test("the real run's inspection covers source, architecture, dependencies, tests and performance", () => {
  const inspection = realRun.inspection;
  assert.ok(inspection.repository.origin.length > 10);
  assert.ok(inspection.repository.bytes > 1_000_000);
  assert.ok(inspection.repository.coreShare > 0 && inspection.repository.coreShare <= 1);
  assert.ok(inspection.architecture.subsystems > 0);
  assert.ok(inspection.architecture.knownCapabilities > 0);
  assert.ok(inspection.dependencies.readable, "package.json was read in this runtime");
  assert.ok(inspection.dependencies.runtime.length > 5);
  assert.ok(inspection.tests.files > 100);
  assert.ok(inspection.tests.coveredModules > 100);
});

/* --------------------------- persistence ----------------------------- */

test("the selected improvement and its reasoning are recorded in the existing systems", async () => {
  const fixtureFiles: Record<string, string> = {
    "src/core/fixture/Widget.ts": [
      "export function readWidget(): unknown {",
      "  try {",
      "    return JSON.parse(window.localStorage.getItem(\"lelu.fixture.widget\") ?? \"{}\");",
      "  } catch {}",
      "}",
      "",
    ].join("\n"),
    "tests/fixture-widget.test.ts": 'import { readWidget } from "../src/core/fixture/Widget";\nexport const covered = readWidget;\n',
  };
  const engine = AutonomousEngineeringCognition.getInstance();
  const first = await engine.run({ repository: fixture(fixtureFiles), runtime: NO_RUNTIME, persist: true });
  const second = await engine.run({ repository: fixture(fixtureFiles), runtime: NO_RUNTIME, persist: true });

  assert.ok(
    ["silent-failure@src/core/fixture/Widget.ts", "persistence-bypass@src/core/fixture/Widget.ts"].includes(first.selected),
    `unexpected selection: ${first.selected}`,
  );
  assert.ok(first.persistence.proposalId, first.persistence.failures.join("; "));
  assert.equal(first.persistence.proposalReused, false);
  assert.equal(second.persistence.proposalReused, true, "a second identical run reuses the proposal");
  assert.equal(second.persistence.proposalId, first.persistence.proposalId);

  const proposal = ImprovementQueue.getInstance().get(first.persistence.proposalId!);
  assert.ok(proposal);
  assert.equal(proposal!.origin?.kind, "engineering-cognition");
  assert.equal(proposal!.status, "Proposed");
  assert.match(proposal!.problem, /catch block|browser-storage/);
  assert.match(proposal!.evidence, /tree [0-9a-f]{16}/);

  const memories = EngineeringMemory.getInstance().list();
  assert.ok(memories.some((entry) => entry.id === first.persistence.memoryEntryId));
  const journal = DevelopmentJournal.getInstance().entries();
  assert.ok(journal.some((entry) => entry.id === first.persistence.journalEntryId));
  assert.equal(first.persistence.failures.length, 0, first.persistence.failures.join("; "));
});
