/**
 * ==========================================================
 * LÉLU — FLAGSHIP DESIGN CONVERSATION (H1.36)
 *
 * The two flagship projects are their own specifications, so they get
 * their own conversation: a sentence names one parameter, a provider
 * may be asked what it means, the accepted intent writes a new version
 * of the specification, and the changed views are drawn from it.
 *
 * Three rules hold here as they do in the workshop:
 *
 *   nothing is overwritten   version n+1 is added; version n stays whole
 *   a number is a number     the reply quotes the value, the derived
 *                            mass or runtime, and the check it moves
 *   provenance is recorded   provider, model and latency ride with the
 *                            turn, and `interpretedBy` says whether the
 *                            model's intent or her own reading set it
 * ==========================================================
 */

import AIService from "../../AIService";
import ProjectStore, { type LeluProject } from "../ProjectStore";
import type { DesignRender } from "../workshop/Visual";
import { flagshipDrawings, viewsFor } from "./Drawings";
import {
  buildSpec,
  rangesFor,
  specFailures,
  targetsFor,
  type FlagshipId,
  type FlagshipSpec,
  type FlagshipTarget,
} from "./Spec";

export const FLAGSHIP_SPEC_PREFIX = "Flagship spec · ";
const USER = "Design chat · you · ";
const LELU = "Design chat · LÉLU · ";
const DECISION = "Flagship decision · ";

/* ------------------------------- the record ------------------------------- */

export function flagshipIdOf(project: LeluProject): FlagshipId | null {
  const name = project.name.toLowerCase();
  if (name.includes("eeg") || (name.includes("pendant") && name.includes("sensor"))) return "eeg-pendant";
  if (name.includes("slime") || (name.includes("vest") && name.includes("slime"))) return "slime-vest";
  return null;
}

/** The newest specification on the project; earlier versions stay on it. */
export function flagshipSpec(project: LeluProject): FlagshipSpec | null {
  const id = flagshipIdOf(project);
  if (!id) return null;
  for (const item of project.items) {
    if (item.kind !== "note" || !item.title.startsWith(FLAGSHIP_SPEC_PREFIX)) continue;
    try {
      const parsed = JSON.parse(item.text ?? "") as FlagshipSpec;
      if (parsed.id === id) return parsed;
    } catch {
      /* a record that does not parse is not a specification */
    }
  }
  return null;
}

export function specVersions(project: LeluProject): FlagshipSpec[] {
  const id = flagshipIdOf(project);
  if (!id) return [];
  const found: FlagshipSpec[] = [];
  for (const item of project.items) {
    if (item.kind !== "note" || !item.title.startsWith(FLAGSHIP_SPEC_PREFIX)) continue;
    try {
      const parsed = JSON.parse(item.text ?? "") as FlagshipSpec;
      if (parsed.id === id) found.push(parsed);
    } catch {
      /* ignore */
    }
  }
  return found.sort((a, b) => a.version - b.version);
}

function recordSpec(project: LeluProject, spec: FlagshipSpec): void {
  ProjectStore.getInstance().addItem(project.id, {
    kind: "note",
    title: `${FLAGSHIP_SPEC_PREFIX}${spec.title} v${spec.version}`,
    text: JSON.stringify(spec),
    meta: {
      source: "flagship-spec",
      version: spec.version,
      hash: spec.hash,
      interpretedBy: spec.interpretedBy,
    },
  });
}

/** Write version 1 if the project has none yet. */
export function ensureFlagshipSpec(projectId: string): FlagshipSpec | null {
  const store = ProjectStore.getInstance();
  const project = store.get(projectId);
  if (!project) return null;
  const existing = flagshipSpec(project);
  if (existing) return existing;
  const id = flagshipIdOf(project);
  if (!id) return null;
  const spec = buildSpec(id, {}, { version: 1, reason: "reference", interpretedBy: "reference" });
  recordSpec(project, spec);
  /* The reference pass is drawn as soon as it exists, so the original can
     always be shown beside every version that follows it. */
  recordDrawings(project, spec, flagshipDrawings(spec), { revision: "reference", request: "reference", interpretedBy: "reference" });
  return spec;
}

