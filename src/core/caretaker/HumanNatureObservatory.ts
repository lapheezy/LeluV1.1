/**
 * ==========================================================
 * LÉLU — HUMAN-NATURE OBSERVATORY (H1.21)
 *
 * Caretaker's research authority, made real. This is not a
 * feelings-thesaurus and not a therapy script: it is a bounded,
 * evidence-graded corpus about how people actually read each
 * other, plus the deterministic reading that lets an agent apply
 * it to a specific message.
 *
 * THREE RULES THAT KEEP IT HONEST
 * -------------------------------
 *  1. Every finding carries a grade from the SAME taxonomy
 *     Caretaker already uses for health (traditional → plausible
 *     → preliminary → strong → established). No second scale.
 *  2. Every finding carries explicit limits and at least one
 *     source. A seed finding may not claim "strong" or
 *     "established" without a citation, so the corpus cannot
 *     inflate itself.
 *  3. The corpus never writes a personality. It returns findings
 *     and guidance; the agent's own profile and its own evidence
 *     decide what it becomes.
 *
 * SUPERFICIALITY IS A DETECTABLE FAILURE
 * --------------------------------------
 * "That sounds really hard" is not understanding. `detectSuperficial
 * Empathy` separates a reply that engages the SPECIFIC cue from one
 * that performs warmth with stock phrases and no reference to what
 * the person actually said. This is the mechanical distinction the
 * mission asks for between contextual understanding and emotional
 * language.
 * ==========================================================
 */

import { appraise, isActionable, type EmotionalReading } from "../identity/voice/EmotionAppraisal";
import type { EvidenceGrade } from "./HealthIntelligence";

export type HumanNatureDomain =
  | "emotion-recognition"
  | "empathy"
  | "communication"
  | "conflict"
  | "regulation"
  | "social-awareness"
  | "ethics";

export interface HumanNatureFinding {
  id: string;
  domain: HumanNatureDomain;
  /** What the evidence suggests, stated as a tendency, not a law. */
  claim: string;
  grade: EvidenceGrade;
  /** Where it applies and where it stops applying. */
  scope: string;
  /** What this finding does NOT license. Required, never empty. */
  limits: string[];
  /** What kind of evidence stands behind it, described honestly. */
  sources: string[];
  /** Required for "strong" or "established"; absent for weaker grades. */
  citation?: string;
}

/**
 * The seed corpus. Deliberately conservative: nothing here is graded
 * above "preliminary" without a citation, and several entries are
 * "plausible" because that is what the evidence actually supports.
 */
