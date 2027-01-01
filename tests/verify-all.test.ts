import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// @ts-expect-error — a plain script with no type declarations
import { LIVE, PHASES, scripts } from "../scripts/verify-all.mjs";

test("every exception in the verify runner names a real script and says why", () => {
  const all: string[] = scripts();
  assert.ok(all.length >= 50, `${all.length} scripts found`);
  for (const name of [...Object.keys(LIVE), ...Object.keys(PHASES)]) assert.ok(all.includes(name), `${name} exists`);
  for (const [name, entry] of Object.entries(LIVE as Record<string, { needs: string; enable: string }>)) {
    assert.ok(entry.needs.length > 5 && /^LELU_VERIFY_/.test(entry.enable), name);
  }
});

test("the set of checks GitHub does not run only changes on purpose", () => {
  assert.deepEqual(Object.keys(LIVE), ["agentic", "github-bridge", "interface", "kimi-fireworks", "provider-credentials", "usage-supabase"]);
  assert.match(readFileSync(".github/workflows/ci.yml", "utf8"), /node scripts\/verify-all\.mjs/);
});
