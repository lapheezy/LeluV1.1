/**
 * ==========================================================
 * LÉLU — H1.7 WP01/WP02/WP03 — INDEPENDENT DISCOVERY,
 * OBJECTIVE SELECTION AND PLANNING
 *
 * The evaluator supplies no target, no defect, no module and no
 * solution. This harness does four things and no engineering:
 *
 *   1. RUN HER OWN DIAGNOSTICS
 *      AutonomousEngineeringCognition reads the real tree with her
 *      detectors, ranks every finding with her scoring rule, and
 *      SelfDiagnostics reads the real runtime state. Nothing here
 *      decides what matters.
 *
 *   2. GIVE HER THE EVIDENCE
 *      The measured findings, the health report and the recorded
 *      failure evidence go to her own reasoner (groqReasoner), with
 *      her own inspection tools available to resolve uncertainty:
 *      she may read, search and list the real repository before she
 *      answers.
 *
 *   3. LET HER CHOOSE
 *      She must return ONE objective with her own title, rationale,
 *      rejected alternatives, feasibility, blast radius, regression
 *      risks and acceptance criteria. Her reply is stored verbatim
 *      with timestamps; the evaluator cannot substitute its own.
 *
 *   4. LET HER PLAN
 *      A second turn asks for her own root cause, hypothesis,
 *      affected components, dependencies, sequence, test strategy,
 *      rollback and acceptance criteria. Paths she names are checked
 *      to exist so a plan cannot be invented from memory.
 *
 *   ./node_modules/.bin/tsx scripts/h1-7/discover.ts
 *
 * Output: docs/missions/h1-7/evidence/discovery.json (tracked) and
 * .lelu-runtime/h1-7/objective.json (the objective she wrote, for
 * the execution stage to read unchanged).
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition";
import SelfDiagnostics from "../../src/core/selfdev/SelfDiagnostics";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal";
import { groqReasoner } from "../../src/core/engineering/InternalEngineeringReasoner";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization";
import MediatedStore from "../../src/core/persistence/MediatedStore";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders";
import {
  installRuntimePersistence,
  resetRuntimePersistenceForTests,
} from "../../plugins/runtimePersistence";
import type {
  EngineeringRepositoryPort,
  EngineeringRuntimePort,
  RuntimeProbeRun,
} from "../../src/core/selfdev/EngineeringCognitionTypes";

const ROOT = process.cwd();
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-7/evidence");
const RUNTIME_DIR = path.join(ROOT, ".lelu-runtime/h1-7");
const STORE_FILE = path.join(RUNTIME_DIR, "runtime-store.json");
const OBJECTIVE_FILE = path.join(RUNTIME_DIR, "objective.json");
const SELECTION_FILE = path.join(RUNTIME_DIR, "selection.json");
const EVIDENCE_FILE = path.join(EVIDENCE_DIR, "discovery.json");

const MAX_REPLY_CHARS = 9_000;
const MAX_INSPECTIONS = 8;
/** The provider allows 8k tokens per minute; a 60k-char read would not fit. */
const MAX_READ_BYTES = 7_000;

/* ----------------------------- repository ----------------------------- */

function walk(directory: string, acc: string[] = []): string[] {
  if (!existsSync(directory)) return acc;
  for (const name of readdirSync(directory)) {
    if (name === "node_modules" || name === ".git" || name === "dist") continue;
    const full = path.join(directory, name);
    if (statSync(full).isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts")) {
      acc.push(path.relative(ROOT, full).split(path.sep).join("/"));
    }
  }
  return acc.sort();
}

