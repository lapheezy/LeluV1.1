/**
 * ==========================================================
 * H1.18 — PERSISTENT LEARNING VERIFICATION
 *
 * One process writes one engineering discovery through LÉLU's real
 * journal (`DevelopmentJournal.record`). A SECOND, independent process
 * — started after the first has exited — reads it back. Nothing is
 * copied between them by this script: if the second process sees the
 * entry, her own persistence chain carried it.
 *
 * Why two processes and not a "restart" flag: a singleton reset inside
 * one process still shares the module's memory, which would prove
 * nothing about surviving a restart. The environment variable
 * H1_18_PERSIST_DIR is where a real disk-backed store would put the
 * file; the script reports the directory's contents so the answer is
 * visible either way.
 *
 *   node scripts/h1-18/persistence.ts write
 *   node scripts/h1-18/persistence.ts read
 * ==========================================================
 */

import { existsSync, readdirSync, mkdirSync } from "node:fs";
import path from "node:path";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import { persistenceProviderHealth } from "../../src/core/persistence/defaultProviders.ts";

const mode = process.argv[2] ?? "read";
const dir = process.env.H1_18_PERSIST_DIR ?? path.join(process.cwd(), ".lelu-runtime", "h1-18-persistence");

/** What this process can see about storage, without inventing any of it. */
function storageFacts(): Record<string, unknown> {
  const globalObject = globalThis as unknown as Record<string, unknown>;
  let health: unknown = null;
  let healthError: string | null = null;
  try {
    health = persistenceProviderHealth();
  } catch (error) {
    healthError = error instanceof Error ? error.message : String(error);
  }
  return {
    pid: process.pid,
    startedAt: new Date().toISOString(),
    node: process.version,
    hasWindow: typeof globalObject.window !== "undefined",
    hasLocalStorage: typeof globalObject.localStorage !== "undefined",
    hasIndexedDB: typeof globalObject.indexedDB !== "undefined",
    persistenceProviderHealth: health,
    persistenceProviderHealthError: healthError,
    persistDir: dir,
    persistDirExists: existsSync(dir),
    persistDirEntries: existsSync(dir) ? readdirSync(dir) : [],
  };
}

const DISCOVERY = {
  title: "H1.18: the sketch-selection decision is not reachable by a probe that copies it",
  detail:
    "Recorded by LÉLU during H1.18 to test whether an engineering discovery survives a process restart.",
  capabilities: ["autonomous-engineering", "persistent-learning"],
  evidence: ["docs/missions/h1-18/LELU-AUTONOMOUS-VALIDATION.md"],
  verified: false,
  kind: "lesson" as const,
};

const marker = process.env.H1_18_MARKER ?? "h1-18-persistent-learning-marker";

if (mode === "write") {
  mkdirSync(dir, { recursive: true });
  const journal = DevelopmentJournal.getInstance();
  const before = journal.entries().length;
  const entry = journal.record({
    ...DISCOVERY,
    title: `${DISCOVERY.title} [${marker}]`,
  });
  const after = journal.entries();
  const readBackInProcess = after.find((candidate) => candidate.id === entry.id) ?? null;
  process.stdout.write(
    JSON.stringify(
      {
        mode,
        marker,
        wrote: entry,
        entriesBefore: before,
        entriesAfter: after.length,
        readBackInSameProcess: readBackInProcess !== null,
        readBackSource: readBackInProcess?.source ?? null,
        storage: storageFacts(),
      },
      null,
      1,
    ) + "\n",
  );
} else {
  const journal = DevelopmentJournal.getInstance();
  const entries = journal.entries();
  const found = entries.filter((entry) => entry.title.includes(marker));
  process.stdout.write(
    JSON.stringify(
      {
        mode,
        marker,
        totalEntries: entries.length,
        explicitEntries: entries.filter((entry) => entry.source === "explicit").length,
        recoveredFromPreviousProcess: found.length,
        recovered: found[0] ?? null,
        storage: storageFacts(),
      },
      null,
      1,
    ) + "\n",
  );
}
