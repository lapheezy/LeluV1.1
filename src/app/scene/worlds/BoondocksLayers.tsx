/**
 * The Boondocks cosmos: a quiet suburban street at dusk, drawn the way a cel-animated show is drawn. Flat colour with
 * no smooth shading, and every shape wears a thick black ink outline (an inverted hull behind it). Only the look is
 * used: no character, logo or title art. Same contract as ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { num, OUT, type Props } from "./ElementalLayers";

const INK = "#120c0a";
type Part = { geo: THREE.BufferGeometry; colour: string; ink?: number };

/** Moves a geometry into the scene. */
function place(geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
  return geo;
}
/** The ink outline of a shape: the same shape grown by `t` on every side, drawn from behind in black. */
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

/** The street: houses with pitched roofs and chimneys, lit windows, a tree, a lamp, a picket fence, a mailbox, a road. */
export function SuburbanStreet({ layer }: Props) {
  const group = useMemo(() => {
    const parts: Part[] = [], add = (geo: THREE.BufferGeometry, colour: string, ink?: number) => parts.push({ geo, colour, ink });
    const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), gy = -4.7;
    // Road, curb, pavement, lawn, centre line
    add(place(box(130, 0.4, 8.5), 0, gy - 0.2, -13.2), "#3a3742", 0.12);
    add(place(box(130, 0.18, 0.5), 0, gy + 0.08, -17.75), "#f4efe2", 0.08);
    add(place(box(130, 0.3, 1.8), 0, gy, -16.9), "#d9c5a3", 0.1);
    add(place(box(130, 0.3, 12), 0, gy, -24.4), "#4d7a39", 0.1);
    for (let x = -54; x <= 54; x += 6) add(place(box(2.6, 0.06, 0.36), x, gy + 0.03, -12.0), "#ffd166", 0);
    // A house: walls, a pyramid roof, two lit windows with black bars, a door and a chimney.
    const house = (x: number, z: number, w: number, h: number, wall: string, roof: string, roofH: number, doorSide = -1) => {
      const y0 = gy + 0.15, front = z + 3.02;
      add(place(box(w, h, 6), x, y0 + h / 2, z), wall, 0.24);
      add(place(new THREE.ConeGeometry(w * 0.84, roofH, 4), x, y0 + h + roofH / 2, z, 0, Math.PI / 4, 0), roof, 0.26);
      add(place(box(1.3, 2.5, 0.16), x + doorSide * w * 0.27, y0 + 1.25, front), "#5a3324", 0.1);
      for (const [wx, wy] of [[x - doorSide * w * 0.22, y0 + h * 0.62], [x + doorSide * w * 0.1, y0 + h * 0.5]] as const) {
        add(place(box(1.5, 1.5, 0.14), wx, wy, front), "#ffd66b", 0.1);
        add(place(box(0.14, 1.5, 0.17), wx, wy, front + 0.02), INK, 0);
        add(place(box(1.5, 0.14, 0.17), wx, wy, front + 0.02), INK, 0);
      }
      add(place(box(0.9, 2.1, 0.9), x + w * 0.28, y0 + h + roofH * 0.56, z - 0.6), roof, 0.12);
    };
    house(-7.2, -23, 8.6, 6.2, "#f1d6b3", "#8a3b2f", 3.6, -1);
    house(4.6, -23.6, 7.8, 5.6, "#e8b4a0", "#5d4a6e", 3.1, 1);
    house(-17.5, -24, 8.2, 6.6, "#cfe0b8", "#7a4a2a", 3.4, 1);
    house(15.8, -24.2, 8.0, 6.0, "#f0c98e", "#6b2f3a", 3.2, -1);
    // Yard trees
    add(place(new THREE.CylinderGeometry(0.42, 0.55, 3.4, 10), 0, gy + 1.7, -19.6, 0, 0, 0.05), "#6b4428", 0.16);
    add(place(new THREE.SphereGeometry(2.4, 16, 12), -0.3, gy + 5.2, -19.8), "#3d7a3d", 0.22);
    add(place(new THREE.SphereGeometry(1.7, 14, 10), 1.4, gy + 4.2, -19.6), "#4f9147", 0.2);
    add(place(new THREE.SphereGeometry(1.5, 14, 10), -1.9, gy + 4.0, -19.5), "#4f9147", 0.2);
    add(place(new THREE.CylinderGeometry(0.36, 0.48, 2.8, 10), 10.6, gy + 1.4, -20.2), "#6b4428", 0.14);
    add(place(new THREE.SphereGeometry(2.0, 14, 10), 10.4, gy + 4.4, -20.3), "#36703a", 0.2);
    // Street lamp
    add(place(new THREE.CylinderGeometry(0.16, 0.22, 7.2, 10), 9.6, gy + 3.6, -18.0, 0, 0, -0.06), "#2a2530", 0.14);
    add(place(new THREE.CylinderGeometry(0.14, 0.14, 1.6, 8), 10.1, gy + 7.05, -18.0, 0, 0, Math.PI / 2), "#2a2530", 0.12);
    add(place(new THREE.SphereGeometry(0.62, 14, 10), 10.9, gy + 6.8, -18.0), "#ffe49a", 0.14);
    // Picket fence and a mailbox
    for (let x = -8.5; x <= 8.5; x += 1.05) add(place(box(0.26, 1.25, 0.16), x, gy + 0.72, -18.6), "#f7efe0", 0.07);
    add(place(box(18.2, 0.2, 0.2), -0.5, gy + 0.5, -18.66), "#f7efe0", 0.07);
    add(place(box(18.2, 0.2, 0.2), -0.5, gy + 1.05, -18.66), "#f7efe0", 0.07);
    add(place(box(0.5, 0.5, 1.1), -3.0, gy + 1.15, -18.0), "#e0504a", 0.1);
    add(place(box(0.16, 1.0, 0.16), -3.0, gy + 0.5, -18.0), "#6b4428", 0.08);
    const { fills, ink } = celMeshes(parts, 0.18);
    const g = new THREE.Group().add(ink, ...fills); g.position.y = 3.4; // lifts the street above the chat box on a phone
    return g;
  }, [layer]);
  useEffect(() => () => { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }, [group]);
  return <primitive object={group} />;
}

