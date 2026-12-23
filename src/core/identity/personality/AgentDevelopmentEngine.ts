/**
 * ==========================================================
 * LÉLU — AGENT DEVELOPMENT ENGINE (H1.21)
 *
 * One engine for every agent, with independent state per agent.
 *
 * The shape of a development loop, and where this enforces it:
 *
 *   observe    → evidence, bounded and deduplicated per trait/day
 *   reflect    → hypotheses (pure), never changes
 *   propose    → a PENDING proposal; nothing is applied
 *   decide     → an explicit acceptance, with evidence checked
 *                again at decision time (contradiction can arrive
 *                between reflection and decision)
 *   persist    → profile + snapshot + revision
 *   measure    → role-scenario deltas, ratios not activity
 *   restore    → an exact earlier revision, kept as history
 *
 * Every accepted change and every restore is recorded through the
 * EXISTING PersonalityGuard, so agent personalities are as
 * traceable and reversible as LÉLU's own identity. This module is
 * not a second identity system: it stores profiles for agents in
 * the existing persistence layer and hands its audit to the
 * existing guard.
 *
 * INDEPENDENCE
 * ------------
 * Profiles are keyed by agent id and never read across agents.
 * Two agents of the same role class share a contract shape and
 * nothing else: their evidence, traits, values, history and
 * confidence are their own.
 * ==========================================================
 */

import MediatedStore from "../../persistence/MediatedStore";
import PersonalityGuard from "../../security/PersonalityGuard";
import AgentKnowledgeExchange from "../../agents/AgentKnowledgeExchange";
import type { LeluAgent } from "../../agents/AgentTypes";
import { contractFor, verifyAuthoredIdentity, type IdentityContract } from "./AgentIdentityContract";
import {
  PROFILE_LIMITS,
  acceptProposal,
  buildProposal,
  createProfile,
  deriveHypotheses,
  recordEvidence,
  rejectProposal,
  renderPersonalityPrompt,
  restoreRevision,
  type AgentPersonalityProfile,
  type DevelopmentHypothesis,
  type EvidenceInput,
  type PersonalityProposal,
  type ScenarioRecord,
} from "./AgentPersonalityProfile";

/** The persistence surface this engine needs. */
export interface PersonalityStore {
  get<T>(key: string): T | null;
  set<T>(key: string, value: T): boolean;
  remove(key: string): void;
}

/**
 * In-memory store for tests and for runtimes with no browser storage.
 * Deliberately not a second persistence path: production always passes
 * the MediatedStore.
 */
export class MemoryPersonalityStore implements PersonalityStore {
  private readonly values = new Map<string, string>();

