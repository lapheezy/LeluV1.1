/**
 * ==========================================================
 * LÉLU SOCIETY — THE TOOLS
 *
 * Everything an agent can actually do. A tool declares the permission
 * it needs, plans its steps, runs one step at a time under an
 * idempotency key, and is verified afterwards by reading the world
 * back, not by trusting what it returned.
 *
 * All of them work with no model. `ctx.think` may add a name, a concept
 * or an interpretation when a free provider answers inside the daily
 * budget, and the work item then records which one.
 * ==========================================================
 */

import { classifyCosmosAction, isProtectedTarget } from "../cosmos/CosmosAutonomy";
import {
  type AgentRecord,
  type Evidence,
  type FocusArea,
  type Permission,
  type SocietyLimits,
  type SocietyState,
  type WorkDraft,
  type WorkItem,
  type WorkStep,
  OPEN_STATUS,
} from "./contract";
import { authorize, mayQuarantine } from "./governance";
import { BASE_LESSONS, correctionsFor, designPlan, inspectRegion, hueDistance, STRUCTURE_NAMES, tourOf, type DesignLessons } from "./craft";
import {
  adjustStructures,
  adoptRegion,
  buildStructure,
  chance,
  findRegion,
  foundRegion,
  measureRegion,
  planRegion,
  regionName,
  repairStructure,
  restyleRegion,
  seedLife,
  setTour,
  snapshotRegion,
  studyAnomaly,
  type CosmosRegion,
  type CosmosWorld,
  type OpContext,
  type OpResult,
  type StructureKind,
} from "./livingCosmos";
import { GAUNTLET_TOOLS } from "./gauntlet/tools";
import { verifyChain } from "./ledger";
import type { SocietyMemory } from "./memory";
import type { RepoFinding, SocietyPorts } from "./ports";

export interface ToolContext {
  state: SocietyState;
  world: CosmosWorld;
  memory: SocietyMemory;
  ports: SocietyPorts;
  limits: SocietyLimits;
  agent: AgentRecord;
  work: WorkItem;
  now: number;
  /** Same key after a crash, a new key after a failed attempt. */
  key: (stepId: string) => string;
  /** Spend from the daily model budget; null when nothing usable came back. */
  think: (system: string, prompt: string) => Promise<Record<string, unknown> | null>;
  /** Throws when this instance may no longer act (stopped, or lost the lock). Call after every await. */
  guard: () => void;
  signal: AbortSignal;
  emit: (type: string, text: string, subject?: string | null, data?: Record<string, unknown>) => void;
  suspend: (key: string, reason: string) => void;
  assign: (work: WorkItem, to: string, reason: string) => void;
}

export interface ToolOutcome {
  ok: boolean;
  summary: string;
  output?: Record<string, unknown>;
  evidence?: Evidence[];
  /** Work handed to others. The caller's own item waits for it. */
  delegate?: WorkDraft[];
  /** Try again at this time; not a failure. */
  deferUntil?: number;
  /** Do not retry: the reason will not change by itself. */
  final?: boolean;
  /** Teach these agents this. */
  teach?: Array<{ to: string; topic: string; text: string; data?: Record<string, number | string | boolean> }>;
  lesson?: { topic: string; text: string; data?: Record<string, number | string | boolean> };
  owner?: { title: string; detail: string; permission: Permission; ref: string | null };
}
export interface Verdict {
  ok: boolean;
  reason: string;
  evidence?: Evidence[];
}
export interface SocietyTool {
  id: string;
  permission: Permission;
  area: FocusArea;
  budget?: "cosmosWrites" | "engineeringRuns";
  plan?: (ctx: ToolContext) => Array<Pick<WorkStep, "id" | "title" | "input">>;
  run: (ctx: ToolContext, step: WorkStep) => ToolOutcome | Promise<ToolOutcome>;
  verify: (ctx: ToolContext) => Verdict;
}

const DAY = 86_400_000;
const MIN = 60_000;
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const str = (v: unknown): string => (typeof v === "string" ? v : "");
const measure = (label: string, value: string | number, ref?: string): Evidence => ({ kind: "measurement", label, value: String(value), ...(ref ? { ref } : {}) });
const op = (ctx: ToolContext, step: Pick<WorkStep, "id">): OpContext => ({ opId: ctx.key(step.id), by: ctx.agent.identity.key, at: ctx.now });
const regionOf = (ctx: ToolContext): CosmosRegion | undefined => findRegion(ctx.world, str(ctx.work.input.regionId));
const nameOf = (state: SocietyState, key: string | null): string => (key ? (state.agents[key]?.identity.name ?? key) : "nobody");
const children = (ctx: ToolContext): WorkItem[] => Object.values(ctx.state.work).filter((w) => w.parentId === ctx.work.id);
const chain = (ctx: ToolContext): WorkItem[] => Object.values(ctx.state.work).filter((w) => w.chainId === ctx.work.chainId);
const fromOp = (result: OpResult, extra: Partial<ToolOutcome> = {}): ToolOutcome => ({ ok: result.ok, summary: result.summary, ...(result.ok ? {} : { final: true }), ...extra });
/** The operation this work claims to have made is in the world. */
const opApplied = (ctx: ToolContext): Verdict => {
  const missing = ctx.work.steps.filter((s) => s.status === "done" && !ctx.world.applied[ctx.key(s.id)]);
  return missing.length ? { ok: false, reason: `The Cosmos has no record of: ${missing.map((s) => s.title).join(", ")}` } : { ok: true, reason: `${ctx.work.steps.length} change${ctx.work.steps.length === 1 ? "" : "s"} found in the saved Cosmos` };
};
const childrenFine = (ctx: ToolContext): Verdict => {
  const bad = children(ctx).filter((w) => w.status !== "done");
  return bad.length ? { ok: false, reason: `Handed-out work did not finish: ${bad.map((w) => `${w.title} (${w.error ?? w.status})`).join("; ")}` } : { ok: true, reason: "All handed-out work finished" };
};
const describe = (region: CosmosRegion): Evidence => ({ kind: "snapshot", label: region.name, value: `${region.structures.length} structures, ${pct(measureRegion(region).development)} developed`, ref: `region:${region.id}` });

/** Where a design lesson stops changing the designer's plans. */
const LEARNED = { resilience: 0.7, spacing: 0.6 };
/** Is there still something to learn? Repeating a lesson past this point would be chatter. */
const stillLearning = (ctx: ToolContext, what: keyof typeof LEARNED): boolean => designLessons(ctx.memory, "designer")[what] < LEARNED[what] - 1e-9;

/** What the designer has learned so far, from its own memory. */
export function designLessons(memory: SocietyMemory, designer: string): DesignLessons {
  const read = (topic: string) => memory.recall(designer, { kind: "lesson", topic }).reduce((sum, r) => sum + r.strength, 0);
  return {
    resilience: Math.min(LEARNED.resilience, BASE_LESSONS.resilience + read("design:resilience") * 0.08),
    spacing: Math.min(LEARNED.spacing, BASE_LESSONS.spacing + read("design:spacing") * 0.1),
  };
}

export const inspectDraft = (region: CosmosRegion, round: number, after: string[] = []): WorkDraft => ({
  dedupeKey: `inspect:${region.id}:${round}`,
  title: `Inspect ${region.name}`,
  purpose: "Check the built region for overlaps, buried structures and colours that disappear against what is behind them.",
  expectedOutcome: "A measured report, and corrections if something is wrong.",
  requires: "work.review",
  prefers: ["renderer"],
  basePriority: 66,
  completion: ["Every structure is measured over a full orbit"],
  verification: ["A second inspection of the saved region finds no remaining fault"],
  tool: "review.inspect",
  input: { regionId: region.id, round },
  origin: { kind: "delegation", detail: `New work in ${region.name}` },
  after,
});

/* ------------------------------ the Cosmos ------------------------------ */

