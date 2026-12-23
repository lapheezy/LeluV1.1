/**
 * ==========================================================
 * LÉLU — AGENT KNOWLEDGE EXCHANGE (H1.21)
 *
 * Collective learning without identity collapse.
 *
 * The rule this module is built around:
 *
 *   AN AGENT MAY RECEIVE A CLAIM AND ITS PROVENANCE.
 *   IT MAY NOT RECEIVE ANOTHER AGENT'S VOICE.
 *
 * A claim is a statement plus where it came from. Handing it over
 * produces a RE-DERIVATION TASK in the receiving agent's own role —
 * it does not touch that agent's profile. The receiving agent
 * records how it applied the claim, and that application becomes
 * evidence in its own development loop, attributed to the claim.
 *
 * Three refusals make the boundary mechanical rather than a promise:
 *
 *   · a claim with no provenance is not shareable knowledge;
 *   · a claim that quotes another agent's authored identity is an
 *     identity import, not a lesson;
 *   · an "application" that does not name the receiving agent's own
 *     role is not an application — it is a copy.
 *
 * Convergence detection is separate and deliberately not a failure
 * by itself: two agents in the same role class may legitimately
 * sound alike. It flags drift that crosses the line into one voice
 * wearing many names, for a human decision — never an automatic
 * rewrite.
 * ==========================================================
 */

import type { LeluAgent } from "./AgentTypes";
import {
  allAuthoredPersonalities,
  type IdentityContract,
} from "../identity/personality/AgentIdentityContract";
import type {
  AgentPersonalityProfile,
  PersonalityEvidence,
} from "../identity/personality/AgentPersonalityProfile";
import type { HumanNatureDomain } from "../caretaker/HumanNatureObservatory";
import {
  MemoryPersonalityStore,
  type PersonalityStore,
} from "../identity/personality/AgentDevelopmentEngine";

export interface KnowledgeClaim {
  id: string;
  fromAgentId: string;
  fromTemplateId: string | null;
  domain: HumanNatureDomain;
  claim: string;
  provenance: {
    /** The observatory finding this came from, when there is one. */
    findingId?: string;
    /** The concrete observations behind it. At least one is required. */
    evidence: string[];
  };
  scope: string;
  at: number;
}

export interface ConvergencePair {
  a: string;
  b: string;
  score: number;
  /** What they have in common, so the flag can be judged rather than obeyed. */
  shared: string[];
  flagged: boolean;
}

const KEY = "h1.21.agent-knowledge.v1";
const MAX_CLAIMS = 200;

interface PersistedClaims {
  version: 1;
  claims: KnowledgeClaim[];
}

export type PublishResult =
  | { ok: true; claim: KnowledgeClaim }
  | { ok: false; refusal: string };

export type HandOffResult =
  | { ok: true; claim: KnowledgeClaim; task: string; requires: string[] }
  | { ok: false; refusal: string };

export type ApplicationResult =
  | { ok: true; evidence: PersonalityEvidence }
  | { ok: false; refusal: string };

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

/** Is this claim actually carrying someone else's identity? */
function importsIdentity(claim: string): string | null {
  const normalized = normalize(claim);
  for (const personality of allAuthoredPersonalities()) {
    const candidate = normalize(personality);
    if (candidate.length >= 20 && normalized.includes(candidate)) return personality;
  }
  return null;
}

export default class AgentKnowledgeExchange {
  private static instance: AgentKnowledgeExchange | null = null;

  private constructor(
    private readonly store: PersonalityStore = new MemoryPersonalityStore(),
  ) {}

  public static getInstance(): AgentKnowledgeExchange {
    if (!AgentKnowledgeExchange.instance) {
      AgentKnowledgeExchange.instance = new AgentKnowledgeExchange();
    }
    return AgentKnowledgeExchange.instance;
  }

  public static create(store: PersonalityStore): AgentKnowledgeExchange {
    return new AgentKnowledgeExchange(store);
  }

  /**
   * Bind shared knowledge to the durable store the profiles live in. Called
   * once at runtime start; without it the singleton falls back to memory and
   * a claim would not survive a reload.
   */
  public static configure(store: PersonalityStore): AgentKnowledgeExchange {
    AgentKnowledgeExchange.instance = new AgentKnowledgeExchange(store);
    return AgentKnowledgeExchange.instance;
  }

