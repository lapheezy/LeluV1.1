/**
 * The Peacock cosmos. Round 14: the fans are built the way a peacock's train is. Each fan is four rows of feathers, the
 * longest at the back and every row in front shorter, set in the gaps of the one behind, so the eyes lie over each other
 * like scales. A feather is a pale shaft, separate barbs that leave it at an angle and let the row behind show through,
 * and a dense tip with ONE eye (green-gold fringe, bronze, turquoise, deep blue heart). Behind the fans stand plain teal
 * fronds without eyes. Row shadows, a cupped shape and bending feathers give the depth; nothing is a flat rainbow.
 * Same contract as ElementalLayers.
 */
import { useMemo } from "react";
import * as THREE from "three";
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

export function PeacockFan({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    // Round 12: near = 0 — the two foreground teal fronds that crossed the front and hid the fans are not drawn at all.
    const fans = Math.max(3, Math.round(num(layer, "count", 4) * Math.max(0.6, scale))), near = 0, r = rng(31);
    void near;
    type Feather = { fan: number; row: number; at: number; kind: number; z: number };
    const all: Feather[] = [];
    // rows from the back: how many feathers stand in each (the front ones sit in the gaps of those behind)
    const rows = scale < 0.5 ? [13, 12, 9] : [15, 14, 11, 8];
    for (let f = 0; f < fans; f++) rows.forEach((n, row) => { for (let j = 0; j < n; j++) all.push({ fan: f, row, at: n > 1 ? j / (n - 1) : 0.5, kind: 0, z: 0 }); });
    // the plain teal fronds stand behind every fan: one wide sheaf
    for (let j = 0; j < 26; j++) all.push({ fan: j % 2, row: 0, at: j / 25, kind: 1, z: 0 });
    const n = all.length, aPlace = new Float32Array(n * 4), aOwn = new Float32Array(n * 2);
    all.forEach((q, i) => { aPlace.set([q.fan, q.row, q.at, q.kind], i * 4); aOwn.set([r(), r() - 0.5], i * 2); });
    const geo = new THREE.PlaneGeometry(1, 1, 2, 9); geo.translate(0, 0.5, 0); // x across -0.5..0.5, y along 0..1, bends along its length
    geo.setAttribute("aPlace", new THREE.InstancedBufferAttribute(aPlace, 4));
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(aOwn, 2));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide, alphaToCoverage: true,
      uniforms: {
        uTime: time, uFans: { value: fans },
        uA: col(layer, "color", "#12f2a0"), uB: col(layer, "color2", "#1f4dff"), uC: col(layer, "color3", "#ff9a2e"),
        uE: col(layer, "color5", "#8a2cff"), uF: col(layer, "color6", "#00e8ff"), uG: col(layer, "color7", "#ffd23c"),
        uFog: { value: new THREE.Color("#0a2f52") },
      },
      vertexShader: `attribute vec4 aPlace; attribute vec2 aOwn; uniform float uTime, uFans; varying vec3 vAt; varying vec4 vSelf; varying float vNext, vLux;
        float rowLength(float k){ return 1.0 - 0.205 * k; }
        void main(){
          float fan = aPlace.x, row = aPlace.y, at = aPlace.z - 0.5, kind = aPlace.w, y = position.y;
          // Which fan: the first stands in the middle and nearest, the others to its sides and further back.
          float side = fan < 0.5 ? 0.0 : mod(fan, 2.0) < 0.5 ? 1.0 : -1.0, pair = ceil(fan / 2.0);
          vec3 base = vec3(side * (9.2 + 6.0 * (pair - 1.0)), -2.2 + pair * 1.2, -13.0 - pair * 6.5);
          float size = fan < 0.5 ? 15.5 : 13.5 - pair;
          // It opens and folds on its own slow beat, and now and then the whole train rattles.
          float open = 0.86 + 0.14 * sin(uTime * 0.27 + fan * 2.1);
          float rattle = pow(max(0.0, sin(uTime * 0.31 + fan * 1.9)), 12.0) * sin(uTime * 21.0 + at * 40.0 + row) * 0.010;
          float ang = at * 2.72 * open + aOwn.y * 0.045 + sin(uTime * 0.6 + at * 5.0 + row * 0.7 + fan) * 0.014 + rattle;
          float len = size * rowLength(row) * (0.97 + 0.06 * aOwn.x) * (1.0 - 0.10 * at * at * 4.0);
          float wide = 3.0 * (size / 15.5), z = row * 0.55 + aOwn.x * 0.12;
          if (kind > 0.5) { // teal fronds: longer, thinner, no eye, a haze behind the fans
            base = vec3((fan - 0.5) * 7.0, -5.0, -25.0); ang = at * 2.5 + aOwn.y * 0.16 + sin(uTime * 0.35 + at * 9.0) * 0.03;
            len = 29.0 * (0.80 + 0.28 * aOwn.x); wide = 2.6; z = aOwn.x * 1.5;
          }
          // Cupped toward the viewer and bending under its own weight, the outer ones most.
          float lean = ang + sign(ang) * ang * ang * 0.10 * y * y;
          vec2 dir = vec2(sin(lean), cos(lean)), across = vec2(dir.y, -dir.x);
          vec3 p = base + vec3(dir * y * len + across * position.x * wide, z + y * y * (kind > 0.5 ? 1.0 : 2.6) - abs(position.x) * 0.5);
          vAt = vec3(position.x * wide, y * len, len); vSelf = vec4(fan, row, aOwn.x, kind);
          vNext = row < ${(rows.length - 1).toFixed(1)} && kind < 0.5 ? size * rowLength(row + 1.0) : 0.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vLux = 0.5 + 0.5 * sin(lean * 2.0 + uTime * 0.25 + fan * 1.3 + aOwn.x * 1.5);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime; uniform vec3 uA, uB, uC, uE, uF, uG, uFog; varying vec3 vAt; varying vec4 vSelf; varying float vNext, vLux;
        ${IRID}
        void main(){
          float u = vAt.x, v = vAt.y, len = vAt.z, au = abs(u), plain = vSelf.w;
          float tipR = mix(1.42, 0.0, plain), tipC = len - 1.72;
          vec2 q = vec2(u / 1.34, (v - tipC) / 1.66);
          float tip = plain > 0.5 ? 0.0 : 1.0 - smoothstep(0.90, 1.0, length(q) + 0.05 * sin(atan(q.y, q.x) * 42.0));
          // Barbs: thin separate hairs that leave the shaft at an angle toward the tip and end unevenly.
          float reach = mix(0.22, plain > 0.5 ? 1.0 : 1.05, smoothstep(0.05, 0.75, v / len)) * smoothstep(len, len - 1.2, v);
          float hair = v * 4.6 - au * 5.2 + vSelf.z * 6.0, id = floor(hair), cut = fract(hair);
          reach *= 0.72 + 0.28 * fract(sin(id * 12.99 + sign(u) * 3.1) * 437.5);
          float barb = smoothstep(0.0, 0.16, cut) * smoothstep(0.74, 0.5, cut) * smoothstep(reach, reach - 0.12, au);
          float shaft = smoothstep(0.085, 0.045, au) * smoothstep(len - 1.0, len - 1.6, v);
          float a = max(max(tip, barb), shaft);
          if (a < 0.30) discard;
          // Colour: green body that turns to turquoise and blue with the angle; each side of the shaft takes the light differently.
          float turn = 0.02 + 0.26 * vLux + 0.10 * (v / len) + vSelf.x * 0.05 + 0.03 * sin(uTime * 0.4 + v * 0.6);
          vec3 c = irid(turn) * 0.62;
          c = mix(c, mix(uC, uG, 0.4) * 0.55, smoothstep(reach * 0.55, reach, au) * 0.55 * (1.0 - tip)); // bronze ends
          c *= 0.66 + 0.34 * smoothstep(0.0, 0.6, cut) + 0.16 * sign(u);
          if (tip > 0.0) {
            vec3 body = mix(irid(turn + 0.05) * 0.66, mix(uA, uG, 0.35) * 0.7, smoothstep(0.55, 1.0, length(q)));
            body *= 0.72 + 0.28 * sin(atan(q.y, abs(q.x)) * 34.0) * 0.6 + 0.10 * sign(u);
            vec4 e = eyeSpot(vec2(u / 0.94, (v - tipC - 0.06) / 1.08), 0.35 + 0.65 * pow(vLux, 3.0));
            body = mix(body, e.rgb, e.a);
            c = mix(c, body, tip);
          }
          c = mix(c, mix(uG, vec3(1.0, 0.97, 0.88), 0.55) * (0.72 + 0.2 * sign(u)), shaft * (1.0 - smoothstep(tipC - 1.5, tipC - 0.9, v)));
          // The row in front throws its shadow on this one; the foot of the fan is deep in shade.
          if (vNext > 0.0) c *= mix(0.30, 1.0, smoothstep(vNext - 1.6, vNext + 1.3, v));
          c *= 0.42 + 0.58 * smoothstep(0.0, len * 0.55, v);
          c *= 0.80 + 0.075 * vSelf.y;
          float glint = pow(max(0.0, sin(uTime * 0.7 - v * 0.55 + vSelf.x * 2.0 + vSelf.z)), 18.0);
          c += irid(turn + 0.12) * glint * 0.35;
          if (plain > 0.5) c = mix(mix(uA, uF, 0.55) * 0.30, uFog, 0.38) * (0.65 + 0.5 * cut) + uF * shaft * 0.10;
          else c = mix(c, uFog, min(0.34, ceil(vSelf.x / 2.0) * 0.17));
          gl_FragColor = vec4(c, a);${OUT}
        }`,
    }), n);
    m.frustumCulled = false;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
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
