/**
 * ==========================================================
 * LÉLU — DESIGN CONVERSATION
 *
 * H1.34 could draw, revise and keep a design. H1.35 connects the
 * conversation to those drawings: a sentence in the project's own chat
 * becomes a named quantity moved, a new drawing computed from it, and
 * an answer that says what moved and what it costs.
 *
 * Three things are deliberately separate:
 *
 *   reading      the words are parsed here, from their own terms, so the
 *                workshop still answers when no model is reachable;
 *   inference    a model is asked to return a structured intent, and its
 *                provider, model and latency are recorded with the turn;
 *   drawing      the intent changes the design the renderer reads, so the
 *                picture changes shape. A finish or a configuration is
 *                recorded as what it is — never as a geometry revision.
 *
 * The conversation belongs to the project: every turn is an item on it,
 * the drawings it produced carry the request that produced them, and the
 * accepted design record is never rewritten.
 * ==========================================================
 */

import ProjectStore, { type LeluProject } from "../ProjectStore";
import AIService from "../../AIService";
import type { DesignAttempt } from "./WorkshopTypes";
import { passKey, workshopState, workshopVisuals, type RecordedVisual } from "./Workshop";
import {
  renderDesign,
  renderRevision,
  revisionDesign,
  type DesignRender,
  type VisualRevision,
} from "./Visual";

/* --------------------------------- tags ---------------------------------- */

const USER = "Design chat · you · ";
const LELU = "Design chat · LÉLU · ";
const JUDGEMENT = "Judgement · ";
const DECISION = "Chat decision · ";

export const DESIGN_CHAT_PREFIX = "Design chat · ";
export const DESIGN_JUDGEMENT_PREFIX = JUDGEMENT;

/* -------------------------------- intent --------------------------------- */

export type IntentKind = "revise" | "variant" | "configuration" | "compare" | "critique" | "explain";

export interface DesignIntent {
  kind: IntentKind;
  /** The quantity a revision moves. */
  quantityId?: string;
  targetValue?: number;
  variant?: string;
  configuration?: string;
  /** One line in the design's own terms: what the sentence asks for. */
  summary: string;
  /** `model` when a provider returned it, `reading` when these words did. */
  source: "model" | "reading";
}

export interface Inference {
  provider: string;
  model: string;
  latencyMs: number;
  error?: string;
  /** The model's own words for this turn, kept with the reply as evidence. */
  text?: string;
}

export interface GeometryChange {
  id: string;
  label: string;
  unit: string;
  from: number;
  to: number;
}

export interface DesignTurnResult {
  ok: boolean;
  action: IntentKind | "none";
  reply: string;
  intent: DesignIntent | null;
  inference: Inference | null;
  renders: DesignRender[];
  changes: GeometryChange[];
  /** Drawings written to the project this turn. */
  recorded: number;
  /** Set when the answer could not be given; the caller keeps the draft. */
  failed?: boolean;
}

/* --------------------------- the numbers she has -------------------------- */

interface Target {
  id: string;
  label: string;
  unit: string;
  /** Value when the pass did not carry the quantity (the drawing's default). */
  fallback: number;
  /** How much "more" means for this quantity, in its own unit. */
  step: number;
  /** Which drawing makes the change visible. */
  view: VisualRevision["view"];
  /** What the change does to the garment or the piece. */
  effect: string;
}

const FASHION_TARGETS: Record<string, Target> = {
  capelet: {
    id: "q2-capelet-depth",
    label: "Capelet fall",
    unit: "mm",
    fallback: 290,
    step: 80,
    view: "side",
    effect: "the detachable layer falls further down the shell, so its edge separates from the coat's own line",
  },
  hem: {
    id: "q2-capelet-hem",
    label: "Capelet hem",
    unit: "mm",
    fallback: 1_100,
    step: 40,
    view: "front",
    effect: "the capelet's outer edge widens past the bust line, so it reads as a second silhouette",
  },
  armhole: {
    id: "q2-armhole-arc",
    label: "Armhole arc",
    unit: "mm",
    fallback: 231.8,
    step: 12,
    view: "front",
    effect: "the sleeve cap must match the new arc, which changes the cap's sagitta and its fabric",
  },
  ease: {
    id: "q2-bust-ease",
    label: "Bust ease (storm coat)",
    unit: "mm",
    fallback: 140,
    step: 20,
    view: "front",
    effect: "the shell and the gilet inside it both take the new ease",
  },
};

const JEWELRY_TARGETS: Record<string, Target> = {
  sculptural: {
    id: "q2-bezel-binds",
    label: "Bezel binds",
    unit: "binds",
    fallback: 4,
    step: 2,
    view: "detail",
    effect: "the wire crosses the stone more often, so the setting reads as a wrapped form instead of a rim",
  },
  stone: {
    id: "q2-stone-b",
    label: "Stone short axis",
    unit: "mm",
    fallback: 10,
    step: 2,
    view: "side",
    effect: "the stone stands further out of the bezel, and the collar has to carry more mass",
  },
  bail: {
    id: "q2-bail-bore",
    label: "Bail bore",
    unit: "mm",
    fallback: 3.6,
    step: 0.6,
    view: "top",
    effect: "the collar passes with more room, which changes the coil's mean diameter and its wire",
  },
};

/* ------------------------------- reading --------------------------------- */

function quantityValue(design: DesignAttempt, id: string): number | null {
  const found = design.quantities.find((entry) => entry.id === id);
  return found && Number.isFinite(found.value) ? found.value : null;
}

