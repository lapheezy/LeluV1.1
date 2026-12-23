/**
 * ==========================================================
 * LÉLU
 * AUTONOMOUS ENGINEERING COGNITION
 *
 * One act of engineering self-inspection, end to end:
 *
 *   INSPECT    read her real source, tests, package.json, the
 *              architecture map, the capability registry and a
 *              runtime command (typecheck) through ports.
 *   DETECT     run the repository analysers over those bytes.
 *   ATTRIBUTE  resolve the owning subsystem from the real
 *              architecture map and the blast radius from the
 *              real import graph.
 *   RANK       severity / impact / feasibility / dependencies,
 *              every axis from measured inputs with the
 *              arithmetic kept in the record.
 *   SELECT     one improvement, with the rule written down and
 *              speculative findings excluded while a measured
 *              defect exists.
 *   HYPOTHESISE cause → change → expected outcome, with numeric
 *              before/after criteria and a falsification test.
 *   PLAN       affected files, existing owners, risks,
 *              dependencies, verification commands, scope.
 *   PERSIST    the proposal into ImprovementQueue, the reasoning
 *              into EngineeringMemory and DevelopmentJournal.
 *
 * What it will not do: invent a finding, call a structural
 * inference a defect, hide a failed probe, or implement the
 * change. Implementation is a later work package behind the
 * existing autonomy gate.
 * ==========================================================
 */

import ArchitectureMap, { staleDeclaredPaths } from "./ArchitectureMap";
import CapabilityRegistry from "./CapabilityRegistry";
import EngineeringMemory, { normalizeTopic } from "./EngineeringMemory";
import DevelopmentJournal from "./DevelopmentJournal";
import ImprovementQueue, { type ImprovementProposal, type OpportunityKind } from "./ImprovementQueue";
import AutonomyGate from "../cognition/AutonomyGate";
import { SourceAccessRepository, SourceAccessRuntime } from "./SourceAccessRepository";
import {
  analyzeRepository,
  fanInOf,
  stableDigest,
  transitiveImporters,
  type SourceFile,
} from "./RepositoryAnalyzers";
import type {
  ArchitectureInspection,
  CognitionInspection,
  DependencyInspection,
  EngineeringCognitionRun,
  EngineeringRepositoryPort,
  EngineeringRuntimePort,
  FindingKind,
  FindingScore,
  Hypothesis,
  ImplementationPlan,
  PersistenceRecord,
  PlanRisk,
  RepositoryFinding,
  SelectionRecord,
  SubsystemOwner,
  SuccessCriterion,
  TestInspection,
  VerificationStep,
} from "./EngineeringCognitionTypes";

const KIND_LABEL: Record<FindingKind, string> = {
  "silent-failure": "silent failure",
  "persistence-bypass": "persistence bypass",
  "untested-module": "untested critical module",
  "duplicated-helper": "duplicated helper",
  "structural-hotspot": "structural hotspot",
};

/** How severe a class of defect is at full blast radius. */
const KIND_WEIGHT: Record<FindingKind, number> = {
  "silent-failure": 0.9,
  "persistence-bypass": 0.9,
  "untested-module": 0.7,
  "duplicated-helper": 0.45,
  "structural-hotspot": 0.3,
};

/** The modules that already own the concern a finding touches. */
const SUPPORTING_MODULES: Record<FindingKind, string[]> = {
  "silent-failure": ["src/core/observability/Telemetry.ts", "src/core/observability/UsageLedger.ts"],
  "persistence-bypass": ["src/core/storage/KvStore.ts", "src/core/persistence/MediatedStore.ts"],
  "untested-module": ["tests/support/ignore-css.mjs"],
  "duplicated-helper": ["src/core/util/index.ts"],
  "structural-hotspot": [],
};

export interface CognitionRunOptions {
  repository?: EngineeringRepositoryPort;
  runtime?: EngineeringRuntimePort;
  /** Enqueue the selected improvement and write the journal/memory records. */
  persist?: boolean;
  commit?: string | null;
  now?: number;
}

export interface ScoringInput {
  kind: FindingKind;
  siteCount: number;
  modules: number;
  /** The most sites found in a single module: where the defect concentrates. */
  maxSitesPerModule: number;
  reach: number;
  maxFanIn: number;
  largestModuleLines: number;
  distinctFamilies: number;
  ownerModuleExists: boolean;
}

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

/**
 * The ranking. Four axes, 100 points, every input measured.
 *
 *  severity   30  how bad the class of defect is here: the class,
 *                 how CONCENTRATED the defect is (most sites in a
 *                 single module) and how many modules import that
 *                 area directly. A wide but flat spread of one-off
 *                 catches is less severe than one module that
 *                 fails quietly 25 times.
 *  impact     30  how much of the defect exists and how broadly it
 *                 sits (sites, modules, peak fan-in).
 *  feasibility 25 how much work the change is, penalised by site
 *                 count, module size and breadth; an existing
 *                 shared owner module is a credit.
 *  dependencies 15 how little NEW machinery it needs.
 *
 * Reach (transitive importers) is recorded but not scored: in
 * this tree almost every core module is reachable from almost
 * everything, so scoring it saturated the axis and ranked by the
 * cheapest cluster. The reasons below still report it.
 */
