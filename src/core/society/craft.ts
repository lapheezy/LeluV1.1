/**
 * ==========================================================
 * LÉLU SOCIETY — DESIGN AND INSPECTION OF REGIONS
 *
 * What the designers decide and what the inspectors measure. Rules, not
 * a model: they work with no provider at all. A model may propose a
 * name and a concept (tools.ts), and what it proposes is checked here
 * the same way.
 *
 * The inspection is geometry and colour, computed from the region
 * itself: overlaps, structures lost inside the star, crowding, hue
 * contrast. An inspector that finds a fault sends the work back, so the
 * builder and the inspector can really disagree.
 * ==========================================================
 */

import {
  chance,
  distance,
  measureRegion,
  structurePosition,
  type CosmosRegion,
  type CosmosStructure,
  type CosmosWorld,
  type RegionPlan,
  type StructureKind,
  type Vec3,
} from "./livingCosmos";

export const STRUCTURE_NAMES: Record<StructureKind, string> = {
  beacon: "Beacon",
  habitat: "Habitat",
  garden: "Garden",
  observatory: "Observatory",
  bridge: "Bridge",
  shield: "Shield Array",
  monument: "Monument",
  canopy: "Canopy",
};

/** How big each kind is drawn, as a radius at scale 1. */
export const STRUCTURE_RADIUS: Record<StructureKind, number> = {
  beacon: 0.32,
  habitat: 0.42,
  garden: 0.46,
  observatory: 0.4,
  bridge: 0.55,
  shield: 0.5,
  monument: 0.38,
  canopy: 0.52,
};

const round = (v: number): number => Math.round(v * 100) / 100;
export const hueDistance = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

/** Everything the plan needs to know that an agent may have learned. */
export interface DesignLessons {
  /** Resilience to build at, raised by what storms have broken before. */
  resilience: number;
  /** Space to keep between structures, raised by failed inspections. */
  spacing: number;
}
export const BASE_LESSONS: DesignLessons = { resilience: 0.2, spacing: 0 };

export function designPlan(region: CosmosRegion, tick: number, kinds: StructureKind[], lessons: DesignLessons, goal: string): Omit<RegionPlan, "opId" | "by"> {
  const structures = kinds.map((kind, i) => {
    const n = region.structures.length + i;
    // Shields and monuments float; the rest stand over a planet.
    const planet = kind === "shield" || kind === "monument" || kind === "bridge" ? null : region.planets[n % region.planets.length];
    const angle = chance(region.seed, tick, kind, n) * Math.PI * 2;
    const reach = planet ? planet.size + STRUCTURE_RADIUS[kind] + 0.12 + lessons.spacing : 1.7 + (n % 3) * 0.5 + lessons.spacing;
    const position: Vec3 = planet
      ? [round(Math.cos(angle) * reach * 0.5), round(reach), round(Math.sin(angle) * reach * 0.5)]
      : [round(Math.cos(angle) * reach), round(0.9 + (n % 3) * 0.7), round(Math.sin(angle) * reach)];
    return {
      kind,
      name: `${region.name} ${STRUCTURE_NAMES[kind]}${region.structures.some((s) => s.kind === kind) ? ` ${region.structures.filter((s) => s.kind === kind).length + 1}` : ""}`,
      planetId: planet?.id ?? null,
      position,
      scale: round(0.75 + chance(region.seed, kind, n) * 0.35),
      hue: Math.round((region.accent + (i % 3) * 24) % 360),
      resilience: round(lessons.resilience + (kind === "shield" ? 0.2 : 0)),
    };
  });
  return { goal, structures };
}

export interface InspectionIssue {
  structureId: string;
  problem: "overlap" | "inside-star" | "low-contrast";
  detail: string;
}

export interface InspectionReport {
  regionId: string;
  checked: number;
  minClearance: number;
  meanContrast: number;
  issues: InspectionIssue[];
}

