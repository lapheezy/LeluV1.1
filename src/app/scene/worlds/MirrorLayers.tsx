/**
 * The Mirror cosmos: a corridor of tall parallel mirrors standing in two facing rows in space, receding into depth,
 * with the colours of the other worlds glowing in the bays and light veils between them, a black glass floor and
 * ceiling, a far mirror that closes the corridor into an endless hall, drifting motes and floating glass shards.
 * Every mirror is one shader: it reflects a ray down the corridor, finds the bay it lands in and paints that
 * world's colour with the repeated frames receding into haze; the glass edge catches the light. Same contract as
 * ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

const HALF = 6.35, FLOOR = -5.4, CEIL = 12.6, BAY = 8.0, START = 36.0, SPAN = CEIL - FLOOR;
// Round 8: the corridor starts behind the camera (z 36 > camera z 30), so the viewer stands inside it:
// the mirror rows, floor and ceiling run out of the frame instead of sitting as a small model under open sky.

const PALETTE = `
uniform vec3 uA, uB, uC, uD, uE, uWarm;
/** Other worlds' colours down the corridor: teal, gold, pink, green, orange, blue, then round again. */
vec3 pal(float k){
  k = fract(k);
  vec3 c = mix(uA, uB, smoothstep(0.0, 0.2, k));
  c = mix(c, uC, smoothstep(0.18, 0.4, k));
  c = mix(c, uD, smoothstep(0.38, 0.58, k));
  c = mix(c, uE, smoothstep(0.56, 0.78, k));
  c = mix(c, uWarm, smoothstep(0.76, 0.92, k));
  return mix(c, uA, smoothstep(0.92, 1.0, k));
}
`;

const MIRROR_FRAG = `
uniform float uTime, uOpacity;
uniform vec3 uCool, uEdge, uHaze;
varying vec3 vN, vP;
varying vec2 vUv;
varying float vIndex, vKind;
${PALETTE}
float hsh2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vP);
  vec3 R = reflect(-V, N);
  // Send the reflected ray to the opposite wall, the ceiling or the floor of the corridor.
  float tx = (sign(R.x) * ${HALF.toFixed(2)} - vP.x) / (abs(R.x) > 0.0001 ? R.x : 0.0001);
  float ty = ((R.y > 0.0 ? ${CEIL.toFixed(2)} : ${FLOOR.toFixed(2)}) - vP.y) / (abs(R.y) > 0.0001 ? R.y : 0.0001);
  float tHit = 80.0;
  if (tx > 0.05) tHit = min(tHit, tx);
  if (ty > 0.05) tHit = min(tHit, ty);
  vec3 H = vP + R * tHit;
  float depth = clamp(tHit / 80.0, 0.0, 1.0);
  // Which world's bay the reflected ray landed in, and where in that bay.
  float bz = (H.z - ${START.toFixed(2)}) / ${BAY.toFixed(2)};
  float bay = floor(bz), f = fract(bz);
  vec3 glow = pal(bay * 0.173 + 0.06 + vIndex * 0.05);
  // The bay: dark glass, a soft pool of that world's colour, and a bright seam where the next pair of mirrors stands.
  float seam = smoothstep(0.05, 0.0, min(f, 1.0 - f));
  vec3 c = vec3(0.012, 0.016, 0.036) + glow * (0.09 + 0.3 * smoothstep(0.5, 0.0, abs(f - 0.5)));
  c += vec3(0.88, 0.95, 1.0) * seam * 1.45;
  // Repeated mirror frames: nested bright rectangles receding down the corridor with the travel.
  float gz = fract((H.z - ${START.toFixed(2)}) / ${(BAY / 2).toFixed(2)}) - 0.5;
  float gy = fract((H.y - ${FLOOR.toFixed(2)}) / 4.5) - 0.5;
  float frame = smoothstep(0.075, 0.0, abs(max(abs(gz), abs(gy)) * 2.0 - 0.86));
  c += (vec3(0.72, 0.82, 1.0) + glow * 0.5) * frame * (0.85 - depth * 0.4);
  // A second row of thinner frames, far away, to double the corridor.
  float gz2 = fract((H.z - ${START.toFixed(2)}) / ${(BAY * 0.5).toFixed(2)}) - 0.5;
  float frame2 = smoothstep(0.03, 0.0, abs(max(abs(gz2), abs(gy * 1.4)) * 2.0 - 0.62));
  c += glow * frame2 * 0.38 * (1.0 - depth);
  // Ends of the corridor melt into a bright coloured haze: the infinite corridor of repeated images.
  float dep = depth * (1.0 - 0.4 * step(0.5, vKind));
  vec3 far = uHaze + glow * 0.3 + vec3(0.45, 0.55, 0.75) * seam * 0.5;
  c = mix(c, far, smoothstep(0.4, 1.0, dep) * 0.7);
  // Star specks caught in the glass.
  float sp = step(0.9975, hsh2(floor(H.yz * 3.0) + floor(uTime * 0.2))) * (1.0 - dep);
  c += vec3(0.9, 0.95, 1.0) * sp * 0.8;
  // The edge of the mirror catches the light: a bright bevel inside the rim plus a moving glint along it.
  vec2 e = abs(vUv - 0.5) * 2.0;
  float mx = max(e.x, e.y);
  float rim = smoothstep(0.86, 0.995, mx);
  float inner = smoothstep(0.72, 0.86, mx) * (1.0 - smoothstep(0.86, 0.9, mx));
  float glint = pow(max(0.0, sin((vUv.x + vUv.y) * 9.0 - uTime * 1.2 + vIndex * 2.3)), 14.0);
  c += uEdge * rim * (0.85 + 0.45 * sin(uTime * 0.8 + vIndex * 2.1));
  c += uEdge * inner * 0.25;
  c += uWarm * rim * glint * 0.9 + uCool * rim * 0.15;
  // Polished silver tint and a cool Fresnel sheen from the camera side.
  c = mix(c, c * vec3(0.9, 0.96, 1.07), 0.32);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  c += uCool * fres * 0.38;
  // Round 8: shards are thick glass. Faces carry two refracted images of the corridor; cut side faces are bright bevels.
  if (vKind > 0.5) {
    float facing = abs(dot(N, V));
    float bevel = smoothstep(0.62, 0.16, facing);
    float bz2 = (H.z - ${START.toFixed(2)}) / ${BAY.toFixed(2)};
    vec3 glow2 = pal(floor(bz2) * 0.173 + 0.31 + vIndex * 0.05);
    // body of the glass: darker than the hall, with an inner bounce of the next bay's colour
    c *= 0.62;
    c = mix(c, c * 0.72 + glow2 * 0.38, 0.5);
    // internal thickness bands: light caught between the two faces of the shard
    float band = smoothstep(0.05, 0.0, abs(fract(vUv.x * 3.0 + vUv.y * 2.0 - uTime * 0.08) - 0.5));
    c += (uEdge * 0.35 + glow2 * 0.65) * band * 0.28;
    // cut edges: coloured glass thickness, never flat white
    vec3 edgeCol = mix(uEdge, glow2, 0.55) + uWarm * (0.35 + 0.5 * glint);
    c = mix(c, edgeCol, clamp(bevel * 0.82 + rim * 0.35, 0.0, 1.0));
    c += uCool * pow(1.0 - facing, 2.0) * 0.25;
  }
  gl_FragColor = vec4(c, uOpacity);${OUT}
}
`;

type Shared = Record<string, { value: number | THREE.Color }> & { uHaze: { value: THREE.Color } };

function mirrorUniforms(layer: Props["layer"], time: { value: number }): Shared {
  const haze = new THREE.Color(typeof layer.params.haze === "string" ? (layer.params.haze as string) : "#26305e");
  return {
    uTime: time, uCool: col(layer, "cool", "#9fdcff"), uWarm: col(layer, "warm", "#ffc46a"), uEdge: col(layer, "edge", "#d9f0ff"),
    uA: col(layer, "color", "#1fc9b2"), uB: col(layer, "color2", "#ffd166"), uC: col(layer, "color3", "#ff6db3"), uD: col(layer, "color4", "#6fe07a"), uE: col(layer, "color5", "#ff9440"),
    uHaze: { value: haze }, uOpacity: { value: layer.opacity },
  };
}

/** The corridor: two facing rows of tall mirrors, lit rims, glowing bays between them, glass floor and ceiling, far mirror. */
export function MirrorCorridor({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const low = scale < 0.6, uniform = mirrorUniforms(layer, time), r = rng(63), g = new THREE.Group();
    const slabs = Math.round(num(layer, "panes", 9));
    const slZ = Array.from({ length: slabs }, (_, i) => START - i * BAY);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(1, 1, 1);

    // ---- Mirror panes: one instanced box per mirror on each wall, the front face looking into the corridor.
    const paneGeo = new THREE.BoxGeometry(0.5, SPAN + 1.2, BAY - 1.8);
    const paneAttr = new Float32Array(slabs * 2), kindAttr = new Float32Array(slabs * 2);
    for (let i = 0; i < slabs * 2; i++) { paneAttr[i] = i / (slabs * 2); kindAttr[i] = 0; }
    paneGeo.setAttribute("aIndex", new THREE.InstancedBufferAttribute(paneAttr, 1));
    paneGeo.setAttribute("aKind", new THREE.InstancedBufferAttribute(kindAttr, 1));
    const panes = new THREE.InstancedMesh(paneGeo, new THREE.ShaderMaterial({
      uniforms: uniform,
      vertexShader: `attribute float aIndex, aKind; varying vec3 vN, vP; varying vec2 vUv; varying float vIndex, vKind;
        void main(){ vUv = uv; vIndex = aIndex; vKind = aKind; vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: MIRROR_FRAG,
    }), slabs * 2);
    let k = 0;
    for (const side of [-1, 1]) for (const z of slZ) { M.compose(new THREE.Vector3(side * (HALF + 0.25), (FLOOR + CEIL) / 2, z), q, sc); panes.setMatrixAt(k++, M); }
    panes.frustumCulled = false;
    g.add(panes);

    // ---- Lit frames: a glowing plate just behind each mirror, so its edge shows as a lit rim inside the corridor.
    const frameGeo = new THREE.BoxGeometry(0.12, SPAN + 2.0, BAY - 1.0);
    const fIdx = new Float32Array(slabs * 2);
    for (let i = 0; i < slabs * 2; i++) fIdx[i] = i / (slabs * 2);
    frameGeo.setAttribute("aIndex", new THREE.InstancedBufferAttribute(fIdx, 1));
    const frames = new THREE.InstancedMesh(frameGeo, new THREE.ShaderMaterial({
      uniforms: uniform,
      vertexShader: `attribute float aIndex; uniform float uTime; varying vec3 vC; varying vec2 vUv; varying float vK;
        void main(){ vUv = uv; vK = aIndex; vec3 p = position; vC = vec3(0.0); gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uA, uB, uC, uD, uE, uWarm, uEdge; varying vec3 vC; varying vec2 vUv; varying float vK;
        ${PALETTE}
        void main(){ vec3 c = pal(vK * 2.4 + 0.1); float pulse = 0.7 + 0.35 * sin(uTime * 1.1 + vK * 17.0); float edge = smoothstep(0.0, 0.2, min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y)) + 0.25);
          vec3 col = mix(uEdge, c, 0.55) * pulse * (0.75 + 0.5 * edge); gl_FragColor = vec4(col, 1.0);${OUT} }`,
    }), slabs * 2);
    k = 0;
    for (const side of [-1, 1]) for (const z of slZ) { M.compose(new THREE.Vector3(side * (HALF + 0.54), (FLOOR + CEIL) / 2, z), q, sc); frames.setMatrixAt(k++, M); }
    frames.frustumCulled = false;
    g.add(frames);

    // ---- Glowing light doors in every gap between mirrors: the other worlds' colours standing between them.
    const gaps = slZ.slice(0, -1).map((z) => z - BAY / 2);
    const doorGeo = new THREE.PlaneGeometry(1.9, SPAN + 0.8);
    const dIdx = new Float32Array(gaps.length * 2), dSide = new Float32Array(gaps.length * 2);
    let di = 0; for (const s of [-1, 1]) for (let i = 0; i < gaps.length; i++, di++) { dIdx[di] = i / Math.max(1, gaps.length) + (s > 0 ? 0.19 : 0); dSide[di] = s; }
    doorGeo.setAttribute("aIndex", new THREE.InstancedBufferAttribute(dIdx, 1));
    doorGeo.setAttribute("aSide", new THREE.InstancedBufferAttribute(dSide, 1));
    const doors = new THREE.InstancedMesh(doorGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: uniform,
      vertexShader: `attribute float aIndex, aSide; uniform float uTime; varying vec2 vUv; varying float vK, vS;
        void main(){ vUv = uv; vK = aIndex; vS = aSide; vec3 p = position; p.y += sin(uTime * 0.5 + aIndex * 23.0) * 0.25; p.x *= 0.9 + 0.1 * sin(uTime * 0.9 + aIndex * 7.0);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uWarm; varying vec2 vUv; varying float vK, vS;
        ${PALETTE}
        void main(){ vec3 c = pal(vK * 1.3 + 0.05); float x = abs(vUv.x - 0.5) * 2.0; float core = pow(max(0.0, 1.0 - x), 2.2);
          float rise = smoothstep(0.0, 0.35, vUv.y) * smoothstep(1.0, 0.55, vUv.y); float sh = 0.72 + 0.28 * sin(vUv.y * 46.0 - uTime * 2.2 + vK * 20.0);
          float a = core * rise * sh * 0.72; vec3 col = mix(c, vec3(1.0, 0.97, 0.9), core * core * 0.55) + uWarm * core * 0.15; gl_FragColor = vec4(col, a);${OUT} }`,
    }), gaps.length * 2);
    k = 0;
    for (const s of [-1, 1]) for (const z of gaps) {
      M.compose(new THREE.Vector3(s * (HALF - 0.05), (FLOOR + CEIL) / 2, z), q.setFromEuler(new THREE.Euler(0, s * -Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
      doors.setMatrixAt(k++, M);
    }
    q.identity();
    doors.frustumCulled = false; doors.renderOrder = 2;
    g.add(doors);

    // ---- Light veils: soft ribbons of other worlds' colours floating across the corridor between the mirrors.
    const veilZ = [-4.5, -13.0, -21.5, -30.0, -38.5, -47.0, -56.0];
    const veilGeo = new THREE.PlaneGeometry(12.2, 1.15);
    const vOwn = new Float32Array(veilZ.length * 4);
    veilZ.forEach((_, i) => vOwn.set([i / veilZ.length, r(), 3.5 + r() * 6.5, r()], i * 4));
    veilGeo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(vOwn, 4));
    const veils = new THREE.InstancedMesh(veilGeo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: uniform,
      vertexShader: `attribute vec4 aOwn; uniform float uTime; varying vec2 vUv; varying float vK;
        void main(){ vUv = uv; vK = aOwn.x; vec3 p = position; p.y += sin(uTime * 0.35 + aOwn.w * 6.283) * 0.7; p.x *= 0.92 + 0.08 * sin(uTime * 0.5 + aOwn.x * 9.0 + aOwn.w * 4.0);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uWarm; varying vec2 vUv; varying float vK;
        ${PALETTE}
        void main(){ vec3 c = pal(vK * 2.4 + 0.3); float y = abs(vUv.y - 0.5) * 2.0; float x = abs(vUv.x - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - y), 2.4) * smoothstep(1.0, 0.55, x) * (0.55 + 0.45 * sin(uTime * 0.8 + vK * 30.0 + vUv.x * 8.0));
          vec3 col = mix(c, uWarm, 0.2 * smoothstep(0.3, 0.0, x)); gl_FragColor = vec4(col, a * 0.62);${OUT} }`,
    }), veilZ.length);
    veilZ.forEach((z, i) => {
      const y = 1.0 + ((i * 5) % 9) * 0.9, tilt = ((i % 3) - 1) * 0.16, roll = ((i % 2) ? -1 : 1) * 0.1;
      M.compose(new THREE.Vector3(0, y, z), q.setFromEuler(new THREE.Euler(0, 0, roll)), new THREE.Vector3(1, 1, 1));
      veils.setMatrixAt(i, M);
      veilGeo.attributes.aOwn.setXY(i, i / veilZ.length, r()); // keep deterministic per instance
      void tilt;
    });
    veils.frustumCulled = false; veils.renderOrder = 3;
    g.add(veils);

    // ---- Black glass floor: a polished plane that mirrors the stripes of bay colour and the seams between bays.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF + 0.6, 150), new THREE.ShaderMaterial({
      uniforms: uniform,
      vertexShader: `varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uCool, uHaze; varying vec3 vP;
        ${PALETTE}
        float hs(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          float bz = (vP.z - ${START.toFixed(2)}) / ${BAY.toFixed(2)}, bay = floor(bz), f = fract(bz);
          vec3 c = vec3(0.014, 0.018, 0.036);
          vec3 glow = pal(bay * 0.173 + 0.06);
          float seam = smoothstep(0.07, 0.0, min(f, 1.0 - f));
          c += glow * 0.3 * smoothstep(0.55, 0.0, abs(f - 0.5));
          c += vec3(0.85, 0.92, 1.0) * seam * 0.9;
          // Long polished reflections of the lit bays and the two walls of mirrors.
          float wx = abs(vP.x) / ${HALF.toFixed(2)};
          c += glow * (0.42 * smoothstep(0.55, 0.98, wx) + 0.18 * smoothstep(0.25, 0.0, wx));
          // Mirror grid seams across the glass.
          float gz = smoothstep(0.985, 1.0, max(fract(vP.z / ${(BAY / 2).toFixed(2)}), fract(vP.x / 1.6 + 0.5)));
          c += vec3(0.3, 0.38, 0.55) * gz * 0.35;
          // Subtle sheen from the cool light and drifting sparkle.
          c += uCool * 0.05 * pow(max(0.0, 1.0 - abs(fract(vP.x * 0.5 + uTime * 0.03) - 0.5) * 2.0), 3.0);
          c += vec3(0.7, 0.8, 1.0) * step(0.996, hs(floor(vP.xz * 1.6) + floor(uTime * 0.4))) * 0.5;
          float dist = length(cameraPosition - vP);
          c = mix(c, uHaze, smoothstep(34.0, 92.0, dist) * 0.85);
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, FLOOR, START + 6 - 75);
    g.add(floor);

    // ---- Ceiling: dark, with glowing light slots running along it over every bay.
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF + 0.6, 150), new THREE.ShaderMaterial({
      uniforms: uniform,
      vertexShader: `varying vec3 vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
      fragmentShader: `uniform float uTime; uniform vec3 uCool, uHaze; varying vec3 vP;
        ${PALETTE}
        void main(){
          float bz = (vP.z - ${START.toFixed(2)}) / ${BAY.toFixed(2)}, bay = floor(bz), f = fract(bz);
          vec3 c = vec3(0.012, 0.016, 0.032);
          vec3 glow = pal(bay * 0.173 + 0.06);
          float bar = smoothstep(0.11, 0.0, abs(vP.x)) * smoothstep(0.16, 0.06, abs(f - 0.5));
          float slot = smoothstep(0.035, 0.0, abs(abs(vP.x) - 3.1)) * smoothstep(0.3, 0.1, abs(f - 0.5));
          c += vec3(1.0, 0.97, 0.92) * bar * 1.2 + glow * slot * 0.9;
          c += uCool * 0.12 * smoothstep(0.35, 1.0, abs(vP.x) / ${HALF.toFixed(2)});
          float dist = length(cameraPosition - vP);
          c = mix(c, uHaze, smoothstep(30.0, 88.0, dist) * 0.85);
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    }));
    ceil.rotation.x = Math.PI / 2; ceil.position.set(0, CEIL + 0.05, START + 6 - 75);
    g.add(ceil);

    // ---- Far mirror closing the corridor: the same glass shader, so the hall seems to go on forever.
    const far = new THREE.Mesh(new THREE.PlaneGeometry(2 * HALF + 0.2, CEIL - FLOOR + 0.4), new THREE.ShaderMaterial({
      uniforms: uniform,
      vertexShader: `varying vec3 vN, vP; varying vec2 vUv; varying float vIndex, vKind; void main(){ vUv = uv; vIndex = 0.37; vKind = 0.0; vec4 wp = modelMatrix * vec4(position, 1.0); vP = wp.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: MIRROR_FRAG,
    }));
    far.position.set(0, (FLOOR + CEIL) / 2, START - (slabs - 1) * BAY - BAY * 0.95);
    g.add(far);

    // A dark backing wall far behind the far mirror so space itself never shows through the gaps.
    const back = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: "#070a16" }));
    back.position.set(0, 3, far.position.z - 2);
    g.add(back);
    void low;
    return g;
  }, [layer, scale, time]);
  useEffect(() => () => { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }, [group]);
  return <primitive object={group} />;
}

