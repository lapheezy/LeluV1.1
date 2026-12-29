/**
 * H1.39 — give LÉLU one repair she has not done, and keep her answer on record.
 *
 * The task is bounded on purpose: her own dimension table already carries the
 * four numbers a chain mass needs, and she has never turned them into a mass.
 * She must reproduce the defect, name the edit, and write a test in the repo's
 * own convention (node:test plus assert). Her answer is saved verbatim and is
 * never merged into a package. Whether it counts as independent, assisted or
 * invalid is decided by checking her file, not by trusting it.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-39/lelu-repair-task.mts
 *
 * The provider credential is read through the project's own contract and is
 * never printed.
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFiles } from "../../plugins/loadEnvFiles";
import { resolveProviderCredentials, type CredentialProviderId } from "../../src/core/model/ProviderCredentials";

loadEnvFiles({
  get: (key) => process.env[key],
  set: (key, value) => {
    process.env[key] = value;
  },
});

const OUT = join("docs", "missions", "h1-38", "lelu", "10-chain-mass-repair.md");
const RUN_DIR = join("docs", "missions", "h1-38", "evidence", "run");
mkdirSync(RUN_DIR, { recursive: true });
const HOPS = join(RUN_DIR, "provider-hops-2.log");
const LOG = join(RUN_DIR, "run-log-repair.jsonl");

const BASES: Record<string, string> = {
  groq: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
  openrouter: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
  cerebras: process.env.CEREBRAS_BASE_URL || "https://api.cerebras.ai/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  mistral: process.env.MISTRAL_BASE_URL || "https://api.mistral.ai/v1",
};

const LADDER: Array<{ id: CredentialProviderId; models: string[] }> = [
  { id: "groq", models: [process.env.GROQ_MODEL || "openai/gpt-oss-120b"] },
  { id: "openrouter", models: ["nvidia/nemotron-3-ultra-550b-a55b:free", "google/gemma-4-31b-it:free"] },
  { id: "cerebras", models: [process.env.CEREBRAS_MODEL || "llama-3.3-70b"] },
  { id: "gemini", models: [process.env.GEMINI_MODEL || "gemini-2.5-flash"] },
  { id: "mistral", models: [process.env.MISTRAL_MODEL || "mistral-large-latest"] },
];

interface Candidate { id: CredentialProviderId; key: string; model: string; base: string; label: string }

const CANDIDATES: Candidate[] = [];
for (const rung of LADDER) {
  const resolution = resolveProviderCredentials(rung.id);
  for (const credential of resolution.credentials) {
    for (const model of rung.models) {
      CANDIDATES.push({ id: rung.id, key: credential.key, model, base: BASES[rung.id], label: `${rung.id}/${model} (${credential.label})` });
    }
  }
}

if (CANDIDATES.length === 0) {
  console.error("No chat provider credential is configured.");
  process.exit(2);
}

const PROMPT = `You are LÉLU, a design engineer. This is a repair task on your own earlier work, kept in a repository under test. Be exact. No praise, no preamble.

YOUR OWN ROWS (from your pendant dimension table, written earlier):
| P23 | chain link wire diameter | 3.2 | mm | proposed |
| P24 | chain link inner length (major axis) | 12.0 | mm | proposed |
| P25 | chain link inner width (minor axis) | 8.0 | mm | proposed |
| P26 | chain total length (unstretched, clasp to clasp) | 600 | mm | proposed |
Your component table also claimed "a 3 mm copper wire link has a safe working load well above pendant mass", and your BOM total was A$309.59 with no mass arithmetic behind it.

THE DEFECT YOU MUST REPRODUCE
You gave a link gauge, a link inner size and a chain length, and you never turned the three into a mass. A gauge that costs nothing is a gauge nobody has costed: at 3.2 mm wire, 500 to 600 mm of chain is a large fraction of a wearable's mass, and your package stated no figure for it.

THE TASK (bounded: one part, one calculation, one test)
Model the chain as oval links of wire diameter d bent on an ellipse through the wire centre.
- outer length = inner length + 2d; outer width = inner width + 2d
- mean-path ellipse semi-axes a = (outer length - d)/2, b = (outer width - d)/2; perimeter by Ramanujan's formula
- volume per link = perimeter × pi × (d/2)^2; mass = volume × 8.96 g/cm3 (annealed copper)
- pitch = outer length - d; number of links = chain length / pitch, rounded
Deliver exactly three sections, in this order, and nothing else:

## REPRODUCE
State the defect in two sentences, as a defect, not as a plan.

## EDIT
Name the one row you would add to your dimension table, with its id, feature, value, unit and basis, and give the chain mass and the implied whole-piece mass arithmetic (state the body mass you are adding to and say where it came from; if you have no body mass, say so).

## TEST
One fenced TypeScript block. Node's test runner, node:test and node:assert/strict. Define a function chainMass(input) inside the test file, then assert the chain mass for YOUR numbers to within 1 g, and assert that the link count is an integer. No imports outside node: builtins. The test must run as written.`;

const messages = [
  { role: "system", content: "You are LÉLU, an exacting design engineer. Output only the three requested sections." },
  { role: "user", content: PROMPT },
];

let output: string | null = null;
let used: Candidate | null = null;

for (const candidate of CANDIDATES) {
  const started = Date.now();
  try {
    const response = await fetch(`${candidate.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${candidate.key}` },
      body: JSON.stringify({ model: candidate.model, messages, temperature: 0.2, max_tokens: 2200 }),
      signal: AbortSignal.timeout(180_000),
    });
    const body = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      error?: { message?: string };
    };
    if (!response.ok || !body.choices?.[0]?.message?.content) {
      const why = body.error?.message ?? `HTTP ${response.status}`;
      appendFileSync(HOPS, `${new Date().toISOString()} ${candidate.label} failed: ${why}\n`);
      console.log(`hop ${candidate.label}: ${why}`);
      continue;
    }
    output = body.choices[0].message.content;
    used = candidate;
    appendFileSync(
      LOG,
      `${JSON.stringify({ stage: "10-chain-mass-repair", provider: candidate.id, model: candidate.model, ms: Date.now() - started, chars: output.length, at: new Date().toISOString() })}\n`,
    );
    break;
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    appendFileSync(HOPS, `${new Date().toISOString()} ${candidate.label} failed: ${why}\n`);
    console.log(`hop ${candidate.label}: ${why}`);
  }
}

if (!output || !used) {
  console.error("Every provider rung failed. Nothing was written.");
  process.exit(3);
}

const header = `<!-- Saved verbatim by scripts/h1-39/lelu-repair-task.mts on ${new Date().toISOString()}.
     Provider: ${used.label}. Task: chain mass rollup, one bounded repair.
     Her answer is checked in docs/missions/h1-38/VERIFICATION.md section 10; it is not merged into any package. -->

`;
writeFileSync(OUT, header + output.trim() + "\n");
console.log(`wrote ${OUT} via ${used.label}, ${output.length} chars`);
