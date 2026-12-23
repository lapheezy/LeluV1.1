/**
 * H1.37 — LÉLU READS THE REFERENCE AND REVIEWS HER OWN DIRECTIONS.
 *
 * Two provider passes per product, both recorded whether they answer or not:
 *
 *   reading    what she takes the reference to be, facet by facet, the counts
 *              she would trust, and what she cannot know without the original
 *   review     her judgement on the engine-computed directions: which she would
 *              build, which she would refuse, and why
 *
 * The numbers in the directions are computed by the engine, not by this
 * script. The model's job here is judgement, and its answer is kept verbatim
 * so a reader can check that the judgement is hers.
 *
 * Run: ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-37/reading.ts
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import AIService from "../../src/core/AIService";
import { baseSpecFor, developmentPackage } from "../../src/core/projects/flagship/Development";
import { directionLine } from "../../src/core/projects/flagship/Directions";
import type { FlagshipId } from "../../src/core/projects/flagship/Spec";

const ROOT = "docs/missions/h1-37/evidence";

interface Attempt {
  round: number;
  provider?: string;
  model?: string;
  latencyMs: number;
  chars?: number;
  error?: string;
  text?: string;
}

function parseObject(text: string): Record<string, unknown> | null {
  let start = -1;
  let depth = 0;
  let found: Record<string, unknown> | null = null;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === "{") {
      if (depth === 0) start = index;
      depth += 1;
    } else if (char === "}") {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        try {
          found = JSON.parse(text.slice(start, index + 1)) as Record<string, unknown>;
        } catch {
          /* keep scanning */
        }
        start = -1;
      }
    }
  }
  return found;
}

async function ask(
  system: string,
  prompt: string,
  operation: string,
  maxTokens: number,
): Promise<{ attempts: Attempt[]; answer: Record<string, unknown> | null }> {
  const attempts: Attempt[] = [];
  for (let round = 0; round < 2; round += 1) {
    const started = Date.now();
    try {
      const reply = await AIService.getInstance().reason(prompt, {
        system,
        maxTokens,
        temperature: 0.3,
        operation,
        signal: AbortSignal.timeout(150_000),
      });
      const text = String(reply.text ?? "");
      attempts.push({
        round,
        provider: reply.provider,
        model: reply.model,
        latencyMs: Math.round(reply.processingTime || Date.now() - started),
        chars: text.length,
        text: text.slice(0, 8_000),
      });
      const parsed = parseObject(text);
      if (parsed) return { attempts, answer: parsed };
    } catch (error) {
      attempts.push({ round, latencyMs: Date.now() - started, error: error instanceof Error ? error.message : String(error) });
    }
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }
  return { attempts, answer: null };
}

const readingSystem =
  "You are LÉLU, a product designer reading a reference before you design anything. You answer with one JSON object and nothing else. " +
  "You never claim to have seen an image you have not seen, and you never present an assumption as a measurement.";

function readingPrompt(id: FlagshipId): string {
  const spec = baseSpecFor(id);
  const pkg = developmentPackage(spec);
  const reference = pkg.reference;
  return [
    `Product: ${spec.title}.`,
    `The reference material you actually hold: ${reference.inputs.map((input) => `${input.name} (${input.kind}): ${input.received}`).join(" | ")}.`,
    `No original photograph is present. You must not pretend otherwise.`,
    "",
    "What the words say, facet by facet:",
    ...reference.observations.map((entry) => `- [${entry.facet}/${entry.view}] ${entry.statement} (basis ${entry.basis})`),
    "",
    "Counts the design currently uses:",
    ...reference.counts.map((entry) => `- ${entry.name}: ${entry.count} (${entry.basis})`),
    "",
    "Your reading of the numbers you set:",
    ...spec.quantities.map((entry) => `- ${entry.label}: ${entry.value} ${entry.unit} (${entry.basis}; ${entry.formula})`),
    "",
    "Answer with one JSON object, exactly these keys:",
    `{
  "interpretation": "one paragraph: what you take this object to be, and from what evidence",
  "signatureTraits": ["the traits you must not lose", 3 to 6],
  "facetNotes": [{"facet": "geometry|proportion|material|colour|texture|construction|placement|function", "note": "what you can and cannot read in this facet"}],
  "countConfidence": [{"name": "component name", "count": number, "confidence": "stated|assumed|unknown", "why": "one line"}],
  "uncertainties": ["what the missing original stops you from knowing", 4 to 7],
  "nextObservation": ["the photographs you would ask the owner for, most useful first", 3 to 5]
}`,
    "No markdown. No reasoning. First character {, last character }.",
  ].join("\n");
}

