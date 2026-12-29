/**
 * ==========================================================
 * LÉLU — AGENT PERSONALITY PROFILE (H1.21)
 *
 * The individual half of the framework. LÉLU's own identity layer
 * already established the rules this follows:
 *
 *   • evidence accumulates, and a single observation cannot promote
 *     a trait (LeluIdentity's drift protection);
 *   • a trait has a lifecycle, not a boolean;
 *   • contradictory evidence is first-class, not an error;
 *   • the agent never promotes itself — a proposal must be decided.
 *
 * What is different here is OWNERSHIP. There is one profile per
 * agent, seeded from that agent's contract, and it can only ever
 * describe that agent. Nothing in this module reads another
 * agent's profile, so two agents given the same evidence still
 * diverge, because each has its own authored role and its own
 * history.
 *
 * These are pure functions over an immutable profile object: the
 * engine persists the result. No store, no model call, no clock
 * beyond what the caller passes.
 * ==========================================================
 */

import type { TraitStatus } from "../LeluIdentity";
import {
  copyProcedure,
  renderProcedure,
  validProcedureFor,
  type BehaviourProcedure,
} from "./BehaviourProcedures";
import {
  seedValues,
  type AgentRoleClass,
  type AuthoredIdentity,
  type ExpressionEnvelope,
  type IdentityContract,
  type RegulationPolicy,
  type TraitSeed,
} from "./AgentIdentityContract";

/** Mirrors LeluIdentity's promotion discipline, kept explicit and testable. */
export const PROFILE_THRESHOLDS = {
  emergingEvidence: 3,
  emergingConfidence: 0.45,
  establishedEvidence: 6,
  establishedConfidence: 0.65,
  contestEvidence: 3,
  contestShare: 0.5,
  retireConfidence: 0.25,
  supportStep: 0.06,
  contradictionStep: 0.08,
} as const;

export const PROFILE_LIMITS = {
  evidencePerTraitPerDay: 3,
  maxEvidence: 240,
  maxProposals: 60,
  maxHistory: 60,
  maxObservationsPerTrait: 12,
} as const;

export type EvidenceKind = "task-outcome" | "correction" | "peer-lesson" | "scenario" | "observation";

export type EvidenceOutcome = "success" | "failure" | "mixed" | "unknown";

export interface PersonalityTrait {
  id: string;
  name: string;
  description: string;
  /** 0..1 — how much of this trait the agent has shown. */
  strength: number;
  /** 0..1 — how much the evidence can be trusted. */
  confidence: number;
  status: TraitStatus;
  evidenceCount: number;
  contrarianCount: number;
  firstObservedAt: number;
  lastObservedAt: number;
  observations: string[];
  direction: "increasing" | "stable" | "decreasing" | "unknown";
}

export interface PersonalityEvidence {
  id: string;
  at: number;
  kind: EvidenceKind;
  traitId: string;
  detail: string;
  outcome: EvidenceOutcome;
  contradiction: boolean;
  /** Deduplication key: the same observation is not evidence twice. */
  signature: string;
  provenance?: {
    findingId?: string;
    fromAgentId?: string;
    scenarioId?: string;
  };
}

export type ProposalStatus = "pending" | "accepted" | "rejected";

export interface PersonalityProposal {
  id: string;
  kind: "trait" | "expression" | "value";
  traitId: string;
  rationale: string;
  evidenceIds: string[];
  status: ProposalStatus;
  at: number;
  /**
   * H1.21B: the operational half of the proposal. A proposal without one
   * is a label, and a label changes no decision, so it is not proposed.
   */
  procedure?: BehaviourProcedure;
  decidedAt?: number;
  decidedBy?: string;
  rejectionReason?: string;
}

/** A procedure that survived a decision. Frozen at acceptance time. */
export interface AcceptedProcedure {
  traitId: string;
  proposalId: string;
  acceptedAt: number;
  /** The revision the acceptance created; history is keyed by it. */
  revision: number;
  procedure: BehaviourProcedure;
}

