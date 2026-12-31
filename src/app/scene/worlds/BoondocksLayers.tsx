/**
 * The Boondocks cosmos: a suburban street at dusk drawn the way a cel-animated show is drawn. Flat colour with thick
 * black ink outlines (an inverted hull behind every shape): a road with pavements and picket fences running into the
 * distance, houses either side, yard trees, lamps, mailboxes, a parked car, far houses and a water tower, cartoon
 * clouds and a low sun. Huey, Riley and Granddad are built here out of primitives as cel-shaded figures in the
 * street, and the title card (serif title with the white-outline silhouette of Huey and Riley) is drawn on a canvas
 * in code. A personal fan tribute to The Boondocks, not for commercial use; no picture is loaded. Same contract as
 * ElementalLayers.
 */
import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { num, OUT, type Props } from "./ElementalLayers";

const INK = "#120c0a";
const GROUND = -1.3; // where the street's y = 0 sits in the world (above the chat box on a phone)
type Part = { geo: THREE.BufferGeometry; colour: string; ink?: number };

/** Moves a geometry into the scene. */
function place(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  return geo;
}
/** The ink outline of a shape: the same shape grown by t on every side, drawn from behind in black. */
function inked(g: THREE.BufferGeometry, t: number): THREE.BufferGeometry {
  g.computeBoundingBox(); const b = g.boundingBox!, c = b.getCenter(new THREE.Vector3()), s = b.getSize(new THREE.Vector3());
  const o = g.clone(), k = (v: number) => (v + 2 * t) / Math.max(0.05, v);
  o.translate(-c.x, -c.y, -c.z); o.scale(k(s.x), k(s.y), k(s.z)); o.translate(c.x, c.y, c.z);
  return o;
}
/** Flat colour meshes, one per colour, and one merged ink hull behind them. */
function celMeshes(parts: Part[], hull = 0.16): { fills: THREE.Mesh[]; ink: THREE.Mesh } {
  const byColour = new Map<string, THREE.BufferGeometry[]>(), hulls: THREE.BufferGeometry[] = [];
  for (const p of parts) {
    const a = byColour.get(p.colour) ?? []; a.push(p.geo); byColour.set(p.colour, a);
    if (p.ink !== 0) hulls.push(inked(p.geo, p.ink ?? hull));
  }
  const fills = [...byColour].map(([colour, gs]) => { const m = new THREE.Mesh(mergeGeometries(gs)!, new THREE.MeshBasicMaterial({ color: colour })); gs.forEach((g) => g.dispose()); return m; });
  const ink = new THREE.Mesh(mergeGeometries(hulls)!, new THREE.MeshBasicMaterial({ color: INK, side: THREE.BackSide }));
  hulls.forEach((g) => g.dispose());
  return { fills, ink };
}
const disposeGroup = (g: THREE.Object3D) => g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); const mat = m.material as THREE.Material; (mat as THREE.ShaderMaterial).uniforms?.uAtlas?.value?.dispose?.(); (mat as THREE.MeshBasicMaterial).map?.dispose?.(); mat.dispose(); } });
const B = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const SP = (r: number, sx = 1, sy = 1, sz = 1) => { const g = new THREE.SphereGeometry(r, 14, 10); g.scale(sx, sy, sz); return g; };
const CY = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);

