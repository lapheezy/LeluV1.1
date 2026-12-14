/**
 * The probe's real numbers go into the day ledger, through the same functions
 * the app uses, so the choice the app makes is made from measurements.
 */
import { readFileSync, writeFileSync } from "node:fs";

import { applyLaneUse, chooseLane, renderLaneNote, type LaneDay } from "../src/core/engineering/LaneLedger";

const path = ".lelu-runtime/self-engineering/lanes/2026-12-14.json";
const day: LaneDay = JSON.parse(readFileSync(path, "utf8"));
const probe = JSON.parse(readFileSync("logs/part15-probe.json", "utf8")) as Array<{
  model: string;
  key: string;
  status: number;
  ms?: number;
  detail: string;
  usage?: { total_tokens?: number } | null;
}>;

let next = day;
for (const row of probe) {
  next = applyLaneUse(next, {
    provider: "Groq",
    model: row.model,
    day: "2026-12-14",
    at: new Date().toISOString(),
    ok: row.status === 200,
    maxTokens: 4,
    tokens: row.usage?.total_tokens ?? null,
    detail:
      row.status === 200
        ? `probe (4 tokens, ${row.key}): answered in ${row.ms}ms`
        : `probe (${row.key}): HTTP ${row.status} ${row.detail}`,
  });
}

writeFileSync(path, `${JSON.stringify(next, null, 1)}\n`);
writeFileSync(".lelu-runtime/self-engineering/lanes/2026-12-14.md", renderLaneNote(next));
console.log(JSON.stringify(chooseLane(next, undefined, Date.now()), null, 1));