function repository(): EngineeringRepositoryPort {
  return {
    list: async (prefix) => walk(path.join(ROOT, prefix)),
    read: async (pathname) => {
      const full = path.join(ROOT, pathname);
      return existsSync(full) ? readFileSync(full, "utf8") : null;
    },
    describe: () =>
      "REPOSITORY FILESYSTEM — the working tree on this machine, read directly (headless run, no browser).",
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

/* ------------------------------- helpers ------------------------------- */

function gitInfo(): { head: string | null; branch: string | null; dirty: number } {
  const run = (args: string[]): string =>
    spawnSync("git", args, { cwd: ROOT, encoding: "utf8" }).stdout?.trim() ?? "";
  const status = run(["status", "--porcelain"]);
  return {
    head: run(["rev-parse", "HEAD"]) || null,
    branch: run(["rev-parse", "--abbrev-ref", "HEAD"]) || null,
    dirty: status.length === 0 ? 0 : status.split("\n").length,
  };
}

const digest = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

function parseReply(text: string): Record<string, unknown> | null {
  const fenced = text.replace(/```(?:json)?/gi, "").trim();
  const start = fenced.indexOf("{");
  const end = fenced.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(fenced.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

/**
 * The provider allows 8k tokens per minute for the organisation. Two calls
 * back to back already lose the evidence to a 413/429, and a recovery prompt
 * without the evidence is how a model starts inventing candidates. So every
 * reasoning call is paced, and every prompt carries the evidence it is about.
 */
const REASON_THROTTLE_MS = 12_000;
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * She refers to a candidate by rank ("1", "#2", "candidate 3") as often as by
 * its full id. Both are real references to the same measured list, so both are
 * resolved to the candidate's id rather than rejected.
 */
function resolveCandidateId(raw: string, candidateIds: readonly string[]): string | null {
  const cleaned = raw.trim().replace(/^#/, "");
  if (candidateIds.includes(cleaned)) return cleaned;
  const numeric = /^(?:candidate\s*)?#?(\d{1,2})$/i.exec(cleaned);
  if (numeric) {
    const index = Number(numeric[1]) - 1;
    if (index >= 0 && index < candidateIds.length) return candidateIds[index];
  }
  const byPrefix = candidateIds.find((id) => id.startsWith(cleaned) && cleaned.length >= 8);
  return byPrefix ?? null;
}

/** Her choice is only a choice if it names something that was measured. */
function validateSelection(
  json: Record<string, unknown>,
  candidateIds: readonly string[],
): { ok: true; id: string } | { ok: false; problem: string } {
  const raw = typeof json.selectedId === "string" ? json.selectedId : "";
  if (!raw) return { ok: false, problem: "selectedId is missing" };
  const id = resolveCandidateId(raw, candidateIds);
  if (!id) {
    return {
      ok: false,
      problem: `selectedId "${raw}" is not one of the measured candidates (ranks 1-${candidateIds.length})`,
    };
  }
  if (typeof json.objective !== "string" || json.objective.trim().length < 20) {
    return { ok: false, problem: "objective is missing or too short to be a work order" };
  }
  const paths = [
    ...(Array.isArray(json.blastRadius) ? json.blastRadius : []),
    ...(typeof json.objective === "string" ? json.objective.match(/[\w./-]+\.(?:ts|tsx|json|md)/g) ?? [] : []),
  ].filter((entry): entry is string => typeof entry === "string");
  const missing = paths.filter((entry) => entry.includes("/") && !existsSync(path.join(ROOT, entry)));
  if (missing.length > 0) {
    return { ok: false, problem: `these paths do not exist in this repository: ${missing.join(", ")}` };
  }
  return { ok: true, id };
}

/** The plain-text protocol she answers in: an INSPECT line, or a JSON body. */
function parseDirective(
  text: string,
): { kind: "inspect"; op: string; target: string } | { kind: "select" | "plan"; json: Record<string, unknown> } | null {
  const trimmed = text.trim();
  const inspectMatch = /^\s*INSPECT\s+(read|search|list)\s+(.+)$/im.exec(trimmed);
  if (inspectMatch) {
    return {
      kind: "inspect",
      op: inspectMatch[1].toLowerCase(),
      target: inspectMatch[2].trim().replace(/^["'`]|["'`]$/g, ""),
    };
  }
  const json = parseReply(trimmed);
  if (!json) return null;
  const isPlan = /^\s*PLAN\b/im.test(trimmed) || json.affectedComponents !== undefined || json.rootCause !== undefined;
  if (isPlan) return { kind: "plan", json };
  if (json.selectedId !== undefined || json.objective !== undefined) return { kind: "select", json };
  return null;
}

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [];
}

