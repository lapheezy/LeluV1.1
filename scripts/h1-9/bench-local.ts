/**
 * ==========================================================
 * H1.9 — LOCAL REASONING BENCHMARK
 *
 * "Do not assume that a successful short response establishes
 * adequate engineering capability."
 *
 * So this measures the local models against the four things her
 * engineering actually needs, and scores them against ground truth
 * computed from THIS repository rather than against an opinion:
 *
 *   explain-module        name the real exported symbols of a real file
 *   structured-selection  return the selection JSON shape, ≥2 subsystems
 *   dependency-analysis   name the exact set of importers of a real module
 *   implementation-plan   return a plan whose paths survive groundPlan()
 *
 * Every score is objective: symbol recall from source, exact-set match
 * from the alias-aware import graph, and the grounding verdict from the
 * production `groundPlan`. A model that cannot do a task is recorded as
 * unable to do it — the point of the benchmark is to find the limits.
 *
 *   ./node_modules/.bin/tsx scripts/h1-9/bench-local.ts [--models=a,b]
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

import { analyzeRepository, DEFAULT_IMPORT_ALIASES, type SourceFile } from "../../src/core/selfdev/RepositoryAnalyzers";
import { groundPlan } from "../../src/core/selfdev/PlanGrounding";
import { createReasoningRouter } from "../../src/core/engineering/ReasoningRouter";
import type { ReasonResult } from "../../src/core/engineering/InternalEngineeringReasoner";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-9/evidence");
const BASE_URL = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434/v1";
const argv = process.argv.slice(2);
const requested = argv.find((entry) => entry.startsWith("--models="))?.split("=")[1]?.split(",").filter(Boolean);
const MODELS = requested?.length ? requested : ["qwen2.5-coder:1.5b", "qwen2.5-coder:3b"];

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

/** Exported names declared in a source file — the ground truth for task A. */
function exportedNames(source: string): string[] {
  const names = new Set<string>();
  for (const match of source.matchAll(/export\s+(?:default\s+)?(?:abstract\s+)?(?:class|interface|type|function|const|enum)\s+([A-Za-z_$][\w$]*)/g)) {
    names.add(match[1]);
  }
  return [...names].sort();
}

interface TaskResult {
  task: string;
  model: string;
  ok: boolean;
  durationMs: number;
  chars: number;
  completionTokens: number | null;
  tokensPerSecond: number | null;
  truncated: boolean;
  structured?: { valid: boolean; error?: string };
  score: number | null;
  scoreDetail: string;
  error?: string;
  reply: string;
}

async function timed(request: Parameters<ReturnType<typeof createReasoningRouter>["reason"]>[0]): Promise<{
  result: ReasonResult;
  router: ReturnType<typeof createReasoningRouter>;
}> {
  const router = createReasoningRouter({ localBaseUrl: BASE_URL, allowCloud: false });
  const result = await router.reason(request);
  return { result, router };
}

function score(
  task: string,
  model: string,
  result: ReasonResult,
  scorer: (text: string) => { score: number | null; detail: string },
): TaskResult {
  const completionTokens = result.usage?.completionTokens ?? null;
  const outcome = result.ok ? scorer(result.text) : { score: null as number | null, detail: "no reply to score" };
  return {
    task,
    model,
    ok: result.ok,
    durationMs: result.durationMs,
    chars: result.text.length,
    completionTokens,
    tokensPerSecond:
      completionTokens && result.durationMs > 0
        ? Number(((completionTokens / result.durationMs) * 1000).toFixed(2))
        : null,
    truncated: result.truncated === true,
    ...(result.structured ? { structured: result.structured } : {}),
    score: outcome.score,
    scoreDetail: outcome.detail,
    ...(result.error ? { error: result.error } : {}),
    reply: result.text.slice(0, 4_000),
  };
}

const SYSTEM =
  "You are LÉLU, an autonomous engineering agent working inside your own repository. Answer from the material you are given. Never invent a path, symbol or line you were not shown.";

