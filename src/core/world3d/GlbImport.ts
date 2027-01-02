/**
 * LÉLU — BRINGING A MODEL IN (3D World Expansion)
 *
 * A GLB, glTF, OBJ or STL file becomes ordinary parts of a world: one object per mesh, each with its own name, place,
 * surface, texture and real triangles, so it can be selected, coloured, bent, cut and saved like anything made here.
 */
import * as THREE from "three";
import { MESH_LIMIT } from "../creative/kit/SceneGeometry";
import { round, type NewObject, type Vec3 } from "./WorldDocument";

export const MODEL_FILES = ["glb", "gltf", "obj", "stl"] as const;
export interface ImportedModel { name: string; parts: NewObject[]; images: Record<string, string>; triangles: number; notes: string[] }
const MAX_PARTS = 160, MAX_TRIANGLES = 600_000, MAX_BYTES = 80 * 1_048_576;

/** A texture as a data URL no larger than it needs to be. */
function pictureUrl(t: THREE.Texture, max = 1024): string | null {
  const img = t.image as (CanvasImageSource & { width: number; height: number; data?: Uint8Array }) | undefined;
  if (!img?.width || typeof document === "undefined") return null;
  const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
  const g = c.getContext("2d"); if (!g || img.data) return null;
  g.drawImage(img, 0, 0, c.width, c.height);
  const clear = g.getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v < 250);
  return clear ? c.toDataURL("image/png") : c.toDataURL("image/jpeg", 0.88);
}

async function parse(bytes: ArrayBuffer, kind: string, notes: string[]): Promise<THREE.Object3D> {
  if (kind === "stl") { const { STLLoader } = await import("three/examples/jsm/loaders/STLLoader.js"); return new THREE.Mesh(new STLLoader().parse(bytes), new THREE.MeshStandardMaterial({ color: "#b8bcc6", roughness: 0.6 })); }
  if (kind === "obj") { const { OBJLoader } = await import("three/examples/jsm/loaders/OBJLoader.js"); return new OBJLoader().parse(new TextDecoder().decode(bytes)); }
  const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js"), loader = new GLTFLoader();
  const { MeshoptDecoder } = await import("three/examples/jsm/libs/meshopt_decoder.module.js"); loader.setMeshoptDecoder(MeshoptDecoder);
  const g = await loader.parseAsync(bytes, "").catch((e: unknown) => { const m = e instanceof Error ? e.message : String(e); throw new Error(/draco/i.test(m) ? "this file is packed with Draco, which is not read here; save it without Draco" : `the file could not be read (${m.slice(0, 120)})`); });
  if (g.animations.length) notes.push(`${g.animations.length} movement${g.animations.length === 1 ? "" : "s"} in the file ${g.animations.length === 1 ? "was" : "were"} left out; give its parts a movement in the Animation Studio`);
  return g.scene;
}

