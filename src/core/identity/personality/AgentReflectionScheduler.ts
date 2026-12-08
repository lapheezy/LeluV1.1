/**
 * ==========================================================
 * LÉLU — AGENT REFLECTION SCHEDULER (H1.21A)
 *
 * H1.21 built the development engine and gave every agent a profile,
 * but nothing ever called reflect() outside a test. A framework that
 * has to be invoked by hand is not a development process. This is
 * the missing lifecycle: reflection runs on the cognitive loop's
 * existing heartbeat, against the agents that actually did work.
 *
 * WHAT MAKES A REFLECTION LEGITIMATE
 * ----------------------------------
 *  · NEW EVIDENCE. An agent with the same evidence as last time is
 *    not reflected again. Reflection is a reading of experience,
 *    and there is no new experience to read.
 *  · TIME. A floor between reflections, so a burst of five tasks in
 *    one minute is one reflection, not five.
 *  · A BOUNDED REVIEW QUEUE. If an agent already has proposals
 *    waiting for the owner, reflecting again would bury the owner
 *    under duplicates rather than help them decide.
 *  · A DAILY CEILING, and a per-run cap on how many agents are
 *    looked at, so one cycle can never become a development storm.
 *
 * AND WHAT IT MAY NOT DO
 * ----------------------
 * Reflection creates PENDING proposals. It cannot accept one, and
 * the engine's evidence path can only ever demote a trait. An agent
 * therefore cannot acquire a personality change by having a busy
 * week: the owner still decides. `assertNoPromotion` below is the
 * invariant this module's tests hold it to.
 * ==========================================================
 */

import type { LeluAgent } from "../../agents/AgentTypes";
import AgentDevelopmentEngine, { type PersonalityStore } from "./AgentDevelopmentEngine";
import { MemoryPersonalityStore } from "./AgentDevelopmentEngine";
import type { AgentPersonalityProfile } from "./AgentPersonalityProfile";
import type { DevelopmentReport } from "./AgentDevelopmentEngine";

const KEY = "h1.21.agent-reflection.v1";

export const REFLECTION_LIMITS = {
  /** Floor between reflections for one agent. */
  minIntervalMs: 6 * 60 * 60 * 1000,
  /** New pieces of evidence required before another reflection. */
  minNewEvidence: 2,
  /** Agents looked at in one cognitive cycle. */
  maxAgentsPerRun: 3,
  /** Reflections per agent per calendar day. */
  maxReflectionsPerAgentPerDay: 3,
  /** Pending proposals that stop further reflection for that agent. */
  maxPendingProposals: 4,
} as const;

export interface ReflectionRecord {
  lastAt: number;
  evidenceAtLastReflection: number;
  /** Timestamps of recent reflections, oldest first. */
  reflections: number[];
}

interface PersistedReflections {
  version: 1;
  agents: Record<string, ReflectionRecord>;
}

export interface ReflectionDecision {
  agentId: string;
  agentName: string;
  reflected: boolean;
  /** Why, in words the owner can read in the cycle report. */
  reason: string;
  proposals: number;
  hypotheses: number;
}

export interface ReflectionRun {
  at: number;
  reason: string;
  decisions: ReflectionDecision[];
  reflected: number;
  skipped: number;
  /** Proposals created by this run. */
  proposals: number;
}

export interface ReflectionOptions {
  /** "cognitive-cycle", "task", "owner". Recorded with the run. */
  reason?: string;
  now?: number;
  /** The owner asking for reflection now still has to clear the evidence gate. */
  force?: boolean;
  maxAgents?: number;
}