const surveyRegion: SocietyTool = {
  id: "survey.region",
  permission: "cosmos.observe",
  area: "expansion",
  run(ctx) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const health = measureRegion(region);
    const kinds = (ctx.work.input.kinds as StructureKind[] | undefined) ?? health.missing.slice(0, 3);
    if (!kinds.length) return { ok: false, summary: `${region.name} needs nothing.`, final: true };
    const id = region.id;
    const base = (draft: Omit<WorkDraft, "origin" | "basePriority">): WorkDraft => ({ ...draft, basePriority: 64, origin: { kind: "delegation", detail: `Survey of ${region.name}: ${pct(health.development)} developed`, ref: ctx.work.id } });
    const wanted = kinds.map((k) => STRUCTURE_NAMES[k].toLowerCase()).join(", ");
    return {
      ok: true,
      summary: `${region.name} measured ${pct(health.development)} developed; asked for ${wanted}`,
      output: { regionId: id, before: health.development, kinds },
      evidence: [measure("Development before", pct(health.development), `region:${id}`), measure("Biodiversity", pct(health.biodiversity))],
      delegate: [
        base({
          dedupeKey: `design:${id}`,
          title: `Design ${wanted} for ${region.name}`,
          purpose: `Give the region what it lacks: ${wanted}.`,
          expectedOutcome: "A placed plan with sizes, colours and material strength.",
          requires: "cosmos.modify",
          prefers: ["designer"],
          completion: ["Every requested kind has a place in the plan"],
          verification: ["The plan is saved on the region"],
          tool: "cosmos.design",
          input: { regionId: id, kinds },
        }),
        base({
          dedupeKey: `build:${id}`,
          title: `Build the plan in ${region.name}`,
          purpose: "Turn the approved plan into structures.",
          expectedOutcome: `${kinds.length} new structures standing in ${region.name}.`,
          requires: "cosmos.create",
          prefers: ["builder"],
          completion: ["Every planned structure is standing"],
          verification: ["Each structure is found in the saved region with this work's id"],
          tool: "cosmos.build",
          input: { regionId: id },
          after: [`design:${id}`],
          estimate: { steps: kinds.length + 1, writes: kinds.length + 1 },
        }),
        { ...inspectDraft(region, 1, [`build:${id}`]) },
        base({
          dedupeKey: `govern:${id}`,
          title: `Check who did what in ${region.name}`,
          purpose: "Confirm every change was made by an agent allowed to make it, inside its limits.",
          expectedOutcome: "A verdict on the whole chain.",
          requires: "governance.audit",
          prefers: ["maat"],
          completion: ["Every item in the chain is checked against the permissions"],
          verification: ["The verdict covers the whole chain"],
          tool: "govern.chain",
          input: { regionId: id },
          after: [`inspect:${id}:1`],
        }),
        base({
          dedupeKey: `approve:${id}`,
          title: `Executive review of ${region.name}`,
          purpose: "Decide whether the region is better than it was, on the evidence.",
          expectedOutcome: "Accepted, or returned with a reason.",
          requires: "work.review",
          prefers: ["lelu", "architect"],
          completion: ["A decision is recorded"],
          verification: ["The decision cites the inspection and the governance verdict"],
          tool: "review.region",
          input: { regionId: id, before: health.development },
          after: [`govern:${id}`],
        }),
      ],
    };
  },
  verify(ctx) {
    const kids = childrenFine(ctx);
    if (!kids.ok) return kids;
    const region = regionOf(ctx);
    if (!region) return { ok: false, reason: "The region is gone." };
    const before = Number(ctx.work.output?.before ?? 0);
    const after = measureRegion(region).development;
    return { ok: after > before, reason: `${region.name} went from ${pct(before)} to ${pct(after)} developed`, evidence: [measure("Development after", pct(after), `region:${region.id}`)] };
  },
};

const found: SocietyTool = {
  id: "cosmos.found",
  permission: "cosmos.create",
  area: "expansion",
  budget: "cosmosWrites",
  async run(ctx, step) {
    const seen = ctx.world.applied[ctx.key(step.id)];
    const n = ctx.world.totals.founded;
    let name = regionName(ctx.world.seed + n * 7919 + ctx.work.attempts);
    let concept = str(ctx.work.input.concept) || "a quiet region where the first settlement grows around one bright garden world";
    let hue = Math.round(chance(ctx.world.seed, n, "hue") * 360);
    if (!seen) {
      const taken = ctx.world.regions.map((r) => `${r.name} (hue ${r.star.hue})`).join(", ") || "none yet";
      const idea = await ctx.think(
        "You design regions of a simulated cosmos. Answer with one JSON object and nothing else.",
        `Existing regions: ${taken}. Propose one new region unlike them. JSON keys: "name" (one invented word, 4-10 letters), "concept" (one plain sentence, under 140 characters, what lives or stands there), "hue" (0-359, at least 40 from the others).`,
      );
      ctx.guard();
      if (idea && /^[A-Za-zÀ-ÿ]{4,12}$/.test(str(idea.name)) && !ctx.world.regions.some((r) => r.name.toLowerCase() === str(idea.name).toLowerCase())) {
        name = str(idea.name);
        if (str(idea.concept).length > 10) concept = str(idea.concept).slice(0, 160);
        if (typeof idea.hue === "number" && idea.hue >= 0 && idea.hue < 360) hue = Math.round(idea.hue);
      }
    }
    const result = foundRegion(ctx.world, { name, concept, hue, accent: (hue + 150) % 360 }, op(ctx, step));
    if (result.ok && !result.repeated) ctx.emit("cosmos.founded", `${ctx.agent.identity.name} founded ${name}: ${concept}`, result.ref, { regionId: result.ref });
    return fromOp(result, { output: { regionId: result.ref }, evidence: [{ kind: "snapshot", label: name, value: concept, ref: `region:${result.ref}` }] });
  },
  verify(ctx) {
    const region = findRegion(ctx.world, str(ctx.work.output?.regionId));
    return region ? { ok: region.planets.length > 0, reason: `${region.name} exists with ${region.planets.length} planets` } : { ok: false, reason: "The new region is not in the saved Cosmos." };
  },
};

const design: SocietyTool = {
  id: "cosmos.design",
  permission: "cosmos.modify",
  area: "expansion",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const lessons = designLessons(ctx.memory, ctx.agent.identity.key);
    const kinds = ctx.work.input.kinds as StructureKind[];
    const plan = designPlan(region, ctx.world.tick, kinds, lessons, `Add ${kinds.join(", ")}`);
    return fromOp(planRegion(ctx.world, region.id, plan, op(ctx, step)), {
      output: { regionId: region.id, count: plan.structures.length, resilience: lessons.resilience, spacing: lessons.spacing },
      evidence: [measure("Material strength chosen", pct(lessons.resilience)), measure("Extra spacing chosen", lessons.spacing.toFixed(2))],
    });
  },
  verify(ctx) {
    const region = regionOf(ctx);
    const wanted = (ctx.work.input.kinds as StructureKind[]).length;
    const got = region?.plan?.structures.length ?? 0;
    return { ok: got === wanted, reason: `The saved plan holds ${got} of ${wanted} structures` };
  },
};

const build: SocietyTool = {
  id: "cosmos.build",
  permission: "cosmos.create",
  area: "expansion",
  budget: "cosmosWrites",
  // One step per structure, so an interruption loses at most one and repeats none.
  plan(ctx) {
    const region = regionOf(ctx);
    return (region?.plan?.structures ?? []).map((spec, i) => ({ id: `build-${i + 1}`, title: `Build ${spec.name}`, input: { spec } }));
  },
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const first = ctx.work.steps[0]?.id === step.id;
    if (first && !region.snapshots.some((s) => s.opId === ctx.work.id)) snapshotRegion(ctx.world, region, "before building", { ...op(ctx, step), opId: ctx.work.id });
    const spec = step.input.spec as Parameters<typeof buildStructure>[2];
    const result = buildStructure(ctx.world, region.id, spec, op(ctx, step));
    if (result.ok && !result.repeated) ctx.emit("cosmos.structure-built", `${ctx.agent.identity.name} built ${spec.name}`, region.id, { regionId: region.id, kind: spec.kind });
    const last = ctx.work.steps.at(-1)?.id === step.id;
    if (last && result.ok && !region.snapshots.some((s) => s.opId === `${ctx.work.id}/after`)) snapshotRegion(ctx.world, region, "after building", { ...op(ctx, step), opId: `${ctx.work.id}/after` });
    return fromOp(result, { output: { regionId: region.id }, evidence: last ? [describe(region)] : [] });
  },
  verify(ctx) {
    const region = regionOf(ctx);
    const standing = ctx.work.steps.filter((s) => region?.structures.some((x) => x.opId === ctx.key(s.id))).length;
    return { ok: ctx.work.steps.length > 0 && standing === ctx.work.steps.length, reason: `${standing} of ${ctx.work.steps.length} planned structures are standing in the saved region` };
  },
};

