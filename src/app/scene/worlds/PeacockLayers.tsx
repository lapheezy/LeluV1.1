/**
 * The Peacock cosmos. Round 14: the fans are built the way a peacock's train is. Each fan is four rows of feathers, the
 * longest at the back and every row in front shorter, set in the gaps of the one behind, so the eyes lie over each other
 * like scales. A feather is a pale shaft, separate barbs that leave it at an angle and let the row behind show through,
 * and a dense tip with ONE eye (green-gold fringe, bronze, turquoise, deep blue heart). Behind the fans stand plain teal
 * fronds without eyes. Row shadows, a cupped shape and bending feathers give the depth; nothing is a flat rainbow.
 * Same contract as ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

/** The colours a feather gives back as it turns: emerald, turquoise, blue, with violet and bronze only at the steep angles. */
const IRID = `
vec3 irid(float t){
  t = fract(t);
  vec3 c = uA;
  c = mix(c, uF, smoothstep(0.00, 0.22, t));
  c = mix(c, uB, smoothstep(0.26, 0.46, t));
  c = mix(c, uE, smoothstep(0.50, 0.60, t));
  c = mix(c, mix(uG, uC, 0.5), smoothstep(0.66, 0.80, t));
  c = mix(c, uA, smoothstep(0.84, 1.00, t));
  return c;
}
/** The eye of a feather. q: 0 in its middle, length 1 at its edge, +y toward the tip. rgb, and how much of it is here. */
vec4 eyeSpot(vec2 q, float glow){
  float d = length(q);
  // the blue heart has a notch toward the shaft, as the real one has
  vec2 h = q - vec2(0.0, 0.06); float notch = 0.34 * smoothstep(0.22, 0.0, abs(h.x)) * step(h.y, 0.0); float heart = length(h * vec2(1.0, 0.92)) + notch * 0.45;
  vec3 c = mix(uA, uG, 0.42) * 0.72;                                             // green-gold fringe
  c = mix(c, mix(uC, vec3(0.36, 0.17, 0.05), 0.55), smoothstep(0.92, 0.82, d));  // bronze
  c = mix(c, mix(uG, uA, 0.35) * 0.95, smoothstep(0.70, 0.66, d));                // thin light line
  c = mix(c, uF * 0.86, smoothstep(0.62, 0.55, d));                              // turquoise
  c = mix(c, mix(uB, uE, 0.35) * 0.62, smoothstep(0.44, 0.36, heart));            // deep blue heart
  c = mix(c, vec3(0.012, 0.014, 0.07), smoothstep(0.30, 0.12, heart));
  c += uF * glow * smoothstep(0.62, 0.2, d) * 0.30 + vec3(1.0, 0.98, 0.9) * smoothstep(0.13, 0.0, length(q - vec2(-0.3, 0.36))) * 0.55;
  return vec4(c, smoothstep(1.0, 0.94, d));
}
`;

/**
 * Round 15: the train is real 3D geometry now, not curved pictures.
 *
 * Every feather is its own mesh: a real cupped surface built across its width and along its length, with a raised
 * shaft ridge, a dished vane that bends toward the viewer, and a domed eye at the tip (its rings are actual height on
 * the surface, so they catch the light and shift as the camera turns). Real vertex normals drive the sheen: the
 * iridescent colour depends on the angle the light leaves each face, so dragging round the fans slides emerald,
 * turquoise, blue, violet and bronze across them. The rows sit at different depths, the fans stand in an arc on
 * their own stems, and a sculpted bird — body, folded wing, neck, head, crest and tail root — stands in front,
 * joined to the train. Teal fronds stand behind as long 3D blades.
 * Same contract as ElementalLayers.
 */