export interface ProfileSnapshot {
  revision: number;
  at: number;
  summary: string;
  state: {
    traits: PersonalityTrait[];
    procedures: AcceptedProcedure[];
    values: string[];
    motivations: string[];
    expression: ExpressionEnvelope;
    regulation: RegulationPolicy;
  };
}

export interface ScenarioRecord {
  id: string;
  at: number;
  score: number;
  passed: boolean;
  note?: string;
}

export interface AgentPersonalityProfile {
  version: 1;
  agentId: string;
  templateId: string | null;
  roleClass: AgentRoleClass;
  /** Mirrors the contract's authored identity, for integrity checks. */
  authored: AuthoredIdentity;
  contractFingerprint: string;
  traits: PersonalityTrait[];
  /** Procedures installed by accepted proposals. Empty until one is accepted. */
  procedures: AcceptedProcedure[];
  values: string[];
  motivations: string[];
  expression: ExpressionEnvelope;
  regulation: RegulationPolicy;
  evidence: PersonalityEvidence[];
  proposals: PersonalityProposal[];
  history: ProfileSnapshot[];
  scenarios: ScenarioRecord[];
  revision: number;
  /** "authored" until the first accepted change, then "developing". */
  status: "authored" | "developing" | "restored";
  integrity: { ok: boolean; mismatches: string[]; checkedAt: number };
  createdAt: number;
  updatedAt: number;
}

function nowClock(): number {
  return Date.now();
}

function seedTrait(seed: TraitSeed, at: number): PersonalityTrait {
  return {
    id: seed.id,
    name: seed.name,
    description: seed.description,
    strength: 0,
    // A prior, exactly as LeluIdentity seeds its traits: it is not a claim
    // about the agent, and status stays "candidate" until a decision.
    confidence: 0.3,
    status: "candidate",
    evidenceCount: 0,
    contrarianCount: 0,
    firstObservedAt: at,
    lastObservedAt: at,
    observations: [],
    direction: "unknown",
  };
}

/** A fresh profile: the contract's seeds, no evidence, no claims. */
export function createProfile(contract: IdentityContract, at = nowClock()): AgentPersonalityProfile {
  return {
    version: 1,
    agentId: contract.agentId,
    templateId: contract.templateId,
    roleClass: contract.roleClass,
    authored: { ...contract.authored, capabilities: [...contract.authored.capabilities], knowledge: [...contract.authored.knowledge] },
    contractFingerprint: contract.fingerprint,
    traits: contract.traitSeeds.map((seed) => seedTrait(seed, at)),
    procedures: [],
    values: seedValues(contract.roleClass),
    motivations: [],
    expression: { ...contract.expression, avoid: [...contract.expression.avoid] },
    regulation: { ...contract.regulation },
    evidence: [],
    proposals: [],
    history: [],
    scenarios: [],
    revision: 0,
    status: "authored",
    integrity: { ok: true, mismatches: [], checkedAt: at },
    createdAt: at,
    updatedAt: at,
  };
}

/** The lifecycle rule, in one place. */
export function statusFor(trait: PersonalityTrait, evidenceCount: number, contrarianCount: number): TraitStatus {
  const decided = evidenceCount + contrarianCount;
  if (decided === 0) return "candidate";
  const contradictionShare = contrarianCount / decided;

  if (trait.confidence < PROFILE_THRESHOLDS.retireConfidence && decided >= PROFILE_THRESHOLDS.emergingEvidence) {
    return "retired";
  }
  if (contrarianCount >= PROFILE_THRESHOLDS.contestEvidence) {
    // Contradiction that dominates the evidence contests the trait outright.
    if (contradictionShare >= PROFILE_THRESHOLDS.contestShare) return "evolving";
  }
  if (trait.confidence < 0.4 && contrarianCount > evidenceCount) return "declining";
  if (
    evidenceCount >= PROFILE_THRESHOLDS.establishedEvidence &&
    trait.confidence >= PROFILE_THRESHOLDS.establishedConfidence &&
    contradictionShare < PROFILE_THRESHOLDS.contestShare
  ) {
    return "established";
  }
  if (
    evidenceCount >= PROFILE_THRESHOLDS.emergingEvidence &&
    trait.confidence >= PROFILE_THRESHOLDS.emergingConfidence &&
    contradictionShare < PROFILE_THRESHOLDS.contestShare
  ) {
    return "emerging";
  }
  return "candidate";
}