export function scoreFinding(input: ScoringInput): FindingScore {
  const concentration = Math.min(1, Math.sqrt(Math.max(0, input.maxSitesPerModule) / 12));
  const fanInFactor = Math.min(1, Math.log2(1 + input.maxFanIn) / Math.log2(101));
  const severity = Math.round(30 * KIND_WEIGHT[input.kind] * (0.5 + 0.5 * concentration) * (0.85 + 0.15 * fanInFactor));

  const impact = Math.round(
    30 * Math.min(1, 0.75 * Math.min(1, input.siteCount / 30) + 0.25 * Math.min(1, input.maxFanIn / 40)),
  );

  const sizePenalty = input.largestModuleLines >= 2500 ? 5 : input.largestModuleLines >= 1500 ? 3 : input.largestModuleLines >= 900 ? 1 : 0;
  const breadthPenalty = input.modules > 8 ? 2 : 0;
  const feasibility = clamp(
    25 - Math.min(12, Math.floor(Math.max(0, input.siteCount) / 4)) - sizePenalty - breadthPenalty +
      (input.ownerModuleExists ? 2 : 0),
    0,
    25,
  );

  const dependencies = clamp(
    15 - (input.ownerModuleExists ? 0 : 4) - Math.min(5, Math.max(0, input.distinctFamilies - 1)),
    0,
    15,
  );

  const total = severity + impact + feasibility + dependencies;
  const level = total >= 75 ? "critical" : total >= 60 ? "high" : total >= 45 ? "medium" : "low";
  return {
    total,
    level,
    axes: [
      {
        axis: "severity",
        value: severity,
        max: 30,
        inputs: { kindWeight: KIND_WEIGHT[input.kind], maxSitesPerModule: input.maxSitesPerModule, maxFanIn: input.maxFanIn },
        reason: `${KIND_LABEL[input.kind]}: up to ${input.maxSitesPerModule} site(s) in one module, peak direct fan-in ${input.maxFanIn} (${input.reach} module(s) reach it transitively).`,
      },
      {
        axis: "impact",
        value: impact,
        max: 30,
        inputs: { sites: input.siteCount, modules: input.modules, maxFanIn: input.maxFanIn },
        reason: `${input.siteCount} measured site(s) across ${input.modules} module(s), peak fan-in ${input.maxFanIn}; site count is weighted above fan-in because each site is one failure that will stay invisible.`,
      },
      {
        axis: "feasibility",
        value: feasibility,
        max: 25,
        inputs: {
          sites: input.siteCount,
          modules: input.modules,
          largestModuleLines: input.largestModuleLines,
          ownerModuleExists: input.ownerModuleExists ? 1 : 0,
        },
        reason: `${input.siteCount} site(s) to convert; largest affected module ${input.largestModuleLines} lines${
          input.ownerModuleExists ? "; a shared owner module already exists" : "; no shared owner module exists yet"
        }.`,
      },
      {
        axis: "dependencies",
        value: dependencies,
        max: 15,
        inputs: { distinctFamilies: input.distinctFamilies, ownerModuleExists: input.ownerModuleExists ? 1 : 0 },
        reason: input.ownerModuleExists
          ? "Reuses an existing module; no new dependency and no new subsystem."
          : "Needs a shared home for the concern before the sites can converge.",
      },
    ],
  };
}

/**
 * The selection rule, written down exactly as it runs.
 *
 * Speculation is never chosen while a measured defect exists,
 * and a finding that cannot be acted on in this runtime is
 * recorded as excluded rather than silently dropped.
 */
export function selectFinding(findings: readonly RepositoryFinding[]): SelectionRecord {
  const excluded: Array<{ id: string; reason: string }> = [];
  const eligible = findings.filter((finding) => {
    if (finding.confidence === "speculative") {
      excluded.push({ id: finding.id, reason: "Speculative (structural inference), not a measured defect." });
      return false;
    }
    if (finding.score.axes.find((axis) => axis.axis === "feasibility")!.value < 8) {
      excluded.push({ id: finding.id, reason: "Not actionable in this runtime (feasibility below 8/25)." });
      return false;
    }
    return true;
  });
  const pool = eligible.length > 0 ? eligible : findings.slice();
  const ordered = [...pool].sort(
    (a, b) => b.score.total - a.score.total || a.siteCount - b.siteCount || a.id.localeCompare(b.id),
  );
  const chosen = ordered[0];
  /* Keep the nearest competitors inline; the rest are counted in the
     reason so the record stays readable without losing the arithmetic. */
  for (const finding of ordered.slice(1, 9)) {
    excluded.push({
      id: finding.id,
      reason: `Lower total: ${finding.score.total}/100 (selected ${chosen.score.total}/100).`,
    });
  }
  if (ordered.length > 9) {
    excluded.push({
      id: `${ordered.length - 9} further finding(s)`,
      reason: `All scored at or below ${ordered[8].score.total}/100; full list is ranked above.`,
    });
  }
  return {
    findingId: chosen.id,
    rule: "Exclude speculative findings while a measured defect exists; exclude feasibility < 8/25; take the highest total; break ties by fewest sites, then by id.",
    considered: findings.length,
    excluded,
    reason: `${chosen.id} scored ${chosen.score.total}/100 (${chosen.score.level}) with ${chosen.siteCount} site(s) in ${chosen.modules.length} module(s).`,
  };
}

/* ---------------------------- inspection ---------------------------- */

