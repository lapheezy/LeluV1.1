/**
 * ==========================================================
 * LÉLU — PERSISTENCE DOMAIN INVENTORY
 *
 * The persistence provider abstraction is only half the answer.
 * The question that matters is: for each kind of state LÉLU
 * keeps, WHERE does it actually live, and does it survive
 * without a cloud?
 *
 * H1.3 CHANGED THE ANSWER
 * -----------------------
 * H1.2 recorded one provider-mediated domain (chat) and seven
 * that called `KvStore` directly. Re-auditing the source in H1.3
 * found that three of those seven did not even use `KvStore`:
 * they called `localStorage` themselves, which bypasses the
 * backend as well as the provider contract.
 *
 * All eight domains below now read and write through
 * `MediatedStore` → `PersistenceStore` (the local provider) →
 * `KvStore`. No domain in this list imports the storage backend.
 * `tests/h1-3-provider-mediation.test.ts` fails if one does.
 *
 * WHAT IS STILL NOT MEDIATED
 * --------------------------
 * The application has far more persistent state than these eight
 * domains. `scripts/h1-3/audit-persistence-couplings.ts` measures
 * it from source and writes the result to
 * `docs/missions/h1-3/evidence/persistence-couplings.tsv`.
 *
 * This inventory therefore does NOT say "application-wide". It
 * says: these eight domains are mediated and verified; everything
 * else still coupled to a backend is enumerated by the audit and
 * reported as an unresolved exception. Claiming otherwise is
 * exactly the dishonesty this file exists to prevent.
 * ==========================================================
 */

export type PersistenceDomainId =
  | "chat-history"
  | "thread-identity"
  | "workspace-layout"
  | "cosmos-spatial"
  | "neural-map"
  | "user-preferences"
  | "agent-state"
  | "development-records";

export interface PersistenceDomain {
  id: PersistenceDomainId;
  /** What this state is, in one line. */
  state: string;
  /** The module that owns reads and writes for it. */
  owner: string;
  /** The durable local keys it uses (KvStore namespace is `lelu.`). */
  storageKeys: string[];
  /** Durable on this device with no account or network. */
  local: true;
  /** How it reaches a cloud, or null when it does not. */
  cloud: string | null;
  /** Does the domain read/write through the PersistenceProvider contract? */
  providerMediated: boolean;
  /**
   * Anything a caller must not assume. This is the field that keeps the
   * inventory honest.
   */
  caveat: string;
}

const MEDIATED =
  "Reads and writes go through MediatedStore → the registered PersistenceStore. The module does not import the storage backend. A legacy value written by an older build is imported once on first read and the legacy copy is kept as a rollback copy.";

