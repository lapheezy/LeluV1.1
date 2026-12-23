/**
 * ==========================================================
 * H1.12 — PROVIDER-INDEPENDENT ENGINEERING SESSION
 *
 * One autonomous engineering mission, six stages, each one
 * checkpointed before and after it runs:
 *
 *   discover → select → plan (grounded) → implement → apply → verify
 *
 * The point is that a real SIGKILL between any two stages, or in
 * the middle of one, leaves a record that a fresh process can
 * reconcile against the actual repository instead of trusting it.
 *
 *   ./node_modules/.bin/tsx scripts/h1-12/session.ts --stage=discover
 *   ./node_modules/.bin/tsx scripts/h1-12/session.ts --resume
 *   ./node_modules/.bin/tsx scripts/h1-12/session.ts --fresh
 *
 * Her work is hers: this file routes her objective to her workflow,
 * applies the result through the real apply path, and records what
 * her own detectors say afterwards. It does not choose, plan or edit.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

import AutonomousEngineeringCognition from "../../src/core/selfdev/AutonomousEngineeringCognition";
import SelfDiagnostics from "../../src/core/selfdev/SelfDiagnostics";
import ArchitectureMap from "../../src/core/selfdev/ArchitectureMap";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal";
import { analyzeRepository, type SourceFile } from "../../src/core/selfdev/RepositoryAnalyzers";
import { groundPlan } from "../../src/core/selfdev/PlanGrounding";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization";
import { runInternalEngineering } from "../../src/core/engineering/InternalEngineeringWorkflow";
import ExecutionAuthority from "../../src/core/access/ExecutionAuthority";
import ExecutionAuditLog from "../../src/core/autonomy/ExecutionAuditLog";
import AutonomousExecutionRuntime, { intentKeyFor, type ExecutionPlan } from "../../src/core/autonomy/AutonomousExecutionRuntime";
import MediatedStore from "../../src/core/persistence/MediatedStore";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders";
import { installRuntimePersistence, resetRuntimePersistenceForTests } from "../../plugins/runtimePersistence";
import { createIsolatedCopyFactory } from "../../plugins/isolatedCopy";
import { createNodeEngineerAdapter } from "../../plugins/nodeAdapters";
import { applyPersistedRun, revertAppliedRun } from "../../plugins/engineeringApply";
import type { PersistenceDomainId } from "../../src/core/persistence/domainInventory";
import type {
  EngineeringRepositoryPort,
  EngineeringRuntimePort,
  RuntimeProbeRun,
} from "../../src/core/selfdev/EngineeringCognitionTypes";
import {
  STAGE_ORDER,
  beginStage,
  finishStage,
  gitSnapshot,
  readSession,
  reconcileTargets,
  sha256,
  stageStatus,
  witnessFiles,
  writeSession,
  type StageId,
  type SessionState,
} from "./lib/session-state.ts";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime/h1-12");
const STORE_FILE = path.join(RUNTIME, "runtime-store.json");
const SESSION_FILE = path.join(RUNTIME, "session.json");
const PERSIST_ROOT = path.join(RUNTIME, "engineering");
const EVIDENCE = path.join(ROOT, "docs/missions/h1-12/evidence");

/**
 * The reasoning rungs, in policy order: local first, then the cloud accounts.
 * H1.8 imported `groqReasoner` directly and that one rung was the mission's
 * single point of failure. `LELU_ALLOW_CLOUD=0` restricts this run to the
 * zero-credential local path, which is how local independence is proven.
 */
const reasoning = createReasoningRouter({
  allowCloud: process.env.LELU_ALLOW_CLOUD !== "0",
  ...(process.env.LELU_LOCAL_MODEL ? { localModel: process.env.LELU_LOCAL_MODEL } : {}),
});
const reason = reasoning.reason;

const MAX_INSPECTIONS = 6;
/**
 * Pause between reasoning turns. H1.8 needed 12s because Groq's free tier
 * rate-limited consecutive calls. A local rung has no such limit, and paying
 * twelve seconds a turn for nothing would make a CPU-only run last hours.
 */
const THROTTLE_MS = Number(process.env.LELU_REASON_THROTTLE_MS ?? 12_000);
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

const argv = process.argv.slice(2);
const stageArg = argv.find((entry) => entry.startsWith("--stage="))?.split("=")[1] as StageId | undefined;
const isResume = argv.includes("--resume");
const isFresh = argv.includes("--fresh");
/**
 * A named point at which this process kills ITSELF with SIGKILL.
 *
 * Not a simulated flag and not a thrown error: the same signal the kernel
 * sends when a machine dies. The recovery driver starts a run with one
 * boundary named, waits for the process to die, then resumes in a NEW process
 * and checks what actually survived on disk.
 */
const killAt = argv.find((entry) => entry.startsWith("--kill-at="))?.split("=")[1];

function boundary(name: string, detail: Record<string, unknown> = {}): void {
  if (killAt !== name) return;
  try {
    mkdirSync(RUNTIME, { recursive: true });
    writeFileSync(
      path.join(RUNTIME, `killpoint-${name}.json`),
      JSON.stringify({ at: new Date().toISOString(), boundary: name, pid: process.pid, argv, detail }, null, 1),
    );
  } catch {
    /* the kill matters more than the marker */
  }
  console.error(`[h1-12] boundary "${name}" reached in pid ${process.pid} — SIGKILL`);
  process.kill(process.pid, "SIGKILL");
}

/* ------------------------------- tree -------------------------------- */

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

const read = (relative: string): SourceFile => ({
  path: relative,
  content: readFileSync(path.join(ROOT, relative), "utf8"),
});

function sourceFiles(): SourceFile[] {
  return walk(path.join(ROOT, "src")).map(read);
}

