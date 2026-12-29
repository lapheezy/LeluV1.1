/**
 * H1.36 — LÉLU'S OWN DESIGN PASS.
 *
 * She is given the reference traits and the numbers she may set, and is
 * asked for her expansion as data: the design language she reads, the
 * traits she keeps, the engineering she adds, the parameters she chooses
 * and the render direction that follows. Every attempt to reach a
 * provider is written down, answered or not.
 *
 * Run: ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-36/design.ts
 */

import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import AIService from "../../src/core/AIService";
import { buildSpec, rangesFor, targetsFor, type FlagshipId, type FlagshipParams } from "../../src/core/projects/flagship/Spec";
import { flagshipDrawings } from "../../src/core/projects/flagship/Drawings";

const ROOT = "docs/missions/h1-36/evidence";

interface ProjectBrief {
  id: FlagshipId;
  reference: string;
  traits: string[];
  investigate: string[];
  deliverables: string[];
}

const PROJECTS: ProjectBrief[] = [
  {
    id: "eeg-pendant",
    reference:
      "A copper teardrop pendant: sculptural copper enclosure, dark glossy central display, blue illuminated geometric LÉLU symbol, EEG sensor positioning, side-mounted sensor elements, microcontroller inside, copper chain and a precision bail, premium metal finish.",
    traits: [
      "teardrop copper enclosure, polished then hand-planished",
      "dark glossy round display recessed in the front face",
      "blue illuminated geometric LÉLU mark on the display",
      "dry EEG contacts on the inner face, near the skin",
      "one bail and a fine copper chain",
    ],
    investigate: [
      "exterior enclosure architecture",
      "internal electronics arrangement",
      "EEG sensor placement and contact design",
      "microcontroller and power architecture",
      "display and illumination",
      "charging and connectivity",
      "ergonomics, weight and wearability",
      "modular construction and serviceability",
      "copper finishes and alternative materials",
      "manufacturing and assembly",
    ],
    deliverables: [
      "premium photorealistic hero render",
      "front, rear, side and three-quarter views",
      "macro close-up of the EEG sensor pads",
      "microcontroller and internal component breakdown",
      "chain, bail and enclosure detail",
      "exploded assembly",
      "technical presentation board",
      "worn on the body",
    ],
  },
  {
    id: "slime-vest",
    reference:
      "A translucent green slime-gel vest: organic gel shell, flexible web-like construction with flowing openings and channels, biofeedback nodes, a removable central core node, adjustable side closures, embedded electronics, LED state indicators and distinct emotional-state colour concepts.",
    traits: [
      "translucent green gel, wet-looking, light passes through it",
      "web of strands around flowing openings",
      "removable core node at the sternum",
      "biofeedback nodes across the chest and back",
      "two adjustable closures on each side",
    ],
    investigate: [
      "material composition and realistic alternatives",
      "flexible structural geometry",
      "gel durability and construction",
      "node placement and modular attachment",
      "electronics and controller integration",
      "haptic feedback",
      "LED lighting and state indication",
      "power and charging",
      "ventilation, comfort and movement",
      "secure fastening and adjustable fit",
      "cleaning, maintenance and replacement",
      "manufacturing and assembly",
    ],
    deliverables: [
      "photorealistic front hero render on a model",
      "full rear view",
      "side and three-quarter views",
      "material and surface texture close-ups",
      "core node dock",
      "individual biofeedback nodes",
      "side fastening mechanism",
      "internal structure and electronics breakdown",
      "slime-flow geometry visualisation",
      "six state presentations",
      "technical presentation board",
    ],
  },
];

function paramTable(id: FlagshipId): string {
  const ranges = rangesFor(id);
  return targetsFor(id)
    .map((target) => `- ${target.key} (${target.unit}), now ${buildSpec(id, {}).params[target.key]}, allowed ${ranges[target.key]?.join(" to ")}: ${target.effect}`)
    .join("\n");
}