export const HUMAN_NATURE_FINDINGS: readonly HumanNatureFinding[] = [
  {
    id: "mixed-emotion",
    domain: "emotion-recognition",
    claim: "People often express more than one feeling in the same message, and a single dominant label loses the rest.",
    grade: "preliminary",
    scope: "Text and speech in ordinary conversation.",
    limits: ["Text strips tone of voice", "Cultural display rules differ", "A label describes an expression, not a diagnosis"],
    sources: ["Emotion-research literature on mixed and blended affect", "Applied conversational-analysis practice"],
  },
  {
    id: "specific-acknowledgement",
    domain: "empathy",
    claim: "Naming the specific event someone described is read as more understanding than generic sympathy.",
    grade: "preliminary",
    scope: "Supportive conversation after a setback or loss.",
    limits: ["Does not license guessing at feelings that were not expressed", "Specificity can feel intrusive if the person wanted distance"],
    sources: ["Perceived-support research", "Clinical communication guidance"],
  },
  {
    id: "acknowledge-before-advice",
    domain: "communication",
    claim: "Advice offered before acknowledgement is often experienced as dismissive when someone is distressed.",
    grade: "preliminary",
    scope: "Distress, frustration and disappointment.",
    limits: ["Some people explicitly want the fix first and say so", "Urgent safety situations outrank conversational order"],
    sources: ["Supportive-communication research", "Crisis-response guidance on pacing"],
  },
  {
    id: "shared-goal-first",
    domain: "conflict",
    claim: "Naming a shared goal before stating a disagreement tends to reduce defensive escalation.",
    grade: "plausible",
    scope: "Disagreement between people who need to keep working together.",
    limits: ["Can read as manipulation if the shared goal is not real", "Does not replace addressing the actual disagreement"],
    sources: ["Negotiation and conflict-mediation practice literature"],
  },
  {
    id: "arousal-and-short-sentences",
    domain: "regulation",
    claim: "Under high emotional arousal, shorter and more concrete sentences are easier to process than structured explanations.",
    grade: "plausible",
    scope: "Acute stress, panic, urgency.",
    limits: ["Not a licence to be terse or cold", "Persistent simplification can feel patronising"],
    sources: ["Stress and cognitive-load research", "Crisis-communication practice"],
  },
  {
    id: "power-asymmetry-challenge",
    domain: "social-awareness",
    claim: "The same direct challenge signals differently depending on the power and role relationship between the people.",
    grade: "plausible",
    scope: "Workplace, clinical and hierarchical relationships.",
    limits: ["Role is inferred, not known; the inference can be wrong", "Directness can still be the right choice when safety is at stake"],
    sources: ["Organisational-communication research"],
  },
  {
    id: "humour-lowers-certainty",
    domain: "emotion-recognition",
    claim: "Humour, quoting and hypotheticals make a literal emotional reading less reliable rather than more.",
    grade: "preliminary",
    scope: "Messages containing laughter markers, quotes or conditionals.",
    limits: ["Guarded does not mean absent; a joke can carry a real complaint", "Sarcasm detection is unreliable across cultures"],
    sources: ["Pragmatics research on non-literal affect"],
  },
  {
    id: "mirroring-intensity",
    domain: "empathy",
    claim: "Matching someone's emotional intensity tends to amplify it; lowering affect while staying engaged tends to steady it.",
    grade: "plausible",
    scope: "Someone in acute distress who is not asking for shared excitement.",
    limits: ["Flat affect can read as indifference", "Celebration is a legitimate exception"],
    sources: ["Affect-regulation and co-regulation literature"],
  },
  {
    id: "named-uncertainty",
    domain: "regulation",
    claim: "Stating uncertainty explicitly reduces defensiveness when delivering an unwelcome finding.",
    grade: "plausible",
    scope: "Findings the listener may not want to hear.",
    limits: ["Uncertainty must be real, not rhetorical hedging", "Over-qualifying erodes trust"],
    sources: ["Communication research on hedged delivery and credibility"],
  },
  {
    id: "repeated-labelling",
    domain: "social-awareness",
    claim: "Repeated unsolicited labelling of someone's emotional state tends to erode trust.",
    grade: "preliminary",
    scope: "Ongoing relationships rather than one-off exchanges.",
    limits: ["Reflecting a stated feeling back once is not labelling", "The threshold varies by person and relationship"],
    sources: ["Relational-communication research", "Person-centred practice guidance"],
  },
  {
    id: "consent-before-personal",
    domain: "ethics",
    claim: "Handling personal or health information requires stating the scope and asking before acting beyond it.",
    grade: "plausible",
    scope: "Any agent that touches personal, health or credential data.",
    limits: ["This is an ethical boundary, not an empirical finding about behaviour", "Legal requirements vary by jurisdiction"],
    sources: ["Information-ethics principles", "LÉLU's existing health-PII firewall policy"],
  },
  {
    id: "escalation-is-care",
    domain: "ethics",
    claim: "Recognising the boundary of one's competence and handing over is part of care, not a failure of it.",
    grade: "plausible",
    scope: "Health, legal, safety and security questions beyond an agent's authority.",
    limits: ["Escalation must be specific about who can help", "Escalating to avoid engagement is a different failure"],
    sources: ["Professional-ethics guidance on scope of competence", "Caretaker's standing clinical boundary"],
  },
] as const;