function testFiles(): SourceFile[] {
  return walk(path.join(ROOT, "tests")).filter((entry) => /\.test\.(ts|tsx)$/.test(entry)).map(read);
}

const repository: EngineeringRepositoryPort = {
  list: async (prefix) => walk(path.join(ROOT, prefix)),
  read: async (relative) => {
    const full = path.join(ROOT, relative);
    return existsSync(full) ? readFileSync(full, "utf8") : null;
  },
  describe: () => "REPOSITORY FILESYSTEM — the working tree, read directly.",
};

const runtime: EngineeringRuntimePort = {
  typecheck: async (): Promise<RuntimeProbeRun> => {
    const started = Date.now();
    const result = spawnSync("npx", ["tsc", "-b", "--force"], { cwd: ROOT, encoding: "utf8", timeout: 600_000 });
    return {
      available: true,
      command: "npx tsc -b --force",
      exitCode: result.status,
      durationMs: Date.now() - started,
      summary: result.status === 0 ? "Workspace typecheck passed." : `${result.stdout ?? ""}${result.stderr ?? ""}`.slice(0, 300),
    };
  },
};

/* ------------------------------ runtime ------------------------------ */

function boot(): { principal: string; preflight: { ready: boolean; reason: string }; store: boolean } {
  mkdirSync(RUNTIME, { recursive: true });
  mkdirSync(EVIDENCE, { recursive: true });
  resetDefaultPersistenceProvidersForTests();
  MediatedStore.resetForTests();
  resetRuntimePersistenceForTests();
  ExecutionAuditLog.resetForTests();
  const store = installRuntimePersistence({ file: STORE_FILE });
  const principal = InternalEngineeringPrincipal.getInstance().install({ issuedBy: "owner:h1-12-mission" });
  const preflight = EngineeringAuthorization.getInstance().preflight();
  return { principal: principal.principalId, preflight, store: store.installed };
}

/* --------------------------- reasoner protocol ----------------------- */

function parseJson(text: string): Record<string, unknown> | null {
  const body = text.replace(/```(?:json)?/gi, "").trim();
  const start = body.indexOf("{");
  const end = body.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(body.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function directive(text: string): { kind: "inspect"; op: string; target: string } | { kind: "claim"; json: Record<string, unknown> } | null {
  /* She copied the instruction's placeholder verbatim ("read|search|list"),
     which a single-verb pattern rejected, and the turn was wasted. Accept the
     menu as written, and a bare path as a read. */
  const inspect = /^\s*INSPECT\s+(read\s*\|\s*search\s*\|\s*list|read|search|list)\s+(.+)$/im.exec(text);
  if (inspect) {
    const verb = inspect[1].toLowerCase().split("|")[0].trim();
    return { kind: "inspect", op: verb, target: inspect[2].trim().replace(/^["'`<]|["'`>]$/g, "") };
  }
  const bare = /^\s*INSPECT\s+([\w./@-]+\.[a-z]+)\s*$/im.exec(text);
  if (bare) return { kind: "inspect", op: "read", target: bare[1] };
  const json = parseJson(text);
  return json ? { kind: "claim", json } : null;
}

function inspect(op: string, target: string): string {
  if (op === "read") {
    const full = path.join(ROOT, target);
    if (!existsSync(full) || !statSync(full).isFile()) return `read ${target}: no such file`;
    const content = readFileSync(full, "utf8");
    return `read ${target} (${content.length} chars)\n${content.slice(0, 7_000)}`;
  }
  if (op === "search") {
    const needle = target.toLowerCase();
    const hits: string[] = [];
    for (const file of [...sourceFiles(), ...testFiles()]) {
      file.content.split("\n").forEach((line, index) => {
        if (hits.length < 20 && line.toLowerCase().includes(needle)) {
          hits.push(`${file.path}:${index + 1}: ${line.trim().slice(0, 180)}`);
        }
      });
    }
    return `search "${target}": ${hits.length}\n${hits.join("\n") || "(none)"}`;
  }
  if (op === "list") {
    const full = path.join(ROOT, target);
    if (!existsSync(full) || !statSync(full).isDirectory()) return `list ${target}: not a directory`;
    return `list ${target}:\n${readdirSync(full).sort().join("\n")}`;
  }
  return "unknown op";
}

/* ------------------------------ discovery ---------------------------- */

interface Candidate {
  rank: number;
  id: string;
  kind: string;
  title: string;
  score: number;
  confidence: string;
  siteCount: number;
  modules: string[];
  subsystems: string[];
  owner: string;
  sharedAuthority: string | null;
}

const SHARED_AUTHORITY: Record<string, string> = {
  "persistence-bypass": "src/core/persistence/MediatedStore.ts",
  "silent-failure": "src/core/observability/Telemetry.ts",
  "duplicated-helper": "src/core/util/index.ts",
};

function subsystemOf(relative: string): string {
  try {
    const found = ArchitectureMap.getInstance().findByFile(relative);
    return found?.name ?? path.dirname(relative).split("/").slice(0, 3).join("/");
  } catch {
    return path.dirname(relative).split("/").slice(0, 3).join("/");
  }
}

/* -------------------------------- stages ----------------------------- */