export interface EvidenceInput {
  kind: EvidenceKind;
  traitId: string;
  detail: string;
  outcome: EvidenceOutcome;
  contradiction?: boolean;
  provenance?: PersonalityEvidence["provenance"];
  at?: number;
}

function signatureOf(kind: EvidenceKind, traitId: string, detail: string): string {
  return `${kind}|${traitId}|${detail.trim().toLowerCase().slice(0, 160)}`;
}

function dayOf(at: number): string {
  return new Date(at).toISOString().slice(0, 10);
}

/**
 * Record one piece of evidence against a trait.
 *
 * Bounded and deduplicated: the same observation in the same day is
 * not two pieces of evidence, and no trait can be promoted by one
 * enthusiastic afternoon.
 */
export function recordEvidence(
  profile: AgentPersonalityProfile,
  input: EvidenceInput,
): { profile: AgentPersonalityProfile; accepted: boolean; reason?: string } {
  const at = input.at ?? nowClock();
  const trait = profile.traits.find((item) => item.id === input.traitId);
  if (!trait) return { profile, accepted: false, reason: `No trait "${input.traitId}" on this agent's contract.` };

  const signature = signatureOf(input.kind, input.traitId, input.detail);
  const sameDay = profile.evidence.filter(
    (item) => item.traitId === input.traitId && dayOf(item.at) === dayOf(at),
  );
  if (sameDay.some((item) => item.signature === signature)) {
    return { profile, accepted: false, reason: "This observation is already recorded for today." };
  }
  if (sameDay.length >= PROFILE_LIMITS.evidencePerTraitPerDay) {
    return { profile, accepted: false, reason: "Daily evidence cap reached for this trait." };
  }

  const contradiction = input.contradiction === true;
  const evidence: PersonalityEvidence = {
    id: `ev-${at}-${profile.agentId.slice(0, 8)}-${profile.evidence.length}`,
    at,
    kind: input.kind,
    traitId: input.traitId,
    detail: input.detail.trim().slice(0, 400),
    outcome: input.outcome,
    contradiction,
    signature,
    ...(input.provenance ? { provenance: input.provenance } : {}),
  };

  const previousConfidence = trait.confidence;
  const evidenceCount = trait.evidenceCount + (contradiction ? 0 : 1);
  const contrarianCount = trait.contrarianCount + (contradiction ? 1 : 0);
  const confidence = Math.max(
    0,
    Math.min(
      1,
      trait.confidence + (contradiction ? -PROFILE_THRESHOLDS.contradictionStep : PROFILE_THRESHOLDS.supportStep),
    ),
  );
  const strength = Math.max(0, Math.min(1, trait.strength + (contradiction ? -0.04 : 0.05)));
  const observations = contradiction
    ? trait.observations
    : [...trait.observations, evidence.detail].slice(-PROFILE_LIMITS.maxObservationsPerTrait);
  const nextTrait: PersonalityTrait = {
    ...trait,
    confidence,
    strength,
    evidenceCount,
    contrarianCount,
    lastObservedAt: at,
    observations,
    direction:
      Math.abs(confidence - previousConfidence) < 0.01
        ? "stable"
        : confidence > previousConfidence
          ? "increasing"
          : "decreasing",
  };
  // Evidence may only ever DEMOTE a trait. Promotion happens in
  // acceptProposal() and nowhere else, so an agent cannot acquire a
  // personality change merely by having experiences.
  const computed = statusFor(nextTrait, evidenceCount, contrarianCount);
  const demoted = computed === "evolving" || computed === "declining" || computed === "retired";
  nextTrait.status = demoted && trait.status !== "retired" ? computed : trait.status;

  return {
    profile: {
      ...profile,
      traits: profile.traits.map((item) => (item.id === trait.id ? nextTrait : item)),
      evidence: [...profile.evidence, evidence].slice(-PROFILE_LIMITS.maxEvidence),
      updatedAt: at,
    },
    accepted: true,
  };
}