/** Looked at over a whole orbit, not one instant: things on moving planets can meet later. */
export function inspectRegion(region: CosmosRegion, tick: number): InspectionReport {
  const issues = new Map<string, InspectionIssue>();
  let minClearance = Number.POSITIVE_INFINITY;
  const radius = (s: CosmosStructure) => STRUCTURE_RADIUS[s.kind] * s.scale;
  for (const moment of [0, 400, 900, 1500]) {
    const placed = region.structures.map((s) => ({ s, at: structurePosition(region, s, tick + moment) }));
    for (let i = 0; i < placed.length; i += 1) {
      const a = placed[i];
      if (Math.hypot(...a.at) < region.star.size + radius(a.s) && !issues.has(a.s.id)) {
        issues.set(a.s.id, { structureId: a.s.id, problem: "inside-star", detail: `${a.s.name} sits inside the star's glow` });
      }
      for (let j = i + 1; j < placed.length; j += 1) {
        const b = placed[j];
        const clearance = distance(a.at, b.at) - radius(a.s) - radius(b.s);
        minClearance = Math.min(minClearance, clearance);
        // The later one is the one that has to move.
        if (clearance < 0 && a.s.planetId === b.s.planetId && !issues.has(b.s.id)) {
          issues.set(b.s.id, { structureId: b.s.id, problem: "overlap", detail: `${b.s.name} overlaps ${a.s.name} by ${round(-clearance)}` });
        }
      }
    }
  }
  const contrasts = region.structures.map((s) => {
    const planet = region.planets.find((p) => p.id === s.planetId);
    return hueDistance(s.hue, planet ? planet.hue : region.star.hue);
  });
  region.structures.forEach((s, i) => {
    if (contrasts[i] < 18 && !issues.has(s.id)) issues.set(s.id, { structureId: s.id, problem: "low-contrast", detail: `${s.name} is only ${Math.round(contrasts[i])}° of hue from what is behind it` });
  });
  return {
    regionId: region.id,
    checked: region.structures.length,
    minClearance: Number.isFinite(minClearance) ? round(minClearance) : 0,
    meanContrast: contrasts.length ? Math.round(contrasts.reduce((a, b) => a + b, 0) / contrasts.length) : 0,
    issues: [...issues.values()],
  };
}

/** Changes that answer an inspection: move apart, move out, or shift the hue. */
export function correctionsFor(region: CosmosRegion, report: InspectionReport): Array<{ id: string; position?: Vec3; hue?: number }> {
  return report.issues.map((issue, i) => {
    const s = region.structures.find((x) => x.id === issue.structureId)!;
    if (issue.problem === "low-contrast") return { id: s.id, hue: (s.hue + 60) % 360 };
    const [x, y, z] = s.position;
    const grow = issue.problem === "inside-star" ? 1.5 : 1.25;
    return { id: s.id, position: [round(x * grow + (i % 2 ? 0.3 : -0.3)), round(y + 0.7), round(z * grow)] as Vec3 };
  });
}

/* --------------------------- what needs doing --------------------------- */

export interface RegionNeed {
  region: CosmosRegion;
  score: number;
  kinds: StructureKind[];
  why: string;
}

/** Regions below the development threshold, worst first. Empty when nothing needs developing. */
export function underdeveloped(world: CosmosWorld, threshold = 0.72): RegionNeed[] {
  return world.regions
    .map((region) => {
      const health = measureRegion(region);
      const kinds: StructureKind[] = [...health.missing];
      if (kinds.length === 0 && region.structures.length < 7) kinds.push("bridge");
      return {
        region,
        score: Math.round((1 - health.development) * 100),
        kinds: kinds.slice(0, 3),
        why: `${region.name} is ${Math.round(health.development * 100)}% developed${health.missing.length ? ` and has no ${health.missing.join(", no ")}` : ""}`,
        development: health.development,
      };
    })
    .filter((need) => need.development < threshold && need.kinds.length > 0)
    .sort((a, b) => b.score - a.score);
}

/** A flight that sees the whole region, then its newest structure up close. */
export function tourOf(region: CosmosRegion, tick: number): Vec3[] {
  const far: Vec3[] = [
    [0, 5, 12],
    [9, 2.5, 6],
  ];
  const latest = [...region.structures].slice(-3).map((s) => {
    const [x, y, z] = structurePosition(region, s, tick);
    return [round(x * 1.3), round(y + 0.8), round(z * 1.3 + 2.4)] as Vec3;
  });
  return [...far, ...latest];
}