/** A thick, irregular glass shard: a six-sided prism with a raised facet and real depth (round 8). */
function shardGeometry(): THREE.BufferGeometry {
  const n = 6, rad = [1, 0.76, 0.94, 0.68, 0.9, 0.74], t = 0.26;
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let side = 0; side < 2; side++) {
    const z = side ? t / 2 : -t / 2, sgn = side ? 1 : -1;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + 0.35, rr = rad[i] * 0.62;
      const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 1.25;
      pos.push(x, y, z); uv.push(x + 0.5, y * 0.8 + 0.5);
    }
    pos.push(0, 0, z + sgn * 0.045); uv.push(0.5, 0.5);
  }
  const cf = 2 * n, cb = 2 * n + 1;
  for (let i = 0; i < n; i++) {
    const a = i, b = (i + 1) % n;
    idx.push(cf, a, b); // front cap (+z)
    idx.push(cb, n + b, n + a); // back cap (-z)
    idx.push(a, n + a, n + b, a, n + b, b); // side walls (glass thickness)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Glass shards drifting between the camera and the corridor: each turns slowly and catches the corridor's colours. */
export function MirrorShards({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(8, Math.round(num(layer, "count", 16) * Math.max(0.55, scale))), r = rng(71), geo = shardGeometry();
    const own = new Float32Array(n * 4), vec2 = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { own.set([r(), r(), 0.3 + r() * 0.7, 0.4 + r() * 1.2], i * 4); vec2.set([r() * 6.283, (r() - 0.5) * 2.4], i * 2); }
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    geo.setAttribute("aSpin", new THREE.InstancedBufferAttribute(vec2, 2));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, uniforms: mirrorUniforms(layer, time),
      vertexShader: `attribute vec4 aOwn; attribute vec2 aSpin; uniform float uTime; varying vec3 vN, vP; varying vec2 vUv; varying float vIndex, vKind;
        void main(){
          vUv = uv; vIndex = aSpin.x; vKind = 1.0;
          float a = uTime * aSpin.y + aSpin.x, ca = cos(a), sa = sin(a);
          vec3 p = position; p.xy = vec2(ca * p.x - sa * p.y, sa * p.x + ca * p.y);
          p.y += sin(uTime * 0.6 + aSpin.x * 3.0) * 0.25;
          vec4 wp = modelMatrix * instanceMatrix * vec4(p, 1.0);
          vP = wp.xyz;
          mat3 rot = mat3(ca, sa, 0.0, -sa, ca, 0.0, 0.0, 0.0, 1.0);
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * rot * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: MIRROR_FRAG,
    }), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (let i = 0; i < n; i++) {
      const near = i < 5, z = near ? 7 + r() * 12 : -30 + r() * 34, half = near ? 2.6 + r() * 3.4 : 2.2 + r() * 4.2;
      const x = (r() - 0.5) * 2 * half * 0.90 + (near ? (i % 2 ? 1 : -1) * 1.6 : 0), y = near ? 1.8 + r() * 6.5 : -2 + r() * 12, s = near ? 0.34 + r() * 0.4 : 0.6 + r() * 1.15;
      M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set((r() - 0.5) * 0.9, (r() - 0.5) * 0.9, r() * 6.28)), new THREE.Vector3(s * (1 + r() * 0.8), s, 1));
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false; m.renderOrder = 1;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

/** Drifting light motes: tiny warm and cool points of light that float through the corridor and past the lens. */
export function MirrorMotes({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(60, Math.round(num(layer, "count", 240) * Math.max(0.5, scale))), r = rng(97), pos = new Float32Array(n * 3), own = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) {
      const near = i < 14, wide = near ? 7 : 12;
      pos.set([(r() - 0.5) * 2 * wide, -5 + r() * 16, r() * 100], i * 3); own.set([r(), near ? 0.8 + r() * 0.7 : 0.25 + r() * 0.6], i * 2);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aOwn", new THREE.BufferAttribute(own, 2));
    return new THREE.Points(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: time, uWarm: col(layer, "warm", "#ffc46a"), uCool: col(layer, "cool", "#9fdcff"), uA: col(layer, "color", "#1fc9b2"), uB: col(layer, "color2", "#ffd166"), uC: col(layer, "color3", "#ff6db3"), uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec2 aOwn; uniform float uTime; varying vec3 vC; varying float vT;
        void main(){
          vec3 p = position; float near = step(0.55, aOwn.y);
          p.z = mod(p.z + uTime * (3.5 + aOwn.x * 5.5), 96.0) - 72.0;
          p.x += sin(uTime * (0.3 + aOwn.x * 0.5) + aOwn.x * 20.0) * 1.6;
          p.y += sin(uTime * (0.4 + aOwn.y * 0.4) + aOwn.x * 11.0) * 0.9;
          vT = aOwn.x;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = mix(6.0, 22.0, near) * (0.5 + aOwn.y) * (16.0 / max(4.0, -mv.z));
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform vec3 uWarm, uCool, uA, uB, uC; uniform float uOpacity; varying vec3 vC; varying float vT;
        void main(){
          vec2 q = gl_PointCoord - 0.5; float d = length(q);
          float core = pow(max(0.0, 1.0 - d * 2.2), 3.0);
          float ray = max(0.0, 1.0 - abs(q.x) * 26.0) * max(0.0, 1.0 - abs(q.y) * 2.4) + max(0.0, 1.0 - abs(q.y) * 26.0) * max(0.0, 1.0 - abs(q.x) * 2.4);
          vec3 c = mix(uCool, uWarm, smoothstep(0.25, 0.75, vT));
          c = mix(c, mix(uA, uC, fract(vT * 3.7)), 0.25);
          c = mix(c, uB, 0.2 * fract(vT * 9.1));
          gl_FragColor = vec4(c * (core * 1.6 + ray * 0.55), (core + ray * 0.35) * uOpacity);${OUT}
        }`,
    }));
  }, [layer, scale, time]);
  useEffect(() => () => { mesh.geometry.dispose(); (mesh.material as THREE.Material).dispose(); }, [mesh]);
  return <primitive object={mesh} />;
}