export interface DevelopmentHypothesis {
  traitId: string;
  traitName: string;
  kind: PersonalityProposal["kind"];
  rationale: string;
  evidenceIds: string[];
  confidence: number;
  contradictions: number;
  blocked: boolean;
  blockedReason?: string;
  /** What acceptance would install. Absence blocks the hypothesis. */
  procedure?: BehaviourProcedure;
}

/**
 * What the evidence currently supports — as a hypothesis, never a change.
 *
 * A hypothesis is blocked when contradiction is too strong, when
 * there is not enough evidence, or when the trait is already at the
 * status the evidence would give it.
 */
export function deriveHypotheses(profile: AgentPersonalityProfile): DevelopmentHypothesis[] {
  const hypotheses: DevelopmentHypothesis[] = [];
  for (const trait of profile.traits) {
    const supporting = profile.evidence.filter((item) => item.traitId === trait.id && !item.contradiction);
    const opposing = profile.evidence.filter((item) => item.traitId === trait.id && item.contradiction);
    if (supporting.length === 0 && opposing.length === 0) continue;
    // The procedure is resolved at hypothesis time, so what a proposal would
    // install is visible in the review surface before any decision.
    const procedure = validProcedureFor(profile.roleClass, trait.id) ?? undefined;

    const decided = supporting.length + opposing.length;
    const contradictionShare = opposing.length / decided;
    const contested = opposing.length >= PROFILE_THRESHOLDS.contestEvidence && contradictionShare >= PROFILE_THRESHOLDS.contestShare;

    if (contested) {
      hypotheses.push({
        traitId: trait.id,
        traitName: trait.name,
        kind: "trait",
        rationale: `${opposing.length} contradictory observation(s) against ${supporting.length} supporting; the trait is contested rather than earned.`,
        evidenceIds: [...supporting, ...opposing].map((item) => item.id),
        confidence: trait.confidence,
        contradictions: opposing.length,
        blocked: true,
        blockedReason: "Contradictory evidence dominates; no change is proposed.",
        ...(procedure ? { procedure } : {}),
      });
      continue;
    }

    const readyForEmerging =
      trait.status === "candidate" &&
      supporting.length >= PROFILE_THRESHOLDS.emergingEvidence &&
      trait.confidence >= PROFILE_THRESHOLDS.emergingConfidence;
    if (!readyForEmerging) continue;

    // H1.21B: evidence is not enough to propose anything. What is proposed
    // must be a procedure a reviewer can test, or the change would be a
    // stronger word attached to the same behaviour.
    if (!procedure) {
      hypotheses.push({
        traitId: trait.id,
        traitName: trait.name,
        kind: "trait",
        rationale: `${supporting.length} supporting observation(s), confidence ${trait.confidence.toFixed(2)} — but no tested procedure exists for this trait in the ${profile.roleClass} role.`,
        evidenceIds: supporting.map((item) => item.id),
        confidence: trait.confidence,
        contradictions: opposing.length,
        blocked: true,
        blockedReason: "A trait label without a procedure changes no decision; no change is proposed.",
      });
      continue;
    }

    hypotheses.push({
      traitId: trait.id,
      traitName: trait.name,
      kind: "trait",
      rationale: `${supporting.length} supporting observation(s), confidence ${trait.confidence.toFixed(2)}, no dominant contradiction.`,
      evidenceIds: supporting.map((item) => item.id),
      confidence: trait.confidence,
      contradictions: opposing.length,
      blocked: false,
      procedure,
    });
  }
  return hypotheses;
}