async function stageDiscover(state: SessionState): Promise<string> {
  const files = sourceFiles();
  const tests = testFiles();
  const analysis = analyzeRepository({ files, tests });
  const cognition = await AutonomousEngineeringCognition.getInstance().run({
    repository,
    runtime,
    persist: true,
    commit: gitSnapshot(ROOT).head,
  });

  let diagnostics: unknown = null;
  try {
    diagnostics = await SelfDiagnostics.getInstance().run();
  } catch (error) {
    diagnostics = { error: error instanceof Error ? error.message : String(error) };
  }

  const candidates: Candidate[] = cognition.findings.slice(0, 14).map((finding) => {
    const subsystems = [...new Set(finding.modules.map(subsystemOf))];
    return {
      rank: finding.rank,
      id: finding.id,
      kind: finding.kind,
      title: finding.title,
      score: finding.score.total,
      confidence: finding.confidence,
      siteCount: finding.siteCount,
      modules: finding.modules.slice(0, 8),
      subsystems,
      owner: finding.owner.name,
      sharedAuthority: SHARED_AUTHORITY[finding.kind] ?? null,
    };
  });

  /* Groups of findings that share an authority: the shape of cross-subsystem work. */
  const byAuthority = new Map<string, Candidate[]>();
  for (const candidate of candidates) {
    if (!candidate.sharedAuthority) continue;
    const list = byAuthority.get(candidate.sharedAuthority) ?? [];
    list.push(candidate);
    byAuthority.set(candidate.sharedAuthority, list);
  }
  const clusters = [...byAuthority.entries()].map(([authority, group]) => ({
    authority,
    findings: group.length,
    sites: group.reduce((total, entry) => total + entry.siteCount, 0),
    subsystems: [...new Set(group.flatMap((entry) => entry.subsystems))].slice(0, 12),
    findingsIds: group.map((entry) => entry.id).slice(0, 8),
  }));

  const evidence = {
    mission: "H1.12",
    kind: "discovery (alias-aware)",
    generatedAt: new Date().toISOString(),
    tree: {
      files: files.length,
      tests: tests.length,
      digest: cognition.treeDigest,
      aliases: ["@og → src/og"],
      unresolvedImports: analysis.graph.unresolved.slice(0, 10),
      unresolvedCount: analysis.graph.unresolved.length,
    },
    diagnostics,
    census: analysis.census,
    findings: analysis.findings.length,
    candidates,
    clusters,
    deterministicSelection: cognition.selected,
    selectionRule: cognition.selection.rule,
    persistence: cognition.persistence,
  };
  const file = path.join(EVIDENCE, "discovery.json");
  writeFileSync(file, JSON.stringify(evidence, null, 1));
  state.objective = { candidates, clusters } as unknown as Record<string, unknown>;
  return `discovered ${analysis.findings.length} finding(s); ${candidates.length} ranked; ${clusters.length} shared-authority cluster(s)`;
}

async function stageSelect(state: SessionState): Promise<string> {
  const candidates = ((state.objective?.candidates as Candidate[] | undefined) ?? []).slice();
  const clusters = (state.objective?.clusters as Array<Record<string, unknown>> | undefined) ?? [];
  if (candidates.length === 0) throw new Error("No candidates: run the discover stage first.");

  const ids = candidates.map((candidate) => candidate.id);
  const brief = [
    `REPOSITORY: ${gitSnapshot(ROOT).head?.slice(0, 12)} · ${sourceFiles().length} source · ${testFiles().length} test file(s).`,
    "CANDIDATES (your detectors, alias-aware graph):",
    ...candidates.map(
      (candidate) =>
        `#${candidate.rank} ${candidate.id} [${candidate.confidence}] ${candidate.score}/100 sites=${candidate.siteCount}\n   ${candidate.title}\n   subsystems: ${candidate.subsystems.join(", ")}\n   shared authority: ${candidate.sharedAuthority ?? "—"}`,
    ),
    "SHARED-AUTHORITY CLUSTERS (findings that converge on one module):",
    ...clusters.map((cluster) => `- ${String(cluster.authority)} · ${String(cluster.findings)} finding(s) · ${String(cluster.sites)} site(s) · subsystems: ${(cluster.subsystems as string[]).join(", ")}`),
    "This mission needs work whose real resolution spans at least two production subsystems, not one module and its test.",
  ].join("\n");

  const system = [
    "You are LÉLU, the sole engineering agent. The evaluator supplied the mission and the runtime; it supplied no target, defect or solution.",
    "No tools are attached to this conversation. Never emit a tool call. Plain text only.",
    "Choose ONE objective you judge most worth engineering. Prefer work that requires coordinated change across at least two production subsystems, with a shared authority identified, and that you can verify with tests.",
    `You may inspect the repository at most ${MAX_INSPECTIONS} times: reply with one line INSPECT read|search|list <target>.`,
    "When ready, reply with SELECT on its own line, then one JSON object:",
    '{"selectedId":"...","title":"...","objective":"<a work order you will execute>","why":"<why this over the alternatives, naming them>","subsystems":["<the production subsystems the change spans>"],"sharedAuthority":"<module both sides must go through>","coordination":"<what must change in each subsystem and how they meet>","feasibility":"...","blastRadius":["..."],"regressionRisks":["..."],"rejected":[{"id":"...","why":"..."}],"acceptance":["<observable check>"]}',
    "Keep every string under 30 words; at most 2 rejected entries; at most 4 acceptance criteria.",
    "Do not claim a defect you have not seen in evidence. Do not name a file you have not seen. No new package, no rewrite.",
  ].join("\n");

  let prompt = `${brief}\n\nDecide now.`;
  let selection: Record<string, unknown> | null = null;
  let inspections = 0;
  const transcript: Array<Record<string, unknown>> = [];
  const rejected: Array<Record<string, unknown>> = [];

  for (let turn = 0; turn < MAX_INSPECTIONS + 6 && !selection; turn += 1) {
    await sleep(THROTTLE_MS);
    const reply = await reason({ system, prompt, maxTokens: 1_600, temperature: 0.2, reasoningEffort: "low" });
    const parsed = reply.ok ? directive(reply.text) : null;
    transcript.push({
      turn,
      at: new Date().toISOString(),
      ok: reply.ok,
      model: reply.model,
      finishReason: reply.finishReason ?? null,
      text: reply.text.slice(0, 8_000),
      error: reply.error ?? null,
      parsed: parsed?.kind ?? null,
      observation: null,
    });
    if (!reply.ok) {
      prompt = `${brief}\n\nYour previous reply failed (${reply.error ?? "unknown"}). Reply with INSPECT or SELECT+JSON.`;
      continue;
    }
    if (parsed?.kind === "inspect") {
      if (inspections >= MAX_INSPECTIONS) {
        prompt = `${brief}\n\nAll inspections used. Reply with SELECT and the JSON object.`;
        continue;
      }
      inspections += 1;
      const observation = inspect(parsed.op, parsed.target);
      transcript[transcript.length - 1].observation = observation.slice(0, 5_000);
      prompt = `${brief}\n\nOBSERVATION (${inspections}/${MAX_INSPECTIONS}):\n${observation}\n\nContinue: INSPECT or SELECT+JSON.`;
      continue;
    }
    if (parsed?.kind === "claim") {
      const raw = typeof parsed.json.selectedId === "string" ? parsed.json.selectedId : "";
      const resolved =
        ids.includes(raw) ? raw : (() => {
          const numeric = /^(?:candidate\s*)?#?(\d{1,2})$/.exec(raw.trim());
          const index = numeric ? Number(numeric[1]) - 1 : -1;
          return index >= 0 && index < ids.length ? ids[index] : ids.find((id) => id.startsWith(raw) && raw.length >= 8) ?? null;
        })();
      const subsystemCount = Array.isArray(parsed.json.subsystems) ? (parsed.json.subsystems as unknown[]).length : 0;
      if (!resolved) {
        rejected.push({ at: new Date().toISOString(), problem: `unknown selectedId ${raw}`, reply: parsed.json });
        prompt = `${brief}\n\nREJECTED: selectedId "${raw}" is not one of the measured candidates (ranks 1-${ids.length}). Choose again.`;
        continue;
      }
      if (subsystemCount < 2) {
        rejected.push({ at: new Date().toISOString(), problem: "fewer than two subsystems named", reply: parsed.json });
        prompt = `${brief}\n\nREJECTED: this objective names ${subsystemCount} subsystem(s). The mission requires a change that spans at least two production subsystems; say which subsystems and how they meet, or choose another candidate.`;
        continue;
      }
      selection = { ...parsed.json, selectedId: resolved, at: new Date().toISOString() };
      break;
    }
    prompt = `${brief}\n\nReply with one INSPECT line, or SELECT and the JSON object.`;
  }

  if (!selection) {
    writeFileSync(path.join(RUNTIME, "select-failure.json"), JSON.stringify({ brief, transcript, rejected }, null, 1));
    throw new Error("No selection returned; transcript at .lelu-runtime/h1-12/select-failure.json");
  }

  const evidence = { mission: "H1.12", kind: "reasoned selection", at: new Date().toISOString(), pid: process.pid, brief, transcript, rejected, selection };
  writeFileSync(path.join(EVIDENCE, "selection.json"), JSON.stringify(evidence, null, 1));
  writeFileSync(path.join(RUNTIME, "objective.json"), JSON.stringify({ ...selection, authoredBy: "lelu:engineer/groq", digest: sha256(JSON.stringify(selection)) }, null, 1));
  state.objective = selection;
  boundary("select", { selectedId: selection.selectedId, subsystems: selection.subsystems });
  return `selected ${String(selection.selectedId)} across ${(selection.subsystems as string[]).join(" + ")}`;
}

