/**
 * ==========================================================
 * LÉLU — THE LESSON STORE (H1.33, PART 36)
 *
 * A lesson is what she carries from one test-writing task to the next: a fixed
 * skeleton, five short steps, and one rejected and one accepted worked case.
 * It is injected into the ask as text, so it must stay short enough that the
 * injection is never cut — `lessonText()` is measured and a lesson over the
 * ceiling is refused instead of silently truncated.
 *
 * WHY THE CEILING
 * ---------------
 * The lesson is prepended to every trial prompt. A prompt that is cut loses
 * its last steps, and a trial that ran on half a lesson is not a measurement
 * of the lesson. `MAX_LESSON_CHARS` is the ceiling this store enforces, and
 * every trial prints the exact text it was given.
 *
 * LESSON-09 is the lesson this mission measured. It was written from the
 * first test-writing task (task 10) and is not edited inside a measurement
 * part: a lesson that changes between arms is not the same lesson.
 * ==========================================================
 */

export interface Lesson {
  /** Stable id, e.g. "lesson-09". */
  id: string;
  title: string;
  /** The fixed skeleton, printed first, exactly as the model should start. */
  skeleton: string;
  /** The steps, in order. Short enough to be read in one pass. */
  steps: string[];
  /** One worked case that was rejected, and why. */
  rejected: { code: string; why: string };
  /** One worked case that was accepted, and why. */
  accepted: { code: string; why: string };
}

/** The injection ceiling. A longer lesson is refused, never cut. */
export const MAX_LESSON_CHARS = 900;

/**
 * LESSON-09 — five steps for writing a test file from a brief.
 *
 * Measured 2026-12-15 on task 10 (the tool-markup task) and then on a fresh
 * task; the numbers are in the report, not in this file.
 */
export const LESSON_09: Lesson = {
  id: "lesson-09",
  title: "test file from a brief",
  skeleton: [
    'import test from "node:test";',
    'import assert from "node:assert/strict";',
    'import { <names> } from "<module>";',
    '// import type { <types> } from "<module>";',
  ].join("\n"),
  steps: [
    "Number every requirement sentence in the brief.",
    "One test block per numbered sentence.",
    "Copy every quoted string whole, character for character.",
    "Put type imports on an `import type` line.",
    "Read the brief last; fail on the broken copy, pass on the good copy.",
  ],
  rejected: {
    code: 'test("works", () => { assert.equal(parse("x"), "x"); });',
    why: "no number, no string, passes on both",
  },
  accepted: {
    code: [
      "// 1. A quoted string is returned whole.",
      'test("1. a quoted string is returned whole", () => {',
      '  assert.equal(parse(\'"a b"\'), "a b");',
      "});",
    ].join("\n"),
    why: "numbered, one block, string whole, red then green",
  },
};

/**
 * The lesson as it is injected: skeleton first, then steps, then the two cases.
 * `fill` puts the task's own module specifier and names into the skeleton, so
 * the model is never left to guess an import path that would fail on both
 * copies and make the red/green step meaningless.
 */
export function lessonText(
  lesson: Lesson = LESSON_09,
  fill?: { module?: string; names?: string; types?: string; importLine?: string },
): string {
  const skeleton = fill
    ? (fill.importLine
        ? lesson.skeleton.split("\n").map((line) => (line.includes("<names>") ? fill.importLine! : line))
        : lesson.skeleton
      )
        .join("\n")
        .replace(/<module>/g, fill.module ?? "<module>")
        .replace(/<names>/g, fill.names ?? "<names>")
        .replace(/<types>/g, fill.types ?? "<types>")
    : lesson.skeleton;
  const text = [
    `LESSON ${lesson.id} — ${lesson.title}`,
    "SKELETON:",
    skeleton,
    "STEPS",
    ...lesson.steps.map((step, index) => `${index + 1}. ${step}`),
    "REJECTED",
    lesson.rejected.code,
    `why: ${lesson.rejected.why}`,
    "ACCEPTED",
    lesson.accepted.code,
    `why: ${lesson.accepted.why}`,
  ].join("\n");
  if (text.length > MAX_LESSON_CHARS) {
    throw new Error(
      `The lesson is ${text.length} characters; the injection ceiling is ${MAX_LESSON_CHARS}. Shorten it instead of letting the prompt cut it.`,
    );
  }
  return text;
}
