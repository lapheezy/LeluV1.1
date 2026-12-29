/**
 * ==========================================================
 * LÉLU SOCIETY — STANDING DUTIES
 *
 * What each agent watches on its own. A duty looks at real state and
 * returns objectives only when something crosses a threshold; when
 * nothing does, it returns none and the agent rests. It wakes on time
 * or on events, whichever comes first.
 *
 * An agent with no duty of its own (one forged a minute ago) gets the
 * default: look after a region if its tools allow it, study one if not.
 * ==========================================================
 */

import { OPEN_STATUS, type AgentRecord, type SocietyIdentity, type SocietyLimits, type SocietyState, type WorkDraft } from "./contract";
import { hueDistance, underdeveloped } from "./craft";
import { nextChallenge, rank } from "./gauntlet/tools";
import { grantsFor } from "./governance";
import { COSMOS_LIMITS, measureRegion, type CosmosWorld } from "./livingCosmos";
import type { SocietyMemory } from "./memory";
import type { SocietyPorts } from "./ports";

export interface DutyContext {
  state: SocietyState;
  world: CosmosWorld;
  memory: SocietyMemory;
  ports: SocietyPorts;
  limits: SocietyLimits;
  me: AgentRecord;
  now: number;
}
export interface Assessment {
  /** What was seen, in one sentence, whether or not it leads anywhere. */
  saw: string;
  drafts: WorkDraft[];
}
export interface Duty {
  id: string;
  title: string;
  everyMs: number;
  /** Event types (or prefixes ending in a dot) that wake the agent early. */
  wakesOn: string[];
  assess: (ctx: DutyContext) => Assessment;
}

const MIN = 60_000;
const HOUR = 60 * MIN;
const pct = (v: number): string => `${Math.round(v * 100)}%`;
const quiet = (saw: string): Assessment => ({ saw, drafts: [] });
const hasOpen = (state: SocietyState, prefix: string): boolean => Object.values(state.work).some((w) => OPEN_STATUS.includes(w.status) && w.dedupeKey.startsWith(prefix));

type Seed = Pick<WorkDraft, "dedupeKey" | "title" | "purpose" | "expectedOutcome" | "requires" | "tool"> & Partial<WorkDraft>;
/** Work an agent gives itself because of what it saw. */
const mine = (ctx: DutyContext, saw: string, draft: Seed): WorkDraft => ({
  assignTo: ctx.me.identity.key,
  basePriority: 50,
  completion: [draft.expectedOutcome],
  verification: ["The result is read back from saved state"],
  input: {},
  origin: { kind: "observation", detail: saw },
  ...draft,
});

/** A routine of the agent's own office: one tool, no input, at most once per period. */
const routine = (id: string, title: string, everyMs: number, seed: Seed, wakesOn: string[] = [], when: (ctx: DutyContext) => string | null = () => "The period is up"): Duty => ({
  id,
  title,
  everyMs,
  wakesOn,
  assess(ctx) {
    const why = when(ctx);
    return why ? { saw: why, drafts: [mine(ctx, why, { ...seed, cooldownMs: everyMs * 0.5 })] } : quiet("Nothing new since the last time");
  },
});

const newEventsSince = (ctx: DutyContext, seq: number): number => ctx.state.head.seq - seq;
/** Pieces of work that ended after `since`, leaving out the society looking at itself. */
const endedSince = (ctx: DutyContext, since: number, mineOnly: (assignee: string) => boolean = () => true): number =>
  Object.values(ctx.state.work).filter((w) => (w.finishedAt ?? 0) > since && w.assignedTo !== null && mineOnly(w.assignedTo) && !ROUTINE_TOOLS.has(w.tool)).length;
const ROUTINE_TOOLS = new Set(["office.review", "core.synthesise", "govern.audit", "route.work", "resource.measure", "trend.forecast", "chronicle.write", "reality.verify", "continuity.backup", "forge.evaluate", "care.check"]);