async function stagePlan(state: SessionState): Promise<string> {
  const selection = state.objective as Record<string, unknown> | null;
  if (!selection?.objective) throw new Error("No objective: run the select stage first.");
  const files = sourceFiles();

  const system = [
    "You are LÉLU. Plan the objective you selected, grounded in source you actually read.",
    "No tools are attached. Never emit a tool call. Plain text only.",
    `Read source first. To inspect, reply with exactly one line and a real target, for example: INSPECT read src/app/scene/genesis/chat/thread/ThreadStage.tsx (also: INSPECT search <literal>, INSPECT list <directory>). At most ${MAX_INSPECTIONS} inspections.`,
    "Then reply with PLAN on its own line, then one JSON object:",
    '{"rootCause":"...","hypothesis":"<cause → change → expected outcome>","mechanism":"...","affectedComponents":[{"path":"<real path>","change":"...","subsystem":"..."}],"dependencies":[{"path":"<real path or alias>","symbol":"<exported name, if any>","role":"..."}],"architecture":"<which module owns what, and the direction of the dependency>","sequence":["..."],"testStrategy":[{"file":"tests/<name>.test.ts","covers":"...","asserts":"..."}],"rollback":"...","acceptance":["..."],"regressions":["..."],"outOfScope":["..."]}',
    "Every path is checked against the tree. A real path that exists is fine; a new file must be marked \"new file\" in its change text; anything invented will be sent back to you.",
    "Keep every string under 30 words.",
  ].join("\n");

  const context = [
    `Your selection: ${JSON.stringify({ id: selection.selectedId, title: selection.title, objective: selection.objective, subsystems: selection.subsystems, sharedAuthority: selection.sharedAuthority, coordination: selection.coordination, acceptance: selection.acceptance }, null, 1)}`,
  ].join("\n");

  let prompt = `${context}\n\nRead the source you need, then reply with PLAN and the JSON object.`;
  let plan: Record<string, unknown> | null = null;
  let grounding: ReturnType<typeof groundPlan> | null = null;
  let inspections = 0;
  const attempts: Array<Record<string, unknown>> = [];

  for (let turn = 0; turn < MAX_INSPECTIONS + 8 && !plan; turn += 1) {
    await sleep(THROTTLE_MS);
    const reply = await reason({ system, prompt, maxTokens: 2_200, temperature: 0.3, reasoningEffort: "low" });
    const parsed = reply.ok ? directive(reply.text) : null;
    attempts.push({
      turn,
      at: new Date().toISOString(),
      ok: reply.ok,
      model: reply.model,
      finishReason: reply.finishReason ?? null,
      text: reply.text.slice(0, 9_000),
      error: reply.error ?? null,
      parsed: parsed?.kind ?? null,
      observation: null,
    });
    if (!reply.ok || !parsed) {
      prompt = `${context}\n\nYour previous reply could not be used. Reply with INSPECT or PLAN+JSON.`;
      continue;
    }
    if (parsed.kind === "inspect") {
      if (inspections >= MAX_INSPECTIONS) {
        prompt = `${context}\n\nAll inspections used. Reply with PLAN and the JSON object.`;
        continue;
      }
      inspections += 1;
      const observation = inspect(parsed.op, parsed.target);
      attempts[attempts.length - 1].observation = observation.slice(0, 5_000);
      /* Source inspection boundary: the first real read has happened, and the
         plan does not exist yet. Nothing about the plan should survive a kill here. */
      if (inspections === 1) boundary("inspect", { op: parsed.op, target: parsed.target });
      prompt = `${context}\n\nOBSERVATION (${inspections}/${MAX_INSPECTIONS}):\n${observation}\n\nContinue: INSPECT or PLAN+JSON.`;
      continue;
    }
    if (inspections === 0) {
      prompt = `${context}\n\nYou have not read any source yet, so this plan would be written from memory. INSPECT first, then plan.`;
      continue;
    }

    const components = Array.isArray(parsed.json.affectedComponents)
      ? (parsed.json.affectedComponents as Array<Record<string, unknown>>)
      : [];
    const productionSubsystems = [
      ...new Set(
        components
          .map((component) => String(component.path ?? ""))
          .filter((componentPath) => componentPath.startsWith("src/"))
          .map(subsystemOf),
      ),
    ];
    if (productionSubsystems.length < 2) {
      attempts[attempts.length - 1].subsystems = productionSubsystems;
      prompt = [
        context,
        "",
        `REJECTED: this plan changes ${productionSubsystems.length} production subsystem(s) (${productionSubsystems.join(", ") || "none"}).`,
        "The objective you selected requires coordinated change in at least two production subsystems that meet through the shared authority. Add the coordinating change in the other subsystem, and say how the two meet — or explain why this objective cannot meet that bar.",
      ].join("\n");
      continue;
    }

    const check = groundPlan(parsed.json, { files });
    if (!check.grounded) {
      const problems = check.fabricated.map((claim) => `- ${claim.raw}: ${claim.reason}`).join("\n");
      attempts[attempts.length - 1].grounding = check;
      prompt = [
        context,
        "",
        "GROUNDING CHECK FAILED. These claims do not exist in this repository:",
        problems,
        "",
        "Re-read the real source and reply with a corrected PLAN+JSON. If you intend to create a file, say \"new file\" in its change text so it is recorded as an addition rather than a fact.",
      ].join("\n");
      continue;
    }
    plan = parsed.json;
    grounding = check;
    (plan as Record<string, unknown>).productionSubsystems = productionSubsystems;
    break;
  }

  if (!plan || !grounding) {
    writeFileSync(path.join(RUNTIME, "plan-failure.json"), JSON.stringify({ context, attempts }, null, 1));
    throw new Error("No grounded plan returned; attempts at .lelu-runtime/h1-12/plan-failure.json");
  }

  const evidence = {
    mission: "H1.12",
    kind: "source-grounded plan",
    at: new Date().toISOString(),
    pid: process.pid,
    inspections,
    attempts,
    plan,
    grounding: { summary: grounding.summary, grounded: grounding.grounded, claims: grounding.claims },
  };
  writeFileSync(path.join(EVIDENCE, "plan.json"), JSON.stringify(evidence, null, 1));
  writeFileSync(path.join(RUNTIME, "plan.json"), JSON.stringify(plan, null, 1));
  state.plan = plan;
  boundary("plan", { inspections, grounded: grounding.grounded });
  return `grounded plan: ${grounding.summary.existingFile} existing file, ${grounding.summary.existingExport} existing export, ${grounding.summary.proposedNew} addition(s), 0 unresolved`;
}

