/**
 * ==========================================================
 * LÉLU — PERSISTENCE DOMAIN INVENTORY
 *
 * The persistence provider abstraction is only half the answer.
 * The question that matters is: for each kind of state LÉLU
 * keeps, WHERE does it actually live, and does it survive
 * without a cloud?
 *
 * This inventory is deliberately explicit and deliberately
 * unflattering. It records:
 *
 *   local          the domain is durable on this device with no account;
 *   cloud          the domain has a cloud path (or none);
 *   providerMediated  whether reads/writes go through the
 *                  PersistenceProvider contract. Today almost
 *                  nothing does: the application stores persist
 *                  through KvStore, and the local PROVIDER delegates
 *                  to that same KvStore. That makes the local promise
 *                  true at application level, but it does not make
 *                  every store "provider-mediated".
 *
 * A domain marked providerMediated:false is not a failure. Claiming
 * otherwise would be. tests/mission-44-6-security-persistence.test.ts
 * pins this inventory, and docs/missions/mission-44-6/
 * PERSISTENCE-INTEGRATION.md explains each row.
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

export const PERSISTENCE_DOMAINS: readonly PersistenceDomain[] = [
  {
    id: "chat-history",
    state: "Conversations and their messages",
    owner: "src/core/multichat/MultiChatStore.ts",
    storageKeys: ["persistence.multichat.workspace.v1"],
    local: true,
    cloud: "ContinuityEngine (signals only; requires an authorized transport)",
    // H1.2: reads and writes go through the registered local provider, which
    // delegates to KvStore. This is the ONLY domain where that is true today;
    // claiming it for the rest would be the dishonesty this field exists to
    // prevent. Verified by tests/h1-2-durable-continuity.test.ts, which fails
    // if the provider is bypassed.
    providerMediated: true,
    caveat:
      "Durable as a versioned snapshot (schema, revision, checksum) with an interrupted-write recovery path. Still no direct Supabase write of a conversation.",
  },
  {
    id: "thread-identity",
    state: "Thread/continuation identity and per-thread objects",
    owner: "src/core/conversation/SurfaceContinuity.ts, src/core/thread/ThreadObjects.ts",
    storageKeys: ["lelu.wp18.threads.v1", "lelu.thread.objects.v1", "lelu.thread.variants.v1"],
    local: true,
    cloud: null,
    providerMediated: false,
    caveat: "Thread identity is local-only; nothing in the thread stores contacts a cloud provider.",
  },
  {
    id: "workspace-layout",
    state: "Interface compositions, workspace format and per-conversation stage",
    owner: "src/core/interface/InterfaceCompositionStore.ts, src/core/interface/WorkspaceStewardStore.ts, src/core/workspace/briefing.ts",
    storageKeys: ["interfaces.compositions.v1", "lelu.workspace.steward.v1", "lelu.workspace.format.v1"],
    local: true,
    cloud: null,
    providerMediated: false,
    caveat: "Layouts are local-only by design; a reload restores them without any provider.",
  },
  {
    id: "cosmos-spatial",
    state: "Cosmos objects: identity, geometry, placement, relationships, motion",
    owner: "src/core/cosmos/objects/CosmosObjectStore.ts",
    storageKeys: ["lelu.cosmos.objects.v1"],
    local: true,
    cloud: null,
    providerMediated: false,
    caveat: "The object library and the scene are one store; both are local.",
  },
  {
    id: "neural-map",
    state: "Knowledge-graph nodes, edges and saved neural views",
    owner: "src/core/cognition/KnowledgeGraph.ts, src/core/neural/multiverse/SavedViews.ts",
    storageKeys: ["lelu.cognition.knowledge.v1", "lelu.neural.multiverse.views.v1", "lelu.wp18.neural.v1"],
    local: true,
    cloud: null,
    providerMediated: false,
    caveat: "Relationships are local. A cloud copy would be a new adapter, not an existing behaviour.",
  },
  {
    id: "user-preferences",
    state: "Experience mode, performance mode, character and companion choices",
    owner: "src/core/experience/ExperienceMode.ts, src/core/performance/PerformanceMode.ts, src/core/avatar/LeluCharacterStore.ts",
    storageKeys: ["lelu.experience.v1", "lelu.performance.v1", "lelu.character.v1", "lelu.companion.v1"],
    local: true,
    cloud: null,
    providerMediated: false,
    caveat: "Preferences are per-device; they are not merged across devices.",
  },
  {
    id: "agent-state",
    state: "Agents, their tasks, execution history and objectives",
    owner: "src/core/agents/AgentStore.ts, src/core/cognition/AgentObjectives.ts",
    storageKeys: ["lelu.agents.v1", "lelu.agent.objectives.v1"],
    local: true,
    cloud: null,
    providerMediated: false,
    caveat: "Interrupted runs are marked interrupted on boot; that recovery rule is local.",
  },
  {
    id: "development-records",
    state: "Mission ledger, improvement queue, engineering memory and the development journal",
    owner: "src/core/selfdev/DevelopmentJournal.ts, src/core/projects/MissionLedger.ts",
    storageKeys: ["lelu.selfdev.journal.v1", "lelu.missions.v1", "lelu.improvements.v1", "lelu.selfdev.engineering-memory.v1"],
    local: true,
    cloud: "MissionLedger remote sync (gated by MissionSyncGate; no adapter registered)",
    providerMediated: false,
    caveat: "The ledger keeps its own remote labels and never inherits Supabase connectivity.",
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