/** Flat cartoon clouds: pale puffs with an ink outline that drift slowly across the dusk sky. */
export function DuskClouds({ layer, time }: Props) {
  const built = useMemo(() => {
    const n = Math.max(3, Math.round(num(layer, "count", 9))), r = rng(29), fills: THREE.BufferGeometry[] = [], inks: THREE.BufferGeometry[] = [];
    for (let i = 0; i < n; i++) {
      const z = -34 + r() * 8, wide = (34 - z) * 0.9, cx = (r() - 0.5) * wide * 1.25, cy = 12 + r() * 9, puff = 3.2 + r() * 2.2;
      for (let k = 0; k < 5; k++) { const g = new THREE.SphereGeometry(puff * (0.55 + r() * 0.55), 14, 10); place(g, cx + (k - 2) * puff * 0.82 + (r() - 0.5), cy + (r() - 0.5) * puff * 0.45, z); fills.push(g); inks.push(inked(g, 0.22)); }
    }
    const fill = mergeGeometries(fills)!, ink = mergeGeometries(inks)!; fills.forEach((g) => g.dispose()); inks.forEach((g) => g.dispose());
    const mk = (colour: string, side: THREE.Side) => new THREE.ShaderMaterial({
      side, uniforms: { uTime: time, uCol: { value: new THREE.Color(colour) } },
      vertexShader: `uniform float uTime; void main(){ vec3 p = position + vec3(sin(uTime * 0.09 + position.y * 0.35 + position.z * 0.2) * 2.2, 0.0, 0.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 uCol; void main(){ gl_FragColor = vec4(uCol, 1.0);${OUT} }`,
    });
    return { ink: new THREE.Mesh(ink, mk(INK, THREE.BackSide)), fill: new THREE.Mesh(fill, mk("#fff3e0", THREE.FrontSide)) };
  }, [layer, time]);
  useEffect(() => () => { for (const m of [built.ink, built.fill]) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }, [built]);
  const group = useMemo(() => new THREE.Group().add(built.ink, built.fill), [built]);
  return <primitive object={group} />;
}