/* --------------------------------- intent --------------------------------- */

export type FlagshipIntentKind = "revise" | "critique" | "explain";

export interface FlagshipIntent {
  kind: FlagshipIntentKind;
  quantityId?: string;
  targetValue?: number;
  summary: string;
  source: "model" | "reading";
}

export interface FlagshipInference {
  provider: string;
  model: string;
  latencyMs: number;
  error?: string;
  text?: string;
}

export interface FlagshipChange {
  id: string;
  label: string;
  unit: string;
  from: number;
  to: number;
}

export interface FlagshipTurnResult {
  ok: boolean;
  action: FlagshipIntentKind | "none";
  reply: string;
  intent: FlagshipIntent | null;
  inference: FlagshipInference | null;
  renders: DesignRender[];
  changes: FlagshipChange[];
  recorded: number;
  spec: FlagshipSpec | null;
  failed?: boolean;
}

const KEY_ALIASES: Record<string, string[]> = {
  "f-pendant-height": ["height", "tall", "long", "length", "elongate", "drop"],
  "f-pendant-width": ["width", "wide", "broad", "slender", "narrow"],
  "f-pendant-wall": ["wall", "thick", "thin", "gauge"],
  "f-pendant-display": ["display", "screen", "dial", "mark"],
  "f-pendant-sensors": ["sensor", "electrode", "pad", "channel", "contact"],
  "f-pendant-spacing": ["spacing", "pitch", "gap", "field"],
  "f-pendant-bore": ["bore", "bail", "loop", "collar"],
  "f-pendant-chain": ["chain", "cord", "drop length", "suspension"],
  "f-pendant-cells": ["battery", "cell", "runtime", "capacity"],
  "f-vest-length": ["length", "long", "drop", "hem"],
  "f-vest-nodes": ["node", "sensor", "electrode", "patch"],
  "f-vest-node-size": ["node size", "bigger node", "larger node", "node diameter"],
  "f-vest-core": ["core", "hub", "centre", "center"],
  "f-vest-pitch": ["pitch", "cell", "opening", "open", "vent", "mesh", "web"],
  "f-vest-strand": ["strand", "thick", "rib", "beam"],
  "f-vest-gel": ["gel", "thickness", "cushion", "bulk"],
  "f-vest-closures": ["closure", "fasten", "buckle", "strap"],
  "f-vest-zones": ["zone", "state", "colour", "color", "led", "light"],
};

function magnitude(text: string): number {
  if (/\b(much|far|substantially|significantly|way|very)\b/i.test(text)) return 2;
  if (/\b(slightly|a little|a bit|minor|subtle)\b/i.test(text)) return 0.6;
  return 1;
}

function targetFor(spec: FlagshipSpec, quantityId: string): FlagshipTarget | undefined {
  return targetsFor(spec.id).find((target) => target.id === quantityId || target.key === quantityId);
}

/** Her own reading of the sentence, kept as the fallback the record names. */
export function readFlagshipIntent(text: string, spec: FlagshipSpec): FlagshipIntent | null {
  const lower = text.toLowerCase();
  if (/\b(what|why|explain|how does|tell me)\b/.test(lower) && !/\b(make|change|set|give|increase|reduce)\b/.test(lower)) {
    return { kind: "explain", summary: "explain the specification", source: "reading" };
  }
  if (/\b(critique|weak|problem|wrong|check|assess|review|shortcoming)\b/.test(lower)) {
    return { kind: "critique", summary: "read the specification's own checks", source: "reading" };
  }
  let best: { target: FlagshipTarget; score: number } | null = null;
  for (const target of targetsFor(spec.id)) {
    const aliases = KEY_ALIASES[target.id] ?? [];
    let score = 0;
    for (const alias of aliases) if (lower.includes(alias)) score += alias.length;
    if (lower.includes(target.label.toLowerCase())) score += 40;
    if (score > (best?.score ?? 0)) best = { target, score };
  }
  if (!best) return null;
  return { kind: "revise", quantityId: best.target.id, summary: `move ${best.target.label.toLowerCase()}`, source: "reading" };
}

