/**
 * ==========================================================
 * LÉLU — H1.3 WP03: MEASURED PERSISTENCE-COUPLING AUDIT
 *
 * The honest answer to "is persistence application-wide?"
 * cannot be a table typed by hand: it goes stale as soon as
 * another store is written. This measures it from source.
 *
 * A module is counted as a DIRECT COUPLING when it
 *
 *   • imports `storage/KvStore` itself, or
 *   • reads `localStorage` / `sessionStorage` itself,
 *
 * excluding the modules whose job IS the storage layer
 * (KvStore, the local provider, MediatedStore, the snapshot
 * store) and the isolated sandbox worker.
 *
 * It then reports the eight inventoried domains separately, so
 * "mediationScope.applicationWide" can be read against real
 * numbers rather than asserted.
 *
 * Output:
 *   docs/missions/h1-3/evidence/persistence-couplings.tsv
 *   (one row per coupled module: file, kind, inventoried domain or "-")
 *
 * Run: npx tsx scripts/h1-3/audit-persistence-couplings.ts
 * ==========================================================
 */

import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const SRC = path.join(ROOT, "src");
const OUT = path.join(ROOT, "docs/missions/h1-3/evidence/persistence-couplings.tsv");

/** The storage layer itself, plus the sandbox worker, are not couplings. */
const EXEMPT = new Set([
  "src/core/storage/KvStore.ts",
  "src/core/persistence/LocalPersistenceProvider.ts",
  "src/core/persistence/MediatedStore.ts",
  "src/core/persistence/SnapshotStore.ts",
  "src/core/persistence/PersistenceProvider.ts",
  "src/core/engineering/sandbox.worker.ts",
]);

/**
 * Documented exceptions: modules that mention the backend for two bounded,
 * visible reasons rather than bypassing the contract.
 *
 * chatPersistence holds (a) the fallback adapter used only when no provider is
 * registered — it reports `provider: "kvstore-direct"` so the fallback is
 * visible — and (b) the one-time read of the pre-H1.2 legacy chat key. Neither
 * is a second authority.
 */
const SANCTIONED = new Map([
  [
    "src/core/multichat/chatPersistence.ts",
    "visible fallback adapter + one-time legacy key read (documented in H1.2)",
  ],
]);

const INVENTORY: Record<string, string[]> = {
  "chat-history": ["src/core/multichat/MultiChatStore.ts", "src/core/multichat/chatPersistence.ts"],
  "thread-identity": [
    "src/core/conversation/SurfaceContinuity.ts",
    "src/core/thread/ThreadObjects.ts",
    "src/core/thread/ThreadVariants.ts",
    "src/core/asre/SpatialSummon.ts",
  ],
  "workspace-layout": [
    "src/core/interface/InterfaceCompositionStore.ts",
    "src/core/interface/WorkspaceStewardStore.ts",
    "src/core/workspace/briefing.ts",
  ],
  "cosmos-spatial": ["src/core/cosmos/objects/CosmosObjectStore.ts"],
  "neural-map": ["src/core/cognition/KnowledgeGraph.ts", "src/core/neural/multiverse/SavedViews.ts"],
  "user-preferences": [
    "src/core/experience/ExperienceMode.ts",
    "src/core/performance/PerformanceMode.ts",
    "src/core/avatar/LeluCharacterStore.ts",
    "src/core/avatar/OutfitAutopilot.ts",
  ],
  "agent-state": ["src/core/agents/AgentStore.ts", "src/core/cognition/AgentObjectives.ts"],
  "development-records": ["src/core/selfdev/DevelopmentJournal.ts", "src/core/projects/MissionLedger.ts"],
};

function walk(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory)) {
    const full = path.join(directory, entry);
    if (statSync(full).isDirectory()) found.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(entry)) found.push(full);
  }
  return found;
}

const domainFor = new Map<string, string>();
for (const [domain, files] of Object.entries(INVENTORY)) {
  for (const file of files) domainFor.set(file, domain);
}

const rows: Array<{ file: string; kind: string; domain: string }> = [];
for (const absolute of walk(SRC)) {
  const relative = path.relative(ROOT, absolute).split(path.sep).join("/");
  if (EXEMPT.has(relative)) continue;
  if (SANCTIONED.has(relative)) {
    console.log(`SANCTIONED ${relative}: ${SANCTIONED.get(relative)}`);
    continue;
  }
  const text = readFileSync(absolute, "utf8");
  const kinds: string[] = [];
  if (/from\s+["'][^"']*storage\/KvStore["']/.test(text)) kinds.push("KvStore");
  // Only an actual ACCESS counts: `localStorage.getItem(...)`, `localStorage.x`.
  // A `typeof localStorage !== "undefined"` capability guard is not a bypass —
  // it is what keeps a mediated module inert in a non-browser runtime, and
  // removing those guards broke the legacy-import test (H1.3 regression).
  if (/\blocalStorage\s*[?.[]/.test(text)) kinds.push("localStorage");
  if (/\bsessionStorage\s*[?.[]/.test(text)) kinds.push("sessionStorage");
  if (kinds.length === 0) continue;
  const domain = domainFor.get(relative) ?? "-";
  rows.push({ file: relative, kind: kinds.join("+"), domain });
}

rows.sort((a, b) => a.file.localeCompare(b.file));
mkdirSync(path.dirname(OUT), { recursive: true });
const header = "file\tkind\tinventoried_domain\n";
writeFileSync(OUT, header + rows.map((row) => `${row.file}\t${row.kind}\t${row.domain}`).join("\n") + "\n");

const inventoriedCouplings = rows.filter((row) => row.domain !== "-");
const outside = rows.filter((row) => row.domain === "-");

console.log(`coupled modules: ${rows.length}`);
console.log(`  inside the eight inventoried domains: ${inventoriedCouplings.length}`);
console.log(`  outside them (unresolved exceptions): ${outside.length}`);
if (inventoriedCouplings.length > 0) {
  console.log("\nInventoried domains that STILL bypass the provider (this must be empty):");
  for (const row of inventoriedCouplings) console.log(`  ${row.file} [${row.kind}] (${row.domain})`);
}
console.log("\nUnresolved exceptions (outside the eight domains):");
for (const row of outside) console.log(`  ${row.file} [${row.kind}]`);
console.log(`\nwritten: ${path.relative(ROOT, OUT)}`);

// Exit non-zero if a domain the inventory claims is mediated still bypasses
// the contract: that is the condition the mission says must not be claimed.
if (inventoriedCouplings.length > 0) process.exit(1);