const inspect: SocietyTool = {
  id: "review.inspect",
  permission: "work.review",
  area: "consolidation",
  run(ctx) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const report = inspectRegion(region, ctx.world.tick);
    const round = Number(ctx.work.input.round ?? 1);
    const evidence = [measure("Structures measured", report.checked, `region:${region.id}`), measure("Smallest gap", report.minClearance), measure("Mean hue contrast", `${report.meanContrast}°`), measure("Faults", report.issues.length)];
    const output = { regionId: region.id, issues: report.issues.length, detail: report.issues.map((i) => i.detail) };
    if (!report.issues.length) return { ok: true, summary: `${region.name} passed: ${report.checked} structures, no faults`, output, evidence };
    if (round > 2) return { ok: false, summary: `${region.name} still has ${report.issues.length} faults after two corrections`, output, evidence, final: true };
    ctx.emit("review.returned", `${ctx.agent.identity.name} sent ${region.name} back: ${report.issues[0].detail}`, region.id, { issues: report.issues.length });
    const overlaps = report.issues.filter((i) => i.problem !== "low-contrast").length;
    const again = inspectDraft(region, round + 1, [`adjust:${region.id}:${round}`]);
    return {
      ok: true,
      summary: `Returned ${region.name} with ${report.issues.length} fault${report.issues.length === 1 ? "" : "s"}`,
      output,
      evidence,
      teach: overlaps && stillLearning(ctx, "spacing") ? [{ to: "designer", topic: "design:spacing", text: "Plans that put structures this close together come back from inspection; leave more room.", data: { overlaps } }] : [],
      delegate: [
        {
          dedupeKey: `adjust:${region.id}:${round}`,
          title: `Correct ${report.issues.length} fault${report.issues.length === 1 ? "" : "s"} in ${region.name}`,
          purpose: report.issues.map((i) => i.detail).join("; ").slice(0, 240),
          expectedOutcome: "The named structures no longer overlap, hide or vanish.",
          requires: "cosmos.modify",
          prefers: ["builder", "designer"],
          basePriority: 72,
          completion: ["Each named structure is changed"],
          verification: ["The next inspection measures them again"],
          tool: "cosmos.adjust",
          input: { regionId: region.id },
          origin: { kind: "review", detail: `Inspection ${round} found ${report.issues.length} faults`, ref: ctx.work.id },
        },
        again,
      ],
    };
  },
  verify(ctx) {
    const kids = childrenFine(ctx);
    if (!kids.ok) return kids;
    const region = regionOf(ctx);
    const left = region ? inspectRegion(region, ctx.world.tick).issues.length : 1;
    return { ok: left === 0, reason: left ? `${left} faults remain` : "Measured again: no faults remain" };
  },
};

const adjust: SocietyTool = {
  id: "cosmos.adjust",
  permission: "cosmos.modify",
  area: "repair",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const report = inspectRegion(region, ctx.world.tick);
    if (!report.issues.length && !ctx.world.applied[ctx.key(step.id)]) return { ok: true, summary: `${region.name} has no faults left to correct`, output: { unchanged: true } };
    return fromOp(adjustStructures(ctx.world, region.id, correctionsFor(region, report), op(ctx, step)), { output: { regionId: region.id }, evidence: [measure("Faults addressed", report.issues.length, `region:${region.id}`)] });
  },
  verify: (ctx) => (ctx.work.output?.unchanged ? { ok: true, reason: "Nothing needed changing" } : opApplied(ctx)),
};

const repair: SocietyTool = {
  id: "cosmos.repair",
  permission: "cosmos.repair",
  area: "repair",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    const structure = region?.structures.find((s) => s.id === ctx.work.input.structureId);
    if (!region || !structure) return { ok: false, summary: "The damaged structure no longer exists.", final: true };
    const before = structure.integrity;
    const key = `${ctx.work.id}/before`;
    if (!region.snapshots.some((s) => s.opId === key)) snapshotRegion(ctx.world, region, `before repairing ${structure.name}`, { ...op(ctx, step), opId: key });
    const result = repairStructure(ctx.world, region.id, structure.id, 0.12, op(ctx, step));
    if (result.ok && !result.repeated) {
      snapshotRegion(ctx.world, region, `after repairing ${structure.name}`, { ...op(ctx, step), opId: `${ctx.work.id}/after` });
      ctx.emit("cosmos.structure-repaired", `${ctx.agent.identity.name} repaired ${structure.name} (${pct(before)} to 100%)`, region.id, { regionId: region.id, structureId: structure.id });
    }
    const weather = str(ctx.work.input.weather) || "wear";
    return fromOp(result, {
      output: { regionId: region.id, structureId: structure.id },
      evidence: [measure("Integrity", result.repeated ? "100%" : `${pct(before)} to 100%`, `region:${region.id}`), measure("Material strength now", pct(structure.resilience))],
      lesson: { topic: `material:${structure.kind}`, text: `A ${structure.kind} at ${pct(Math.max(0, structure.resilience - 0.12))} strength fails under ${weather.replace("-", " ")}; reinforce it when repairing.` },
      teach: stillLearning(ctx, "resilience") ? [{ to: "designer", topic: "design:resilience", text: "Structures planned at low material strength break in storms; plan them stronger.", data: { integrity: Math.round(before * 100) } }] : [],
    });
  },
  verify(ctx) {
    const structure = regionOf(ctx)?.structures.find((s) => s.id === ctx.work.input.structureId);
    return structure && structure.integrity > 0.9 ? { ok: true, reason: `${structure.name} reads ${pct(structure.integrity)} integrity` } : { ok: false, reason: "The structure is still damaged in the saved Cosmos." };
  },
};

const restyle: SocietyTool = {
  id: "cosmos.restyle",
  permission: "cosmos.modify",
  area: "consolidation",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    // The accent that stays furthest from the star, the planets and the neighbours.
    const avoid = [region.star.hue, ...region.planets.map((p) => p.hue), ...ctx.world.regions.filter((r) => r.id !== region.id).map((r) => r.accent)];
    const score = (hue: number) => Math.min(...avoid.map((h) => hueDistance(h, hue)));
    const best = Array.from({ length: 36 }, (_, i) => i * 10).reduce((a, b) => (score(b) > score(a) ? b : a));
    const before = score(region.accent);
    return fromOp(restyleRegion(ctx.world, region.id, best, op(ctx, step)), { output: { regionId: region.id, accent: best }, evidence: [measure("Closest competing hue", `${Math.round(before)}° to ${Math.round(score(best))}°`, `region:${region.id}`)] });
  },
  verify(ctx) {
    const region = regionOf(ctx);
    return { ok: region?.accent === ctx.work.output?.accent, reason: `The saved accent is ${region?.accent}°` };
  },
};

const adorn: SocietyTool = {
  id: "cosmos.adorn",
  permission: "cosmos.create",
  area: "expansion",
  budget: "cosmosWrites",
  plan: () => [{ id: "adorn", title: "Build the piece", input: {} }],
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const kind = ctx.work.input.kind as StructureKind;
    const spec = designPlan(region, region.foundedTick, [kind], designLessons(ctx.memory, "designer"), "").structures[0];
    const result = buildStructure(ctx.world, region.id, spec, op(ctx, step));
    if (result.ok && !result.repeated) ctx.emit("cosmos.structure-built", `${ctx.agent.identity.name} built ${spec.name}`, region.id, { regionId: region.id, kind });
    return fromOp(result, { output: { regionId: region.id }, evidence: result.ok ? [describe(region)] : [], ...(result.ok ? { delegate: [inspectDraft(region, 1)] } : {}) });
  },
  verify(ctx) {
    const kids = childrenFine(ctx);
    return kids.ok ? opApplied(ctx) : kids;
  },
};

const seed: SocietyTool = {
  id: "cosmos.seed",
  permission: "cosmos.modify",
  area: "ecology",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const before = measureRegion(region).biodiversity;
    const result = seedLife(ctx.world, region.id, ctx.work.input.change as Record<string, number>, op(ctx, step));
    if (result.ok && !result.repeated) ctx.emit("cosmos.life-seeded", `${ctx.agent.identity.name}: ${result.summary}`, region.id, { regionId: region.id });
    return fromOp(result, { output: { regionId: region.id, before }, evidence: [measure("Biodiversity", `${pct(before)} to ${pct(measureRegion(region).biodiversity)}`, `region:${region.id}`)] });
  },
  verify: opApplied,
};

