/**
 * LÉLU — SEEING WITHOUT A GRAPHICS CARD (3D World Expansion)
 *
 * A small software renderer for the same three.js scene the screen shows. It gives the critic what a screenshot
 * cannot: for every pixel, WHICH object is there and how far away. It runs the same in a phone, a worker, a test or
 * the server, so a judgement never depends on a graphics driver. The pretty picture still comes from WebGL.
 */
import * as THREE from "three";
import type { BuiltScene } from "../creative/kit/Scene3D";

export interface Picture { width: number; height: number; data: Uint8ClampedArray; /** Index into `names` + 1; 0 is the background. */ ids: Uint16Array; depth: Float32Array; names: string[] }

const gamma = new Uint8ClampedArray(4096);
for (let i = 0; i < 4096; i++) { const c = i / 4095; gamma[i] = Math.round((c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055) * 255); }
/** The same filmic curve the Studio view uses, so dark and bright read alike in both. */
const film = (x: number) => { const v = x * 0.6; return Math.max(0, Math.min(1, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14))); };

interface Lamp { dir?: THREE.Vector3; at?: THREE.Vector3; cone?: number; r: number; g: number; b: number }

export function softRender(built: BuiltScene, width = 192, height = 192, camera: THREE.PerspectiveCamera = built.camera): Picture {
  const { scene } = built, n = width * height, data = new Uint8ClampedArray(n * 4), ids = new Uint16Array(n), depth = new Float32Array(n).fill(Infinity), names: string[] = [], lin = new Float32Array(n * 3);
  const cam = camera.clone();
  cam.aspect = width / height;
  cam.updateProjectionMatrix();
  // The camera may hang in the scene; its world place is what counts.
  camera.updateWorldMatrix(true, false);
  cam.matrixWorld.copy(camera.matrixWorld); cam.matrixWorldInverse.copy(camera.matrixWorld).invert();
  scene.updateMatrixWorld(true);
  const eye = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), VP = new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  const bg = (scene.background as THREE.Color | null)?.isColor ? (scene.background as THREE.Color) : new THREE.Color(0), fog = scene.fog as THREE.Fog | null;

  const lamps: Lamp[] = [], amb = [0, 0, 0], sky = [0, 0, 0], ground = [0, 0, 0], v = new THREE.Vector3(), t = new THREE.Vector3();
  const meshes: Array<{ mesh: THREE.Mesh; id: number }> = [], idOf = new Map<string, number>();
  const walk = (o: THREE.Object3D, own: string) => {
    if (!o.visible) return;
    const name = (o.userData.objectId as string | undefined) ?? own, L = o as THREE.DirectionalLight & THREE.HemisphereLight & THREE.SpotLight;
    if (L.isLight) {
      const c = L.color, k = L.intensity;
      if ((o as unknown as THREE.AmbientLight).isAmbientLight) { amb[0] += c.r * k; amb[1] += c.g * k; amb[2] += c.b * k; }
      else if (L.isHemisphereLight) { sky[0] += c.r * k; sky[1] += c.g * k; sky[2] += c.b * k; ground[0] += L.groundColor.r * k; ground[1] += L.groundColor.g * k; ground[2] += L.groundColor.b * k; }
      else {
        v.setFromMatrixPosition(o.matrixWorld);
        if (L.target) t.setFromMatrixPosition(L.target.matrixWorld);
        const toward = v.clone().sub(t).normalize(), e: Lamp = { r: c.r * k, g: c.g * k, b: c.b * k };
        if (L.isDirectionalLight) e.dir = toward; else { e.at = v.clone(); if (L.isSpotLight) { e.dir = toward; e.cone = Math.cos(L.angle); } }
        lamps.push(e);
      }
    }
    if ((o as THREE.Mesh).isMesh) { let id = idOf.get(name); if (!id) { names.push(name); id = names.length; idOf.set(name, id); } meshes.push({ mesh: o as THREE.Mesh, id }); }
    for (const c of o.children) walk(c, name);
  };
  walk(scene, "");
  const clear = (m: THREE.Mesh) => { const x = m.material as THREE.MeshPhysicalMaterial; return x.opacity < 1 || (x.transmission ?? 0) > 0; };
  meshes.sort((a, b) => Number(clear(a.mesh)) - Number(clear(b.mesh)));

  for (let i = 0; i < n; i++) { lin[i * 3] = bg.r; lin[i * 3 + 1] = bg.g; lin[i * 3 + 2] = bg.b; }
  const untone = new Uint8Array(n); // background pixels keep their exact colour

  const P = [0, 1, 2, 3].map(() => new Float64Array(12)), half = new THREE.Vector3(), N = new THREE.Vector3(), V = new THREE.Vector3(), W = new THREE.Vector3(), L3 = new THREE.Vector3(), out = [0, 0, 0];
  const shade = (mat: THREE.MeshPhysicalMaterial, cr: number, cg: number, cb: number, spec: number, shiny: number, metal: number, env: number) => {
    const up = N.y * 0.5 + 0.5, e = [amb[0] + ground[0] + (sky[0] - ground[0]) * up, amb[1] + ground[1] + (sky[1] - ground[1]) * up, amb[2] + ground[2] + (sky[2] - ground[2]) * up];
    const col = [cr, cg, cb];
    for (let k = 0; k < 3; k++) out[k] = col[k] * e[k] * (metal > 0 ? 1 - metal * 0.45 : 1) + env * e[k] * (0.04 + (col[k] - 0.04) * metal) * 0.35;
    for (const l of lamps) {
      let a = 1;
      if (l.at) { L3.copy(l.at).sub(W); const d2 = Math.max(0.01, L3.lengthSq()); L3.multiplyScalar(1 / Math.sqrt(d2)); a = 1 / d2; if (l.cone !== undefined) { const c = L3.dot(l.dir!); if (c < l.cone) continue; a *= Math.min(1, (c - l.cone) / Math.max(1e-3, (1 - l.cone) * 0.4)); } } else L3.copy(l.dir!);
      const nl = N.dot(L3); if (nl <= 0) continue;
      half.copy(L3).add(V).normalize();
      const s = Math.max(0, N.dot(half)) ** shiny * spec, pow = [l.r, l.g, l.b];
      for (let k = 0; k < 3; k++) out[k] += pow[k] * a * nl * ((col[k] * (1 - metal)) / Math.PI + (0.04 + (col[k] - 0.04) * metal) * s);
    }
    if (mat.emissive) { const k = mat.emissiveIntensity ?? 1; out[0] += mat.emissive.r * k; out[1] += mat.emissive.g * k; out[2] += mat.emissive.b * k; }
  };

  for (const { mesh, id } of meshes) {
    const g = mesh.geometry, pos = g.getAttribute("position"), nor = g.getAttribute("normal"), uv = g.getAttribute("uv"), idx = g.index, mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshPhysicalMaterial, count = idx ? idx.count : pos.count;
    const M = mesh.matrixWorld, NM = new THREE.Matrix3().getNormalMatrix(M), MVP = new THREE.Matrix4().multiplyMatrices(VP, M), e = MVP.elements, w = M.elements;
    const map = mat.map?.image as { data?: ArrayLike<number>; width: number; height: number } | undefined, tex = map?.data ? map : null, rep = mat.map?.repeat, two = mat.side === THREE.DoubleSide, flat = mat.flatShading || !nor, wire = mat.wireframe, mirrored = M.determinant() < 0;
    const rough = Math.max(0.06, mat.roughness ?? 1), shiny = Math.min(400, 2 / rough ** 4), spec = (shiny + 8) / 26, metal = mat.metalness ?? 0, alpha = mat.transmission ? Math.min(mat.opacity, 1 - mat.transmission * 0.8) : mat.opacity, mc = mat.color ?? new THREE.Color(1, 1, 1);
    for (let f = 0; f < count; f += 3) {
      for (let k = 0; k < 3; k++) {
        const i = idx ? idx.getX(f + k) : f + k, x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), q = P[k];
        q[0] = e[0] * x + e[4] * y + e[8] * z + e[12]; q[1] = e[1] * x + e[5] * y + e[9] * z + e[13]; q[3] = e[3] * x + e[7] * y + e[11] * z + e[15];
        q[4] = w[0] * x + w[4] * y + w[8] * z + w[12]; q[5] = w[1] * x + w[5] * y + w[9] * z + w[13]; q[6] = w[2] * x + w[6] * y + w[10] * z + w[14];
        if (!flat) { N.set(nor.getX(i), nor.getY(i), nor.getZ(i)).applyMatrix3(NM).normalize(); q[7] = N.x; q[8] = N.y; q[9] = N.z; }
        if (uv) { q[10] = uv.getX(i); q[11] = uv.getY(i); }
      }
      if (flat) { half.set(P[1][4] - P[0][4], P[1][5] - P[0][5], P[1][6] - P[0][6]); V.set(P[2][4] - P[0][4], P[2][5] - P[0][5], P[2][6] - P[0][6]); N.crossVectors(half, V).normalize(); for (let k = 0; k < 3; k++) { P[k][7] = N.x; P[k][8] = N.y; P[k][9] = N.z; } }
      // Cut at the near plane, so a floor running under the camera is drawn whole.
      const near = cam.near; let poly: Float64Array[] = [P[0], P[1], P[2]];
      if (poly.some((q) => q[3] < near)) {
        if (poly.every((q) => q[3] < near)) continue;
        const cut: Float64Array[] = [];
        for (let k = 0; k < 3; k++) { const a = poly[k], b = poly[(k + 1) % 3]; if (a[3] >= near) cut.push(a); if (a[3] >= near !== b[3] >= near) { const s = (near - a[3]) / (b[3] - a[3]), c = new Float64Array(12); for (let j = 0; j < 12; j++) c[j] = a[j] + (b[j] - a[j]) * s; cut.push(c); } }
        poly = cut;
      }
      for (let k = 1; k + 1 < poly.length; k++) {
        const A = poly[0], B = poly[k], C = poly[k + 1];
        const ax = (A[0] / A[3] * 0.5 + 0.5) * width, ay = (0.5 - A[1] / A[3] * 0.5) * height, bx = (B[0] / B[3] * 0.5 + 0.5) * width, by = (0.5 - B[1] / B[3] * 0.5) * height, cx = (C[0] / C[3] * 0.5 + 0.5) * width, cy = (0.5 - C[1] / C[3] * 0.5) * height;
        const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        if (!Number.isFinite(area) || Math.abs(area) < 1e-9) continue;
        const back = area > 0 !== mirrored; // y runs down the picture; a mirrored object turns its faces round
        if (back && !two) continue;
        const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(width - 1, Math.ceil(Math.max(ax, bx, cx))), y0 = Math.max(0, Math.floor(Math.min(ay, by, cy))), y1 = Math.min(height - 1, Math.ceil(Math.max(ay, by, cy)));
        const ia = 1 / A[3], ib = 1 / B[3], ic = 1 / C[3];
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
          const px = x + 0.5, py = y + 0.5, u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, s = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, r = 1 - u - s;
          if (u < 0 || s < 0 || r < 0) continue;
          if (wire && Math.min(u, s, r) > 0.03) continue;
          const iw = u * ia + s * ib + r * ic, z = 1 / iw, i = y * width + x;
          if (z >= depth[i]) continue;
          const pa = u * ia * z, pb = s * ib * z, pc = r * ic * z, at = (j: number) => A[j] * pa + B[j] * pb + C[j] * pc;
          W.set(at(4), at(5), at(6)); N.set(at(7), at(8), at(9)).normalize(); if (back) N.negate(); V.copy(eye).sub(W).normalize();
          let cr = mc.r, cg = mc.g, cb = mc.b;
          if (tex && uv) { const U = at(10) * (rep?.x ?? 1), T = at(11) * (rep?.y ?? 1), tx = Math.min(tex.width - 1, Math.floor((U - Math.floor(U)) * tex.width)), ty = Math.min(tex.height - 1, Math.floor((T - Math.floor(T)) * tex.height)), j = (ty * tex.width + tx) * 4, q = tex.data!; cr *= (q[j] / 255) ** 2.2; cg *= (q[j + 1] / 255) ** 2.2; cb *= (q[j + 2] / 255) ** 2.2; }
          shade(mat, cr, cg, cb, spec, shiny, metal, 1 - rough);
          if (fog) { const k = Math.max(0, Math.min(1, (z - fog.near) / (fog.far - fog.near))); out[0] += (fog.color.r - out[0]) * k; out[1] += (fog.color.g - out[1]) * k; out[2] += (fog.color.b - out[2]) * k; }
          if (alpha >= 0.999) { depth[i] = z; ids[i] = id; lin[i * 3] = out[0]; lin[i * 3 + 1] = out[1]; lin[i * 3 + 2] = out[2]; } else { for (let j = 0; j < 3; j++) lin[i * 3 + j] = lin[i * 3 + j] * (1 - alpha) + out[j] * alpha; if (alpha > 0.6 || !ids[i]) ids[i] = id; }
          untone[i] = 1;
        }
      }
    }
  }
  for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) { const c = lin[i * 3 + k]; data[i * 4 + k] = gamma[Math.round((untone[i] ? film(c) : Math.max(0, Math.min(1, c))) * 4095)]; } data[i * 4 + 3] = 255; }
  return { width, height, data, ids, depth, names };
}

/** How many pixels each object really shows, and where they are (0..1 across and down). */
export function seen(p: Picture): Map<string, { pixels: number; x: number; y: number; edge: boolean; color: [number, number, number] }> {
  const out = new Map<string, { pixels: number; x: number; y: number; edge: boolean; color: [number, number, number] }>();
  for (let i = 0; i < p.ids.length; i++) {
    const id = p.ids[i]; if (!id) continue;
    const name = p.names[id - 1], x = i % p.width, y = Math.floor(i / p.width);
    let s = out.get(name); if (!s) { s = { pixels: 0, x: 0, y: 0, edge: false, color: [0, 0, 0] }; out.set(name, s); }
    s.pixels++; s.x += x; s.y += y; if (!x || !y || x === p.width - 1 || y === p.height - 1) s.edge = true;
    for (let k = 0; k < 3; k++) s.color[k] += p.data[i * 4 + k];
  }
  for (const s of out.values()) { s.x /= s.pixels * p.width; s.y /= s.pixels * p.height; s.color = s.color.map((c) => c / s.pixels) as [number, number, number]; }
  return out;
}
