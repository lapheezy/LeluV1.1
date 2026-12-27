import type { Vec3 } from "../motion/kinematics";

export const SECTOR_SIZE = 400;

export interface SectorKey { x: number; y: number; z: number; }
export type SectorKind = "void" | "nebula" | "cluster" | "system" | "ruin" | "gate";
export interface Sector {
  id: string;
  key: SectorKey;
  name: string;
  kind: SectorKind;
  center: Vec3;
  radius: number;
  hue: number;
  seed: number;
  landmark: Vec3;
}

// 32‑bit FNV‑1a hash
const FNV_PRIME = 16777619;
const FNV_OFFSET = 2166136261;
function fnv1a32(str: string): number {
  let hash = FNV_OFFSET;
  for (let i = 0; i < str.length; i++) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, FNV_PRIME);
  }
  return hash >>> 0;
}

function hashKey(key: SectorKey): number {
  return fnv1a32(`${key.x},${key.y},${key.z}`);
}

export const adjectives = [
  "Ancient","Brisk","Calm","Distant","Ethereal","Feral","Glowing","Hidden","Icy","Jagged",
  "Keen","Luminous","Misty","Noble","Obsidian","Pale","Quiet","Radiant","Silent","Twilight",
  "Vivid","Wandering","Xenial","Yielding","Zealous"
];
export const nouns = [
  "Abyss","Beacon","Citadel","Domain","Eclipse","Fortress","Grove","Haven","Isle","Junction",
  "Keep","Labyrinth","Monolith","Nexus","Oasis","Portal","Quarry","Ruins","Sanctum","Temple",
  "Utopia","Valley","Warren","Xenon","Yield","Zenith"
];
const zodiac = new Set(["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"]);

function nameFromSeed(seed: number, seed2: number): string {
  const adj = adjectives[seed % adjectives.length];
  const noun = nouns[(seed2 >>> 0) % nouns.length];
  const name = `${adj} ${noun}`;
  if (zodiac.has(name)) return nameFromSeed(seed + 1, seed2 + 1);
  return name;
}

// "void" gets four of nine places so it is clearly the most common kind.
const kinds: SectorKind[] = ["void","void","void","void","nebula","cluster","system","ruin","gate"];
function kindFromSeed(seed: number): SectorKind {
  return kinds[(seed >>> 0) % kinds.length];
}

export function sectorKeyAt(position: Vec3): SectorKey {
  const half = SECTOR_SIZE / 2;
  // A point exactly on a border belongs to the higher sector, which is
  // exactly what floor() gives once the origin is shifted by half a sector.
  return {
    x: Math.floor((position.x + half) / SECTOR_SIZE),
    y: Math.floor((position.y + half) / SECTOR_SIZE),
    z: Math.floor((position.z + half) / SECTOR_SIZE)
  };
}

export function sectorAt(key: SectorKey): Sector {
  const center: Vec3 = {
    x: key.x * SECTOR_SIZE,
    y: key.y * SECTOR_SIZE,
    z: key.z * SECTOR_SIZE
  };
  const seed = hashKey(key);
  const hue = seed % 360;
  const radius = 20 + (seed % 141);
  const offset = 40 + (seed % (SECTOR_SIZE - 80));
  const landmark: Vec3 = {
    x: center.x - SECTOR_SIZE / 2 + offset,
    y: center.y - SECTOR_SIZE / 2 + offset,
    z: center.z - SECTOR_SIZE / 2 + offset
  };
  const name = key.x === 0 && key.y === 0 && key.z === 0 ? "Home Reach" : nameFromSeed(seed, seed ^ 0xdeadbeef);
  const kind = key.x === 0 && key.y === 0 && key.z === 0 ? "void" : kindFromSeed(seed ^ 0xabcdef);
  return {
    id: `sector:${key.x}:${key.y}:${key.z}`,
    key,
    name,
    kind,
    center,
    radius,
    hue,
    seed,
    landmark
  };
}

export function sectorsAround(position: Vec3, reach: number): Sector[] {
  const key = sectorKeyAt(position);
  const r = Math.max(0, Math.min(3, reach));
  const sectors: Sector[] = [];
  for (let dx = -r; dx <= r; dx++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dz = -r; dz <= r; dz++) {
        sectors.push(sectorAt({ x: key.x + dx, y: key.y + dy, z: key.z + dz }));
      }
    }
  }
  sectors.sort((a, b) => {
    const da = Math.hypot(a.center.x - position.x, a.center.y - position.y, a.center.z - position.z);
    const db = Math.hypot(b.center.x - position.x, b.center.y - position.y, b.center.z - position.z);
    return da - db;
  });
  return sectors;
}

export function sectorPath(from: Vec3, to: Vec3): SectorKey[] {
  const start = sectorKeyAt(from);
  const end = sectorKeyAt(to);
  const keys: SectorKey[] = [{ x: start.x, y: start.y, z: start.z }];
  let x = start.x, y = start.y, z = start.z;
  const half = SECTOR_SIZE / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;

  // The part t (0..1) of the line at which it reaches the next border on one
  // axis. A straight line crosses one border after the other, so we always
  // step the axis whose border comes first.
  function borderT(pos: number, delta: number, key: number, target: number): number {
    const dir = Math.sign(target - key);
    if (dir === 0 || delta === 0) return Infinity;
    const border = key * SECTOR_SIZE + dir * half;
    const t = (border - pos) / delta;
    return t < 0 ? 0 : t;
  }

  let guard = 0;
  while ((x !== end.x || y !== end.y || z !== end.z) && guard++ < 100000) {
    const tx = borderT(from.x, dx, x, end.x);
    const ty = borderT(from.y, dy, y, end.y);
    const tz = borderT(from.z, dz, z, end.z);
    if (tx <= ty && tx <= tz) x += Math.sign(end.x - x);
    else if (ty <= tz) y += Math.sign(end.y - y);
    else z += Math.sign(end.z - z);
    keys.push({ x, y, z });
  }
  return keys;
}

export function parseSectorId(id: string): SectorKey | null {
  const m = /^sector:([+-]?\d+):([+-]?\d+):([+-]?\d+)$/i.exec(id);
  if (!m) return null;
  return { x: parseInt(m[1], 10), y: parseInt(m[2], 10), z: parseInt(m[3], 10) };
}