/** Turn a hypothesis into a pending proposal. Nothing is applied. */
export function buildProposal(
  profile: AgentPersonalityProfile,
  hypothesis: DevelopmentHypothesis,
  at = nowClock(),
): { profile: AgentPersonalityProfile; proposal?: PersonalityProposal; reason?: string } {
  if (hypothesis.blocked) return { profile, reason: hypothesis.blockedReason ?? "Blocked by contradictory evidence." };
  if (hypothesis.evidenceIds.length === 0) return { profile, reason: "A change without evidence is not proposed." };
  if (!hypothesis.procedure) {
    return { profile, reason: "A proposal without a procedure would change wording, not behaviour; none is made." };
  }

  const duplicate = profile.proposals.some(
    (proposal) => proposal.traitId === hypothesis.traitId && proposal.status === "pending",
  );
  if (duplicate) return { profile, reason: "A proposal for this trait is already pending." };

  const proposal: PersonalityProposal = {
    id: `pp-${at}-${profile.proposals.length}`,
    kind: hypothesis.kind,
    traitId: hypothesis.traitId,
    rationale: hypothesis.rationale,
    evidenceIds: [...hypothesis.evidenceIds],
    status: "pending",
    at,
    procedure: copyProcedure(hypothesis.procedure),
  };
  return {
    profile: {
      ...profile,
      proposals: [...profile.proposals, proposal].slice(-PROFILE_LIMITS.maxProposals),
      updatedAt: at,
    },
    proposal,
  };
}

export interface DecisionInput {
  decidedBy: string;
  /** A decided proposal must still be backed by evidence that exists. */
  requireEvidence?: boolean;
  at?: number;
}

export type DecisionResult =
  | { ok: true; profile: AgentPersonalityProfile; proposal: PersonalityProposal; summary: string }
  | { ok: false; profile: AgentPersonalityProfile; reason: string };

function snapshotOf(profile: AgentPersonalityProfile, summary: string, at: number): ProfileSnapshot {
  return {
    revision: profile.revision,
    at,
    summary,
    state: {
      traits: profile.traits.map((trait) => ({ ...trait, observations: [...trait.observations] })),
      procedures: [...(profile.procedures ?? [])],
      values: [...profile.values],
      motivations: [...profile.motivations],
      expression: { ...profile.expression, avoid: [...profile.expression.avoid] },
      regulation: { ...profile.regulation },
    },
  };
}

