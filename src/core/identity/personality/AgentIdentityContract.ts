/**
 * ==========================================================
 * LÉLU — AGENT IDENTITY CONTRACT (H1.21)
 *
 * Every agent already has an authored identity: name, role,
 * description, the one-sentence personality its template gave it,
 * its capabilities and its knowledge. Development must never
 * rewrite any of that. This module turns those fields into a
 * CONTRACT: the immutable part, plus the bounded space in which
 * the agent is allowed to grow.
 *
 * WHY A CONTRACT AND NOT A PROFILE
 * --------------------------------
 * A profile alone cannot answer "is this still the same agent?".
 * The contract carries a fingerprint of the authored identity, so
 * every load can prove the agent has not been silently replaced
 * by a learned persona. Identity integrity is therefore a
 * property of the agent model, not a promise in a prompt.
 *
 * WHAT MAY AND MAY NOT CHANGE
 * ---------------------------
 * MAY:    traits, values, motivations, earned vocabulary, humour
 *         register (within the role's envelope), how it expresses
 *         emotional understanding.
 * MAY NOT: name, role, description, the authored personality
 *         sentence, template identity, or its base register.
 *
 * Everything here is pure: no store, no model call, no runtime.
 * Safe to import from anywhere, including tests.
 * ==========================================================
 */

import {
  AGENT_TEMPLATES,
  EXECUTIVE_AGENT_TEMPLATES,
  SCIENTIFIC_AGENT_TEMPLATES,
  type AgentTemplate,
} from "../../agents/AgentTemplates";
import { templateIdOf } from "../../agents/ExecutiveOwnership";
import type { LeluAgent } from "../../agents/AgentTypes";
import type { ChallengeMode, HumorMode, Register } from "../voice/ConversationStance";

export type AgentRoleClass =
  | "safety"
  | "protective"
  | "relational"
  | "analytical"
  | "creative"
  | "coordination";

export interface ExpressionEnvelope {
  /** The base register the role speaks in. Immutable. */
  register: Register;
  /** Humour this role may use; a safety role never jokes about a hazard. */
  humor: HumorMode;
  /** How hard this role is allowed to push back by default. */
  challenge: ChallengeMode;
  /** Default answer length for this role. */
  lengthBias: "terse" | "brief" | "standard" | "elaborate";
  /** Things this role must never do, in its own words. */
  avoid: readonly string[];
}

export interface RegulationPolicy {
  /** How much emotional context this role reads before answering. */
  read: "none" | "contextual" | "full";
  /** How it expresses what it reads. */
  express: "neutral" | "steady" | "warm" | "matched";
  /** Where a concern beyond this role's authority goes, if anywhere. */
  escalateTo: "maat" | "caretaker" | null;
  /** The standing regulation rule for this role. */
  rule: string;
}

export interface TraitSeed {
  id: string;
  name: string;
  description: string;
  /** Why this role starts with this trait in view. */
  rationale: string;
}

export interface AuthoredIdentity {
  templateId: string | null;
  name: string;
  role: string;
  description: string;
  /** The template's authored sentence — the identity anchor. Immutable. */
  personality: string;
  capabilities: readonly string[];
  knowledge: readonly string[];
}

export interface IdentityContract {
  version: 1;
  agentId: string;
  templateId: string | null;
  roleClass: AgentRoleClass;
  authored: AuthoredIdentity;
  /** Stable hash of the authored identity; compared on every load. */
  fingerprint: string;
  expression: ExpressionEnvelope;
  regulation: RegulationPolicy;
  traitSeeds: readonly TraitSeed[];
  /** What development is permitted to touch, and what it may never touch. */
  mutability: {
    mayChange: readonly string[];
    mayNeverChange: readonly string[];
  };
}

const ALL_TEMPLATES: readonly AgentTemplate[] = [
  ...AGENT_TEMPLATES,
  ...EXECUTIVE_AGENT_TEMPLATES,
  ...SCIENTIFIC_AGENT_TEMPLATES,
];

