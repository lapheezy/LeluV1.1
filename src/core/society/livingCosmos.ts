/**
 * ==========================================================
 * LÉLU SOCIETY — THE LIVING COSMOS (simulation)
 *
 * The state of the regions the society develops: stars, planets,
 * structures, weather, ecosystems, events and their history. It is a
 * SIMULATION, not an animation: every value here changes only in
 * `stepCosmos` or in an operation an agent performed, is saved, and
 * goes on from the same place after a restart. The 3D scene draws
 * whatever this says and decides nothing.
 *
 * DETERMINISTIC. The next state depends on (state, tick) only. Random
 * choices come from a hash of the region seed, the tick and a salt, so
 * the same state stepped twice gives the same world, and a recorded
 * run can be replayed.
 *
 * NO CATCH-UP. While the runtime is down, no simulated time passes. A
 * world that "lived" ten hours nobody computed would be invented.
 *
 * Pure: no clock, no storage, no node, no DOM.
 * ==========================================================
 */

export type WeatherKind = "calm" | "solar-wind" | "ion-storm" | "meteor-shower" | "aurora" | "stellar-rain";
export type StructureKind = "beacon" | "habitat" | "garden" | "observatory" | "bridge" | "shield" | "monument" | "canopy";
export type Terrain = "rock" | "ocean" | "ice" | "gas" | "verdant" | "crystal";
export type Vec3 = [number, number, number];

export interface CosmosPlanet {
  id: string;
  name: string;
  orbit: number;
  size: number;
  hue: number;
  terrain: Terrain;
  phase: number;
}

export interface CosmosStructure {
  id: string;
  kind: StructureKind;
  name: string;
  planetId: string | null;
  position: Vec3;
  scale: number;
  hue: number;
  /** 1 = as built, 0 = ruin. */
  integrity: number;
  /** Share of weather damage it shrugs off, 0..0.9. Better materials are learned, not given. */
  resilience: number;
  builtBy: string;
  opId: string;
  builtTick: number;
  repairs: number;
}

export interface Ecosystem {
  flora: number;
  grazers: number;
  predators: number;
}

export interface CosmosHistory {
  tick: number;
  at: number;
  kind: "founded" | "built" | "repaired" | "restyled" | "event" | "defect" | "discovery" | "stewarded" | "inspected" | "seeded";
  text: string;
  by: string | null;
  opId: string | null;
}

/** What a region looked like at a moment. Before/after pictures are drawn from these. */
export interface RegionSnapshot {
  tick: number;
  at: number;
  label: string;
  opId: string;
  hue: number;
  accent: number;
  planets: CosmosPlanet[];
  structures: Array<Pick<CosmosStructure, "id" | "kind" | "planetId" | "position" | "scale" | "hue" | "integrity">>;
}

export interface CosmosRegion {
  id: string;
  name: string;
  concept: string;
  seed: number;
  position: Vec3;
  foundedTick: number;
  foundedAt: number;
  founder: string;
  star: { hue: number; size: number; luminosity: number };
  accent: number;
  planets: CosmosPlanet[];
  structures: CosmosStructure[];
  weather: { kind: WeatherKind; intensity: number; untilTick: number };
  ecosystem: Ecosystem;
  steward: string | null;
  /** Things found in the region that nobody has studied yet. */
  anomalies: Array<{ id: string; tick: number; text: string; studiedBy: string | null }>;
  history: CosmosHistory[];
  snapshots: RegionSnapshot[];
  tour: Vec3[];
  plan: RegionPlan | null;
}

export interface RegionPlan {
  opId: string;
  by: string;
  goal: string;
  structures: Array<{ kind: StructureKind; name: string; planetId: string | null; position: Vec3; scale: number; hue: number; resilience: number }>;
}

export interface CosmosWorld {
  version: 1;
  seed: number;
  tick: number;
  regions: CosmosRegion[];
  /** Operations already applied (work id : step id) and what each one returned. */
  applied: Record<string, { tick: number; summary: string; ref: string }>;
  totals: { founded: number; built: number; repaired: number; events: number; defects: number };
}

export const COSMOS_LIMITS = {
  regions: 14,
  structuresPerRegion: 10,
  history: 80,
  snapshots: 8,
  applied: 1500,
} as const;

