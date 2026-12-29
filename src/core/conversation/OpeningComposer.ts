/**
 * ==========================================================
 * LÉLU — CONVERSATIONAL OPENING (H1.21F, WP01/WP02/WP04)
 *
 * Decides whether an earlier conversation deserves continuation, and
 * asks HER MODEL to say the first word — it does not write her line.
 *
 * WHY IT EXISTS
 *
 * H1.21E's restore offer listed stored records. That is a report about
 * work, not an opening, and the mission is explicit that a hardcoded
 * summary is not an opening. This module therefore has two separate
 * outputs, and keeps them separate on purpose:
 *
 *   • the GROUNDING — facts read from the ledger, the transcript and
 *     the learned concepts, quoted, never invented;
 *   • the SENTENCE — composed by her model from that grounding, in her
 *     voice, through the real enrichment + provider path.
 *
 * If the model fails, there is no sentence. It never falls back to a
 * template that pretends to be her.
 *
 * WHAT A CONVERSATION IS
 *
 * `classify` separates the five states the mission names. Only two of
 * them may be opened: an unfinished conversation, and a question she
 * asked that was never answered. A completed task, a dismissed
 * conversation and one with no open item are not "unfinished", and are
 * never offered as such.
 *
 * Pure by default: the model is injected, so classification, grounding
 * and validation are testable without a provider.
 * ==========================================================
 */

import type { LedgerItem } from "./ContinuityLedger";

export type ConversationState =
  | "unfinished"
  | "active-project"
  | "completed"
  | "awaiting-answer"
  | "do-not-reopen";

export interface ConversationLike {
  id: string;
  title: string;
  messages: ReadonlyArray<{ role: string; text: string; timestamp: number }>;
  updatedAt: number;
  archived?: boolean;
  projectId?: string | null;
}

export interface ClassificationInput {
  conversation: ConversationLike;
  /** Open ledger items for THIS conversation. */
  openItems: ReadonlyArray<LedgerItem>;
  /** When the person last pressed "No, Not now", if ever. */
  dismissedAt?: number | null;
  /** A durable project this conversation belongs to, when one exists. */
  project?: { name: string; items: ReadonlyArray<{ kind: string }> } | null;
  now?: number;
}

export interface Classification {
  state: ConversationState;
  /** Why, in words that cite the record. Shown in evidence, not to the model as a sentence. */
  reason: string;
  /** True when the person may be offered this conversation. */
  offerable: boolean;
  openItems: LedgerItem[];
  /** The single sentence she last asked, when one is unanswered. */
  unansweredQuestion: string | null;
}