async function readAll(
  repository: EngineeringRepositoryPort,
  paths: readonly string[],
  concurrency = 32,
): Promise<{ files: SourceFile[]; unreadable: string[] }> {
  const files: SourceFile[] = [];
  const unreadable: string[] = [];
  let cursor = 0;
  const worker = async (): Promise<void> => {
    while (cursor < paths.length) {
      const index = cursor;
      cursor += 1;
      const path = paths[index];
      const content = await repository.read(path);
      if (typeof content === "string") files.push({ path, content });
      else unreadable.push(path);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, Math.max(1, paths.length)) }, worker));
  files.sort((a, b) => a.path.localeCompare(b.path));
  return { files, unreadable };
}

function parseDependencies(
  raw: string | null,
): { dependencies: Record<string, string>; devDependencies: Record<string, string> } | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    return { dependencies: parsed.dependencies ?? {}, devDependencies: parsed.devDependencies ?? {} };
  } catch {
    return null;
  }
}

/* ---------------------------- attribution --------------------------- */

function resolveOwner(family: string, modules: readonly string[], map: ArchitectureMap | null): SubsystemOwner {
  const fallbackId = family.split("/")[1] ?? "unmapped";
  if (map) {
    const curated = map.list().find((subsystem) => subsystem.files.some((file) => modules.includes(file)));
    if (curated) {
      return {
        id: curated.id,
        name: curated.name,
        kind: curated.kind,
        dependents: map.dependentsOf(curated.id).map((subsystem) => subsystem.name),
        capabilities: curated.provides,
        matchedFiles: curated.files.filter((file) => modules.includes(file)),
        curated: true,
      };
    }
    const byDirectory = map
      .list()
      .map((subsystem) => ({
        subsystem,
        shared: subsystem.files.filter((file) => modules.some((module) => familyOfPath(module) === familyOfPath(file))),
      }))
      .sort((a, b) => b.shared.length - a.shared.length)[0];
    if (byDirectory && byDirectory.shared.length > 0) {
      return {
        id: byDirectory.subsystem.id,
        name: byDirectory.subsystem.name,
        kind: byDirectory.subsystem.kind,
        dependents: map.dependentsOf(byDirectory.subsystem.id).map((subsystem) => subsystem.name),
        capabilities: byDirectory.subsystem.provides,
        matchedFiles: byDirectory.shared,
        curated: true,
      };
    }
  }
  return {
    id: fallbackId,
    name: `${family} (directory family)`,
    kind: "unmapped",
    dependents: [],
    capabilities: [],
    matchedFiles: [...modules],
    curated: false,
  };
}

function familyOfPath(path: string): string {
  return path.split("/").slice(0, 3).join("/");
}

function largestModuleLines(modules: readonly string[], lineCounts: Map<string, number>): number {
  return modules.reduce((max, path) => Math.max(max, lineCounts.get(path) ?? 0), 0);
}

/* ----------------------------- hypothesis --------------------------- */

