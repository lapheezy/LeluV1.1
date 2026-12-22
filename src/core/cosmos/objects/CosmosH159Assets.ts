/**
 * ==========================================================
 * LÉLU — H1-59 COSMOS ASSETS (P222 pendant, D103 vest)
 *
 * Two real H1-59 artifacts as Cosmos objects:
 *   - P222 pendant: copper frame/bezel (#b87333), black inset (#0b0b10),
 *     cyan emblem (#22d3ee), no crystals — from part-frame.stl,
 *     part-black-inset.stl, part-emblem.stl, part-bail.stl, part-module.stl,
 *     part-back-plate.stl, part-jumper-ring.stl, part-chain-01.stl
 *   - D103 vest: lime gel #6FA82A from vest-gel-d103.stl
 *
 * Source meshes: docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth/
 * and docs/missions/h1-59/evidence/step8d103-vest-look-on-d94/.
 * The files under public/cosmos/h159/ are made from those STLs by
 * scripts/cosmos/build-h159-assets.mjs (same assembly coordinates, two
 * decimated levels of detail). Nothing here calls a model or a service.
 * ==========================================================
 */

import type { Scene3DProgram, SceneObject, Shape } from "../../creative/kit/Scene3D";

export interface CosmosAssetMesh {
  id: string;
  label: string;
  url: string;
  lowUrl: string;
  triangles: number;
  lowTriangles: number;
  color: string;
  metalness: number;
  roughness: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface CosmosAsset {
  id: string;
  name: string;
  aliases: string[];
  domain: string;
  builder: string;
  description: string;
  source: string;
  note: string;
  /** uniform frame scale used when placed in the Cosmos */
  scale: number;
  /** default spot in the Cosmos, in front of the core */
  position: [number, number, number];
  /** real bounding box of the normalised object: width, height, depth */
  extent: [number, number, number];
  parts: CosmosAssetMesh[];
}

const H = "/cosmos/h159";

export const COSMOS_ASSETS: CosmosAsset[] = [
  {
    id: "p222-pendant",
    name: "H1-59 P222 pendant",
    aliases: ["p222", "p222 pendant", "pendant p222", "h1-59 pendant", "h1.59 pendant", "h159 pendant", "pendant"],
    domain: "jewelry",
    builder: "h1-59-pendant",
    description: "H1-59 P222 pendant · copper bezel and frame, black inset, cyan emblem, bail, module, back plate, jumper ring and chain link · 8 parts from the real H1-59 STL files",
    source: "docs/missions/h1-59/evidence/step8p222-pendant-apex-smooth",
    note: "Source meshes are the H1-59 P222 STL parts. P222's own apex-angle check stays open (job pass:false, 47.99° jump); this places the real files, not an approved manufacture.",
    scale: 1.55,
    position: [-0.62, 0.4, 2.1],
    extent: [0.52, 1, 0.28],
    parts: [
      { id: "frame", label: "bezel frame", url: `${H}/p222-pendant-frame.stl`, lowUrl: `${H}/p222-pendant-frame.low.stl`, triangles: 5750, lowTriangles: 1346, color: "#b87333", metalness: 0.95, roughness: 0.28 },
      { id: "black-inset", label: "black inset", url: `${H}/p222-pendant-black-inset.stl`, lowUrl: `${H}/p222-pendant-black-inset.low.stl`, triangles: 1928, lowTriangles: 384, color: "#0b0b10", metalness: 0.25, roughness: 0.5 },
      { id: "emblem", label: "cyan emblem", url: `${H}/p222-pendant-emblem.stl`, lowUrl: `${H}/p222-pendant-emblem.low.stl`, triangles: 996, lowTriangles: 308, color: "#22d3ee", emissive: "#22d3ee", emissiveIntensity: 0.9, metalness: 0.3, roughness: 0.25 },
      { id: "bail", label: "copper bail", url: `${H}/p222-pendant-bail.stl`, lowUrl: `${H}/p222-pendant-bail.low.stl`, triangles: 300, lowTriangles: 78, color: "#b87333", metalness: 0.95, roughness: 0.28 },
      { id: "module", label: "module", url: `${H}/p222-pendant-module.stl`, lowUrl: `${H}/p222-pendant-module.low.stl`, triangles: 328, lowTriangles: 80, color: "#1e293b", metalness: 0.6, roughness: 0.4 },
      { id: "back-plate", label: "back plate", url: `${H}/p222-pendant-back-plate.stl`, lowUrl: `${H}/p222-pendant-back-plate.low.stl`, triangles: 568, lowTriangles: 140, color: "#3f3f46", metalness: 0.7, roughness: 0.45 },
      { id: "jumper-ring", label: "jumper ring", url: `${H}/p222-pendant-jumper-ring.stl`, lowUrl: `${H}/p222-pendant-jumper-ring.low.stl`, triangles: 168, lowTriangles: 56, color: "#b87333", metalness: 0.95, roughness: 0.28 },
      { id: "chain-01", label: "chain link", url: `${H}/p222-pendant-chain-01.stl`, lowUrl: `${H}/p222-pendant-chain-01.low.stl`, triangles: 160, lowTriangles: 50, color: "#b87333", metalness: 0.95, roughness: 0.28 },
    ],
  },
  {
    id: "d103-vest",
    name: "H1-59 D103 vest",
    aliases: ["d103", "d103 vest", "vest d103", "h1-59 vest", "h1.59 vest", "h159 vest", "lime vest", "gel vest", "vest"],
    domain: "apparel",
    builder: "h1-59-vest",
    description: "H1-59 D103 lime gel vest · 466 body / 495 wide · one part from the real D103 STL (vest-gel-d103.stl)",
    source: "docs/missions/h1-59/evidence/step8d103-vest-look-on-d94",
    note: "Source mesh is vest-gel-d103.stl (5,700 faces); step8d77/vest-moulded-d77.stl is the heavier moulded vest and is not loaded here.",
    scale: 1.28,
    position: [0.58, -0.12, 2.1],
    extent: [0.92, 1, 0.5],
    parts: [
      { id: "vest-gel", label: "lime gel body", url: `${H}/d103-vest-vest-gel.stl`, lowUrl: `${H}/d103-vest-vest-gel.low.stl`, triangles: 5700, lowTriangles: 778, color: "#6FA82A", metalness: 0.15, roughness: 0.5 },
    ],
  },
];

function norm(v: string): string {
  return v.trim().toLowerCase().replace(/[._]/g, "-").replace(/\s+/g, " ");
}

/** Resolve a name from chat/tool text to one of the real H1-59 assets. */
export function findCosmosAsset(query: string): CosmosAsset | null {
  const q = norm(query ?? "");
  if (!q || /^(it|that|this|the one|them|they)$/.test(q)) return null;
  let best: { asset: CosmosAsset; score: number } | null = null;
  for (const asset of COSMOS_ASSETS) {
    for (const alias of asset.aliases) {
      const a = norm(alias);
      const hit = q === a ? 3 : q.includes(a) ? 2 : a.includes(q) && q.length >= 3 ? 1 : 0;
      if (hit > 0 && (!best || hit > best.score)) best = { asset, score: hit };
    }
  }
  return best?.asset ?? null;
}

export function assetById(id: string): CosmosAsset | null {
  return COSMOS_ASSETS.find((a) => a.id === id) ?? null;
}

/** Total triangles of a set of asset parts at one level of detail. */
export function assetTriangles(
  parts: Array<{ asset?: { triangles?: number; lowTriangles?: number }; triangles?: number; lowTriangles?: number }>,
  low = false,
): number {
  return parts.reduce((sum, part) => {
    const src = part.asset ?? part;
    return sum + (low ? src.lowTriangles ?? 0 : src.triangles ?? 0);
  }, 0);
}

/**
 * A Cosmos scene for an H1-59 asset. Every part is shape "asset" with its
 * real file URL, colour and material. The size is a 1-unit box: the STL
 * coordinates are already centred and scaled together per object, so the
 * object's frame.scale sets the real size in the Cosmos.
 */
export function assetScene(asset: CosmosAsset): Scene3DProgram {
  const objects: SceneObject[] = asset.parts.map((p, index) => ({
    id: `${asset.id}-${p.id}`,
    shape: "asset" as unknown as Shape,
    position: [0, 0, 0],
    rotation: [0, 0, 0],
    scale: [1, 1, 1],
    color: p.color,
    metalness: p.metalness,
    roughness: p.roughness,
    ...(p.emissive ? { emissive: p.emissive, emissiveIntensity: p.emissiveIntensity ?? 0.6 } : {}),
    opacity: 1,
    size: { width: asset.extent[0], height: asset.extent[1], depth: asset.extent[2], x: asset.extent[0], y: asset.extent[1], z: asset.extent[2], index },
    asset: { url: p.url, low: p.lowUrl, triangles: p.triangles, lowTriangles: p.lowTriangles, label: p.label },
  }));
  return {
    background: "#05030f",
    camera: { position: [0, 0, 6.8], target: [0, 0, 0], fov: 50 },
    lights: [
      { type: "ambient", color: "#e6ddff", intensity: 0.65, position: [0, 0, 0] },
      { type: "directional", color: "#ffffff", intensity: 1.25, position: [6, 10, 8] },
    ],
    objects,
    duration: 0,
    seed: 159,
  };
}

/** Whether an object has any real asset part. */
export function hasAssetParts(object: { scene?: { objects?: Array<{ asset?: unknown }> } }): boolean {
  return Boolean(object.scene?.objects?.some((part) => part && (part as { asset?: unknown }).asset));
}