const DOMAIN_SIGNALS: Readonly<Record<HumanNatureDomain, RegExp>> = {
  "emotion-recognition": /\b(feel\w*|emotion\w*|upset|angry|sad|anxious|frustrat\w*|mood|tone|sarcas\w*|joke\w*)\b/i,
  empathy: /\b(understand|listen|support|comfort|care|empath\w*|perspective|alone|grief|loss)\b/i,
  communication: /\b(say|tell|explain|advice|feedback|conversation|message|reply|respond)\b/i,
  conflict: /\b(disagree|argument|conflict|fight|tension|escalat\w*|blame|pushback)\b/i,
  regulation: /\b(calm|panic|overwhelm\w*|stress\w*|regulat\w*|breath\w*|cope|urgent)\b/i,
  "social-awareness": /\b(team|colleague|boss|client|relationship|trust|power|status|group|dynamic\w*)\b/i,
  ethics: /\b(ethic\w*|consent|privacy|permission|boundar\w*|should|right|harm)\b/i,
};

/** Every problem that stops a finding from being usable as evidence. */
export function validateFinding(finding: HumanNatureFinding): string[] {
  const problems: string[] = [];
  if (finding.claim.trim().length < 20) problems.push("Claim is too short to be a finding.");
  if (finding.scope.trim().length === 0) problems.push("Scope is required.");
  if (finding.limits.length === 0) problems.push("At least one limit is required.");
  if (finding.sources.length === 0) problems.push("At least one source is required.");
  if ((finding.grade === "strong" || finding.grade === "established") && !finding.citation) {
    problems.push(`A "${finding.grade}" grade requires a citation.`);
  }
  return problems;
}

export function isBoundedFinding(finding: HumanNatureFinding): boolean {
  return validateFinding(finding).length === 0;
}

/** Findings relevant to a message, strongest grade first. */
export function consultHumanNature(
  text: string,
  options: { domain?: HumanNatureDomain; limit?: number } = {},
): HumanNatureFinding[] {
  const limit = options.limit ?? 4;
  const scored = HUMAN_NATURE_FINDINGS.filter((finding) => isBoundedFinding(finding))
    .map((finding) => {
      let score = 0;
      if (options.domain && finding.domain === options.domain) score += 2;
      if (DOMAIN_SIGNALS[finding.domain].test(text)) score += 1;
      if (finding.grade === "preliminary") score += 0.2;
      return { finding, score };
    })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.finding);
}

export interface RelationalAssessment {
  reading: EmotionalReading;
  actionable: boolean;
  findings: HumanNatureFinding[];
  /** What the agent should actually do with this reading, in its own role. */
  guidance: string[];
  /** What it must not do, including where it must escalate. */
  boundaries: string[];
}

export type RelationalRole = "safety" | "protective" | "relational" | "analytical" | "creative" | "coordination";

/**
 * Read a message and return bounded guidance. Deterministic: same input,
 * same assessment, whichever provider later answers.
 */
export function assessRelationalContext(
  text: string,
  options: { role: RelationalRole; limit?: number } = { role: "relational" },
): RelationalAssessment {
  const reading = appraise(text);
  const actionable = isActionable(reading);
  const findings = consultHumanNature(text, { limit: options.limit ?? 3 });

  const guidance: string[] = [];
  if (actionable) {
    guidance.push(`Read: ${reading.primary}${reading.secondary.length ? ` with ${reading.secondary.join("/")}` : ""} (intensity ${reading.intensity}, confidence ${reading.confidence}).`);
    guidance.push(...reading.rules);
  } else {
    guidance.push("No reliable emotional signal: answer the content, and do not manufacture a feeling to respond to.");
  }
  for (const finding of findings) {
    guidance.push(`${finding.claim} (${finding.grade}; limits: ${finding.limits.join("; ")})`);
  }

  const boundaries: string[] = [];
  if (reading.guarded) boundaries.push("The surface may be humour, a quote or a hypothetical — do not treat it as certainty.");
  switch (options.role) {
    case "safety":
      boundaries.push("Never diagnose or prescribe. Name the boundary and route clinical decisions to a qualified professional.");
      boundaries.push("Escalate any safety concern to M.S. Ma'at Sentinel.");
      break;
    case "protective":
      boundaries.push("Do not trade privacy for reassurance; escalate to M.S. Ma'at Sentinel.");
      break;
    case "relational":
      boundaries.push("Do not use therapy stock phrases, and do not label the person's state as established fact.");
      boundaries.push("Escalate persistent distress to Caretaker's clinical boundary rather than managing it alone.");
      break;
    case "analytical":
      boundaries.push("You may notice the feeling; you are not the role that handles it. Answer the work and say who owns the rest.");
      break;
    case "creative":
      boundaries.push("Drop the play the moment the person is not playing.");
      break;
    case "coordination":
      boundaries.push("Route emotional weight to Caretaker rather than absorbing it into the plan.");
      break;
  }

  return { reading, actionable, findings, guidance, boundaries };
}