  public get<T>(key: string): T | null {
    const raw = this.values.get(key);
    if (raw === undefined) return null;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  public set<T>(key: string, value: T): boolean {
    try {
      this.values.set(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  }

  public remove(key: string): void {
    this.values.delete(key);
  }
}

interface PersistedProfiles {
  version: 1;
  profiles: Record<string, AgentPersonalityProfile>;
}

const KEY = "h1.21.agent-personality.v1";

export interface DevelopmentReport {
  agentId: string;
  hypotheses: DevelopmentHypothesis[];
  proposals: PersonalityProposal[];
  contradictions: number;
  status: AgentPersonalityProfile["status"];
  revision: number;
}

export interface Measurement {
  agentId: string;
  before: number | null;
  after: number | null;
  delta: number | null;
  samples: number;
  improved: boolean;
  caveat: string;
}

export interface DecisionOutcome {
  ok: boolean;
  profile: AgentPersonalityProfile;
  reason?: string;
  summary?: string;
}

export default class AgentDevelopmentEngine {
  private static instance: AgentDevelopmentEngine | null = null;

  private constructor(
    private readonly store: PersonalityStore = MediatedStore.getInstance(),
    /** Injectable so a test can share one store between engine and exchange. */
    private readonly exchange: AgentKnowledgeExchange = AgentKnowledgeExchange.getInstance(),
  ) {}

  public static getInstance(): AgentDevelopmentEngine {
    if (!AgentDevelopmentEngine.instance) {
      AgentDevelopmentEngine.instance = new AgentDevelopmentEngine();
    }
    return AgentDevelopmentEngine.instance;
  }

  /** Test seam: a fresh engine over an injected store (e.g. a new process). */
  public static create(store: PersonalityStore, exchange?: AgentKnowledgeExchange): AgentDevelopmentEngine {
    return new AgentDevelopmentEngine(store, exchange);
  }

  public static resetForTests(): void {
    AgentDevelopmentEngine.instance = null;
  }

  private load(): PersistedProfiles {
    const stored = this.store.get<Partial<PersistedProfiles>>(KEY);
    if (!stored || stored.version !== 1 || typeof stored.profiles !== "object" || stored.profiles === null) {
      return { version: 1, profiles: {} };
    }
    return { version: 1, profiles: stored.profiles };
  }

  private save(state: PersistedProfiles): void {
    try {
      this.store.set(KEY, state);
    } catch {
      // Best-effort, like every other store: losing a checkpoint must not
      // fail the work that produced it.
    }
  }

  private persistProfile(profile: AgentPersonalityProfile): AgentPersonalityProfile {
    const state = this.load();
    state.profiles[profile.agentId] = profile;
    this.save(state);
    return profile;
  }

  /** The agent's profile, created from its contract on first use. */
  public profileFor(agent: LeluAgent): AgentPersonalityProfile {
    const contract = contractFor(agent);
    const state = this.load();
    const existing = state.profiles[agent.id];

    if (!existing) {
      const created = createProfile(contract);
      created.integrity = { ...verifyAuthoredIdentity(contract, agent), checkedAt: Date.now() };
      return this.persistProfile(created);
    }

    // THE STORED CONTRACT IS THE AUTHORITY, NOT THE AGENT RECORD.
    //
    // This used to compare a freshly derived contract against the record it
    // was derived from, which is true by construction: an agent rewritten in
    // AgentStore simply re-authored its own contract and the mismatch was
    // invisible. Integrity is a comparison against what was authored when the
    // profile was created — so overwriting the agent no longer silently
    // replaces who it is.
    const mismatches: string[] = [];
    const stored = existing.authored;
    if (contract.authored.name !== stored.name) mismatches.push("name");
    if (contract.authored.role !== stored.role) mismatches.push("role");
    if (contract.authored.description !== stored.description) mismatches.push("description");
    if (contract.authored.personality !== stored.personality) mismatches.push("personality");
    if ((contract.authored.templateId ?? null) !== (stored.templateId ?? null)) mismatches.push("templateId");
    if (contract.fingerprint !== existing.contractFingerprint) mismatches.push("fingerprint");
    const ok = mismatches.length === 0;

    const profile: AgentPersonalityProfile = {
      ...existing,
      // H1.21B: a profile written before procedures existed has none, and
      // must not read as "development without a procedure".
      procedures: existing.procedures ?? [],
      // While the record is intact the contract stays current; once it is not,
      // the authored identity it had is kept as the true one and development
      // is frozen until the owner re-baselines explicitly.
      authored: ok
        ? { ...contract.authored, capabilities: [...contract.authored.capabilities], knowledge: [...contract.authored.knowledge] }
        : { ...stored, capabilities: [...stored.capabilities], knowledge: [...stored.knowledge] },
      integrity: { ok, mismatches, checkedAt: Date.now() },
    };
    return this.persistProfile(profile);
  }

  public contractOf(agent: LeluAgent): IdentityContract {
    return contractFor(agent);
  }

  /** Do not touch an agent that was rewritten behind its contract. */
  private integrityRefusal(agent: LeluAgent): DecisionOutcome | null {
    const profile = this.profileFor(agent);
    if (profile.integrity.ok) return null;
    return {
      ok: false,
      profile,
      reason: `Authored identity changed (${profile.integrity.mismatches.join(", ")}). Development is refused; restore the agent record, or re-baseline the contract deliberately.`,
    };
  }

  /**
   * Deliberately accept a changed authored identity, after the owner has
   * edited the agent on purpose.
   *
   * Immutability protects against SILENT rewrites. An owner editing the
   * record is not a silent rewrite, but it is not nothing either: it is
   * recorded through PersonalityGuard and costs a revision, so the identity
   * change appears in the same history as every development decision.
   */
  public reauthor(agent: LeluAgent, by = "owner"): DecisionOutcome {
    const current = this.profileFor(agent);
    const contract = contractFor(agent);
    const at = Date.now();
    const next: AgentPersonalityProfile = {
      ...current,
      authored: {
        ...contract.authored,
        capabilities: [...contract.authored.capabilities],
        knowledge: [...contract.authored.knowledge],
      },
      contractFingerprint: contract.fingerprint,
      integrity: { ok: true, mismatches: [], checkedAt: at },
      history: [
        ...current.history,
        {
          revision: current.revision,
          at,
          summary: `before re-baselining the authored identity (${current.integrity.mismatches.join(", ") || "none"})`,
          state: {
            traits: current.traits.map((trait) => ({ ...trait, observations: [...trait.observations] })),
            procedures: [...(current.procedures ?? [])],
            values: [...current.values],
            motivations: [...current.motivations],
            expression: { ...current.expression, avoid: [...current.expression.avoid] },
            regulation: { ...current.regulation },
          },
        },
      ].slice(-PROFILE_LIMITS.maxHistory),
      revision: current.revision + 1,
      updatedAt: at,
    };
    this.persistProfile(next);
    PersonalityGuard.getInstance().record({
      source: "user",
      target: `agent:${agent.id}`,
      trigger: "agent-personality-reauthor",
      reason: `Authored identity re-baselined by ${by}.`,
      confidence: 1,
      summary: `${agent.name}: identity contract re-baselined (revision ${next.revision})`.slice(0, 200),
      restore: () => this.persistProfile(current),
    });
    return { ok: true, profile: next, summary: `Authored identity re-baselined (revision ${next.revision}).` };
  }

  /** Record an experience against a trait. */
  public observe(
    agent: LeluAgent,
    input: EvidenceInput,
  ): { ok: boolean; profile: AgentPersonalityProfile; reason?: string } {
    const refusal = this.integrityRefusal(agent);
    if (refusal) return { ok: false, profile: refusal.profile, reason: refusal.reason };

    const current = this.profileFor(agent);
    const result = recordEvidence(current, input);
    if (!result.accepted) return { ok: false, profile: current, reason: result.reason };
    return { ok: true, profile: this.persistProfile(result.profile) };
  }

  /**
   * A completed task is evidence — for the agent's own role traits only.
   *
   * "degraded" is not a failure. A provider that refused or went offline
   * produced no work by this agent, so recording a contradiction would
   * punish the agent for the runtime. It records nothing.
   */
  public observeTaskOutcome(agent: LeluAgent, task: string, ok: boolean | "degraded"): void {
    if (ok === "degraded") return;
    const profile = this.profileFor(agent);
    const trait = profile.traits.find((item) => item.id === primaryTraitFor(profile)) ?? profile.traits[0];
    if (!trait) return;
    try {
      this.observe(agent, {
        kind: "task-outcome",
        traitId: trait.id,
        detail: `${ok ? "Completed" : "Failed"}: ${task.slice(0, 160)}`,
        outcome: ok ? "success" : "failure",
        contradiction: !ok,
      });
    } catch {
      // Development observation must never fail a task that already ran.
    }
  }

  /**
   * Apply knowledge received from another agent to THIS agent's own loop.
   *
   * H1.21's exchange could hand a claim over and record an application, but
   * nothing carried that application into the receiving agent's evidence, so
   * shared knowledge never reached development. This is that join: the
   * exchange still enforces provenance, role-naming and no-verbatim-copying,
   * and only a real application becomes evidence — on the receiver's own
   * trait, in the receiver's own history.
   */
  public applyKnowledge(
    agent: LeluAgent,
    claimId: string,
    application: string,
    options: { traitId?: string } = {},
  ): { ok: boolean; reason?: string; traitId?: string } {
    const refusal = this.integrityRefusal(agent);
    if (refusal) return { ok: false, reason: refusal.reason };

    const profile = this.profileFor(agent);
    const traitId =
      options.traitId && profile.traits.some((trait) => trait.id === options.traitId)
        ? options.traitId
        : profile.traits.find((trait) => trait.id === "perspective-taking")?.id ?? profile.traits[0]?.id;
    if (!traitId) return { ok: false, reason: "This agent has no trait to record the lesson against." };

    const result = this.exchange.recordApplication(agent, claimId, application, { traitId });
    if (!result.ok) return { ok: false, reason: result.refusal };

    const observed = this.observe(agent, {
      kind: result.evidence.kind,
      traitId,
      detail: result.evidence.detail,
      outcome: result.evidence.outcome,
      contradiction: false,
      provenance: result.evidence.provenance,
      at: result.evidence.at,
    });
    if (!observed.ok) return { ok: false, reason: observed.reason, traitId };
    return { ok: true, traitId };
  }

  /**
   * Reflect on the evidence and turn supported hypotheses into PENDING
   * proposals. No profile changes here — that is what makes "no agent
   * automatically accepts a proposed personality change" true.
   */
  public reflect(agent: LeluAgent): DevelopmentReport {
    const profile = this.profileFor(agent);
    const hypotheses = deriveHypotheses(profile);
    let next = profile;
    const created: PersonalityProposal[] = [];
    for (const hypothesis of hypotheses) {
      const result = buildProposal(next, hypothesis);
      next = result.profile;
      if (result.proposal) created.push(result.proposal);
    }
    if (next !== profile) this.persistProfile(next);
    return {
      agentId: agent.id,
      hypotheses,
      proposals: created,
      contradictions: profile.evidence.filter((item) => item.contradiction).length,
      status: next.status,
      revision: next.revision,
    };
  }

  /** Decide a pending proposal. Only an explicit call can change a profile. */
  public decide(
    agent: LeluAgent,
    proposalId: string,
    decision: "accept" | "reject",
    options: { by: string; reason?: string },
  ): DecisionOutcome {
    const refusal = this.integrityRefusal(agent);
    if (refusal) return refusal;

    const profile = this.profileFor(agent);
    const result =
      decision === "accept"
        ? acceptProposal(profile, proposalId, { decidedBy: options.by })
        : rejectProposal(profile, proposalId, options.reason ?? "No reason given.", options.by);

    if (!result.ok) return { ok: false, profile, reason: result.reason };

    this.persistProfile(result.profile);
    const traitName = result.profile.traits.find((item) => item.id === result.proposal.traitId)?.name ?? result.proposal.traitId;
    PersonalityGuard.getInstance().record({
      source: "cognition",
      target: `agent:${agent.id}`,
      trigger: decision === "accept" ? "agent-personality-development" : "agent-personality-rejection",
      reason: result.proposal.rationale || options.reason || "",
      confidence: result.proposal.evidenceIds.length > 0 ? 0.8 : 0.4,
      summary: `${agent.name}: ${result.summary}`.slice(0, 200),
      restore: () => this.persistProfile(profile),
    });
    return { ok: true, profile: result.profile, summary: `${traitName}: ${result.summary}` };
  }

  public history(agent: LeluAgent): AgentPersonalityProfile["history"] {
    return this.profileFor(agent).history;
  }

  public proposals(agent: LeluAgent): PersonalityProposal[] {
    return this.profileFor(agent).proposals;
  }

  /** The procedures this agent has actually been given. */
  public procedures(agent: LeluAgent): AgentPersonalityProfile["procedures"] {
    return this.profileFor(agent).procedures;
  }

  /** Restore an exact revision, recorded and reversible in turn. */
  public rollback(agent: LeluAgent, revision: number, by = "owner"): DecisionOutcome {
    const profile = this.profileFor(agent);
    const result = restoreRevision(profile, revision, by);
    if (!result.ok) return { ok: false, profile, reason: result.reason };
    this.persistProfile(result.profile);
    PersonalityGuard.getInstance().record({
      source: "user",
      target: `agent:${agent.id}`,
      trigger: "agent-personality-rollback",
      reason: `Restore revision ${revision}`,
      confidence: 1,
      summary: `${agent.name}: ${result.summary}`.slice(0, 200),
      restore: () => this.persistProfile(profile),
    });
    return { ok: true, profile: result.profile, summary: result.summary };
  }

  /** Record the result of a role scenario. Scores are 0..1, not effort. */
  public recordScenario(
    agent: LeluAgent,
    scenario: Omit<ScenarioRecord, "at"> & { at?: number },
  ): AgentPersonalityProfile {
    const profile = this.profileFor(agent);
    const record: ScenarioRecord = {
      id: scenario.id,
      score: Math.max(0, Math.min(1, scenario.score)),
      passed: scenario.passed,
      at: scenario.at ?? Date.now(),
      ...(scenario.note ? { note: scenario.note.slice(0, 200) } : {}),
    };
    return this.persistProfile({ ...profile, scenarios: [...profile.scenarios, record].slice(-40) });
  }

  /**
   * Before/after, in the LearningLedger idiom: a metric with no samples is
   * null, never zero, and a delta without enough samples says so.
   */
  public measurement(agent: LeluAgent): Measurement {
    const scenarios = this.profileFor(agent).scenarios;
    if (scenarios.length < 2) {
      return {
        agentId: agent.id,
        before: null,
        after: null,
        delta: null,
        samples: scenarios.length,
        improved: false,
        caveat: "Not measured: fewer than two role scenarios.",
      };
    }
    const ordered = [...scenarios].sort((a, b) => a.at - b.at);
    const midpoint = Math.floor(ordered.length / 2);
    const earlier = ordered.slice(0, midpoint);
    const later = ordered.slice(midpoint);
    const mean = (items: ScenarioRecord[]) => items.reduce((sum, item) => sum + item.score, 0) / items.length;
    const before = mean(earlier);
    const after = mean(later);
    return {
      agentId: agent.id,
      before,
      after,
      delta: after - before,
      samples: ordered.length,
      improved: after - before > 0.02,
      caveat:
        ordered.length < 6
          ? "Small sample; direction is indicative, not established."
          : "Enough scenarios for the comparison to mean something.",
    };
  }

  /** The prompt block for one agent. Empty when nothing has been earned. */
  public promptBlock(agent: LeluAgent): string {
    try {
      return renderPersonalityPrompt(this.profileFor(agent));
    } catch {
      return "";
    }
  }

  /** Every profile this store holds — used by convergence checks. */
  public allProfiles(): AgentPersonalityProfile[] {
    return Object.values(this.load().profiles);
  }

  public reset(): void {
    this.store.remove(KEY);
  }
}

/**
 * The trait a task outcome speaks to. Deterministic per role class, so an
 * agent's experience accrues where its role is actually judged.
 *
 * H1.21A corrected this mapping. It used to point at a general quality
 * ("precision" for safety, "iteration" for creative, "synthesis" for
 * coordination), which meant the trait an agent earned from its work was not
 * the trait its role scenarios test — so development could never be visible in
 * the behaviour it was supposed to improve. Each role now accrues on its
 * JUDGEMENT trait: the one its work is actually judged on.
 */
function primaryTraitFor(profile: AgentPersonalityProfile): string {
  switch (profile.roleClass) {
    case "safety":
      return "escalation-readiness";
    case "protective":
      return "firmness";
    case "relational":
      return "attentive-listening";
    case "analytical":
      return "falsification";
    case "creative":
      return "restraint";
    case "coordination":
      return "routing-judgement";
  }
}

export { renderPersonalityPrompt };
