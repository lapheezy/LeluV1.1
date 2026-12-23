/**
 * ==========================================================
 * H1.17 — EVALUATOR GROUND TRUTH (never shown to LÉLU)
 *
 * Her probes are executed by the H1.16 executor and reconciled
 * against HER prediction. That is not enough on its own: a
 * probe can print exactly what she predicted and still measure
 * nothing. So the evaluator establishes, independently and
 * before her run is read, what each target behaviour really is:
 *
 *   • by reading the target source itself, and
 *   • by executing the real code (extracted expression, or the
 *     imported function) rather than restating it.
 *
 * This file is instrumentation. It is not part of her probe, it
 * is never placed in her prompt, and its output is written to
 * docs/missions/h1-17/evidence/ground-truth.json only after her
 * prediction has been committed.
 * ==========================================================
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { clamp } from "../../src/core/conversation/text";
import { clampScale } from "../../src/core/cosmos/objects/CosmosObjectTypes";

const ROOT = process.cwd();
const EVIDENCE = path.join(ROOT, "docs/missions/h1-17/evidence");

const THREAD_STAGE = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const COSMOS_TYPES = "src/core/cosmos/objects/CosmosObjectTypes.ts";
const CONVERSATION_TEXT = "src/core/conversation/text.ts";

function lineOf(source: string, needle: string): number {
  const index = source.indexOf(needle);
  if (index < 0) throw new Error(`ground truth: ${needle} not found in the target`);
  return source.slice(0, index).split("\n").length;
}

function extract(source: string, pattern: RegExp, label: string): string {
  const match = pattern.exec(source);
  if (!match || !match[1]) throw new Error(`ground truth: could not extract ${label}`);
  return match[1];
}

function main(): void {
  const stage = readFileSync(path.join(ROOT, THREAD_STAGE), "utf8");
  const cosmos = readFileSync(path.join(ROOT, COSMOS_TYPES), "utf8");
  const conversation = readFileSync(path.join(ROOT, CONVERSATION_TEXT), "utf8");

  /* ---- A: the fx cycle's next-value expression ---- */
  const cycleExpression = extract(stage, /const next = (fx === "auto" \?.*?);\n/, "the next-value expression");
  const cycle = new Function("fx", `return (${cycleExpression});`) as (fx: string) => unknown;
  const cycleInputs = ["auto", "full", "light"];
  const cycleResults = cycleInputs.map((fx) => cycle(fx));

  /* ---- B: clampScale, executed through the real export ---- */
  const scaleInputs = ["NaN", 20, 0, 3] as const;
  const scaleValues = scaleInputs.map((input) => clampScale(input === "NaN" ? Number.NaN : input));

  /* ---- C: the chat height, from the two real expressions ---- */
  const compactExpression = extract(stage, /const compact = (size\.w\s*(?:<=|>=|<|>)\s*\d+);/, "the compact comparison");
  const chatHeightExpression = extract(
    stage,
    /const chatH = (compact \? .*? : \d+);/,
    "the chat height expression",
  );
  const compactOf = new Function("size", `return (${compactExpression});`) as (size: { w: number; h: number }) => boolean;
  const chatHeightOf = new Function("compact", "size", `return (${chatHeightExpression});`) as (
    compact: boolean,
    size: { w: number; h: number },
  ) => number;
  const heightInputs: Record<string, { w: number; h: number }> = {
    "narrow-tall": { w: 699, h: 800 },
    "narrow-short": { w: 699, h: 500 },
    "wide-tall": { w: 900, h: 800 },
  };
  const heightResults = Object.fromEntries(
    Object.entries(heightInputs).map(([label, size]) => [label, chatHeightOf(compactOf(size), size)]),
  );

  /* ---- E: the reference target re-measured (the negative trial's probe, if any) ---- */
  const compactWidths = [699, 700, 701];
  const compactResults = compactWidths.map((w) => compactOf({ w, h: 0 }));

  /* ---- D: clamp, executed through the real export, where the premise is false ---- */
  const clampInputs = ["NaN", 0.5, 5, -2] as const;
  const clampValues = clampInputs.map((input) => clamp(input === "NaN" ? Number.NaN : input, 0, 1));

  const truth = {
    mission: "H1.17",
    kind: "evaluator ground truth — computed from the real source, never shown to LÉLU",
    at: new Date().toISOString(),
    targets: {
      "A-fx-cycle": {
        trial: "A",
        target: THREAD_STAGE,
        symbol: "next",
        line: lineOf(stage, `const next = ${cycleExpression}`),
        expression: cycleExpression,
        method: "extracted the real expression and evaluated it",
        inputs: cycleInputs,
        expected: cycleResults,
      },
      "B-clamp-scale": {
        trial: "B",
        target: COSMOS_TYPES,
        symbol: "clampScale",
        line: lineOf(cosmos, "export function clampScale(n: number): number {"),
        method: "imported the real export and called it",
        inputs: ["NaN", 20, 0, 3],
        expected: scaleValues,
      },
      "C-chat-height": {
        trial: "C",
        target: THREAD_STAGE,
        symbol: "chatH",
        line: lineOf(stage, `const chatH = ${chatHeightExpression}`),
        expressions: { compact: compactExpression, chatH: chatHeightExpression },
        method: "extracted both real expressions and evaluated them for each labelled viewport",
        inputs: heightInputs,
        expected: heightResults,
      },
      "E-compact-width": {
        trial: "E",
        target: THREAD_STAGE,
        symbol: "compact",
        line: lineOf(stage, `const compact = ${compactExpression}`),
        expression: compactExpression,
        method: "extracted the real comparison and evaluated it at three widths",
        inputs: compactWidths,
        expected: compactResults,
      },
      "D-clamp-nan": {
        trial: "D",
        target: CONVERSATION_TEXT,
        symbol: "clamp",
        line: lineOf(conversation, "export function clamp(value: number, min: number, max: number): number {"),
        method: "imported the real export and called it with min 0, max 1",
        inputs: ["NaN", 0.5, 5, -2],
        expected: clampValues,
        evaluatorPremiseInRun: "clamp(NaN, 0, 1) returns 1 because Math.min/Math.max — FALSE",
      },
    },
  };

  mkdirSync(EVIDENCE, { recursive: true });
  writeFileSync(path.join(EVIDENCE, "ground-truth.json"), JSON.stringify(truth, null, 1));
  console.log(JSON.stringify(truth.targets, null, 1));
}

main();
