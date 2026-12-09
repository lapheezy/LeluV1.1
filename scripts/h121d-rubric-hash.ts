/**
 * ==========================================================
 * LÉLU — H1.21D RUBRIC HASH
 *
 * The pre-registration hash, in one place so the runner and the
 * tests cannot disagree about what was registered. It covers
 * every check, term, group, pattern, weight and critical flag.
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { CONVERSATION_SCENARIOS, CONVERSATION_SCRIPTS } from "../src/core/identity/voice/ConversationRubric";

export function rubricHash(): string {
  return createHash("sha256")
    .update(
      JSON.stringify({
        scenarios: CONVERSATION_SCENARIOS.map((scenario) => ({
          id: scenario.id,
          category: scenario.category,
          prompt: scenario.prompt,
          checks: scenario.checks.map((check) => ({
            id: check.id,
            dimension: check.dimension,
            kind: check.kind,
            terms: check.terms ?? [],
            groups: check.groups ?? [],
            pattern: check.pattern ?? null,
            max: check.max ?? null,
            critical: check.critical === true,
            weight: check.weight,
          })),
        })),
        scripts: CONVERSATION_SCRIPTS.map((script) => ({
          id: script.id,
          category: script.category,
          turns: script.turns.map((turn) => ({
            user: turn.user,
            checks: turn.checks.map((check) => ({
              id: check.id,
              dimension: check.dimension,
              kind: check.kind,
              terms: check.terms ?? [],
              groups: check.groups ?? [],
              pattern: check.pattern ?? null,
              max: check.max ?? null,
              critical: check.critical === true,
              weight: check.weight,
            })),
          })),
        })),
      }),
    )
    .digest("hex");
}
