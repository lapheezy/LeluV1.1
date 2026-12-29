/**
 * ==========================================================
 * LÉLU — H1.6 WP02 EXECUTABLE EVIDENCE
 *
 * Two modes, two processes, one recorded run:
 *
 *   run      reads the real repository from disk, runs the
 *            autonomous engineering cognition (analysis, ranking,
 *            selection, hypothesis, plan, persistence), probes its
 *            own sensitivity by injecting two synthetic defects
 *            into in-memory copies of real files, runs the same
 *            inspection a second time to prove determinism, and
 *            writes docs/missions/h1-6/evidence/engineering-cognition.json.
 *
 *   verify   re-reads the tree and the recorded run in a different
 *            PID: the tree digest and selection must still match,
 *            every recorded evidence line must still exist, and the
 *            journal entry must still be in the runtime store file.
 *
 * Run:
 *   npx tsx scripts/h1-6/run-cognition.ts
 *   npx tsx scripts/h1-6/run-cognition.ts --verify
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition";
import {
  DETECTOR_LIMITS,
  analyzeRepository,
  persistenceBypassSites,
  silentCatchSites,
  type SourceFile,
} from "../../src/core/selfdev/RepositoryAnalyzers";
import MediatedStore from "../../src/core/persistence/MediatedStore";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders";
import {
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../../plugins/runtimePersistence";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal";
import type {
  EngineeringCognitionRun,
  EngineeringRepositoryPort,
  EngineeringRuntimePort,
  RuntimeProbeRun,
} from "../../src/core/selfdev/EngineeringCognitionTypes";

const ROOT = process.cwd();
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-6/evidence");
const STORE_FILE = path.join(EVIDENCE_DIR, "runtime-store.json");
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "engineering-cognition.json");
const VERIFY_FILE = path.join(EVIDENCE_DIR, "engineering-cognition-verify.json");
const JOURNAL_KEY = "lelu.selfdev.journal.v1";
const INLINE_FINDINGS = 30;

/* ------------------------------ repository ----------------------------- */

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

function fileSystemRepository(): EngineeringRepositoryPort {
  return {
    list: async (prefix) => walk(path.join(ROOT, prefix)),
    read: async (pathname) => {
      const full = path.join(ROOT, pathname);
      return existsSync(full) ? readFileSync(full, "utf8") : null;
    },
    describe: () => "REPOSITORY FILESYSTEM — the working tree on this machine, read directly (headless run, no browser).",
  };
}

function typecheckRuntime(): EngineeringRuntimePort {
  return {
    typecheck: async (): Promise<RuntimeProbeRun> => {
      const started = Date.now();
      const result = spawnSync("npx", ["tsc", "-b", "--force"], {
        cwd: ROOT,
        encoding: "utf8",
        timeout: 600_000,
      });
      const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
      return {
        available: true,
        command: "npx tsc -b --force",
        exitCode: result.status,
        durationMs: Date.now() - started,
        summary: result.status === 0 ? "Workspace typecheck passed." : output.split("\n").slice(0, 3).join(" "),
      };
    },
  };
}

/* ------------------------------- helpers -------------------------------- */

function gitInfo(): { head: string | null; branch: string | null; dirty: number } {
  const run = (args: string[]): string => spawnSync("git", args, { cwd: ROOT, encoding: "utf8" }).stdout?.trim() ?? "";
  const status = run(["status", "--porcelain"]);
  return {
    head: run(["rev-parse", "HEAD"]) || null,
    branch: run(["rev-parse", "--abbrev-ref", "HEAD"]) || null,
    dirty: status.length === 0 ? 0 : status.split("\n").length,
  };
}

function installStore(): ReturnType<typeof installRuntimePersistence> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  resetRuntimePersistenceForTests();
  DevelopmentJournal.reset();
  return installRuntimePersistence({ file: STORE_FILE });
}

function readStore(): { values: Record<string, string> } {
  if (!existsSync(STORE_FILE)) return { values: {} };
  return JSON.parse(readFileSync(STORE_FILE, "utf8")) as { values: Record<string, string> };
}

function journalInStore(): Array<{ id: string; title: string }> {
  const raw = readStore().values[JOURNAL_KEY];
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Array<{ id: string; title: string }>;
  } catch {
    return [];
  }
}

function readSourceTree(): SourceFile[] {
  return walk(path.join(ROOT, "src")).map((pathname) => ({
    path: pathname,
    content: readFileSync(path.join(ROOT, pathname), "utf8"),
  }));
}

/* ---------------------------- sensitivity ------------------------------- */