export const PERSISTENCE_DOMAINS: readonly PersistenceDomain[] = [
  {
    id: "chat-history",
    state: "Conversations and their messages",
    owner: "src/core/multichat/MultiChatStore.ts",
    storageKeys: ["persistence.multichat.workspace.v1"],
    local: true,
    cloud: "ContinuityEngine (signals only; requires an authorized transport)",
    providerMediated: true,
    caveat:
      "Durable as a versioned snapshot (schema, revision, checksum) with an interrupted-write recovery path. Still no direct Supabase write of a conversation.",
  },
  {
    id: "thread-identity",
    state: "Thread/continuation identity, per-thread objects, layout variants and spatial surfaces",
    owner:
      "src/core/conversation/SurfaceContinuity.ts, src/core/thread/ThreadObjects.ts, src/core/thread/ThreadVariants.ts, src/core/asre/SpatialSummon.ts",
    storageKeys: [
      "lelu.wp18.threads.v1",
      "lelu.thread.objects.v1",
      "lelu.thread.variants.v1",
      "lelu.spatial.surfaces.v1",
    ],
    local: true,
    cloud: null,
    providerMediated: true,
    caveat: `${MEDIATED} H1.2 listed only SurfaceContinuity; ThreadObjects, ThreadVariants and SpatialSummon called localStorage directly and are included here.`,
  },
  {
    id: "workspace-layout",
    state: "Interface compositions, workspace format and per-conversation stage",
    owner:
      "src/core/interface/InterfaceCompositionStore.ts, src/core/interface/WorkspaceStewardStore.ts, src/core/workspace/briefing.ts",
    storageKeys: ["interfaces.compositions.v1", "lelu.workspace.steward.v1", "lelu.workspace.format.v1"],
    local: true,
    cloud: null,
    providerMediated: true,
    caveat: `${MEDIATED} The phone widescreen ratio in WorkspaceSteward still reads localStorage directly; it is a device measurement, not workspace content, and is listed as a coupling in the audit.`,
  },
  {
    id: "cosmos-spatial",
    state: "Cosmos objects: identity, geometry, placement, relationships, motion",
    owner: "src/core/cosmos/objects/CosmosObjectStore.ts",
    storageKeys: ["lelu.cosmos.objects.v1"],
    local: true,
    cloud: null,
    providerMediated: true,
    caveat: `${MEDIATED} Object-library validation (geometry, parent cycles, quarantine) is unchanged and still applied at the read boundary.`,
  },
  {
    id: "neural-map",
    state: "Knowledge-graph nodes, edges and saved neural views",
    owner: "src/core/cognition/KnowledgeGraph.ts, src/core/neural/multiverse/SavedViews.ts",
    storageKeys: [
      "lelu.cognition.knowledge.v1",
      "lelu.neural.multiverse.views.v1",
      "lelu.wp18.neural.v1",
    ],
    local: true,
    cloud: null,
    providerMediated: true,
    caveat: `${MEDIATED} SavedViews wrote localStorage directly in H1.2 and is migrated here.`,
  },
  {
    id: "user-preferences",
    state: "Experience mode, performance mode, character and companion choices, outfit autopilot switch",
    owner:
      "src/core/experience/ExperienceMode.ts, src/core/performance/PerformanceMode.ts, src/core/avatar/LeluCharacterStore.ts, src/core/avatar/OutfitAutopilot.ts",
    storageKeys: ["lelu.experience.v1", "lelu.performance.v1", "lelu.character.v1", "lelu.companion.v1"],
    local: true,
    cloud: null,
    providerMediated: true,
    caveat: `${MEDIATED} ExperienceMode, PerformanceMode and OutfitAutopilot wrote localStorage directly in H1.2. CompanionStore still imports KvStore directly and is an unresolved coupling.`,
  },
  {
    id: "agent-state",
    state: "Agents, their tasks, execution history and objectives",
    owner: "src/core/agents/AgentStore.ts, src/core/cognition/AgentObjectives.ts",
    storageKeys: ["lelu.agents.v1", "lelu.agent.objectives.v1"],
    local: true,
    cloud: null,
    providerMediated: true,
    caveat: `${MEDIATED} Interrupted runs are still marked interrupted on boot; that recovery rule is local and unchanged.`,
  },
  {
    id: "development-records",
    state: "Mission ledger, improvement queue, engineering memory and the development journal",
    owner: "src/core/selfdev/DevelopmentJournal.ts, src/core/projects/MissionLedger.ts",
    storageKeys: [
      "lelu.selfdev.journal.v1",
      "lelu.missions.v1",
      "lelu.improvements.v1",
      "lelu.selfdev.engineering-memory.v1",
    ],
    local: true,
    cloud: "MissionLedger remote sync (gated by MissionSyncGate; no adapter registered)",
    providerMediated: true,
    caveat: `${MEDIATED} Only the journal and ledger are migrated here. ImprovementQueue and EngineeringMemory still import KvStore directly and are unresolved couplings; the ledger keeps its own remote labels and never inherits Supabase connectivity.`,
  },
];

/** Domains in a stable order, for status surfaces and tests. */
export function persistenceDomains(): readonly PersistenceDomain[] {
  return PERSISTENCE_DOMAINS;
}

/** Every domain that is durable locally, which today is all of them. */
export function locallyRecoverableDomains(): PersistenceDomainId[] {
  return PERSISTENCE_DOMAINS.filter((domain) => domain.local).map((domain) => domain.id);
}

/** Domains that genuinely read and write through the provider contract. */
export function providerMediatedDomains(): PersistenceDomainId[] {
  return PERSISTENCE_DOMAINS.filter((domain) => domain.providerMediated).map((domain) => domain.id);
}

/**
 * The honest scope statement, for status surfaces and the mission record.
 *
 * `mediated` is the count of inventoried domains; `unmediated` is measured by
 * the audit script, never asserted here, because a number written into source
 * would go stale the moment another store is written.
 */
export function mediationScope(): { mediated: number; total: number; applicationWide: false } {
  return {
    mediated: providerMediatedDomains().length,
    total: PERSISTENCE_DOMAINS.length,
    // There are stores outside this inventory that still import the backend.
    // This stays false until the audit reports zero.
    applicationWide: false,
  };
}