const studyEcology: SocietyTool = {
  id: "study.ecology",
  permission: "knowledge.share",
  area: "ecology",
  run(ctx) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const { flora, grazers, predators } = region.ecosystem;
    // The weakest link first: nothing eats if nothing grows.
    const change = flora < 0.12 ? { flora: 0.1 } : grazers < 0.05 ? { grazers: 0.05 } : predators < 0.02 ? { predators: 0.02 } : { flora: 0.05 };
    const [species, amount] = Object.entries(change)[0];
    const reading = `flora ${pct(flora)}, grazers ${pct(grazers)}, predators ${pct(predators)}`;
    return {
      ok: true,
      summary: `${region.name}: ${reading}; ${species} is the weakest link`,
      output: { regionId: region.id, species },
      evidence: [measure("Reading", reading, `region:${region.id}`)],
      lesson: { topic: `region:${region.id}`, text: `${species} was the weakest link in ${region.name}.` },
      delegate: [
        {
          dedupeKey: `seed:${region.id}`,
          title: `Introduce ${species} in ${region.name}`,
          purpose: `${species} is too low to sustain the rest (${reading}).`,
          expectedOutcome: `${species} raised by ${Math.round(amount * 100)} points.`,
          requires: "cosmos.modify",
          prefers: ["life-engineering"],
          basePriority: 62,
          completion: ["One bounded introduction is made"],
          verification: ["The change is found in the saved Cosmos"],
          tool: "cosmos.seed",
          input: { regionId: region.id, change },
          origin: { kind: "delegation", detail: `Ecology reading of ${region.name}`, ref: ctx.work.id },
        },
      ],
    };
  },
  verify: childrenFine,
};

const studyTheAnomaly: SocietyTool = {
  id: "study.anomaly",
  permission: "cosmos.observe",
  area: "expansion",
  budget: "cosmosWrites",
  async run(ctx, step) {
    const region = regionOf(ctx);
    const anomaly = region?.anomalies.find((a) => a.id === ctx.work.input.anomalyId);
    if (!region || !anomaly) return { ok: false, summary: "The anomaly is no longer there.", final: true };
    const data = `weather ${region.weather.kind} at ${pct(region.weather.intensity)}, flora ${pct(region.ecosystem.flora)}, ${region.structures.length} structures`;
    let finding = `Studied ${anomaly.text}: it coincides with ${region.weather.kind.replace("-", " ")} at ${pct(region.weather.intensity)}`;
    const idea = await ctx.think(
      "You interpret readings inside a simulated cosmos. Answer with one JSON object and nothing else.",
      `Region ${region.name}. Observed: ${anomaly.text}. Readings: ${data}. JSON key "hypothesis": one plain sentence under 160 characters that uses only these readings and says it is a hypothesis.`,
    );
    ctx.guard();
    if (idea && str(idea.hypothesis).length > 15) finding = `Studied ${anomaly.text}. ${str(idea.hypothesis).slice(0, 180)}`;
    const result = studyAnomaly(ctx.world, region.id, anomaly.id, finding, op(ctx, step));
    if (result.ok && !result.repeated) ctx.emit("cosmos.discovery", finding, region.id, { regionId: region.id });
    return fromOp(result, { output: { regionId: region.id }, evidence: [measure("Readings", data, `region:${region.id}`)], lesson: { topic: `region:${region.id}`, text: finding } });
  },
  verify: opApplied,
};

const steward: SocietyTool = {
  id: "cosmos.steward",
  permission: "cosmos.modify",
  area: "consolidation",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const result = adoptRegion(ctx.world, region.id, op(ctx, step));
    if (result.ok && !result.repeated) ctx.emit("cosmos.stewarded", `${ctx.agent.identity.name} became steward of ${region.name}`, region.id, { regionId: region.id });
    return fromOp(result, { output: { regionId: region.id } });
  },
  verify(ctx) {
    const region = regionOf(ctx);
    return { ok: region?.steward === ctx.agent.identity.key, reason: `The saved steward is ${nameOf(ctx.state, region?.steward ?? null)}` };
  },
};

const tour: SocietyTool = {
  id: "cosmos.tour",
  permission: "cosmos.modify",
  area: "consolidation",
  budget: "cosmosWrites",
  run(ctx, step) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const stops = tourOf(region, ctx.world.tick);
    return fromOp(setTour(ctx.world, region.id, stops, op(ctx, step)), { output: { regionId: region.id, stops: stops.length } });
  },
  verify: (ctx) => ({ ok: (regionOf(ctx)?.tour.length ?? 0) > 0, reason: `The saved flight has ${regionOf(ctx)?.tour.length ?? 0} stops` }),
};

const studyRegion: SocietyTool = {
  id: "study.region",
  permission: "cosmos.observe",
  area: "expansion",
  run(ctx) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const h = measureRegion(region);
    const weakest = ([["development", h.development], ["integrity", h.integrity], ["biodiversity", h.biodiversity]] as const).reduce((a, b) => (b[1] < a[1] ? b : a));
    const text = `${region.name}: ${pct(h.development)} developed, ${pct(h.integrity)} intact, ${pct(h.biodiversity)} alive. Its weakest side is ${weakest[0]}.`;
    return {
      ok: true,
      summary: text,
      output: { regionId: region.id, weakest: weakest[0] },
      evidence: [measure("Reading", text, `region:${region.id}`)],
      lesson: { topic: `region:${region.id}`, text: `Weakest side of ${region.name}: ${weakest[0]}.` },
      teach: [{ to: "researcher", topic: `region:${region.id}`, text: `${region.name} is weakest in ${weakest[0]}.` }],
    };
  },
  verify(ctx) {
    const region = regionOf(ctx);
    return { ok: !!region && !!ctx.work.output?.weakest, reason: "The reading can be repeated from the saved region" };
  },
};

/* -------------------------- review & governance -------------------------- */

const governChain: SocietyTool = {
  id: "govern.chain",
  permission: "governance.audit",
  area: "consolidation",
  run(ctx) {
    const items = chain(ctx).filter((w) => w.id !== ctx.work.id && w.assignedTo && w.steps.some((s) => s.status === "done"));
    const violations = items.filter((w) => {
      const who = ctx.state.agents[w.assignedTo!];
      return !who || !authorize(who.identity, TOOLS[w.tool].permission).allowed;
    });
    const boundary = classifyCosmosAction("develop-region", "agent");
    const ok = violations.length === 0 && boundary.allowed;
    return {
      ok: true,
      summary: ok ? `${items.length} pieces of work checked: every agent held the permission it used` : `Permission problem in ${violations.map((w) => w.title).join(", ")}`,
      output: { approved: ok, checked: items.length },
      evidence: [{ kind: "check", label: "Permissions held", value: `${items.length - violations.length} of ${items.length}` }, { kind: "check", label: "Cosmos boundary", value: `${boundary.boundary}: ${boundary.reason}` }],
    };
  },
  verify: (ctx) => ({ ok: typeof ctx.work.output?.approved === "boolean" && Number(ctx.work.output.checked) > 0, reason: `The verdict covers ${ctx.work.output?.checked ?? 0} pieces of work` }),
};

const reviewRegion: SocietyTool = {
  id: "review.region",
  permission: "work.review",
  area: "consolidation",
  run(ctx) {
    const region = regionOf(ctx);
    if (!region) return { ok: false, summary: "That region no longer exists.", final: true };
    const items = chain(ctx);
    const governed = items.find((w) => w.tool === "govern.chain")?.output;
    const inspected = items.filter((w) => w.tool === "review.inspect" && w.status === "done").at(-1);
    const before = Number(ctx.work.input.before ?? 0);
    const after = measureRegion(region).development;
    const accepted = governed?.approved === true && !!inspected && after > before;
    const because = `development ${pct(before)} to ${pct(after)}, inspection ${inspected ? "passed" : "missing"}, governance ${governed?.approved ? "clear" : "not clear"}`;
    ctx.state.decisions.push({ id: `d-${ctx.work.id}`, at: ctx.now, by: ctx.agent.identity.key, decision: `${accepted ? "Accepted" : "Returned"} the work in ${region.name}`, because, ref: ctx.work.chainId });
    return accepted
      ? { ok: true, summary: `Accepted ${region.name}: ${because}`, output: { accepted, because }, evidence: [measure("Development", `${pct(before)} to ${pct(after)}`, `region:${region.id}`)] }
      : { ok: false, summary: `Returned ${region.name}: ${because}`, output: { accepted, because }, final: true };
  },
  verify: (ctx) => ({ ok: ctx.state.decisions.some((d) => d.id === `d-${ctx.work.id}`), reason: "The decision is in the saved record" }),
};