/** The street that surrounds the viewer: road and pavements down the middle, two rows of houses, yards and sky. */
export function SuburbanStreet({ layer }: Props) {
  const group = useMemo(() => {
    const parts: Part[] = [], add = (geo: THREE.BufferGeometry, colour: string, ink = 0.15) => { parts.push({ geo, colour, ink }); };
    const r = rng(41);

    // ---- Road, kerbs, pavements, lawns, centre line.
    add(place(B(8.8, 0.4, 112), 0, -0.2, -32), "#3c3946", 0.12);
    for (const s of [-1, 1]) {
      add(place(B(0.28, 0.34, 108), s * 4.45, 0.15, -32), "#efe6d2", 0.08);
      add(place(B(1.75, 0.3, 108), s * 5.2, 0.13, -32), "#d9c5a3", 0.1);
      add(place(B(7.6, 0.2, 108), s * 9.75, 0.06, -32), "#4d7a39", 0.1);
      add(place(B(1.5, 0.08, 104), s * 8.0, 0.17, -32), "#5a8a44", 0);
    }
    for (let z = 16; z >= -68; z -= 5.6) add(place(B(0.34, 0.05, 2.5), 0, 0.03, z), "#ffd166", 0);

    // ---- A house: walls, pyramid roof and chimney, lit windows with ink bars, a door with a path and porch light.
    const house = (hx: number, hz: number, ry: number, w: number, h: number, wall: string, roof: string, roofH: number, floor2: boolean, doorSide: number) => {
      const addH = (geo: THREE.BufferGeometry, colour: string, lx: number, ly: number, lz: number, ink = 0.14, rx = 0, ryy = 0, rz = 0) => {
        place(geo, lx, ly, lz, rx, ryy, rz); geo.applyMatrix4(new THREE.Matrix4().makeRotationY(ry)); geo.translate(hx, 0, hz); parts.push({ geo, colour, ink });
      };
      const depth = 6.2, y0 = 0.18, front = depth / 2 + 0.05;
      addH(B(w, h, depth), wall, 0, y0 + h / 2, 0, 0.22);
      addH(B(w + 0.16, 0.28, depth + 0.16), "#f6ead4", 0, y0 + 0.13, 0, 0.06);
      addH(new THREE.ConeGeometry(w * 0.82, roofH, 4), roof, 0, y0 + h + roofH / 2, 0, 0.24, 0, Math.PI / 4, 0);
      addH(B(w + 0.3, 0.26, depth + 0.3), roof, 0, y0 + h + 0.05, 0, 0.06);
      addH(B(0.95, 2.2, 0.95), roof, w * 0.28, y0 + h + roofH * 0.55, -0.8, 0.1);
      addH(B(1.1, 0.22, 1.1), "#3a2a22", w * 0.28, y0 + h + roofH * 0.55 + 1.12, -0.8, 0.06);
      // Door + step + path to the pavement.
      const dx = doorSide * w * 0.24;
      addH(B(1.25, 2.35, 0.18), "#5a3324", dx, y0 + 1.2, front, 0.08);
      addH(B(0.12, 0.12, 0.2), "#ffd166", dx + 0.36, y0 + 1.2, front + 0.06, 0);
      addH(B(1.8, 0.22, 0.7), "#cbb693", dx, 0.12, front + 0.35, 0.05);
      const pathX = hx + Math.cos(ry) * 0 + Math.sin(ry) * (front + 2.0) + Math.cos(ry) * dx, pathZ = hz + Math.cos(ry) * (front + 2.0) - Math.sin(ry) * dx;
      add(place(B(Math.abs(Math.sin(ry)) > 0.5 ? 3.4 : 1.35, 0.1, Math.abs(Math.sin(ry)) > 0.5 ? 1.35 : 3.4), pathX, 0.15, pathZ), "#cbb693", 0.04);
      // Lit windows with black cross bars and a sill.
      const win = (lx: number, ly: number, ww = 1.45, hh = 1.4) => {
        addH(B(ww + 0.24, hh + 0.24, 0.12), "#f6ead4", lx, ly, front, 0.05);
        addH(B(ww, hh, 0.16), "#ffd66b", lx, ly, front + 0.02, 0.06);
        addH(B(0.13, hh, 0.2), INK, lx, ly, front + 0.04, 0);
        addH(B(ww, 0.13, 0.2), INK, lx, ly, front + 0.04, 0);
        addH(B(ww + 0.4, 0.18, 0.34), "#f6ead4", lx, ly - hh / 2 - 0.18, front + 0.06, 0.04);
      };
      win(-doorSide * w * 0.24, y0 + h * 0.58);
      win(doorSide * w * 0.3, y0 + h * 0.58);
      if (floor2) {
        win(-w * 0.27, y0 + h * 0.8 - 0.2, 1.25, 1.2); win(0, y0 + h * 0.8 - 0.2, 1.25, 1.2); win(w * 0.27, y0 + h * 0.8 - 0.2, 1.25, 1.2);
        addH(B(w + 0.1, 0.24, 0.14), "#f6ead4", 0, y0 + h * 0.52, front, 0.05);
      }
      // Porch light above the door.
      addH(SP(0.22), "#ffe49a", dx, y0 + 2.55, front + 0.14, 0.06);
      // A chimney-side vent and a couple of bushes at the wall foot.
      addH(SP(0.85, 1.25, 0.9, 0.85), "#3d7a3d", -doorSide * w * 0.36, 0.75, front + 0.55, 0.12);
      addH(SP(0.6, 1.2, 0.85, 0.9), "#4f9147", -doorSide * w * 0.36 + 1.5, 0.62, front + 0.5, 0.1);
    };
    const walls = ["#f1d6b3", "#cfe0b8", "#e8b4a0", "#f0c98e", "#b9c9d6", "#e5a48a"];
    const roofs = ["#8a3b2f", "#5d4a6e", "#7a4a2a", "#6b2f3a", "#3f5a6e", "#3d6b4a"];
    // Left row, fronts facing the street (+x); right row facing -x. Staggered along the road.
    const leftZ = [-6, -18.5, -31, -43.5, -56], rightZ = [-12.5, -25, -37.5, -50, -62.5];
    leftZ.forEach((z, i) => house(-10.8, z, Math.PI / 2, 8.6 + (i % 2) * 0.9, 5.0 + (i % 3) * 0.55, walls[i % 6], roofs[i % 6], 3.0 + (i % 2) * 0.5, i % 2 === 1, i % 2 ? -1 : 1));
    rightZ.forEach((z, i) => house(10.8, z, -Math.PI / 2, 8.6 + ((i + 1) % 2) * 0.9, 5.2 + ((i + 1) % 3) * 0.5, walls[(i + 3) % 6], roofs[(i + 2) % 6], 3.0 + ((i + 1) % 2) * 0.45, i % 2 === 0, i % 2 ? 1 : -1));
    // Far row across the end of the street, facing the viewer.
    [-11.5, 0.5, 11.5].forEach((x, i) => house(x, -74, 0, 9.0 + (i % 2), 5.4 + i * 0.35, walls[(i + 1) % 6], roofs[(i + 4) % 6], 3.2, i === 1, i === 1 ? -1 : 1));

    // ---- Yard trees and big near trees that frame the view.
    const tree = (x: number, z: number, s: number, slim = false) => {
      add(place(CY(0.3 * s, 0.44 * s, 3.2 * s, 9), x, 1.6 * s, z, 0, 0, (r() - 0.5) * 0.08), "#6b4428", 0.14 * s);
      add(place(SP(2.1 * s, 1.05, 0.95, 1.0), x, 4.1 * s, z), "#3d7a3d", 0.2 * s);
      if (!slim) { add(place(SP(1.5 * s), x - 1.55 * s, 3.3 * s, z + 0.4 * s), "#4f9147", 0.18 * s); add(place(SP(1.5 * s), x + 1.5 * s, 3.2 * s, z - 0.35 * s), "#36703a", 0.18 * s); }
      add(place(SP(1.2 * s), x + 0.2 * s, 5.25 * s, z), "#5aa04e", 0.17 * s);
    };
    [[-8.3, -12.2, 0.62], [-8.2, -24.8, 0.58], [-8.4, -37.2, 0.64], [-8.2, -49.8, 0.6], [-8.3, -62.2, 0.58],
     [8.3, -18.8, 0.6], [8.2, -31.2, 0.64], [8.4, -43.8, 0.58], [8.2, -56.2, 0.62], [8.3, -68.2, 0.58],
     [-8.4, -0.5, 0.6], [8.4, -6.2, 0.6],
     [-7.3, 4.0, 1.45], [7.4, 1.0, 1.35]].forEach(([x, z, s], i) => tree(x, z, s, i >= 12));
    [[-15, -80, 1.3], [16, -82, 1.4]].forEach(([x, z, s]) => tree(x, z, s));

    // ---- Picket fences along both pavements, rails and posts.
    const doorZ = new Map<number, number>();
    leftZ.forEach((z, i) => doorZ.set(z, z + ((i % 2 ? -1 : 1) * (8.6 + (i % 2) * 0.9) * 0.24)));
    rightZ.forEach((z, i) => doorZ.set(z, z - ((i % 2 ? 1 : -1) * (8.6 + ((i + 1) % 2) * 0.9) * 0.24)));
    for (const side of [-1, 1]) {
      for (let z = 8; z >= -68; z -= 0.95) {
        let gap = false;
        doorZ.forEach((dz, hz) => { if (Math.sign(hz) === side && Math.abs(z - dz) < 1.35) gap = true; });
        if (gap) continue;
        add(place(B(0.14, 1.12, 0.27), side * 6.25, 0.66, z), "#f7efe0", 0.06);
        add(place(new THREE.ConeGeometry(0.17, 0.24, 4), side * 6.25, 1.34, z, 0, Math.PI / 4, 0), "#f7efe0", 0.045);
      }
      add(place(B(0.12, 0.17, 78), side * 6.29, 0.48, -29), "#f7efe0", 0.05);
      add(place(B(0.12, 0.17, 78), side * 6.29, 0.96, -29), "#f7efe0", 0.05);
    }

    // ---- Street lamps (with warm bulbs), mailboxes, a hydrant, a bin and a parked car.
    for (const side of [-1, 1]) for (const z of [6, -10, -26, -42, -58]) {
      add(place(CY(0.15, 0.22, 7.0, 9), side * 5.0, 3.5, z, 0, 0, 0), "#2a2530", 0.1);
      add(place(B(1.7, 0.16, 0.16), side * 4.25, 6.96, z), "#2a2530", 0.07);
      add(place(SP(0.5), side * 3.45, 6.75, z), "#ffe49a", 0.1);
      add(place(B(0.9, 0.14, 0.5), side * 3.45, 7.12, z), "#2a2530", 0.07);
    }
    leftZ.forEach((z, i) => { const mz = z + 2.6; add(place(B(0.13, 0.95, 0.13), -5.95, 0.6, mz), "#6b4428", 0.06); add(place(B(0.44, 0.38, 0.74), -5.95, 1.2, mz), ["#e0504a", "#3f6fa0", "#e0a33a"][i % 3], 0.07); });
    rightZ.forEach((z, i) => { const mz = z + 2.6; add(place(B(0.13, 0.95, 0.13), 5.95, 0.6, mz), "#6b4428", 0.06); add(place(B(0.44, 0.38, 0.74), 5.95, 1.2, mz), ["#3f6fa0", "#e0a33a", "#e0504a"][i % 3], 0.07); });
    add(place(CY(0.24, 0.28, 0.95, 8), -4.95, 0.6, 1.6), "#e0504a", 0.08); add(place(SP(0.3, 1, 0.9, 1), -4.95, 1.15, 1.6), "#e0504a", 0.07);
    add(place(B(1.0, 1.25, 1.0), 6.2, 0.75, -3.5), "#3d6b4a", 0.1); add(place(B(1.12, 0.16, 1.12), 6.2, 1.44, -3.5), "#2f4a3a", 0.07);
    // Parked car on the right of the road, facing away.
    const cx = 2.95, cz = -27;
    add(place(B(2.0, 1.05, 4.4), cx, 0.95, cz), "#8a4a3a", 0.14);
    add(place(B(1.8, 0.88, 2.25), cx, 1.86, cz + 0.25), "#c9b79a", 0.13);
    add(place(B(1.86, 0.5, 0.06), cx, 1.86, cz + 1.4), "#2a2438", 0.03); add(place(B(0.06, 0.5, 1.8), cx - 0.92, 1.86, cz + 0.25), "#2a2438", 0.03); add(place(B(0.06, 0.5, 1.8), cx + 0.92, 1.86, cz + 0.25), "#2a2438", 0.03);
    for (const sx of [-1, 1]) for (const sz of [-1.4, 1.4]) add(place(CY(0.46, 0.46, 0.34, 10), cx + sx * 0.95, 0.46, cz + sz, 0, 0, Math.PI / 2), "#1c1820", 0.08);
    add(place(B(2.04, 0.24, 0.3), cx, 0.56, cz + 2.2), "#efe6d2", 0.06); add(place(B(2.04, 0.24, 0.3), cx, 0.56, cz - 2.2), "#efe6d2", 0.06);
    for (const sx of [-1, 1]) { add(place(B(0.42, 0.22, 0.1), cx + sx * 0.62, 1.05, cz + 2.22), "#fff0c0", 0.04); add(place(B(0.44, 0.24, 0.1), cx + sx * 0.62, 1.08, cz - 2.22), "#e0504a", 0.04); }

    // ---- Power poles and wires, and a water tower on the far skyline.
    for (const side of [-1, 1]) {
      for (const z of [-16, -48]) {
        add(place(CY(0.2, 0.28, 8.6, 9), side * 6.55, 4.3, z), "#5a4636", 0.1);
        add(place(B(2.4, 0.16, 0.16), side * 6.3, 8.1, z), "#5a4636", 0.07);
        for (const o of [-0.9, 0, 0.9]) add(place(B(0.13, 0.3, 0.13), side * 6.3 + o, 8.3, z), "#3a2c22", 0.04);
      }
      add(place(B(0.05, 0.05, 86), side * 5.4, 8.42, -26), INK, 0); add(place(B(0.05, 0.05, 86), side * 6.3, 8.42, -26), INK, 0);
    }
    for (const [lx, lz] of [[-1.6, -82], [1.6, -82], [0, -85]] as const) add(place(CY(0.18, 0.24, 7, 7), 15 + lx * 0.5, 3.5, -77 + lz * 0.1, 0, 0, 0), "#3a4650", 0.07);
    add(place(CY(3.1, 3.1, 4.2, 16), 15, 10.6, -77), "#9a8468", 0.2);
    add(place(new THREE.ConeGeometry(3.5, 2.0, 16), 15, 13.7, -77), "#3f5a6e", 0.2);
    add(place(CY(0.3, 0.3, 0.9, 8), 15, 14.9, -77), "#3a4650", 0.08);

    const { fills, ink } = celMeshes(parts, 0.15);
    const g = new THREE.Group().add(ink, ...fills);
    // Warm halos round the lamp bulbs: one instanced additive quad per bulb.
    const bulbs: Array<[number, number, number]> = [];
    for (const side of [-1, 1]) for (const z of [6, -10, -26, -42, -58]) bulbs.push([side * 3.45, 6.75, z]);
    const glowGeo = new THREE.PlaneGeometry(1, 1), glow = new THREE.InstancedMesh(glowGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.4); gl_FragColor = vec4(1.0, 0.82, 0.5, a * 0.55); }`,
    }), bulbs.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion();
    bulbs.forEach(([x, y, z], i) => { M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(7.2, 7.2, 1)); glow.setMatrixAt(i, M); });
    glow.frustumCulled = false;
    g.add(glow);
    g.position.y = GROUND;
    return g;
  }, [layer]);
  useEffect(() => () => disposeGroup(group), [group]);
  return <primitive object={group} />;
}

// ---------------------------------------------------------------------------------------------------------------
// The characters: Huey, Riley and Granddad, cel-shaded figures built from primitives with ink outlines.
// ---------------------------------------------------------------------------------------------------------------
type Figure = { body: Part[]; head: Part[]; neck: number };
function put(list: Part[], geo: THREE.BufferGeometry, colour: string, x: number, y: number, z: number, ink = 0.055, rx = 0, ry = 0, rz = 0) {
  place(geo, x, y, z, rx, ry, rz); list.push({ geo, colour, ink });
}
/** A cel face: big flat head, large white eyes with brown iris and black pupil, strong brows, nose and mouth. */
function face(h: Part[], o: { skin: string; stern: number; smirk?: boolean; brow?: string }) {
  put(h, SP(0.72, 1.02, 0.98, 0.94), o.skin, 0, 0.82, 0, 0.07);
  for (const s of [-1, 1]) put(h, SP(0.17, 1, 1, 0.62), o.skin, s * 0.72, 0.78, 0, 0.045);
  for (const s of [-1, 1]) {
    put(h, SP(0.25, 0.78, 1.05, 0.36), "#fbf6e8", s * 0.28, 0.86, 0.63, 0.032);
    put(h, SP(0.125, 1, 1, 0.5), "#3d2416", s * 0.275, 0.83, 0.73, 0);
    put(h, SP(0.06, 1, 1, 0.5), INK, s * 0.27, 0.83, 0.78, 0);
    const lift = o.smirk && s > 0 ? 0.07 : 0;
    put(h, B(0.36, 0.095, 0.12), o.brow ?? INK, s * 0.29, 1.13 - lift, 0.68, 0, 0, 0, s * (o.stern > 0.5 ? 0.26 : 0.08) + (o.smirk && s > 0 ? -0.18 : 0));
  }
  put(h, SP(0.1, 1, 0.9, 0.95), "#7d4d2e", 0, 0.64, 0.7, 0.025);
  put(h, B(0.34, 0.08, 0.1), INK, o.smirk ? 0.06 : 0.02, 0.4, 0.68, 0, 0, 0, o.smirk ? -0.18 : 0.06);
  if (o.smirk) put(h, B(0.13, 0.08, 0.1), INK, 0.23, 0.455, 0.68, 0, 0, 0, 0.6);
}

/** Huey: tall, big afro, tan jacket over a white tee, baggy jeans, white sneakers, stern brows. */
function hueyFigure(): Figure {
  const skin = "#a86b42", jacket = "#b07a4e", trim = "#96643d", jeans = "#3b4c74", shoe = "#f4f0e4", hair = "#1c1310", b: Part[] = [], h: Part[] = [];
  for (const s of [-1, 1]) {
    put(b, B(0.66, 1.62, 0.76), jeans, s * 0.4, 1.33, 0, 0.065);
    put(b, B(0.74, 0.34, 0.84), jeans, s * 0.4, 0.62, 0.05, 0.045);
    put(b, B(0.8, 0.4, 1.12), shoe, s * 0.4, 0.22, 0.15, 0.06);
    put(b, B(0.82, 0.1, 0.3), "#cfc8b8", s * 0.4, 0.28, 0.62, 0.03);
    put(b, B(0.54, 1.5, 0.62), jacket, s * 1.02, 2.92, 0.06, 0.065, 0, 0, s * 0.13);
    put(b, B(0.56, 0.2, 0.64), trim, s * 0.9, 2.16, 0.16, 0.04);
  }
  put(b, B(1.62, 1.72, 0.94), jacket, 0, 3.0, 0, 0.075);
  put(b, B(1.66, 0.22, 0.98), trim, 0, 2.18, 0, 0.05);
  put(b, B(0.58, 1.42, 0.12), "#f6f0e2", 0, 2.96, 0.48, 0.045);
  put(b, B(0.12, 1.42, 0.14), trim, -0.33, 2.96, 0.48, 0.03); put(b, B(0.12, 1.42, 0.14), trim, 0.33, 2.96, 0.48, 0.03);
  put(b, B(0.66, 0.24, 0.22), trim, -0.44, 3.74, 0.34, 0.045, 0.25, 0, -0.45); put(b, B(0.66, 0.24, 0.22), trim, 0.44, 3.74, 0.34, 0.045, 0.25, 0, 0.45);
  put(b, CY(0.3, 0.3, 0.42, 10), skin, 0, 3.86, 0, 0.05);
  face(h, { skin, stern: 1 });
  put(h, B(1.16, 0.22, 0.36), hair, 0, 1.45, 0.3, 0.05);
  put(h, SP(1.08, 1.16, 0.98, 0.84), hair, 0, 1.3, -0.32, 0.085);
  for (const [x, y, z, rad] of [[-1.02, 1.18, -0.3, 0.52], [1.02, 1.18, -0.3, 0.52], [-0.66, 1.86, -0.3, 0.5], [0.66, 1.86, -0.3, 0.5], [0, 2.06, -0.32, 0.52], [-0.5, 2.0, -0.62, 0.46], [0.5, 2.0, -0.62, 0.46], [0, 1.05, -0.84, 0.58], [-0.68, 0.6, -0.56, 0.42], [0.68, 0.6, -0.56, 0.42]] as const) put(h, SP(rad, 1, 0.96, 0.95), hair, x, y, z, 0.055);
  return { body: b, head: h, neck: 3.72 };
}

/** Riley: shorter, cornrows with braids, white tank top, baggy jeans, white sneakers, a cocky smirk. */
function rileyFigure(): Figure {
  const skin = "#a86b42", jeans = "#2f3f66", tank = "#f6f1e4", shoe = "#f4f0e4", hair = "#1c1310", b: Part[] = [], h: Part[] = [];
  for (const s of [-1, 1]) {
    put(b, B(0.62, 1.56, 0.72), jeans, s * 0.38, 1.28, 0, 0.065);
    put(b, B(0.7, 0.32, 0.8), jeans, s * 0.38, 0.58, 0.05, 0.045);
    put(b, B(0.78, 0.4, 1.08), shoe, s * 0.38, 0.21, 0.15, 0.06);
    put(b, B(0.8, 0.1, 0.3), "#cfc8b8", s * 0.38, 0.27, 0.6, 0.03);
    put(b, B(0.44, 1.36, 0.52), skin, s * 0.94, 2.86, 0.04, 0.055, 0, 0, s * 0.09);
    put(b, SP(0.26, 1, 1, 0.9), skin, s * 0.98, 2.12, 0.1, 0.05);
  }
  put(b, B(1.46, 1.6, 0.88), tank, 0, 2.86, 0, 0.07);
  put(b, B(1.5, 0.18, 0.92), "#e6dfcf", 0, 2.12, 0, 0.04);
  put(b, B(0.56, 0.34, 0.1), skin, 0, 3.44, 0.45, 0.03);
  put(b, B(0.24, 0.3, 0.14), tank, -0.4, 3.56, 0.42, 0.03); put(b, B(0.24, 0.3, 0.14), tank, 0.4, 3.56, 0.42, 0.03);
  put(b, CY(0.27, 0.28, 0.4, 10), skin, 0, 3.66, 0, 0.045);
  face(h, { skin, stern: 0.3, smirk: true });
  for (let i = -2; i <= 2; i++) put(h, CY(0.075, 0.075, 1.3, 8), hair, i * 0.25, 1.56 - Math.abs(i) * 0.055, -0.02, 0.032, 1.36, 0, 0);
  put(h, B(1.08, 0.12, 0.22), hair, 0, 1.44, 0.42, 0.03);
  put(h, B(0.13, 0.8, 0.16), hair, -0.66, 0.98, -0.36, 0.04, 0, 0, 0.06); put(h, B(0.13, 0.8, 0.16), hair, 0.66, 0.98, -0.36, 0.04, 0, 0, -0.06);
  put(h, SP(0.09), "#e0a33a", -0.7, 0.56, -0.36, 0.03); put(h, SP(0.09), "#e0a33a", 0.7, 0.56, -0.36, 0.03);
  return { body: b, head: h, neck: 3.62 };
}

/** Granddad: bald with white side puffs, glasses, a grey moustache, green cardigan over a white shirt and khakis. */
function granddadFigure(): Figure {
  const skin = "#9a6038", knit = "#7d9a6a", knit2 = "#648058", shirt = "#f6f0e2", khaki = "#c8b68a", shoe = "#5a3a28", b: Part[] = [], h: Part[] = [];
  for (const s of [-1, 1]) {
    put(b, B(0.68, 1.78, 0.78), khaki, s * 0.4, 1.38, 0, 0.065);
    put(b, B(0.72, 0.3, 0.8), khaki, s * 0.4, 0.6, 0.04, 0.045);
    put(b, B(0.82, 0.42, 1.12), shoe, s * 0.4, 0.22, 0.16, 0.06);
    put(b, B(0.56, 1.55, 0.64), knit, s * 1.02, 3.42, 0.04, 0.065, 0, 0, s * 0.12);
    put(b, B(0.58, 0.2, 0.66), knit2, s * 0.92, 2.66, 0.12, 0.04);
    put(b, SP(0.26, 1, 1, 0.9), skin, s * 0.9, 2.62, 0.2, 0.05);
  }
  put(b, B(1.7, 1.86, 0.98), knit, 0, 3.42, 0, 0.075);
  put(b, B(1.74, 0.22, 1.02), knit2, 0, 2.55, 0, 0.05);
  put(b, B(0.5, 0.72, 0.1), shirt, 0, 3.94, 0.5, 0.03);
  put(b, B(0.34, 0.2, 0.14), shirt, -0.3, 4.2, 0.48, 0.03, 0, 0, -0.5); put(b, B(0.34, 0.2, 0.14), shirt, 0.3, 4.2, 0.48, 0.03, 0, 0, 0.5);
  put(b, CY(0.3, 0.32, 0.4, 10), skin, 0, 4.5, 0, 0.05);
  face(h, { skin, stern: 0.15, brow: "#e8e3d8" });
  for (const s of [-1, 1]) {
    put(h, new THREE.TorusGeometry(0.23, 0.05, 6, 14), "#2a1c18", s * 0.3, 0.86, 0.71, 0.022);
    put(h, B(0.12, 0.06, 0.22), "#2a1c18", s * 0.56, 0.88, 0.6, 0.02);
  }
  put(h, B(0.16, 0.055, 0.1), "#2a1c18", 0, 0.88, 0.73, 0.02);
  put(h, B(0.28, 0.14, 0.16), "#ece7dc", -0.16, 0.53, 0.71, 0.035, 0, 0, -0.18); put(h, B(0.28, 0.14, 0.16), "#ece7dc", 0.16, 0.53, 0.71, 0.035, 0, 0, 0.18);
  put(h, SP(0.3, 1, 1.12, 0.9), "#ece7dc", -0.66, 0.92, -0.06, 0.045); put(h, SP(0.3, 1, 1.12, 0.9), "#ece7dc", 0.66, 0.92, -0.06, 0.045);
  put(h, SP(0.34, 1.25, 0.92, 0.82), "#ece7dc", 0, 0.9, -0.52, 0.045);
  return { body: b, head: h, neck: 4.42 };
}

/** Huey, Riley and Granddad standing in the street, breathing and looking around so they never freeze. */
export function BoondocksCharacters({ layer, time }: Props) {
  const root = useRef<THREE.Group>(null);
  const built = useMemo(() => {
    const people: Array<{ g: THREE.Group; hg: THREE.Group; x: number; y: number; z: number; ry: number }> = [];
    const mk = (fig: Figure, x: number, y: number, z: number, ry: number, hull: number) => {
      const b = celMeshes(fig.body, hull), h = celMeshes(fig.head, hull), g = new THREE.Group(), hg = new THREE.Group();
      hg.add(h.ink, ...h.fills); hg.position.y = fig.neck;
      g.add(b.ink, ...b.fills, hg); g.position.set(x, y, z); g.rotation.y = ry;
      people.push({ g, hg, x, y, z, ry }); return g;
    };
    const all = new THREE.Group();
    all.add(mk(granddadFigure(), 0.15, 0.02, -13.4, 0.0, 0.06));
    all.add(mk(hueyFigure(), -3.4, 0.02, -8.6, 0.08, 0.062));
    all.add(mk(rileyFigure(), 3.5, 0.02, -8.2, -0.08, 0.06));
    all.position.y = GROUND;
    return { all, people };
  }, [layer]);
  useEffect(() => () => disposeGroup(built.all), [built]);
  useFrame(() => {
    const t = time.value;
    built.people.forEach((p, i) => {
      p.g.position.y = p.y + Math.sin(t * (1.2 + i * 0.22) + i * 2.1) * 0.07;
      p.g.rotation.y = p.ry + Math.sin(t * 0.62 + i * 1.7) * 0.075;
      p.hg.rotation.y = Math.sin(t * 0.5 + i * 1.3) * 0.18;
      p.hg.rotation.z = Math.sin(t * 0.95 + i) * 0.018;
    });
  });
  return <primitive ref={root} object={built.all} />;
}

// ---------------------------------------------------------------------------------------------------------------
// The title card: cream-orange card, tall serif THE BOONDOCKS, and the white-outline silhouette of the brothers.
// ---------------------------------------------------------------------------------------------------------------
function titleTexture(): THREE.CanvasTexture {
  const W = 1024, H = 400, cv = document.createElement("canvas"), g = (cv.width = W, cv.height = H, cv.getContext("2d")!), r = rng(7);
  const rr = (x: number, y: number, w: number, h: number, k: number) => { g.beginPath(); g.moveTo(x + k, y); g.arcTo(x + w, y, x + w, y + h, k); g.arcTo(x + w, y + h, x, y + h, k); g.arcTo(x, y + h, x, y, k); g.arcTo(x, y, x + w, y, k); g.closePath(); };
  // Card: warm dusk orange with subtle grain and a thick ink border.
  const grad = g.createLinearGradient(0, 0, 0, H); grad.addColorStop(0, "#e8792b"); grad.addColorStop(0.55, "#f29a3f"); grad.addColorStop(1, "#f7c05a");
  rr(8, 8, W - 16, H - 16, 30); g.fillStyle = grad; g.fill(); g.save(); g.clip();
  for (let i = 0; i < 700; i++) { g.globalAlpha = 0.04 + r() * 0.06; g.fillStyle = r() > 0.5 ? "#fff3d0" : "#5a1c0c"; g.fillRect(r() * W, r() * H, 2 + r() * 26, 1 + r() * 3); }
  g.restore(); g.globalAlpha = 1;
  rr(8, 8, W - 16, H - 16, 30); g.lineWidth = 16; g.strokeStyle = "#1a0d08"; g.stroke();
  rr(28, 28, W - 56, H - 56, 16); g.lineWidth = 4; g.strokeStyle = "#fff0d0"; g.globalAlpha = 0.75; g.stroke(); g.globalAlpha = 1;
  // Ground line for the silhouettes.
  g.fillStyle = "#1a0d08"; g.fillRect(690, 342, 310, 9);
  // White-outline silhouettes: white fill, ink outline, and an outer white outline round the ink.
  const sil = (kind: "huey" | "riley", cx: number, feet: number, s: number) => {
    g.save(); g.translate(cx, feet); g.scale(s, -s);
    const shapes: Array<() => void> = [];
    const rect = (x: number, y: number, w: number, h: number) => shapes.push(() => { g.beginPath(); g.rect(x, y, w, h); });
    const ell = (x: number, y: number, rx: number, ry: number) => shapes.push(() => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 7); });
    if (kind === "huey") {
      rect(-0.7, 0.05, 0.58, 2.1); rect(0.12, 0.05, 0.58, 2.1); ell(-0.41, 0.08, 0.42, 0.14); ell(0.41, 0.08, 0.42, 0.14);
      rect(-0.88, 2.05, 1.76, 1.85); ell(-1.0, 2.95, 0.28, 0.9); ell(1.0, 2.95, 0.28, 0.9);
      ell(0, 4.62, 0.66, 0.68);
      ell(0, 5.42, 1.08, 0.95); ell(-0.86, 5.02, 0.56, 0.52); ell(0.86, 5.02, 0.56, 0.52); ell(-0.6, 5.86, 0.5, 0.46); ell(0.6, 5.86, 0.5, 0.46); ell(0, 6.12, 0.52, 0.46);
    } else {
      rect(-0.62, 0.05, 0.52, 1.85); rect(0.1, 0.05, 0.52, 1.85); ell(-0.36, 0.08, 0.4, 0.13); ell(0.36, 0.08, 0.4, 0.13);
      rect(-0.74, 1.82, 1.48, 1.62); ell(-0.96, 2.7, 0.22, 0.82); ell(0.96, 2.7, 0.22, 0.82);
      ell(0, 4.16, 0.78, 0.76);
      for (let i = -2; i <= 2; i++) ell(i * 0.28, 4.86 - Math.abs(i) * 0.07, 0.13, 0.12);
      rect(-0.84, 3.5, 0.2, 0.8); rect(0.64, 3.5, 0.2, 0.8);
    }
    const pass = (lw: number, style: string, fill: string | null) => { g.lineWidth = lw; g.strokeStyle = style; g.fillStyle = fill ?? "rgba(0,0,0,0)"; g.lineJoin = "round"; g.lineCap = "round"; shapes.forEach((f) => { f(); g.stroke(); if (fill) g.fill(); }); };
    pass(0.2, "#fff7e6", null); // outer white outline
    pass(0.1, "#1a0d08", "#fff7e6"); // ink outline and white fill
    // A few ink marks inside so they still read as the brothers: eyes, brows, tee, stripe.
    g.fillStyle = "#1a0d08"; g.strokeStyle = "#1a0d08"; g.lineCap = "round";
    const dot = (x: number, y: number, rad: number) => { g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
    if (kind === "huey") {
      dot(-0.26, 4.66, 0.075); dot(0.26, 4.66, 0.075);
      g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.42, 4.86); g.lineTo(-0.12, 4.8); g.moveTo(0.42, 4.86); g.lineTo(0.12, 4.8); g.stroke();
      g.beginPath(); g.moveTo(0, 2.12); g.lineTo(0, 3.88); g.lineWidth = 0.07; g.stroke(); dot(0, 3.96, 0.06); dot(0, 3.56, 0.06);
    } else {
      dot(-0.28, 4.22, 0.075); dot(0.28, 4.22, 0.075);
      g.lineWidth = 0.08; g.beginPath(); g.moveTo(-0.4, 4.02); g.lineTo(-0.16, 3.98); g.moveTo(0.24, 4.08); g.lineTo(0.46, 4.22); g.stroke();
      g.beginPath(); g.moveTo(-0.5, 2.2); g.lineTo(0.5, 2.2); g.lineWidth = 0.07; g.stroke();
    }
    g.restore();
  };
  sil("riley", 772, 340, 27);
  sil("huey", 912, 340, 31);
  // Title: tall serif capitals with a hard cream shadow, as on the show's title card.
  const title = (text: string, x: number, y: number, size: number, fit: number, track: number) => {
    g.save(); g.font = `900 ${size}px Georgia, "Times New Roman", serif`; const w = g.measureText(text).width + track * (text.length - 1), sx = fit / w;
    g.translate(x + 6, y + 6); g.scale(sx, 1.12); g.fillStyle = "#fff0d0"; g.fillText(text, track * 0.5, 0); g.restore();
    g.save(); g.font = `900 ${size}px Georgia, "Times New Roman", serif`; g.translate(x, y); g.scale(sx, 1.12); g.fillStyle = "#24100a"; g.fillText(text, track * 0.5, 0); g.restore();
  };
  title("THE", 58, 105, 58, 190, 14);
  title("BOONDOCKS", 50, 268, 148, 655, 2);
  g.fillStyle = "#fff0d0"; g.fillRect(58, 292, 655, 6);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  void document.fonts?.load('900 60px Georgia').then(() => t.needsUpdate = true, () => undefined);
  return t;
}
/** The show's title card floating over the street: warm card, serif title, white-outline silhouettes of the brothers. */
export function BoondocksTitle({ layer, time }: Props) {
  const ref = useRef<THREE.Group>(null);
  const mesh = useMemo(() => new THREE.Mesh(new THREE.PlaneGeometry(22, 8.6), new THREE.MeshBasicMaterial({ map: titleTexture(), transparent: true, depthWrite: false, toneMapped: false })), []);
  mesh.renderOrder = 1;
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.MeshBasicMaterial).map?.dispose(); (mesh.material as THREE.Material).dispose(); }, [mesh]);
  useFrame(() => { if (ref.current) { ref.current.position.y = Math.sin(time.value * 0.5) * 0.22; ref.current.rotation.z = Math.sin(time.value * 0.33) * 0.012; } });
  return <group ref={ref}><primitive object={mesh} /></group>;
}

/** Flat cartoon clouds with a cel shadow, the low dusk sun, its glow and a small flock of birds. */
export function DuskClouds({ layer, time }: Props) {
  const built = useMemo(() => {
    const n = Math.max(5, Math.round(num(layer, "count", 13))), r = rng(29), fills: THREE.BufferGeometry[] = [], inks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      // High clouds fill the top of the sky behind the title card; a few low, wide ones sit near the horizon at the sides.
      const low = i % 3 === 2;
      const z = low ? -100 - r() * 16 : -64 - r() * 48;
      const cx = low ? (i % 2 ? 1 : -1) * (21 + r() * 13) : (r() - 0.5) * 62;
      const cy = low ? 9 + r() * 7 : 27 + r() * 22;
      const puff = low ? 2.6 + r() * 2.0 : 3.0 + r() * 2.7;
      for (let k = 0; k < 5; k++) { const g = new THREE.SphereGeometry(puff * (0.55 + r() * 0.55), 12, 9); place(g, cx + (k - 2) * puff * 0.82 + (r() - 0.5), cy + (r() - 0.5) * puff * 0.5, z + r() * 2.5); fills.push(g); inks.push(inked(g, 0.22)); }
    }
    const fill = mergeGeometries(fills)!, ink = mergeGeometries(inks)!; fills.forEach((g) => g.dispose()); inks.forEach((g) => g.dispose());
    const cloudMat = (side: THREE.Side, isInk: boolean) => new THREE.ShaderMaterial({
      side, uniforms: { uTime: time, uCol: { value: new THREE.Color(isInk ? INK : "#fff0d8") }, uShade: { value: new THREE.Color(isInk ? INK : "#e08a63") } },
      vertexShader: `uniform float uTime; varying vec3 vN; void main(){ vec3 p = position + vec3(sin(uTime * 0.09 + position.y * 0.35 + position.z * 0.2) * 2.4, 0.0, 0.0); vN = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 uCol, uShade; varying vec3 vN; void main(){ float up = smoothstep(-0.15, 0.35, vN.y); vec3 c = mix(uShade, uCol, up); gl_FragColor = vec4(c, 1.0);${OUT} }`,
    });
    const cInk = new THREE.Mesh(ink, cloudMat(THREE.BackSide, true)), cFill = new THREE.Mesh(fill, cloudMat(THREE.FrontSide, false));
    // The low sun with a soft additive halo behind the far clouds.
    const sunGeo = new THREE.CircleGeometry(8.5, 40), sun = new THREE.Mesh(sunGeo, new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `uniform float uTime; varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); vec3 c = mix(vec3(1.0, 0.94, 0.72), vec3(1.0, 0.66, 0.32), smoothstep(0.0, 1.0, d)); c += vec3(1.0, 0.85, 0.55) * 0.12 * sin(uTime * 0.8); gl_FragColor = vec4(c, 1.0);${OUT} }`,
    }));
    sun.position.set(12, 17, -96);
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `varying vec2 vUv; void main(){ float d = length((vUv - 0.5) * 2.0); gl_FragColor = vec4(1.0, 0.7, 0.4, pow(max(0.0, 1.0 - d), 3.0) * 0.5); }`,
    }));
    halo.position.set(12, 17, -96.5); halo.scale.set(58, 58, 1);
    // A few birds: two ink strokes in a V, flapping across the dusk.
    const birdParts: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 7; i++) {
      const bx = -50 + r() * 100, by = 25 + r() * 8, bz = -48 - r() * 22;
      birdParts.push(place(B(1.1, 0.16, 0.16), bx, by, bz, 0, 0, 0.42), place(B(1.1, 0.16, 0.16), bx + 1.0, by, bz, 0, 0, -0.42));
    }
    const birds = new THREE.Mesh(mergeGeometries(birdParts)!, new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      vertexShader: `uniform float uTime; void main(){ vec3 p = position; p.x = mod(p.x + uTime * 1.7 + 60.0, 150.0) - 75.0; p.y += sin(uTime * 1.6 + position.x * 0.5) * 0.5 + sin(p.x * 0.2) * 1.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `void main(){ gl_FragColor = vec4(0.09, 0.06, 0.05, 1.0);${OUT} }`,
    }));
    birds.frustumCulled = false;
    const g = new THREE.Group(); g.add(halo, sun, cInk, cFill, birds);
    return g;
  }, [layer, time]);
  useEffect(() => () => disposeGroup(built), [built]);
  return <primitive object={built} />;
}