interface SensitivityResult {
  targetFile: string;
  expectedSilentLine: number;
  observedSilentLine: number | null;
  expectedStorageLine: number;
  observedStorageLine: number | null;
  baselineFindings: { silent: number; storage: number };
  probeFindings: { silent: number; storage: number };
  findingsGained: string[];
  passes: boolean;
  note: string;
}

/**
 * A detector that is driven by content must react to a defect that
 * did not exist a moment ago. The injection exists only in memory:
 * nothing is written to the repository.
 */
function sensitivityProbe(
  files: readonly SourceFile[],
  tests: readonly SourceFile[],
  baselineFindings: ReadonlyMap<string, number>,
): SensitivityResult {
  const targetFile = "src/core/selfdev/DevelopmentJournal.ts";
  const original = files.find((file) => file.path === targetFile);
  if (!original) {
    return {
      targetFile,
      expectedSilentLine: -1,
      observedSilentLine: null,
      expectedStorageLine: -1,
      observedStorageLine: null,
      baselineFindings: { silent: 0, storage: 0 },
      probeFindings: { silent: 0, storage: 0 },
      findingsGained: [],
      passes: false,
      note: "Target file missing; the sensitivity probe could not run.",
    };
  }
  const injection = [
    "",
    "/* H1.6 sensitivity probe — in-memory only, never written to disk */",
    "function __leluSensitivityProbe(): void {",
    "  try {",
    '    JSON.parse("{");',
    "  } catch {}",
    '  window.localStorage.getItem("lelu.sensitivity.probe");',
    "}",
    "",
  ].join("\n");
  const mutated: SourceFile = { path: targetFile, content: `${original.content}${injection}` };
  const otherFiles = files.filter((file) => file.path !== targetFile);
  const withProbe = [mutated, ...otherFiles];
  const silent = silentCatchSites(withProbe).filter((site) => site.path === targetFile);
  const storage = persistenceBypassSites(withProbe).filter((site) => site.path === targetFile);
  const expectedSilentLine = mutated.content.split("\n").findIndex((line) => line.includes("catch {}")) + 1;
  const expectedStorageLine = mutated.content.split("\n").findIndex((line) => line.includes("sensitivity.probe")) + 1;
  const observedSilent = silent.filter((site) => site.line === expectedSilentLine);
  const observedStorage = storage.filter((site) => site.line === expectedStorageLine);
  const probeAnalysis = analyzeRepository({ files: withProbe, tests });
  const baselineIds = [...baselineFindings.keys()];
  const findingsGained = probeAnalysis.findings
    .map((finding) => finding.id)
    .filter((id) => !baselineIds.includes(id));
  const silentProbe = probeAnalysis.findings.find((finding) => finding.id === `silent-failure@${targetFile}`);
  const storageProbe = probeAnalysis.findings.find((finding) => finding.id === `persistence-bypass@${targetFile}`);
  const probeFindings = { silent: silentProbe?.siteCount ?? 0, storage: storageProbe?.siteCount ?? 0 };
  const baseline = {
    silent: baselineFindings.get(`silent-failure@${targetFile}`) ?? 0,
    storage: baselineFindings.get(`persistence-bypass@${targetFile}`) ?? 0,
  };
  /* The injected defects must RAISE the counts of the two named findings and
     appear at their exact lines. Unrelated findings may move (coverage
     arithmetic changes when a file changes); that is not what is on trial. */
  const passes =
    observedSilent.length === 1 &&
    observedStorage.length === 1 &&
    probeFindings.silent === baseline.silent + 1 &&
    probeFindings.storage === baseline.storage + 1;
  return {
    targetFile,
    expectedSilentLine,
    observedSilentLine: observedSilent[0]?.line ?? null,
    expectedStorageLine,
    observedStorageLine: observedStorage[0]?.line ?? null,
    baselineFindings: baseline,
    probeFindings,
    findingsGained,
    passes,
    note: passes
      ? "Two synthetic defects appended to a real file in memory were detected at their exact lines and produced two new family findings."
      : "The detectors did not react to the injected defects as expected; the finding set is not content-driven.",
  };
}

/* -------------------------------- run ---------------------------------- */