const audit: SocietyTool = {
  id: "govern.audit",
  permission: "governance.audit",
  area: "consolidation",
  run(ctx) {
    const { state } = ctx;
    const from = { seq: state.audit.throughSeq, hash: state.audit.hash };
    const events = ctx.ports.storage.readEvents(from.seq, 5000);
    const verdict = verifyChain(events, from);
    const findings: string[] = [];
    if (!verdict.ok) findings.push(`The ledger is broken: ${verdict.reason}`);
    // Did anyone act without the permission the act needed?
    for (const e of events) {
      if (e.type !== "work.step-completed") continue;
      const actor = state.agents[e.actor]?.identity;
      const tool = TOOLS[String(e.data?.tool ?? "")];
      if (actor?.enabled && tool && !authorize(actor, tool.permission).allowed) findings.push(`${actor.name} used ${tool.id} without holding ${tool.permission}`);
    }
    const stale = Object.values(state.work).filter((w) => w.lease && w.lease.expiresAt < ctx.now);
    if (stale.length) findings.push(`${stale.length} expired leases`);
    for (const a of Object.values(state.agents)) {
      if (a.failureStreak < 5 || a.suspended) continue;
      if (mayQuarantine(ctx.agent.identity, a.identity).allowed) {
        ctx.suspend(a.identity.key, `${a.failureStreak} failures in a row`);
        findings.push(`${a.identity.name} was paused after ${a.failureStreak} failures in a row`);
      } else findings.push(`${a.identity.name} has failed ${a.failureStreak} times in a row and only the owner may pause it`);
    }
    if (verdict.ok) state.audit = { throughSeq: verdict.throughSeq, hash: verdict.hash, ok: true, at: ctx.now, findings: findings.length };
    else state.audit = { ...state.audit, ok: false, at: ctx.now, findings: findings.length };
    if (findings.length) ctx.emit("governance.finding", findings.join("; "), null, { findings: findings.length });
    return { ok: true, summary: findings.length ? findings.join("; ") : `${verdict.checked} events verified, no breach found`, output: { through: verdict.throughSeq, findings: findings.length }, evidence: [{ kind: "check", label: "Ledger", value: verdict.reason }, { kind: "check", label: "Findings", value: String(findings.length) }] };
  },
  verify: (ctx) => ({ ok: ctx.state.audit.at >= ctx.work.createdAt, reason: `The audit is saved through event ${ctx.state.audit.throughSeq}` }),
};

/** Can anyone in the society do this, and who best? Shared by SHAMAN and the executives. */
export function bestAgentFor(state: SocietyState, work: WorkItem, exclude: readonly string[] = []): { key: string; reason: string } | null {
  let best: { key: string; score: number; reason: string } | null = null;
  for (const record of Object.values(state.agents)) {
    const { identity } = record;
    if (record.suspended || exclude.includes(identity.key) || !authorize(identity, work.requires).allowed) continue;
    const wish = work.prefers.findIndex((p) => p === identity.key || p === identity.templateId);
    const load = Object.values(state.work).filter((w) => w.assignedTo === identity.key && OPEN_STATUS.includes(w.status) && w.status !== "delegated").length;
    const skill = record.skill[work.tool];
    const rate = skill && skill.ok + skill.bad > 0 ? skill.ok / (skill.ok + skill.bad) : 0.5;
    const relation = state.relationships[[work.createdBy, identity.key].sort().join("~")];
    const score = (wish >= 0 ? 40 - wish * 6 : 0) + rate * 20 + (relation?.trust ?? 0.5) * 6 - load * 7 - (identity.rank === "executive" && wish < 0 ? 15 : 0) - (identity.rank === "core" && wish < 0 ? 25 : 0);
    if (!best || score > best.score) {
      const parts = [wish >= 0 ? "it is this agent's craft" : "it holds the permission", skill ? `${skill.ok} of ${skill.ok + skill.bad} done well before` : "no record at this yet", load ? `${load} open` : "free"];
      best = { key: identity.key, score, reason: parts.join(", ") };
    }
  }
  return best;
}

const route: SocietyTool = {
  id: "route.work",
  permission: "work.route",
  area: "consolidation",
  run(ctx) {
    const waiting = Object.values(ctx.state.work).filter((w) => w.status === "queued" && !w.assignedTo);
    const lines: string[] = [];
    let unplaced = 0;
    for (const work of waiting) {
      const best = bestAgentFor(ctx.state, work, (work.input.exclude as string[] | undefined) ?? []);
      if (!best) {
        unplaced += 1;
        work.status = "blocked";
        work.error = `No agent holds "${work.requires}".`;
        ctx.emit("work.blocked", `Nobody can take "${work.title}": ${work.error}`, null, { workId: work.id });
        continue;
      }
      ctx.assign(work, best.key, best.reason);
      lines.push(`${work.title} to ${nameOf(ctx.state, best.key)}`);
    }
    return { ok: true, summary: lines.length ? `Routed ${lines.join("; ")}`.slice(0, 380) : "Nothing was waiting", output: { routed: lines.length, unplaced }, evidence: [measure("Routed", lines.length), measure("Could not be placed", unplaced)] };
  },
  verify: () => ({ ok: true, reason: "Each assignment is saved on the work itself" }),
};

const officeReview: SocietyTool = {
  id: "office.review",
  permission: "work.assign",
  area: "consolidation",
  run(ctx) {
    const { state } = ctx;
    const office = ctx.agent.identity.key;
    const members = Object.values(state.agents).filter((a) => a.identity.office === office && a.identity.key !== office);
    const keys = new Set(members.map((m) => m.identity.key));
    const items = Object.values(state.work);
    const done = items.filter((w) => w.status === "done" && w.finishedAt && w.finishedAt > ctx.now - DAY && w.assignedTo && keys.has(w.assignedTo)).length;
    const actions: string[] = [];
    // Failed work in this office gets one more chance with somebody else.
    for (const w of items.filter((x) => x.status === "failed" && x.assignedTo && keys.has(x.assignedTo) && !x.input.secondChance && !x.parentId).slice(0, 2)) {
      const other = bestAgentFor(state, w, [w.assignedTo!]);
      if (!other) continue;
      Object.assign(w, { status: "queued", attempts: 0, steps: [], error: null, finishedAt: null, output: null, nextAttemptAt: ctx.now, input: { ...w.input, secondChance: true } });
      ctx.assign(w, other.key, `the first attempt failed; ${other.reason}`);
      actions.push(`gave "${w.title}" to ${nameOf(state, other.key)}`);
    }
    // Overload: move waiting work to a colleague who can do it.
    for (const m of members) {
      const queued = items.filter((w) => w.assignedTo === m.identity.key && w.status === "queued" && w.nextAttemptAt <= ctx.now && w.steps.length === 0);
      if (queued.length < 4) continue;
      const w = queued.sort((a, b) => a.priority - b.priority)[0];
      const other = bestAgentFor(state, w, [m.identity.key]);
      if (other) {
        ctx.assign(w, other.key, `${m.identity.name} had ${queued.length} waiting`);
        actions.push(`moved "${w.title}" from ${m.identity.name} to ${nameOf(state, other.key)}`);
      }
    }
    const trouble = members.filter((m) => m.failureStreak >= 2 || m.suspended);
    const summary = `${members.length} agents, ${done} pieces finished today, ${trouble.length ? `${trouble.map((t) => t.identity.name).join(", ")} struggling` : "nobody struggling"}${actions.length ? `; ${actions.join("; ")}` : ""}`;
    if (actions.length) state.decisions.push({ id: `d-${ctx.work.id}`, at: ctx.now, by: office, decision: actions.join("; "), because: "office review", ref: ctx.work.id });
    return { ok: true, summary, output: { members: members.length, done, trouble: trouble.length, actions: actions.length }, evidence: [measure("Finished in 24 h", done), measure("Agents struggling", trouble.length)], lesson: { topic: `office:${office}`, text: trouble.length ? `Watch ${trouble.map((t) => t.identity.name).join(", ")}.` : "The office is running without trouble." } };
  },
  verify: (ctx) => ({ ok: typeof ctx.work.output?.members === "number", reason: "The review counted the office from the saved state" }),
};

const synthesise: SocietyTool = {
  id: "core.synthesise",
  permission: "work.review",
  area: "consolidation",
  run(ctx) {
    const { state, world } = ctx;
    const health = world.regions.map(measureRegion);
    const defects = health.reduce((n, h) => n + h.defects.length, 0);
    const mean = (f: (h: (typeof health)[number]) => number) => (health.length ? health.reduce((n, h) => n + f(h), 0) / health.length : 0);
    const failing = Object.values(state.work).filter((w) => w.status === "failed" && (w.finishedAt ?? 0) > ctx.now - DAY).length;
    const need: Array<[FocusArea, number, string]> = [
      ["repair", defects * 25, `${defects} structures are below safe integrity`],
      ["expansion", (1 - mean((h) => h.development)) * 60 + (world.regions.length < 3 ? 20 : 0), `regions average ${pct(mean((h) => h.development))} developed`],
      ["ecology", (1 - mean((h) => h.biodiversity)) * 45, `life averages ${pct(mean((h) => h.biodiversity))}`],
      ["consolidation", failing * 12, `${failing} pieces of work failed in the last day`],
    ];
    need.sort((a, b) => b[1] - a[1]);
    const [area, , because] = need[0];
    const changed = state.focus.area !== area;
    state.focus = { area, because, at: ctx.now, by: ctx.agent.identity.key };
    if (changed) {
      state.decisions.push({ id: `d-${ctx.work.id}`, at: ctx.now, by: ctx.agent.identity.key, decision: `The society favours ${area}`, because, ref: ctx.work.id });
      ctx.emit("society.focus", `${ctx.agent.identity.name} set the society's focus to ${area}: ${because}`, null, { area });
    }
    return { ok: true, summary: `${changed ? "Moved" : "Kept"} the focus on ${area}: ${because}`, output: { area, changed }, evidence: need.map(([a, score, why]) => measure(a, `${Math.round(score)} (${why})`)) };
  },
  verify: (ctx) => ({ ok: ctx.state.focus.area === ctx.work.output?.area, reason: `The saved focus is ${ctx.state.focus.area}` }),
};