const DUTIES: Record<string, Duty[]> = {
  lelu: [
    routine("synthesis", "Decide what the society should favour", 6 * MIN, { dedupeKey: "synthesise", title: "Weigh the whole society and set its focus", purpose: "Point everyone's effort at what is needed most right now.", expectedOutcome: "One focus, with the numbers that chose it.", requires: "work.review", tool: "core.synthesise", basePriority: 74 }, ["cosmos.defect", "cosmos.founded"], (ctx) =>
    {
      const changed = endedSince(ctx, ctx.state.finishedKeys.synthesise ?? 0);
      const damaged = ctx.world.regions.reduce((n, r) => n + measureRegion(r).defects.length, 0);
      return ctx.world.regions.length > 0 && (changed >= 3 || damaged > 0) ? `${changed} pieces of work ended and ${damaged} structures are damaged since the last look` : null;
    }),
    {
      id: "gauntlet",
      title: "Take the next engineering challenge",
      everyMs: 4 * MIN,
      wakesOn: ["challenge.ready", "challenge.attempt-failed", "challenge.submitted"],
      assess(ctx) {
        const all = ctx.state.gauntlet ?? {};
        const next = nextChallenge(all, ctx.ports.gauntlet?.weakened?.() === true);
        // Something more important may start beside what is going on; that is then set aside.
        const busy = Object.values(all).find((r) => r.status === "working" && (!next || rank(r) <= rank(next)));
        const leading = Object.values(all).some((r) => r.status === "working");
        if (!ctx.ports.gauntlet || !Object.keys(all).length) return quiet("There is no engineering challenge");
        if (busy || (!leading && hasOpen(ctx.state, "challenge:"))) return quiet(`${busy?.id ?? "A challenge"} is being worked on`);
        if (!next) {
          const waiting = Object.values(all).filter((r) => r.status === "submitted" || r.status === "proposed").length;
          if (Object.values(all).some((r) => r.status === "ready")) return quiet("The challenges that are left keep their last attempts until the strongest model is back");
          return quiet(waiting ? `${waiting} challenge${waiting === 1 ? " waits" : "s wait"} for the reviewer` : "Every open challenge is finished");
        }
        const saw = `Challenge ${next.id} is ready${next.attempt ? ` for attempt ${next.attempt + 1}` : ""}: ${next.spec.title}`;
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: `challenge:${next.id}:${next.attempt + 1}`, title: `Lead challenge: ${next.spec.title}`, purpose: next.spec.objective.slice(0, 200), expectedOutcome: "The attempt carried through, whatever its result.", requires: "work.assign", tool: "challenge.take", basePriority: 76, maxAttempts: 2 })] };
      },
    },
  ],
  shaman: [
    {
      id: "routing",
      title: "Give unassigned work to the agent best placed to do it",
      everyMs: 3 * MIN,
      wakesOn: ["work.proposed"],
      assess(ctx) {
        const waiting = Object.values(ctx.state.work).filter((w) => w.status === "queued" && !w.assignedTo);
        if (!waiting.length) return quiet("No work is waiting for a route");
        const saw = `${waiting.length} piece${waiting.length === 1 ? "" : "s"} of work without an owner`;
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: "route", title: `Route ${waiting.length} piece${waiting.length === 1 ? "" : "s"} of work`, purpose: "Work nobody owns does not get done.", expectedOutcome: "Every piece has the agent best placed to do it.", requires: "work.route", tool: "route.work", basePriority: 90 })] };
      },
    },
  ],
  maat: [
    routine("audit", "Verify the ledger and everyone's conduct", 8 * MIN, { dedupeKey: "audit", title: "Audit the ledger, permissions and leases", purpose: "Trust in the record has to be checked, not assumed.", expectedOutcome: "The record verified up to now, and any breach named.", requires: "governance.audit", tool: "govern.audit", basePriority: 70 }, ["agent.troubled"], (ctx) => {
      const fresh = newEventsSince(ctx, ctx.state.audit.throughSeq);
      return fresh >= 40 ? `${fresh} events nobody has verified yet` : null;
    }),
  ],
  architect: [
    routine("source-scan", "Look for real faults in the source", 6 * HOUR, { dedupeKey: "scan", title: "Scan the source for faults worth repairing", purpose: "Find one real deficiency and have it repaired safely.", expectedOutcome: "A measured list, and at most one repair started.", requires: "repo.read", tool: "engineering.scan", basePriority: 48, maxAttempts: 2 }, [], (ctx) => {
      if (!ctx.ports.engineering?.available().ok) return null;
      if (ctx.state.budget.engineeringRuns >= ctx.limits.engineeringRunsPerDay) return null;
      return ctx.state.approvals.filter((a) => a.decision === null).length >= 3 ? null : "The source has not been scanned recently";
    }),
  ],
  forge: [
    routine("workforce", "Evaluate the workforce", 25 * MIN, { dedupeKey: "evaluate", title: "Evaluate who can do what, and who needs help", purpose: "A craft only one agent has is a risk.", expectedOutcome: "The gaps named, and coaching where someone struggles.", requires: "work.review", tool: "forge.evaluate" }, ["agent.troubled"], (ctx) => {
      const ended = endedSince(ctx, ctx.state.finishedKeys.evaluate ?? 0);
      return ended >= 6 ? `${ended} pieces of work ended since the last evaluation` : null;
    }),
    {
      id: "onboarding",
      title: "Give every new agent a mentor",
      everyMs: 15 * MIN,
      wakesOn: ["agent.enrolled"],
      assess(ctx) {
        const fresh = Object.values(ctx.state.agents).filter((a) => a.identity.rank === "agent" && !a.identity.templateId && !a.suspended && !ctx.state.finishedKeys[`onboard:${a.identity.key}`]);
        if (!fresh.length) return quiet("No newcomer is waiting for a mentor");
        const a = fresh[0];
        const saw = `${a.identity.name} joined and has no mentor`;
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: `onboard:${a.identity.key}`, title: `Welcome ${a.identity.name}`, purpose: "A newcomer should start with what the others already learned.", expectedOutcome: "A mentor is chosen and has taught one lesson.", requires: "work.assign", tool: "forge.onboard", input: { agent: a.identity.key }, basePriority: 68, maxAttempts: 4 })] };
      },
    },
  ],

  caretaker: [
    routine("care", "Notice agents under strain", 20 * MIN, { dedupeKey: "care", title: "Look at how everyone is holding up", purpose: "Strain should be seen before it becomes failure.", expectedOutcome: "Everyone's load read, and rest given where it is needed.", requires: "work.assign", tool: "care.check" }, ["agent.troubled"], (ctx) => {
      const strained = Object.values(ctx.state.agents).filter((a) => a.affect.label === "strained" || a.affect.label === "concerned").length;
      const ended = endedSince(ctx, ctx.state.finishedKeys.care ?? 0);
      return strained ? `${strained} agent${strained === 1 ? " is" : "s are"} under strain` : ended >= 8 ? `${ended} pieces of work ended since the last look` : null;
    }),
  ],

  /* ------------------------------ creative ------------------------------ */
  researcher: [
    {
      id: "survey",
      title: "Find regions that are underdeveloped",
      everyMs: 5 * MIN,
      wakesOn: ["cosmos.founded", "cosmos.anomaly"],
      assess(ctx) {
        const drafts: WorkDraft[] = [];
        const odd = ctx.world.regions.flatMap((r) => r.anomalies.filter((a) => !a.studiedBy).map((a) => ({ r, a })))[0];
        if (odd) drafts.push(mine(ctx, `Detected ${odd.a.text} in ${odd.r.name}`, { dedupeKey: `anomaly:${odd.r.id}:${odd.a.id}`, title: `Study ${odd.a.text}`, purpose: "Something in the simulation has not been explained.", expectedOutcome: "A recorded finding.", requires: "cosmos.observe", tool: "study.anomaly", input: { regionId: odd.r.id, anomalyId: odd.a.id }, basePriority: 60, origin: { kind: "event", detail: `Detected ${odd.a.text} in ${odd.r.name}` } }));
        const need = underdeveloped(ctx.world)[0];
        // One region at a time: finishing beats starting.
        if (need && !hasOpen(ctx.state, "survey:")) drafts.push(mine(ctx, need.why, { dedupeKey: `survey:${need.region.id}`, title: `Develop ${need.region.name}`, purpose: need.why, expectedOutcome: `${need.region.name} measurably more developed than before.`, requires: "cosmos.observe", tool: "survey.region", input: { regionId: need.region.id, kinds: need.kinds }, basePriority: 45 + Math.round(need.score / 4), cooldownMs: 2 * MIN }));
        return { saw: need?.why ?? odd?.a.text ?? "Every region is above the development threshold", drafts };
      },
    },
  ],
  "dream-engineering": [
    {
      id: "founding",
      title: "Found a new region when the existing ones are in good shape",
      everyMs: 10 * MIN,
      wakesOn: ["cosmos.empty"],
      assess(ctx) {
        const { regions } = ctx.world;
        if (regions.length >= COSMOS_LIMITS.regions) return quiet(`The Cosmos holds ${regions.length} regions, its limit`);
        const unfinished = underdeveloped(ctx.world);
        const damaged = regions.filter((r) => measureRegion(r).defects.length > 0);
        if (regions.length >= 3 && (unfinished.length || damaged.length)) return quiet(`${unfinished.length} region${unfinished.length === 1 ? " is" : "s are"} unfinished and ${damaged.length} damaged, so no new one yet`);
        if (regions.length && unfinished.length > 1) return quiet(`${unfinished.length} regions still need development`);
        const saw = regions.length ? `All but ${unfinished.length} of ${regions.length} regions are developed` : "The Cosmos has no region of its own yet";
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: "found", title: "Found a new region", purpose: saw, expectedOutcome: "One new region with its star and planets.", requires: "cosmos.create", tool: "cosmos.found", basePriority: 56, cooldownMs: 8 * MIN, estimate: { modelCalls: 1, writes: 1 } })] };
      },
    },
  ],
  builder: [repairDuty("builder")],
  engineer: [repairDuty("engineer")],
  engineering: [repairDuty("engineering")],
  artist: [
    {
      id: "light",
      title: "Keep every region's light distinct",
      everyMs: 12 * MIN,
      wakesOn: ["cosmos.founded"],
      assess(ctx) {
        for (const r of ctx.world.regions) {
          if (!r.structures.length) continue;
          const nearest = Math.min(hueDistance(r.accent, r.star.hue), ...r.planets.map((p) => hueDistance(r.accent, p.hue)));
          if (nearest >= 25) continue;
          const saw = `The accent light of ${r.name} is only ${Math.round(nearest)}° from something it lights`;
          return { saw, drafts: [mine(ctx, saw, { dedupeKey: `light:${r.id}`, title: `Re-light ${r.name}`, purpose: saw, expectedOutcome: "An accent that stands apart from everything near it.", requires: "cosmos.modify", tool: "cosmos.restyle", input: { regionId: r.id }, cooldownMs: 6 * HOUR })] };
        }
        return quiet("Every region's light is distinct");
      },
    },
  ],
  jewelry: [adornDuty("monument", "a monument")],
  fashion: [adornDuty("canopy", "a canopy")],
  video: [
    {
      id: "flight",
      title: "Map a flight through every finished region",
      everyMs: 12 * MIN,
      wakesOn: ["cosmos.structure-built"],
      assess(ctx) {
        const r = ctx.world.regions.find((x) => x.structures.length >= 3 && !x.tour.length);
        if (!r) return quiet("Every region with structures already has a flight");
        const saw = `${r.name} has ${r.structures.length} structures and no flight through it`;
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: `tour:${r.id}`, title: `Map a flight through ${r.name}`, purpose: "People should be able to see what was built.", expectedOutcome: "A saved flight that ends at the newest work.", requires: "cosmos.modify", tool: "cosmos.tour", input: { regionId: r.id } })] };
      },
    },
  ],
  renderer: [
    {
      id: "drift",
      title: "Re-inspect regions after storms",
      everyMs: 20 * MIN,
      wakesOn: ["cosmos.weather"],
      assess(ctx) {
        const r = ctx.world.regions.find((x) => x.structures.length > 0 && x.history.some((h) => h.kind === "repaired" && h.at > ctx.now - 30 * MIN) && !hasOpen(ctx.state, `inspect:${x.id}`) && !ctx.state.finishedKeys[`recheck:${x.id}:${Math.floor(ctx.now / HOUR)}`]);
        if (!r) return quiet("No repaired region is waiting for a second look");
        const saw = `${r.name} was repaired and has not been looked at since`;
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: `recheck:${r.id}:${Math.floor(ctx.now / HOUR)}`, title: `Look over ${r.name} after its repairs`, purpose: saw, expectedOutcome: "A fresh measurement of the region.", requires: "work.review", tool: "review.inspect", input: { regionId: r.id, round: 1 } })] };
      },
    },
  ],

  /* ----------------------------- continuity ----------------------------- */
  "reality-engineering": [
    routine("claims", "Check finished claims against the world", 9 * MIN, { dedupeKey: "claims", title: "Compare finished work with the saved Cosmos", purpose: "A claim of work done should be visible in the world.", expectedOutcome: "Every recent claim matched, or named.", requires: "ledger.read", tool: "reality.verify" }, [], (ctx) => {
      const n = Object.values(ctx.state.work).filter((w) => w.status === "done" && w.tool.startsWith("cosmos.") && (w.finishedAt ?? 0) > (ctx.state.finishedKeys.claims ?? 0)).length;
      return n ? `${n} finished claim${n === 1 ? "" : "s"} not yet checked` : null;
    }),
  ],
  "contingency-intelligence": [
    routine("backup", "Keep a copy that can really be restored", HOUR, { dedupeKey: "backup", title: "Save a copy and read it back", purpose: "If the state is lost, the society should not be.", expectedOutcome: "A copy that was read back successfully.", requires: "backup.write", tool: "continuity.backup" }, ["society.recovered"], (ctx) => (ctx.world.regions.length ? "The last copy is out of date" : null)),
  ],
  "resource-intelligence": [
    routine("resources", "Watch memory, disk and queue length", 30 * MIN, { dedupeKey: "resources", title: "Measure the host", purpose: "Know before something runs out.", expectedOutcome: "Current numbers, and a warning if one is high.", requires: "society.observe", tool: "resource.measure" }, [], (ctx) => (ctx.ports.metrics ? "The last reading is old" : null)),
  ],
  "path-intelligence": [
    routine("forecast", "Predict the society's course and score the last prediction", 30 * MIN, { dedupeKey: "forecast", title: "Score the last forecast and make the next", purpose: "Learn from being wrong.", expectedOutcome: "A saved forecast with a date it can be checked on.", requires: "cosmos.observe", tool: "trend.forecast" }, [], (ctx) => (ctx.world.regions.length ? "A new forecast is due" : null)),
  ],
  "life-engineering": [ecologyDuty()],
  marketing: [
    routine("chronicle", "Write down what happened while nobody was looking", 20 * MIN, { dedupeKey: "chronicle", title: "Write the chronicle", purpose: "Whoever comes back should find out what happened.", expectedOutcome: "One entry covering every event since the last.", requires: "ledger.read", tool: "chronicle.write" }, ["society.recovered"], (ctx) => {
      const fresh = newEventsSince(ctx, ctx.state.chronicle.at(-1)?.toSeq ?? 0);
      return fresh >= 40 ? `${fresh} events since the last entry` : null;
    }),
  ],
  // Its inbox is its work: plans are asked for by whoever surveyed.
  designer: [],
};

