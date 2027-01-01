/**
 * The Peacock cosmos: iridescent feather fans that open across the sky at three depths — far fans dim in the haze,
 * the main fans hold the middle of the view, and two huge foreground fronds frame the bottom corners. Loose eyes
 * drift between them, and feathers in the air tumble toward the lens. Each feather is one instanced quad whose
 * shader draws the quill, the barbs, the ringed eye and a sheen that turns with the view. The colour is the full
 * peacock range: emerald, turquoise, deep blue, violet, magenta, bronze-gold and amber, saturated and lit.
 * Same contract as ElementalLayers.
 */
import { useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

/** Seven-stop peacock spectrum from the layer's colours: green → turquoise → deep blue → violet → magenta → bronze → amber → green. */
const IRID = `
vec3 irid(float t){
  t = fract(t);
  vec3 c = uA;
  c = mix(c, uF, smoothstep(0.00, 0.13, t));
  c = mix(c, uB, smoothstep(0.13, 0.27, t));
  c = mix(c, uE, smoothstep(0.27, 0.42, t));
  c = mix(c, uD, smoothstep(0.42, 0.56, t));
  c = mix(c, uC, smoothstep(0.56, 0.70, t));
  c = mix(c, uG, smoothstep(0.70, 0.84, t));
  c = mix(c, uA, smoothstep(0.84, 1.00, t));
  return c;
}
vec3 lit(vec3 c, float sat, float gain){ return mix(vec3(dot(c, vec3(0.299, 0.587, 0.114))), c, sat) * gain; }
`;

export function PeacockFan({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    // Round 12: near = 0 — the two foreground teal fronds that crossed the front and hid the fans are not drawn at all.
    const fans = Math.max(3, Math.round(num(layer, "count", 5) * Math.max(0.6, scale))), far = 3, near = 0, per = 11, n = (fans + far + near) * per, r = rng(31);
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0); // x across -0.5..0.5, y along 0..1
    const aFan = new Float32Array(n), aFeather = new Float32Array(n), aOwn = new Float32Array(n * 2), aKind = new Float32Array(n);
    let i = 0;
    const fill = (count: number, kind: number) => {
      for (let f = 0; f < count; f++) for (let j = 0; j < per; j++, i++) {
        aFan[i] = f; aFeather[i] = j / (per - 1); aOwn[i * 2] = r(); aOwn[i * 2 + 1] = r() - 0.5; aKind[i] = kind;
      }
    };
    fill(fans, 0); fill(far, 1); // no near fronds (round 12)
    geo.setAttribute("aFan", new THREE.InstancedBufferAttribute(aFan, 1));
    geo.setAttribute("aFeather", new THREE.InstancedBufferAttribute(aFeather, 1));
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(aOwn, 2));
    geo.setAttribute("aKind", new THREE.InstancedBufferAttribute(aKind, 1));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        uTime: time, uFans: { value: fans }, uFar: { value: far }, uNear: { value: near },
        uA: col(layer, "color", "#12f2a0"), uB: col(layer, "color2", "#1f4dff"), uC: col(layer, "color3", "#ff9a2e"),
        uD: col(layer, "color4", "#ff2fc0"), uE: col(layer, "color5", "#8a2cff"), uF: col(layer, "color6", "#00e8ff"),
        uG: col(layer, "color7", "#ffd23c"), uEye: col(layer, "eye", "#ffe45c"),
        uFog: { value: new THREE.Color("#0a2f52") }, uOpacity: { value: layer.opacity },
      },
      vertexShader: `attribute float aFan, aFeather, aKind; attribute vec2 aOwn; uniform float uTime, uFans, uFar, uNear; varying vec2 vUv; varying float vFeather, vFan, vOwn, vKind, vFog; varying vec3 vN, vV;
        void main(){
          vUv = uv; vFeather = aFeather; vFan = aFan; vOwn = aOwn.x; vKind = aKind;
          float ang, len; vec3 base;
          if (aKind < 0.5) {
            // The main fans: an arc across the middle of the view, the lowest and longest in the centre, each opening on its own beat.
            float k = aFan / max(1.0, uFans - 1.0) - 0.5;
            base = vec3(k * 27.0 + sin(uTime * 0.13 + aFan * 1.7) * 1.2, -5.5 + abs(k) * 10.5 + aOwn.y * 3.0, -15.0 - abs(k) * 10.0 + aOwn.x * 6.0);
            float open = 0.55 + 0.45 * (0.5 + 0.5 * sin(uTime * 0.32 - aFan * 0.55 + aOwn.x * 0.6));
            ang = (aFeather - 0.5) * 2.24 * open;
            len = 16.5 * (0.8 + 0.28 * cos(ang * 0.8)) * (0.85 + aOwn.x * 0.32);
          } else if (aKind < 1.5) {
            // Far fans: taller, softer, turning slowly in the haze behind the others.
            float k = aFan / max(1.0, uFar - 1.0) - 0.5;
            base = vec3(k * 62.0 + aOwn.y * 10.0, -6.0 + abs(k) * 5.0, -76.0 + aOwn.x * 14.0);
            float open = 0.62 + 0.38 * (0.5 + 0.5 * sin(uTime * 0.2 - aFan * 0.8 + aOwn.x));
            ang = (aFeather - 0.5) * 2.5 * open;
            len = 30.0 * (0.8 + 0.3 * cos(ang * 0.7)) * (0.85 + aOwn.x * 0.3);
          } else {
            // Round 12: the foreground teal fronds that crossed the front and hid the fans are removed (near = 0);
            // this branch stays for data compatibility but no near instances are drawn.
            float side = mod(aFan, 2.0) < 0.5 ? 1.0 : -1.0;
            float k = aFan / max(1.0, uNear - 1.0);
            base = vec3(side * (10.6 + k * 1.0 + aOwn.x * 0.8), -12.6 + aOwn.y * 1.4, -3.0 + aOwn.x * 5.0);
            base.x += sin(uTime * 0.28 + aOwn.x * 5.0 + aFan) * 0.65; base.y += sin(uTime * 0.36 + aOwn.x * 4.0) * 0.45;
            ang = side * (0.42 + 0.68 * aFeather) * (0.92 + 0.08 * sin(uTime * 0.4 + aOwn.x * 6.0));
            len = 10.2 * (0.75 + 0.35 * cos(aFeather * 1.6)) * (0.85 + aOwn.x * 0.3);
          }
          float wide = mix(mix(0.9 + 1.9 * position.y, 0.7 + 1.3 * position.y, step(0.5, aKind) * step(aKind, 1.5)), 0.5 + 0.9 * position.y, step(1.5, aKind));
          vec3 local = vec3(position.x * wide, position.y * len, 0.0);
          vec3 p = base + vec3(sin(ang) * local.y + cos(ang) * local.x, cos(ang) * local.y - sin(ang) * local.x, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * vec3(sin(ang), cos(ang), 0.35)); vV = normalize(-mv.xyz);
          vFog = smoothstep(42.0, 96.0, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uA, uB, uC, uD, uE, uF, uG, uEye, uFog; varying vec2 vUv; varying float vFeather, vFan, vOwn, vKind, vFog; varying vec3 vN, vV;
        ${IRID}
        void main(){
          float x = vUv.x - 0.5, y = vUv.y;
          // A feather: a narrow quill, a broad vane, a rounded tip with a fine fringed edge.
          float w = (0.06 + 0.38 * pow(sin(3.14159 * pow(y, 0.72)), 0.8)) * smoothstep(1.0, 0.9, y);
          if (abs(x) > w) discard;
          if (abs(x) > w * (0.93 + 0.04 * sin(y * 190.0 + vOwn * 30.0)) && y > 0.12) discard;
          float sx = x / max(w, 0.001);
          // Barbs: two combs leaning toward the tip; each barb carries its own hue, so the vane flickers band by band.
          float barbA = sin(x * 120.0 - y * 30.0 + sx * 6.0);
          float barbB = sin(x * 260.0 + y * 44.0);
          float comb = 0.68 + 0.2 * barbA + 0.1 * barbB + 0.14 * smoothstep(0.0, 0.25, abs(sx));
          // The sheen answers the view: the whole spectrum slides across the feather as the camera moves and the frond turns.
          float lux = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.35);
          float shimmer = pow(0.5 + 0.5 * sin(uTime * 1.9 + vOwn * 10.0 - y * 20.0 + vFan * 1.3), 4.0);
          float turn = vFan * 0.19 + vFeather * 0.34 + vOwn * 0.23 + y * 0.46 + sx * 0.17 + lux * 0.62 + barbA * 0.035 + uTime * 0.045;
          vec3 c = irid(turn);
          c = lit(c, 1.26, 1.0) * comb * (0.9 + 0.34 * lux + 0.24 * shimmer);
          // A glowing edge where the vane is thinnest.
          float rim = smoothstep(0.78, 1.0, abs(sx)) * smoothstep(0.08, 0.3, y);
          c += irid(turn + 0.15) * rim * 0.5;
          // The quill: gold and pale.
          float shaft = smoothstep(0.055, 0.012, abs(x)) * smoothstep(0.015, 0.09, y);
          c = mix(c, mix(uG, vec3(1.0, 0.98, 0.9), 0.35) * 1.05, shaft * 0.8);
          // The eye at the tip: bronze-gold rim, amber, magenta, violet, deep blue, turquoise and emerald rings around a dark
          // pupil with two glints, and a halo that bleeds colour into the barbs. It opens and closes on its own beat.
          vec2 q = vec2(x / 0.215, (y - 0.785) / 0.112);
          float rr = length(q), beat = 0.5 + 0.5 * sin(uTime * 0.8 + vFan * 1.9 + vOwn * 2.0);
          float open = 0.46 + 0.54 * beat;
          float eye = (1.0 - smoothstep(open * 0.93, open, rr)) * step(y, 0.785 + 0.112 * open) * step(0.785 - 0.112 * open, y);
          vec3 ec = uC;
          ec = mix(ec, uG, smoothstep(open * 0.9, open * 0.76, rr));
          ec = mix(ec, uD, smoothstep(open * 0.75, open * 0.64, rr));
          ec = mix(ec, uE, smoothstep(open * 0.62, open * 0.52, rr));
          ec = mix(ec, uB, smoothstep(open * 0.5, open * 0.39, rr));
          ec = mix(ec, uF, smoothstep(open * 0.37, open * 0.28, rr));
          ec = mix(ec, uA, smoothstep(open * 0.26, open * 0.2, rr));
          ec = mix(ec, vec3(0.008, 0.012, 0.045), smoothstep(open * 0.19, open * 0.11, rr));
          float glint = smoothstep(0.13, 0.0, length(q - vec2(-open * 0.26, open * 0.28))) * step(0.2, open);
          float glint2 = smoothstep(0.07, 0.0, length(q - vec2(open * 0.22, -open * 0.2))) * step(0.3, open);
          ec += vec3(1.0, 0.99, 0.92) * glint * 0.95 + vec3(1.0, 0.85, 0.7) * glint2 * 0.6;
          ec *= 0.96 + 0.3 * shimmer + 0.16 * lux;
          c = mix(c, ec, eye);
          float halo = exp(-pow(max(0.0, rr - open * 1.02) * 3.4, 2.0)) * smoothstep(0.02, 0.2, rr);
          c += mix(uD, uG, 0.45) * halo * (0.24 + 0.26 * beat);
          // Far fans sink into a blue-violet haze; near fronds stay deep and vivid at the frame.
          c = mix(c, uFog, vFog * (0.24 + 0.5 * step(vKind, 1.5)) * step(0.5, vKind));
          c *= mix(1.0, 0.94, step(1.5, vKind));
          gl_FragColor = vec4(c, uOpacity);${OUT}
        }`,
    }), n);
    m.frustumCulled = false;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