function buildHypothesis(
  finding: RepositoryFinding,
  options: {
    supportingModules: string[];
    typecheckExit: number | null;
    runtimeAvailable: boolean;
    selectedModules: readonly string[];
  },
): Hypothesis {
  const supporting = options.supportingModules;
  const supportText =
    supporting.length > 1
      ? `${supporting[0]} (with ${supporting.slice(1).join(", ")})`
      : (supporting[0] ?? "an existing shared module (none exists yet)");
  const primary = primaryCriterion(finding, options);
  const secondary = secondaryCriterion(finding, options);
  const criteria: SuccessCriterion[] = [
    primary,
    secondary,
    {
      metric: "workspace typecheck exit code",
      baseline: options.runtimeAvailable ? (options.typecheckExit ?? -1) : -1,
      target: 0,
      unit: "exit code",
      method: options.runtimeAvailable
        ? "npx tsc -b --force"
        : "Run from a runtime with /api/engineer available; the baseline is -1 because no probe ran here.",
    },
    {
      metric: "detector re-run for this finding",
      baseline: primary.baseline,
      target: primary.target,
      unit: primary.unit,
      method: "npx tsx scripts/h1-6/run-cognition.ts (recorded finding id must reproduce with the new count)",
    },
  ];

  if (finding.kind === "silent-failure") {
    const unjustified = finding.facts.unjustified ?? finding.siteCount;
    return {
      statement: `${unjustified} catch block(s) in ${finding.family} discard the failure with no statement and no comment, so nothing records it and nothing explains it. ${finding.maxFanIn} module(s) import ${
        finding.modules.length === 1 ? "it" : "them"
      } directly and ${finding.reach} reach ${
        finding.modules.length === 1 ? "it" : "them"
      } transitively, so the failure is indistinguishable from success at every caller.`,
      mechanism:
        "The catch body has no effect: no counter, span, log or returned status changes, and the surrounding function continues on the success path. The failure exists only as absent behaviour.",
      proposedSolution: `Route each unjustified site through ${supportText} as a bounded, deduplicated degradation record keyed by file and line, or annotate it with an explicit \`ignored: <reason>\` when the failure is genuinely expected. The success path does not change.`,
      expectedOutcome: `Every silent failure in ${finding.family} becomes either an observable event or a reviewable decision, so the subsystem stops failing quietly.`,
      successCriteria: criteria,
      falsification:
        "Force one converted site to take its error path in the new test and observe no degradation record and no explicit reason: the hypothesis then does not hold for that site.",
      assumptions: [
        "The detector's rule (a catch body with no statement) matches the intended sites; the quoted lines are re-checked before each edit.",
        "A degradation record can be produced without throwing, or the catch would still change control flow.",
        supporting.length > 0
          ? `${supporting[0]} exists in this tree and is usable without new dependencies.`
          : "A shared home for the record must be chosen inside this subsystem before converting sites.",
      ],
    };
  }

  if (finding.kind === "persistence-bypass") {
    const local = finding.facts.localStorageCalls ?? 0;
    const session = finding.facts.sessionStorageCalls ?? 0;
    const keys = [...new Set(finding.sites.map((site) => site.keyExpression).filter((key): key is string => !!key))];
    const backendText = [local > 0 ? `${local} via localStorage` : "", session > 0 ? `${session} via sessionStorage` : ""]
      .filter(Boolean)
      .join(" and ");
    return {
      statement: `${finding.siteCount} direct browser-storage call(s) in ${finding.family}${
        backendText ? ` (${backendText})` : ""
      } address ${keys.length > 0 ? `key ${keys.join(", ")}` : "storage"} outside ${supportText}. Those calls bypass the key namespace, quota and exception handling, origin scoping and cloud sync the owning layer implements, so the same logical setting can be durable in one place and silently lost in another.`,
      mechanism:
        "The owning layer is the only code that knows every backend, the prefix, the write acknowledgement and the failure reporting. A direct call has none of that context and cannot report that a write failed.",
      proposedSolution: `Replace each direct call with the owning layer's read/write/remove: keep ${
        keys.length > 0 ? `${keys.join(", ")} exactly as written` : "the same key identity"
      } so stored values are still read, and preserve the existing backend precedence${
        local > 0 && session > 0
          ? " (localStorage first, sessionStorage as the in-tab fallback)"
          : ""
      }. Where a value is deliberately session-only, say so explicitly at the call site.`,
      expectedOutcome: `All storage in ${finding.family} goes through one authority, so quota failure, private-mode blocking and partitioning are reported instead of disappearing.`,
      successCriteria: criteria,
      falsification:
        "If a migrated key reads back a different value after reload (or loses its value where it was previously kept), the migration changed behaviour and the hypothesis is wrong for that key.",
      assumptions: [
        keys.length > 0
          ? `${keys.join(", ")} is the key still in use; it is re-checked at the call site before it is moved.`
          : "The stored key is a constant in this module; it is resolved before the migration.",
        local > 0 && session > 0
          ? "Both backends hold the same logical value today, so collapsing them into one authority is a behaviour change that must be tested after reload."
          : "The owning layer's semantics fit the value.",
      ],
    };
  }

  if (finding.kind === "untested-module") {
    return {
      statement: `${finding.modules.length} core module(s) in ${finding.family} handle failure or persistence state and are imported by at least four modules, yet no test imports any of them. Their behaviour is load-bearing and unmeasured.`,
      mechanism:
        "Fan-in turns a local change into a shared consequence, and without a test the only verification is a full build plus manual use. A regression in these modules is found by users, not by the suite.",
      proposedSolution: `Add a focused test file per module covering its public contract and one failure path, using the existing test conventions and no new dependency.`,
      expectedOutcome: `Each of the ${finding.modules.length} module(s) is imported directly by a test, so a regression fails the suite at the module rather than at the application.`,
      successCriteria: criteria,
      falsification:
        "Break the module's contract deliberately in a scratch copy and see whether the new test still passes; if it does, the test does not cover the contract.",
      assumptions: ["The modules have a public contract that can be exercised without a browser-only surface."],
    };
  }

  if (finding.kind === "duplicated-helper") {
    return {
      statement: `The same implementation exists in ${finding.siteCount} places (${finding.modules.join(", ")}). Two copies of one rule drift, and the drift is invisible because both look authoritative.`,
      mechanism:
        "There is no single definition to change, so a fix applied to one copy leaves the others with the old behaviour and no error.",
      proposedSolution: `Move the shared body into ${supportText} and import it from each site, preserving each call site's behaviour.`,
      expectedOutcome: `One implementation, one place to change, and identical behaviour at every former copy.`,
      successCriteria: criteria,
      falsification: "If the surviving implementation's callers behave differently after the move, the bodies were not equivalent.",
      assumptions: ["The normalised bodies are truly equivalent; each is compared side by side before merging."],
    };
  }

  return {
    statement: `${finding.family} is ${finding.facts.lines ?? finding.siteCount} lines with ${finding.facts.branches ?? 0} branches. That is a measured structural risk, not a proven defect, which is why it is never selected while a measured defect exists.`,
    mechanism: "A single module this large concentrates unrelated responsibilities, so a change to one behaviour is reviewed and tested against all of them.",
    proposedSolution: "Split along the responsibilities the public API already exposes, keeping the API stable and moving tests with the code.",
    expectedOutcome: "Smaller modules with a stable public surface and unchanged behaviour.",
    successCriteria: criteria,
    falsification: "If the extracted modules cannot be changed independently without touching each other, the split did not find a real boundary.",
    assumptions: ["The public API identifies the natural boundaries."],
  };
}