function magnitude(text: string): number {
  if (/\b(much|far|very|dramatic|bold|big|large|strong)\b/i.test(text)) return 2;
  if (/\b(slight|subtle|little|small|gentle|barely)\b/i.test(text)) return 0.75;
  return 1;
}

/**
 * Read the request from its own words. This is the workshop's own
 * understanding, not a model's: it names one quantity, one finish or one
 * configuration, or it says it cannot.
 */
export function readIntent(text: string, design: DesignAttempt): DesignIntent | null {
  const words = text.toLowerCase();

  if (/\b(compare|original|together|side by side|before and after|both versions)\b/.test(words)) {
    return { kind: "compare", summary: "show the original drawings beside the revised ones", source: "reading" };
  }
  if (/\b(what do you think|critique|judge|judgement|judgment|weak|wrong|improve|suggest|advice|opinion)\b/.test(words)) {
    return { kind: "critique", summary: "inspect the design and name its weakest part", source: "reading" };
  }

  if (design.domain === "jewelry") {
    if (/\boxidis|oxidiz|patina|dark\b/.test(words)) {
      return { kind: "variant", variant: "oxidised", summary: "finish the piece in oxidised copper", source: "reading" };
    }
    if (/\bbrass\b/.test(words)) {
      return { kind: "variant", variant: "brass", summary: "use a brass collar with the copper bezel", source: "reading" };
    }
    if (/\bpolish|bare copper|bright\b/.test(words)) {
      return { kind: "variant", variant: "copper", summary: "return the piece to polished copper", source: "reading" };
    }
    if (/\bround stone|round cut\b/.test(words)) {
      return { kind: "configuration", configuration: "round", summary: "cut the stone round", source: "reading" };
    }
    if (/\boval\b/.test(words)) {
      return { kind: "configuration", configuration: "oval", summary: "keep the oval cabochon", source: "reading" };
    }
    if (/\bsculptur|sculpt|wrap|bail|binds?\b/.test(words)) {
      const key = /\bbail|bore\b/.test(words) ? "bail" : "sculptural";
      return { kind: "revise", quantityId: JEWELRY_TARGETS[key]!.id, summary: JEWELRY_TARGETS[key]!.effect, source: "reading" };
    }
    if (/\bstone|larger|bigger|smaller|deeper\b/.test(words)) {
      return { kind: "revise", quantityId: JEWELRY_TARGETS.stone!.id, summary: JEWELRY_TARGETS.stone!.effect, source: "reading" };
    }
    return null;
  }

  if (/\bsleeve|armhole|cap\b/.test(words)) {
    return { kind: "configuration", configuration: "gilet", summary: "show the sleeveless gilet configuration", source: "reading" };
  }
  if (/\bcapelet|dramatic|drama|shoulder|cape\b/.test(words)) {
    const target = FASHION_TARGETS.capelet!;
    const wantsHem = /\bhem|edge|wide|wider\b/.test(words);
    const chosen = wantsHem ? FASHION_TARGETS.hem! : target;
    return { kind: "revise", quantityId: chosen.id, summary: chosen.effect, source: "reading" };
  }
  if (/\bhem|longer|shorten|shorter|length\b/.test(words)) {
    return { kind: "revise", quantityId: FASHION_TARGETS.hem!.id, summary: FASHION_TARGETS.hem!.effect, source: "reading" };
  }
  if (/\bease|looser|tighter|fit\b/.test(words)) {
    return { kind: "revise", quantityId: FASHION_TARGETS.ease!.id, summary: FASHION_TARGETS.ease!.effect, source: "reading" };
  }
  if (/\bmoss\b/.test(words)) return { kind: "variant", variant: "moss", summary: "colourway Moss", source: "reading" };
  if (/\bsand\b/.test(words)) return { kind: "variant", variant: "sand", summary: "colourway Sand", source: "reading" };
  if (/\bmidnight|navy|blue\b/.test(words)) return { kind: "variant", variant: "midnight", summary: "colourway Midnight", source: "reading" };
  if (/\bconfig|another version|without the shell|gilet alone|full system\b/.test(words)) {
    return { kind: "configuration", configuration: "full", summary: "show the full system configuration", source: "reading" };
  }
  return null;
}

/* ------------------------------ inference -------------------------------- */

function designBrief(design: DesignAttempt): string {
  const numbers = design.quantities.slice(0, 14).map((entry) => `${entry.id} ${entry.label} = ${entry.value} ${entry.unit}`).join("\n");
  return [
    `Design: ${design.title}. Domain: ${design.domain}. Mk ${design.version}, stage ${design.stage}.`,
    `Premise: ${design.premise}`,
    `Numbers:\n${numbers}`,
  ].join("\n");
}

const ALLOWED = (design: DesignAttempt): string =>
  design.domain === "fashion"
    ? "revise targets: q2-capelet-depth, q2-capelet-hem, q2-armhole-arc, q2-bust-ease. variants: midnight, moss, sand. configurations: shell, capelet, gilet, full, gilet-alone."
    : "revise targets: q2-bezel-binds, q2-stone-b, q2-bail-bore. variants: copper, oxidised, brass. configurations: oval, round.";

/**
 * The last JSON object in the reply that names an intent.
 *
 * The model writes its reasoning first and its answer last (measured on the
 * free OpenRouter model), so the first braces are not the decision. Reading
 * only the first object made the example in the instructions look like the
 * model's choice.
 */