function reviewPrompt(id: FlagshipId): string {
  const spec = baseSpecFor(id);
  const pkg = developmentPackage(spec);
  return [
    `Product: ${spec.title}, specification v${spec.version} (${spec.hash}).`,
    `Mass ${pkg.engineering.mass.sumG} g; feasibility ${pkg.engineering.feasibility.verdict}.`,
    pkg.engineering.feasibility.blockers.length ? `Blockers: ${pkg.engineering.feasibility.blockers.join(" ")}` : "No blocker stands.",
    "",
    "Directions, with numbers computed from the specification:",
    ...pkg.directions.map(
      (direction) =>
        `- ${direction.id} (${direction.name}, ${direction.verdict}): ${direction.thesis} ${directionLine(direction)} Trade-offs: ${direction.tradeoffs.join("; ")}`,
    ),
    "",
    "Judge them as the designer who has to defend the choice.",
    "Answer with one JSON object, exactly these keys:",
    `{
  "ranking": [{"id": "direction id", "rank": 1, "verdict": "build|test|refuse", "reason": "one or two sentences, in your voice"}],
  "best": "the direction you would build first and why, in one paragraph",
  "refusals": [{"id": "direction id", "because": "what it gives up"}],
  "openQuestion": "the one question you cannot answer without a prototype",
  "defence": "three sentences defending the direction you chose, including its weakest point"
}`,
    "No markdown. No reasoning. First character {, last character }.",
  ].join("\n");
}

mkdirSync(ROOT, { recursive: true });

for (const id of ["eeg-pendant", "slime-vest"] as const) {
  const spec = baseSpecFor(id);
  const pkg = developmentPackage(spec);

  const reading = await ask(readingSystem, readingPrompt(id), `h1-37-reading:${id}`, 2_400);
  writeFileSync(
    join(ROOT, `reference-reading-${id}.json`),
    JSON.stringify({ project: id, specHash: spec.hash, attempts: reading.attempts, answer: reading.answer }, null, 2),
  );

  const review = await ask(
    "You are LÉLU, defending a design decision to a demanding reviewer. You answer with one JSON object and nothing else.",
    reviewPrompt(id),
    `h1-37-review:${id}`,
    2_200,
  );
  writeFileSync(
    join(ROOT, `directions-review-${id}.json`),
    JSON.stringify({ project: id, specHash: spec.hash, attempts: review.attempts, answer: review.answer }, null, 2),
  );

  /* The computed package, so the numbers in the record can be re-derived. */
  writeFileSync(
    join(ROOT, `package-${id}.json`),
    JSON.stringify(
      {
        project: id,
        spec: { hash: spec.hash, version: spec.version, params: spec.params, checks: spec.checks, quantities: spec.quantities },
        reference: pkg.reference,
        comparison: pkg.comparison,
        engineering: pkg.engineering,
        directions: pkg.directions,
        drawings: pkg.drawings.map((drawing) => ({ view: drawing.devView, label: drawing.viewLabel, hash: drawing.hash, note: drawing.note, reconstruction: drawing.reconstruction })),
        acceptance: pkg.acceptance,
        tally: pkg.tally,
      },
      null,
      2,
    ),
  );

  console.log(
    JSON.stringify({
      project: id,
      reading: reading.attempts.map((attempt) => ({ provider: attempt.provider, model: attempt.model, latencyMs: attempt.latencyMs, answer: Boolean(reading.answer), error: attempt.error ?? null })),
      review: review.attempts.map((attempt) => ({ provider: attempt.provider, model: attempt.model, latencyMs: attempt.latencyMs, answer: Boolean(review.answer), error: attempt.error ?? null })),
      tally: pkg.tally,
    }),
  );
}