function primaryCriterion(
  finding: RepositoryFinding,
  options: { selectedModules: readonly string[] },
): SuccessCriterion {
  const scope = options.selectedModules.length === 1 ? options.selectedModules[0] : finding.family;
  switch (finding.kind) {
    case "silent-failure":
      return {
        metric: "unjustified silent catch sites",
        baseline: finding.facts.unjustified ?? finding.siteCount,
        target: 0,
        unit: "sites",
        method: `Re-run the silent-failure detector over ${scope}; count catch bodies with no statement and no comment.`,
      };
    case "persistence-bypass":
      return {
        metric: "direct storage calls outside the persistence owner",
        baseline: finding.facts.sites ?? finding.siteCount,
        target: 0,
        unit: "calls",
        method: `Search ${finding.modules.join(", ")} for localStorage/sessionStorage calls; count the ones left.`,
      };
    case "untested-module":
      return {
        metric: "high-fan-in core modules with no test import",
        baseline: finding.facts.modules ?? finding.modules.length,
        target: 0,
        unit: "modules",
        method: "Re-run the untested-module detector; every listed module must be imported by a test file.",
      };
    case "duplicated-helper":
      return {
        metric: "identical copies of the helper",
        baseline: finding.facts.copies ?? finding.siteCount,
        target: 1,
        unit: "copies",
        method: "Re-run the duplicated-helper detector; the symbol must appear once.",
      };
    default:
      return {
        metric: "module lines",
        baseline: finding.facts.lines ?? finding.siteCount,
        target: 800,
        unit: "lines",
        method: "Re-measure the module after the split.",
      };
  }
}

function secondaryCriterion(
  finding: RepositoryFinding,
  options: { selectedModules: readonly string[] },
): SuccessCriterion {
  switch (finding.kind) {
    case "silent-failure":
      return {
        metric: "sites covered by a test that records the failure or states why it is safe",
        baseline: 0,
        target: Math.max(1, finding.siteCount),
        unit: "sites",
        method: "The new test forces each converted site down its error path and observes either a record or an explicit reason.",
      };
    case "persistence-bypass":
      return {
        metric: "call sites exercised by a migration test",
        baseline: 0,
        target: Math.max(1, finding.siteCount),
        unit: "sites",
        method: "Round-trip the recorded key through the owning layer and assert the value survives where the old call kept it.",
      };
    case "untested-module":
      return {
        metric: "test files importing the modules",
        baseline: 0,
        target: Math.max(1, options.selectedModules.length),
        unit: "test files",
        method: "Run the new test file(s) and confirm they fail when the module is broken.",
      };
    case "duplicated-helper":
      return {
        metric: "shared definitions of the helper",
        baseline: 0,
        target: 1,
        unit: "definitions",
        method: "Confirm one definition exists and every former copy imports it.",
      };
    default:
      return {
        metric: "public API tests covering the module",
        baseline: 0,
        target: 1,
        unit: "test files",
        method: "Add a test over the public surface and run it.",
      };
  }
}

/* -------------------------------- plan ------------------------------- */

function buildPlan(
  finding: RepositoryFinding,
  options: {
    supportingModules: string[];
    typecheckAvailable: boolean;
    lineCounts: Map<string, number>;
    owners: SubsystemOwner[];
  },
): ImplementationPlan {
  const byFile = new Map<string, number[]>();
  for (const site of finding.sites) {
    const lines = byFile.get(site.path) ?? [];
    lines.push(site.line);
    byFile.set(site.path, lines);
  }
  const affectedFiles = [...byFile.entries()]
    .map(([path, lines]) => ({
      path,
      sites: lines.length,
      lines: [...new Set(lines)].sort((a, b) => a - b).slice(0, 40),
      role: fileRole(finding.kind, path),
    }))
    .sort((a, b) => b.sites - a.sites || a.path.localeCompare(b.path));

  const largest = largestModuleLines(finding.modules, options.lineCounts);
  const risks: PlanRisk[] = [];
  if (finding.kind === "silent-failure") {
    risks.push({
      risk: "A degradation record that can throw would change control flow inside a catch that previously could not fail.",
      severity: "high",
      evidence: `${finding.facts.unjustified ?? finding.siteCount} catch bodies currently execute nothing; the record must be non-throwing and bounded.`,
    });
    risks.push({
      risk: "Recording every site unconditionally can flood the trace surface on a path that fails repeatedly.",
      severity: "medium",
      evidence: `${finding.maxFanIn} module(s) import these directly; a hot loop would emit at that rate.`,
    });
  }
  if (finding.kind === "persistence-bypass") {
    risks.push({
      risk: "Moving a key changes where the value lives unless the exact key is preserved.",
      severity: "high",
      evidence: "The owning layer prefixes keys; the migration must keep existing values readable.",
    });
    const local = finding.facts.localStorageCalls ?? 0;
    const session = finding.facts.sessionStorageCalls ?? 0;
    if (local > 0 && session > 0) {
      risks.push({
        risk: "The same key is written through two backends today, so collapsing them into one authority changes which value wins after reload.",
        severity: "high",
        evidence: `${local} localStorage call(s) and ${session} sessionStorage call(s) carry the same key expression in this finding.`,
      });
    }
  }
  if (finding.kind === "untested-module") {
    risks.push({
      risk: "A test that mocks the module's collaborators proves nothing about the module.",
      severity: "medium",
      evidence: "The modules handle failure and persistence, which is exactly what a mock would replace.",
    });
  }
  if (largest >= 1200) {
    risks.push({
      risk: "The largest affected module concentrates many responsibilities, so a mechanical edit is harder to review than its size suggests.",
      severity: "medium",
      evidence: `${finding.modules.find((path) => options.lineCounts.get(path) === largest) ?? finding.modules[0]} is ${largest} lines.`,
    });
  }
  risks.push({
    risk: "The change is verified by typecheck and targeted tests, not by a full runtime replay.",
    severity: options.typecheckAvailable ? "low" : "medium",
    evidence: options.typecheckAvailable
      ? "The typecheck probe ran through the engineering runtime."
      : "No runtime command was available in this process; only static checks ran.",
  });

  const verification: VerificationStep[] = [
    { command: "npx tsc -b --force", expectation: "Exit 0 with no new diagnostics." },
    {
      command:
        "./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test tests/h1-6-autonomous-engineering-cognition.test.ts",
      expectation: "The cognition suite passes, including this finding's detector.",
    },
    {
      command: "npx tsx scripts/h1-6/run-cognition.ts",
      expectation: `The selected finding's primary metric reaches its target (${primaryCriterion(finding, { selectedModules: finding.modules }).target}).`,
    },
    { command: "npx tsx scripts/h1-6/run-cognition.ts --verify", expectation: "The evidence re-run matches the recorded tree digest and selection." },
  ];

  return {
    findingId: finding.id,
    title: planTitle(finding),
    owners: options.owners,
    affectedFiles,
    existingSystems: [...new Set([...options.supportingModules, ...finding.owner.capabilities])],
    risks,
    dependencies: [
      ...options.supportingModules,
      ...finding.owner.capabilities.map((capability) => `capability:${capability}`),
      "no new package dependency",
    ],
    verification,
    outOfScope: [
      "No dependency upgrade and no new third-party service.",
      "No change to the owning layer's key namespace or persistence contract beyond what the migrated sites need.",
      "No background scheduling: this work package ends at a reviewed implementation plan.",
    ],
    estimatedSites: finding.siteCount,
  };
}