function parseJson(text: string): Record<string, unknown> | null {
  const found: Array<Record<string, unknown>> = [];
  let depth = 0;
  let start = -1;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === "{") {
      if (depth === 0) start = i;
      depth += 1;
    } else if (char === "}") {
      depth = Math.max(0, depth - 1);
      if (depth === 0 && start >= 0) {
        try {
          const parsed = JSON.parse(text.slice(start, i + 1)) as Record<string, unknown>;
          if (parsed && typeof parsed === "object" && "kind" in parsed) found.push(parsed);
        } catch {
          /* not JSON; keep scanning */
        }
        start = -1;
      }
    }
  }
  return found.length ? found[found.length - 1]! : null;
}

export function normalizeIntent(raw: Record<string, unknown> | null, design: DesignAttempt): DesignIntent | null {
  if (!raw) return null;
  const kind = String(raw.kind ?? "");
  if (!["revise", "variant", "configuration", "compare", "critique", "explain"].includes(kind)) return null;
  const summary = String(raw.summary ?? "").slice(0, 240);
  if (kind === "revise") {
    const targets = design.domain === "fashion" ? FASHION_TARGETS : JEWELRY_TARGETS;
    const byId = Object.values(targets).some((target) => target.id === String(raw.quantityId ?? ""));
    /* A model may name the part ("capelet") instead of the quantity id. Both
       name one quantity; the workshop still computes the value from the
       design when the model gives no number. */
    const alias = String(raw.target ?? raw.part ?? "").toLowerCase();
    const byPart: Record<string, keyof typeof targets> = {
      capelet: "capelet", "capelet fall": "capelet", hem: "hem", "capelet hem": "hem",
      armhole: "armhole", sleeve: "armhole", ease: "ease", fit: "ease",
      binds: "sculptural", bezel: "sculptural", sculptural: "sculptural", wire: "sculptural",
      stone: "stone", bail: "bail", bore: "bail", collar: "bail",
    };
    const key = byPart[alias];
    const id = byId ? String(raw.quantityId) : key ? targets[key]!.id : "";
    if (!id) return null;
    const value = Number(raw.targetValue);
    const targetValue = Number.isFinite(value) && value > 0 ? value : undefined;
    return { kind: "revise", quantityId: id, targetValue, summary: summary || "change one quantity", source: "model" };
  }
  if (kind === "variant") {
    const variant = String(raw.variant ?? "");
    const allowed = design.domain === "fashion" ? ["midnight", "moss", "sand"] : ["copper", "oxidised", "brass"];
    if (!allowed.includes(variant)) return null;
    return { kind: "variant", variant, summary: summary || `finish ${variant}`, source: "model" };
  }
  if (kind === "configuration") {
    const configuration = String(raw.configuration ?? "");
    const allowed = design.domain === "fashion" ? ["shell", "capelet", "gilet", "full", "gilet-alone"] : ["oval", "round"];
    if (!allowed.includes(configuration)) return null;
    return { kind: "configuration", configuration, summary: summary || `configuration ${configuration}`, source: "model" };
  }
  return { kind: kind as IntentKind, summary: summary || kind, source: "model" };
}

async function interpretWithModel(
  text: string,
  design: DesignAttempt,
  project: LeluProject,
): Promise<{ intent: DesignIntent | null; inference: Inference | null }> {
  if (typeof window === "undefined") return { intent: null, inference: null };
  const startedAt = Date.now();
  try {
    const service = AIService.getInstance();
    /*
     * `reason` is the same provider resolver as a chat turn, without the
     * conversational router: the router saw the design's own vocabulary
     * ("draw", "configuration") as a command and ran a local plan instead of
     * asking a model (measured in H1.35: 95 s, provider lelu-direct, 0 model
     * calls). The words are the person's; the decision is the model's.
     */
    const prompt = [
      "Decide ONE intent for the design in the project.",
      ALLOWED(design),
      "Choose exactly one kind: revise, variant, configuration, compare, critique.",
      "For revise, quantityId must be one of the listed targets and targetValue its new value in that unit. Never invent an id.",
      "For variant and configuration, name one of the listed values.",
      "Answer with one JSON object now. No example, no markdown, no explanation, no reasoning.",
      "Your first character must be { and your last character must be }.",
      "",
      designBrief(design),
      "",
      `Request from the person: ${text}`,
    ].join("\n");
    const ask = (signal?: AbortSignal) =>
      service.reason(prompt, {
        system: "You are LÉLU, a fashion and jewellery designer. You convert one request into one JSON intent object and nothing else.",
        /* A reasoning model spends tokens before its first brace; 160 cut the
           JSON mid-word (measured with Groq at 4.9 s). */
        maxTokens: 500,
        temperature: 0,
        operation: `design-intent:${project.id.slice(0, 8)}`,
        ...(signal ? { signal } : {}),
      });
    let response = await ask(AbortSignal.timeout(45_000));
    /* One retry only when no provider answered at all; a slow model that did
       answer is not asked twice. */
    if (!response.text || response.provider === "offline" || response.provider === "error") {
      response = await ask(AbortSignal.timeout(45_000));
    }
    const intent = normalizeIntent(parseJson(response.text), design);
    const inference: Inference = {
      provider: response.provider || "unknown",
      model: response.model || response.provider || "unknown",
      latencyMs: Math.round(response.processingTime || Date.now() - startedAt),
      text: String(response.text ?? "").slice(0, 400),
      ...(intent ? {} : { error: "the reply named no intent the design can do" }),
    };
    return { intent, inference };
  } catch (error) {
    return {
      intent: null,
      inference: {
        provider: "none",
        model: "none",
        latencyMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      },
    };
  }
}