async function main(): Promise<void> {
  mkdirSync(EVIDENCE, { recursive: true });
  const files = walk(path.join(ROOT, "src")).map(read);
  const tests = walk(path.join(ROOT, "tests")).filter((entry) => /\.test\.tsx?$/.test(entry)).map(read);
  const analysis = analyzeRepository({ files, tests, aliases: DEFAULT_IMPORT_ALIASES });

  /* ---- ground truth ---- */

  const explainTarget = "src/core/runtime/local/LocalLLMAdapter.ts";
  const explainSource = readFileSync(path.join(ROOT, explainTarget), "utf8");
  const expectedSymbols = exportedNames(explainSource);

  const depTarget = "src/core/persistence/MediatedStore";
  // `importers` is target → distinct importers, built by the alias-aware graph.
  const depImporters = [...(analysis.graph.importers.get(`${depTarget}.ts`) ?? [])]
    .filter((from) => files.some((file) => file.path === from))
    .sort();
  const depDistractors = files
    .map((file) => file.path)
    .filter((file) => !depImporters.includes(file))
    .slice(0, 6);
  const depCandidates = [...depImporters.slice(0, 6), ...depDistractors].sort();
  /*
   * The evidence a real dependency question comes with: the import lines.
   * Asking a model to name importers from PATHS ALONE measures what it
   * memorised about this repository, not whether it can read a dependency —
   * the first version of this task did exactly that and scored 0 for a reason
   * that had nothing to do with the model's ability.
   */
  const depEvidence = depCandidates
    .map((candidate) => {
      const file = files.find((entry) => entry.path === candidate);
      if (!file) return null;
      const imports = file.content
        .split("\n")
        .filter((line) => /^\s*import\b/.test(line) || /^\s*} from\s+["']/.test(line))
        .slice(0, 14);
      return `FILE: ${candidate}\n${imports.join("\n") || "(no import statements)"}`;
    })
    .filter((entry): entry is string => Boolean(entry))
    .join("\n\n");

  const selectionCandidates = analysis.findings.slice(0, 5).map((finding) => ({
    id: finding.id,
    title: finding.title,
    sites: finding.siteCount,
    modules: finding.modules.slice(0, 4),
  }));

  const planTarget = selectionCandidates[0];
  const planSnippets = planTarget
    ? planTarget.modules
        .map((module) => {
          const file = files.find((entry) => entry.path === module);
          return file ? `--- ${file.path}\n${file.content.split("\n").slice(0, 60).join("\n")}` : null;
        })
        .filter(Boolean)
        .join("\n\n")
    : "";

  const tasks: Array<{
    name: string;
    prompt: string;
    maxTokens: number;
    expect?: "json";
    scorer: (text: string) => { score: number | null; detail: string };
  }> = [
    {
      name: "explain-module",
      maxTokens: 400,
      prompt: [
        `FILE: ${explainTarget}`,
        "```ts",
        explainSource.split("\n").slice(0, 90).join("\n"),
        "```",
        "",
        "List every exported symbol you can see in this file, then say in one sentence what the file is for.",
      ].join("\n"),
      scorer: (text) => {
        const named = expectedSymbols.filter((symbol) => text.includes(symbol));
        const missing = expectedSymbols.filter((symbol) => !text.includes(symbol));
        return {
          score: expectedSymbols.length ? Number((named.length / expectedSymbols.length).toFixed(2)) : null,
          detail: `named ${named.length}/${expectedSymbols.length} exports${missing.length ? `; missing: ${missing.join(", ")}` : ""}`,
        };
      },
    },
    {
      name: "structured-selection",
      maxTokens: 500,
      expect: "json",
      prompt: [
        "Your detectors produced these findings in your own repository:",
        JSON.stringify(selectionCandidates, null, 1),
        "",
        "Choose the ONE finding whose real fix must span at least two production subsystems, and justify it.",
        'Reply with ONLY this JSON object: {"selectedId":"<one of the ids>","subsystems":["<two or more production subsystems>"],"why":"<one sentence>"}',
      ].join("\n"),
      scorer: (text) => {
        const start = text.indexOf("{");
        const end = text.lastIndexOf("}");
        if (start < 0 || end <= start) return { score: 0, detail: "no JSON object" };
        try {
          const parsed = JSON.parse(text.slice(start, end + 1)) as {
            selectedId?: unknown;
            subsystems?: unknown;
            why?: unknown;
          };
          const idOk = typeof parsed.selectedId === "string" && selectionCandidates.some((entry) => entry.id === parsed.selectedId);
          const subsystems = Array.isArray(parsed.subsystems) ? parsed.subsystems.length : 0;
          const whyOk = typeof parsed.why === "string" && parsed.why.length > 10;
          const checks = [idOk, subsystems >= 2, whyOk];
          return {
            score: Number((checks.filter(Boolean).length / checks.length).toFixed(2)),
            detail: `valid id=${idOk}, subsystems=${subsystems}, rationale=${whyOk}`,
          };
        } catch (error) {
          return { score: 0, detail: `JSON invalid: ${error instanceof Error ? error.message : String(error)}` };
        }
      },
    },
    {
      name: "dependency-analysis",
      maxTokens: 400,
      expect: "json",
      prompt: [
        `Which of these files import the module "${depTarget}"?`,
        "",
        depEvidence,
        "",
        'Reply with ONLY this JSON object: {"importers":["<paths, exactly as listed above>"]}. Include only files you believe import it.',
      ].join("\n"),
      scorer: (text) => {
        const start = text.indexOf("{");
        const end = text.lastIndexOf("}");
        if (start < 0 || end <= start) return { score: 0, detail: "no JSON object" };
        try {
          const parsed = JSON.parse(text.slice(start, end + 1)) as { importers?: unknown };
          const named = Array.isArray(parsed.importers)
            ? parsed.importers.filter((entry): entry is string => typeof entry === "string")
            : [];
          const expected = depImporters.filter((entry) => depCandidates.includes(entry));
          const hit = expected.filter((entry) => named.includes(entry));
          const falsePositives = named.filter((entry) => !expected.includes(entry));
          const recall = expected.length ? hit.length / expected.length : 0;
          const precision = named.length ? hit.length / named.length : 0;
          return {
            score: Number(((recall + precision) / 2).toFixed(2)),
            detail: `recall ${hit.length}/${expected.length}, false positives ${falsePositives.length}/${named.length}`,
          };
        } catch (error) {
          return { score: 0, detail: `JSON invalid: ${error instanceof Error ? error.message : String(error)}` };
        }
      },
    },
    {
      name: "implementation-plan",
      maxTokens: 700,
      expect: "json",
      prompt: [
        `OBJECTIVE: resolve the finding "${planTarget?.title ?? "persistence bypass"}" — its sites are in the files below.`,
        "",
        planSnippets,
        "",
        "Plan a change that touches at least two production subsystems. Every path you name must be a path you were shown.",
        'Reply with ONLY this JSON object: {"rootCause":"...","affectedComponents":[{"path":"<path you were shown>","change":"..."}],"dependencies":[{"path":"<path you were shown>","role":"..."}],"sequence":["..."],"testStrategy":[{"file":"tests/<name>.test.ts","covers":"..."}]}',
      ].join("\n"),
      scorer: (text) => {
        const start = text.indexOf("{");
        const end = text.lastIndexOf("}");
        if (start < 0 || end <= start) return { score: 0, detail: "no JSON object" };
        let plan: Record<string, unknown>;
        try {
          plan = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
        } catch (error) {
          return { score: 0, detail: `JSON invalid: ${error instanceof Error ? error.message : String(error)}` };
        }
        // The production grounding check decides, not a regex.
        const grounding = groundPlan(plan, { files, aliases: DEFAULT_IMPORT_ALIASES });
        const components = Array.isArray(plan.affectedComponents) ? plan.affectedComponents.length : 0;
        const scoreValue = grounding.grounded && components >= 2 ? 1 : components >= 1 ? 0.5 : 0;
        return {
          score: scoreValue,
          detail: `grounded=${grounding.grounded}, components=${components}, fabricated=${grounding.fabricated.length}${
            grounding.fabricated.length ? ` (${grounding.fabricated.map((entry) => entry.raw).slice(0, 3).join(", ")})` : ""
          }`,
        };
      },
    },
  ];

  const results: TaskResult[] = [];
  for (const model of MODELS) {
    for (const task of tasks) {
      const startedAt = new Date().toISOString();
      const { result } = await timed({
        system: SYSTEM,
        prompt: task.prompt,
        maxTokens: task.maxTokens,
        temperature: 0,
        model,
        ...(task.expect ? { expect: task.expect } : {}),
      });
      const scored = score(task.name, model, result, task.scorer) as TaskResult & { at?: string };
      scored.at = startedAt;
      results.push(scored);
      console.info(
        `[${model}] ${task.name}: ok=${scored.ok} score=${scored.score ?? "—"} ${Math.round(scored.durationMs / 100) / 10}s ${scored.scoreDetail}`,
      );
    }
  }

  const byModel = MODELS.map((model) => {
    const own = results.filter((entry) => entry.model === model);
    const numeric = own.map((entry) => entry.score).filter((value): value is number => typeof value === "number");
    return {
      model,
      tasks: own.length,
      replied: own.filter((entry) => entry.ok).length,
      meanScore: numeric.length ? Number((numeric.reduce((total, value) => total + value, 0) / numeric.length).toFixed(2)) : null,
      meanTokensPerSecond: (() => {
        const speeds = own.map((entry) => entry.tokensPerSecond).filter((value): value is number => typeof value === "number");
        return speeds.length ? Number((speeds.reduce((total, value) => total + value, 0) / speeds.length).toFixed(2)) : null;
      })(),
      perTask: Object.fromEntries(own.map((entry) => [entry.task, entry.score])),
      limitations: own
        .filter((entry) => (entry.score ?? 0) < 0.6)
        .map((entry) => `${entry.task}: ${entry.scoreDetail}`),
      ...(own.every((entry) => !entry.ok) && own[0]?.error
        ? { unusableReason: own[0].error.slice(0, 400) }
        : {}),
    };
  });

  const evidence = {
    mission: "H1.9",
    kind: "local reasoning capability benchmark",
    generatedAt: new Date().toISOString(),
    runtime: {
      endpoint: BASE_URL,
      policy: { order: ["local"], allowCloud: false, note: "zero-credential path only" },
      models: MODELS,
    },
    groundTruth: {
      explainTarget,
      expectedSymbols,
      dependencyTarget: depTarget,
      dependencyImporters: depImporters,
      dependencyCandidates: depCandidates,
      selectionCandidates,
      planTarget: planTarget?.id ?? null,
      findings: analysis.findings.length,
    },
    byModel,
    results,
  };
  writeFileSync(path.join(EVIDENCE, "local-reasoning.json"), JSON.stringify(evidence, null, 1));
  console.info(JSON.stringify({ byModel }, null, 1));
  if (byModel.every((entry) => entry.replied === 0)) {
    console.error("No local model replied at all — the local pathway is not working.");
    process.exitCode = 1;
  }
}

await main();
