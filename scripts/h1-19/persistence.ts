/**
 * ==========================================================
 * H1.19 — CROSS-PROCESS MEMORY ACCEPTANCE (Test A)
 *
 * Two independent OS processes, no state copied between them by
 * this script. The first writes through LÉLU's real journal and
 * the real runtime file store; the second starts afterwards and
 * reads. If the second one sees the entry, her own persistence
 * chain carried it.
 *
 * H1.18 did the same thing and got `explicitEntries: 0`. The
 * cause was not the journal: this script's predecessor never
 * installed a durable local authority, so `MediatedStore` resolved
 * the browser provider, which has nowhere to write without a
 * window and fell back to an in-process Map. H1.19's
 * `installRuntimePersistence()` is durable by default, and this
 * harness passes an explicit file so the acceptance test cannot
 * depend on the default.
 *
 * Modes:
 *   facts      what this process can see about storage, writes nothing
 *   write      record the marker entry through the journal
 *   update     rewrite the same entry with a second marker's content
 *   read       count the marker entries and report the last one
 *
 * Environment:
 *   H1_19_STORE   the store file (required except for `facts` without one)
 *   H1_19_MARKER  the marker text to write and look for
 *
 *   tsx scripts/h1-19/persistence.ts write
 * ==========================================================
 */

import { existsSync, statSync } from "node:fs";
import path from "node:path";
import DevelopmentJournal from "../../src/core/selfdev/DevelopmentJournal.ts";
import MissionCheckpointStore from "../../src/core/selfdev/MissionCheckpoint.ts";
import { installRuntimePersistence, runtimePersistenceStatus } from "../../plugins/runtimePersistence.ts";

const mode = (process.argv[2] ?? "read").trim();
const storeFile = process.env.H1_19_STORE?.trim() || "";
const marker = process.env.H1_19_MARKER?.trim() || "h1-19-marker";

function emit(payload: Record<string, unknown>): void {
  process.stdout.write(`${JSON.stringify({ mode, marker, pid: process.pid, ...payload }, null, 1)}\n`);
}

if (storeFile.length === 0 && mode !== "facts") {
  emit({ error: "H1_19_STORE is required for every mode that touches the journal." });
  process.exitCode = 2;
} else {
  // Install BEFORE the journal singleton is constructed: its constructor reads
  // the store, so a late install would leave the in-memory copy empty and the
  // next write would overwrite the file with nothing.
  const installation = installRuntimePersistence(storeFile ? { file: storeFile } : {});

  const facts = {
    node: process.version,
    hasWindow: typeof (globalThis as { window?: unknown }).window !== "undefined",
    installation,
    installationStatus: runtimePersistenceStatus(),
    storeFile: storeFile || null,
    storeFileExists: storeFile ? existsSync(storeFile) : false,
    storeFileBytes: storeFile && existsSync(storeFile) ? statSync(storeFile).size : 0,
  };

  const journal = DevelopmentJournal.getInstance();

  if (mode === "facts") {
    emit({ storage: facts, journalDurability: journal.durability(), entries: journal.entries().length });
  } else if (mode === "write") {
    const entry = journal.record({
      kind: "lesson",
      title: `H1.19 cross-process memory: ${marker}`,
      detail:
        "Recorded by scripts/h1-19/persistence.ts to test whether a journal entry survives an independent " +
        "process restart. The second process must find this without being told what it says.",
      capabilities: ["persistent-learning", "autonomous-objective-generation"],
      evidence: ["docs/missions/h1-19/H1-19-ACCEPTANCE-TESTS.md"],
      verified: false,
    });
    const checkpoints = MissionCheckpointStore.getInstance();
    const checkpoint = checkpoints.create({
      objective: `H1.19 cross-process checkpoint: ${marker}`,
      stage: "verify",
      status: "active",
    });
    emit({
      storage: facts,
      wrote: entry,
      journalDurability: journal.durability(),
      checkpoint,
      checkpointDurability: checkpoints.durability(),
    });
  } else if (mode === "update") {
    const existing = journal.entries().find((entry) => entry.title.includes(marker));
    if (!existing) {
      emit({ error: "No entry to update in this process; refusing to create one and call it an update." });
      process.exitCode = 3;
    } else {
      const updated = journal.record({
        kind: "lesson",
        title: `H1.19 cross-process memory (updated): ${marker}`,
        detail: `Updated in a fresh process at ${new Date().toISOString()}; the previous entry id was ${existing.id}.`,
        capabilities: ["persistent-learning"],
        evidence: ["docs/missions/h1-19/H1-19-ACCEPTANCE-TESTS.md"],
        verified: true,
      });
      emit({ storage: facts, previous: existing, updated, journalDurability: journal.durability() });
    }
  } else {
    const entries = journal.entries();
    const found = entries.filter((entry) => entry.title.includes(marker));
    const checkpoints = MissionCheckpointStore.getInstance()
      .list()
      .filter((checkpoint) => checkpoint.objective.includes(marker));
    emit({
      storage: facts,
      totalEntries: entries.length,
      explicitEntries: entries.filter((entry) => entry.source === "explicit").length,
      recoveredFromPreviousProcess: found.length,
      recovered: found[0] ?? null,
      recoveredAll: found,
      checkpointsRecovered: checkpoints.length,
      checkpoint: checkpoints[0] ?? null,
      journalDurability: journal.durability(),
      storePath: storeFile ? path.basename(storeFile) : null,
    });
  }
}