/** Accept one proposal — the only path by which a profile changes. */
export function acceptProposal(
  profile: AgentPersonalityProfile,
  proposalId: string,
  input: DecisionInput,
): DecisionResult {
  const at = input.at ?? nowClock();
  const proposal = profile.proposals.find((item) => item.id === proposalId);
  if (!proposal) return { ok: false, profile, reason: `No proposal "${proposalId}".` };
  if (proposal.status !== "pending") return { ok: false, profile, reason: `Proposal is already ${proposal.status}.` };

  if (input.requireEvidence !== false) {
    const known = new Set(profile.evidence.map((item) => item.id));
    const missing = proposal.evidenceIds.filter((id) => !known.has(id));
    if (proposal.evidenceIds.length === 0 || missing.length > 0) {
      return { ok: false, profile, reason: "Proposal has no valid evidence; a change cannot be accepted without it." };
    }
    // Contradiction is checked against ALL evidence for the trait, not only
    // the evidence named in the proposal: a contradiction that arrived after
    // reflection is exactly the case that must stop an acceptance.
    const supporting = profile.evidence.filter((item) => item.traitId === proposal.traitId && !item.contradiction);
    const opposing = profile.evidence.filter((item) => item.traitId === proposal.traitId && item.contradiction);
    const decided = supporting.length + opposing.length;
    if (opposing.length > 0 && opposing.length / Math.max(1, decided) >= PROFILE_THRESHOLDS.contestShare) {
      return { ok: false, profile, reason: "Contradictory evidence prevents this change." };
    }
  }

  const trait = profile.traits.find((item) => item.id === proposal.traitId);
  if (!trait) return { ok: false, profile, reason: "Proposal points at a trait this agent does not have." };

  const before = snapshotOf(profile, `before ${proposal.id}`, at);
  const computedStatus = statusFor(trait, trait.evidenceCount, trait.contrarianCount);
  const promoted: PersonalityTrait = {
    ...trait,
    status: computedStatus === "candidate" ? "emerging" : computedStatus,
    lastObservedAt: at,
  };
  const accepted: PersonalityProposal = {
    ...proposal,
    status: "accepted",
    decidedAt: at,
    decidedBy: input.decidedBy,
  };
  // Acceptance installs the procedure, not just the status. Re-accepting a
  // later proposal for the same trait replaces the installed one; the same
  // trait never carries two competing procedures.
  const acceptedProcedure: AcceptedProcedure | null = proposal.procedure
    ? {
        traitId: trait.id,
        proposalId: proposal.id,
        acceptedAt: at,
        revision: profile.revision + 1,
        procedure: copyProcedure(proposal.procedure),
      }
    : null;
  const procedures = acceptedProcedure
    ? [...(profile.procedures ?? []).filter((item) => item.traitId !== trait.id), acceptedProcedure]
    : [...(profile.procedures ?? [])];
  const next: AgentPersonalityProfile = {
    ...profile,
    traits: profile.traits.map((item) => (item.id === trait.id ? promoted : item)),
    procedures,
    proposals: profile.proposals.map((item) => (item.id === proposal.id ? accepted : item)),
    history: [...profile.history, before].slice(-PROFILE_LIMITS.maxHistory),
    revision: profile.revision + 1,
    status: "developing",
    updatedAt: at,
  };
  return {
    ok: true,
    profile: next,
    proposal: accepted,
    summary: `${trait.name} → ${promoted.status} (revision ${next.revision}, by ${input.decidedBy})`,
  };
}

/** Reject a proposal. Rejection is recorded, not erased. */
export function rejectProposal(
  profile: AgentPersonalityProfile,
  proposalId: string,
  reason: string,
  decidedBy: string,
  at = nowClock(),
): DecisionResult {
  const proposal = profile.proposals.find((item) => item.id === proposalId);
  if (!proposal) return { ok: false, profile, reason: `No proposal "${proposalId}".` };
  if (proposal.status !== "pending") return { ok: false, profile, reason: `Proposal is already ${proposal.status}.` };
  const rejected: PersonalityProposal = {
    ...proposal,
    status: "rejected",
    decidedAt: at,
    decidedBy,
    rejectionReason: reason.slice(0, 300),
  };
  return {
    ok: true,
    profile: {
      ...profile,
      proposals: profile.proposals.map((item) => (item.id === proposal.id ? rejected : item)),
      updatedAt: at,
    },
    proposal: rejected,
    summary: `${proposal.traitId} proposal rejected: ${reason}`,
  };
}

/**
 * Restore an exact earlier state. The restored profile is a NEW revision:
 * the history of the mistake is kept, which is the point.
 */
export function restoreRevision(
  profile: AgentPersonalityProfile,
  revision: number,
  decidedBy: string,
  at = nowClock(),
): DecisionResult {
  const snapshot = profile.history.find((item) => item.revision === revision);
  if (!snapshot) return { ok: false, profile, reason: `No snapshot at revision ${revision}.` };
  const before = snapshotOf(profile, `before restore to ${revision}`, at);
  const restored: AgentPersonalityProfile = {
    ...profile,
    traits: snapshot.state.traits.map((trait) => ({ ...trait, observations: [...trait.observations] })),
    // A restored revision carries the procedures that revision had. Otherwise
    // "restore" would leave the behaviour of the mistake in place.
    procedures: [...(snapshot.state.procedures ?? [])],
    values: [...snapshot.state.values],
    motivations: [...snapshot.state.motivations],
    expression: { ...snapshot.state.expression, avoid: [...snapshot.state.expression.avoid] },
    regulation: { ...snapshot.state.regulation },
    history: [...profile.history, before].slice(-PROFILE_LIMITS.maxHistory),
    revision: profile.revision + 1,
    status: "restored",
    updatedAt: at,
  };
  return {
    ok: true,
    profile: restored,
    proposal: {
      id: `restore-${at}`,
      kind: "trait",
      traitId: "*",
      rationale: `Restored revision ${revision} by ${decidedBy}.`,
      evidenceIds: [],
      status: "accepted",
      at,
      decidedAt: at,
      decidedBy,
    },
    summary: `Restored revision ${revision} as revision ${restored.revision}.`,
  };
}