/* ---------------------------- the revision ------------------------------- */

function targetFor(design: DesignAttempt, quantityId: string): { label: string; unit: string; view: VisualRevision["view"] } {
  for (const target of Object.values(design.domain === "fashion" ? FASHION_TARGETS : JEWELRY_TARGETS)) {
    if (target.id === quantityId) return { label: target.label, unit: target.unit, view: target.view };
  }
  return { label: quantityId, unit: "", view: "front" };
}

function stepFor(design: DesignAttempt, quantityId: string, text: string): number {
  for (const target of Object.values(design.domain === "fashion" ? FASHION_TARGETS : JEWELRY_TARGETS)) {
    if (target.id === quantityId) return target.step * magnitude(text);
  }
  return 20 * magnitude(text);
}

/** The value a request sets, or null when it would not move the design. */
export function targetValueFor(design: DesignAttempt, quantityId: string, text: string): { from: number; to: number } | null {
  const known = quantityValue(design, quantityId);
  const info = targetFor(design, quantityId);
  const fallback = Object.values(design.domain === "fashion" ? FASHION_TARGETS : JEWELRY_TARGETS).find((target) => target.id === quantityId)?.fallback;
  const from = known ?? fallback;
  if (from === undefined) return null;
  const step = stepFor(design, quantityId, text);
  let to: number;
  if (/round|binds|anneal|stops/i.test(info.unit)) to = Math.round(from + step);
  else to = Math.round((from + step) * 10) / 10;
  if (to === from) return null;
  if (to <= 0) return null;
  return { from, to };
}

function buildRevision(design: DesignAttempt, intent: DesignIntent, text: string): { revision: VisualRevision; from: number; to: number } | null {
  if (!intent.quantityId) return null;
  const moved = targetValueFor(design, intent.quantityId, text);
  if (!moved) return null;
  const target = intent.targetValue && Number.isFinite(intent.targetValue) ? intent.targetValue : moved.to;
  if (Math.abs(target - moved.from) < 0.001) return null;
  const info = targetFor(design, intent.quantityId);
  const delta = Math.round((target - moved.from) * 100) / 100;
  const unit = info.unit || info.label;
  const cost =
    design.domain === "fashion"
      ? `The drawing pass adds ${Math.abs(delta).toFixed(0)} ${unit} to ${info.label.toLowerCase()}; at the capelet hem it is about ${(
          (quantityValue(design, "q2-capelet-hem") ?? 1_100) * Math.abs(delta)
        ).toFixed(0)} mm² of extra cloth, and the file's fabric and mass totals are not recomputed by the drawing pass.`
      : `The drawing pass moves ${info.label.toLowerCase()} by ${Math.abs(delta)} ${unit}; the bezel and collar wire plans are not recomputed by the drawing pass, so they are quoted unchanged.`;

  return {
    revision: {
      id: `chat-${intent.quantityId}`,
      title: `${info.label}: ${moved.from} → ${target} ${unit}`,
      observation: `The request moves ${info.label.toLowerCase()}. ${intent.summary}.`,
      evidence: `Recorded ${quantityValue(design, intent.quantityId) === null ? "drawing default" : "value"}: ${moved.from} ${unit}. Requested value: ${target} ${unit} (${delta > 0 ? "+" : ""}${delta}).`,
      change: `${info.label} ${moved.from} → ${target} ${unit}; the ${info.view} drawing is rebuilt from the new number.`,
      cost,
      view: info.view,
      quantityId: intent.quantityId,
      targetValue: target,
      quantityLabel: info.label,
      unit,
    },
    from: moved.from,
    to: target,
  };
}

function geometryChanges(design: DesignAttempt, revision: VisualRevision): GeometryChange[] {
  const before = renderDesign(design)[0]?.geometry ?? [];
  const after = renderDesign(revisionDesign(design, revision))[0]?.geometry ?? [];
  const changes: GeometryChange[] = [];
  for (const entry of after) {
    /* Match by label: a quantity the pass did not carry has a `drawing-` id
       before the revision and its own id after it. */
    const old = before.find((item) => item.label === entry.label);
    if (!old || old.value === entry.value) continue;
    changes.push({ id: entry.id, label: entry.label, unit: entry.unit, from: old.value, to: entry.value });
  }
  return changes;
}

/* ----------------------------- judgement --------------------------------- */

export interface Judgement {
  id: string;
  title: string;
  /** What the design's own numbers show. */
  evidence: string;
  /** A request that would answer it, phrased as the person would. */
  request: string;
  /** What the alternative does to construction. */
  implication: string;
  severity: "high" | "medium" | "low";
}

/**
 * Inspect the design and name what its numbers already show is weak.
 * Nothing here is a stored suggestion: each finding is gated on a
 * comparison of the pass's own quantities, so a changed design changes
 * the judgement, and a design that answers a finding stops showing it.
 */