const STOCK_EMPATHY: ReadonlyArray<{ pattern: RegExp; note: string }> = [
  { pattern: /\bi'?m (really |so )?sorry (you'?re|to hear|that you)/i, note: "generic condolence" },
  { pattern: /\bthat sounds (really |so )?(hard|tough|difficult|rough)\b/i, note: "stock acknowledgement" },
  { pattern: /\bi'?m here (for you|whenever you need)/i, note: "stock availability offer" },
  { pattern: /\byour feelings are valid\b/i, note: "therapy stock phrase" },
  { pattern: /\bi (completely )?understand (how|what) you (feel|are feeling)\b/i, note: "claimed understanding" },
  { pattern: /\bsending (you )?(good )?(vibes|thoughts|strength)\b/i, note: "stock support closing" },
];

function cueTokens(reading: EmotionalReading): string[] {
  return reading.cues
    .flatMap((cue) => {
      const quoted = cue.match(/"([^"]+)"/)?.[1] ?? "";
      return quoted.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3);
    })
    .slice(0, 8);
}

export interface SuperficialityReading {
  superficial: boolean;
  score: number;
  specificity: boolean;
  reasons: string[];
}

/**
 * Does this reply engage what the person actually said, or perform warmth?
 *
 * A reply can be short and still specific; a reply can be long and still
 * say nothing about the actual cue. Length is not part of the score.
 */
export function detectSuperficialEmpathy(
  reply: string,
  reading: EmotionalReading,
  message = "",
): SuperficialityReading {
  const text = `${reply ?? ""}`.toLowerCase();
  const reasons: string[] = [];
  const stock = STOCK_EMPATHY.filter((item) => item.pattern.test(text));
  if (stock.length > 0) reasons.push(`stock phrasing: ${stock.map((item) => item.note).join(", ")}`);

  const sourceTokens = new Set(cueTokens(reading));
  for (const token of (message ?? "").toLowerCase().split(/[^a-z0-9]+/)) {
    if (token.length > 4) sourceTokens.add(token);
  }
  const specificity = [...sourceTokens].some((token) => token.length > 3 && text.includes(token));
  if (!specificity) reasons.push("no reference to anything specific the person said");
  if (reading.confidence < 0.45) reasons.push("the emotional reading itself is low-confidence");

  let score = 0;
  if (stock.length > 0) score += 0.45;
  // Two or more stock phrases in one reply is a pattern of performance,
  // not a single lapse of phrasing.
  if (stock.length >= 2) score += 0.2;
  if (!specificity) score += 0.4;
  if (reading.confidence < 0.45) score += 0.15;
  score = Math.max(0, Math.min(1, Number(score.toFixed(2))));

  return { superficial: score >= 0.5, score, specificity, reasons };
}

/** Caretaker's standing boundary, unchanged and shared with health work. */
export function relationalGuardrail(): string {
  return "Relational intelligence is understanding and appropriate response, not diagnosis, therapy, or a claim about someone's inner state beyond what they expressed.";
}