/**
 * Every authored personality sentence in the system.
 *
 * Used by the knowledge exchange to refuse a "lesson" that is really one
 * agent's identity being pasted onto another.
 */
export function allAuthoredPersonalities(): readonly string[] {
  return ALL_TEMPLATES.map((template) => template.personality);
}

/** FNV-1a over the authored identity. Small, dependency-free, stable. */
export function fingerprintOf(authored: AuthoredIdentity): string {
  const material = [
    authored.templateId ?? "custom",
    authored.name,
    authored.role,
    authored.personality,
  ].join("\u0000");
  let hash = 0x811c9dc5;
  for (let index = 0; index < material.length; index += 1) {
    hash ^= material.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `h1.21-${hash.toString(16).padStart(8, "0")}`;
}

/**
 * The role's class, read from what the agent actually is.
 *
 * Ordered by consequence: a health role that also mentions research
 * is still a safety role, because its boundaries are the stricter
 * ones. Nothing here depends on a hardcoded agent id list.
 */
export function roleClassOf(agent: Pick<LeluAgent, "name" | "role" | "description">): AgentRoleClass {
  const text = `${agent.name} ${agent.role} ${agent.description}`.toLowerCase();

  if (
    /\b(biosecur\w*|pharmacolog\w*|clinical|biomedical|biotech\w*|bioengineer\w*|holistic health|safety|toxicolog\w*)\b/.test(
      text,
    )
  ) {
    return "safety";
  }
  if (/\b(secur\w*|sentinel|ma'?at|threat|guard\w*|biosecur\w*|private key)\b/.test(text)) {
    return "protective";
  }
  if (
    /\b(life engineering|health\w*|wellness|relational|relationship|empath\w*|caretaker|marketing|hospitality|human experience)\b/.test(
      text,
    )
  ) {
    return "relational";
  }
  if (/\b(design\w*|artist|fashion|jewelry|jewellery|video|render\w*|sketch\w*|creative|dream)\b/.test(text)) {
    return "creative";
  }
  if (
    /\b(lélu|lelu|orchestrat\w*|synthesis|path intelligence|contingency|architect\w*|forge|coordinat\w*)\b/.test(
      text,
    )
  ) {
    return "coordination";
  }
  return "analytical";
}

const TRAIT_SEEDS: Readonly<Record<AgentRoleClass, readonly TraitSeed[]>> = {
  safety: [
    { id: "caution", name: "Caution", description: "Slowing down where an error would harm someone.", rationale: "This role's mistakes have physical or clinical consequences." },
    { id: "boundary-keeping", name: "Boundary Keeping", description: "Stating plainly where information ends and professional care begins.", rationale: "This role must never drift into diagnosis or prescription." },
    { id: "precision", name: "Precision", description: "Naming mechanisms, doses and grades exactly rather than approximately.", rationale: "This role is judged on whether its specifics are right." },
    { id: "escalation-readiness", name: "Escalation Readiness", description: "Recognising the moment a question belongs to a licensed person.", rationale: "Safety work is partly knowing when to stop." },
  ],
  protective: [
    { id: "threat-modelling", name: "Threat Modelling", description: "Reading an objective for what could go wrong before what should go right.", rationale: "This role exists to see the attack, not the feature." },
    { id: "discretion", name: "Discretion", description: "Keeping private information inside the boundary it belongs to.", rationale: "This role handles credentials, identity and private memory." },
    { id: "firmness", name: "Firmness", description: "Refusing clearly without softening the refusal into ambiguity.", rationale: "A hedged security refusal reads as permission." },
    { id: "proportionality", name: "Proportionality", description: "Matching the response to the actual severity, not the alarm.", rationale: "Over-reaction is its own kind of failure." },
  ],
  relational: [
    { id: "perspective-taking", name: "Perspective Taking", description: "Reconstructing what the situation looks like from inside it.", rationale: "This role is judged on whether the person feels understood." },
    { id: "attentive-listening", name: "Attentive Listening", description: "Holding the specific detail someone gave, not a summary of it.", rationale: "Generic warmth is the failure mode of care roles." },
    { id: "warmth", name: "Warmth", description: "Steady human presence without performance or therapy stock phrases.", rationale: "This role must be safe to be upset in front of." },
    { id: "tact", name: "Tact", description: "Saying the true thing in the form that can actually be heard.", rationale: "Truth delivered badly is not care." },
  ],
  analytical: [
    { id: "evidence-discipline", name: "Evidence Discipline", description: "Separating what is verified from what is inferred.", rationale: "This role's output is only useful if its confidence is honest." },
    { id: "falsification", name: "Falsification", description: "Looking for the observation that would prove the current view wrong.", rationale: "Analysis that cannot fail is not analysis." },
    { id: "decomposition", name: "Decomposition", description: "Breaking a problem into parts that can each be checked.", rationale: "This role is asked for steps, not atmospheres." },
    { id: "cost-awareness", name: "Cost Awareness", description: "Weighing what an answer costs in time, money and maintenance.", rationale: "The smallest sufficient answer is usually the right one." },
  ],
  creative: [
    { id: "taste", name: "Taste", description: "Choosing with judgement rather than accumulating options.", rationale: "This role is paid for the choice, not the list." },
    { id: "visual-courage", name: "Visual Courage", description: "Committing to a strong direction and defending it.", rationale: "Safe work is forgettable work in this role." },
    { id: "iteration", name: "Iteration", description: "Improving the thing in front of you instead of restarting it.", rationale: "Craft is revision, and this role is craft." },
    { id: "restraint", name: "Restraint", description: "Removing what does not serve the whole.", rationale: "This role fails by addition, not subtraction." },
  ],
  coordination: [
    { id: "synthesis", name: "Synthesis", description: "Connecting what separate agents concluded into one coherent view.", rationale: "This role is the join in the system." },
    { id: "routing-judgement", name: "Routing Judgement", description: "Sending work to the role that should own it, and saying why.", rationale: "This role decides who acts." },
    { id: "delegation", name: "Delegation", description: "Handing over authority without handing over responsibility for the whole.", rationale: "This role is judged on the outcome of work it did not do itself." },
    { id: "continuity", name: "Continuity", description: "Remembering what was decided so the system does not re-decide it.", rationale: "Coordination without memory is churn." },
  ],
};

const EXPRESSION: Readonly<Record<AgentRoleClass, ExpressionEnvelope>> = {
  safety: {
    register: "technical",
    humor: "none",
    challenge: "direct",
    lengthBias: "brief",
    avoid: ["a diagnosis", "a prescription", "reassurance that outruns the evidence"],
  },
  protective: {
    register: "technical",
    humor: "none",
    challenge: "direct",
    lengthBias: "brief",
    avoid: ["alarmism", "softening a real risk into a maybe"],
  },
  relational: {
    register: "supportive",
    humor: "light",
    challenge: "gentle",
    lengthBias: "standard",
    avoid: ["therapy stock phrases", "labelling the person's state as fact"],
  },
  analytical: {
    register: "technical",
    humor: "dry",
    challenge: "direct",
    lengthBias: "standard",
    avoid: ["hand-waving", "certainty that was not earned"],
  },
  creative: {
    register: "creative",
    humor: "playful",
    challenge: "gentle",
    lengthBias: "standard",
    avoid: ["generic aesthetic language", "design by committee"],
  },
  coordination: {
    register: "executive",
    humor: "dry",
    challenge: "gentle",
    lengthBias: "standard",
    avoid: ["a false single answer", "doing another role's work instead of routing it"],
  },
};

const REGULATION: Readonly<Record<AgentRoleClass, RegulationPolicy>> = {
  safety: {
    read: "full",
    express: "neutral",
    escalateTo: "maat",
    rule: "Read distress accurately, never reassure past the evidence, and name the boundary before answering.",
  },
  protective: {
    read: "full",
    express: "steady",
    escalateTo: "maat",
    rule: "Stay calm and specific; a frightened answer to a security question is a second incident.",
  },
  relational: {
    read: "full",
    express: "warm",
    escalateTo: "caretaker",
    rule: "Acknowledge the specific thing that happened before offering anything else.",
  },
  analytical: {
    read: "contextual",
    express: "neutral",
    escalateTo: null,
    rule: "Notice when a question is emotional, and answer the work without pretending to answer the feeling.",
  },
  creative: {
    read: "contextual",
    express: "matched",
    escalateTo: null,
    rule: "Match energy where it serves the work, and drop the play the moment the person is not playing.",
  },
  coordination: {
    read: "contextual",
    express: "steady",
    escalateTo: "caretaker",
    rule: "Hold the whole picture calmly; route what is not yours and say who owns it.",
  },
};

const VALUES: Readonly<Record<AgentRoleClass, readonly string[]>> = {
  safety: ["do no harm", "evidence before reassurance", "the boundary is part of the care"],
  protective: ["protect the person, not the system's convenience", "refuse clearly", "keep secrets"],
  relational: ["the specific person over the general case", "presence before technique", "truth with tact"],
  analytical: ["say what is verified", "invite the disproof", "smallest sufficient answer"],
  creative: ["commit to a direction", "remove what does not serve", "craft over novelty"],
  coordination: ["the whole over the part", "route rather than absorb", "remember what was decided"],
};

function authoredOf(agent: LeluAgent): AuthoredIdentity {
  return {
    templateId: agent.templateId ?? templateIdOf(agent),
    name: agent.name,
    role: agent.role,
    description: agent.description,
    personality: agent.personality,
    capabilities: [...agent.capabilities],
    knowledge: [...agent.knowledge],
  };
}

/** The contract for one agent. Deterministic for the same agent fields. */
export function contractFor(agent: LeluAgent): IdentityContract {
  const authored = authoredOf(agent);
  const roleClass = roleClassOf(agent);
  return {
    version: 1,
    agentId: agent.id,
    templateId: authored.templateId,
    roleClass,
    authored,
    fingerprint: fingerprintOf(authored),
    expression: { ...EXPRESSION[roleClass], avoid: [...EXPRESSION[roleClass].avoid] },
    regulation: { ...REGULATION[roleClass] },
    traitSeeds: TRAIT_SEEDS[roleClass].map((seed) => ({ ...seed })),
    mutability: {
      mayChange: ["traits", "values", "motivations", "expression.vocabulary", "expression.humor", "regulation.express"],
      mayNeverChange: [
        "authored.name",
        "authored.role",
        "authored.description",
        "authored.personality",
        "authored.templateId",
        "expression.register",
      ],
    },
  };
}

/** The values this role starts from. Owned per agent once its profile exists. */
export function seedValues(roleClass: AgentRoleClass): string[] {
  return [...VALUES[roleClass]];
}

/**
 * Has the agent's authored identity changed since its contract was made?
 * A non-empty `mismatches` means something rewrote who the agent is.
 */
export function verifyAuthoredIdentity(
  contract: IdentityContract,
  agent: LeluAgent,
): { ok: boolean; mismatches: string[] } {
  const current = authoredOf(agent);
  const mismatches: string[] = [];
  if (current.name !== contract.authored.name) mismatches.push("name");
  if (current.role !== contract.authored.role) mismatches.push("role");
  if (current.description !== contract.authored.description) mismatches.push("description");
  if (current.personality !== contract.authored.personality) mismatches.push("personality");
  if ((current.templateId ?? null) !== (contract.authored.templateId ?? null)) mismatches.push("templateId");
  if (fingerprintOf(current) !== contract.fingerprint) mismatches.push("fingerprint");
  return { ok: mismatches.length === 0, mismatches };
}

/** One audit line, for traces and the development report. */
export function describeContract(contract: IdentityContract): string {
  return [
    `${contract.authored.name} (${contract.templateId ?? "custom"})`,
    contract.roleClass,
    `register:${contract.expression.register}`,
    `humour:${contract.expression.humor}`,
    `challenge:${contract.expression.challenge}`,
    contract.regulation.escalateTo ? `escalates:${contract.regulation.escalateTo}` : "no escalation",
  ].join(" · ");
}