function dayOf(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

export default class AgentReflectionScheduler {
  private static instance: AgentReflectionScheduler | null = null;

  private constructor(
    private readonly personalityStore: PersonalityStore,
    private readonly engine: AgentDevelopmentEngine,
  ) {}

  public static getInstance(): AgentReflectionScheduler {
    if (!AgentReflectionScheduler.instance) {
      AgentReflectionScheduler.instance = new AgentReflectionScheduler(
        // The cognitive loop can rebind this through configure() when it
        // wants reflection state in the same store as the profiles.
        defaultStore(),
        AgentDevelopmentEngine.getInstance(),
      );
    }
    return AgentReflectionScheduler.instance;
  }

  /**
   * Bind reflection state to a persistence store, and its engine with it.
   * Production passes the MediatedStore the profiles already live in.
   */
  public static configure(store: PersonalityStore, engine?: AgentDevelopmentEngine): AgentReflectionScheduler {
    AgentReflectionScheduler.instance = new AgentReflectionScheduler(store, engine ?? AgentDevelopmentEngine.getInstance());
    return AgentReflectionScheduler.instance;
  }

  /** Test seam: a fresh scheduler over an injected store and engine. */
  public static create(store: PersonalityStore, engine: AgentDevelopmentEngine): AgentReflectionScheduler {
    return new AgentReflectionScheduler(store, engine);
  }

  public static resetForTests(): void {
    AgentReflectionScheduler.instance = null;
  }

  private load(): PersistedReflections {
    const stored = this.personalityStore.get<Partial<PersistedReflections>>(KEY);
    if (!stored || stored.version !== 1 || typeof stored.agents !== "object" || stored.agents === null) {
      return { version: 1, agents: {} };
    }
    return { version: 1, agents: stored.agents };
  }

  private save(state: PersistedReflections): void {
    try {
      this.personalityStore.set(KEY, state);
    } catch {
      // Losing reflection bookkeeping must not fail the cycle that ran it.
    }
  }

  /** Read-only: when this agent last reflected, and how much it had seen. */
  public status(agentId: string): ReflectionRecord | null {
    return this.load().agents[agentId] ?? null;
  }

  /**
   * Reflect on every agent that has earned it. Returns one decision per
   * agent considered, including refusals, so a quiet cycle is
   * distinguishable from a broken one.
   */
  public run(agents: readonly LeluAgent[], options: ReflectionOptions = {}): ReflectionRun {
    const now = options.now ?? Date.now();
    const reason = options.reason ?? "cognitive-cycle";
    const decisions: ReflectionDecision[] = [];
    const state = this.load();
    let reflected = 0;
    let created = 0;
    const limit = Math.max(1, options.maxAgents ?? REFLECTION_LIMITS.maxAgentsPerRun);

    for (const agent of agents) {
      const record = state.agents[agent.id] ?? null;
      let profile: AgentPersonalityProfile;
      try {
        profile = this.engine.profileFor(agent);
      } catch {
        decisions.push({ agentId: agent.id, agentName: agent.name, reflected: false, reason: "Profile unavailable.", proposals: 0, hypotheses: 0 });
        continue;
      }

      const refusal = this.refusalFor(agent, profile, record, now, options.force === true);
      if (refusal) {
        decisions.push({ agentId: agent.id, agentName: agent.name, reflected: false, reason: refusal, proposals: 0, hypotheses: 0 });
        continue;
      }
      if (reflected >= limit) {
        decisions.push({
          agentId: agent.id,
          agentName: agent.name,
          reflected: false,
          reason: `Per-cycle reflection cap reached (${limit}).`,
          proposals: 0,
          hypotheses: 0,
        });
        continue;
      }

      let report: DevelopmentReport;
      try {
        report = this.engine.reflect(agent);
      } catch (error) {
        decisions.push({
          agentId: agent.id,
          agentName: agent.name,
          reflected: false,
          reason: `Reflection failed (contained): ${error instanceof Error ? error.message : String(error)}`,
          proposals: 0,
          hypotheses: 0,
        });
        continue;
      }

      const fresh = this.load();
      const previous = fresh.agents[agent.id]?.reflections ?? [];
      fresh.agents[agent.id] = {
        lastAt: now,
        evidenceAtLastReflection: this.engine.profileFor(agent).evidence.length,
        reflections: [...previous, now].filter((at) => dayOf(at) === dayOf(now)).slice(-REFLECTION_LIMITS.maxReflectionsPerAgentPerDay),
      };
      this.save(fresh);

      reflected += 1;
      created += report.proposals.length;
      decisions.push({
        agentId: agent.id,
        agentName: agent.name,
        reflected: true,
        reason:
          report.proposals.length > 0
            ? `${report.proposals.length} proposal(s) awaiting review; ${report.hypotheses.length} hypothesis/hypotheses, ${report.contradictions} contradiction(s).`
            : `${report.hypotheses.length} hypothesis/hypotheses, none ready for a proposal.`,
        proposals: report.proposals.length,
        hypotheses: report.hypotheses.length,
      });
    }

    return {
      at: now,
      reason,
      decisions,
      reflected,
      skipped: decisions.filter((decision) => !decision.reflected).length,
      proposals: created,
    };
  }

  /**
   * Why this agent is not reflected right now, or null when it is due.
   * Ordered from the most permanent reason to the most temporary, so the
   * report explains the real obstacle rather than the last one checked.
   */
  private refusalFor(
    agent: LeluAgent,
    profile: AgentPersonalityProfile,
    record: ReflectionRecord | null,
    now: number,
    force: boolean,
  ): string | null {
    if (agent.status === "archived") return "Agent is archived.";
    if (!profile.integrity.ok) {
      return `Authored identity changed (${profile.integrity.mismatches.join(", ")}); development is frozen.`;
    }
    if (profile.proposals.filter((proposal) => proposal.status === "pending").length >= REFLECTION_LIMITS.maxPendingProposals) {
      return "Enough proposals are already awaiting the owner's decision.";
    }
    if (!record) {
      // First reflection: an agent with no evidence at all has nothing to reflect on.
      if (profile.evidence.length === 0) return "No experience recorded yet.";
      return null;
    }

    const newEvidence = profile.evidence.length - record.evidenceAtLastReflection;
    if (newEvidence < REFLECTION_LIMITS.minNewEvidence) {
      return `Only ${Math.max(0, newEvidence)} new observation(s) since the last reflection; ${REFLECTION_LIMITS.minNewEvidence} required.`;
    }

    const today = record.reflections.filter((at) => dayOf(at) === dayOf(now)).length;
    if (today >= REFLECTION_LIMITS.maxReflectionsPerAgentPerDay) {
      return `Daily reflection ceiling reached (${REFLECTION_LIMITS.maxReflectionsPerAgentPerDay}).`;
    }

    // The owner may ask for reflection before the interval, but never without
    // the evidence gate above: a request is consent to look, not proof there
    // is anything to see.
    if (!force && now - record.lastAt < REFLECTION_LIMITS.minIntervalMs) {
      const hours = ((REFLECTION_LIMITS.minIntervalMs - (now - record.lastAt)) / 3_600_000).toFixed(1);
      return `Not due yet — ${hours}h until this agent's next reflection.`;
    }
    return null;
  }

  /**
   * The invariant the whole module exists to keep: a reflection run never
   * changes a trait's status on its own. Returns a description of the
   * violation, or null when the profiles agree.
   */
  public assertNoPromotion(before: AgentPersonalityProfile, after: AgentPersonalityProfile): string | null {
    for (const trait of after.traits) {
      const previous = before.traits.find((item) => item.id === trait.id);
      if (!previous) return `Trait ${trait.id} appeared during reflection.`;
      if (previous.status !== trait.status) {
        return `Reflection changed ${trait.name} from ${previous.status} to ${trait.status}.`;
      }
    }
    if (after.revision !== before.revision) return "Reflection changed the profile revision.";
    return null;
  }

  public reset(): void {
    try {
      this.personalityStore.remove(KEY);
    } catch {
      // best-effort
    }
  }
}

/**
 * The lazy default store. Importing MediatedStore at module scope would
 * pull the whole persistence stack into every consumer of the engine,
 * including the pure contract tests, so the default is looked up once
 * here and the loop rebinds it explicitly.
 */
function defaultStore(): PersonalityStore {
  return new MemoryPersonalityStore();
}