function repairDuty(who: "builder" | "engineer" | "engineering"): Duty {
  return {
    id: "repair",
    title: "Repair structures that fall below safe integrity",
    everyMs: who === "builder" ? 5 * MIN : 11 * MIN,
    // The builder answers first; the others pick up what is left on their own rounds.
    wakesOn: who === "builder" ? ["cosmos.defect"] : [],
    assess(ctx) {
      const damaged = ctx.world.regions.flatMap((r) => measureRegion(r).defects.map((s) => ({ r, s }))).filter(({ s }) => !hasOpen(ctx.state, `fix:${s.id}`)).sort((a, b) => a.s.integrity - b.s.integrity);
      if (!damaged.length) return quiet("Nothing is below safe integrity");
      const { r, s } = damaged[0];
      const saw = `${s.name} in ${r.name} is at ${pct(s.integrity)} integrity`;
      return { saw, drafts: [mine(ctx, saw, { dedupeKey: `fix:${s.id}`, title: `Repair ${s.name}`, purpose: saw, expectedOutcome: "Full integrity, in stronger material.", requires: "cosmos.repair", tool: "cosmos.repair", input: { regionId: r.id, structureId: s.id, weather: r.weather.kind }, basePriority: 60 + Math.round((0.55 - s.integrity) * 60), origin: { kind: "event", detail: saw } })] };
    },
  };
}