function parseJson(text: string): Record<string, unknown> | null {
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
          found = parsed;
        } catch {
          /* keep scanning: a later object may be the complete one */
        }
        start = -1;
      }
    }
  }
  return found;
}

export function normalizeFlagshipIntent(raw: Record<string, unknown> | null, spec: FlagshipSpec): FlagshipIntent | null {
  if (!raw) return null;
  const kind = String(raw.kind ?? "");
  const summary = String(raw.summary ?? "").slice(0, 240);
  if (kind === "critique" || kind === "explain") return { kind, summary: summary || kind, source: "model" };
  if (kind !== "revise") return null;
  const target = targetFor(spec, String(raw.quantityId ?? ""));
  if (!target) return null;
  const value = Number(raw.targetValue);
  return {
    kind: "revise",
    quantityId: target.id,
    targetValue: Number.isFinite(value) && value > 0 ? value : undefined,
    summary: summary || `move ${target.label.toLowerCase()}`,
    source: "model",
  };
}

function targetList(spec: FlagshipSpec): string {
  return targetsFor(spec.id)
    .map((target) => `${target.id} = ${target.label} (${target.unit}, now ${spec.params[target.key]}, range ${rangesFor(spec.id)[target.key]?.join("–")})`)
    .join("\n");
}

async function interpretWithModel(
  text: string,
  spec: FlagshipSpec,
  project: LeluProject,
): Promise<{ intent: FlagshipIntent | null; inference: FlagshipInference | null }> {
  if (typeof window === "undefined") return { intent: null, inference: null };
  const startedAt = Date.now();
  try {
    const service = AIService.getInstance();
    const prompt = [
      `The project is ${spec.title}, version ${spec.version}.`,
      "Choose one intent from the person's request.",
      "Kinds: revise (move one parameter), critique (read the checks), explain (describe the specification).",
      "Targets for revise — use these ids exactly:",
      targetList(spec),
      "Answer with one JSON object: {\"kind\":\"revise\",\"quantityId\":\"...\",\"targetValue\":number,\"summary\":\"...\"}",
      "or {\"kind\":\"critique\"|\"explain\",\"summary\":\"...\"}.",
      "No markdown, no explanation, no reasoning. First character {, last character }.",
      "",
      `Request: ${text}`,
    ].join("\n");
    const ask = (signal?: AbortSignal) =>
      service.reason(prompt, {
        system: "You are LÉLU, a product designer. You turn one request into one JSON intent object and nothing else.",
        maxTokens: 900,
        temperature: 0,
        operation: `flagship-intent:${project.id.slice(0, 8)}`,
        ...(signal ? { signal } : {}),
      });
    let response = await ask(AbortSignal.timeout(70_000));
    if (!response.text || response.provider === "offline" || response.provider === "error") {
      response = await ask(AbortSignal.timeout(70_000));
    }
    const intent = normalizeFlagshipIntent(parseJson(String(response.text ?? "")), spec);
    const inference: FlagshipInference = {
      provider: response.provider || "unknown",
      model: response.model || response.provider || "unknown",
      latencyMs: Math.round(response.processingTime || Date.now() - startedAt),
      text: String(response.text ?? "").slice(0, 400),
      ...(intent ? {} : { error: "the reply named no intent the specification can do" }),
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

/* -------------------------------- judgement ------------------------------- */

export interface FlagshipFinding {
  id: string;
  title: string;
  evidence: string;
  request: string;
  severity: "high" | "medium" | "low";
}

/** Findings from the specification's own numbers; nothing stored, nothing canned. */
export function flagshipJudgement(spec: FlagshipSpec): FlagshipFinding[] {
  const findings: FlagshipFinding[] = [];
  const value = (id: string): number | null => spec.quantities.find((entry) => entry.id === id)?.value ?? null;
  for (const failure of specFailures(spec)) {
    const demand = spec.id === "eeg-pendant"
      ? failure.id === "ch-wall-land" ? "Thicken the wall to 0.9 mm or more."
        : failure.id === "ch-bail-bore" ? "Open the bail bore."
          : failure.id === "ch-sensor-field" ? "Reduce the sensor count or the pitch."
            : failure.id === "ch-display-fit" ? "Widen the shell or shrink the display."
              : failure.id === "ch-runtime" ? "Add cell capacity."
                : "Reduce the mass."
      : failure.id === "ch-open-area" ? "Open the web pitch."
        : failure.id === "ch-mass" ? "Reduce gel thickness or node count."
          : failure.id === "ch-closures" ? "Add a second closure per side."
            : "Correct the fit.";
    findings.push({
      id: failure.id,
      title: failure.claim,
      evidence: failure.detail,
      request: demand,
      severity: failure.blocks ? "high" : "medium",
    });
  }
  const runtime = value("q-runtime");
  const mass = value(spec.id === "eeg-pendant" ? "q-mass" : "q-total-mass");
  if (spec.id === "slime-vest" && runtime !== null && runtime < 4) {
    findings.push({
      id: "vest-night",
      title: "The beat dies before the night does",
      evidence: `Runtime ${runtime} h at ${value("q-load")} mW; the haptics and the LED zones take the larger share.`,
      request: "Increase the cell capacity.",
      severity: "medium",
    });
  }
  if (spec.id === "eeg-pendant" && mass !== null && mass > 20) {
    findings.push({
      id: "pendant-neck",
      title: "The piece is heavy for a bare neck",
      evidence: `Total mass ${mass} g, ${value("q-chain-mass")} g of it chain; a fine chain carries this for hours, not a day.`,
      request: "Reduce the chain length.",
      severity: "low",
    });
  }
  const rank = { high: 0, medium: 1, low: 2 } as const;
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export function flagshipBrief(spec: FlagshipSpec): Array<{ id: string; request: string; title: string }> {
  return flagshipJudgement(spec).slice(0, 3).map((finding) => ({ id: finding.id, request: finding.request, title: finding.title }));
}

/* --------------------------------- drawing -------------------------------- */

function recordDrawings(
  project: LeluProject,
  spec: FlagshipSpec,
  renders: DesignRender[],
  meta: Record<string, string | number>,
): number {
  const store = ProjectStore.getInstance();
  const passKey = `flagship-${spec.id}-v${spec.version}`;
  let written = 0;
  for (const render of renders) {
    const item = store.addItem(project.id, {
      kind: "render",
      title: `${LELU}${spec.title} · ${render.viewLabel} · v${spec.version}`,
      ref: render.svg,
      text: `${render.note} ${render.geometry.map((entry) => `${entry.label} ${entry.value} ${entry.unit}`).join(" · ")}`,
      meta: {
        source: "design-render",
        passKey,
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

export interface FlagshipArchiveGroup {
  passKey: string;
  version: number;
  drawings: DesignRender[];
  firstAt: number;
}

export type FlagshipDrawing = DesignRender & { version: number };

export function flagshipGallery(project: LeluProject): FlagshipDrawing[] {
  const out: FlagshipDrawing[] = [];
  for (const item of project.items) {
    if (item.kind !== "render" || item.meta?.source !== "design-render" || !item.ref) continue;
    const passKey = String(item.meta.passKey ?? "");
    if (!passKey.startsWith("flagship-")) continue;
    const version = Number(passKey.split("-v").pop());
    if (!Number.isFinite(version)) continue;
    out.push({
      version,
      view: (item.meta.view as DesignRender["view"]) ?? "front",
      viewLabel: String(item.meta.viewLabel ?? ""),
      variant: String(item.meta.variant ?? ""),
      variantLabel: String(item.meta.variantLabel ?? ""),
      configuration: String(item.meta.configuration ?? ""),
      configurationLabel: String(item.meta.configurationLabel ?? ""),
      kind: (item.meta.kind as DesignRender["kind"]) ?? "flat",
      svg: item.ref,
      width: 720,
      height: 860,
      geometry: [],
      note: item.text ?? "",
      hash: String(item.meta.hash ?? ""),
    });
  }
  return out;
}

/* ---------------------------------- turn ---------------------------------- */

export interface FlagshipTurnOptions {
  /** Test seam: replace the model call. */
  interpret?: (text: string, spec: FlagshipSpec) => Promise<{ intent: FlagshipIntent | null; inference: FlagshipInference | null }>;
  /** false: read the words only, never call a provider. */
  inference?: boolean;
}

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

export interface FlagshipMessage {
  itemId: string;
  role: "you" | "lelu";
  text: string;
  at: number;
  provider: string | null;
  model: string | null;
  latencyMs: number | null;
  interpretedBy: string | null;
}

export function flagshipConversation(project: LeluProject): FlagshipMessage[] {
  const messages: FlagshipMessage[] = [];
  for (const item of project.items) {
    if (item.kind !== "conversation" || !item.title.startsWith("Design chat · ")) continue;
    const role = item.meta?.role === "lelu" ? "lelu" : item.meta?.role === "user" ? "you" : null;
    if (!role) continue;
    messages.push({
      itemId: item.id,
      role,
      text: item.text ?? "",
      at: item.createdAt,
      provider: typeof item.meta?.provider === "string" ? item.meta.provider : null,
      model: typeof item.meta?.model === "string" ? item.meta.model : null,
      latencyMs: typeof item.meta?.latencyMs === "number" ? item.meta.latencyMs : null,
      interpretedBy: typeof item.meta?.interpretedBy === "string" ? item.meta.interpretedBy : null,
    });
  }
  return messages.sort((a, b) => a.at - b.at);
}

/** Which drawing makes a parameter visible. */
const VIEW_FOR: Record<string, string[]> = {
  teardropHeightMm: ["front", "side", "exploded"],
  teardropWidthMm: ["front", "back"],
  wallMm: ["front", "side", "macro"],
  shellDepthMm: ["side", "exploded"],
  displayDiaMm: ["front", "side"],
  sensorCount: ["back", "exploded"],
  sensorSpacingMm: ["back"],
  bailBoreMm: ["front", "side"],
  chainLengthMm: ["front"],
  batteryMah: ["side", "exploded"],
  vestLengthMm: ["front", "back"],
  nodeCount: ["front", "exploded"],
  nodeDiaMm: ["front"],
  coreNodeDiaMm: ["front", "core"],
  webPitchMm: ["front", "back"],
  strandWidthMm: ["front", "side"],
  gelThicknessMm: ["side", "exploded"],
  closureCount: ["front", "side"],
  ledZones: ["states"],
};

function movedNote(id: FlagshipId, key: string, from: number, to: number, spec: FlagshipSpec): string {
  const delta = Math.round((to - from) * 100) / 100;
  const mass = spec.quantities.find((entry) => entry.id === (id === "eeg-pendant" ? "q-mass" : "q-total-mass"))?.value ?? 0;
  const runtime = spec.quantities.find((entry) => entry.id === "q-runtime")?.value ?? 0;
  if (id === "eeg-pendant") {
    if (key === "wallMm") return `${delta > 0 ? "+" : ""}${delta} mm of copper on every wall; with it ${spec.quantities.find((entry) => entry.id === "q-mass")?.value} g total and ${runtime} h of runtime.`;
    if (key === "batteryMah") return `Runtime is now ${runtime} h and the piece weighs ${mass} g.`;
    return `The specification is now ${spec.hash}: ${mass} g total, ${runtime} h runtime.`;
  }
  return `The vest is now ${mass} g with ${spec.quantities.find((entry) => entry.id === "q-open-area")?.value} % open area and ${runtime} h of light.`;
}

export async function runFlagshipTurn(
  projectId: string,
  text: string,
  options: FlagshipTurnOptions = {},
): Promise<FlagshipTurnResult> {
  const store = ProjectStore.getInstance();
  const base: FlagshipTurnResult = {
    ok: false,
    action: "none",
    reply: "",
    intent: null,
    inference: null,
    renders: [],
    changes: [],
    recorded: 0,
    spec: null,
  };
  const project = store.get(projectId);
  if (!project) return { ...base, reply: "This project does not exist.", failed: true };
  const request = text.trim();
  if (!request) return { ...base, reply: "Say what should change.", failed: true };
  const spec = ensureFlagshipSpec(projectId);
  if (!spec) return { ...base, reply: "This project has no flagship specification.", failed: true };
  recordUserTurn(project, request);

  let intent: FlagshipIntent | null = null;
  let inference: FlagshipInference | null = null;
  if (options.interpret) {
    const result = await options.interpret(request, spec);
    intent = result.intent;
    inference = result.inference;
  } else if (options.inference !== false) {
    const result = await interpretWithModel(request, spec, project);
    intent = result.intent;
    inference = result.inference;
  }
  if (!intent) intent = readFlagshipIntent(request, spec);

  if (!intent) {
    const reply = `I could not tie that to a number in ${spec.title}. I can move ${targetsFor(spec.id)
      .slice(0, 5)
      .map((target) => target.label.toLowerCase())
      .join(", ")}, or read the checks. Version ${spec.version} (${spec.hash}) is unchanged.`;
    recordLeluTurn(project, "no change made", reply, { provider: inference?.provider ?? "reading", action: "none" });
    return { ...base, reply, inference, spec, failed: true };
  }

  if (intent.kind === "explain") {
    const reply = [
      `${spec.title} version ${spec.version} (${spec.hash}), ${spec.interpretedBy === "model" ? "set by an accepted model intent" : spec.interpretedBy === "reading" ? "set from her own reading" : "derived from the reference"}.`,
      spec.quantities.map((entry) => `${entry.label}: ${entry.value} ${entry.unit}`).join(" · "),
      `Failing checks: ${specFailures(spec).length === 0 ? "none" : specFailures(spec).map((check) => check.claim).join("; ")}.`,
      spec.limitations.join(" "),
    ].join("\n\n");
    recordLeluTurn(project, "specification", reply, { provider: inference?.provider ?? "reading", action: "explain" });
    return { ...base, ok: true, action: "explain", reply, intent, inference, spec };
  }

  if (intent.kind === "critique") {
    const findings = flagshipJudgement(spec);
    const reply = findings.length
      ? findings.map((finding, index) => `${index + 1}. ${finding.title}. ${finding.evidence} What I would try: ${finding.request}`).join("\n\n")
      : `I read ${spec.title} v${spec.version} against its own checks and nothing fails. That is not a promise the product is good: it is a version I have not yet found a number to reject.`;
    store.addItem(project.id, {
      kind: "note",
      title: `${DECISION}Judgement on v${spec.version} · ${findings.length} finding(s)`,
      text: reply,
      meta: { source: "flagship-judgement", version: spec.version, hash: spec.hash },
    });
    recordLeluTurn(project, "judgement", reply, { provider: inference?.provider ?? "reading", action: "critique" });
    return { ...base, ok: true, action: "critique", reply, intent, inference, spec };
  }

  const target = targetFor(spec, intent.quantityId ?? "");
  if (!target) {
    const reply = `That target is not part of ${spec.title}, so nothing moved.`;
    recordLeluTurn(project, "no change made", reply, { provider: inference?.provider ?? "reading", action: "none" });
    return { ...base, reply, intent, inference, spec, failed: true };
  }
  const from = spec.params[target.key] ?? 0;
  const range = rangesFor(spec.id)[target.key] ?? [from * 0.5, from * 2];
  /*
   * A model may name a value on the wrong side of the request: measured in
   * H1.36, "reduce the gel thickness to 4 mm" came back as 6 mm and the
   * design grew. The words say which way the number must move, so a value
   * that contradicts them is not obeyed — the step is used instead, and the
   * disagreement is kept on the turn.
   */
  const wantsLess = /\b(reduce|lower|thinner|smaller|shorter|decrease|narrow|tighten|less|minimi[sz]e|shrink|trim)\b/i.test(request);
  const wantsMore = /\b(increase|more|bigger|larger|wider|thicker|longer|raise|taller|deeper|open|add|grow|expand)\b/i.test(request);
  const contradicts = intent.targetValue !== undefined && ((wantsLess && intent.targetValue >= from) || (wantsMore && intent.targetValue <= from));
  const direction = wantsLess && !wantsMore ? -1 : 1;
  const asked = contradicts ? from + target.step * direction * magnitude(request) : intent.targetValue ?? from + target.step * magnitude(request);
  const rounded = /Mm|mAh|count|Closures|nodes|zones|pads/i.test(target.unit) ? Math.round(asked) : Math.round(asked * 10) / 10;
  const to = Math.min(range[1], Math.max(range[0], rounded));
  if (Math.abs(to - from) < 1e-6) {
    const reply = `${target.label} is already ${from} ${target.unit}; the request would not move it. Nothing was drawn and v${spec.version} is unchanged.`;
    recordLeluTurn(project, "no change made", reply, { provider: inference?.provider ?? "reading", action: "revise" });
    return { ...base, reply, intent, inference, spec, failed: true };
  }

  const next = buildSpec(spec.id, { ...spec.params, [target.key]: to }, {
    version: spec.version + 1,
    reason: request.slice(0, 200),
    interpretedBy: intent.source,
    createdAt: Date.now(),
  });
  recordSpec(project, next);

  const viewIds = VIEW_FOR[target.key] ?? viewsFor(spec.id).map((view) => view.id);
  const drawings = flagshipDrawings(next, viewIds);
  const recorded = recordDrawings(project, next, drawings, {
    revision: target.id,
    request: request.slice(0, 160),
    interpretedBy: intent.source,
  });

  const changes: FlagshipChange[] = [{ id: target.id, label: target.label, unit: target.unit, from, to }];
  const directionNote = contradicts
    ? `The model's value (${intent.targetValue} ${target.unit}) moved against the words of the request, so I did not use it: the step of ${target.step} ${target.unit} in the direction the words name was used instead.`
    : null;
  const difference = `${target.label} ${from} → ${to} ${target.unit}${to !== rounded ? ` (asked ${rounded}, held inside ${range[0]}–${range[1]})` : ""}`;
  const failures = specFailures(next);
  const reply = [
    `${difference}.`,
    `${target.effect}.`,
    movedNote(spec.id, target.key, from, to, next),
    failures.length
      ? `The new version fails ${failures.length} check(s): ${failures.map((check) => `${check.claim} — ${check.detail}`).join(" ")}`
      : `No check fails on v${next.version}.`,
    `I drew ${drawings.map((render) => render.viewLabel).join(", ")} from the new numbers (${recorded} drawing${recorded === 1 ? "" : "s"}, hash ${drawings[0]?.hash ?? "none"}). Version ${spec.version} (${spec.hash}) stays on the project with its own drawings; nothing was overwritten.`,
    ...(directionNote ? [directionNote] : []),
    intent.source === "model"
      ? `The request was understood by ${inference?.provider ?? "a model"} (${inference?.model ?? "unknown"}), ${inference?.latencyMs ?? 0} ms.`
      : inference && inference.provider !== "reading"
        ? `${inference.provider} answered in ${inference.latencyMs} ms, but its reply named no change I could carry out. I read the request from its own words, and the drawings above come from that reading.`
        : "I read the request from its own words; no model was called for this turn.",
  ].join("\n\n");

  store.addItem(project.id, {
    kind: "note",
    title: `${DECISION}${target.label}: ${from} → ${to} ${target.unit}`,
    text: [
      `Request: “${request}”`,
      `Interpretation (${intent.source}): ${intent.summary}`,
      `Specification: v${spec.version} ${spec.hash} → v${next.version} ${next.hash}`,
      `Checks: ${failures.length ? failures.map((check) => `${check.status} ${check.claim}`).join("; ") : "all pass"}`,
      `Kept: v${spec.version} and every drawing recorded against it.`,
    ].join("\n\n"),
    meta: { source: "flagship-decision", from: spec.hash, to: next.hash, interpretedBy: intent.source },
  });
  recordLeluTurn(project, `${target.label}: ${from} → ${to} ${target.unit}`, reply, {
    provider: inference?.provider ?? "reading",
    model: inference?.model ?? "reading",
    latencyMs: inference?.latencyMs ?? 0,
    action: "revise",
    quantityId: target.id,
    targetValue: to,
    interpretedBy: intent.source,
    specHash: next.hash,
    ...(inference?.text ? { inferenceText: inference.text } : {}),
  });

  return { ...base, ok: true, action: "revise", reply, intent, inference, renders: drawings, changes, recorded, spec: next };
}