function fileRole(kind: FindingKind, path: string): string {
  switch (kind) {
    case "silent-failure":
      return `Convert each silent catch in ${path} to a bounded degradation record or an explicit ignored: reason.`;
    case "persistence-bypass":
      return `Route the direct storage calls in ${path} through the persistence owner, preserving key literals.`;
    case "untested-module":
      return `Add a test importing ${path} and covering its contract plus one failure path.`;
    case "duplicated-helper":
      return `Replace the copy in ${path} with an import of the single definition.`;
    default:
      return `Split ${path} along its public responsibilities.`;
  }
}

function planTitle(finding: RepositoryFinding): string {
  switch (finding.kind) {
    case "silent-failure":
      return `Make ${finding.facts.unjustified ?? finding.siteCount} silent failure(s) in ${finding.family} observable`;
    case "persistence-bypass":
      return `Route ${finding.siteCount} storage call(s) in ${finding.family} through the persistence owner`;
    case "untested-module":
      return `Test ${finding.modules.length} high-fan-in module(s) in ${finding.family}`;
    case "duplicated-helper":
      return `Give the duplicated helper (${finding.title.replace(/^\d+ identical copies of /, "")}) one implementation`;
    default:
      return `Split ${finding.family} along its own responsibilities`;
  }
}

/* ------------------------------ persistence -------------------------- */

function proposalKindFor(kind: FindingKind): OpportunityKind {
  if (kind === "silent-failure" || kind === "persistence-bypass") return "Bug";
  if (kind === "structural-hotspot") return "Experiment";
  return "Limitation";
}

function complexityFor(finding: RepositoryFinding): "low" | "medium" | "high" {
  if (finding.siteCount <= 4) return "low";
  if (finding.siteCount <= 14) return "medium";
  return "high";
}