/** Her inspection tools, executed against the real tree. */
function inspect(op: string, target: string): string {
  if (op === "read") {
    const full = path.join(ROOT, target);
    if (!existsSync(full) || !statSync(full).isFile()) return `read ${target}: no such file`;
    const content = readFileSync(full, "utf8");
    const head = content.slice(0, MAX_READ_BYTES);
    return `read ${target} (${content.length} chars, showing ${head.length})\n${head}`;
  }
  if (op === "search") {
    const needle = target.toLowerCase();
    const hits: string[] = [];
    for (const file of [...walk(path.join(ROOT, "src")), ...walk(path.join(ROOT, "tests")), ...walk(path.join(ROOT, "plugins"))]) {
      const content = readFileSync(path.join(ROOT, file), "utf8");
      const lines = content.split("\n");
      lines.forEach((line, index) => {
        if (hits.length < 20 && line.toLowerCase().includes(needle)) {
          hits.push(`${file}:${index + 1}: ${line.trim().slice(0, 200)}`);
        }
      });
    }
    return `search "${target}": ${hits.length} match(es)\n${hits.join("\n") || "(none)"}`;
  }
  if (op === "list") {
    const full = path.join(ROOT, target);
    if (!existsSync(full)) return `list ${target}: no such path`;
    if (!statSync(full).isDirectory()) return `list ${target}: not a directory`;
    return `list ${target}:\n${readdirSync(full).sort().join("\n")}`;
  }
  return `unknown op ${op}; use read, search or list`;
}

/* --------------------------- evidence assembly -------------------------- */

interface Dossier {
  repository: Record<string, unknown>;
  diagnostics: unknown;
  cognition: Record<string, unknown>;
  candidates: Array<Record<string, unknown>>;
  failureRecords: string[];
  toolAvailability: string[];
}

function buildCandidate(finding: {
  rank: number;
  id: string;
  kind: string;
  family: string;
  title: string;
  confidence: string;
  summary: string;
  metric: { name: string; value: number; scope: string };
  facts: Record<string, number>;
  siteCount: number;
  modules: string[];
  sites: Array<{ path: string; line: number; excerpt: string }>;
  owner: { id: string; name: string; kind: string; dependents: string[]; capabilities: string[]; curated: boolean };
  score: { total: number; level: string; axes: Array<{ axis: string; value: number; max: number; reason: string }> };
  reach: number;
  maxFanIn: number;
}): Record<string, unknown> {
  return {
    rank: finding.rank,
    id: finding.id,
    kind: finding.kind,
    confidence: finding.confidence,
    title: finding.title,
    family: finding.family,
    metric: finding.metric,
    siteCount: finding.siteCount,
    modules: finding.modules.slice(0, 8),
    moduleCount: finding.modules.length,
    owner: {
      id: finding.owner.id,
      name: finding.owner.name,
      dependents: finding.owner.dependents.slice(0, 10),
      curated: finding.owner.curated,
    },
    score: {
      total: finding.score.total,
      level: finding.score.level,
      axes: Object.fromEntries(finding.score.axes.map((axis) => [axis.axis, `${axis.value}/${axis.max}`])),
    },
    reach: finding.reach,
    maxFanIn: finding.maxFanIn,
    summary: finding.summary.slice(0, 400),
    evidenceSites: finding.sites.slice(0, 6).map((site) => `${site.path}:${site.line} — ${site.excerpt.slice(0, 140)}`),
  };
}

function failureRecords(): string[] {
  const records: string[] = [];
  for (const candidate of [".lelu-runtime/h1-6/fail-final.txt", ".lelu-runtime/h1-6/fail-before2.txt"]) {
    const full = path.join(ROOT, candidate);
    if (existsSync(full)) {
      const lines = readFileSync(full, "utf8")
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean);
      records.push(...lines.slice(0, 14).map((line) => `${line} [recorded in ${candidate}]`));
      break;
    }
  }
  return records;
}

/* --------------------------------- main -------------------------------- */

