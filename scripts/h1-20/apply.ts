/**
 * ==========================================================
 * H1.20 — APPLY HER VERIFIED RUN TO THE REAL TREE
 *
 * `runInternalEngineering` has no apply capability on purpose: it
 * produces and checks a change set and stops at `awaiting-approval`.
 * This step is the authorized half, and it uses the EXISTING apply
 * path (`plugins/engineeringApply.ts`), not a new writer:
 *
 *   • the run is persisted where the applier expects it, from the
 *     run's own record — not re-typed by this script;
 *   • the internal engineering principal is installed FIRST, so its
 *     durable record exists before anything is written, and its
 *     scope is narrowed to the two paths this mission authorized;
 *   • the applier re-checks scope, path shape, the run status and
 *     the base hashes, and refuses without writing anything.
 *
 * Every refusal is printed with its reason. Nothing here decides
 * that a change is good; the checks already did.
 *
 *   tsx scripts/h1-20/apply.ts --run docs/missions/h1-20/evidence/engineering-live-1.json
 * ==========================================================
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { applyPersistedRun } from "../../plugins/engineeringApply.ts";
import { installRuntimePersistence } from "../../plugins/runtimePersistence.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";

const ROOT = process.cwd();
const RUNTIME = path.join(ROOT, ".lelu-runtime", "h1-20");

function arg(name: string, fallback: string): string {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? fallback : (process.argv[index + 1] ?? fallback);
}

const runFile = path.resolve(ROOT, arg("run", "docs/missions/h1-20/evidence/engineering-live-1.json"));
if (!existsSync(runFile)) throw new Error(`No run record at ${path.relative(ROOT, runFile)}`);

const record = JSON.parse(readFileSync(runFile, "utf8")) as {
  status: string;
  filesChanged: string[];
  diff: Array<{ path: string; status: string; addedLines: number; removedLines: number; patch?: string }>;
  baseHashes: Record<string, string | null>;
  workspace: { id: string; root: string };
  checks: Array<{ name: string; ok: boolean | null }>;
};

// The principal must be able to PERSIST its record, or install() refuses —
// which is the correct behaviour and the reason this comes first.
const storage = installRuntimePersistence({ file: path.join(RUNTIME, "runtime-store.json") });

// `--scope` re-declares what this mission authorized. The first apply was scoped
// to the two files of that run; a later run touching src/ needs it declared, and
// install() keeps an existing record, so the old one is revoked first. Both the
// revocation and the new record are printed: a scope change is never silent.
const scopeArgument = arg("scope", "");
const declaredScope = scopeArgument
  ? scopeArgument.split(",").map((prefix) => prefix.trim()).filter(Boolean)
  : [...new Set(record.filesChanged.map((file) => file))];
const principalStore = InternalEngineeringPrincipal.getInstance();
const previous = principalStore.status();
if (scopeArgument) principalStore.revoke();
const principal = principalStore.install({
  issuedBy: "owner:h1-20-autonomous-engineering",
  paths: declaredScope,
});

mkdirSync(path.join(RUNTIME, "runs"), { recursive: true });
const runId = record.workspace.id;
writeFileSync(
  path.join(RUNTIME, "runs", `${runId}.json`),
  JSON.stringify(
    {
      runId,
      status: record.status,
      filesChanged: record.filesChanged,
      diff: record.diff,
      baseHashes: record.baseHashes,
      workspace: record.workspace,
      checks: record.checks,
    },
    null,
    1,
  ),
  "utf8",
);

const outcome = applyPersistedRun({ workspaceRoot: ROOT, persistRoot: RUNTIME, runId });

process.stdout.write(
  `${JSON.stringify(
    {
      storage,
      principal: {
        previousScope: previous.paths,
        revokedForRescope: scopeArgument.length > 0,
        principalId: principal.principalId,
        issuedBy: principal.issuedBy,
        scope: principal.scope.paths,
        capabilities: principal.capabilities,
      },
      runId,
      outcome,
    },
    null,
    1,
  )}\n`,
);

process.exitCode = outcome.ok ? 0 : 1;