function persistRun(
  run: EngineeringCognitionRun,
  finding: RepositoryFinding,
  hypothesis: Hypothesis,
  plan: ImplementationPlan,
): PersistenceRecord {
  const record: PersistenceRecord = {
    proposalId: null,
    proposalReused: false,
    journalEntryId: null,
    memoryEntryId: null,
    failures: [],
  };

  try {
    const gate = AutonomyGate.getInstance();
    if (!gate.can(1)) {
      record.failures.push(`Autonomy level ${gate.getLevel()} does not permit proposing work (needs L1).`);
    } else {
      const queue = ImprovementQueue.getInstance();
      const title = plan.title;
      const existing = queue.open().find((proposal: ImprovementProposal) => proposal.title === title);
      if (existing) {
        record.proposalId = existing.id;
        record.proposalReused = true;
      } else {
        const proposal = queue.add({
          title,
          kind: proposalKindFor(finding.kind),
          problem: hypothesis.statement,
          observation: `Engineering-cognition run ${run.runId} inspected ${run.inspection.repository.files} source file(s) and ${run.inspection.repository.tests} test file(s) (${run.inspection.repository.origin}).`,
          evidence: `finding ${finding.id} · ${finding.siteCount} site(s) in ${finding.modules.length} module(s) · tree ${run.treeDigest} · e.g. ${finding.sites[0]?.path}:${finding.sites[0]?.line} — ${finding.sites[0]?.excerpt}`,
          proposedSolution: hypothesis.proposedSolution,
          expectedBenefit: hypothesis.expectedOutcome,
          dependencies: plan.dependencies,
          risk: plan.risks.map((risk) => risk.risk).join(" "),
          requiredTools: ["engineering-workspace"],
          requiredAgents: ["Engineering Agent"],
          complexity: complexityFor(finding),
          capabilityId: finding.owner.capabilities[0],
          version: "1.0",
          testPlan: plan.verification.map((step) => `${step.command} → ${step.expectation}`).join(" · "),
          status: "Proposed",
          origin: {
            kind: "engineering-cognition",
            findingId: finding.id,
            runId: run.runId,
            treeDigest: run.treeDigest,
            confidence: finding.confidence,
          },
        });
        record.proposalId = proposal.id;
      }
    }
  } catch (error) {
    record.failures.push(`ImprovementQueue: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const entry = EngineeringMemory.getInstance().record({
      kind: "architecture",
      topic: normalizeTopic(finding.id),
      summary: `Found ${KIND_LABEL[finding.kind]}: ${finding.title} — ranked ${finding.score.total}/100, ${finding.confidence}.`,
      detail: `${hypothesis.statement} Selected over ${run.selection.considered - 1} other finding(s). Plan: ${plan.affectedFiles.map((file) => file.path).join(", ")}.`,
      outcome: "neutral",
    });
    record.memoryEntryId = entry.id;
  } catch (error) {
    record.failures.push(`EngineeringMemory: ${error instanceof Error ? error.message : String(error)}`);
  }

  try {
    const entry = DevelopmentJournal.getInstance().record({
      kind: "lesson",
      title: `Engineering cognition: ${plan.title}`,
      detail: [
        `Selected ${finding.id} (${finding.confidence}) from ${run.selection.considered} finding(s) using: ${run.selection.rule}`,
        `Hypothesis: ${hypothesis.statement}`,
        `Success: ${hypothesis.successCriteria.map((criterion) => `${criterion.metric} ${criterion.baseline} → ${criterion.target} ${criterion.unit}`).join("; ")}`,
        `Plan: ${plan.affectedFiles.length} file(s), owners ${plan.owners.map((owner) => owner.name).join(", ")}.`,
      ].join(" "),
      capabilities: finding.owner.capabilities,
      evidence: [
        finding.id,
        ...finding.modules.slice(0, 8),
        `tree ${run.treeDigest}`,
      ],
      verified: false,
    });
    record.journalEntryId = entry.id;
  } catch (error) {
    record.failures.push(`DevelopmentJournal: ${error instanceof Error ? error.message : String(error)}`);
  }

  return record;
}

/* -------------------------------- engine ----------------------------- */

export default class AutonomousEngineeringCognition {
  private static instance: AutonomousEngineeringCognition | null = null;

  public static getInstance(): AutonomousEngineeringCognition {
    if (!AutonomousEngineeringCognition.instance) {
      AutonomousEngineeringCognition.instance = new AutonomousEngineeringCognition();
    }
    return AutonomousEngineeringCognition.instance;
  }

  /**
   * Inspect, find, rank, select, hypothesise, plan — and, unless
   * asked not to, record. Never throws for a missing runtime; the
   * absence is reported in the inspection instead.
   */
  public async run(options: CognitionRunOptions = {}): Promise<EngineeringCognitionRun> {
    const started = Date.now();
    const repository = options.repository ?? new SourceAccessRepository();
    const runtime = options.runtime ?? new SourceAccessRuntime();
    const notes: string[] = [];

    const sourcePaths = (await repository.list("src")).filter((path) => /\.(ts|tsx)$/.test(path));
    const testPaths = (await repository.list("tests")).filter((path) => /\.test\.(ts|tsx)$/.test(path));
    const origin = await repository.describe();

    const sourceRead = await readAll(repository, sourcePaths);
    const testRead = await readAll(repository, testPaths);
    const files = sourceRead.files;
    const tests = testRead.files;
    if (sourceRead.unreadable.length > 0) {
      notes.push(`${sourceRead.unreadable.length} source path(s) could not be read and were excluded.`);
    }
    if (tests.length === 0) {
      notes.push("No test files were readable in this runtime; coverage claims are limited to what was read.");
    }

    const treeDigest = stableDigest(
      [...files, ...tests].map((file) => `${file.path}:${stableDigest(file.content)}`).join("\n"),
    );

    const linesByFile = new Map(files.map((file) => [file.path, file.content.split("\n").length]));
    const bytes = files.reduce((total, file) => total + file.content.length, 0) + tests.reduce((total, file) => total + file.content.length, 0);
    const lines = [...linesByFile.values()].reduce((total, count) => total + count, 0);
    const coreShare =
      files.length === 0 ? 0 : Math.round((1000 * files.filter((file) => file.path.startsWith("src/core/")).length) / files.length) / 1000;

    const analysis = analyzeRepository({ files, tests });
    const scanMs = Date.now() - started;

    /* architecture + dependencies + behaviour, read through the same ports */
    let map: ArchitectureMap | null = null;
    let architecture: ArchitectureInspection = { subsystems: 0, declaredFiles: 0, staleDeclaredPaths: [], knownCapabilities: 0 };
    try {
      map = ArchitectureMap.getInstance();
      architecture = {
        subsystems: map.list().length,
        declaredFiles: map.countFiles(),
        staleDeclaredPaths: staleDeclaredPaths(files.map((file) => file.path)),
        knownCapabilities: (() => {
          try {
            return CapabilityRegistry.getInstance().list().length;
          } catch {
            return 0;
          }
        })(),
      };
    } catch (error) {
      notes.push(`Architecture map unavailable: ${error instanceof Error ? error.message : String(error)}`);
    }

    let dependencies: DependencyInspection;
    const packageRaw = await repository.read("package.json");
    const parsed = parseDependencies(packageRaw);
    if (parsed) {
      dependencies = {
        readable: true,
        runtime: Object.keys(parsed.dependencies),
        development: Object.keys(parsed.devDependencies),
        note: `${Object.keys(parsed.dependencies).length} runtime and ${Object.keys(parsed.devDependencies).length} development dependencies declared.`,
      };
    } else {
      dependencies = {
        readable: false,
        runtime: [],
        development: [],
        note: "package.json is outside the readable snapshot in this runtime; the dependency inventory is not claimed.",
      };
    }

    let typecheck: Awaited<ReturnType<EngineeringRuntimePort["typecheck"]>> | null = null;
    try {
      typecheck = await runtime.typecheck();
    } catch (error) {
      notes.push(`Runtime probe failed: ${error instanceof Error ? error.message : String(error)}`);
    }

    const supportedModules = new Set(files.map((file) => file.path));
    const findings: RepositoryFinding[] = analysis.findings.map((raw) => {
      const supporting = SUPPORTING_MODULES[raw.kind].filter((path) => supportedModules.has(path));
      const reach = new Set<string>();
      for (const module of raw.modules) {
        for (const importer of transitiveImporters(analysis.graph, module)) reach.add(importer);
      }
      for (const module of raw.modules) reach.delete(module);
      const maxFanIn = raw.modules.reduce((max, module) => Math.max(max, fanInOf(analysis.graph, module)), 0);
      const ownerModules = raw.modules.map((module) => analyzeOwnerFamily(module));
      const distinctFamilies = new Set(ownerModules).size;
      const score = scoreFinding({
        kind: raw.kind,
        siteCount: raw.siteCount,
        modules: raw.modules.length,
        maxSitesPerModule: raw.facts.maxPerModule ?? raw.siteCount,
        reach: reach.size,
        maxFanIn,
        largestModuleLines: largestModuleLines(raw.modules, linesByFile),
        distinctFamilies,
        ownerModuleExists: supporting.length > 0,
      });
      return {
        ...raw,
        reach: reach.size,
        maxFanIn,
        coreShare: raw.modules.length === 0 ? 0 : raw.modules.filter((module) => module.startsWith("src/core/")).length / raw.modules.length,
        owner: resolveOwner(raw.family, raw.modules, map),
        score,
        rank: 0,
      } satisfies RepositoryFinding;
    });

    const ordered = [...findings].sort(
      (a, b) => b.score.total - a.score.total || a.siteCount - b.siteCount || a.id.localeCompare(b.id),
    );
    ordered.forEach((finding, index) => {
      finding.rank = index + 1;
    });

    if (ordered.length === 0) {
      throw new Error("The repository inspection produced no findings; that is a detector failure, not a clean bill of health.");
    }

    const selection = selectFinding(ordered);
    const selected = ordered.find((finding) => finding.id === selection.findingId)!;
    const supporting = SUPPORTING_MODULES[selected.kind].filter((path) => supportedModules.has(path));
    const hypothesis = buildHypothesis(selected, {
      supportingModules: supporting,
      typecheckExit: typecheck?.exitCode ?? null,
      runtimeAvailable: typecheck?.available === true,
      selectedModules: selected.modules,
    });
    const plan = buildPlan(selected, {
      supportingModules: supporting,
      typecheckAvailable: typecheck?.available === true,
      lineCounts: linesByFile,
      owners: [selected.owner].filter(
        (owner, index, list) => list.findIndex((candidate) => candidate.id === owner.id) === index,
      ),
    });

    const testCoverage: TestInspection = {
      files: tests.length,
      coveredModules: analysis.coveredModules.size,
      note:
        tests.length === 0
          ? "No test files were readable; no coverage claim is made."
          : `${analysis.coveredModules.size} source module(s) are imported directly by a test.`,
    };

    const inspection: CognitionInspection = {
      repository: { origin, files: files.length, tests: tests.length, bytes, lines, coreShare, census: analysis.census },
      architecture,
      dependencies,
      tests: testCoverage,
      performance: {
        scanMs,
        filesPerSecond: scanMs === 0 ? files.length : Math.round((files.length / scanMs) * 1000),
        typecheck,
        note: typecheck?.available
          ? `Typecheck probe: ${typecheck.summary}`
          : "No runtime typecheck was available in this process; the result is not claimed.",
      },
    };

    const run: EngineeringCognitionRun = {
      runId: `cognition-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      at: options.now ?? Date.now(),
      commit: options.commit ?? null,
      treeDigest,
      inspection,
      findings: ordered,
      ranked: ordered.map((finding) => finding.id),
      selection,
      selected: selected.id,
      hypothesis,
      plan,
      persistence: {
        proposalId: null,
        proposalReused: false,
        journalEntryId: null,
        memoryEntryId: null,
        failures: [],
      },
      notes,
    };

    if (options.persist !== false) {
      run.persistence = persistRun(run, selected, hypothesis, plan);
    } else {
      run.notes.push("Persistence was disabled for this run; nothing was enqueued or journaled.");
    }

    return run;
  }
}

/** The directory family a module belongs to, used for dependency breadth. */
function analyzeOwnerFamily(path: string): string {
  return path.split("/").slice(0, 3).join("/");
}