/** Below this a structure is a defect somebody has to deal with. */
export const DEFECT_AT = 0.55;

/* ------------------------------- chance -------------------------------- */

export function hash32(...parts: Array<number | string>): number {
  let h = 2166136261;
  for (const part of parts) {
    const text = String(part);
    for (let i = 0; i < text.length; i += 1) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
    h = Math.imul(h ^ 124, 16777619);
  }
  h ^= h >>> 15;
  h = Math.imul(h, 2246822507);
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}
/** 0..1, the same for the same parts. */
export const chance = (...parts: Array<number | string>): number => hash32(...parts) / 4294967296;
const pick = <T>(list: readonly T[], roll: number): T => list[Math.min(list.length - 1, Math.floor(roll * list.length))];
const clamp = (v: number, lo = 0, hi = 1): number => Math.max(lo, Math.min(hi, v));
const round = (v: number, places = 4): number => Math.round(v * 10 ** places) / 10 ** places;

/* ------------------------------ geometry -------------------------------- */

export const distance = (a: Vec3, b: Vec3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/**
 * Where region n goes: a golden-angle shell outside the executive
 * galaxies (which end about 20 units out) and well short of the zodiac.
 */
export function regionPosition(index: number): Vec3 {
  const angle = index * 2.399963229728653;
  const radius = 46 + (index % 5) * 7;
  const lift = ((index % 3) - 1) * 9;
  return [round(Math.cos(angle) * radius, 2), round(lift, 2), round(Math.sin(angle) * radius, 2)];
}

/** Where a planet is at a tick, relative to the star. */
export function planetPosition(planet: CosmosPlanet, tick: number): Vec3 {
  const angle = planet.phase + (tick * 0.004) / Math.sqrt(planet.orbit);
  return [Math.cos(angle) * planet.orbit, Math.sin(planet.phase * 2) * 0.35, Math.sin(angle) * planet.orbit];
}

/** A structure's place relative to the star: free-floating, or riding on its planet. */
export function structurePosition(region: Pick<CosmosRegion, "planets">, structure: Pick<CosmosStructure, "planetId" | "position">, tick: number): Vec3 {
  const planet = structure.planetId ? region.planets.find((p) => p.id === structure.planetId) : undefined;
  if (!planet) return structure.position;
  const base = planetPosition(planet, tick);
  return [base[0] + structure.position[0], base[1] + structure.position[1], base[2] + structure.position[2]];
}

/* ------------------------------- creation ------------------------------- */

export function createWorld(seed: number): CosmosWorld {
  return { version: 1, seed, tick: 0, regions: [], applied: {}, totals: { founded: 0, built: 0, repaired: 0, events: 0, defects: 0 } };
}

const TERRAINS: readonly Terrain[] = ["rock", "ocean", "ice", "gas", "verdant", "crystal"];
const NAME_A = ["Ama", "Sele", "Tefn", "Oru", "Nyx", "Kha", "Lumi", "Vela", "Isi", "Mira", "Sora", "Zephy", "Aru", "Enna"];
const NAME_B = ["ris", "nth", "ut", "ara", "eth", "olis", "une", "ora", "iel", "wen", "atha", "emi"];
/** A name for region `seed`, used when no better one is proposed. */
export function regionName(seed: number): string {
  return `${pick(NAME_A, chance(seed, "name-a"))}${pick(NAME_B, chance(seed, "name-b"))}`;
}

export interface FoundInput {
  name: string;
  concept: string;
  hue: number;
  accent: number;
}

/* ------------------------------ operations ------------------------------ */

export interface OpContext {
  /** Work id + step id. The same operation applied twice changes the world once. */
  opId: string;
  by: string;
  at: number;
}
export interface OpResult {
  ok: boolean;
  summary: string;
  ref: string;
  /** True when the world already contained this operation. */
  repeated: boolean;
}

export const findRegion = (world: CosmosWorld, id: string): CosmosRegion | undefined => world.regions.find((r) => r.id === id);

function already(world: CosmosWorld, op: OpContext): OpResult | null {
  const done = world.applied[op.opId];
  return done ? { ok: true, summary: done.summary, ref: done.ref, repeated: true } : null;
}
function applied(world: CosmosWorld, op: OpContext, summary: string, ref: string): OpResult {
  world.applied[op.opId] = { tick: world.tick, summary, ref };
  const keys = Object.keys(world.applied);
  if (keys.length > COSMOS_LIMITS.applied) for (const key of keys.slice(0, keys.length - COSMOS_LIMITS.applied)) delete world.applied[key];
  return { ok: true, summary, ref, repeated: false };
}
const refused = (summary: string): OpResult => ({ ok: false, summary, ref: "", repeated: false });

function note(region: CosmosRegion, tick: number, at: number, kind: CosmosHistory["kind"], text: string, by: string | null = null, opId: string | null = null): void {
  region.history.push({ tick, at, kind, text, by, opId });
  if (region.history.length > COSMOS_LIMITS.history) region.history = [region.history[0], ...region.history.slice(-(COSMOS_LIMITS.history - 1))];
}

export function snapshotRegion(world: CosmosWorld, region: CosmosRegion, label: string, op: OpContext): void {
  region.snapshots.push({
    tick: world.tick,
    at: op.at,
    label,
    opId: op.opId,
    hue: region.star.hue,
    accent: region.accent,
    planets: region.planets.map((p) => ({ ...p })),
    structures: region.structures.map((s) => ({ id: s.id, kind: s.kind, planetId: s.planetId, position: [...s.position] as Vec3, scale: s.scale, hue: s.hue, integrity: s.integrity })),
  });
  if (region.snapshots.length > COSMOS_LIMITS.snapshots) region.snapshots.splice(1, region.snapshots.length - COSMOS_LIMITS.snapshots);
}

export function foundRegion(world: CosmosWorld, input: FoundInput, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  if (world.regions.length >= COSMOS_LIMITS.regions) return refused(`The Cosmos already holds ${COSMOS_LIMITS.regions} developed regions, its limit.`);
  if (world.regions.some((r) => r.name.toLowerCase() === input.name.toLowerCase())) return refused(`A region named ${input.name} already exists.`);
  const index = world.totals.founded;
  const seed = hash32(world.seed, "region", index);
  const count = 2 + Math.floor(chance(seed, "planets") * 3);
  const planets: CosmosPlanet[] = Array.from({ length: count }, (_, i) => ({
    id: `p${i + 1}`,
    name: `${input.name} ${["I", "II", "III", "IV"][i]}`,
    orbit: round(2.2 + i * 1.45 + chance(seed, "orbit", i) * 0.4, 2),
    size: round(0.28 + chance(seed, "size", i) * 0.34, 2),
    hue: Math.round((input.hue + 40 + chance(seed, "hue", i) * 160) % 360),
    terrain: pick(TERRAINS, chance(seed, "terrain", i)),
    phase: round(chance(seed, "phase", i) * Math.PI * 2, 3),
  }));
  const region: CosmosRegion = {
    id: `region-${index + 1}`,
    name: input.name,
    concept: input.concept,
    seed,
    position: regionPosition(index),
    foundedTick: world.tick,
    foundedAt: op.at,
    founder: op.by,
    star: { hue: Math.round(input.hue) % 360, size: round(0.7 + chance(seed, "star") * 0.5, 2), luminosity: round(0.6 + chance(seed, "lum") * 0.4, 2) },
    accent: Math.round(input.accent) % 360,
    planets,
    structures: [],
    weather: { kind: "calm", intensity: 0, untilTick: world.tick + 30 },
    ecosystem: { flora: 0.12, grazers: 0.03, predators: 0.01 },
    steward: null,
    anomalies: [],
    history: [],
    snapshots: [],
    tour: [],
    plan: null,
  };
  note(region, world.tick, op.at, "founded", `Founded with ${count} planets: ${input.concept}`, op.by, op.opId);
  world.regions.push(region);
  world.totals.founded += 1;
  snapshotRegion(world, region, "founded", op);
  return applied(world, op, `Founded ${region.name} with ${count} planets`, region.id);
}

export function planRegion(world: CosmosWorld, regionId: string, plan: Omit<RegionPlan, "opId" | "by">, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  region.plan = { ...plan, opId: op.opId, by: op.by };
  return applied(world, op, `Planned ${plan.structures.length} structures for ${region.name}`, region.id);
}

export function buildStructure(world: CosmosWorld, regionId: string, spec: RegionPlan["structures"][number], op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  if (region.structures.length >= COSMOS_LIMITS.structuresPerRegion) return refused(`${region.name} already holds ${COSMOS_LIMITS.structuresPerRegion} structures, its limit.`);
  world.totals.built += 1;
  const structure: CosmosStructure = {
    ...spec,
    id: `s${world.totals.built}`,
    resilience: clamp(spec.resilience, 0, 0.9),
    integrity: 1,
    builtBy: op.by,
    opId: op.opId,
    builtTick: world.tick,
    repairs: 0,
  };
  region.structures.push(structure);
  note(region, world.tick, op.at, "built", `Built ${structure.name} (${structure.kind})`, op.by, op.opId);
  return applied(world, op, `Built ${structure.name} in ${region.name}`, region.id);
}

export function repairStructure(world: CosmosWorld, regionId: string, structureId: string, reinforce: number, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  const structure = region?.structures.find((s) => s.id === structureId);
  if (!region || !structure) return refused(`There is no structure ${structureId} in ${regionId}.`);
  const before = structure.integrity;
  structure.integrity = 1;
  structure.repairs += 1;
  structure.resilience = round(clamp(structure.resilience + reinforce, 0, 0.9));
  world.totals.repaired += 1;
  note(region, world.tick, op.at, "repaired", `Repaired ${structure.name}: integrity ${Math.round(before * 100)}% to 100%, resilience ${Math.round(structure.resilience * 100)}%`, op.by, op.opId);
  return applied(world, op, `Repaired ${structure.name} from ${Math.round(before * 100)}%`, region.id);
}

/** Move or resize what an inspection found wrong. Never removes anything. */
export function adjustStructures(world: CosmosWorld, regionId: string, changes: Array<{ id: string; position?: Vec3; scale?: number; hue?: number }>, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  let count = 0;
  for (const change of changes) {
    const structure = region.structures.find((s) => s.id === change.id);
    if (!structure) continue;
    if (change.position) structure.position = change.position;
    if (change.scale) structure.scale = clamp(change.scale, 0.2, 1.4);
    if (change.hue !== undefined) structure.hue = Math.round(change.hue + 360) % 360;
    count += 1;
  }
  if (!count) return refused("None of the named structures exist.");
  note(region, world.tick, op.at, "restyled", `Adjusted ${count} structure${count === 1 ? "" : "s"}`, op.by, op.opId);
  return applied(world, op, `Adjusted ${count} structures in ${region.name}`, region.id);
}

export function restyleRegion(world: CosmosWorld, regionId: string, accent: number, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  const before = region.accent;
  region.accent = Math.round(accent + 360) % 360;
  note(region, world.tick, op.at, "restyled", `Accent light moved from hue ${before}° to ${region.accent}°`, op.by, op.opId);
  return applied(world, op, `Re-lit ${region.name}`, region.id);
}

export function seedLife(world: CosmosWorld, regionId: string, change: Partial<Ecosystem>, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  const parts: string[] = [];
  for (const key of ["flora", "grazers", "predators"] as const) {
    const delta = change[key];
    if (!delta) continue;
    // An introduction is a nudge, not a rewrite of the balance.
    region.ecosystem[key] = round(clamp(region.ecosystem[key] + clamp(delta, -0.12, 0.12)));
    parts.push(`${key} ${delta > 0 ? "+" : ""}${Math.round(clamp(delta, -0.12, 0.12) * 100)}%`);
  }
  if (!parts.length) return refused("No change was asked for.");
  note(region, world.tick, op.at, "seeded", `Ecosystem adjusted: ${parts.join(", ")}`, op.by, op.opId);
  return applied(world, op, `Adjusted life in ${region.name}: ${parts.join(", ")}`, region.id);
}

export function studyAnomaly(world: CosmosWorld, regionId: string, anomalyId: string, finding: string, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  const anomaly = region?.anomalies.find((a) => a.id === anomalyId);
  if (!region || !anomaly) return refused(`There is no anomaly ${anomalyId}.`);
  anomaly.studiedBy = op.by;
  note(region, world.tick, op.at, "discovery", finding, op.by, op.opId);
  return applied(world, op, finding, region.id);
}

export function adoptRegion(world: CosmosWorld, regionId: string, op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  if (region.steward && region.steward !== op.by) return refused(`${region.name} already has a steward.`);
  region.steward = op.by;
  note(region, world.tick, op.at, "stewarded", "A steward took responsibility for the region", op.by, op.opId);
  return applied(world, op, `Became steward of ${region.name}`, region.id);
}

export function setTour(world: CosmosWorld, regionId: string, tour: Vec3[], op: OpContext): OpResult {
  const seen = already(world, op);
  if (seen) return seen;
  const region = findRegion(world, regionId);
  if (!region) return refused(`There is no region ${regionId}.`);
  region.tour = tour.slice(0, 8);
  note(region, world.tick, op.at, "inspected", `Mapped a ${region.tour.length}-stop flight through the region`, op.by, op.opId);
  return applied(world, op, `Mapped a flight through ${region.name}`, region.id);
}

/* ------------------------------ simulation ------------------------------ */

export interface CosmosHappening {
  type: "cosmos.weather" | "cosmos.defect" | "cosmos.anomaly" | "cosmos.ecology";
  regionId: string;
  text: string;
  data: Record<string, number | string>;
}

const WEATHER: ReadonlyArray<{ kind: WeatherKind; weight: number; damage: number; growth: number }> = [
  { kind: "calm", weight: 5, damage: 0.0004, growth: 1 },
  { kind: "solar-wind", weight: 2, damage: 0.002, growth: 0.9 },
  { kind: "stellar-rain", weight: 2, damage: 0.001, growth: 1.6 },
  { kind: "aurora", weight: 1.4, damage: 0.0003, growth: 1.2 },
  { kind: "ion-storm", weight: 1.2, damage: 0.007, growth: 0.6 },
  { kind: "meteor-shower", weight: 0.8, damage: 0.01, growth: 0.7 },
];
export const weatherOf = (kind: WeatherKind) => WEATHER.find((w) => w.kind === kind) ?? WEATHER[0];

const ANOMALIES = [
  "a repeating radio pulse from between the planets",
  "a ring of dust turning against its orbit",
  "a warm spot on the night side with no source",
  "crystals growing in straight lines",
  "a shadow with nothing in front of the star",
];

/** One simulated tick for the whole Cosmos. Mutates `world`; returns what happened. */
export function stepCosmos(world: CosmosWorld, at: number): CosmosHappening[] {
  world.tick += 1;
  const tick = world.tick;
  const out: CosmosHappening[] = [];
  for (const region of world.regions) {
    // Weather: a new front when the old one ends.
    if (tick >= region.weather.untilTick) {
      const total = WEATHER.reduce((sum, w) => sum + w.weight, 0);
      let roll = chance(region.seed, tick, "weather") * total;
      const next = WEATHER.find((w) => (roll -= w.weight) <= 0) ?? WEATHER[0];
      const intensity = next.kind === "calm" ? 0 : round(0.35 + chance(region.seed, tick, "intensity") * 0.65, 2);
      const changed = next.kind !== region.weather.kind;
      region.weather = { kind: next.kind, intensity, untilTick: tick + 12 + Math.floor(chance(region.seed, tick, "length") * 40) };
      if (changed && next.damage >= 0.005) {
        world.totals.events += 1;
        const text = `${next.kind.replace("-", " ")} over ${region.name}, strength ${Math.round(intensity * 100)}%`;
        note(region, tick, at, "event", text);
        out.push({ type: "cosmos.weather", regionId: region.id, text, data: { kind: next.kind, intensity } });
      }
    }
    const weather = weatherOf(region.weather.kind);
    const shields = region.structures.filter((s) => s.kind === "shield" && s.integrity >= DEFECT_AT).length;
    const cover = Math.min(0.5, shields * 0.25);

    // Material wear.
    for (const structure of region.structures) {
      const before = structure.integrity;
      const wear = weather.damage * (0.4 + region.weather.intensity) * (1 - structure.resilience) * (1 - cover) * (0.6 + chance(region.seed, tick, structure.id) * 0.8);
      structure.integrity = round(clamp(before - wear), 5);
      if (before >= DEFECT_AT && structure.integrity < DEFECT_AT) {
        world.totals.defects += 1;
        const text = `${structure.name} in ${region.name} fell to ${Math.round(structure.integrity * 100)}% integrity during ${region.weather.kind.replace("-", " ")}`;
        note(region, tick, at, "defect", text);
        out.push({ type: "cosmos.defect", regionId: region.id, text, data: { structureId: structure.id, kind: structure.kind, integrity: structure.integrity, weather: region.weather.kind, builtBy: structure.builtBy } });
      }
    }

    // Ecosystem: producers, grazers and predators, bounded.
    const gardens = region.structures.filter((s) => s.kind === "garden" && s.integrity >= DEFECT_AT).length;
    const verdant = region.planets.filter((p) => p.terrain === "verdant" || p.terrain === "ocean").length;
    const capacity = clamp(0.25 + gardens * 0.18 + verdant * 0.08, 0.1, 0.95);
    const e = region.ecosystem;
    const before = { ...e };
    const flora = e.flora + 0.02 * weather.growth * region.star.luminosity * e.flora * (1 - e.flora / capacity) - 0.05 * e.flora * e.grazers;
    const grazers = e.grazers + 0.045 * e.flora * e.grazers - 0.008 * e.grazers - 0.06 * e.grazers * e.predators;
    const predators = e.predators + 0.05 * e.grazers * e.predators - 0.006 * e.predators;
    region.ecosystem = { flora: round(clamp(flora, 0, 1), 5), grazers: round(clamp(grazers, 0, 1), 5), predators: round(clamp(predators, 0, 1), 5) };
    for (const key of ["flora", "grazers", "predators"] as const) {
      const floor = key === "flora" ? 0.05 : key === "grazers" ? 0.008 : 0.003;
      if (before[key] >= floor && region.ecosystem[key] < floor) {
        const text = `${key[0].toUpperCase()}${key.slice(1)} in ${region.name} are close to dying out`;
        note(region, tick, at, "event", text);
        out.push({ type: "cosmos.ecology", regionId: region.id, text, data: { species: key, level: region.ecosystem[key] } });
      }
    }

    // Something new to find, rarely, and only while the last one is settled.
    if (region.anomalies.every((a) => a.studiedBy) && chance(region.seed, tick, "anomaly") < 0.001) {
      const text = pick(ANOMALIES, chance(region.seed, tick, "which"));
      region.anomalies = [...region.anomalies.slice(-7), { id: `a${tick}`, tick, text, studiedBy: null }];
      world.totals.events += 1;
      note(region, tick, at, "event", `Detected ${text}`);
      out.push({ type: "cosmos.anomaly", regionId: region.id, text: `Detected ${text} in ${region.name}`, data: { anomalyId: `a${tick}` } });
    }
  }
  return out;
}

/* ----------------------------- measurement ------------------------------ */

export interface RegionHealth {
  development: number;
  integrity: number;
  biodiversity: number;
  defects: CosmosStructure[];
  /** Kinds of structure the region still lacks. */
  missing: StructureKind[];
}

const CORE_KINDS: readonly StructureKind[] = ["beacon", "habitat", "garden", "observatory", "shield"];

export function measureRegion(region: CosmosRegion): RegionHealth {
  const kinds = new Set(region.structures.map((s) => s.kind));
  const missing = CORE_KINDS.filter((k) => !kinds.has(k));
  const integrity = region.structures.length ? region.structures.reduce((sum, s) => sum + s.integrity, 0) / region.structures.length : 1;
  const { flora, grazers, predators } = region.ecosystem;
  const biodiversity = clamp((Math.min(flora / 0.4, 1) + Math.min(grazers / 0.12, 1) + Math.min(predators / 0.05, 1)) / 3);
  const built = Math.min(1, region.structures.length / 7);
  const variety = 1 - missing.length / CORE_KINDS.length;
  return {
    development: round(clamp(built * 0.4 + variety * 0.35 + biodiversity * 0.15 + (region.steward ? 0.1 : 0)), 3),
    integrity: round(integrity, 3),
    biodiversity: round(biodiversity, 3),
    defects: region.structures.filter((s) => s.integrity < DEFECT_AT),
    missing,
  };
}