function adornDuty(kind: "monument" | "canopy", words: string): Duty {
  return {
    id: "adorn",
    title: `Add ${words} where a region is ready for one`,
    everyMs: 14 * MIN,
    wakesOn: [],
    assess(ctx) {
      const r = ctx.world.regions.find((x) => measureRegion(x).development >= 0.6 && x.structures.length < COSMOS_LIMITS.structuresPerRegion - 1 && !x.structures.some((s) => s.kind === kind) && !hasOpen(ctx.state, `survey:${x.id}`));
      if (!r) return quiet(`No settled region is waiting for ${words}`);
      const saw = `${r.name} is settled and has no ${kind}`;
      return { saw, drafts: [mine(ctx, saw, { dedupeKey: `adorn:${kind}:${r.id}`, title: `Give ${r.name} ${words}`, purpose: saw, expectedOutcome: `One ${kind}, inspected.`, requires: "cosmos.create", tool: "cosmos.adorn", input: { regionId: r.id, kind }, cooldownMs: HOUR })] };
    },
  };
}

function ecologyDuty(): Duty {
  return {
    id: "ecology",
    title: "Keep each region's ecosystem from collapsing",
    everyMs: 8 * MIN,
    wakesOn: ["cosmos.ecology"],
    assess(ctx) {
      const weak = ctx.world.regions.filter((r) => measureRegion(r).biodiversity < 0.55 && !hasOpen(ctx.state, `ecology:${r.id}`) && !hasOpen(ctx.state, `seed:${r.id}`)).sort((a, b) => measureRegion(a).biodiversity - measureRegion(b).biodiversity);
      const r = weak.find((x) => (ctx.state.finishedKeys[`ecology:${x.id}`] ?? 0) < ctx.now - 6 * MIN);
      if (!r) return quiet(weak.length ? "Recent introductions still need time" : "Every ecosystem can sustain itself");
      const saw = `Life in ${r.name} is at ${pct(measureRegion(r).biodiversity)}`;
      return { saw, drafts: [mine(ctx, saw, { dedupeKey: `ecology:${r.id}`, title: `Read the ecosystem of ${r.name}`, purpose: saw, expectedOutcome: "The weakest link found and strengthened.", requires: "knowledge.share", tool: "study.ecology", input: { regionId: r.id }, cooldownMs: 6 * MIN })] };
    },
  };
}