export function PeacockFan({ layer, scale, time }: Props) {
  const built = useMemo(() => {
    const fans = Math.max(3, Math.round(num(layer, "count", 4) * Math.max(0.6, scale))), r = rng(31);
    const phone = scale < 0.7;
    const rows = phone ? [12, 11, 8] : [14, 13, 10, 7];
    const SEG_U = phone ? 4 : 6, SEG_V = phone ? 10 : 15, cols = SEG_U + 1, rws = SEG_V + 1, vpf = cols * rws;
    type F = { fan: number; row: number; at: number; kind: number };
    const all: F[] = [];
    for (let f = 0; f < fans; f++) rows.forEach((n, row) => { for (let j = 0; j < n; j++) all.push({ fan: f, row, at: n > 1 ? j / (n - 1) : 0.5, kind: 0 }); });
    const fronds = phone ? 18 : 24;
    for (let j = 0; j < fronds; j++) all.push({ fan: j % 2, row: 0, at: j / (fronds - 1), kind: 1 });
    const n = all.length, count = n * vpf;
    const pos = new Float32Array(count * 3), uv = new Float32Array(count * 2);
    const aPlace = new Float32Array(count * 4), aBase = new Float32Array(count * 4), aOwn = new Float32Array(count * 2), aLocal = new Float32Array(count * 4), aEye = new Float32Array(count * 2);
    const idx: number[] = [];
    const rowLength = (k: number) => 1 - 0.205 * k;
    // The tail root every fan comes from: a 3D stem under each fan, painted with the body.
    const stems: Array<{ x: number; y: number; z: number; top: [number, number, number] }> = [];
    all.forEach((q, fi) => {
      const { fan, row, at, kind } = q, seed = r(), seed2 = r() - 0.5;
      const side = fan < 0.5 ? 0 : fan % 2 < 1 ? 1 : -1, pair = Math.ceil(fan / 2);
      let bx = side * (9.2 + 6.0 * (pair - 1)), by = -2.2 + pair * 1.2, bz = -13.0 - pair * 6.5;
      let size = fan < 0.5 ? 15.5 : 13.5 - pair, k = size / 15.5;
      let ang = (at - 0.5) * 2.72 * 0.86 + seed2 * 0.045;
      let len = size * rowLength(row) * (0.97 + 0.06 * seed) * (1.0 - 0.10 * at * at * 4.0) * 0.5;
      let wide = 1.35 * (size / 15.5), zrow = row * 0.55 + seed * 0.12;
      let eS = len - 1.72 * k * 0.5, rx = 1.34 * k * 0.5, ry = 1.66 * k * 0.5;
      if (kind > 0.5) { // long plain teal fronds, a sheaf behind every fan
        bx = (fan - 0.5) * 7.0; by = -4.4; bz = -25.0;
        ang = (at - 0.5) * 2.5 + seed2 * 0.16; len = 14.5 * (0.80 + 0.28 * seed); wide = 1.25; zrow = seed * 1.5; eS = len; rx = 0; ry = 0;
      }
      if (kind < 0.5) stems.push({ x: bx, y: by, z: bz, top: [bx * 0.25, by - 0.4, bz + 2.0] });
      const phase = fan * 2.1 + row * 0.4 + seed * 0.6;
      const base0 = fi * vpf;
      for (let j = 0; j <= SEG_V; j++) {
        const v = j / SEG_V, sAlong = v * len;
        const eyeHalf = kind < 0.5 ? rx * Math.sqrt(Math.max(0, 1 - ((sAlong - eS) / Math.max(0.001, ry)) ** 2)) : 0;
        const blade = wide * (0.22 + 0.78 * Math.sin(Math.PI * Math.pow(Math.min(1, v * 1.04), 0.82)));
        const half = Math.max(blade * (kind < 0.5 && sAlong > eS - ry * 0.7 ? 0.4 : 1), eyeHalf);
        const lean = ang + Math.sign(ang) * ang * ang * 0.10 * v * v;
        const dx = Math.sin(lean), dy = Math.cos(lean), ax = Math.cos(lean), ay = -Math.sin(lean);
        // cupped vane bending toward the viewer with its length; the eye dome bulges out of the tip
        const bow = v * v * 2.2 * k + 0.35 * k - 0.5 * k;
        const dome = kind < 0.5 && eyeHalf > 0 ? 0.62 * k * Math.sqrt(Math.max(0, 1 - (((sAlong - eS) / Math.max(0.001, ry)) ** 2))) : 0;
        for (let i = 0; i <= SEG_U; i++) {
          const u = (i / SEG_U) * 2 - 1, xw = u * half, vi = base0 + j * cols + i;
          const px = bx + dx * sAlong + ax * xw, py = by + dy * sAlong + ay * xw;
          // vane edges droop back, the shaft ridge lifts the middle toward the viewer: a real cross-section
          const pz = bz + zrow + bow + dome + (1 - u * u) * 0.34 * k - (Math.abs(u) ** 2) * 0.42 * k + (kind > 0.5 ? v * v * 1.0 : 0);
          pos[vi * 3] = px; pos[vi * 3 + 1] = py; pos[vi * 3 + 2] = pz;
          uv[vi * 2] = u; uv[vi * 2 + 1] = v;
          aPlace.set([fan, row, at, kind], vi * 4); aBase.set([bx, by, bz, phase], vi * 4); aOwn.set([seed, seed2], vi * 2);
          aLocal.set([xw, sAlong, eS, len], vi * 4); aEye.set([rx, ry], vi * 2);
        }
      }
      for (let j = 0; j < SEG_V; j++) for (let i = 0; i < SEG_U; i++) {
        const a = base0 + j * cols + i, b = a + 1, c = a + cols, d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    });
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geo.setAttribute("aPlace", new THREE.BufferAttribute(aPlace, 4));
    geo.setAttribute("aBase", new THREE.BufferAttribute(aBase, 4));
    geo.setAttribute("aOwn", new THREE.BufferAttribute(aOwn, 2));
    geo.setAttribute("aLocal", new THREE.BufferAttribute(aLocal, 4));
    geo.setAttribute("aEye", new THREE.BufferAttribute(aEye, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    // Solid vanes need no alpha cut-out, so no alphaToCoverage: the silhouette is real geometry now.
    const featherMat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: time,
        uA: col(layer, "color", "#12f2a0"), uB: col(layer, "color2", "#1f4dff"), uC: col(layer, "color3", "#ff9a2e"),
        uE: col(layer, "color5", "#8a2cff"), uF: col(layer, "color6", "#00e8ff"), uG: col(layer, "color7", "#ffd23c"),
        uFog: { value: new THREE.Color("#0a2f52") },
      },
      vertexShader: `attribute vec4 aPlace, aBase, aLocal; attribute vec2 aOwn, aEye; uniform float uTime; varying vec2 vUv; varying vec4 vSelf, vLocal; varying vec2 vEye, vOwn; varying vec3 vN, vW;
        void main(){
          vUv = uv; vSelf = aPlace; vLocal = aLocal; vEye = aEye; vOwn = aOwn;
          vec3 p = position, base = aBase.xyz;
          // The whole train breathes and now and then rattles, turning a little about the fan's stem.
          float phase = aBase.w, fan = aPlace.x;
          float open = aPlace.w < 0.5 ? sin(uTime * 0.27 + fan * 2.1) * 0.030 : sin(uTime * 0.35 + phase) * 0.028;
          float rattle = aPlace.w < 0.5 ? pow(max(0.0, sin(uTime * 0.31 + fan * 1.9)), 12.0) * sin(uTime * 21.0 + vUv.y * 40.0 + aOwn.x * 5.0) * 0.007 : 0.0;
          float a = open + rattle, ca = cos(a), sa = sin(a);
          vec3 rel = p - base;
          p = base + vec3(rel.x * ca + rel.z * sa, rel.y, -rel.x * sa + rel.z * ca);
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          mat3 m = mat3(modelMatrix);
          vN = normalize(m * vec3(normal.x * ca + normal.z * sa, normal.y, -normal.x * sa + normal.z * ca));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uA, uB, uC, uE, uF, uG, uFog; varying vec2 vUv; varying vec4 vSelf, vLocal; varying vec2 vEye, vOwn; varying vec3 vN, vW;
        ${IRID}
        void main(){
          float fan = vSelf.x, row = vSelf.y, plain = vSelf.w;
          float u = vLocal.x, s = vLocal.y, eS = vLocal.z, len = vLocal.w, rx = vEye.x, ry = vEye.y;
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
          if (dot(N, V) < 0.0) N = -N;
          vec3 L = normalize(vec3(-0.35, 0.55, 0.78));
          float nl = clamp(dot(N, L) * 0.5 + 0.5, 0.0, 1.0);
          float fres = clamp(1.0 - abs(dot(N, V)), 0.0, 1.0);
          float v = clamp(s / max(0.001, len), 0.0, 1.0);
          // Sheen: the angle the light leaves each real face picks the colour of the spectrum; dragging slides it.
          float turn = 0.04 + 0.30 * v + 0.26 * fres + 0.05 * fan + 0.03 * nl;
          vec3 c = irid(turn) * (0.30 + 0.55 * nl + 0.28 * fres) * (0.42 + 0.58 * smoothstep(0.0, 0.5, v));
          if (plain < 0.5) {
            vec2 q = vec2(u / max(0.001, rx), (s - eS) / max(0.001, ry));
            float d = length(q);
            if (d < 1.0) {
              vec4 e = eyeSpot(vec2(q.x * 1.42, q.y * 0.70), 0.32 + 0.68 * nl * nl * nl);
              c = mix(c, e.rgb, smoothstep(1.0, 0.86, d));
            }
            c *= 0.80 + 0.075 * row;
            c = mix(c, uFog, min(0.34, ceil(fan / 2.0) * 0.17));
          } else c = mix(mix(uA, uF, 0.55) * 0.32, uFog, 0.36) * (0.65 + 0.45 * nl);
          vec3 R = reflect(-V, N);
          c += irid(turn + 0.10) * pow(clamp(dot(R, L), 0.0, 1.0), 18.0) * 0.32;
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    });
    // One merged solid (every feather's own vertices, normals and eye in place): drawn once, never instanced over itself.
    const feathers = new THREE.Mesh(geo, featherMat);
    feathers.frustumCulled = false;

    // The bird: body, folded wing, neck, head, beak, crest and tail root, all real solids with the same sheen.
    const bodyMat = new THREE.ShaderMaterial({
      uniforms: { uA: col(layer, "color", "#12f2a0"), uB: col(layer, "color2", "#1f4dff"), uC: col(layer, "color3", "#ff9a2e"), uG: col(layer, "color7", "#ffd23c"), uF: col(layer, "color6", "#00e8ff") },
      vertexShader: `varying vec3 vN, vW; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform vec3 uA, uB, uC, uG, uF; varying vec3 vN, vW;
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vW); if (dot(N, V) < 0.0) N = -N;
          vec3 L = normalize(vec3(-0.35, 0.55, 0.78));
          float nl = dot(N, L) * 0.5 + 0.5, fres = pow(1.0 - abs(dot(N, V)), 2.2);
          // deep blue back turning emerald and cyan at the edges, gold beak and crest
          vec3 c = mix(uB * 0.42, uA * 0.62, smoothstep(0.25, 0.95, nl) * 0.7) * (0.40 + 0.72 * nl);
          c = mix(c, uF * 0.75, fres * 0.55);
          c += uG * pow(max(0.0, dot(reflect(-V, N), L)), 30.0) * 0.5 + vec3(0.8, 0.95, 1.0) * pow(fres, 3.0) * 0.22;
          gl_FragColor = vec4(c, 1.0);${OUT}
        }`,
    });
    const group = new THREE.Group();
    group.add(feathers);
    const at: [number, number, number] = [0.4, -2.2, -9.4], parts: THREE.BufferGeometry[] = [];
    const add = (g: THREE.BufferGeometry, p: [number, number, number], s: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => { g.scale(s[0], s[1], s[2]); g.rotateX(rot[0]); g.rotateY(rot[1]); g.rotateZ(rot[2]); g.translate(at[0] + p[0], at[1] + p[1], at[2] + p[2]); parts.push(g.index ? g.toNonIndexed() : g); };
    add(new THREE.SphereGeometry(1, phone ? 12 : 18, phone ? 8 : 12), [-0.3, 0.6, 0], [1.25, 1.75, 1.35], [0.12, 0, 0.25]); // body
    add(new THREE.SphereGeometry(1, phone ? 10 : 14, phone ? 7 : 10), [0.05, 0.75, 0.55], [0.95, 1.25, 0.95], [0.1, 0.4, 0.5]); // folded wing
    const neck = new THREE.CylinderGeometry(0.34, 0.62, 2.6, phone ? 8 : 12, 3); neck.translate(0, 1.3, 0); add(neck, [0.25, 1.9, 0.1], [1, 1, 1], [0.12, 0, -0.22]);
    add(new THREE.SphereGeometry(1, phone ? 10 : 14, phone ? 7 : 10), [0.75, 3.55, 0.3], [0.52, 0.46, 0.52]); // head
    const beak = new THREE.ConeGeometry(0.2, 0.75, phone ? 6 : 8); beak.rotateZ(-Math.PI / 2); add(beak, [1.35, 3.45, 0.34], [1, 1, 1], [0, 0.2, -0.06]);
    for (let i = 0; i < 5; i++) { const crest = new THREE.CylinderGeometry(0.022, 0.032, 0.95 + (i % 2) * 0.25, 5, 1); crest.translate(0, 0.5, 0); add(crest, [0.65 + (i - 2) * 0.1, 3.95, 0.28], [1, 1, 1], [0.12, 0, (i - 2) * 0.22]); const tip = new THREE.SphereGeometry(0.09, 6, 5); add(tip, [0.65 + (i - 2) * 0.1 - Math.sin((i - 2) * 0.22) * (0.95 + (i % 2) * 0.25), 3.95 + Math.cos((i - 2) * 0.22) * (0.95 + (i % 2) * 0.25), 0.33], [1, 1, 1]); }
    const tailRoot = new THREE.ConeGeometry(1.15, 4.0, phone ? 8 : 12, 1); tailRoot.rotateX(-0.28); add(tailRoot, [0.0, 0.45, -2.35], [1, 1, 0.7], [Math.PI * 0.5, 0, 0]);
    for (const st of stems) { const sx = st.top[0] - st.x, sy = st.top[1] - st.y, sz = st.top[2] - st.z, sl = Math.hypot(sx, sy, sz); const stem = new THREE.CylinderGeometry(0.30, 0.62, sl, phone ? 6 : 8, 1); stem.translate(0, sl / 2, 0); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(sx, sy, sz).normalize()); stem.applyQuaternion(q); stem.translate(st.x, st.y, st.z); parts.push(stem.index ? stem.toNonIndexed() : stem); }
    // One solid for the whole bird and its stems: one draw call, one shader to compile on a phone.
    const birdMesh = new THREE.Mesh(mergeGeometries(parts)!, bodyMat);
    birdMesh.frustumCulled = false;
    parts.forEach((g) => g.dispose());
    group.add(birdMesh);
    return group;
  }, [layer, scale, time]);
  useEffect(() => () => built.traverse((c) => { const m = c as THREE.Mesh; if (!m.isMesh) return; m.geometry?.dispose(); ((m.material as THREE.Material) ?? null)?.dispose?.(); }), [built]);
  return <primitive object={built} />;
}

/** Eye feathers that have let go, far up in the sky behind the fans: a downy tip round the same eye, turning as it falls. */
export function PlumeEyes({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(9, Math.round(num(layer, "count", 30) * 0.5 * Math.max(0.6, scale))), r = rng(47), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      at.set([(r() - 0.5) * 46, 9 + r() * 20, -44 + r() * 16, 1.6 + r() * 1.8], i * 4);
      own.set([r(), r(), r(), r()], i * 4);
    }
    geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uTime: time, uA: col(layer, "color", "#12f2a0"), uB: col(layer, "color2", "#ffb21f"), uC: col(layer, "color3", "#1f4dff"),
        uD: col(layer, "color4", "#ff2fc0"), uE: col(layer, "color5", "#8a2cff"), uF: col(layer, "color6", "#00e8ff"), uG: col(layer, "color7", "#ffd23c"),
        uOpacity: { value: layer.opacity },
      },
      vertexShader: `attribute vec4 aAt, aOwn; uniform float uTime; varying vec2 vP; varying float vI, vOpen;
        void main(){
          vP = position.xy * 2.0; float s = aOwn.x * 6.283; vec3 p = aAt.xyz; vI = aOwn.w;
          p.x += sin(uTime * 0.17 + s) * 1.2; p.y += cos(uTime * 0.23 + s * 1.7) * 1.0; p.z += sin(uTime * 0.11 + s * 0.6) * 2.0;
          vOpen = 0.46 + 0.54 * (0.5 + 0.5 * sin(uTime * (0.55 + aOwn.y * 0.7) + aOwn.z * 6.283));
          vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += position.xy * aAt.w * vec2(1.0, 0.22 + 0.78 * vOpen);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uA, uB, uC, uD, uE, uF, uG; varying vec2 vP; varying float vI, vOpen;
        ${IRID}
        void main(){
          float ang = atan(vP.y, vP.x), d = length(vP) * (1.0 + 0.10 * sin(ang * 30.0 + vI * 20.0)); if (d > 1.0) discard;
          vec3 c = mix(irid(0.1 + vI * 0.25) * 0.6, mix(uA, uG, 0.35) * 0.6, smoothstep(0.6, 1.0, d)) * (0.75 + 0.25 * sin(ang * 34.0));
          vec4 e = eyeSpot(vP / 0.66, 0.4 + 0.4 * vOpen);
          c = mix(c, e.rgb, e.a) * 0.9;
          float rim = smoothstep(1.0, 0.82, d);
          gl_FragColor = vec4(c, rim * uOpacity);${OUT}
        }`,
    }), n);
    m.frustumCulled = false; m.renderOrder = 2;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

/** Loose feathers tumbling through the air toward the camera: near, middle and far, catching the full spectrum as they turn. */
export function PlumeDrift({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(6, Math.round(num(layer, "count", 16) * Math.max(0.55, scale))), r = rng(83), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const z0 = r() * 78, wide = 16 + r() * 10;
      at.set([(r() - 0.5) * 2 * wide, -3 + r() * 26, z0, 1.0 + r() * 1.8], i * 4);
      own.set([r(), r(), r(), r()], i * 4);
    }
    geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: {
        uTime: time, uA: col(layer, "color", "#12f2a0"), uB: col(layer, "color2", "#1f4dff"), uC: col(layer, "color3", "#ff9a2e"),
        uD: col(layer, "color4", "#ff2fc0"), uE: col(layer, "color5", "#8a2cff"), uF: col(layer, "color6", "#00e8ff"), uG: col(layer, "color7", "#ffd23c"),
        uFog: { value: new THREE.Color("#0a2f52") }, uOpacity: { value: layer.opacity },
      },
      vertexShader: `attribute vec4 aAt, aOwn; uniform float uTime; varying vec2 vUv; varying float vSeed, vDepth; varying vec3 vTint;
        void main(){
          vUv = uv; vSeed = aOwn.x; vDepth = aAt.z;
          // Round 12: loose feathers drift in the sky BEHIND the fans (z -52..-16) instead of crossing the front of the lens.
          float z = mod(aAt.z + uTime * (1.6 + aOwn.y * 1.8), 36.0) - 52.0;
          vec3 p = vec3(aAt.x + sin(uTime * 0.4 + aOwn.w * 6.283) * 2.2, aAt.y + cos(uTime * 0.33 + aOwn.w * 4.0) * 1.4, z);
          p.x += (z + 52.0) * (aOwn.z - 0.5) * 0.12;
          float a = uTime * (0.35 + aOwn.z * 0.6) + aOwn.w * 6.283, b = uTime * (0.2 + aOwn.x * 0.4) + aOwn.y * 5.0;
          vec2 q = position.xy; float ca = cos(a), sa = sin(a);
          q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
          float cb = cos(b), sb = sin(b);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          mv.xy += vec2(cb * q.x, sb * q.y * 0.55 + q.y * 0.45) * aAt.w;
          vTint = aOwn.rgb;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uA, uB, uC, uD, uE, uF, uG, uFog; varying vec2 vUv; varying float vSeed, vDepth; varying vec3 vTint;
        ${IRID}
        void main(){
          float x = vUv.x - 0.5, y = vUv.y;
          float w = (0.03 + 0.20 * pow(sin(3.14159 * pow(y, 0.8)), 0.7) + 0.07 * smoothstep(0.55, 0.8, y)) * smoothstep(1.0, 0.88, y);
          float hair = fract(y * 26.0 - abs(x) * 24.0);
          if (abs(x) > w || (abs(x) > 0.03 && y < 0.66 && hair > 0.62)) discard;
          float barb = 0.5 + 0.5 * sin(x * 130.0 - y * 26.0);
          float shimmer = pow(0.5 + 0.5 * sin(uTime * 2.4 + vSeed * 18.0 - y * 16.0), 4.0);
          float turn = vSeed + fract(vTint.r * 0.3 + fract(x * 3.0 + y * 0.8 + vSeed) * 0.6) * 0.5 + y * 0.3 + uTime * 0.04;
          vec3 c = irid(turn * 0.5) * 0.66 * (0.8 + 0.3 * barb + 0.2 * shimmer);
          
          c = mix(c, mix(uG, vec3(1.0, 0.98, 0.9), 0.35) * 1.02, smoothstep(0.045, 0.01, abs(x)) * 0.74);
          vec4 e = eyeSpot(vec2(x / 0.17, (y - 0.80) / 0.095), 0.4);
          c = mix(c, e.rgb, e.a);
          c = mix(c, uFog, smoothstep(30.0, 66.0, -vDepth) * 0.45);
          float edge = smoothstep(0.0, 0.08, w - abs(x));
          gl_FragColor = vec4(c, edge * uOpacity * mix(0.28, 0.95, smoothstep(50.0, 22.0, -vDepth)));${OUT}
        }`,
    }), n);
    m.frustumCulled = false; m.renderOrder = 3;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