/** Eyes of the fans that have let go: they drift over the sky in the full spectrum, each opening and closing to its own beat, a few passing close to the lens. */
export function PlumeEyes({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(12, Math.round(num(layer, "count", 30) * Math.max(0.5, scale))), r = rng(47), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const nearEye = i < 3;
      if (nearEye) at.set([(i % 2 ? 1 : -1) * (2.2 + r() * 1.6), 2.5 + r() * 7, 4 + r() * 8, 1.5 + r() * 1.0], i * 4);
      else at.set([(r() - 0.5) * 46, -4 + r() * 28, -34 + r() * 28, 1.0 + r() ** 2 * 2.6], i * 4);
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
          float d = length(vP); if (d > 0.98) discard;
          float ang = atan(vP.y, vP.x), fibre = 0.5 + 0.5 * sin(ang * 26.0 + vI * 20.0);
          float shimmer = pow(0.5 + 0.5 * sin(ang * 3.0 + uTime * 1.6 + vI * 12.0), 4.0);
          float rim = smoothstep(0.98, 0.8, d), ring = smoothstep(0.86, 0.68, d), mid = smoothstep(0.62, 0.44, d), inner = smoothstep(0.4, 0.27, d), pupil = smoothstep(0.24, 0.14, d);
          vec3 c = irid(vI + d * 0.5 + uTime * 0.06);
          c = lit(c, 1.28, 1.0) * (0.94 + 0.3 * fibre + 0.2 * shimmer);
          c = mix(c, uG, ring * 0.62);
          c = mix(c, uC, mid * (0.55 + 0.4 * fibre));
          c = mix(c, uD, smoothstep(0.5, 0.38, d) * 0.5);
          c = mix(c, uA * 0.6, inner);
          c = mix(c, vec3(0.01, 0.015, 0.04), pupil);
          c += vec3(1.0, 0.99, 0.92) * smoothstep(0.13, 0.02, length(vP - vec2(-0.17, 0.21))) * 0.9;
          c += mix(uD, uG, 0.5) * 0.3 * rim * (0.4 + 0.6 * shimmer);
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
          float w = (0.05 + 0.4 * pow(sin(3.14159 * pow(y, 0.75)), 0.85)) * smoothstep(1.0, 0.88, y);
          if (abs(x) > w) discard;
          float barb = 0.5 + 0.5 * sin(x * 130.0 - y * 26.0);
          float shimmer = pow(0.5 + 0.5 * sin(uTime * 2.4 + vSeed * 18.0 - y * 16.0), 4.0);
          float turn = vSeed + fract(vTint.r * 0.3 + fract(x * 3.0 + y * 0.8 + vSeed) * 0.6) * 0.5 + y * 0.3 + uTime * 0.04;
          vec3 c = lit(irid(turn), 1.25, 1.0) * (0.84 + 0.26 * barb + 0.22 * shimmer);
          if (fract(vTint.g + y * 0.25 + vSeed) < 0.12) c *= 0.74;
          c = mix(c, mix(uG, vec3(1.0, 0.98, 0.9), 0.35) * 1.02, smoothstep(0.045, 0.01, abs(x)) * 0.74);
          vec2 e = vec2(x / 0.17, (y - 0.8) / 0.095); float rr = length(e) * (0.8 + 0.3 * fract(vSeed * 7.0));
          float eye = 1.0 - smoothstep(0.82, 1.0, rr);
          vec3 ec = uC;
          ec = mix(ec, uG, smoothstep(0.86, 0.68, rr));
          ec = mix(ec, uD, smoothstep(0.68, 0.54, rr));
          ec = mix(ec, uE, smoothstep(0.56, 0.44, rr));
          ec = mix(ec, uB, smoothstep(0.46, 0.34, rr));
          ec = mix(ec, uA * 0.7, smoothstep(0.32, 0.22, rr));
          ec = mix(ec, vec3(0.01, 0.015, 0.045), smoothstep(0.22, 0.12, rr));
          ec += vec3(1.0, 0.99, 0.92) * smoothstep(0.16, 0.02, length(e - vec2(-0.26, 0.28))) * 0.85;
          c = mix(c, ec, eye * step(y, 0.9));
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