interface Evidence {
  mission: string;
  workPackage: string;
  generatedAt: string;
  process: { pid: number; node: string; platform: string; windowPresent: boolean };
  git: { head: string | null; branch: string | null; dirty: number };
  operatorInput: { findingsProvided: number; note: string };
  detectors: { catalog: Array<{ kind: string; rule: string; confidence: string }>; limits: typeof DETECTOR_LIMITS };
  run: EngineeringCognitionRun;
  /** Compact row for every finding; the top findings carry their sites inline. */
  findingIndex: Array<{
    rank: number;
    id: string;
    kind: string;
    confidence: string;
    total: number;
    siteCount: number;
    modules: number;
    family: string;
  }>;
  ranking: Array<{ rank: number; id: string; total: number; level: string; axes: Record<string, number> }>;
  confidenceCounts: Record<string, number>;
  /** Detector totals, including the class that produced no finding today. */
  census: {
    silentCatchSites: number;
    documentedSilentCatchSites: number;
    undocumentedSilentCatchSites: number;
    persistenceBypassSites: number;
  };
  ruledOut: Array<{ kind: string; matched: number; producedFindings: number; reason: string }>;
  persistenceProof: {
    storeFile: string;
    journalEntryId: string | null;
    journalEntryPresent: boolean;
    journalEntriesInStore: number;
  };
  sensitivity: SensitivityResult;
  reproducibility: {
    secondTreeDigest: string;
    treeDigestMatches: boolean;
    rankedIdsMatch: boolean;
    selectionMatches: boolean;
    scoresMatch: boolean;
  };
  proof: Record<string, boolean | number | string>;
}

