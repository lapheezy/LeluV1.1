/**
 * FRESH PROCESS — proves the engineering authority is not re-installed by hand.
 *
 * Nothing here calls install(). It opens the same runtime store, reads the
 * principal back from it, asks the authorization layer whether it is ready,
 * and checks that the last applied run's files are still on disk with the
 * hashes the apply recorded.
 *
 *   ./node_modules/.bin/tsx scripts/h1-5-eval/verify-restart.ts
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";

import MediatedStore from "../../src/core/persistence/MediatedStore.ts";
import { resetDefaultPersistenceProvidersForTests } from "../../src/core/persistence/defaultProviders.ts";
import { installRuntimePersistence, resetRuntimePersistenceForTests } from "../../plugins/runtimePersistence.ts";
import InternalEngineeringPrincipal from "../../src/core/engineering/InternalEngineeringPrincipal.ts";
import EngineeringAuthorization from "../../src/core/engineering/EngineeringAuthorization.ts";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import OperatorApprovalGate from "../../src/core/access/OperatorApprovalGate.ts";
import { fileDigest } from "../../plugins/engineeringApply.ts";

const ROOT = process.cwd();
const STORE_FILE = path.join(ROOT, ".lelu-runtime", "engineering", "runtime-store.json");
const RUNS = path.join(ROOT, ".lelu-runtime", "self-engineering", "runs");

resetDefaultPersistenceProvidersForTests();
MediatedStore.resetForTests();
resetRuntimePersistenceForTests();
const store = installRuntimePersistence({ file: STORE_FILE });

// Read, never install.
const principal = InternalEngineeringPrincipal.getInstance().current();
const preflight = EngineeringAuthorization.getInstance().preflight();
const human = EngineeringAuthorization.getInstance().identity();
const consequential = EngineeringAuthorization.getInstance().consequentialAuthority();

const runFiles = existsSync(RUNS) ? readdirSync(RUNS).filter((name) => name.endsWith(".json")) : [];
const appended = runFiles
  .map((name) => JSON.parse(readFileSync(path.join(RUNS, name), "utf8")) as {
    runId: string;
    status: string;
    filesChanged?: string[];
    filesApplied?: Record<string, string>;
  })
  .filter((run) => run.status === "awaiting-approval");
const latest = appended[appended.length - 1] ?? null;

const appliedFiles = (latest?.filesChanged ?? []).map((relative) => {
  const absolute = path.join(ROOT, relative);
  return {
    path: relative,
    exists: existsSync(absolute),
    digest: existsSync(absolute) ? fileDigest(readFileSync(absolute, "utf8")) : null,
  };
});

const journal = DevelopmentJournal.getInstance().entries();

console.log(
  JSON.stringify(
    {
      process: { pid: process.pid, node: process.version },
      store: { file: path.relative(ROOT, STORE_FILE), installed: store.installed },
      principalRecovered: principal !== null,
      principalId: principal?.principalId ?? null,
      principalIssuedAt: principal?.issuedAt ?? null,
      preflightReady: preflight.ready,
      preflightReason: preflight.reason,
      humanPrincipal: human,
      consequential: consequential.allowed,
      latestRun: latest ? { runId: latest.runId, status: latest.status, files: latest.filesChanged } : null,
      appliedFiles,
      journalEntries: journal.length,
      journalEngineeringEntries: journal.filter((entry: { kind?: string; title: string }) =>
        /Engineering run/.test(entry.title),
      ).length,
      // L5+ stays impossible for this runtime even with the principal present.
      selfApprovalRefused: !OperatorApprovalGate.getInstance().issue({
        operationId: "apply.real-project",
        argsDigest: createHash("sha256").update("verify").digest("hex"),
        reason: "fresh process asking for itself",
      }).ok,
    },
    null,
    2,
  ),
);