/** A question mark at the end of HER last turn: she asked, nobody answered. */
function endsWithQuestion(text: string): boolean {
  return /[?]\s*["')\]]?\s*$/.test(text.trim());
}

function lastOf(conversation: ConversationLike, role: "user" | "assistant") {
  return [...conversation.messages].reverse().find((message) => message.role === role && message.text.trim().length > 0);
}

/**
 * Which of the five states this conversation is in.
 *
 * Order matters. A dismissal is checked first: after "No, not now" the same
 * work must not be re-offered just because it is still open. A completed
 * conversation is checked before "unfinished" so a closed task is never
 * dressed up as pending work.
 */
export function classify(input: ClassificationInput): Classification {
  const { conversation, openItems } = input;
  const now = input.now ?? Date.now();
  const messages = conversation.messages;
  const last = messages[messages.length - 1];
  const lastAssistant = lastOf(conversation, "assistant");
  const lastUser = lastOf(conversation, "user");

  const dismissed = input.dismissedAt ?? null;
  if (dismissed && now - dismissed >= 0) {
    // A new obligation recorded AFTER the refusal is a new reason to speak.
    const newWork = openItems.some((item) => item.updatedAt > dismissed);
    if (!newWork) {
      return {
        state: "do-not-reopen",
        reason: `the person said "Not now" at ${new Date(dismissed).toISOString()}, and nothing new was recorded since`,
        offerable: false,
        openItems: [...openItems],
        unansweredQuestion: null,
      };
    }
  }

  if (openItems.length === 0) {
    const awaiting = last?.role === "assistant" && lastAssistant && endsWithQuestion(lastAssistant.text);
    if (awaiting) {
      return {
        state: "awaiting-answer",
        reason: "her last turn asked a question and no later turn answered it",
        offerable: true,
        openItems: [],
        unansweredQuestion: lastAssistant.text.trim(),
      };
    }
    return {
      state: "completed",
      reason:
        messages.length === 0
          ? "the conversation holds no turns"
          : "no objective, promise, deferred question or decision is open",
      offerable: false,
      openItems: [],
      unansweredQuestion: null,
    };
  }

  // A conversation attached to a durable project is active work, not a
  // chat that merely stopped. The distinction changes the opening: active
  // work is continued, a loose thread is re-opened only with permission.
  if (input.project && input.project.items.length > 0) {
    return {
      state: "active-project",
      reason: `it belongs to the project “${input.project.name}” (${input.project.items.length} item(s)) and ${openItems.length} item(s) are still open`,
      offerable: true,
      openItems: [...openItems],
      unansweredQuestion: null,
    };
  }

  // The person left in the middle of their own turn: the last message is
  // theirs, so the work stopped before she answered it.
  if (last?.role === "user" && lastUser) {
    return {
      state: "unfinished",
      reason: `${openItems.length} item(s) are open and the last turn was the person's, unanswered`,
      offerable: true,
      openItems: [...openItems],
      unansweredQuestion: null,
    };
  }

  return {
    state: "unfinished",
    reason: `${openItems.length} item(s) are open`,
    offerable: true,
    openItems: [...openItems],
    unansweredQuestion: null,
  };
}

export interface Grounding {
  conversationId: string;
  title: string;
  state: ConversationState;
  /** Quoted facts. Each line names where it came from. */
  facts: string[];
  /** The last turn on each side, shortened. */
  lastUser: string | null;
  lastReply: string | null;
  openItems: Array<{ kind: string; text: string; deferred: boolean }>;
  /** Terms this person taught her that appear in the thread. */
  learned: Array<{ term: string; meaning: string }>;
  /** The question she asked and nobody answered. */
  unansweredQuestion: string | null;
  /** Characters in the transcript she is being asked to continue. */
  historyChars: number;
}

function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

/**
 * The facts she may use. Every line is a quote or a count, so an opening
 * built from it can be checked against the record.
 */
export function groundingFor(
  input: ClassificationInput,
  classification: Classification,
  learned: ReadonlyArray<{ term: string; meaning: string }> = [],
  context: { projectName?: string | null } = {},
): Grounding {
  const { conversation } = input;
  const lastUser = lastOf(conversation, "user");
  const lastReply = lastOf(conversation, "assistant");
  const text = conversation.messages.map((message) => message.text).join("\n").toLowerCase();
  const relevant = learned
    .filter((concept) => concept.term.trim().length >= 2 && text.includes(concept.term.trim().toLowerCase()))
    .slice(0, 3);

  const facts: string[] = [
    `conversation title, as stored: “${conversation.title}”`,
    `turns in the conversation: ${conversation.messages.length}`,
    `last activity: ${new Date(conversation.updatedAt).toISOString()}`,
  ];
  if (context.projectName) facts.push(`project: “${context.projectName}”`);
  for (const item of classification.openItems.slice(0, 5)) {
    facts.push(`${item.kind}, still open: “${shorten(item.text, 160)}”`);
  }
  if (lastUser) facts.push(`the person's last turn: “${shorten(lastUser.text, 220)}”`);
  if (lastReply) facts.push(`her last reply: “${shorten(lastReply.text, 220)}”`);
  for (const concept of relevant) {
    facts.push(`a term this person taught her: “${concept.term}” means “${shorten(concept.meaning, 120)}”`);
  }

  return {
    conversationId: conversation.id,
    title: conversation.title,
    state: classification.state,
    facts,
    lastUser: lastUser ? shorten(lastUser.text, 600) : null,
    lastReply: lastReply ? shorten(lastReply.text, 600) : null,
    openItems: classification.openItems.map((item) => ({ kind: item.kind, text: item.text, deferred: item.deferred })),
    learned: relevant,
    unansweredQuestion: classification.unansweredQuestion,
    historyChars: conversation.messages.reduce((sum, message) => sum + message.text.length, 0),
  };
}

/**
 * The instruction her model receives. It is an instruction, not a draft: no
 * sentence from the record is offered as something she could copy, and the
 * forbidden shapes are named so the reply can be checked for them.
 */
export function openingInstruction(grounding: Grounding): string {
  const state =
    grounding.state === "awaiting-answer"
      ? "You asked a question at the end of this conversation and it was never answered."
      : grounding.state === "active-project"
        ? "A project you are both working on was left in the middle."
        : "This conversation was left unfinished.";
  return [
    "You are opening a conversation that already exists. Do not greet generically, do not say \"Welcome back\", and do not describe these notes.",
    state,
    "",
    "What you know, quoted from the record (use only this):",
    ...grounding.facts.map((fact) => `- ${fact}`),
    "",
    "Write the first thing you say to the person. Rules:",
    "- One or two sentences, at most 30 words.",
    "- Name the actual work they would recognise, and ask or offer the next concrete step.",
    "- The ONLY work you may propose is an item listed as still open above. Do not name a task, document, screen or comparison that is not on that list. If the open item is vague, ask where they want to resume instead of guessing.",
    "- First person, your own voice, no markdown, no quotation marks around your line, no emoji.",
    "- Never invent a fact, a decision, a date or a task that is not in the list above.",
    "- Never mention a camera, microphone, screenshot, upload, device, permission or tool failure. Nothing like that happened unless a note above says so.",
    "- Do not thank them, do not apologise for existing, and do not offer generic help.",
    "Reply with the sentence only.",
  ].join("\n");
}

export function continuationInstruction(grounding: Grounding): string {
  return [
    "The person has just restored this conversation and asked you to continue it. You are the same person who was here before; the turns below are yours.",
    "",
    "What is still open, quoted from the record (use only this):",
    ...(grounding.openItems.length > 0
      ? grounding.openItems.map((item) => `- ${item.kind}: “${item.text}”`)
      : ["- nothing is recorded as open; continue from the last exchange itself"]),
    grounding.unansweredQuestion ? `- your own unanswered question: “${shorten(grounding.unansweredQuestion, 200)}”` : "",
    "",
    "Continue the conversation. Rules:",
    "- Say where you are resuming from in one short clause, then do something concrete: the next step, the answer, or one question that moves the work.",
    "- Do not restart the conversation, do not re-introduce yourself, and do not summarise the transcript back.",
    "- At most 90 words. No markdown headings, no bullet list, no emoji.",
    "- Never claim an action you did not take, and never invent a fact or a decision.",
    "- Never mention a camera, microphone, screenshot, upload, device, permission or tool failure. Nothing like that happened unless a note above says so.",
    "Reply with what you say next only.",
  ]
    .filter((line) => line !== "")
    .join("\n");
}

export interface ModelOutput {
  text: string;
  provider: string;
  model: string;
  latencyMs: number;
  usage?: unknown;
  /** The provider chain reported a failure; `text` is a notice, not a line. */
  failed?: boolean;
}

/** The real model, injected: the app passes AIService, tests pass a stub. */
export type Speak = (input: { instruction: string; grounding: Grounding; purpose: "opening" | "continuation" }) => Promise<ModelOutput>;

export interface ComposeResult {
  ok: boolean;
  text: string | null;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
  usage: unknown;
  /** Why it is not ok. Empty when it is. */
  problems: string[];
  attempts: number;
}

/**
 * Things a composed line must not contain: template residue, fake breadth,
 * and — learned from the first live run — her own offline notice. A provider
 * failure reaches this function as text, and an unavailable provider must
 * not put "Nothing was lost; ask me again" in her mouth as an opening.
 */
const FORBIDDEN = [
  /\[[^\]]*\]/,
  /\{[^}]*\}/,
  /welcome back/i,
  /as an ai/i,
  /i hope this (helps|finds)/i,
  /^(?:hi|hello|hey)[!,. ]/i,
  /couldn'?t get an answer in time/i,
  /providers are unavailable/i,
  /nothing was lost; ask me again/i,
  /offline mode/i,
  /try asking "who are you"/i,
];