  public static resetForTests(): void {
    AgentKnowledgeExchange.instance = null;
  }

  private load(): PersistedClaims {
    const stored = this.store.get<Partial<PersistedClaims>>(KEY);
    if (!stored || stored.version !== 1 || !Array.isArray(stored.claims)) {
      return { version: 1, claims: [] };
    }
    return { version: 1, claims: stored.claims };
  }

  private save(state: PersistedClaims): void {
    try {
      this.store.set(KEY, state);
    } catch {
      // best-effort
    }
  }

  /** Offer a claim. It is knowledge only if it can be traced. */
  public publish(
    from: LeluAgent,
    input: {
      domain: HumanNatureDomain;
      claim: string;
      scope?: string;
      findingId?: string;
      evidence: string[];
      at?: number;
    },
  ): PublishResult {
    const claimText = input.claim.trim();
    if (claimText.length < 20) return { ok: false, refusal: "A claim this short is an opinion, not shareable knowledge." };
    if (input.evidence.filter((item) => item.trim().length > 0).length === 0 && !input.findingId) {
      return { ok: false, refusal: "No provenance: a claim needs an observation or an observatory finding." };
    }

    const imported = importsIdentity(claimText);
    if (imported) {
      return {
        ok: false,
        refusal: `This is an identity import, not a lesson: it reproduces another agent's authored personality ("${imported.slice(0, 60)}…").`,
      };
    }

    const at = input.at ?? Date.now();
    const claim: KnowledgeClaim = {
      id: `kc-${at}-${this.load().claims.length}`,
      fromAgentId: from.id,
      fromTemplateId: from.templateId ?? null,
      domain: input.domain,
      claim: claimText.slice(0, 500),
      provenance: {
        ...(input.findingId ? { findingId: input.findingId } : {}),
        evidence: input.evidence.filter((item) => item.trim().length > 0).slice(0, 6),
      },
      scope: (input.scope ?? "General human interaction within this agent's role.").slice(0, 200),
      at,
    };
    const state = this.load();
    this.save({ version: 1, claims: [...state.claims, claim].slice(-MAX_CLAIMS) });
    return { ok: true, claim };
  }

  public claims(): KnowledgeClaim[] {
    return this.load().claims;
  }

  public claim(id: string): KnowledgeClaim | undefined {
    return this.load().claims.find((item) => item.id === id);
  }

  /**
   * Hand a claim to another agent as a re-derivation task.
   *
   * The receiving agent's profile is NOT touched. What it gets is a task
   * phrased in its own role, which its own development loop can turn into
   * evidence if — and only if — it applies the claim.
   */
  public handOff(claimId: string, to: LeluAgent, contract: IdentityContract): HandOffResult {
    const claim = this.claim(claimId);
    if (!claim) return { ok: false, refusal: `No claim "${claimId}".` };
    if (claim.fromAgentId === to.id) return { ok: false, refusal: "An agent cannot exchange knowledge with itself." };
    if (importsIdentity(claim.claim)) {
      return { ok: false, refusal: "Refused: the claim reproduces another agent's authored identity." };
    }

    const task = [
      `${to.name}, you received this claim from ${claim.fromTemplateId ?? "another agent"}:`,
      `"${claim.claim}"`,
      `Its provenance: ${claim.provenance.findingId ? `observatory finding ${claim.provenance.findingId}; ` : ""}${claim.provenance.evidence.join("; ")}`,
      `Decide what it means for YOUR role (${to.role}) and your boundaries (${contract.regulation.rule}).`,
      "Do not adopt its wording or its voice. State how you would apply it differently, or reject it.",
    ].join("\n");

    const requires = [
      "name your own role in the application",
      "cite the claim's provenance",
      "state what you would NOT take from it",
    ];
    return { ok: true, claim, task, requires };
  }