const onboard: SocietyTool = {
  id: "forge.onboard",
  permission: "work.assign",
  area: "consolidation",
  run(ctx) {
    const newcomer = ctx.state.agents[str(ctx.work.input.agent)];
    if (!newcomer) return { ok: false, summary: "That agent is no longer registered.", final: true };
    const mentor = Object.values(ctx.state.agents)
      .filter((a) => a.identity.rank === "agent" && a.identity.key !== newcomer.identity.key && !a.suspended && ctx.memory.recall(a.identity.key, { kind: "lesson", limit: 1 }).length > 0)
      .sort((a, b) => Number(b.identity.office === newcomer.identity.office) - Number(a.identity.office === newcomer.identity.office) || b.verifiedOk - a.verifiedOk)[0];
    if (!mentor) return { ok: false, summary: "Nobody has a tested lesson yet, so nobody can mentor.", deferUntil: ctx.now + 5 * MIN };
    const lessons = ctx.memory.recall(mentor.identity.key, { kind: "lesson", limit: 1 });
    return {
      ok: true,
      summary: `${mentor.identity.name} will mentor ${newcomer.identity.name}`,
      output: { agent: newcomer.identity.key, mentor: mentor.identity.key },
      evidence: [measure("Mentor's verified work", mentor.verifiedOk)],
      delegate: [
        {
          dedupeKey: `mentor:${newcomer.identity.key}`,
          title: `Mentor ${newcomer.identity.name}`,
          purpose: "Pass on what was learned the hard way.",
          expectedOutcome: `${newcomer.identity.name} starts with one tested lesson.`,
          requires: "knowledge.share",
          assignTo: mentor.identity.key,
          basePriority: 58,
          completion: ["One lesson is sent"],
          verification: ["The lesson exists in the mentor's own memory"],
          tool: "mentor.teach",
          input: { agent: newcomer.identity.key, lesson: lessons[0]?.text ?? "" },
          origin: { kind: "delegation", detail: `${newcomer.identity.name} joined`, ref: ctx.work.id },
        },
      ],
    };
  },
  verify: childrenFine,
};

const mentor: SocietyTool = {
  id: "mentor.teach",
  permission: "knowledge.share",
  area: "consolidation",
  run(ctx) {
    const to = str(ctx.work.input.agent);
    const lesson = ctx.memory.recall(ctx.agent.identity.key, { kind: "lesson", limit: 1 })[0];
    if (!lesson) return { ok: false, summary: "There is no tested lesson to pass on yet.", deferUntil: ctx.now + 5 * MIN };
    return { ok: true, summary: `Taught ${nameOf(ctx.state, to)}: ${lesson.text}`, output: { taught: lesson.id }, teach: [{ to, topic: lesson.topic, text: lesson.text }], evidence: [{ kind: "record", label: "Lesson", value: `${lesson.text} (found true ${lesson.strength} time${lesson.strength === 1 ? "" : "s"})` }] };
  },
  verify: (ctx) => ({ ok: ctx.memory.recall(ctx.agent.identity.key, { kind: "lesson" }).some((l) => l.id === ctx.work.output?.taught), reason: "The lesson is in the mentor's own memory" }),
};

const evaluate: SocietyTool = {
  id: "forge.evaluate",
  permission: "work.review",
  area: "consolidation",
  run(ctx) {
    const people = Object.values(ctx.state.agents).filter((a) => a.identity.enabled && !a.suspended);
    const tools = [...new Set(people.flatMap((a) => Object.keys(a.skill)))].sort();
    // Craft that only one agent may practise stops the society when that agent stops.
    const single = [...new Set(tools.map((t) => TOOLS[t]?.permission).filter((p): p is Permission => !!p))].filter((p) => people.filter((a) => authorize(a.identity, p).allowed).length === 1);
    const learner = people
      .filter((a) => a.identity.rank === "agent" && a.recent.filter((r) => !r.ok).length >= 2)
      .sort((a, b) => b.failureStreak - a.failureStreak)[0];
    const weak = learner && Object.entries(learner.skill).filter(([, s]) => s.bad > 0).sort((a, b) => b[1].bad - a[1].bad)[0]?.[0];
    const teacher = weak ? people.filter((a) => a !== learner && (a.skill[weak]?.ok ?? 0) > 0 && ctx.memory.recall(a.identity.key, { kind: "lesson", limit: 1 }).length > 0).sort((a, b) => b.skill[weak].ok - a.skill[weak].ok)[0] : undefined;
    const summary = `${people.length} agents, ${tools.length} crafts in use; ${single.length ? `only one agent may ${single.join(", ")}` : "every craft has more than one agent"}${learner ? `; ${learner.identity.name} is struggling with ${weak}` : ""}`;
    return {
      ok: true,
      summary,
      output: { agents: people.length, crafts: tools.length, single },
      evidence: [measure("Crafts in use", tools.length), measure("Permissions held by one agent only", single.join(", ") || "none")],
      lesson: { topic: "workforce", text: single.length ? `The society depends on one agent for ${single.join(", ")}.` : "No craft depends on a single agent." },
      ...(teacher && learner
        ? {
            delegate: [
              {
                dedupeKey: `mentor:${learner.identity.key}`,
                title: `Coach ${learner.identity.name}`,
                purpose: `${learner.identity.name} has been failing at ${weak}.`,
                expectedOutcome: "One tested lesson passed on.",
                requires: "knowledge.share" as const,
                assignTo: teacher.identity.key,
                basePriority: 58,
                completion: ["One lesson is sent"],
                verification: ["The lesson exists in the coach's own memory"],
                tool: "mentor.teach",
                input: { agent: learner.identity.key },
                origin: { kind: "delegation" as const, detail: `Workforce evaluation: ${learner.identity.name} struggles with ${weak}`, ref: ctx.work.id },
              },
            ],
          }
        : {}),
    };
  },
  verify(ctx) {
    const kids = childrenFine(ctx);
    return kids.ok ? { ok: typeof ctx.work.output?.crafts === "number", reason: "Counted from the saved record of every agent" } : kids;
  },
};

const care: SocietyTool = {
  id: "care.check",
  permission: "work.assign",
  area: "consolidation",
  run(ctx) {
    const people = Object.values(ctx.state.agents).filter((a) => a.identity.enabled && !a.suspended);
    const strained = people.filter((a) => a.affect.label === "strained" || a.affect.label === "concerned");
    // Rest is real here: the duties of whoever keeps failing are put off, so it stops repeating the mistake.
    const rested = strained.filter((a) => a.failureStreak >= 2 && a.identity.key !== ctx.agent.identity.key);
    for (const a of rested) for (const duty of Object.keys(a.duties)) a.duties[duty] = Math.max(a.duties[duty], ctx.now + 5 * MIN);
    const mean = people.reduce((n, a) => n + a.affect.arousal, 0) / Math.max(1, people.length);
    return {
      ok: true,
      summary: `${people.length} agents looked at; ${strained.length ? strained.map((a) => `${a.identity.name} ${a.affect.label}`).join(", ") : "none strained"}${rested.length ? `; rounds put off for ${rested.map((a) => a.identity.name).join(", ")}` : ""}`,
      output: { looked: people.length, strained: strained.length, rested: rested.length },
      evidence: [measure("Mean load reading", mean.toFixed(2)), measure("Under strain", strained.length)],
      lesson: { topic: "wellbeing", text: strained.length ? `Strain shows first in ${strained[0].identity.name}.` : "The work has been spread without strain." },
    };
  },
  verify: (ctx) => ({ ok: typeof ctx.work.output?.looked === "number", reason: "Read from every agent's own record" }),
};

/* ---------------------------- keeping it alive --------------------------- */

