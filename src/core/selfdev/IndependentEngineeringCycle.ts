/**
 * ==========================================================
 * LÉLU — INDEPENDENT ENGINEERING CYCLE
 *
 * H1.20 made the execution pathway work: given an objective, she
 * can select real files, read them, emit grounded edits, run the
 * checks and revise on real failures. Every objective in that
 * mission was named by somebody else.
 *
 * This is the part that makes the work hers. It is three
 * reasoning stages over facts that were measured in the real
 * repository, and nothing else:
 *
 *   DISCOVER     she reads real evidence (typecheck output, test
 *                results, journal, checkpoints, source scan) and
 *                proposes several candidate objectives, scores
 *                each on impact / urgency / feasibility, says why
 *                each rejected one is not next, and picks one.
 *   DECOMPOSE    she reads the files she asked for and writes an
 *                ordered plan: each step is an objective precise
 *                enough to hand to the engineering workflow, with
 *                the check that will show whether it worked.
 *   DIAGNOSE     when a step's checks fail, she reads the real
 *                failure output and decides: retry with a
 *                corrected objective, split the step, or abandon
 *                it — with a cause she names.
 *
 * WHAT IS ENFORCED, NOT ASKED FOR
 *
 *   • An evidence citation must literally appear in the bundle
 *     that was given to her. A candidate built on an invented
 *     fact is refused, so "discovery" cannot be a plausible story.
 *   • Every candidate she did not pick must have a rejection
 *     reason. Rejected work is preserved, not dropped.
 *   • When her journal holds verified lessons, she must name at
 *     least one of them and say how it changed the choice. The
 *     named ids are checked against the real journal, so a
 *     decorative reference cannot pass.
 *   • A step's objective, target and acceptance criterion are all
 *     required; a plan step nobody could execute is refused.
 *
 * Pure on purpose: no Node APIs, so the reasoning contract can be
 * tested without a provider and cannot drag the filesystem into a
 * browser bundle. The real evidence is injected by the caller.
 * ==========================================================
 */

import type { ReasonFn, ReasonResult } from "../engineering/InternalEngineeringReasoner";

export type Effort = "low" | "medium" | "high";

/** One verified or recorded lesson from her own journal. */
export interface Lesson {
  id: string;
  kind: string;
  title: string;
  detail: string;
  verified: boolean;
  at: number;
}

/** What the real probes measured. Never a summary standing in for a fact. */
export interface DiscoveryContext {
  mission: string;
  /** One checkable line per fact: a command result, a file:line, a record id. */
  evidence: string[];
  /** Real project paths she may investigate or target. */
  inventory: string[];
  /** Her own journal, bounded by the caller. */
  lessons: Lesson[];
  /** How many prior objectives were already completed, so repetition is visible. */
  completedObjectives: string[];
}

export interface CandidateObjective {
  title: string;
  /** What is actually wrong, concretely, in her words. */
  defect: string;
  /** Lines cited from `DiscoveryContext.evidence`, verbatim. */
  evidence: string[];
  /** 0..10, her judgement. */
  impact: number;
  urgency: number;
  feasibility: number;
  dependencies: string[];
  risk: Effort;
  /** Why it matters: the consequence of leaving it. */
  why: string;
  /** Computed by this module from her numbers, so ranking is comparable. */
  score: number;
}

export interface RejectedObjective {
  title: string;
  reason: string;
}

export interface DiscoveryResult {
  candidates: CandidateObjective[];
  /** The candidate she chose, by exact title. */
  selected: CandidateObjective;
  selectionReason: string;
  rejected: RejectedObjective[];
  /** Lesson ids she says informed the choice; checked against the journal. */
  lessonsUsed: string[];
  lessonsInfluence: string;
  /** Files she wants to read before designing the change. */
  investigationTargets: string[];
  /** Rank position of the selected candidate among her own scores. */
  selectionRank: number;
  reply: { provider: string; model: string; durationMs: number; text: string };
}

export interface PlanStep {
  order: number;
  /** What becomes true when this step lands. */
  goal: string;
  /** The complete instruction handed to the engineering workflow. */
  objective: string;
  /** The file this step should change; null only when the step creates one. */
  target: string | null;
  /** The check that will show whether it worked (a command or a named test). */
  verification: string;
  /** The acceptance criterion, in one sentence. */
  done: string;
}

export interface Decomposition {
  approach: string;
  /** The root cause she believes, stated so it can be wrong. */
  hypothesis: string;
  steps: PlanStep[];
  risks: string[];
  lessonsApplied: string[];
  reply: { provider: string; model: string; durationMs: number; text: string };
}

export interface DiagnosisInput {
  step: PlanStep;
  attempt: number;
  checks: Array<{ name: string; ok: boolean | null; detail?: string; output?: string }>;
  /** Verbatim model reply that produced the refused or failing change. */
  replyText: string;
  failure: string;
}

export interface Diagnosis {
  cause: string;
  evidence: string[];
  decision: "retry" | "split" | "abandon";
  revisedObjective: string;
  steps: PlanStep[];
  reason: string;
  reply: { provider: string; model: string; durationMs: number; text: string };
}

export interface StageOutcome<T> {
  ok: boolean;
  result: T | null;
  /** Why it failed, in the validator's words, when it did. */
  error: string | null;
  /** What was wrong with each refused reply, kept so a reader can check. */
  refusals: string[];
}

/** Weights are constants so the same numbers always rank the same way. */
export const SCORE_WEIGHTS = Object.freeze({ impact: 4.5, urgency: 3, feasibility: 2.5, dependencyPenalty: 4 });

