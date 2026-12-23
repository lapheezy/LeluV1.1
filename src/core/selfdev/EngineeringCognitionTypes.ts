/**
 * ==========================================================
 * LÉLU
 * ENGINEERING COGNITION — types
 *
 * The vocabulary of one act of engineering self-inspection:
 *
 *   EVIDENCE SITE  a place in HER real source, with a line and
 *                  an excerpt, that a detector found by reading
 *                  the file — never a hand-written claim.
 *   FINDING        a measured weakness, with the confidence
 *                  class that says what the evidence supports:
 *                    verified     mechanically reproduced from
 *                                 the code at run time
 *                    observed     a measured metric, no proven
 *                                 functional failure
 *                    speculative  a structural inference
 *   HYPOTHESIS     cause → change → expected outcome, plus
 *                  success criteria that have a numeric baseline
 *                  and target, and a falsification condition.
 *   PLAN           affected files, existing subsystem owners,
 *                  risks, dependencies and verification steps.
 *   RUN            the whole record: inspection, findings,
 *                  ranking arithmetic, selection, hypothesis,
 *                  plan and where it was persisted.
 *
 * Nothing in this file imports a service, so the types stay
 * usable from tests, the Node evidence harness and the browser
 * alike.
 * ==========================================================
 */

export type FindingKind =
  | "silent-failure"
  | "persistence-bypass"
  | "untested-module"
  | "duplicated-helper"
  | "structural-hotspot";

/**
 * What the evidence actually supports.
 *
 * `verified` is reserved for a defect that the detector
 * reproduces from the bytes on disk (an empty catch body, a
 * direct storage call). `observed` is a real measurement whose
 * consequence is not proven (an untested module is a risk, not
 * a failure). `speculative` is a structural inference and is
 * never selected while a non-speculative candidate exists.
 */
export type EvidenceConfidence = "verified" | "observed" | "speculative";

export interface EvidenceSite {
  path: string;
  line: number;
  /** The real source line, trimmed and bounded. */
  excerpt: string;
  /** For a catch site: the comment that was the whole body, if any. */
  comment?: string | null;
  /** For a catch site: the body carries a comment, so the decision is
   *  documented. Only undocumented silent catches are treated as defects. */
  justified?: boolean;
  /** For a storage site: the key literal when one is written in place. */
  key?: string | null;
  /** For a storage site: the key expression (constant or literal) as written. */
  keyExpression?: string | null;
}

export interface FindingMetric {
  name: string;
  value: number;
  scope: string;
}

export interface SubsystemOwner {
  /** ArchitectureMap id, or a directory family when the map does not cover it. */
  id: string;
  name: string;
  kind: string;
  /** Subsystems that depend on this one, from the map's real edges. */
  dependents: string[];
  /** Capability ids the map says this subsystem provides. */
  capabilities: string[];
  /** Files in the finding that the owner actually contains. */
  matchedFiles: string[];
  /** True when the owner came from the curated map, not a directory guess. */
  curated: boolean;
}

export interface ScoreAxis {
  axis: "severity" | "impact" | "feasibility" | "dependencies";
  value: number;
  max: number;
  /** Every measured input used, so the number can be recomputed. */
  inputs: Record<string, number>;
  reason: string;
}

export interface FindingScore {
  total: number;
  level: "low" | "medium" | "high" | "critical";
  axes: ScoreAxis[];
}

export interface RepositoryFinding {
  /** Stable across runs for the same tree: `<kind>@<family>`. */
  id: string;
  kind: FindingKind;
  /** The directory family the sites belong to, e.g. `src/core/voice`. */
  family: string;
  title: string;
  confidence: EvidenceConfidence;
  confidenceReason: string;
  summary: string;
  metric: FindingMetric;
  /** Every measured number the hypothesis and scoring rely on. */
  facts: Record<string, number>;
  sites: EvidenceSite[];
  /** Total sites found, even when `sites` is capped for the record. */
  siteCount: number;
  modules: string[];
  /** Source modules that transitively import an affected module. */
  reach: number;
  maxFanIn: number;
  coreShare: number;
  owner: SubsystemOwner;
  score: FindingScore;
  rank: number;
}