async function ask(brief: ProjectBrief): Promise<{
  attempts: Array<Record<string, unknown>>;
  intent: Record<string, unknown> | null;
}> {
  const attempts: Array<Record<string, unknown>> = [];
  const system =
    "You are LÉLU, a product designer working on your own flagship product. You answer with one JSON object and nothing else. " +
    "You do not claim physiological or medical capability. You choose numbers that respect the allowed ranges.";
  const prompt = [
    `Product: ${brief.id === "eeg-pendant" ? "LÉLU EEG Sensor Pendant" : "LÉLU Slime Vest"}.`,
    `Reference traits: ${brief.reference}`,
    "",
    "Expand this into a developed product. Decide the engineering yourself.",
    "Investigate, and state your decisions for:",
    ...brief.investigate.map((item) => `- ${item}`),
    "",
    "Set these parameters. Choose values that make the product buildable:",
    paramTable(brief.id),
    "",
    "Answer with one JSON object, exactly these keys:",
    `{
  "designLanguage": "one paragraph: what the piece is, in material and form",
  "signatureTraits": ["the reference traits you keep, restated as construction"],
  "expansion": ["what you add, as engineering decisions, 6 to 10 items"],
  "missingDetails": ["what the reference does not settle, 4 to 8 items"],
  "parameters": { ${targetsFor(brief.id).map((target) => `"${target.key}": number`).join(", ")} },
  "riskNotes": ["honest limits of the concept, 3 to 6 items"],
  "renderDirection": ["camera, light and material instructions for the renders, 4 to 8 items"],
  "boardHeadline": "one line for the presentation board",
  "boardSubline": "one line under it"
}`,
    "No markdown. No reasoning. First character {, last character }.",
  ].join("\n");

  for (let round = 0; round < 3; round += 1) {
    const started = Date.now();
    try {
      const reply = await AIService.getInstance().reason(prompt, {
        system,
        maxTokens: 2_600,
        temperature: 0.4,
        operation: `h1-36-design:${brief.id}`,
        signal: AbortSignal.timeout(150_000),
      });
      const text = String(reply.text ?? "");
      attempts.push({
        round,
        provider: reply.provider,
        model: reply.model,
        latencyMs: Math.round(reply.processingTime || Date.now() - started),
        finish: reply.finishReason ?? null,
        chars: text.length,
        text: text.slice(0, 6_000),
      });
      const parsed = lastObject(text);
      if (parsed) return { attempts, intent: parsed };
    } catch (error) {
      attempts.push({ round, error: error instanceof Error ? error.message : String(error), latencyMs: Date.now() - started });
    }
    await new Promise((resolve) => setTimeout(resolve, 4_000));
  }
  return { attempts, intent: null };
}

function lastObject(text: string): Record<string, unknown> | null {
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
          const parsed = JSON.parse(text.slice(start, index + 1)) as Record<string, unknown>;
          if (parsed.parameters && typeof parsed.parameters === "object") found = parsed;
        } catch {
          /* keep looking */
        }
        start = -1;
      }
    }
  }
  return found;
}

const accepted: Record<string, unknown> = {};

for (const brief of PROJECTS) {
  const folder = join(ROOT, brief.id);
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(join(folder, "svg"), { recursive: true });

  const { attempts, intent } = await ask(brief);
  writeFileSync(join(folder, "intent-attempts.json"), JSON.stringify({ project: brief.id, attempts }, null, 2));

  const params: FlagshipParams = {};
  const decisions: Array<Record<string, unknown>> = [];
  const ranges = rangesFor(brief.id);
  const raw = (intent?.parameters ?? {}) as Record<string, unknown>;
  for (const target of targetsFor(brief.id)) {
    const asked = Number(raw[target.key]);
    const range = ranges[target.key]!;
    if (!Number.isFinite(asked)) {
      decisions.push({ key: target.key, asked: raw[target.key] ?? null, accepted: null, note: "not named by the model" });
      continue;
    }
    const clamped = Math.min(range[1], Math.max(range[0], asked));
    params[target.key] = clamped;
    decisions.push({ key: target.key, asked, accepted: clamped, clamped: clamped !== asked });
  }
  const ignored = Object.keys(raw).filter((key) => !targetsFor(brief.id).some((target) => target.key === key));

  const spec = buildSpec(brief.id, params, {
    version: 2,
    reason: typeof intent?.designLanguage === "string" ? intent.designLanguage.slice(0, 200) : "no model answer: workshop defaults",
    interpretedBy: intent ? "model" : "reading",
  });

  const record = {
    project: brief.id,
    interpretedBy: intent ? "model" : "reading",
    attempts: attempts.map((attempt) => ({ round: attempt.round, provider: attempt.provider, model: attempt.model, latencyMs: attempt.latencyMs, error: attempt.error ?? null, chars: attempt.chars ?? null })),
    modelAnswer: intent ?? null,
    parameters: decisions,
    ignoredKeys: ignored,
    spec,
  };
  writeFileSync(join(folder, "spec.json"), JSON.stringify(record, null, 2));
  for (const drawing of flagshipDrawings(spec)) {
    writeFileSync(join(folder, "svg", `${brief.id}-${drawing.configuration}.svg`), drawing.svg);
  }
  accepted[brief.id] = { interpretedBy: record.interpretedBy, hash: spec.hash, version: spec.version, failures: spec.checks.filter((check) => check.status === "fail").map((check) => check.id) };
  console.log(JSON.stringify({ project: brief.id, interpretedBy: record.interpretedBy, hash: spec.hash, attempts: record.attempts, parameters: decisions.length }));
}

mkdirSync(ROOT, { recursive: true });
writeFileSync(join(ROOT, "design-pass.json"), JSON.stringify(accepted, null, 2));