  /**
   * Record how the receiving agent applied a claim. This becomes evidence
   * in that agent's own loop — never a copy of the sender's profile.
   */
  public recordApplication(
    to: LeluAgent,
    claimId: string,
    application: string,
    options: { traitId?: string; at?: number } = {},
  ): ApplicationResult {
    const claim = this.claim(claimId);
    if (!claim) return { ok: false, refusal: `No claim "${claimId}".` };

    const text = application.trim();
    if (text.length < 20) return { ok: false, refusal: "An application must say what was actually done." };

    const roleNamed =
      text.toLowerCase().includes(to.role.toLowerCase().split(/\s+/)[0] ?? "") ||
      text.toLowerCase().includes(to.name.toLowerCase()) ||
      (to.templateId ? text.toLowerCase().includes(to.templateId.toLowerCase()) : false);
    if (!roleNamed) {
      return { ok: false, refusal: "This does not name the receiving agent's own role; it is a copy, not an application." };
    }
    if (normalize(text) === normalize(claim.claim)) {
      return { ok: false, refusal: "The application repeats the claim verbatim; that is adoption, not learning." };
    }

    const at = options.at ?? Date.now();
    const evidence: PersonalityEvidence = {
      id: `ev-${at}-peer-${claimId}`,
      at,
      kind: "peer-lesson",
      traitId: options.traitId ?? "perspective-taking",
      detail: text.slice(0, 400),
      outcome: "mixed",
      contradiction: false,
      signature: `peer-lesson|${claimId}|${normalize(text).slice(0, 120)}`,
      provenance: { fromAgentId: claim.fromAgentId, ...(claim.provenance.findingId ? { findingId: claim.provenance.findingId } : {}) },
    };
    return { ok: true, evidence };
  }

  /**
   * How close two profiles' EXPRESSION has become. Not a verdict on
   * personality: a measurement with the shared traits named.
   */
  public convergence(profiles: AgentPersonalityProfile[], threshold = 0.8): ConvergencePair[] {
    const pairs: ConvergencePair[] = [];
    for (let i = 0; i < profiles.length; i += 1) {
      for (let j = i + 1; j < profiles.length; j += 1) {
        const a = profiles[i];
        const b = profiles[j];
        if (!a || !b) continue;
        const shared: string[] = [];
        let score = 0;

        if (a.expression.humor === b.expression.humor) {
          score += 0.25;
          shared.push(`humour:${a.expression.humor}`);
        }
        if (a.expression.challenge === b.expression.challenge) {
          score += 0.2;
          shared.push(`challenge:${a.expression.challenge}`);
        }
        if (a.expression.register === b.expression.register) {
          score += 0.15;
          shared.push(`register:${a.expression.register}`);
        }

        const valuesA = new Set(a.values.map(normalize));
        const valuesB = new Set(b.values.map(normalize));
        const intersection = [...valuesA].filter((value) => valuesB.has(value));
        const union = new Set([...valuesA, ...valuesB]);
        const valueScore = union.size === 0 ? 0 : intersection.length / union.size;
        score += valueScore * 0.25;
        if (intersection.length > 0) shared.push(`values:${intersection.join("/")}`);

        const earnedA = a.traits.filter((trait) => trait.status !== "candidate").map((trait) => trait.id);
        const earnedB = new Set(b.traits.filter((trait) => trait.status !== "candidate").map((trait) => trait.id));
        const earnedShared = earnedA.filter((id) => earnedB.has(id));
        if (earnedA.length > 0) {
          score += (earnedShared.length / earnedA.length) * 0.15;
          if (earnedShared.length > 0) shared.push(`earned:${earnedShared.join("/")}`);
        }

        const clamped = Math.max(0, Math.min(1, Number(score.toFixed(2))));
        pairs.push({ a: a.agentId, b: b.agentId, score: clamped, shared, flagged: clamped >= threshold });
      }
    }
    return pairs.sort((x, y) => y.score - x.score);
  }

  /** Pairs whose expression has collapsed together, for a human decision. */
  public detectCollapse(profiles: AgentPersonalityProfile[], threshold = 0.8): ConvergencePair[] {
    return this.convergence(profiles, threshold).filter((pair) => pair.flagged);
  }
}

export { KEY as AGENT_KNOWLEDGE_KEY };
