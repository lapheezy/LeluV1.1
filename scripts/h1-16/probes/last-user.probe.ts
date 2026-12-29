/**
 * PROBE — what does the real reverse-find return for three message lists?
 *
 * Empty list, no user message, and two user messages: the prediction was that
 * the THIRD case returns the message object, and she answered "user".
 *
 * Prints one JSON line: {"results": [null, null, {"role":"user","text":"b"}]}
 */

import { readFileSync } from "node:fs";

const TARGET = "src/app/scene/genesis/chat/thread/ThreadStage.tsx";
const INPUTS = [
  { messages: [] },
  { messages: [{ role: "assistant" }] },
  { messages: [{ role: "user", text: "a" }, { role: "assistant" }, { role: "user", text: "b" }] },
];

const source = readFileSync(TARGET, "utf8");
const anchor = source.indexOf("const lastUser = ");
if (anchor < 0) {
  console.log(JSON.stringify({ error: "the lastUser expression was not found" }));
} else {
  const end = source.indexOf(";", anchor);
  const expression = source.slice(anchor + "const lastUser = ".length, end);
  const evaluate = new Function("messages", `return (${expression}) ?? null;`) as (messages: unknown[]) => unknown;
  const results = INPUTS.map((input) => evaluate(input.messages));
  console.log(JSON.stringify({ source: TARGET, expression, results }));
}