/** `fit` brings a model of any unit to a height a person can work with; it stands on the ground at the middle. */
export async function importModel(bytes: ArrayBuffer, fileName: string, opts: { fit?: number } = {}): Promise<ImportedModel> {
  const kind = fileName.toLowerCase().split(".").pop() ?? "", name = fileName.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim().slice(0, 60) || "Model";
  if (!(MODEL_FILES as readonly string[]).includes(kind)) throw new Error(`a .${kind || "?"} file cannot be read; use GLB, glTF, OBJ or STL`);
  if (bytes.byteLength > MAX_BYTES) throw new Error("the file is larger than 80 MB");
  const notes: string[] = [], root = await parse(bytes, kind, notes); root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root); if (box.isEmpty()) throw new Error("there is no surface in this file");
  const size = box.getSize(new THREE.Vector3()), big = Math.max(size.x, size.y, size.z), want = opts.fit ?? (big > 20 || big < 0.05 ? 2 : 0), k = want ? want / big : 1;
  if (k !== 1) notes.push(`made ${k > 1 ? "larger" : "smaller"} (${Number(k.toPrecision(3))} times) to fit the world`);
  const lay = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2));
  const parts: NewObject[] = [], images: Record<string, string> = {}, keys = new Map<THREE.Texture, string | null>(); let triangles = 0, lostMaps = 0, skinned = 0, left = 0;
  const stamp = Math.random().toString(36).slice(2, 8), meshes: THREE.Mesh[] = [];
  root.traverse((n) => { if ((n as THREE.Mesh).isMesh && n.visible) meshes.push(n as THREE.Mesh); });
  for (const m of meshes) {
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) skinned++;
    const pos = m.geometry.getAttribute("position"); if (!pos || pos.count < 3) continue;
    const world = lay.clone().multiply(m.matrixWorld), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); world.decompose(p, q, s);
    const e = new THREE.Euler().setFromQuaternion(q), uv = m.geometry.getAttribute("uv"), idx = m.geometry.index, all = idx ? idx.count : pos.count, mats = Array.isArray(m.material) ? m.material : [m.material];
    const ranges = m.geometry.groups.length && mats.length > 1 ? m.geometry.groups.map((g) => ({ start: g.start, count: g.count, mat: mats[g.materialIndex ?? 0] ?? mats[0] })) : [{ start: 0, count: all, mat: mats[0] }];
    ranges.forEach((r, ri) => {
      // Real triangles, in pieces no larger than one object may hold.
      let map = new Map<number, number>(), P: number[] = [], U: number[] = [], I: number[] = [], piece = 0; const end = Math.min(all, r.start + r.count);
      const close = () => {
        if (I.length < 3) return; if (parts.length >= MAX_PARTS || triangles + I.length / 3 > MAX_TRIANGLES) { left++; return; }
        triangles += I.length / 3;
        const mat = r.mat as THREE.MeshPhysicalMaterial, tex = mat?.map; let image: string | undefined;
        if (tex) { if (!keys.has(tex)) { const url = pictureUrl(tex), key = `import-${stamp}-${keys.size}`; keys.set(tex, url ? key : null); if (url) images[key] = url; } image = keys.get(tex) ?? undefined; if (!image) lostMaps++; }
        const hex = (c?: THREE.Color) => `#${(c ?? new THREE.Color("#cccccc")).getHexString()}`, glow = mat?.emissive && mat.emissive.getHex() !== 0;
        parts.push({
          name: `${(m.name || m.parent?.name || name).replace(/[-_]+/g, " ").replace(/ node$/, "").trim().replace(/^\w/, (c) => c.toUpperCase()).slice(0, 44) || "Part"}${ri ? ` ${ri + 1}` : ""}${piece ? ` piece ${piece + 1}` : ""}`, shape: "mesh",
          mesh: { positions: P, indices: I, ...(image ? { uvs: U } : {}) }, position: p.toArray().map((n) => round(n, 1e4)) as Vec3, rotation: [e.x, e.y, e.z].map((a) => round((a * 180) / Math.PI, 100)) as Vec3, scale: s.toArray().map((n) => round(n, 1e5) || 1e-5) as Vec3,
          color: image ? "#ffffff" : hex(mat?.color), metalness: round(mat?.metalness ?? 0), roughness: round(mat?.roughness ?? 0.7), opacity: mat?.transparent ? Math.max(0.02, round(mat.opacity)) : 1,
          ...(glow ? { emissive: hex(mat.emissive), emissiveIntensity: round(mat.emissiveIntensity ?? 1) } : {}), ...(mat?.clearcoat ? { clearcoat: round(mat.clearcoat) } : {}), ...(mat?.transmission ? { transmission: round(mat.transmission) } : {}),
          ...(image ? { texture: { kind: "image", image, scale: 1, bump: 0 } } : {}),
        });
        map = new Map(); P = []; U = []; I = []; piece++;
      };
      for (let i = r.start; i + 2 < end; i += 3) {
        if (map.size + 3 > MESH_LIMIT.vertices) close();
        for (let j = 0; j < 3; j++) { const v = idx ? idx.getX(i + j) : i + j; let at = map.get(v); if (at === undefined) { at = map.size; map.set(v, at); P.push(round(pos.getX(v), 1e5), round(pos.getY(v), 1e5), round(pos.getZ(v), 1e5)); if (uv) U.push(round(uv.getX(v), 1e4), round(kind === "glb" || kind === "gltf" ? 1 - uv.getY(v) : uv.getY(v), 1e4)); } I.push(at); }
      }
      close();
    });
  }
  root.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); for (const x of Array.isArray(m.material) ? m.material : [m.material]) { (x as THREE.MeshStandardMaterial).map?.dispose(); x?.dispose(); } } });
  if (!parts.length) throw new Error("there is no surface in this file");
  if (left) notes.push(`${left} piece${left === 1 ? "" : "s"} left out: a model here holds ${MAX_PARTS} parts and ${MAX_TRIANGLES.toLocaleString("en")} triangles`);
  if (lostMaps) notes.push(`${lostMaps} texture${lostMaps === 1 ? "" : "s"} could not be read; the plain colour is used`);
  if (skinned) notes.push("it has a skeleton: it came in standing still");
  return { name, parts, images, triangles, notes };
}