const realityCheck: SocietyTool = {
  id: "reality.verify",
  permission: "ledger.read",
  area: "consolidation",
  run(ctx) {
    const recent = Object.values(ctx.state.work)
      .filter((w) => w.status === "done" && w.tool.startsWith("cosmos.") && w.steps.length > 0 && w.output?.unchanged !== true)
      .sort((a, b) => (b.finishedAt ?? 0) - (a.finishedAt ?? 0))
      .slice(0, 12);
    const false_ = recent.filter((w) => w.steps.some((s) => !ctx.world.applied[`${w.id}:${s.id}:${w.attempts}`]));
    if (false_.length) ctx.emit("governance.finding", `Claims without a matching change: ${false_.map((w) => w.title).join(", ")}`, null, { findings: false_.length });
    return { ok: true, summary: false_.length ? `${false_.length} of ${recent.length} claims have no matching change` : `${recent.length} finished claims match the saved Cosmos`, output: { checked: recent.length, unproven: false_.length }, evidence: [{ kind: "check", label: "Claims checked against the world", value: `${recent.length - false_.length} of ${recent.length}` }], lesson: { topic: "claims", text: false_.length ? "Some finished work could not be found in the world." : "Finished work has matched the world every time it was checked." } };
  },
  verify: (ctx) => ({ ok: typeof ctx.work.output?.checked === "number", reason: "The check read the saved Cosmos" }),
};

const backup: SocietyTool = {
  id: "continuity.backup",
  permission: "backup.write",
  area: "consolidation",
  run(ctx) {
    const name = `society-${new Date(ctx.now).toISOString().slice(0, 13).replace("T", "-")}`;
    const content = JSON.stringify({ state: { ...ctx.state, outbox: [] }, world: ctx.world });
    const { bytes } = ctx.ports.storage.saveBackup(name, content);
    return { ok: true, summary: `Saved a restorable copy, ${Math.round(bytes / 1024)} KB`, output: { name, seq: ctx.state.head.seq, regions: ctx.world.regions.length }, evidence: [measure("Size", `${Math.round(bytes / 1024)} KB`)] };
  },
  // A backup is only a backup if it can be read back.
  verify(ctx) {
    const raw = ctx.ports.storage.readBackup(str(ctx.work.output?.name));
    if (!raw) return { ok: false, reason: "The copy cannot be read back." };
    try {
      const copy = JSON.parse(raw) as { state: SocietyState; world: CosmosWorld };
      const ok = copy.world.regions.length === ctx.work.output?.regions && Object.keys(copy.state.agents).length > 0;
      return { ok, reason: `Read back: ${Object.keys(copy.state.agents).length} agents and ${copy.world.regions.length} regions` };
    } catch {
      return { ok: false, reason: "The copy is not readable JSON." };
    }
  },
};

const resources: SocietyTool = {
  id: "resource.measure",
  permission: "society.observe",
  area: "consolidation",
  run(ctx) {
    const m = ctx.ports.metrics?.();
    if (!m) return { ok: false, summary: "This host reports no metrics.", final: true };
    const open = Object.values(ctx.state.work).filter((w) => OPEN_STATUS.includes(w.status)).length;
    const store = ctx.ports.storage.health();
    const worries = [
      ...(m.rssMb > 1500 ? [`memory at ${m.rssMb} MB`] : []),
      ...(m.freeDiskMb !== null && m.freeDiskMb < 1024 ? [`only ${m.freeDiskMb} MB of disk left`] : []),
      ...(m.loadPerCore > 1.5 ? [`load ${m.loadPerCore.toFixed(1)} per core`] : []),
      ...(open > ctx.limits.openWork * 0.8 ? [`${open} pieces of open work`] : []),
      ...(store.durable ? [] : ["storage is not durable"]),
    ];
    if (worries.length) ctx.emit("resource.warning", `Resources need attention: ${worries.join(", ")}`, null, { worries: worries.length });
    return {
      ok: true,
      summary: worries.length ? `Watch ${worries.join(", ")}` : `Healthy: ${m.rssMb} MB memory, load ${m.loadPerCore.toFixed(2)} per core, ${open} open`,
      output: { ...m, open, storeMb: Math.round(store.bytes / 1048576) },
      evidence: [measure("Memory", `${m.rssMb} MB`), measure("Free disk", m.freeDiskMb === null ? "not reported" : `${m.freeDiskMb} MB`), measure("Load per core", m.loadPerCore.toFixed(2)), measure("Society storage", `${Math.round(store.bytes / 1024)} KB`)],
      lesson: { topic: "resources", text: worries.length ? `Seen under pressure: ${worries.join(", ")}.` : "The host has had room to spare." },
    };
  },
  verify: (ctx) => ({ ok: typeof ctx.work.output?.rssMb === "number", reason: "The numbers came from the host" }),
};

const forecast: SocietyTool = {
  id: "trend.forecast",
  permission: "cosmos.observe",
  area: "consolidation",
  run(ctx) {
    const { state, world } = ctx;
    const metric = "mean development";
    const current = world.regions.length ? world.regions.reduce((n, r) => n + measureRegion(r).development, 0) / world.regions.length : 0;
    // First settle what was predicted, then predict again with the error in mind.
    const due = state.forecasts.filter((f) => f.metric === metric && f.actual === null && f.dueAt <= ctx.now);
    for (const f of due) {
      f.actual = Math.round(current * 1000) / 1000;
      f.error = Math.round((f.actual - f.expected) * 1000) / 1000;
    }
    const settled = state.forecasts.filter((f) => f.metric === metric && f.error !== null).slice(-5);
    const bias = settled.length ? settled.reduce((n, f) => n + (f.error ?? 0), 0) / settled.length : 0;
    const past = state.forecasts.filter((f) => f.metric === metric && f.actual !== null);
    const drift = past.length >= 2 ? (past.at(-1)!.actual! - past.at(-2)!.actual!) : 0.02;
    const expected = Math.max(0, Math.min(1, Math.round((current + drift + bias * 0.5) * 1000) / 1000));
    if (!state.forecasts.some((f) => f.at === ctx.work.createdAt)) state.forecasts = [...state.forecasts, { at: ctx.work.createdAt, by: ctx.agent.identity.key, metric, expected, dueAt: ctx.now + 30 * MIN, actual: null, error: null }].slice(-40);
    return {
      ok: true,
      summary: `Expects ${metric} to move from ${pct(current)} to ${pct(expected)}${due.length ? `; the last forecast missed by ${Math.abs(Math.round((due.at(-1)!.error ?? 0) * 100))} points` : ""}`,
      output: { current, expected, settled: due.length },
      evidence: [measure("Now", pct(current)), measure("Correction from past errors", `${(bias * 50).toFixed(1)} points`)],
      lesson: due.length ? { topic: "forecast", text: `Forecasts of ${metric} have been ${bias > 0.01 ? "too low" : bias < -0.01 ? "too high" : "close"}.` } : undefined,
    };
  },
  verify: (ctx) => ({ ok: ctx.state.forecasts.some((f) => f.at === ctx.work.createdAt), reason: "The forecast is saved and will be scored when it is due" }),
};

const chronicle: SocietyTool = {
  id: "chronicle.write",
  permission: "ledger.read",
  area: "consolidation",
  run(ctx) {
    const last = ctx.state.chronicle.at(-1)?.toSeq ?? 0;
    const events = ctx.ports.storage.readEvents(last, 3000);
    const count = (type: string) => events.filter((e) => e.type === type).length;
    const parts = [
      [count("cosmos.founded"), "region founded", "regions founded"],
      [count("cosmos.structure-built"), "structure built", "structures built"],
      [count("cosmos.structure-repaired"), "repair", "repairs"],
      [count("cosmos.discovery"), "discovery", "discoveries"],
      [count("work.completed"), "piece of work verified", "pieces of work verified"],
      [count("work.failed"), "failure", "failures"],
      [count("agent.enrolled"), "agent joined", "agents joined"],
    ] as const;
    const text = parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(", ") || "Nothing finished in this period";
    const toSeq = events.at(-1)?.seq ?? last;
    if (!ctx.state.chronicle.some((c) => c.fromSeq === last + 1)) ctx.state.chronicle = [...ctx.state.chronicle, { at: ctx.now, fromSeq: last + 1, toSeq, text, by: ctx.agent.identity.key }].slice(-60);
    return { ok: true, summary: text, output: { fromSeq: last + 1, toSeq }, evidence: [{ kind: "record", label: "Events read", value: `${events.length} (${last + 1} to ${toSeq})`, ref: `event:${toSeq}` }] };
  },
  verify: (ctx) => ({ ok: ctx.state.chronicle.some((c) => c.fromSeq === ctx.work.output?.fromSeq), reason: "The entry is saved with the events it counted" }),
};