/**
 * A claim that something in the environment failed, when the record never
 * mentions it. The first live continuation opened with "The camera capture
 * failed — no device found" — a device that was never part of the thread. A
 * convincing sentence about an invented failure is worse than no sentence,
 * so the model is asked again.
 */
export function ungroundedFailure(text: string, grounding: Grounding): string | null {
  if (!/(?:fail|error|unavailable|couldn'?t|can'?t|cannot|not found|denied|timed out|broke)/i.test(text)) return null;
  const noun = /camera|microphone|screen.?share|screen.?capture|screenshot|upload|permission|device|network|connection|battery/i.exec(text)?.[0];
  if (!noun) return null;
  const record = [
    ...grounding.facts,
    grounding.lastUser ?? "",
    grounding.lastReply ?? "",
    grounding.unansweredQuestion ?? "",
  ]
    .join(" ")
    .toLowerCase();
  if (record.includes(noun.toLowerCase())) return null;
  return `claims “${noun}” failed, but the record never mentions it`;
}

export function validateLine(text: string, kind: "opening" | "continuation", grounding?: Grounding): { ok: boolean; problems: string[] } {
  const problems: string[] = [];
  const clean = text.trim();
  if (clean.length === 0) problems.push("empty");
  if (grounding && clean.length > 0) {
    const invented = ungroundedFailure(clean, grounding);
    if (invented) problems.push(invented);
  }
  if (kind === "opening" && clean.split(/\s+/).filter(Boolean).length > 44) problems.push("longer than 44 words");
  if (kind === "continuation" && clean.split(/\s+/).filter(Boolean).length > 130) problems.push("longer than 130 words");
  for (const pattern of FORBIDDEN) {
    if (pattern.test(clean)) problems.push(`contains ${pattern}`);
  }
  if (/^(?:sure|certainly|of course)\b/i.test(clean)) problems.push("assistant preamble");
  return { ok: problems.length === 0, problems };
}