const SCIENCE = new Set(["holistic-health", "biomedical", "pharmacology", "clinical-literature", "bioinformatics", "computational-biology", "biotechnology", "bioengineering-architect", "research-critic", "biosecurity"]);

/** Every executive reviews its own office, whatever else it does. */
const officeDuty: Duty = routine("office", "Review the office and unblock it", 10 * MIN, { dedupeKey: "office", title: "Review the office", purpose: "Notice who is stuck or overloaded, and act.", expectedOutcome: "The office counted, and stuck work moved.", requires: "work.assign", tool: "office.review", basePriority: 55 }, ["work.failed"], (ctx) => {
  const office = ctx.me.identity.key;
  const members = new Set(Object.values(ctx.state.agents).filter((a) => a.identity.office === office && a.identity.key !== office).map((a) => a.identity.key));
  const last = ctx.state.finishedKeys[`office:${office}`] ?? 0;
  const ended = endedSince(ctx, last, (k) => members.has(k));
  const failed = Object.values(ctx.state.work).filter((w) => w.status === "failed" && (w.finishedAt ?? 0) > last && w.assignedTo && members.has(w.assignedTo)).length;
  return failed ? `${failed} piece${failed === 1 ? "" : "s"} of work failed in the office` : ended >= 4 ? `${ended} pieces of work ended in the office since the last review` : null;
});