export function designJudgement(design: DesignAttempt): Judgement[] {
  const findings: Judgement[] = [];
  const q = (id: string) => quantityValue(design, id);

  if (design.domain === "fashion") {
    const halfBust = q("q2-half-bust") ?? q("q-half-bust") ?? 550;
    const chest = Math.round(halfBust * 2 * 10) / 10;
    const hem = q("q2-capelet-hem") ?? q("q-hem-length") ?? 1_100;
    const depth = q("q2-capelet-depth") ?? 290;
    if (Math.abs(hem - chest) <= 1) {
      findings.push({
        id: "capelet-flat-silhouette",
        title: "The capelet hem sits on the chest line",
        evidence: `Capelet hem ${hem} mm against chest ${chest} mm (2 × half bust ${halfBust} mm). The two lines coincide, so the detachable layer has no silhouette of its own.`,
        request: "Make the capelet more dramatic.",
        implication: "A deeper fall separates the layer from the shell; it needs more shell fabric and one more gather per side at the neck.",
        severity: "high",
      });
    }
    if (hem > 0 && depth / hem < 0.24) {
      findings.push({
        id: "capelet-shallow-fall",
        title: "The fall is shallow for the hem it is cut to",
        evidence: `Fall ${depth} mm over a ${hem} mm hem is ${((depth / hem) * 100).toFixed(1)}%; below 24% the fall reads as a collar, not a capelet.`,
        request: "Make the capelet fall deeper.",
        implication: `An 80 mm deeper fall adds about ${(hem * 80 / 1_000_000).toFixed(2)} m² of cloth and one gather per side.`,
        severity: "medium",
      });
    }
    const tape = q("q2-tape");
    const required = q("q2-tape-required");
    if (tape !== null && required !== null && tape < required) {
      findings.push({
        id: "tape-under-planned",
        title: "The binding tape is under the curves' own requirement",
        evidence: `Tape planned ${tape} m against ${required} m required: ${(required - tape).toFixed(2)} m short.`,
        request: "Plan enough binding tape for the curved edges.",
        implication: "Curved binding needs (r + 10)/r more tape than the edge it covers; the reserve must use the curve, not the straight length.",
        severity: "high",
      });
    }
    const thread = q("q2-thread");
    const seam = q("q2-seam-total");
    if (thread !== null && seam !== null && thread < (seam / 1000) * 2) {
      findings.push({
        id: "thread-under-planned",
        title: "The thread plan is below two threads on the seam",
        evidence: `Thread ${thread} m for ${seam} mm of seam is ${(thread / (seam / 1000)).toFixed(2)} × the seam; two threads at 1.08 take-up and 1.15 waste is 2.48 ×.`,
        request: "Plan enough thread for the seams.",
        implication: "Under-planned thread stops a seam halfway; the reserve is a multiplier on the seam length, not a fixed margin.",
        severity: "medium",
      });
    }
    const weight = q("q2-total-weight");
    if (weight !== null && weight > 2_000) {
      findings.push({
        id: "system-heavy",
        title: "The three layers carry more mass than a coat should",
        evidence: `Total system mass ${weight} g across shell, gilet, hardware and tape.`,
        request: "Reduce the total mass of the system.",
        implication: "Mass comes from layer area and gsm; removing the gilet saves the largest single share.",
        severity: "low",
      });
    }
  } else {
    const perimeter = q("q2-stone-perimeter") ?? 37.9;
    const binds = q("q2-bezel-binds") ?? 4;
    const spacing = perimeter / binds;
    if (spacing > 7.5) {
      findings.push({
        id: "bezel-bare",
        title: `The bezel leaves ${spacing.toFixed(1)} mm of bare stone between binds`,
        evidence: `Stone perimeter ${perimeter} mm over ${binds} binds is ${spacing.toFixed(1)} mm spacing; the wire is 0.8 mm.`,
        request: "Give this pendant a more sculptural appearance.",
        implication: `Two more binds (${binds + 2}) close the spacing to ${(perimeter / (binds + 2)).toFixed(1)} mm and add ${(2 * perimeter).toFixed(0)} mm of bezel wire.`,
        severity: "high",
      });
    }
    const bore = q("q2-bail-bore") ?? 3.6;
    if (bore < 3) {
      findings.push({
        id: "bail-bore-tight",
        title: "The bail bore is tight for the collar",
        evidence: `Bore ${bore} mm; the braided collar needs room to pass without wearing the coil.`,
        request: "Open the bail bore so the collar passes.",
        implication: "A wider bore raises the coil's mean diameter, so the bail wire grows with it.",
        severity: "high",
      });
    }
    const takeup = q("q2-braid-takeup") ?? 1;
    if (takeup <= 1) {
      findings.push({
        id: "collar-chord",
        title: "The collar is planned as a chord",
        evidence: `Braid take-up ${takeup} mm/mm; a three-strand braid over the same length is 1.35.`,
        request: "Plan the collar wire for the braid, not the chord.",
        implication: "The collar wire plan is 1.35 × the neck path; a chord plan runs out before the braid is finished.",
        severity: "high",
      });
    }
    const mass = q("q2-total-mass");
    if (mass !== null && mass > 12) {
      findings.push({
        id: "pendant-heavy",
        title: "The pendant is heavy for its collar",
        evidence: `Total copper mass ${mass} g, carried on one braided collar.`,
        request: "Reduce the total mass of the pendant.",
        implication: "Collar, bezel and bail all contribute; the collar is the largest single share.",
        severity: "low",
      });
    }
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** The three strongest findings, as requests the composer can offer. */
export function judgementBrief(design: DesignAttempt): Array<{ id: string; request: string; title: string }> {
  return designJudgement(design)
    .slice(0, 3)
    .map((finding) => ({ id: finding.id, request: finding.request, title: finding.title }));
}

export function judgementText(design: DesignAttempt): string {
  const findings = designJudgement(design);
  if (findings.length === 0) {
    return `I read ${design.title} against its own numbers and found nothing the numbers call weak. That is not a promise that it is good: a pass with no failing comparison is a pass I have not yet found a reason to change.`;
  }
  return findings
    .map(
      (finding, index) =>
        `${index + 1}. ${finding.title}. ${finding.evidence} What I would try: ${finding.request} — ${finding.implication}`,
    )
    .join("\n\n");
}

/* ------------------------------ recording -------------------------------- */

function recordUserTurn(project: LeluProject, text: string): void {
  ProjectStore.getInstance().addItem(project.id, {
    kind: "conversation",
    title: `${USER}${text.slice(0, 60)}`,
    text,
    meta: { role: "user", conversation: `design:${project.id}`, at: Date.now() },
  });
}

function recordLeluTurn(project: LeluProject, title: string, text: string, meta: Record<string, string | number>): void {
  ProjectStore.getInstance().addItem(project.id, {
    kind: "conversation",
    title: `${LELU}${title}`,
    text,
    meta: { role: "lelu", conversation: `design:${project.id}`, at: Date.now(), ...meta },
  });
}

function recordRenders(
  project: LeluProject,
  design: DesignAttempt,
  renders: DesignRender[],
  meta: Record<string, string | number>,
): number {
  const store = ProjectStore.getInstance();
  const key = passKey(design);
  let written = 0;
  for (const render of renders) {
    const item = store.addItem(project.id, {
      kind: "render",
      title: `${LELU}${design.title} · ${render.viewLabel} · ${render.variantLabel}`,
      ref: render.svg,
      text: `${render.note} ${render.geometry.map((entry) => `${entry.label} ${entry.value} ${entry.unit}`).join(" · ")}`,
      meta: {
        source: "design-render",
        passKey: key,
        view: render.view,
        viewLabel: render.viewLabel,
        variant: render.variant,
        variantLabel: render.variantLabel,
        configuration: render.configuration,
        kind: render.kind,
        hash: render.hash,
        ...meta,
      },
    });
    if (item) written += 1;
  }
  return written;
}

/* --------------------------------- turns --------------------------------- */

export interface DesignTurnOptions {
  /** Test seam: replace the model call. Production uses AIService. */
  interpret?: (text: string, design: DesignAttempt) => Promise<{ intent: DesignIntent | null; inference: Inference | null }>;
  /** false: read the words only, never call a provider. */
  inference?: boolean;
}

function compareText(project: LeluProject, design: DesignAttempt): string {
  const visuals = workshopVisuals(project);
  const originals = visuals.filter((entry) => !entry.revision);
  const revised = visuals.filter((entry) => entry.revision);
  if (originals.length === 0 && revised.length === 0) {
    return "There is nothing recorded to compare yet: this pass has no drawing on the project. Draw it first, then ask again.";
  }
  const list = (entries: RecordedVisual[]) =>
    entries
      .slice(0, 6)
      .map((entry) => `${entry.viewLabel} (${entry.variantLabel}${entry.revision ? `, ${entry.revision}` : ""}, ${entry.hash})`)
      .join(", ");
  return [
    originals.length
      ? `The original drawings are still on the project: ${list(originals)}.`
      : "This pass has no original drawing recorded; only the revised set is on it.",
    revised.length
      ? `The revised drawings kept beside them: ${list(revised)}.`
      : "No revision is recorded yet, so there is only the original set. Ask for one change and I will draw it beside them.",
    `Every drawing carries the pass (${passKey(design)}), its view, its finish and its hash, so a comparison is like for like.`,
  ].join("\n\n");
}

/**
 * One complete turn: record the words, understand them, move the design,
 * draw it, explain it, and keep the reply on the project.
 */
export async function runDesignTurn(
  projectId: string,
  text: string,
  options: DesignTurnOptions = {},
): Promise<DesignTurnResult> {
  const store = ProjectStore.getInstance();
  const base: DesignTurnResult = {
    ok: false,
    action: "none",
    reply: "",
    intent: null,
    inference: null,
    renders: [],
    changes: [],
    recorded: 0,
  };
  const project = store.get(projectId);
  if (!project) return { ...base, reply: "This project does not exist.", failed: true };
  const request = text.trim();
  if (!request) return { ...base, reply: "Say what should change.", failed: true };
  const state = workshopState(project);
  if (!state) return { ...base, reply: "This project has no design workshop, so there is nothing to draw.", failed: true };

  const design = state.attempt;
  recordUserTurn(project, request);

  let intent: DesignIntent | null = null;
  let inference: Inference | null = null;
  if (options.interpret) {
    const result = await options.interpret(request, design);
    intent = result.intent;
    inference = result.inference;
  } else if (options.inference !== false) {
    const result = await interpretWithModel(request, design, project);
    intent = result.intent;
    inference = result.inference;
  }
  const read = readIntent(request, design);
  if (!intent) intent = read;
  /* A model that answers with something the design cannot do is not obeyed. */
  if (!intent) {
    const targets = design.domain === "fashion"
      ? "the capelet fall, the capelet hem, the armhole arc or the bust ease"
      : "the bezel binds, the stone's short axis or the bail bore";
    const reply = `I could not tie that request to a number in ${design.title}. I can move ${targets}, change the finish (${design.domain === "fashion" ? "Midnight, Moss, Sand" : "copper, oxidised, brass"}), or show another configuration. Tell me which, and I will draw it.`;
    recordLeluTurn(project, "no change made", reply, {
      provider: inference?.provider ?? "reading",
      model: inference?.model ?? "reading",
      latencyMs: inference?.latencyMs ?? 0,
      action: "none",
    });
    return { ...base, reply, inference, failed: true };
  }

  /* ------------------------------- revise -------------------------------- */

  if (intent.kind === "revise") {
    const built = buildRevision(design, intent, request);
    if (!built) {
      const reply = `That value would not move ${design.title}: it is already at that number, or the change is zero. I did not draw anything, and the earlier drawings are unchanged.`;
      recordLeluTurn(project, "no change made", reply, { provider: inference?.provider ?? "reading", action: "revise" });
      return { ...base, reply, intent, inference, failed: true };
    }
    const { revision, from, to } = built;
    const changed = geometryChanges(design, revision);
    if (changed.length === 0) {
      const reply = `I changed ${revision.quantityLabel} from ${from} to ${to} in the record, but the drawings read no geometry from it. I did not record a picture that cannot show the change.`;
      recordLeluTurn(project, "no drawing", reply, { provider: inference?.provider ?? "reading", action: "revise" });
      return { ...base, reply, intent, inference, failed: true };
    }
    const drawn = renderRevision(design, revision).filter((render) => render.note.includes("Revision:"));
    const recorded = recordRenders(project, design, drawn, {
      revision: revision.id,
      request: request.slice(0, 160),
      action: "revise",
      quantityId: revision.quantityId,
      targetValue: to,
      interpretedBy: intent.source,
    });
    const difference = changed
      .map((change) => `${change.label} ${change.from} → ${change.to} ${change.unit}`)
      .join("; ");
    const reply = [
      `${revision.title}.`,
      `The geometry the drawing is built from changed: ${difference}.`,
      `The ${revision.view} view shows it: ${intent.summary}.`,
      revision.cost,
      `I drew ${drawn.map((render) => render.viewLabel).join(", ")} again (${recorded} drawing${recorded === 1 ? "" : "s"}, hash ${drawn[0]?.hash ?? "none"}). The earlier drawings stay on the project with their own hashes; nothing was overwritten.`,
      intent.source === "model"
        ? `The request was understood by ${inference?.provider ?? "a model"} (${inference?.model ?? "unknown"}), ${inference?.latencyMs ?? 0} ms.`
        : inference && inference.provider !== "reading"
          ? `${inference.provider} answered in ${inference.latencyMs} ms, but its reply named no change I can carry out on this design. I read the request from its own words instead, and the drawings above are from that reading.`
          : "I read the request from its own words; no model was called for this turn.",
    ].join("\n\n");
    store.addNote(
      project.id,
      `${DECISION}${revision.title}`,
      [
        `Request: “${request}”`,
        `Interpretation (${intent.source}): ${intent.summary}`,
        `Numbers: ${revision.evidence}`,
        `Reasoning: the ${revision.view} drawing is the one this change is visible in. ${revision.observation}`,
        `Cost: ${revision.cost}`,
        `Kept: the ${passKey(design)} pass and every drawing already recorded on it. This revision is drawn from a copy of the pass; the accepted record is not rewritten.`,
      ].join("\n\n"),
    );
    recordLeluTurn(project, revision.title, reply, {
      provider: inference?.provider ?? "reading",
      model: inference?.model ?? "reading",
      latencyMs: inference?.latencyMs ?? 0,
      action: "revise",
      quantityId: revision.quantityId,
      targetValue: to,
      interpretedBy: intent.source,
      ...(inference?.text ? { inferenceText: inference.text } : {}),
    });
    return { ...base, ok: true, action: "revise", reply, intent, inference, renders: drawn, changes: changed, recorded };
  }

  /* -------------------------- finish or shape ---------------------------- */

  if (intent.kind === "variant" || intent.kind === "configuration") {
    const optionsFor = intent.kind === "variant" ? undefined : { configuration: intent.configuration };
    const renders = renderDesign(design, intent.kind === "variant" ? { variant: intent.variant } : optionsFor);
    const label = intent.kind === "variant"
      ? `finish ${intent.variant}`
      : `configuration ${intent.configuration}`;
    if (renders.length === 0) {
      const reply = `The design has no record for ${label}, so I did not draw it.`;
      recordLeluTurn(project, "no drawing", reply, { provider: inference?.provider ?? "reading", action: intent.kind });
      return { ...base, reply, intent, inference, failed: true };
    }
    const recorded = recordRenders(project, design, renders, {
      request: request.slice(0, 160),
      action: intent.kind,
      [intent.kind === "variant" ? "variant" : "configuration"]: String(intent.kind === "variant" ? intent.variant : intent.configuration),
      interpretedBy: intent.source,
    });
    const sameGeometry = renders[0]?.geometry.map((entry) => `${entry.label} ${entry.value} ${entry.unit}`).join(" · ") ?? "";
    const reply = [
      `${intent.kind === "variant" ? "This changes the finish, not the form" : "This changes the configuration, not the form"}: ${intent.summary}.`,
      `I drew ${renders.length} view${renders.length === 1 ? "" : "s"} in ${label} (${recorded} recorded). The numbers are unchanged — ${sameGeometry} — so I am not calling it a design revision.`,
      intent.kind === "configuration" && /sleeve/i.test(request)
        ? "This design records no separate sleeve: the sleeve cap is part of the shell (armhole arc and cap arc are both computed), so the sleeveless gilet is the closest second configuration."
        : `The original drawings stay on the project, and the ${label} set is kept beside them.`,
    ].join("\n\n");
    recordLeluTurn(project, label, reply, {
      provider: inference?.provider ?? "reading",
      model: inference?.model ?? "reading",
      latencyMs: inference?.latencyMs ?? 0,
      action: intent.kind,
    });
    return { ...base, ok: true, action: intent.kind, reply, intent, inference, renders, recorded };
  }

  /* ------------------------------ compare -------------------------------- */

  if (intent.kind === "compare") {
    const reply = compareText(project, design);
    recordLeluTurn(project, "comparison", reply, { provider: inference?.provider ?? "reading", action: "compare" });
    return { ...base, ok: true, action: "compare", reply, intent, inference };
  }

  /* ---------------------------- judgement -------------------------------- */

  const reply = judgementText(design);
  store.addItem(project.id, {
    kind: "note",
    title: `${JUDGEMENT}${design.title} · ${designJudgement(design).length} finding(s)`,
    text: reply,
    meta: { source: "design-judgement", passKey: passKey(design) },
  });
  recordLeluTurn(project, "judgement on this pass", reply, {
    provider: inference?.provider ?? "reading",
    action: intent.kind,
  });
  return { ...base, ok: true, action: intent.kind, reply, intent, inference };
}

/* ------------------------------- the record ------------------------------ */

export interface DesignMessage {
  itemId: string;
  role: "you" | "lelu";
  text: string;
  at: number;
  action: string | null;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
}

/** The project's design conversation, oldest first. */
export function designConversation(project: LeluProject): DesignMessage[] {
  const messages: DesignMessage[] = [];
  for (const item of project.items) {
    if (item.kind !== "conversation" || !item.title.startsWith(DESIGN_CHAT_PREFIX)) continue;
    const role = item.meta?.role === "lelu" ? "lelu" : item.meta?.role === "user" ? "you" : null;
    if (!role) continue;
    messages.push({
      itemId: item.id,
      role,
      text: item.text ?? "",
      at: item.createdAt,
      action: typeof item.meta?.action === "string" ? item.meta.action : null,
      provider: typeof item.meta?.provider === "string" ? item.meta.provider : null,
      model: typeof item.meta?.model === "string" ? item.meta.model : null,
      latencyMs: typeof item.meta?.latencyMs === "number" ? item.meta.latencyMs : null,
    });
  }
  /* Items are stored newest first. A conversation is oldest first, or the
     transcript and its "last provider" read the first turn as the latest. */
  return messages.sort((a, b) => a.at - b.at);
}

export interface ArchiveGroup {
  passKey: string;
  label: string;
  drawings: RecordedVisual[];
  originals: RecordedVisual[];
  revisions: RecordedVisual[];
  variants: string[];
  configurations: string[];
  firstAt: number;
  lastAt: number;
}

function passLabel(key: string): string {
  const parts = key.split("-");
  const domain = parts[0] === "fashion" ? "Fashion" : parts[0] === "jewelry" ? "Jewelry" : key;
  const mk = parts.find((part) => /^mk\d+$/.test(part))?.replace("mk", "Mk ") ?? "";
  const stage = parts.find((part) => ["attempt", "corrected", "retained"].includes(part)) ?? "";
  return [domain, mk, stage].filter(Boolean).join(" · ");
}

/**
 * Every drawing the project holds, grouped by the pass it belongs to.
 * The first accepted pass keeps its own group; later passes and requested
 * revisions are added beside it and never replace it.
 */
export function designArchive(project: LeluProject): ArchiveGroup[] {
  const groups = new Map<string, ArchiveGroup>();
  for (const drawing of workshopVisuals(project)) {
    const existing = groups.get(drawing.passKey);
    if (existing) {
      existing.drawings.push(drawing);
      if (drawing.revision) existing.revisions.push(drawing);
      else existing.originals.push(drawing);
      if (!existing.variants.includes(drawing.variantLabel)) existing.variants.push(drawing.variantLabel);
      if (!existing.configurations.includes(drawing.configuration)) existing.configurations.push(drawing.configuration);
      existing.firstAt = Math.min(existing.firstAt, drawing.createdAt);
      existing.lastAt = Math.max(existing.lastAt, drawing.createdAt);
    } else {
      groups.set(drawing.passKey, {
        passKey: drawing.passKey,
        label: passLabel(drawing.passKey),
        drawings: [drawing],
        originals: drawing.revision ? [] : [drawing],
        revisions: drawing.revision ? [drawing] : [],
        variants: [drawing.variantLabel],
        configurations: [drawing.configuration],
        firstAt: drawing.createdAt,
        lastAt: drawing.createdAt,
      });
    }
  }
  return [...groups.values()].sort((a, b) => a.firstAt - b.firstAt);
}

/** The last provider that answered a design turn, for the chat header. */
export function lastInference(project: LeluProject): { provider: string; model: string; latencyMs: number } | null {
  const messages = designConversation(project).filter((message) => message.role === "lelu" && message.provider);
  const last = messages[messages.length - 1];
  if (!last?.provider || ["reading", "none", "offline", "error", "lelu-direct"].includes(last.provider)) return null;
  return { provider: last.provider, model: last.model ?? last.provider, latencyMs: last.latencyMs ?? 0 };
}

/* Re-exported so a caller can keep the design it asked about. */
export type { DesignAttempt };