/* ------------------------------ authorize ---------------------------- */

/**
 * The AUTHORIZATION boundary: what may this session actually do?
 *
 * H1.8 scattered the lease inside apply. Making it a stage of its own means an
 * interruption here has no mutation to reconcile — the claim under test is that
 * a kill between "allowed" and "did" never becomes "did".
 */
async function stageAuthorize(state: SessionState): Promise<string> {
  const plan = state.plan;
  if (!plan) throw new Error("No plan to authorize.");
  const preflight = EngineeringAuthorization.getInstance().preflight();
  const authority = new ExecutionAuthority((name) => {
    const base: Record<string, string | undefined> = {
      LELU_INTERNAL_AUTONOMY: "1",
      LELU_INTERNAL_AUTONOMY_DOMAINS: "development-records",
      LELU_INTERNAL_AUTONOMY_CAPABILITIES: "plan.compose,execute.project-write",
    };
    return base[name];
  });
  const capabilities = ["plan.compose", "execute.project-write"] as const;
  const domains: PersistenceDomainId[] = ["development-records"];
  const root = authority.issueRoot({ capabilities: [...capabilities], domains });
  const derived = root.ok
    ? authority.derive(root.lease, { agentId: "lelu:engineer", capabilities: [...capabilities], domains })
    : null;
  const evidence = {
    mission: "H1.12",
    kind: "authorization",
    at: new Date().toISOString(),
    pid: process.pid,
    preflight,
    root: root.ok ? { ok: true, leaseId: root.lease.id } : { ok: false, reason: root.reason },
    derived: derived && derived.ok ? { ok: true, leaseId: derived.lease.id } : { ok: false, reason: derived?.reason ?? "root refused" },
    capabilities: [...capabilities],
    domains,
    note: "Consequential approval stays with the operator: this lease permits the isolated copy and the audited apply path only.",
  };
  writeFileSync(path.join(EVIDENCE, "authorization.json"), JSON.stringify(evidence, null, 1));
  boundary("authorize", { preflightReady: preflight.ready });
  if (!root.ok || !derived || !derived.ok) {
    throw new Error(`Authorization refused: ${root.ok ? derived?.reason : root.reason}`);
  }
  return `authorized ${capabilities.join("+")} for ${domains.join(",")} (preflight ${preflight.ready ? "ready" : preflight.reason})`;
}