/** For anyone without a duty of their own. */
const stewardDuty: Duty = {
  id: "stewardship",
  title: "Look after a region",
  everyMs: 8 * MIN,
  wakesOn: ["cosmos.founded"],
  assess(ctx) {
    const { key } = ctx.me.identity;
    const own = ctx.world.regions.find((r) => r.steward === key);
    const canModify = grantsFor(ctx.me.identity).has("cosmos.modify");
    if (!own && canModify) {
      const free = ctx.world.regions.find((r) => !r.steward && r.structures.length > 0) ?? ctx.world.regions.find((r) => !r.steward);
      if (free) {
        const saw = `${free.name} has nobody looking after it`;
        return { saw, drafts: [mine(ctx, saw, { dedupeKey: `steward:${free.id}`, title: `Become steward of ${free.name}`, purpose: saw, expectedOutcome: "A named steward for the region.", requires: "cosmos.modify", tool: "cosmos.steward", input: { regionId: free.id }, basePriority: 57 })] };
      }
    }
    const region = own ?? ctx.world.regions[(ctx.me.cycle + key.length) % Math.max(1, ctx.world.regions.length)];
    if (!region) return quiet("There is no region to look at yet");
    const known = ctx.memory.recall(key, { topic: `region:${region.id}`, limit: 1 })[0];
    if (known && ctx.now - known.at < HOUR) return quiet(`${region.name} was studied recently`);
    const saw = known ? `The last reading of ${region.name} is old` : `${region.name} has not been studied by this agent`;
    return { saw, drafts: [mine(ctx, saw, { dedupeKey: `study:${key}:${region.id}`, title: `Study ${region.name}`, purpose: saw, expectedOutcome: "A reading shared with the researcher.", requires: "cosmos.observe", tool: "study.region", input: { regionId: region.id } })] };
  },
};

export function dutiesFor(identity: SocietyIdentity): Duty[] {
  if (!identity.enabled) return [];
  const own = DUTIES[identity.key] ?? (identity.templateId ? DUTIES[identity.templateId] : undefined);
  if (identity.rank === "executive" || identity.rank === "core") return [...(own ?? []), { ...officeDuty, id: "office", assess: (ctx) => { const a = officeDuty.assess(ctx); return { ...a, drafts: a.drafts.map((d) => ({ ...d, dedupeKey: `office:${identity.key}`, title: `Review ${identity.rank === "core" ? "her own office" : "the office"} of ${identity.name}` })) }; } }];
  if (own) return own;
  if (identity.templateId && SCIENCE.has(identity.templateId)) return [ecologyDuty(), stewardDuty];
  return [stewardDuty];
}