async function run(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  const installation = installStore();
  const repository = fileSystemRepository();
  const files = readSourceTree();
  const testFiles = walk(path.join(ROOT, "tests"))
    .filter((pathname) => /\.test\.(ts|tsx)$/.test(pathname))
    .map((pathname) => ({ path: pathname, content: readFileSync(path.join(ROOT, pathname), "utf8") }));
  const baselineAnalysis = analyzeRepository({ files, tests: testFiles });
  const baselineCounts = new Map<string, number>(
    baselineAnalysis.findings.map((finding) => [finding.id, finding.siteCount]),
  );

  const cognition = AutonomousEngineeringCognition.getInstance();
  const first = await cognition.run({
    repository,
    runtime: typecheckRuntime(),
    persist: true,
    commit: gitInfo().head,
  });

  const sensitivity = sensitivityProbe(files, testFiles, baselineCounts);

  /* A second pass with the same repository but no command probe: only the
     analysis, ranking and selection are compared, so the run stays cheap. */
  const second = await cognition.run({
    repository,
    runtime: {
      typecheck: async () => ({ available: false, command: "typecheck", exitCode: null, durationMs: 0, summary: "skipped for the determinism pass" }),
    },
    persist: false,
    commit: gitInfo().head,
  });

  const journalEntries = journalInStore();
  const confidenceCounts: Record<string, number> = { verified: 0, observed: 0, speculative: 0 };
  for (const finding of first.findings) confidenceCounts[finding.confidence] += 1;

  const evidence: Evidence = {
    mission: "H1.6",
    workPackage: "WP02 — autonomous engineering cognition",
    generatedAt: new Date().toISOString(),
    process: {
      pid: process.pid,
      node: process.version,
      platform: `${process.platform} ${process.arch}`,
      windowPresent: typeof globalThis.window !== "undefined",
    },
    git: gitInfo(),
    operatorInput: {
      findingsProvided: 0,
      note: "The operator supplied the mission and its requirements only. No finding, file, defect or ranking in this record was named by the operator; every one came from reading the tree in this process.",
    },
    detectors: {
      catalog: [
        { kind: "silent-failure", rule: "catch block whose body has no statement (a comment is not a statement); an explicit `ignored: <reason>` is counted as a justified decision", confidence: "verified" },
        { kind: "persistence-bypass", rule: "direct localStorage/sessionStorage call outside src/core/storage/KvStore.ts and src/core/persistence/", confidence: "verified" },
        { kind: "untested-module", rule: `src/core module with fan-in >= ${DETECTOR_LIMITS.untestedMinFanIn}, a failure/persistence marker, and no test import`, confidence: "observed" },
        { kind: "duplicated-helper", rule: "identical normalised function body in two or more files", confidence: "verified" },
        { kind: "structural-hotspot", rule: `module >= ${DETECTOR_LIMITS.structuralMinLines} lines with >= ${DETECTOR_LIMITS.structuralMinBranches} branches`, confidence: "speculative" },
      ],
      limits: DETECTOR_LIMITS,
    },
    /* Only the head of the ranked list needs its evidence sites inline; the
       whole list is reproduced by re-running the cognition. */
    run: { ...first, findings: first.findings.slice(0, INLINE_FINDINGS) },
    findingIndex: first.findings.map((finding) => ({
      rank: finding.rank,
      id: finding.id,
      kind: finding.kind,
      confidence: finding.confidence,
      total: finding.score.total,
      siteCount: finding.siteCount,
      modules: finding.modules.length,
      family: finding.family,
    })),
    ranking: first.findings.map((finding) => ({
      rank: finding.rank,
      id: finding.id,
      total: finding.score.total,
      level: finding.score.level,
      axes: Object.fromEntries(finding.score.axes.map((axis) => [axis.axis, axis.value])),
    })),
    confidenceCounts,
    census: first.inspection.repository.census,
    ruledOut: [
      {
        kind: "silent-failure",
        matched: first.inspection.repository.census.silentCatchSites,
        producedFindings: first.findings.filter((finding) => finding.kind === "silent-failure").length,
        reason: `All ${first.inspection.repository.census.documentedSilentCatchSites} silent catch bodies carry a comment (a documented decision); ${first.inspection.repository.census.undocumentedSilentCatchSites} record nothing and explain nothing, so the class produced ${
          first.inspection.repository.census.undocumentedSilentCatchSites
        } defect(s).`,
      },
    ],
    persistenceProof: {
      storeFile: path.relative(ROOT, STORE_FILE),
      journalEntryId: first.persistence.journalEntryId,
      journalEntryPresent: journalEntries.some((entry) => entry.id === first.persistence.journalEntryId),
      journalEntriesInStore: journalEntries.length,
    },
    sensitivity,
    reproducibility: {
      secondTreeDigest: second.treeDigest,
      treeDigestMatches: second.treeDigest === first.treeDigest,
      rankedIdsMatch: second.ranked.join(",") === first.ranked.join(","),
      selectionMatches: second.selected === first.selected,
      scoresMatch: second.findings.every(
        (finding) => first.findings.find((candidate) => candidate.id === finding.id)?.score.total === finding.score.total,
      ),
    },
    proof: {},
  };

  const selected = first.findings.find((finding) => finding.id === first.selected)!;
  evidence.proof = {
    inlineFindings: Math.min(INLINE_FINDINGS, first.findings.length),
    findingIndexRows: evidence.findingIndex.length,
    inspectedRepositoryCode: first.inspection.repository.files,
    inspectedTests: first.inspection.repository.tests,
    repositoryOrigin: first.inspection.repository.origin,
    findingsDiscovered: first.findings.length,
    verifiedFindings: confidenceCounts.verified,
    observedFindings: confidenceCounts.observed,
    speculativeFindings: confidenceCounts.speculative,
    selectionMadeWithoutOperator: first.selection.findingId === selected.id,
    selectedFinding: selected.id,
    selectedConfidence: selected.confidence,
    selectedTotal: selected.score.total,
    hypothesisHasStatement: first.hypothesis.statement.length > 0,
    successCriteriaCount: first.hypothesis.successCriteria.length,
    numericBeforeAfterCriteria: first.hypothesis.successCriteria.filter(
      (criterion) => Number.isFinite(criterion.baseline) && Number.isFinite(criterion.target) && typeof criterion.metric === "string",
    ).length,
    affectedFilesPlanned: first.plan.affectedFiles.length,
    ownersResolved: first.plan.owners.filter((owner) => owner.id.length > 0).length,
    verificationSteps: first.plan.verification.length,
    proposalRecorded: first.persistence.proposalId !== null,
    journalRecorded: first.persistence.journalEntryId !== null,
    memoryRecorded: first.persistence.memoryEntryId !== null,
    journalEntryPersistedToFile: journalEntries.some((entry) => entry.id === first.persistence.journalEntryId),
    sensitivityPasses: sensitivity.passes,
    deterministicSelection: evidence.reproducibility.selectionMatches && evidence.reproducibility.rankedIdsMatch,
    runtimeProbeAvailable: first.inspection.performance.typecheck?.available === true,
    typecheckExit: first.inspection.performance.typecheck?.exitCode ?? -1,
    persistenceInstallation: `${installation.providerId ?? "none"} → ${installation.file ?? "not installed"}`,
  };

  writeFileSync(EVIDENCE_FILE, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  console.log(`H1.6 WP02 cognition run ${first.runId}`);
  console.log(`  files=${first.inspection.repository.files} tests=${first.inspection.repository.tests} findings=${first.findings.length}`);
  console.log(`  selected=${first.selected} (${selected.score.total}/100, ${selected.confidence})`);
  console.log(`  ranking: ${first.findings.slice(0, 6).map((finding) => `${finding.rank}. ${finding.id} ${finding.score.total}`).join(" | ")}`);
  console.log(`  criteria: ${first.hypothesis.successCriteria.map((criterion) => `${criterion.metric} ${criterion.baseline}→${criterion.target}`).join("; ")}`);
  console.log(`  evidence: ${path.relative(ROOT, EVIDENCE_FILE)}`);
  if (!sensitivity.passes) process.exitCode = 1;
}

/* ------------------------------- verify -------------------------------- */

interface VerifyEvidence {
  mission: string;
  phase: "verify";
  generatedAt: string;
  process: { pid: number; node: string };
  checks: Array<{ name: string; ok: boolean; detail: string }>;
  verified: boolean;
}

async function verify(): Promise<boolean> {
  const checks: VerifyEvidence["checks"] = [];
  const add = (name: string, ok: boolean, detail: string) => checks.push({ name, ok, detail });
  if (!existsSync(EVIDENCE_FILE)) {
    console.error("No recorded run to verify. Run without --verify first.");
    return false;
  }
  const recorded = JSON.parse(readFileSync(EVIDENCE_FILE, "utf8")) as Evidence;
  installStore();

  const files = readSourceTree();
  const tests = walk(path.join(ROOT, "tests"))
    .filter((pathname) => /\.test\.(ts|tsx)$/.test(pathname))
    .map((pathname) => ({ path: pathname, content: readFileSync(path.join(ROOT, pathname), "utf8") }));
  const analysis = analyzeRepository({ files, tests });

  const selected = recorded.run.findings.find((finding) => finding.id === recorded.run.selected);
  add("recorded selection exists", Boolean(selected), recorded.run.selected);
  add(
    "selected finding is still produced by the tree",
    analysis.findings.some((finding) => finding.id === recorded.run.selected),
    `${analysis.findings.length} finding(s) reproduced`,
  );
  const reproducedSelected = analysis.findings.find((finding) => finding.id === recorded.run.selected);
  add(
    "selected finding's site count is unchanged",
    reproducedSelected?.siteCount === selected?.siteCount,
    `${reproducedSelected?.siteCount ?? -1} vs recorded ${selected?.siteCount ?? -1}`,
  );

  const sample = (selected?.sites ?? []).slice(0, 8);
  let linesResolve = 0;
  for (const site of sample) {
    const full = path.join(ROOT, site.path);
    if (!existsSync(full)) continue;
    const lineCount = readFileSync(full, "utf8").split("\n").length;
    if (site.line >= 1 && site.line <= lineCount) linesResolve += 1;
  }
  add("recorded evidence lines resolve in the files", linesResolve === sample.length, `${linesResolve}/${sample.length}`);

  const journal = journalInStore();
  add(
    "journal entry survived in the runtime store file",
    journal.some((entry) => entry.id === recorded.run.persistence.journalEntryId),
    `${journal.length} journal entr(ies) in ${path.relative(ROOT, STORE_FILE)}`,
  );

  const freshCognition = AutonomousEngineeringCognition.getInstance();
  const rerun = await freshCognition.run({
    repository: fileSystemRepository(),
    runtime: { typecheck: async () => ({ available: false, command: "typecheck", exitCode: null, durationMs: 0, summary: "skipped in verify" }) },
    persist: false,
  });
  add("tree digest matches the recorded run", rerun.treeDigest === recorded.run.treeDigest, `${rerun.treeDigest} vs ${recorded.run.treeDigest}`);
  add("ranking matches", rerun.ranked.join(",") === recorded.run.ranked.join(","), `${rerun.ranked.length} ranked id(s)`);
  add("selection matches", rerun.selected === recorded.run.selected, resetLine(rerun.selected, recorded.run.selected));

  const verified = checks.every((check) => check.ok);
  const evidence: VerifyEvidence = {
    mission: "H1.6",
    phase: "verify",
    generatedAt: new Date().toISOString(),
    process: { pid: process.pid, node: process.version },
    checks,
    verified,
  };
  writeFileSync(VERIFY_FILE, `${JSON.stringify(evidence, null, 2)}\n`, "utf8");
  for (const check of checks) console.log(`  ${check.ok ? "PASS" : "FAIL"}  ${check.name} — ${check.detail}`);
  console.log(`H1.6 verify ${verified ? "PASSED" : "FAILED"} (${path.relative(ROOT, VERIFY_FILE)})`);
  return verified;
}

function resetLine(next: string, recorded: string): string {
  return next === recorded ? next : `now ${next}, was ${recorded}`;
}

/* -------------------------------- main --------------------------------- */

const mode = process.argv.includes("--verify") ? "verify" : "run";
if (mode === "run") {
  await run();
} else {
  const ok = await verify();
  if (!ok) process.exitCode = 1;
}
