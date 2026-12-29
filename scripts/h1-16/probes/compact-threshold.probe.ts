/**
 * PROBE — what does the real compact-width comparison produce?
 *
 * Reads the operator and threshold FROM THE FILE, then evaluates that
 * comparison for three widths. Nothing here restates the answer: if the line
 * changes, the probe measures the new line.
 *
 * Prints one JSON line: {"operator": "<", "threshold": 700, "widths": [...], "results": [...]}
 */

import { readFileSync } from "node:fs";

const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const WIDTHS = [699, 700, 701];

const source = readFileSync(TARGET, "utf8");
const match = /const compact = size\.w\s*(<=|>=|<|>)\s*(\d+);/.exec(source);
if (!match) {
  console.log(JSON.stringify({ error: "the compact comparison was not found in the file" }));
} else {
  const operator = match[1];
  const threshold = Number(match[2]);
  const expression = `w ${operator ?? "?"} ${threshold}`;
  const evaluate = new Function("w", `return ${expression};`) as (w: number) => boolean;
  const results = WIDTHS.map((width) => evaluate(width));
  console.log(JSON.stringify({ source: TARGET, operator: operator ?? "?", threshold, widths: WIDTHS, results }));
}
