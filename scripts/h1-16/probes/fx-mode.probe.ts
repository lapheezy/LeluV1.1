/**
 * PROBE — what does the real fx-mode fallback produce?
 *
 * Extracts the expression assigned to `fxMode` from the file and evaluates it
 * for three inputs: nothing measured, a light measurement, and an explicit
 * choice that must not be overridden.
 *
 * Prints one JSON line: {"results": ["full", "light", "light"]}
 */

import { readFileSync } from "node:fs";

const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const INPUTS = [
  { fx: "auto", measuredFx: null },
  { fx: "auto", measuredFx: { mode: "light" } },
  { fx: "light", measuredFx: { mode: "light" } },
];

const source = readFileSync(TARGET, "utf8");
const start = source.indexOf("const fxMode = ");
if (start < 0) {
  console.log(JSON.stringify({ error: "fxMode assignment not found" }));
} else {
  const end = source.indexOf(";", start);
  const expression = source.slice(start + "const fxMode = ".length, end);
  const evaluate = new Function("fx", "measuredFx", `return (${expression});`) as (fx: string, measuredFx: unknown) => unknown;
  const results = INPUTS.map((input) => evaluate(input.fx, input.measuredFx));
  console.log(JSON.stringify({ source: TARGET, expression, inputs: INPUTS, results }));
}