/**
 * Ask her model for the line. One retry only, and only for a line that
 * failed validation — never for a provider error, which is reported as is.
 */
export async function composeLine(
  grounding: Grounding,
  speak: Speak,
  kind: "opening" | "continuation",
): Promise<ComposeResult> {
  const instruction = kind === "opening" ? openingInstruction(grounding) : continuationInstruction(grounding);
  let lastProblems: string[] = [];
  let attempts = 0;
  let lastOutput: ModelOutput | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    attempts += 1;
    const output = await speak({ instruction, grounding, purpose: kind });
    lastOutput = output;
    if (output.failed) {
      // A failed provider is a failure, not a draft to retry.
      return {
        ok: false,
        text: null,
        provider: output.provider,
        model: output.model,
        latencyMs: output.latencyMs,
        usage: output.usage ?? null,
        problems: ["the provider chain did not answer"],
        attempts,
      };
    }
    const check = validateLine(output.text, kind, grounding);
    if (check.ok) {
      return {
        ok: true,
        text: output.text.trim(),
        provider: output.provider,
        model: output.model,
        latencyMs: output.latencyMs,
        usage: output.usage ?? null,
        problems: [],
        attempts,
      };
    }
    lastProblems = check.problems;
    if (!output.text.trim()) break;
  }
  return {
    ok: false,
    text: null,
    provider: lastOutput?.provider ?? null,
    model: lastOutput?.model ?? null,
    latencyMs: lastOutput?.latencyMs ?? null,
    usage: lastOutput?.usage ?? null,
    problems: lastProblems,
    attempts,
  };
}