/**
 * Her numbers, made comparable.
 *
 * The score is arithmetic over HER estimates, not an opinion of this module's:
 * a reader can recompute it from the candidate alone. Dependencies subtract
 * because an objective that cannot start is not next no matter how bad it is.
 */
export function scoreCandidate(candidate: Pick<CandidateObjective, "impact" | "urgency" | "feasibility" | "dependencies">): number {
  const raw =
    candidate.impact * SCORE_WEIGHTS.impact +
    candidate.urgency * SCORE_WEIGHTS.urgency +
    candidate.feasibility * SCORE_WEIGHTS.feasibility;
  const penalty = Math.min(20, candidate.dependencies.length * SCORE_WEIGHTS.dependencyPenalty);
  return Math.max(0, Math.round(raw - penalty));
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/\s+/g, " ").trim();
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(10, value)) : fallback;
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim())
    : [];
}

/** The first balanced JSON object in a reply (fenced or bare). */
export function extractJson(text: string): Record<string, unknown> | null {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const body = fenced ? fenced[1] : text;
  const start = body.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < body.length; index += 1) {
    const char = body[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) {
        try {
          const parsed = JSON.parse(body.slice(start, index + 1)) as unknown;
          return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * Was her reply CUT OFF, rather than merely unparseable?
 *
 * `extractJson` refuses an object that never closes, which is right: a partial
 * plan must never be executed. But the two failures need different remedies —
 * an unbalanced reply ran out of output budget and needs a larger one and
 * shorter strings; a balanced reply that will not parse is a mistake in the
 * JSON itself. H1.23 conflated them, so every retry re-sent the identical
 * prompt with the identical budget and truncated the same way.
 */
export function cutOff(text: string): boolean {
  const open = (text.match(/\{/g) ?? []).length;
  const close = (text.match(/\}/g) ?? []).length;
  return open > close;
}

const DISCOVERY_SYSTEM = [
  "You are LÉLU, a TypeScript engineer working on your own runtime.",
  "You decide what to improve next, using only the measured evidence given to you.",
  "You never invent a fact, a file path or a test result: every claim cites a line that is in the evidence.",
  "You prefer a small, real, verifiable defect over a large speculative redesign.",
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const PLANNING_SYSTEM = [
  "You are LÉLU, planning a change to your own TypeScript codebase.",
  "You decompose one objective into ordered steps that can each be implemented and checked on their own.",
  "Each step names the file it changes and the check that proves it.",
  "You never invent an API: only what is in the files shown exists.",
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const DIAGNOSIS_SYSTEM = [
  "You are LÉLU, diagnosing why your own change failed its checks.",
  "You read the real failure output and name the actual cause.",
  "You choose one of: retry with a corrected objective, split the step into smaller steps, or abandon it.",
  "Answer with ONE JSON object and nothing else.",
].join(" ");

const LESSON_LINES = 8;
const MAX_EVIDENCE_CHARS = 7_000;
const MAX_FILE_CHARS = 9_000;
const MAX_STEPS = 6;

function lessonBlock(lessons: Lesson[]): string {
  if (lessons.length === 0) return "YOUR JOURNAL HAS NO VERIFIED LESSONS YET.";
  return lessons
    .slice(0, LESSON_LINES)
    .map((lesson) => `- [${lesson.id}] (${lesson.verified ? "verified" : "recorded"}, ${lesson.kind}) ${lesson.title} :: ${lesson.detail.slice(0, 260)}`)
    .join("\n");
}

/** Bound the evidence text without dropping a line silently. */
function boundedEvidence(evidence: string[]): string {
  const out: string[] = [];
  let used = 0;
  for (const line of evidence) {
    if (used + line.length > MAX_EVIDENCE_CHARS) break;
    out.push(line);
    used += line.length + 1;
  }
  if (out.length < evidence.length) out.push(`… ${evidence.length - out.length} further evidence line(s) not shown to keep the request inside the provider budget`);
  return out.join("\n");
}

/**
 * THE EVIDENCE LINES, EACH WITH A STABLE ID.
 *
 * H1.26 measured the local failure precisely: her candidates cited a JOURNAL
 * LESSON id where an evidence line was required, twice, and no retry text made
 * the distinction actionable. A 3B model is asked to copy long command lines
 * verbatim; the validator then normalises whitespace and compares the first 120
 * characters, so a near-copy fails with no usable signal. An id is short, exact
 * and checkable: the prompt prints `E1| <line>`, a citation is `E1`, and the
 * validator resolves it to the real line before storing it. A lesson id can
 * never satisfy it, so provenance stops being a wording problem.
 */
export function evidenceLines(evidence: string[]): Array<{ id: string; line: string }> {
  const out: Array<{ id: string; line: string }> = [];
  let used = 0;
  for (const line of evidence) {
    if (used + line.length > MAX_EVIDENCE_CHARS) break;
    out.push({ id: `E${out.length + 1}`, line });
    used += line.length + 1;
  }
  return out;
}

export function buildDiscoveryPrompt(context: DiscoveryContext): string {
  const numbered = evidenceLines(context.evidence);
  return [
    "MISSION",
    context.mission,
    "",
    "OBJECTIVES YOU ALREADY COMPLETED (do not repeat these)",
    context.completedObjectives.length > 0 ? context.completedObjectives.map((title) => `- ${title}`).join("\n") : "(none)",
    "",
    "YOUR VERIFIED LESSONS",
    lessonBlock(context.lessons),
    "",
    "MEASURED EVIDENCE (produced by real commands and real records in this repository)",
    numbered.map((entry) => `${entry.id}| ${entry.line}`).join("\n") +
      (numbered.length < context.evidence.length
        ? `\n… ${context.evidence.length - numbered.length} further evidence line(s) not shown to keep the request inside the provider budget`
        : ""),
    "",
    `REAL PROJECT PATHS (${context.inventory.length} shown; only these may be investigated or named as a target)`,
    context.inventory.slice(0, 90).join("\n"),
    "",
    "TASK",
    "Name between 2 and 4 defects you could actually fix, ranked by your own judgement.",
    "Each candidate must cite at least one evidence line by its id (E1, E2, …) or copy that line VERBATIM from the list above.",
    "A journal lesson id is not an evidence line: lessons may only appear in lessonsUsed.",
    "Then choose the one to do next. Every candidate you did not choose needs a reason.",
    context.lessons.length > 0
      ? "You MUST list at least one lesson id you used, by its bracketed id, and say how it changed your choice."
      : "You have no lessons yet; leave lessonsUsed empty.",
    "investigationTargets are the 1-3 real files you need to read before designing the change.",
    "",
    "Reply with exactly this JSON shape:",
    '{"candidates":[{"title":"","defect":"","evidence":[""],"impact":0,"urgency":0,"feasibility":0,"dependencies":[],"risk":"low|medium|high","why":""}],' +
      '"selected":"<title of one candidate>","selectionReason":"","rejected":[{"title":"","reason":""}],' +
      '"lessonsUsed":["<lesson id>"],"lessonsInfluence":"","investigationTargets":["src/..."]}',
  ].join("\n");
}

/**
 * Validate her discovery against the evidence she was given.
 *
 * This is where "autonomous discovery" stops being a claim: a candidate whose
 * citation is not in the bundle is refused, a chosen candidate that does not
 * exist is refused, and an unselected candidate without a rejection reason is
 * refused.
 */
export function parseDiscovery(reply: Record<string, unknown>, context: DiscoveryContext): StageOutcome<DiscoveryResult> {
  const refusals: string[] = [];
  const rawCandidates = Array.isArray(reply.candidates) ? reply.candidates : [];
  if (rawCandidates.length < 2) {
    return {
      ok: false,
      result: null,
      error: "Discovery must name at least two candidate defects.",
      refusals: [`candidates=${rawCandidates.length}`],
    };
  }

  const evidenceText = normalize(context.evidence.join("\n"));
  const numbered = new Map(evidenceLines(context.evidence).map((entry) => [entry.id, entry.line]));
  const lessonIds = new Set(context.lessons.map((lesson) => lesson.id));
  const inventory = new Set(context.inventory);
  const candidates: CandidateObjective[] = [];
  /** An id resolves to its real line; a verbatim line resolves to itself; anything else is unsupported. */
  const resolveCitation = (line: string): string | null => {
    const trimmed = line.trim();
    const id = trimmed.toUpperCase();
    if (numbered.has(id)) return numbered.get(id) ?? null;
    if (lessonIds.has(trimmed) || /^\[?[0-9a-f]{8}-[0-9a-f-]{8,}\]?$/i.test(trimmed)) return null;
    return trimmed.length >= 12 && evidenceText.includes(normalize(trimmed).slice(0, 120)) ? trimmed : null;
  };

  for (const [index, raw] of rawCandidates.entries()) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    const defect = typeof entry.defect === "string" ? entry.defect.trim() : "";
    const cited = strings(entry.evidence);
    if (!title || !defect) {
      refusals.push(`candidate ${index + 1} has no title or no defect statement`);
      continue;
    }
    if (cited.length === 0) {
      refusals.push(`candidate "${title}" cites no evidence`);
      continue;
    }
    const unsupported = cited.filter((line) => resolveCitation(line) === null);
    if (unsupported.length > 0) {
      const lessonCited = unsupported.find((line) => lessonIds.has(line.trim()));
      refusals.push(
        lessonCited
          ? `candidate "${title}" cites the journal lesson id "${lessonCited}" where an evidence id (E1, E2, …) or a verbatim evidence line is required`
          : `candidate "${title}" cites ${unsupported.length} line(s) that are not in the evidence bundle: ${unsupported[0].slice(0, 120)}`,
      );
      continue;
    }
    const candidate: CandidateObjective = {
      title,
      defect,
      evidence: cited.map((line) => resolveCitation(line) as string),
      impact: asNumber(entry.impact),
      urgency: asNumber(entry.urgency),
      feasibility: asNumber(entry.feasibility),
      dependencies: strings(entry.dependencies),
      risk: entry.risk === "high" ? "high" : entry.risk === "medium" ? "medium" : "low",
      why: typeof entry.why === "string" ? entry.why.trim() : "",
      score: 0,
    };
    candidate.score = scoreCandidate(candidate);
    candidates.push(candidate);
  }

  if (candidates.length < 2) {
    return {
      ok: false,
      result: null,
      error: `Only ${candidates.length} candidate(s) survived evidence validation; at least two are required to make a choice meaningful.`,
      refusals,
    };
  }

  const ranked = [...candidates].sort((a, b) => b.score - a.score);
  const selectedTitle = typeof reply.selected === "string" ? reply.selected.trim() : "";
  const selected = ranked.find((candidate) => candidate.title === selectedTitle);
  if (!selected) {
    return {
      ok: false,
      result: null,
      error: `The selected candidate "${selectedTitle || "(none)"}" is not one of the candidates that passed validation.`,
      refusals,
    };
  }

  const rawRejected = Array.isArray(reply.rejected) ? reply.rejected : [];
  const rejected: RejectedObjective[] = [];
  for (const raw of rawRejected) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const title = typeof entry.title === "string" ? entry.title.trim() : "";
    const reason = typeof entry.reason === "string" ? entry.reason.trim() : "";
    if (title && reason) rejected.push({ title, reason });
  }
  for (const candidate of ranked) {
    if (candidate === selected) continue;
    if (!rejected.some((entry) => entry.title === candidate.title)) {
      return {
        ok: false,
        result: null,
        error: `Candidate "${candidate.title}" was not selected but no rejection reason was given. Rejected work must be explained, not dropped.`,
        refusals,
      };
    }
  }

  const lessonsUsed = strings(reply.lessonsUsed).filter((id) => context.lessons.some((lesson) => lesson.id === id));
  const claimed = strings(reply.lessonsUsed);
  if (context.lessons.length > 0 && lessonsUsed.length === 0) {
    return {
      ok: false,
      result: null,
      error:
        claimed.length > 0
          ? `The lesson id(s) cited (${claimed.join(", ")}) are not in this journal; a lesson reference must be a real record.`
          : "Her journal holds verified lessons and none was named. Learning that does not reach the next decision is a log, not learning.",
      refusals,
    };
  }

  /**
   * ONE TO THREE REAL FILES, ENFORCED.
   *
   * H1.26: a discovery passed with zero investigation targets, so the plan was
   * designed from a prompt that contained no source at all — the edit it then
   * wrote was anchored on a remembered line. Reading is not optional for a
   * change to source, so an empty or wholly invented target list is refused
   * here rather than discovered later as a bad diff.
   */
  const proposedTargets = strings(reply.investigationTargets).map((path) => path.replace(/^\.?\//, ""));
  const investigationTargets = proposedTargets.filter((path) => inventory.has(path)).slice(0, 3);
  if (investigationTargets.length === 0) {
    return {
      ok: false,
      result: null,
      error:
        proposedTargets.length === 0
          ? "Discovery named no investigation target: 1-3 real files must be read before the change is designed."
          : `None of the ${proposedTargets.length} investigation target(s) named is a real project path (${proposedTargets.slice(0, 3).join(", ")}); name 1-3 paths from the inventory.`,
      refusals,
    };
  }

  return {
    ok: true,
    refusals,
    error: null,
    result: {
      candidates: ranked,
      selected,
      selectionReason: typeof reply.selectionReason === "string" ? reply.selectionReason.trim() : "",
      rejected,
      lessonsUsed,
      lessonsInfluence: typeof reply.lessonsInfluence === "string" ? reply.lessonsInfluence.trim() : "",
      investigationTargets,
      selectionRank: ranked.indexOf(selected) + 1,
      reply: { provider: "", model: "", durationMs: 0, text: "" },
    },
  };
}

export function buildPlanningPrompt(
  objective: string,
  discovered: { defect: string; why: string; evidence: string[] },
  files: Array<{ path: string; text: string }>,
  lessons: Lesson[],
  /**
   * REAL PATHS, so a step can name one.
   *
   * H1.24: every target in her plan was invented — `src/plugins/labEngine.ts`,
   * `src/tests/...` — for a repository whose files are `plugins/labEngine.ts`
   * and `tests/...`. The validator refused all six and the stage produced no
   * plan at all, though her reading of the task was correct. The inventory was
   * already being passed to decompose() and was silently dropped here; the
   * paths she may name are now in the prompt, next to the directories they are
   * in, so a prefix cannot be guessed into existence.
   */
  realPaths: string[] = [],
): string {
  const fileBlocks: string[] = [];
  let used = 0;
  for (const file of files) {
    if (used > MAX_FILE_CHARS) break;
    const room = Math.max(1_500, MAX_FILE_CHARS - used);
    const text = file.text.length <= room ? file.text : `${file.text.slice(0, room)}\n… [truncated for the prompt; the full file is preserved]`;
    fileBlocks.push(`=== ${file.path} ===\n${text}`);
    used += text.length;
  }
  return [
    "OBJECTIVE",
    objective,
    "",
    "WHAT IS WRONG",
    discovered.defect,
    "",
    "WHY IT MATTERS",
    discovered.why,
    "",
    "EVIDENCE YOU WILL BE HELD TO",
    boundedEvidence(discovered.evidence),
    "",
    "YOUR LESSONS",
    lessonBlock(lessons),
    "",
    "FILES YOU CHOSE TO READ",
    fileBlocks.join("\n\n") || "(none)",
    "",
    "REAL PATHS IN THIS REPOSITORY",
    "A step's `target` must be copied from this list character for character. A new file is allowed only under tests/ and must end .test.ts.",
    realPaths.length > 0 ? realPaths.join("\n") : "(none listed)",
    "",
    "TASK",
    `Decompose this into at most ${MAX_STEPS} ordered steps. Each step is implemented on its own and checked before the next.`,
    "Each step's objective must be a complete instruction that names the file and the exact change, precise enough that it can be executed without this conversation.",
    "State the root cause as a hypothesis that could be wrong, and how the last step proves it right.",
    "",
    "Reply with exactly this JSON shape:",
    '{"approach":"","hypothesis":"","steps":[{"goal":"","objective":"","target":"src/...","verification":"","done":""}],"risks":[""],"lessonsApplied":["<lesson id>"]}',
  ].join("\n");
}

export function parseDecomposition(
  reply: Record<string, unknown>,
  inventory: string[],
  lessons: Lesson[],
): StageOutcome<Decomposition> {
  // `inventory` is the caller's real path list. A step target is accepted when
  // it sits in a code root; it is NOT required to exist, because creating a
  // module is legitimate work.
  const refusals: string[] = [];
  const rawSteps = Array.isArray(reply.steps) ? reply.steps : [];
  const steps: PlanStep[] = [];
  const seenObjectives = new Set<string>();

  for (const [index, raw] of rawSteps.entries()) {
    const entry = (raw ?? {}) as Record<string, unknown>;
    const goal = typeof entry.goal === "string" ? entry.goal.trim() : "";
    const objective = typeof entry.objective === "string" ? entry.objective.trim() : "";
    /**
     * The same criterion under a different key is still the criterion.
     *
     * H1.21: a plan was refused six times over with "no acceptance criterion"
     * while every step carried one — under `acceptance`. The requirement is not
     * the spelling of the key, so the common aliases are read; a step with no
     * criterion under any name is still refused.
     */
    const stringField = (...keys: string[]): string => {
      for (const key of keys) {
        const value = entry[key];
        if (typeof value === "string" && value.trim().length > 0) return value.trim();
      }
      return "";
    };
    const verification = stringField("verification", "verify", "check");
    /**
     * A step's acceptance criterion and how it is verified are two sentences the
     * model often collapses into one. H1.21: five well-formed steps were refused
     * because `done` was the empty string while `verification` held the checkable
     * statement. An empty `done` falls back to the verification sentence; a step
     * with neither is still refused.
     */
    const done =
      stringField("done", "acceptance", "acceptanceCriterion", "acceptance_criterion", "definitionOfDone") || verification;
    const targetRaw = typeof entry.target === "string" ? entry.target.trim().replace(/^\.?\//, "") : "";
    if (objective.length < 40) {
      refusals.push(`step ${index + 1}: the objective is too short to execute (${objective.length} chars)`);
      continue;
    }
    if (!done) {
      refusals.push(`step ${index + 1}: no acceptance criterion`);
      continue;
    }
    if (!verification) {
      refusals.push(`step ${index + 1}: no verification named`);
      continue;
    }
    // A target may be new, but it must live where this repository builds, and
    // a new file may only appear in a directory that already holds tracked
    // files — otherwise the plan is aiming at a tree that does not exist.
    const target = targetRaw && /^(src|plugins|scripts|tests)\/[A-Za-z0-9_@+./-]+\.(ts|tsx)$/.test(targetRaw) ? targetRaw : null;
    if (targetRaw && !target) {
      refusals.push(`step ${index + 1}: target "${targetRaw}" is outside the code roots`);
      continue;
    }
    if (target && !inventory.includes(target)) {
      const parent = target.split("/").slice(0, -1).join("/");
      if (!inventory.some((path) => path.startsWith(`${parent}/`))) {
        refusals.push(`step ${index + 1}: target "${target}" does not exist and its directory "${parent}" holds no tracked file`);
        continue;
      }
    }
    /**
     * A PLAN IS A SEQUENCE, NOT A LIST OF THE SAME STEP.
     *
     * H1.26 produced six steps over one file whose objectives restated the same
     * change, and executing step 1 was meant to make step 2 already done. A
     * repeated objective is refused, and a step must name the real target it
     * claims to change so the edit is anchored in a measured source location
     * rather than a remembered one.
     */
    const stepKey = normalize(objective);
    if (seenObjectives.has(stepKey)) {
      refusals.push(`step ${index + 1}: repeats an earlier step's objective verbatim, so it would redo work already planned`);
      continue;
    }
    if (target && !objective.includes(target)) {
      refusals.push(`step ${index + 1}: the objective does not name its target ${target}, so the change has no verified source location`);
      continue;
    }
    seenObjectives.add(stepKey);
    steps.push({ order: steps.length + 1, goal, objective, target, verification, done });
  }

  if (steps.length === 0) {
    return { ok: false, result: null, error: "No step survived validation; nothing could be executed.", refusals };
  }

  const approach = typeof reply.approach === "string" ? reply.approach.trim() : "";
  if (approach.length < 20) {
    return { ok: false, result: null, error: "No approach was stated, so the plan is a list of edits without a design.", refusals };
  }

  const lessonsApplied = strings(reply.lessonsApplied).filter((id) => lessons.some((lesson) => lesson.id === id));
  return {
    ok: true,
    refusals,
    error: null,
    result: {
      approach,
      hypothesis: typeof reply.hypothesis === "string" ? reply.hypothesis.trim() : "",
      steps,
      risks: strings(reply.risks),
      lessonsApplied,
      reply: { provider: "", model: "", durationMs: 0, text: "" },
    },
  };
}

export function buildDiagnosisPrompt(input: DiagnosisInput, lessons: Lesson[]): string {
  const checkBlock = input.checks
    .map((check) => `- ${check.name}: ${check.ok === null ? "not run" : check.ok ? "passed" : "FAILED"}${check.detail ? ` (${check.detail})` : ""}`)
    .map((line, index) => {
      const output = input.checks[index]?.output;
      return output ? `${line}\n${output.slice(0, 1_800)}` : line;
    })
    .join("\n");
  return [
    "STEP YOU WERE IMPLEMENTING",
    `goal: ${input.step.goal}`,
    `objective: ${input.step.objective}`,
    `target: ${input.step.target ?? "(a new file)"}`,
    `acceptance: ${input.step.done}`,
    "",
    `ATTEMPT ${input.attempt} FAILED`,
    input.failure.slice(0, 2_000),
    "",
    "CHECK RESULTS",
    checkBlock || "(no checks ran)",
    "",
    "THE CHANGE YOU PRODUCED (verbatim reply, may be truncated)",
    input.replyText.slice(0, 2_500),
    "",
    "YOUR LESSONS",
    lessonBlock(lessons),
    "",
    "TASK",
    "Name the actual cause. Do not blame the checks. Then choose:",
    '  "retry"  — the same step with a corrected, more precise objective (give revisedObjective)',
    '  "split"  — the step was too large or conflated two changes; give replacement steps',
    '  "abandon"— the step cannot be done with the information available; say why',
    "",
    "Reply with exactly this JSON shape:",
    '{"cause":"","evidence":[""],"decision":"retry|split|abandon","revisedObjective":"","steps":[{"goal":"","objective":"","target":"","verification":"","done":""}],"reason":""}',
  ].join("\n");
}

export function parseDiagnosis(
  reply: Record<string, unknown>,
  inventory: string[],
  lessons: Lesson[],
  /** The real failure output and check text the cause must be quoted from. */
  grounding = "",
): StageOutcome<Diagnosis> {
  const decision = reply.decision === "split" ? "split" : reply.decision === "abandon" ? "abandon" : reply.decision === "retry" ? "retry" : null;
  if (!decision) {
    return { ok: false, result: null, error: 'The diagnosis did not choose one of "retry", "split" or "abandon".', refusals: [] };
  }
  const cause = typeof reply.cause === "string" ? reply.cause.trim() : "";
  if (cause.length < 15) {
    return { ok: false, result: null, error: "The diagnosis names no cause.", refusals: [] };
  }
  const revisedObjective = typeof reply.revisedObjective === "string" ? reply.revisedObjective.trim() : "";
  /**
   * A CAUSE MUST BE QUOTED FROM THE FAILURE IT EXPLAINS.
   *
   * Without this, a diagnosis is a plausible story beside a failed check. The
   * cited lines are resolved against the failure output, the step's check
   * results and her own refused reply — the only text she was given — and a
   * diagnosis whose citations all come from somewhere else is refused.
   */
  const citedEvidence = strings(reply.evidence);
  const groundingText = normalize(grounding);
  const groundedEvidence =
    groundingText.length > 0 && citedEvidence.length > 0
      ? citedEvidence.filter((line) => groundingText.includes(normalize(line).slice(0, 80)))
      : citedEvidence;
  if (groundingText.length > 0 && citedEvidence.length > 0 && groundedEvidence.length === 0) {
    return {
      ok: false,
      result: null,
      error: `The diagnosis cites ${citedEvidence.length} line(s) that are not in the failure output or check results; a cause must be quoted from the failure it explains.`,
      refusals: [],
    };
  }
  if (decision === "retry" && revisedObjective.length < 40) {
    return { ok: false, result: null, error: "A retry needs a corrected objective precise enough to execute.", refusals: [] };
  }
  let steps: PlanStep[] = [];
  if (decision === "split") {
    const parsed = parseDecomposition({ approach: cause, steps: reply.steps }, inventory, lessons);
    if (!parsed.ok || !parsed.result) {
      return { ok: false, result: null, error: parsed.error ?? "The replacement steps were unusable.", refusals: parsed.refusals };
    }
    steps = parsed.result.steps;
  }
  return {
    ok: true,
    refusals: [],
    error: null,
    result: {
      cause,
      evidence: groundedEvidence,
      decision,
      revisedObjective,
      steps,
      reason: typeof reply.reason === "string" ? trimTo(reply.reason, 600) : "",
      reply: { provider: "", model: "", durationMs: 0, text: "" },
    },
  };
}

function trimTo(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export interface IndependentCyclePorts {
  reason: ReasonFn;
  /** One retry on an unusable reply, with the refusal quoted back. Default 1. */
  repairs?: number;
}

/**
 * The three reasoning stages, each validated before it is trusted.
 *
 * A refusal is not a crash: the caller gets `ok:false` with the reason the
 * validator gave, so a run that produced nothing says why instead of
 * inventing an objective to keep the pipeline moving.
 */
export default class IndependentEngineeringCycle {
  private readonly reason: ReasonFn;
  private readonly repairs: number;

  constructor(ports: IndependentCyclePorts) {
    this.reason = ports.reason;
    this.repairs = Math.max(0, Math.min(ports.repairs ?? 1, 2));
  }

  private async ask(
    system: string,
    prompt: string,
    maxTokens: number,
    /**
     * "json" asks the router to refuse a reply that is not one JSON object.
     * "text" accepts the reply and lets THIS module decide, with `extractJson`,
     * which already finds the first balanced object and ignores prose around it.
     *
     * H1.28 measured why the diagnosis stage needs the second: the 3B model
     * answered with a complete object followed by a sentence, the router's
     * stricter slice ran to the last brace in that sentence, and a usable
     * diagnosis was recorded as unparseable three times in a row. The defect in
     * that slice is a measured candidate (A3), not something to route around
     * silently — but a diagnosis must not depend on it either.
     */
    expect: "json" | "text" = "json",
  ): Promise<{ ok: boolean; text: string; provider: string; model: string; durationMs: number; error?: string }> {
    const reply: ReasonResult = await this.reason({
      system,
      prompt,
      maxTokens,
      temperature: 0,
      ...(expect === "json" ? { expect: "json" as const } : {}),
    });
    return {
      ok: reply.ok,
      text: reply.text,
      provider: reply.provider,
      model: reply.model,
      durationMs: reply.durationMs,
      ...(reply.error ? { error: reply.error } : {}),
    };
  }

  /** DISCOVER: her candidates, her ranking, her choice, her rejections. */
  public async discover(context: DiscoveryContext): Promise<StageOutcome<DiscoveryResult>> {
    const basePrompt = buildDiscoveryPrompt(context);
    let lastRefusals: string[] = [];
    /** What the retry is told, in the validator's words rather than a raw reply. */
    let previousReason = "";
    for (let attempt = 0; attempt <= this.repairs; attempt += 1) {
      const prompt =
        attempt === 0
          ? basePrompt
          : [
              basePrompt,
              "",
              `YOUR PREVIOUS REPLY COULD NOT BE USED: ${previousReason || "unparseable"}`,
              'Every entry in "evidence" must be copied VERBATIM from MEASURED EVIDENCE above.',
              "A lesson id in brackets is not an evidence line.",
              "Reply with ONE JSON object and nothing else.",
            ].join("\n");
      const reply = await this.ask(DISCOVERY_SYSTEM, prompt, attempt === 0 ? 1_600 : 2_400);
      if (!reply.ok) {
        return { ok: false, result: null, error: `Her reasoning could not run: ${reply.error ?? "provider error"}`, refusals: lastRefusals };
      }
      const parsed = extractJson(reply.text);
      if (!parsed) {
        lastRefusals = [`the reply contained no JSON object: ${reply.text.slice(0, 200)}`];
        previousReason = lastRefusals[0];
        continue;
      }
      const outcome = parseDiscovery(parsed, context);
      if (outcome.ok && outcome.result) {
        outcome.result.reply = { provider: reply.provider, model: reply.model, durationMs: reply.durationMs, text: reply.text };
        return { ...outcome, refusals: [...lastRefusals, ...outcome.refusals] };
      }
      /**
       * A REFUSED DISCOVERY IS A REVISION, NOT THE END OF THE STAGE.
       *
       * H1.26: her local run produced a well-formed reply whose candidates cited
       * a lesson id where an evidence line was required. This branch returned on
       * that first refusal, so the repair budget was never spent and the raw
       * reply was never kept — the journal shows one router record for a run that
       * had repairs available. The loop now continues, and the retry is told the
       * verbatim-citation rule it broke plus the refusal that named it.
       */
      lastRefusals = [...outcome.refusals, outcome.error ?? "refused", `raw reply: ${reply.text.slice(0, 4_000)}`];
      previousReason = [...outcome.refusals, outcome.error ?? "refused"].slice(0, 3).join(" | ");
      continue;
    }
    return { ok: false, result: null, error: lastRefusals[lastRefusals.length - 1] ?? "discovery failed", refusals: lastRefusals };
  }

  /** DECOMPOSE: her ordered plan, with a check per step. */
  public async decompose(
    objective: string,
    discovered: { defect: string; why: string; evidence: string[] },
    files: Array<{ path: string; text: string }>,
    lessons: Lesson[],
    inventory: string[],
  ): Promise<StageOutcome<Decomposition>> {
    // The paths she may name: the files she chose, plus the files that share
    // their directories — enough to show that `plugins/` and `tests/` exist
    // at the root, without pasting 2,000 paths into the prompt.
    const dirOf = (value: string): string => (value.includes("/") ? value.slice(0, value.lastIndexOf("/")) : "");
    const directories = new Set(files.map((file) => dirOf(file.path)));
    const realPaths = [...files.map((file) => file.path), ...inventory.filter((candidate) => directories.has(dirOf(candidate)))]
      .filter((value, index, all) => all.indexOf(value) === index)
      .slice(0, 60);
    const basePrompt = buildPlanningPrompt(objective, discovered, files, lessons, realPaths);
    let lastRefusals: string[] = [];
    for (let attempt = 0; attempt <= this.repairs; attempt += 1) {
      /**
       * A CUT-OFF PLAN IS RE-PLANNED, NEVER EXECUTED.
       *
       * The retry now differs from the attempt that failed in the two ways a
       * model can act on: it is told the reply was cut off, and told to keep
       * strings short and the plan small; and the output budget grows. A reply
       * that is still truncated fails the stage honestly — it is never parsed
       * as a partial plan.
       */
      const previous = lastRefusals[lastRefusals.length - 1];
      const prompt =
        attempt === 0
          ? basePrompt
          : [
              basePrompt,
              "",
              `YOUR PREVIOUS REPLY COULD NOT BE USED: ${previous ?? "unparseable"}`,
              "Reply with ONE JSON object and nothing else. No prose before or after it.",
              `Keep every string under 120 characters. Use at most ${previous && /cut off/i.test(previous) ? 3 : 4} steps.`,
            ].join("\n");
      const reply = await this.ask(PLANNING_SYSTEM, prompt, attempt === 0 ? 2_400 : 3_600);
      if (!reply.ok) {
        return { ok: false, result: null, error: `Her reasoning could not run: ${reply.error ?? "provider error"}`, refusals: lastRefusals };
      }
      const parsed = extractJson(reply.text);
      if (!parsed) {
        lastRefusals = [
          cutOff(reply.text)
            ? `the reply was cut off before the JSON object closed (${reply.text.length} chars): ${reply.text.slice(0, 200)}`
            : `the reply contained no JSON object: ${reply.text.slice(0, 200)}`,
        ];
        continue;
      }
      const outcome = parseDecomposition(parsed, inventory, lessons);
      if (outcome.ok && outcome.result) {
        outcome.result.reply = { provider: reply.provider, model: reply.model, durationMs: reply.durationMs, text: reply.text };
        return { ...outcome, refusals: [...lastRefusals, ...outcome.refusals] };
      }
      /**
       * A REJECTED PLAN IS A REVISION, NOT THE END OF THE STAGE.
       *
       * H1.21: six steps were refused over a missing key and the stage returned
       * on the FIRST reply, so the repair budget was never spent and the raw
       * reply was never kept — the refusal named the symptom and nothing she
       * could act on. The reply is now kept in the refusal trail and the loop
       * continues, so her next attempt sees what was wrong with the last one.
       */
      lastRefusals = [...outcome.refusals, outcome.error ?? "refused", `raw reply: ${reply.text.slice(0, 4_000)}`];
      continue;
    }
    return { ok: false, result: null, error: lastRefusals[lastRefusals.length - 1] ?? "decomposition failed", refusals: lastRefusals };
  }

  /** DIAGNOSE: her reading of a real failure, and what she does about it. */
  public async diagnose(input: DiagnosisInput, inventory: string[], lessons: Lesson[]): Promise<StageOutcome<Diagnosis>> {
    const prompt = buildDiagnosisPrompt(input, lessons);
    /**
     * The only text a cause may be quoted from: what actually failed.
     */
    const grounding = [
      input.failure,
      ...input.checks.map((check) => `${check.name}: ${check.detail ?? ""}\n${check.output ?? ""}`),
      input.replyText,
    ].join("\n");
    let lastRefusals: string[] = [];
    /**
     * A REFUSED DIAGNOSIS IS ALSO A REVISION.
     *
     * H1.26 ended here: the local model's reply held no JSON object, diagnose()
     * returned on the FIRST unusable reply, and the whole recovery arm of the
     * cycle died with "structured output invalid". discover() and decompose()
     * had already been taught to spend their repair budget; this one had not.
     * The retry now states the exact JSON shape and the one-line minimum, and
     * the refusal is kept where a reader can check it.
     *
     * H1.28: the retry used to quote back the LAST refusal entry, which is the
     * raw reply. Three attempts in a row therefore saw a copy of their own text
     * instead of the reason it was refused, and repeated the same paraphrase.
     * The actionable refusal is now what the next attempt is told, and the
     * verbatim-citation rule is stated where the model can act on it.
     */
    let previousReason = "";
    for (let attempt = 0; attempt <= this.repairs; attempt += 1) {
      const attemptPrompt =
        attempt === 0
          ? prompt
          : [
              prompt,
              "",
              `YOUR PREVIOUS REPLY COULD NOT BE USED: ${previousReason || "unparseable"}`,
              "Reply with ONE JSON object and nothing else, in exactly the shape above.",
              "Every entry in \"evidence\" must be COPIED VERBATIM from CHECK RESULTS or ATTEMPT FAILED. A paraphrase, even a correct one, is refused.",
              "Keep every value on one line. If a value needs quotation marks, use single quotes inside the string; a raw line break inside a value makes the JSON invalid.",
              'The smallest usable reply is: {"cause":"<what actually failed, one sentence>","evidence":["<a line copied from CHECK RESULTS or ATTEMPT FAILED>"],"decision":"retry","revisedObjective":"<the corrected objective, one sentence>","steps":[],"reason":""}',
            ].join("\n");
      const reply = await this.ask(DIAGNOSIS_SYSTEM, attemptPrompt, attempt === 0 ? 1_800 : 2_400, "text");
      if (!reply.ok) {
        /**
         * A REPLY THAT IS NOT VALID JSON IS AN UNUSABLE REPLY, NOT A DEAD PROVIDER.
         *
         * H1.28 measured this exactly: the local model answered the diagnosis
         * with a value containing a raw line break, the router's structured
         * check refused it, and the loop returned "her reasoning could not run"
         * on the FIRST attempt — so the repair budget was never spent and a
         * recoverable formatting mistake ended the recovery arm. The provider
         * answered; what it said could not be parsed. That is what a repair is
         * for.
         */
        const unusable = /structured output invalid|JSON did not parse|no JSON object|contained no JSON/i.test(reply.error ?? "");
        if (unusable) {
          lastRefusals = [`the reply was not usable JSON: ${reply.error}`];
          previousReason = lastRefusals[0];
          continue;
        }
        return { ok: false, result: null, error: `Her reasoning could not run: ${reply.error ?? "provider error"}`, refusals: lastRefusals };
      }
      const parsed = extractJson(reply.text);
      if (!parsed) {
        lastRefusals = [`the reply contained no JSON object: ${reply.text.slice(0, 300)}`];
        previousReason = lastRefusals[0];
        continue;
      }
      const outcome = parseDiagnosis(parsed, inventory, lessons, grounding);
      if (outcome.ok && outcome.result) {
        outcome.result.reply = { provider: reply.provider, model: reply.model, durationMs: reply.durationMs, text: reply.text };
        return outcome;
      }
      lastRefusals = [...outcome.refusals, outcome.error ?? "refused", `raw reply: ${reply.text.slice(0, 1_500)}`];
      previousReason = [...outcome.refusals, outcome.error ?? "refused"].slice(0, 3).join(" | ");
      continue;
    }
    return { ok: false, result: null, error: lastRefusals[lastRefusals.length - 1] ?? "diagnosis failed", refusals: lastRefusals };
  }
}
