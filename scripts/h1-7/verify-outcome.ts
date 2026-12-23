/**
 * ==========================================================
 * H1.7 — INDEPENDENT OUTCOME VERIFICATION (evaluator, read-only)
 *
 * This script changes nothing. It re-runs HER detector over the
 * real tree, compares the selected finding's measured site count
 * before and after her change, runs HER new test file, and runs
 * the project typecheck. The result is the evidence that decides
 * whether the defect she chose is actually resolved — not whether
 * her code merely executes.
 *
 *   ./node_modules/.bin/tsx scripts/h1-7/verify-outcome.ts [round]
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";

import {
  analyzeRepository,
  type SourceFile,
} from "../../src/core/selfdev/RepositoryAnalyzers";

const ROOT = process.cwd();
const EVIDENCE_DIR = path.join(ROOT, "docs/missions/h1-7/evidence");
const round = process.argv[2] ?? "1";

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
  return acc;
}

const read = (pathname: string): SourceFile => ({
  path: pathname,
  content: readFileSync(path.join(ROOT, pathname), "utf8"),
});

const objective = JSON.parse(readFileSync(path.join(ROOT, ".lelu-runtime/h1-7/objective.json"), "utf8")) as {
  selectedId: string;
  title: string;
  objective: string;
};

const sources = walk(path.join(ROOT, "src")).map(read);
const tests = walk(path.join(ROOT, "tests"))
  .filter((pathname) => /\.test\.(ts|tsx)$/.test(pathname))
  .map(read);

const analysis = analyzeRepository({ files: sources, tests });
const selected = analysis.findings.find((finding) => finding.id === objective.selectedId) ?? null;

const range = objective.selectedId.split("@")[1] ?? "";
const modules = selected?.modules ?? [range];

/* The detector caps `sites`; re-read the module directly for an exact count. */
const directCalls: string[] = [];
for (const module of modules) {
  const file = sources.find((candidate) => candidate.path === module);
  if (!file) continue;
  file.content.split("\n").forEach((line, index) => {
    if (/\b(localStorage|sessionStorage)\b/.test(line) && !line.trimStart().startsWith("//")) {
      directCalls.push(`${module}:${index + 1} — ${line.trim().slice(0, 160)}`);
    }
  });
}

const testFile = path.join(ROOT, "tests/chat-panel-persistence.test.ts");
const testRun = existsSync(testFile)
  ? spawnSync(
      "./node_modules/.bin/tsx",
      ["--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "tests/chat-panel-persistence.test.ts"],
      { cwd: ROOT, encoding: "utf8", timeout: 240_000 },
    )
  : null;

const typecheck = spawnSync("npx", ["tsc", "-b", "--force"], { cwd: ROOT, encoding: "utf8", timeout: 600_000 });

mkdirSync(EVIDENCE_DIR, { recursive: true });
const evidence = {
  mission: "H1.7",
  kind: "independent outcome verification",
  round,
  generatedAt: new Date().toISOString(),
  objective: { id: objective.selectedId, title: objective.title, text: objective.objective },
  detector: {
    name: "persistence-bypass (her own analyzer)",
    findingPresentAfterChange: selected !== null,
    siteCountAfterChange: selected?.siteCount ?? 0,
    siteCountAtDiscovery: 6,
    remainingSites: selected?.sites.map((site) => `${site.path}:${site.line} — ${site.excerpt}`) ?? [],
    exactDirectCallsInAffectedModules: directCalls,
  },
  resolved: directCalls.length === 0,
  herTest: testRun
    ? {
        file: "tests/chat-panel-persistence.test.ts",
        exitCode: testRun.status,
        tail: `${testRun.stdout ?? ""}${testRun.stderr ?? ""}`.trim().split("\n").slice(-12).join("\n"),
      }
    : { file: "tests/chat-panel-persistence.test.ts", exitCode: null, tail: "test file not found" },
  typecheck: {
    exitCode: typecheck.status,
    summary: `${typecheck.stdout ?? ""}${typecheck.stderr ?? ""}`.trim().split("\n").slice(0, 5).join("\n"),
  },
  verdict:
    directCalls.length === 0
      ? "RESOLVED — her own detector finds no direct storage call in the affected module(s)."
      : `PARTIAL — ${directCalls.length} direct storage call(s) remain in the affected module(s); the defect she selected is not resolved.`,
};

writeFileSync(path.join(EVIDENCE_DIR, `outcome-round${round}.json`), JSON.stringify(evidence, null, 1));
console.log(JSON.stringify(evidence, null, 2));
