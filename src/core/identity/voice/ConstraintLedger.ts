/**
 * ==========================================================
 * LÉLU — CONSTRAINT LEDGER (THIS CONVERSATION ONLY)
 *
 * H1.21D found that she recalls a number when asked directly
 * and still drifts from the constraint while reasoning ("nine
 * to eight" after being told the target is three). The fix is
 * not more memory: it is putting the constraints the person
 * actually stated in front of her on every turn.
 *
 * The ledger reads only USER turns from the current
 * conversation and extracts the three shapes that are stated
 * unambiguously:
 *   • a limit      "three steps, max", "at most 2 servers"
 *   • a count      "the current one has nine"
 *   • a deadline   "by monday", "by the end of the week"
 *
 * It does not guess. A turn with none of those shapes adds
 * nothing, and nothing is shared between conversations because
 * the input is this conversation's messages.
 * ==========================================================
 */

export interface Constraint {
  kind: "limit" | "count" | "deadline";
  /** Normalised value, e.g. "3 steps", "9 steps", "Monday". */
  value: string;
  /** The user's own sentence, trimmed. */
  source: string;
}

const NUMBER_WORDS: Record<string, string> = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
  twenty: "20",
};

const NUMBER = "\\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty";

/** Only a countable noun is a unit. "has nine and nobody finishes it" is not "9 and nobody". */
const UNIT =
  "(?:steps?|screens?|pages?|fields?|servers?|endpoints?|minutes?|hours?|days?|weeks?|months?|people|users?|items?|tabs?|clicks?|options?|questions?|columns?|forms?)";

function digits(raw: string): string {
  const lower = raw.toLowerCase();
  return NUMBER_WORDS[lower] ?? lower;
}

function normaliseUnit(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\b(?:maximum|max)\b.*$/, "")
    .trim();
}

/** "three steps, max" and "max 3 steps" and "at most 2 servers". */
const LIMIT_AFTER = new RegExp(`\\b(${NUMBER})\\s+(${UNIT})\\s*(?:,|\\s)\\s*(?:max(?:imum)?|at most|no more than|or less)\\b`, "gi");
const LIMIT_BEFORE = new RegExp(`\\b(?:max(?:imum)?|at most|no more than|up to)\\s+(${NUMBER})\\s+(${UNIT})\\b`, "gi");
/** "the current one has nine and nobody finishes it". */
const COUNT = new RegExp(`\\b(?:current(?:ly)?|right now|now|today|existing)\\b[^.!?]{0,40}?\\b(?:has|have|is|are|takes?)\\s+(${NUMBER})\\s+(${UNIT})\\b`, "gi");
const COUNT_NAMED = new RegExp(`\\b(?:has|have|is|are)\\s+(${NUMBER})\\s+(${UNIT})\\b[^.!?]{0,30}\\b(?:current(?:ly)?|now|today)\\b`, "gi");
/** "the current one has nine and nobody finishes it" — a figure with no noun. */
const COUNT_BARE = new RegExp(`\\b(?:current(?:ly)?|right now|now|today|existing)\\b[^.!?]{0,40}?\\b(?:has|have|is|are|takes?)\\s+(${NUMBER})\\b(?=\\s*(?:[.,;!?]|and\\b|but\\b|so\\b|nobody\\b|which\\b|that\\b|$))`, "gi");
const DEADLINE = /\bby\s+((?:the end of (?:the )?(?:day|week|month|quarter))|(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)|(?:q[1-4])|(?:end of (?:day|week))|(?:noon|midnight|friday eod))\b/gi;

function sentencesOf(text: string): string[] {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 0);
}

/** Every constraint stated in ONE user message. Exported for tests. */
export function captureConstraints(text: string): Constraint[] {
  if (!text) return [];
  const found: Constraint[] = [];
  const seen = new Set<string>();
  const add = (kind: Constraint["kind"], value: string, source: string): void => {
    const key = `${kind}:${value.toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ kind, value, source: source.slice(0, 160) });
  };

  for (const sentence of sentencesOf(text)) {
    for (const match of sentence.matchAll(LIMIT_AFTER)) {
      add("limit", `${digits(match[1]!)} ${normaliseUnit(match[2]!)}`, sentence);
    }
    for (const match of sentence.matchAll(LIMIT_BEFORE)) {
      add("limit", `${digits(match[1]!)} ${normaliseUnit(match[2]!)}`, sentence);
    }
    for (const match of sentence.matchAll(COUNT)) {
      add("count", `${digits(match[1]!)} ${normaliseUnit(match[2]!)}`, sentence);
    }
    for (const match of sentence.matchAll(COUNT_NAMED)) {
      add("count", `${digits(match[1]!)} ${normaliseUnit(match[2]!)}`, sentence);
    }
    for (const match of sentence.matchAll(COUNT_BARE)) {
      add("count", digits(match[1]!), sentence);
    }
    for (const match of sentence.matchAll(DEADLINE)) {
      add("deadline", match[1]!, sentence);
    }
  }
  return found;
}

/**
 * The block handed to the voice directive. `messages` is this
 * conversation's history; the current prompt is appended by the
 * caller. An empty string means there is nothing to carry.
 */
export function constraintBlock(userMessages: readonly string[]): string {
  const constraints: Constraint[] = [];
  for (const message of userMessages) for (const item of captureConstraints(message)) constraints.push(item);
  if (constraints.length === 0) return "";

  const byKey = new Map<string, Constraint>();
  for (const item of constraints) {
    const key = `${item.kind}:${item.value.toLowerCase()}`;
    if (!byKey.has(key)) byKey.set(key, item);
  }
  const list = [...byKey.values()].slice(-8);

  const lines = ["## FIXED CONSTRAINTS IN THIS CONVERSATION"];
  for (const item of list) {
    if (item.kind === "limit") lines.push(`- LIMIT: ${item.value}. This is the target, and it does not move.`);
    else if (item.kind === "count") lines.push(`- CURRENT: ${item.value}. This is the figure they described, not the target.`);
    else lines.push(`- DEADLINE: ${item.value}.`);
  }
  lines.push(
    "Every reply in this conversation must show the LIMIT in your own words inside the first two sentences, even when you are only reacting to what they said or answering a side question. Write it as part of a normal sentence in your own voice; never copy the block labels (no \"LIMIT:\", \"CURRENT:\" or \"DEADLINE:\"). Then answer. Your answer must work inside every LIMIT above. If you are about to reason from a different number, stop and use the LIMIT instead. If the answer would be the same without the LIMIT, check again: it is probably not answering the question they asked.",
  );
  return lines.join("\n");
}