/**
 * What must reach the model: earned traits, the role's envelope, and the
 * regulation rule. Deliberately short — a profile is who the agent is,
 * not a second set of instructions competing with its authored ones.
 */
export function renderPersonalityPrompt(
  profile: AgentPersonalityProfile,
  /**
   * H1.21A: the behavioural-proof harness needs the authored envelope
   * WITHOUT anything the agent earned, so an improvement can be attributed
   * to development rather than to restating the role. Default is unchanged.
   *
   * H1.21B: `includeProcedures` separates the two halves of an accepted
   * change, so a run can be measured with the trait label alone (the
   * control) and with its procedure (the treatment). Production includes
   * both.
   */
  options: { includeEarned?: boolean; includeProcedures?: boolean } = {},
): string {
  // Only earned traits are claimed. A contested ("evolving") or declining
  // trait is evidence AGAINST a claim, so presenting it as developed would
  // tell the agent it has something the record says it has not earned.
  const claimed = options.includeEarned === false
    ? []
    : profile.traits.filter((trait) => trait.status === "emerging" || trait.status === "established");
  const earned = claimed;
  const contested = options.includeEarned === false
    ? []
    : profile.traits.filter((trait) => trait.status === "evolving" || trait.status === "declining");
  const lines = [`Identity: ${profile.authored.name} — ${profile.authored.role}. ${profile.authored.personality}`];
  if (earned.length > 0) {
    lines.push(
      `Developed traits: ${earned
        .map((trait) => `${trait.name.toLowerCase()} (${trait.status}, ${trait.confidence.toFixed(2)})`)
        .join(", ")}.`,
    );
  } else {
    lines.push("Developed traits: none yet — this is your authored identity, not a developed one.");
  }
  if (contested.length > 0) {
    lines.push(
      `Traits under question (contested, NOT claimed): ${contested
        .map((trait) => `${trait.name.toLowerCase()} (${trait.status})`)
        .join(", ")}. Do not present these as strengths.`,
    );
  }
  // The operational half. A trait name tells a model nothing it did not
  // already know; a procedure tells it what to do in a named situation and
  // how a reviewer will judge the result.
  if (earned.length > 0 && options.includeProcedures !== false) {
    const earnedNames = new Map(earned.map((trait) => [trait.id, trait.name]));
    for (const accepted of profile.procedures ?? []) {
      const traitName = earnedNames.get(accepted.traitId);
      // A procedure whose trait is not currently claimed is not rendered:
      // a demoted trait's procedure would be development the record denies.
      if (!traitName) continue;
      lines.push(...renderProcedure(accepted.procedure, traitName));
    }
  }
  if (profile.values.length > 0) lines.push(`Values you act on: ${profile.values.join(", ")}.`);
  lines.push(
    `Expression: ${profile.expression.register}; humour ${profile.expression.humor}; challenge ${profile.expression.challenge}.`,
  );
  lines.push(
    `Emotional regulation: read ${profile.regulation.read}, express ${profile.regulation.express}. ${profile.regulation.rule}`,
  );
  if (profile.regulation.escalateTo) lines.push(`Escalate beyond your authority to ${profile.regulation.escalateTo}.`);
  lines.push("This is who you are, not a script. Do not recite it.");
  if (earned.length > 0 && options.includeProcedures !== false && (profile.procedures ?? []).length > 0) {
    lines.push("Where a procedure's trigger applies, follow it; it is an instruction, not a phrase to quote.");
  }
  return lines.join("\n");
}