export interface SuccessCriterion {
  metric: string;
  baseline: number;
  target: number;
  unit: string;
  /** The exact procedure that produces the after-value. */
  method: string;
}

export interface Hypothesis {
  /** What is wrong and why, in terms of the measured evidence. */
  statement: string;
  /** The causal mechanism, not a restatement. */
  mechanism: string;
  proposedSolution: string;
  expectedOutcome: string;
  successCriteria: SuccessCriterion[];
  /** What observation would prove this hypothesis wrong. */
  falsification: string;
  assumptions: string[];
}

export interface PlannedFile {
  path: string;
  sites: number;
  lines: number[];
  role: string;
}

export interface PlanRisk {
  risk: string;
  severity: "low" | "medium" | "high";
  evidence: string;
}

export interface VerificationStep {
  command: string;
  expectation: string;
}

export interface ImplementationPlan {
  findingId: string;
  title: string;
  owners: SubsystemOwner[];
  affectedFiles: PlannedFile[];
  existingSystems: string[];
  risks: PlanRisk[];
  dependencies: string[];
  verification: VerificationStep[];
  outOfScope: string[];
  estimatedSites: number;
}

export interface RuntimeProbeRun {
  available: boolean;
  command: string;
  exitCode: number | null;
  durationMs: number;
  summary: string;
}

export interface RepositoryInspection {
  origin: string;
  files: number;
  tests: number;
  bytes: number;
  lines: number;
  /** Files under src/core, as a share of the inspected source. */
  coreShare: number;
  /** Detector totals, including the classes that produced NO finding. */
  census: {
    silentCatchSites: number;
    documentedSilentCatchSites: number;
    undocumentedSilentCatchSites: number;
    persistenceBypassSites: number;
  };
}

export interface ArchitectureInspection {
  subsystems: number;
  declaredFiles: number;
  /** Declared paths that no longer exist in the inspected tree. */
  staleDeclaredPaths: string[];
  knownCapabilities: number;
}

export interface DependencyInspection {
  readable: boolean;
  runtime: string[];
  development: string[];
  note: string;
}

export interface TestInspection {
  files: number;
  /** Modules imported directly by at least one test file. */
  coveredModules: number;
  note: string;
}

export interface PerformanceInspection {
  scanMs: number;
  filesPerSecond: number;
  typecheck: RuntimeProbeRun | null;
  note: string;
}

export interface CognitionInspection {
  repository: RepositoryInspection;
  architecture: ArchitectureInspection;
  dependencies: DependencyInspection;
  tests: TestInspection;
  performance: PerformanceInspection;
}

export interface SelectionRecord {
  findingId: string;
  rule: string;
  considered: number;
  excluded: Array<{ id: string; reason: string }>;
  reason: string;
}

export interface PersistenceRecord {
  proposalId: string | null;
  proposalReused: boolean;
  journalEntryId: string | null;
  memoryEntryId: string | null;
  failures: string[];
}

export interface EngineeringCognitionRun {
  runId: string;
  at: number;
  /** Git HEAD when the harness knows it; absent in the browser. */
  commit: string | null;
  /** Digest of the inspected tree, so a re-run can prove it saw the same code. */
  treeDigest: string;
  inspection: CognitionInspection;
  findings: RepositoryFinding[];
  ranked: string[];
  selection: SelectionRecord;
  selected: string;
  hypothesis: Hypothesis;
  plan: ImplementationPlan;
  persistence: PersistenceRecord;
  notes: string[];
}

/** The minimal repository surface the cognition needs. */
export interface EngineeringRepositoryPort {
  /** Files under `prefix` (e.g. "src"), workspace-relative, forward slashes. */
  list(prefix: string): Promise<string[]>;
  /** File content, or null when this runtime cannot read it. */
  read(path: string): Promise<string | null>;
  /** A short description of where the bytes came from. */
  describe(): Promise<string> | string;
}

/** A whitelisted runtime command: the same four SourceAccess offers. */
export interface EngineeringRuntimePort {
  typecheck(): Promise<RuntimeProbeRun>;
}