/* ------------------------------ engineering ------------------------------ */

const scan: SocietyTool = {
  id: "engineering.scan",
  permission: "repo.read",
  area: "engineering",
  async run(ctx) {
    const port = ctx.ports.engineering;
    const able = port?.available() ?? { ok: false, reason: "This host has no engineering tools." };
    if (!port || !able.ok) return { ok: false, summary: able.reason, final: true };
    const findings = await port.scan(ctx.signal);
    ctx.guard();
    const tried = new Set(ctx.memory.recall(ctx.agent.identity.key, { kind: "decision" }).map((r) => r.topic));
    const next = findings.find((f) => f.repairable && !tried.has(`finding:${f.id}`));
    const evidence = [measure("Findings in the source", findings.length), measure("Mechanically repairable", findings.filter((f) => f.repairable).length)];
    if (!next) return { ok: true, summary: `${findings.length} findings, none new that can be repaired safely`, output: { findings: findings.length }, evidence };
    ctx.memory.remember(ctx.agent.identity.key, ctx.agent.identity.key, { kind: "decision", topic: `finding:${next.id}`, text: `Chose to repair ${next.rule} in ${next.file}`, at: ctx.now, source: ctx.work.id });
    const about = `${next.message} (${next.file}:${next.line})`;
    const common = { basePriority: 58, origin: { kind: "delegation" as const, detail: `Source scan: ${about}`, ref: ctx.work.id } };
    return {
      ok: true,
      summary: `Chose one of ${findings.length} findings: ${about}`,
      output: { findings: findings.length, chosen: next.id },
      evidence,
      delegate: [
        {
          ...common,
          dedupeKey: `repair:${next.id}`,
          title: `Repair ${next.rule} in ${next.file.split("/").at(-1)}`,
          purpose: about,
          expectedOutcome: "The finding is gone and every check still passes, in an isolated copy.",
          requires: "engineering.isolated",
          prefers: ["engineer", "builder"],
          completion: ["The finding no longer appears", "Typecheck and related tests pass"],
          verification: ["The saved patch exists and its checks are green"],
          tool: "engineering.repair",
          input: { finding: next },
          estimate: { steps: 1, writes: 0 },
          maxAttempts: 2,
        },
        {
          ...common,
          dedupeKey: `patch-govern:${next.id}`,
          title: `Check the patch to ${next.file.split("/").at(-1)}`,
          purpose: "Make sure the change stays small, stays out of protected files and does not touch governance.",
          expectedOutcome: "Cleared, or refused with a reason.",
          requires: "governance.audit",
          prefers: ["maat"],
          completion: ["Every changed file is checked"],
          verification: ["The verdict is saved"],
          tool: "govern.patch",
          input: { file: next.file },
          after: [`repair:${next.id}`],
        },
        {
          ...common,
          dedupeKey: `patch-review:${next.id}`,
          title: `Put the patch to ${next.file.split("/").at(-1)} before the owner`,
          purpose: "Only the owner applies code. Prepare the decision with its evidence.",
          expectedOutcome: "A reviewable change waiting for the owner.",
          requires: "work.review",
          prefers: ["engineering"],
          completion: ["The request carries the patch and its checks"],
          verification: ["The request is saved"],
          tool: "review.patch",
          input: {},
          after: [`patch-govern:${next.id}`],
        },
      ],
    };
  },
  verify: childrenFine,
};

const repairCode: SocietyTool = {
  id: "engineering.repair",
  permission: "engineering.isolated",
  area: "engineering",
  budget: "engineeringRuns",
  async run(ctx) {
    const port = ctx.ports.engineering;
    const able = port?.available() ?? { ok: false, reason: "This host has no engineering tools." };
    if (!port || !able.ok) return { ok: false, summary: able.reason, final: true };
    const result = await port.repair(ctx.work.input.finding as RepoFinding, ctx.work.id, ctx.signal);
    ctx.guard();
    const evidence: Evidence[] = [measure("Findings of this kind", `${result.before} to ${result.after}`), ...result.checks.map((c): Evidence => ({ kind: "check", label: c.name, value: `${c.ok ? "passed" : "failed"} in ${(c.ms / 1000).toFixed(1)} s${c.ok ? "" : `: ${c.detail.slice(0, 160)}`}` }))];
    if (!result.ok) return { ok: false, summary: result.summary, evidence };
    ctx.ports.storage.savePatch(ctx.work.id, result.patch);
    ctx.emit("engineering.patch-ready", `${ctx.agent.identity.name} repaired a finding in an isolated copy: ${result.summary}`, null, { files: result.files, patch: ctx.work.id });
    return { ok: true, summary: result.summary, output: { patch: ctx.work.id, files: result.files, checks: result.checks }, evidence: [...evidence, { kind: "patch", label: "Patch", value: result.files.join(", "), ref: `patch:${ctx.work.id}` }], lesson: { topic: "engineering", text: "Small mechanical repairs pass when only the reported line changes." } };
  },
  verify(ctx) {
    const patch = ctx.ports.storage.readPatch(ctx.work.id);
    const checks = (ctx.work.output?.checks as Array<{ ok: boolean }> | undefined) ?? [];
    return { ok: !!patch && checks.length > 0 && checks.every((c) => c.ok), reason: patch ? `The patch is saved and ${checks.length} checks passed` : "There is no saved patch." };
  },
};

/** Files no agent may change, whatever the change is. */
const SELF_PROTECTED = /^(src\/core\/society\/|src\/core\/access\/|src\/core\/autonomy\/|plugins\/(society|accessGate|requestGuard|engineer)|\.github\/|deploy\/|CLAUDE\.md|AGENTS\.md)/;

const governPatch: SocietyTool = {
  id: "govern.patch",
  permission: "governance.audit",
  area: "engineering",
  run(ctx) {
    const repairWork = chain(ctx).find((w) => w.tool === "engineering.repair" && w.status === "done");
    const files = (repairWork?.output?.files as string[] | undefined) ?? [];
    const patch = repairWork ? ctx.ports.storage.readPatch(repairWork.id) : null;
    const changed = (patch ?? "").split("\n").filter((l) => /^[+-](?![+-])/.test(l)).length;
    const problems = [
      ...(patch ? [] : ["there is no patch"]),
      ...files.filter((f) => SELF_PROTECTED.test(f)).map((f) => `${f} belongs to governance`),
      ...files.map((f) => isProtectedTarget(f)).filter((p) => p.protected).map((p) => p.reason),
      ...(changed > 40 ? [`${changed} changed lines is more than a small repair`] : []),
      ...(files.some((f) => f !== ctx.work.input.file) ? ["it changes a file nobody asked about"] : []),
    ];
    return problems.length
      ? { ok: false, summary: `Refused the patch: ${problems.join("; ")}`, final: true }
      : { ok: true, summary: `Cleared: ${changed} changed lines in ${files.join(", ")}, nothing protected`, output: { cleared: true, patch: repairWork!.id }, evidence: [measure("Changed lines", changed), { kind: "check", label: "Protected files touched", value: "0" }] };
  },
  verify: (ctx) => ({ ok: ctx.work.output?.cleared === true, reason: "The verdict is saved" }),
};

const reviewPatch: SocietyTool = {
  id: "review.patch",
  permission: "work.review",
  area: "engineering",
  run(ctx) {
    const items = chain(ctx);
    const repairWork = items.find((w) => w.tool === "engineering.repair" && w.status === "done");
    const cleared = items.some((w) => w.tool === "govern.patch" && w.output?.cleared === true);
    if (!repairWork || !cleared) return { ok: false, summary: "The patch has not been cleared, so it does not go to the owner.", final: true };
    return {
      ok: true,
      summary: `Put before the owner: ${repairWork.title}`,
      output: { patch: repairWork.id },
      evidence: repairWork.evidence,
      owner: { title: repairWork.title, detail: `${repairWork.purpose}. ${repairWork.outcome ?? ""}`, permission: "engineering.apply", ref: `patch:${repairWork.id}` },
    };
  },
  verify: (ctx) => ({ ok: ctx.state.approvals.some((a) => a.workId === ctx.work.id), reason: "The request is saved and waiting for the owner" }),
};

export const TOOLS: Record<string, SocietyTool> = Object.fromEntries(
  [surveyRegion, found, design, build, inspect, adjust, repair, restyle, adorn, seed, studyEcology, studyTheAnomaly, steward, tour, studyRegion, governChain, reviewRegion, audit, route, officeReview, synthesise, onboard, mentor, evaluate, care, realityCheck, backup, resources, forecast, chronicle, scan, repairCode, governPatch, reviewPatch, ...GAUNTLET_TOOLS].map((t) => [t.id, t]),
);