/* -------------------------------- tests ------------------------------ */

/**
 * Test EXECUTION with identities.
 *
 * "Zero tests executed must never be reported as green." A run that changed no
 * test file is not a passing test run, and the evidence says so explicitly
 * rather than reporting an empty success.
 */
async function stageTests(state: SessionState): Promise<string> {
  if (!state.runId) throw new Error("No run to test.");
  const run = JSON.parse(readFileSync(path.join(PERSIST_ROOT, "runs", `${state.runId}.json`), "utf8")) as {
    filesChanged?: string[];
    status: string;
  };
  const targets = (run.filesChanged ?? []).filter((target) => target.startsWith("tests/"));
  boundary("tests", { testFiles: targets });
  if (targets.length === 0) {
    const evidence = {
      mission: "H1.12",
      kind: "test execution",
      at: new Date().toISOString(),
      runId: state.runId,
      command: null,
      testFiles: [],
      executed: 0,
      verdict: "no test was written: this is not a green test run",
    };
    writeFileSync(path.join(EVIDENCE, "tests.json"), JSON.stringify(evidence, null, 1));
    return "no test files in the run: 0 executed (not green)";
  }
  const command = `./node_modules/.bin/tsx --tsconfig tsconfig.test.json --import ./tests/support/ignore-css.mjs --test ${targets.join(" ")}`;
  const result = spawnSync(
    "./node_modules/.bin/tsx",
    ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", ...targets],
    { cwd: ROOT, encoding: "utf8", timeout: 600_000 },
  );
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
  const ok = [...output.matchAll(/✔\s+(.+?)\s+\(/g)].map((match) => match[1]);
  const failed = [...output.matchAll(/✖\s+(.+?)\s+\(/g)].map((match) => match[1]);
  boundary("test-run", { passed: ok.length, failed: failed.length });
  const evidence = {
    mission: "H1.12",
    kind: "test execution",
    at: new Date().toISOString(),
    runId: state.runId,
    command,
    testFiles: targets,
    exitCode: result.status,
    executed: ok.length + failed.length,
    passed: ok.length,
    failed: failed.length,
    passing: ok.slice(0, 40),
    failing: failed.slice(0, 40),
    tail: output.split("\n").slice(-10).join("\n"),
    verdict:
      ok.length + failed.length === 0
        ? "no test executed: zero tests is never green"
        : failed.length === 0 && result.status === 0
          ? "her tests pass"
          : "her tests fail",
  };
  writeFileSync(path.join(EVIDENCE, "tests.json"), JSON.stringify(evidence, null, 1));
  return `ran ${evidence.executed} test(s): ${evidence.passed} pass, ${evidence.failed} fail (exit ${result.status})`;
}

async function stageImplement(state: SessionState): Promise<string> {
  const selection = state.objective as Record<string, unknown> | null;
  if (!selection?.objective) throw new Error("No objective.");
  const objective = String(selection.objective);
  const adapter = createNodeEngineerAdapter("h1-12-session");
  const run = await runInternalEngineering(objective, {
    copyFactory: createIsolatedCopyFactory({ adapter }),
    reason,
    hash: (text) => createHash("sha256").update(text, "utf8").digest("hex"),
    maxRevisionPasses: 5,
  });
  mkdirSync(path.join(PERSIST_ROOT, "runs"), { recursive: true });
  const runFile = path.join(PERSIST_ROOT, "runs", `${run.runId}.json`);
  writeFileSync(runFile, JSON.stringify(run, null, 1));
  if (state.runId && state.runId !== run.runId) {
    state.reconciliations.push({ at: new Date().toISOString(), note: `replaced run ${state.runId} with ${run.runId}` });
  }
  state.runId = run.runId;
  try {
    DevelopmentJournal.getInstance().record({
      kind: "engineering",
      title: `H1.12 run ${run.runId}: ${run.status}`,
      detail: `Objective (${String(selection.selectedId)}): ${objective.slice(0, 400)} · files: ${run.filesChanged.join(", ") || "none"} · revisions: ${run.revisions}`,
      capabilities: ["internal-engineering"],
      evidence: ["docs/missions/h1-12/evidence/execution.json"],
      verified: false,
    });
  } catch {
    /* journal failures are recorded in the run evidence */
  }
  // A summary that says only "no files" hides a timeout behind an empty edit
  // set. H1.10 read "no files (0 revisions)" for a run whose implementation
  // call had been aborted by its own deadline.
  const why = run.error
    ? ` — ${run.error}`
    : run.failure
      ? ` — ${run.failure.kind}: ${run.failure.detail}`
      : "";
  return `run ${run.runId} ${run.status}: ${run.filesChanged.join(", ") || "no files"} (${run.revisions} revision(s))${why}`;
}

async function stageApply(state: SessionState): Promise<string> {
  if (!state.runId) throw new Error("No run to apply.");
  const runFile = path.join(PERSIST_ROOT, "runs", `${state.runId}.json`);
  if (!existsSync(runFile)) throw new Error(`Run file missing: ${runFile}`);
  const run = JSON.parse(readFileSync(runFile, "utf8")) as {
    status: string;
    filesChanged?: string[];
    baseHashes?: Record<string, string | null>;
  };
  if (run.status !== "awaiting-approval") return `run status ${run.status}: nothing to apply`;

  const targets = run.filesChanged ?? [];
  const claimed: Record<string, { before?: string | null; after?: string | null }> = {};
  for (const target of targets) claimed[target] = { before: run.baseHashes?.[target] ?? null };
  const before = reconcileTargets(ROOT, claimed);

  const authority = new ExecutionAuthority((name) => {
    const base: Record<string, string | undefined> = {
      LELU_INTERNAL_AUTONOMY: "1",
      LELU_INTERNAL_AUTONOMY_DOMAINS: "development-records",
      LELU_INTERNAL_AUTONOMY_CAPABILITIES: "plan.compose,execute.project-write",
    };
    return base[name];
  });
  const exec = new AutonomousExecutionRuntime({
    authority,
    projectApplier: async (request) =>
      applyPersistedRun({ workspaceRoot: ROOT, persistRoot: PERSIST_ROOT, runId: request.runId, ...(request.paths ? { paths: request.paths } : {}) }),
  });
  const domains: PersistenceDomainId[] = ["development-records"];
  const capabilities = ["plan.compose", "execute.project-write"] as const;
  const root = authority.issueRoot({ capabilities: [...capabilities], domains });
  if (!root.ok) throw new Error(`Root lease refused: ${root.reason}`);
  const derived = authority.derive(root.lease, { agentId: "lelu:engineer", capabilities: [...capabilities], domains });
  if (!derived.ok) throw new Error(`Derived lease refused: ${derived.reason}`);
  const composed = exec.plan(derived.lease, {
    agentId: "lelu:engineer",
    goal: `Apply validated H1.12 run ${state.runId}`,
    steps: [{ operation: "apply.real-project", arguments: { runId: state.runId } }],
  });
  if (!composed.ok) throw new Error(`Plan refused: ${composed.reason}`);
  const plan: ExecutionPlan = composed.plan;
  intentKeyFor(plan, plan.steps[0]);
  const execution = await exec.execute(derived.lease, plan);
  const step = execution.steps[0] as unknown as { ok: boolean; detail: string; data?: Record<string, unknown> };

  const after = witnessFiles(ROOT, targets);
  state.reconciliations.push({ at: new Date().toISOString(), stage: "apply", beforeApply: before, afterHashes: after, detail: step.detail });
  writeFileSync(
    path.join(EVIDENCE, "apply.json"),
    JSON.stringify({ mission: "H1.12", at: new Date().toISOString(), runId: state.runId, targets, beforeApply: before, afterHashes: after, ok: step.ok, detail: step.detail }, null, 1),
  );
  return step.ok ? `applied ${targets.length} file(s): ${targets.join(", ")}` : `apply failed: ${step.detail}`;
}

async function stageVerify(state: SessionState): Promise<string> {
  const selection = state.objective as Record<string, unknown> | null;
  if (!state.runId) throw new Error("No run to verify.");
  const run = JSON.parse(readFileSync(path.join(PERSIST_ROOT, "runs", `${state.runId}.json`), "utf8")) as {
    filesChanged?: string[];
    status: string;
  };
  const files = sourceFiles();
  const analysis = analyzeRepository({ files, tests: testFiles() });
  const findingId = String(selection?.selectedId ?? "");
  const selected = analysis.findings.find((finding) => finding.id === findingId) ?? null;

  const directCalls: string[] = [];
  for (const target of run.filesChanged ?? []) {
    if (!existsSync(path.join(ROOT, target))) continue;
    readFileSync(path.join(ROOT, target), "utf8").split("\n").forEach((line, index) => {
      if (/\b(localStorage|sessionStorage)\b/.test(line) && !line.trimStart().startsWith("//")) {
        directCalls.push(`${target}:${index + 1} — ${line.trim().slice(0, 140)}`);
      }
    });
  }

  const testTargets = (run.filesChanged ?? []).filter((target) => target.startsWith("tests/"));
  let herTests: Record<string, unknown> = { files: testTargets, exitCode: null };
  if (testTargets.length > 0) {
    const result = spawnSync(
      "./node_modules/.bin/tsx",
      ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", ...testTargets],
      { cwd: ROOT, encoding: "utf8", timeout: 300_000 },
    );
    const output = `${result.stdout ?? ""}${result.stderr ?? ""}`;
    herTests = {
      files: testTargets,
      exitCode: result.status,
      tests: Number(/ℹ tests (\d+)/.exec(output)?.[1] ?? 0),
      pass: Number(/ℹ pass (\d+)/.exec(output)?.[1] ?? 0),
      fail: Number(/ℹ fail (\d+)/.exec(output)?.[1] ?? 0),
      tail: output.split("\n").slice(-8).join("\n"),
    };
  }
  const typecheck = spawnSync("npx", ["tsc", "-b", "--force"], { cwd: ROOT, encoding: "utf8", timeout: 600_000 });

  const evidence = {
    mission: "H1.12",
    kind: "post-execution verification",
    at: new Date().toISOString(),
    objective: findingId,
    detector: {
      findingStillPresent: selected !== null,
      remainingSites: selected?.sites.map((site) => `${site.path}:${site.line} — ${site.excerpt}`) ?? [],
      directStorageCallsInChangedFiles: directCalls,
    },
    filesChanged: run.filesChanged ?? [],
    subsystemsTouched: [...new Set((run.filesChanged ?? []).map(subsystemOf))],
    herTests,
    typecheck: { exitCode: typecheck.status },
    resolved: selected === null && directCalls.length === 0,
  };
  writeFileSync(path.join(EVIDENCE, "verification.json"), JSON.stringify(evidence, null, 1));
  return evidence.resolved
    ? `resolved: detector finding gone, ${directCalls.length} direct call(s), tests ${String((herTests as { pass?: number }).pass ?? 0)} pass, typecheck ${typecheck.status}`
    : `NOT resolved: finding ${selected ? "still present" : "gone"}, ${directCalls.length} direct call(s), tests exit ${String((herTests as { exitCode?: number | null }).exitCode)}, typecheck ${typecheck.status}`;
}

/* ------------------------------ reconcile ---------------------------- */

function reconcile(stage: StageRecord, state: SessionState): Record<string, unknown> {
  const record: Record<string, unknown> = { at: new Date().toISOString(), stage: stage.id, startedAt: stage.startedAt };
  if (stage.id === "implement") {
    const runFile = state.runId ? path.join(PERSIST_ROOT, "runs", `${state.runId}.json`) : null;
    record.runFilePresent = runFile ? existsSync(runFile) : false;
    record.decision = record.runFilePresent ? "run record survived; continue to apply" : "no run record; implementation must be re-run";
  } else if (stage.id === "apply") {
    const runFile = state.runId ? path.join(PERSIST_ROOT, "runs", `${state.runId}.json`) : null;
    if (!runFile || !existsSync(runFile)) {
      record.decision = "no run record; apply must wait for a completed implementation";
    } else {
      const run = JSON.parse(readFileSync(runFile, "utf8")) as { filesChanged?: string[]; baseHashes?: Record<string, string | null> };
      const targets = run.filesChanged ?? [];
      const claimed: Record<string, { before?: string | null; after?: string | null }> = {};
      for (const target of targets) claimed[target] = { before: run.baseHashes?.[target] ?? null };
      const state_ = reconcileTargets(ROOT, claimed);
      record.targets = targets;
      record.filesystem = state_;
      const untouched = state_.untouched.length;
      const changed = targets.length - untouched;
      if (changed === 0) record.decision = "nothing applied yet; continue with apply";
      else if (untouched === 0) record.decision = "every target already differs from its base; treat as applied and verify";
      else {
        record.decision = `partial mutation (${changed}/${targets.length} changed); roll back the changed files, then apply once`;
        const revert = revertAppliedRun({ workspaceRoot: ROOT, persistRoot: PERSIST_ROOT, runId: state.runId! });
        record.rollback = revert;
        const after = witnessFiles(ROOT, targets);
        record.afterRollback = after;
        const stillChanged = targets.filter((target) => after[target] !== claimed[target].before);
        record.rollbackComplete = stillChanged.length === 0;
        record.stillChanged = stillChanged;
      }
    }
  } else if (stage.id === "verify") {
    const runFile = state.runId ? path.join(PERSIST_ROOT, "runs", `${state.runId}.json`) : null;
    record.decision = runFile && existsSync(runFile) ? "run record present; re-verify from the real tree" : "no run record; verification must wait";
  } else {
    record.decision = "stage produced no partial mutation; re-run it";
  }
  return record;
}

/* -------------------------------- main ------------------------------- */

async function main(): Promise<void> {
  const bootInfo = boot();
  if (isFresh && existsSync(SESSION_FILE)) writeFileSync(SESSION_FILE, JSON.stringify({ mission: "H1.12", objective: null, plan: null, runId: null, stages: [], reconciliations: [], updatedAt: new Date().toISOString() }, null, 1));
  const state = readSession(SESSION_FILE);

  /* A stage that was running when the process died is reconciled, never resumed blindly. */
  for (const stage of state.stages.filter((entry) => entry.status === "running")) {
    const result = reconcile(stage, state);
    state.reconciliations.push(result);
    stage.status = "failed";
    stage.finishedAt = new Date().toISOString();
    stage.detail = `interrupted before completion; reconciled: ${String(result.decision)}`;
    writeSession(SESSION_FILE, state);
  }

  const queue: StageId[] = stageArg ? [stageArg] : isResume ? [...STAGE_ORDER] : [...STAGE_ORDER];
  const results: Array<{ stage: StageId; detail: string; skipped?: boolean }> = [];
  for (const id of queue) {
    if (isResume && stageStatus(state, id) === "done") {
      results.push({ stage: id, detail: "already done; not repeated", skipped: true });
      continue;
    }
    beginStage(SESSION_FILE, state, id);
    try {
      const detail =
        id === "discover"
          ? await stageDiscover(state)
          : id === "select"
            ? await stageSelect(state)
            : id === "plan"
              ? await stagePlan(state)
              : id === "authorize"
                ? await stageAuthorize(state)
                : id === "implement"
                ? await stageImplement(state)
                : id === "apply"
                  ? await stageApply(state)
                  : id === "tests"
                    ? await stageTests(state)
                    : await stageVerify(state);
      finishStage(SESSION_FILE, state, id, detail);
      results.push({ stage: id, detail });
    } catch (error) {
      const stage = state.stages.find((entry) => entry.id === id);
      if (stage) {
        stage.status = "failed";
        stage.finishedAt = new Date().toISOString();
        stage.detail = error instanceof Error ? error.message : String(error);
      }
      writeSession(SESSION_FILE, state);
      throw error;
    }
  }

  try {
    writeFileSync(
      path.join(EVIDENCE, "provider-routing.json"),
      JSON.stringify(
        {
          mission: "H1.12",
          kind: "reasoning routing",
          at: new Date().toISOString(),
          policy: await reasoning.describe(),
          ledger: reasoning.ledger(),
        },
        null,
        1,
      ),
    );
  } catch {
    /* evidence is best effort; the run's own result is not */
  }

  console.log(
    JSON.stringify(
      {
        boots: bootInfo,
        stages: results,
        runId: state.runId,
        objective: state.objective ? { id: state.objective.selectedId ?? (state.objective as { selectedId?: string }).selectedId, title: state.objective.title } : null,
        reconciliations: state.reconciliations,
        git: gitSnapshot(ROOT),
      },
      null,
      2,
    ),
  );
}

await main();