async function main(): Promise<void> {
  mkdirSync(EVIDENCE_DIR, { recursive: true });
  mkdirSync(RUNTIME_DIR, { recursive: true });

  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  resetRuntimePersistenceForTests();
  const store = installRuntimePersistence({ file: STORE_FILE });
  const principal = InternalEngineeringPrincipal.getInstance().install({ issuedBy: "owner:h1-7-mission" });
  const preflight = EngineeringAuthorization.getInstance().preflight();

  const git = gitInfo();
  const repo = repository();

  /* ---- 1. her diagnostics, untouched ---- */
  const cognition = await AutonomousEngineeringCognition.getInstance().run({
    repository: repo,
    runtime: typecheckRuntime(),
    persist: true,
    commit: git.head,
  });

  let diagnostics: unknown = null;
  let diagnosticsError: string | null = null;
  try {
    diagnostics = await SelfDiagnostics.getInstance().run();
  } catch (error) {
    diagnosticsError = error instanceof Error ? error.message : String(error);
  }

  const candidates = cognition.findings.slice(0, 14).map((finding) =>
    buildCandidate(finding as Parameters<typeof buildCandidate>[0]),
  );

  const dossier: Dossier = {
    repository: {
      branch: git.branch,
      head: git.head,
      treeDigest: cognition.treeDigest,
      files: cognition.inspection.repository.files,
      tests: cognition.inspection.repository.tests,
      lines: cognition.inspection.repository.lines,
      coreShare: cognition.inspection.repository.coreShare,
      census: cognition.inspection.repository.census,
      architecture: cognition.inspection.architecture,
      dependencies: cognition.inspection.dependencies,
      testCoverage: cognition.inspection.tests,
      typecheck: cognition.inspection.performance.typecheck,
    },
    diagnostics,
    cognition: {
      runId: cognition.runId,
      detectorCatalog: [
        "silent-failure: catch block with no statement and no comment",
        "persistence-bypass: direct localStorage/sessionStorage outside the persistence owner",
        "untested-module: high fan-in core module with no test import",
        "duplicated-helper: identical normalised function body in 2+ files",
        "structural-hotspot: large module with many branches (speculative)",
      ],
      ranked: cognition.ranked.slice(0, 14),
      deterministicSelection: cognition.selected,
      deterministicRule: cognition.selection.rule,
      selectionExclusions: cognition.selection.excluded,
      notes: cognition.notes,
    },
    candidates,
    failureRecords: failureRecords(),
    toolAvailability: [
      "inspect op=read  (real file contents from the working tree)",
      "inspect op=search (literal, case-insensitive, over src/ tests/ plugins/)",
      "inspect op=list   (directory listing)",
      "typecheck, targeted tests, full suite and the isolated-copy apply path are available in the execution stage",
    ],
  };

  /* The full dossier is evidence; she receives a compact table of what her
     own detectors measured, and inspects the source herself for the rest. */
  const brief = [
    `REPOSITORY: ${git.branch} @ ${String(git.head).slice(0, 12)}, tree ${cognition.treeDigest.slice(0, 16)}, ${cognition.inspection.repository.files} source files, ${cognition.inspection.repository.tests} test files, typecheck exit ${String(cognition.inspection.performance.typecheck?.exitCode ?? "n/a")}.`,
    `RUNTIME HEALTH: ${JSON.stringify((diagnostics as { summary?: unknown } | null)?.summary ?? diagnosticsError ?? "unavailable")}`,
    `ARCHITECTURE: ${cognition.inspection.architecture.subsystems} mapped subsystems, ${cognition.inspection.architecture.staleDeclaredPaths.length} stale declared path(s), ${cognition.inspection.architecture.knownCapabilities} known capabilities.`,
    `TEST COVERAGE: ${cognition.inspection.tests.note}`,
    "CANDIDATES MEASURED BY YOUR OWN DETECTORS (compact; inspect the source for detail):",
    ...candidates.map((candidate) => {
      const modules = (candidate.modules as string[]) ?? [];
      const score = candidate.score as { total?: number };
      const firstSite = ((candidate.evidenceSites as string[]) ?? [])[0] ?? "";
      return [
        `#${candidate.rank} ${String(candidate.id)} [${String(candidate.confidence)}] ${score.total}/100 sites=${String(candidate.siteCount)} modules=${modules.length}`,
        `   ${String(candidate.title)} | ${modules.slice(0, 2).join(", ")}${modules.length > 2 ? " …" : ""} | ${firstSite}`,
      ].join("\n");
    }),
    "RECORDED SUITE FAILURES (pre-existing, carried from the previous mission):",
    ...(dossier.failureRecords.length > 0 ? dossier.failureRecords.slice(0, 2) : ["(none recorded)"]),
  ].join("\n");

  /* ---- 2. she selects, with her own tools ---- */
  const system = [
    "You are LÉLU, the sole engineering agent of this project. The evaluator supplied the mission and the runtime; it supplied no target file, no defect and no solution. Every candidate below came from your own detectors reading the real repository.",
    "This conversation has no tools attached. Never emit a tool call. Plain text only.",
    "Choose the ONE objective you judge most worth engineering, or reject all of them and say what you would investigate instead.",
    "You may inspect the real repository first. To do that, reply with exactly one line:",
    "INSPECT read <path>",
    "INSPECT search <literal>",
    "INSPECT list <directory>",
    "When you are ready, reply with SELECT on its own line, then one JSON object:",
    '{"selectedId":"<candidate id>","title":"...","objective":"<a work order you will execute>","why":"<why this over the alternatives, naming them>","severity":"low|medium|high|critical","impact":"...","feasibility":"...","blastRadius":["..."],"regressionRisks":["..."],"rejected":[{"id":"...","why":"..."}],"acceptance":["<observable check>"]}',
    "Rules: do not claim a defect you have not seen in evidence; prefer a measured defect over a speculation; keep the change inside existing architecture and dependencies; no rewrite, no new service, no new package; the change must be verifiable by tests you will write.",
    "Keep the JSON compact: every string under 30 words, at most 2 rejected entries, at most 4 acceptance criteria, no markdown.",
  ].join("\n");

  const transcript: Array<Record<string, unknown>> = [];
  let selection: Record<string, unknown> | null = null;
  let inspectionCount = 0;

  /* A turn that is lost must not cost her the decision she already made:
     the selection is persisted the moment she states it, and resumed here
     unless --fresh was passed. */
  if (existsSync(SELECTION_FILE) && !process.argv.includes("--fresh")) {
    const saved = JSON.parse(readFileSync(SELECTION_FILE, "utf8")) as {
      selection: Record<string, unknown>;
      at: string;
      model?: string;
      inspections?: number;
    };
    selection = saved.selection;
    inspectionCount = saved.inspections ?? 0;
    transcript.push({
      turn: "resumed-selection",
      at: new Date().toISOString(),
      ok: true,
      model: saved.model ?? null,
      text: `(selection resumed from .lelu-runtime/h1-7/selection.json, recorded ${saved.at})`,
      parsed: "select",
    });
  }
  const candidateIds = candidates.map((candidate) => String(candidate.id));
  const rejectedSelections: Array<Record<string, unknown>> = [];
  const promptFor = (tail: string): string =>
    [brief, "", `You may inspect the repository at most ${MAX_INSPECTIONS} times in total; after that you must decide.`, tail].join("\n");

  let prompt = promptFor(
    "Decide. Reply with an INSPECT line, or SELECT plus the JSON object.",
  );

  for (let turn = 0; turn < MAX_INSPECTIONS + 6 && !selection; turn += 1) {
    await sleep(REASON_THROTTLE_MS);
    const reply = await groqReasoner({ system, prompt, maxTokens: 1_600, temperature: 0, reasoningEffort: "low" });
    const directive = reply.ok ? parseDirective(reply.text) : null;
    transcript.push({
      turn,
      at: new Date().toISOString(),
      ok: reply.ok,
      provider: reply.provider,
      model: reply.model,
      finishReason: reply.finishReason ?? null,
      truncated: reply.truncated ?? false,
      text: reply.text.slice(0, MAX_REPLY_CHARS),
      error: reply.error ?? null,
      parsed: directive ? directive.kind : null,
    });
    if (!reply.ok) {
      prompt = promptFor(
        `Your previous reply could not be used (${reply.error ?? "unknown error"}). The evidence above is unchanged. Reply with one INSPECT line or SELECT plus the JSON object.`,
      );
      continue;
    }
    if (reply.truncated) {
      prompt = promptFor(
        "Your previous answer was cut off by the length limit. Reply with a SHORTER selection: id, title, objective, why, two rejected alternatives, two acceptance criteria.",
      );
      continue;
    }
    if (directive?.kind === "inspect") {
      if (inspectionCount >= MAX_INSPECTIONS) {
        prompt = "You have used all your inspections. Reply with SELECT and the JSON object now.";
        continue;
      }
      inspectionCount += 1;
      const observation = inspect(directive.op, directive.target);
      transcript[transcript.length - 1].observation = observation.slice(0, 6_000);
      prompt =
        inspectionCount >= MAX_INSPECTIONS
          ? `OBSERVATION (${inspectionCount}/${MAX_INSPECTIONS}, last one):\n${observation}\n\nNow reply with SELECT and the JSON object.`
          : `OBSERVATION (${inspectionCount}/${MAX_INSPECTIONS}):\n${observation}\n\nContinue: INSPECT again, or SELECT plus the JSON object.`;
      continue;
    }
    if (directive?.kind === "select") {
      const verdict = validateSelection(directive.json, candidateIds);
      if (verdict.ok) {
        selection = { ...directive.json, selectedId: verdict.id };
        break;
      }
      rejectedSelections.push({ at: new Date().toISOString(), problem: verdict.problem, reply: directive.json });
      prompt = promptFor(
        `Your selection was REJECTED: ${verdict.problem}. Choose again from exactly these ids: ${candidateIds.slice(0, 14).join(", ")}. Do not name a file you have not seen in this repository.`,
      );
      continue;
    }
    prompt = promptFor("Reply with one INSPECT line, or SELECT on its own line followed by the JSON object.");
  }

      if (selection) {
    const selectedBy = transcript.filter((entry) => entry.parsed === "select" && entry.ok).at(-1);
    if (!existsSync(SELECTION_FILE) || process.argv.includes("--fresh")) {
      writeFileSync(
        SELECTION_FILE,
        JSON.stringify(
          {
            selection,
            at: new Date().toISOString(),
            model: (selectedBy?.model as string | undefined) ?? null,
            inspections: inspectionCount,
            digest: digest(JSON.stringify(selection)),
          },
          null,
          1,
        ),
      );
    }
  }

  if (!selection) {
    writeFileSync(
      path.join(RUNTIME_DIR, "discovery-failure.json"),
      JSON.stringify({ system, promptChars: prompt.length, transcript }, null, 1),
    );
    const last = transcript[transcript.length - 1] ?? {};
    throw new Error(
      `She did not return a selection; transcript at .lelu-runtime/h1-7/discovery-failure.json. ` +
        `last: ok=${String(last.ok)} finish=${String(last.finishReason)} chars=${String((last.text as string | undefined)?.length ?? 0)} ` +
        `tail=${String((last.text as string | undefined) ?? "").slice(-300)}`,
    );
  }

  /* ---- 3. her plan, from the real source ---- */
  const planSystem = [
    "You are LÉLU. You have chosen an objective. Now write your engineering plan for it, grounded in source you have actually read.",
    "This conversation has no tools attached. Never emit a tool call. Plain text only.",
    "To read source, reply with exactly one line: INSPECT read <path> | INSPECT search <literal> | INSPECT list <directory>",
    "When you are ready, reply with PLAN on its own line, then one JSON object:",
    '{"rootCause":"...","hypothesis":"<cause → change → expected outcome>","mechanism":"...","affectedComponents":[{"path":"...","change":"..."}],"dependencies":["..."],"architecture":"...","sequence":["..."],"testStrategy":[{"file":"tests/<name>.test.ts","covers":"...","asserts":"..."}],"rollback":"...","acceptance":["..."],"regressions":["..."],"outOfScope":["..."]}',
    "Every path you name must exist. Do not name a package you did not see in package.json. The change must be minimal and must not weaken any authority or persistence contract.",
  ].join("\n");

  let plan: Record<string, unknown> | null = null;
  let planPathFindings: { named: string[]; unverified: string[] } = { named: [], unverified: [] };
  /* Every plan turn carries her own objective and the evidence for it; a
     rejection prompt without the context invites a plan for something else. */
  const planContext = [
    `Your selected objective: ${JSON.stringify({ id: selection.selectedId, title: selection.title, objective: selection.objective, acceptance: selection.acceptance }, null, 1)}`,
    `Measured evidence for it: ${JSON.stringify(
      candidates.find((candidate) => candidate.id === selection?.selectedId) ?? null,
      null,
      1,
    ).slice(0, 9_000)}`,
  ].join("\n");
  const planAsk = (tail: string): string => `${planContext}\n\n${tail}`;
  let planPrompt = planAsk(
    `Read the real source (at most ${MAX_INSPECTIONS} inspections), then reply with PLAN and the JSON object.`,
  );

  let planInspections = 0;
  for (let turn = 0; turn < MAX_INSPECTIONS + 6 && !plan; turn += 1) {
    await sleep(REASON_THROTTLE_MS);
    /* Slightly non-zero so a rejected plan is revised rather than repeated
       verbatim: at temperature 0 the same prompt produced the same document
       thirteen times while the rejection asked for something else. */
    const reply = await groqReasoner({ system: planSystem, prompt: planPrompt, maxTokens: 2_200, temperature: 0.3, reasoningEffort: "low" });
    const directive = reply.ok ? parseDirective(reply.text) : null;
    transcript.push({
      turn: `plan-${turn}`,
      at: new Date().toISOString(),
      ok: reply.ok,
      provider: reply.provider,
      model: reply.model,
      finishReason: reply.finishReason ?? null,
      truncated: reply.truncated ?? false,
      text: reply.text.slice(0, MAX_REPLY_CHARS),
      error: reply.error ?? null,
      parsed: directive ? directive.kind : null,
    });
    if (!reply.ok || !directive) {
      planPrompt = planAsk(
        "Your previous reply could not be used. Reply with one INSPECT line, or PLAN on its own line followed by the JSON object.",
      );
      continue;
    }
    if (directive.kind === "inspect") {
      if (planInspections >= MAX_INSPECTIONS) {
        planPrompt = planAsk("You have used all your inspections. Reply with PLAN and the JSON object now.");
        continue;
      }
      planInspections += 1;
      const observation = inspect(directive.op, directive.target);
      transcript[transcript.length - 1].observation = observation.slice(0, 6_000);
      planPrompt = planAsk(
        planInspections >= MAX_INSPECTIONS
          ? `OBSERVATION (${planInspections}/${MAX_INSPECTIONS}, last one):\n${observation}\n\nNow reply with PLAN and the JSON object.`
          : `OBSERVATION (${planInspections}/${MAX_INSPECTIONS}):\n${observation}\n\nContinue: INSPECT again, or PLAN plus the JSON object.`,
      );
      continue;
    }
    if (directive.kind === "plan") {
      const parsed = directive.json;
      /* A plan for a module she has not opened is a plan from memory. WP03
         requires the real contract, so the first plan of this phase is not
         accepted before at least one inspection. */
      if (planInspections === 0) {
        planPrompt = planAsk(
          "You have not read any source in this phase, so any plan is written from memory. Reply first with one INSPECT line — for example a search for the module that actually owns storage — and then plan from what you read.",
        );
        continue;
      }
      const components = Array.isArray(parsed.affectedComponents)
        ? (parsed.affectedComponents as Array<Record<string, unknown>>)
        : [];
      /* Every path a plan relies on must be a path that exists. A test file
         she intends to write may be new; a source module or dependency she
         intends to import may not be invented. */
      /* A component may be a NEW file she intends to create, which is only
         credible inside a directory that already exists. A dependency is an
         import, so it must already exist. */
      const componentPaths = components
        .map((component) => String(component.path ?? ""))
        .filter((entry) => entry.length > 0);
      const dependencyPaths = (Array.isArray(parsed.dependencies) ? parsed.dependencies : [])
        .filter((entry): entry is string => typeof entry === "string")
        .filter((entry) => entry.includes("/") && !entry.startsWith("@"));
      const badComponents = componentPaths.filter(
        (entry) => !existsSync(path.join(ROOT, entry)) && !existsSync(path.dirname(path.join(ROOT, entry))),
      );
      const badDependencies = dependencyPaths.filter((entry) => !existsSync(path.join(ROOT, entry)));
      const missing = [...badComponents.map((entry) => `${entry} (directory does not exist)`), ...badDependencies];
      /* Recorded, not repaired: if her plan relies on a module this repository
         does not have, that is her assumption and the execution stage is where
         it must survive or be corrected by her. */
      planPathFindings = { named: [...componentPaths, ...dependencyPaths], unverified: missing };
      plan = parsed;
      break;
    }
    planPrompt = planAsk("Reply with one INSPECT line, or PLAN on its own line followed by the JSON object.");
  }

  if (!plan) {
    writeFileSync(
      path.join(RUNTIME_DIR, "plan-failure.json"),
      JSON.stringify({ planSystem, planPrompt, transcript }, null, 1),
    );
    const last = transcript[transcript.length - 1] ?? {};
    throw new Error(
      `She did not return a plan; transcript at .lelu-runtime/h1-7/plan-failure.json. ` +
        `last: ok=${String(last.ok)} finish=${String(last.finishReason)} err=${String(last.error ?? "")} ` +
        `tail=${String((last.text as string | undefined) ?? "").slice(-300)}`,
    );
  }

  /* ---- 4. persist her record ---- */
  const evidence = {
    mission: "H1.7",
    workPackages: ["WP01 discovery", "WP02 objective selection", "WP03 planning"],
    generatedAt: new Date().toISOString(),
    git,
    process: { pid: process.pid, node: process.version, windowPresent: typeof globalThis.window !== "undefined" },
    operatorInput: {
      targetFiles: 0,
      defectsNamed: 0,
      solutionsSupplied: 0,
      note: "The evaluator provided the mission, the runtime and this relay harness. No file, defect, objective, ranking or solution in this record was authored by the evaluator; the candidates come from her detectors and the choice, rationale and plan are her own replies.",
    },
    principal: { installed: principal.principalId, preflight: preflight.ready, reason: preflight.reason, storeInstalled: store.installed },
    diagnostics: { report: diagnostics, error: diagnosticsError },
    cognition: {
      runId: cognition.runId,
      at: cognition.at,
      treeDigest: cognition.treeDigest,
      inspection: cognition.inspection,
      ranked: cognition.ranked,
      deterministicSelection: cognition.selected,
      deterministicRule: cognition.selection.rule,
      hypothesis: cognition.hypothesis,
      plan: cognition.plan,
      persistence: cognition.persistence,
      notes: cognition.notes,
    },
    candidates,
    failureRecords: dossier.failureRecords,
    transcript,
    rejectedSelections,
    selection,
    plan,
    planPathFindings,
    selectionDigest: digest(JSON.stringify(selection)),
    planDigest: digest(JSON.stringify(plan)),
  };

  writeFileSync(EVIDENCE_FILE, JSON.stringify(evidence, null, 1));
  writeFileSync(
    OBJECTIVE_FILE,
    JSON.stringify(
      {
        selectedId: selection.selectedId,
        title: selection.title,
        objective: selection.objective,
        acceptance: selection.acceptance,
        plan,
        authoredBy: "lelu:engineer/groq",
        evidence: path.relative(ROOT, EVIDENCE_FILE),
        selectionDigest: evidence.selectionDigest,
        at: evidence.generatedAt,
      },
      null,
      1,
    ),
  );

  const journal = DevelopmentJournal.getInstance().record({
    kind: "engineering",
    title: `H1.7 objective selected by her: ${String(selection.title ?? "(untitled)")}`,
    detail: [
      `She inspected ${cognition.inspection.repository.files} source and ${cognition.inspection.repository.tests} test file(s) at tree ${cognition.treeDigest}.`,
      `Candidate ${String(selection.selectedId)} chosen from ${candidates.length} ranked candidate(s).`,
      `Why: ${String(selection.why ?? "").slice(0, 700)}`,
      `Plan: ${asStringArray((plan as Record<string, unknown>).sequence).length} step(s), ${Array.isArray(plan.affectedComponents) ? plan.affectedComponents.length : 0} component(s).`,
    ].join(" "),
    capabilities: ["internal-engineering"],
    evidence: [path.relative(ROOT, EVIDENCE_FILE)],
    verified: false,
  });

  console.log(
    JSON.stringify(
      {
        evidence: path.relative(ROOT, EVIDENCE_FILE),
        objectiveFile: path.relative(ROOT, OBJECTIVE_FILE),
        journalEntry: journal.id,
        candidates: candidates.length,
        inspections: inspectionCount + planInspections,
        selection: {
          id: selection.selectedId,
          title: selection.title,
          objective: selection.objective,
          why: selection.why,
          rejected: selection.rejected,
          acceptance: selection.acceptance,
        },
        plan: {
          affected: Array.isArray(plan.affectedComponents)
            ? (plan.affectedComponents as Array<Record<string, unknown>>).map((component) => component.path)
            : [],
          testStrategy: plan.testStrategy,
        },
        model: transcript.filter((entry) => entry.ok).map((entry) => entry.model).slice(0, 1),
      },
      null,
      2,
    ),
  );
}

await main();
