/**
 * The Peacock cosmos: iridescent feather fans that open across the sky, their eyes opening and closing, and loose
 * eyes drifting between them. Each feather is one instanced quad whose shader draws the barbs, the ringed eye and a
 * sheen that answers the view direction, so the colour turns as the camera turns. Same contract as ElementalLayers.
 */
import { useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

export function PeacockFan({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const fans = Math.max(3, Math.round(num(layer, "count", 6) * Math.max(0.6, scale))), per = 11, n = fans * per, r = rng(31);
    const geo = new THREE.PlaneGeometry(1, 1); geo.translate(0, 0.5, 0); // x across -0.5..0.5, y along 0..1
    const aFan = new Float32Array(n), aFeather = new Float32Array(n), aOwn = new Float32Array(n * 2);
    for (let f = 0; f < fans; f++) for (let j = 0; j < per; j++) {
      const i = f * per + j;
      aFan[i] = f; aFeather[i] = j / (per - 1); aOwn[i * 2] = r(); aOwn[i * 2 + 1] = r() - 0.5;
    }
    geo.setAttribute("aFan", new THREE.InstancedBufferAttribute(aFan, 1));
    geo.setAttribute("aFeather", new THREE.InstancedBufferAttribute(aFeather, 1));
    geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(aOwn, 2));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: time, uFans: { value: fans }, uA: col(layer, "color", "#1fc9b2"), uB: col(layer, "color2", "#3f7bff"), uC: col(layer, "color3", "#f2c14e"), uEye: col(layer, "eye", "#ffd76a"), uOpacity: { value: layer.opacity } },
      vertexShader: `attribute float aFan, aFeather; attribute vec2 aOwn; uniform float uTime, uFans; varying vec2 vUv; varying float vFeather, vFan, vOwn; varying vec3 vN, vV;
        void main(){
          vUv = uv; vFeather = aFeather; vFan = aFan; vOwn = aOwn.x;
          // Fans stand in an arc: the lowest and longest in the middle, the sides higher and turned. Each opens on its own beat.
          float k = aFan / max(1.0, uFans - 1.0) - 0.5;
          vec3 base = vec3(k * 30.0, -5.5 + 6.5 * abs(k) * 1.6 + aOwn.y * 3.0, -14.0 - 9.0 * abs(k) + aOwn.x * 5.0);
          float open = 0.55 + 0.45 * (0.5 + 0.5 * sin(uTime * 0.32 - aFan * 0.55 + aOwn.x * 0.6));
          float ang = (aFeather - 0.5) * 2.24 * open;
          float len = 17.5 * (0.8 + 0.3 * cos(ang * 0.8)) * (0.85 + aOwn.x * 0.3);
          vec3 local = vec3(position.x * (0.9 + 1.9 * position.y), position.y * len, 0.0);
          vec3 p = base + vec3(sin(ang) * local.y + cos(ang) * local.x, cos(ang) * local.y - sin(ang) * local.x, 0.0);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          vN = normalize(normalMatrix * vec3(sin(ang), cos(ang), 0.35)); vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uA, uB, uC, uEye; varying vec2 vUv; varying float vFeather, vFan, vOwn; varying vec3 vN, vV;
        void main(){
          float x = vUv.x - 0.5, y = vUv.y;
          // A feather: a narrow quill, a broad vane, a rounded tip.
          float w = (0.06 + 0.38 * pow(sin(3.14159 * pow(y, 0.72)), 0.8)) * smoothstep(1.0, 0.9, y);
          if (abs(x) > w) discard;
          // Barbs: fine ribs leaning toward the tip.
          float barb = sin(x * 70.0 + y * 22.0) * 0.5 + 0.5;
          // The sheen answers the view: each fan turns from teal through blue and green to gold as the camera moves.
          float lux = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.6);
          float turn = fract(vFan * 0.19 + lux * 0.9 + uTime * 0.045 + vFeather * 0.22);
          vec3 c = turn < 0.34 ? mix(uA, uB, turn / 0.34) : turn < 0.67 ? mix(uB, uA * 0.6 + vec3(0.0, 0.35, 0.1), (turn - 0.34) / 0.33) : mix(uA, uC, (turn - 0.67) / 0.33);
          c *= 0.72 + 0.3 * barb + 0.35 * lux;
          // The eye at the tip: a gold halo, blue and teal rings, a dark pupil. It opens and closes on its own beat.
          vec2 q = vec2(x / 0.17, (y - 0.8) / 0.1);
          float r = length(q), open = 0.55 + 0.45 * sin(uTime * 0.7 + vFan * 1.9 + vOwn * 2.0);
          float eye = (1.0 - smoothstep(open * 0.92, open, r)) * step(y, 0.8 + 0.1 * open) * step(0.8 - 0.1 * open, y);
          vec3 ec = mix(uEye, uB, smoothstep(open * 0.5, open * 0.8, r)); ec = mix(ec, uA * 0.5, smoothstep(open * 0.34, open * 0.5, r));
          c = mix(c, ec, eye);
          if (r < open * 0.16) c = vec3(0.02, 0.03, 0.06);
          gl_FragColor = vec4(c, uOpacity);${OUT}
        }`,
    }), n);
    m.frustumCulled = false;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}

/** Eyes of the fans that have let go: they drift over the sky, each opening and closing to its own beat. */
export function PlumeEyes({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(10, Math.round(num(layer, "count", 26) * Math.max(0.5, scale))), r = rng(47), geo = new THREE.PlaneGeometry(1, 1), at = new Float32Array(n * 4), own = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { at.set([(r() - 0.5) * 46, -4 + r() * 28, -34 + r() * 26, 1.0 + r() ** 2 * 2.4], i * 4); own.set([r(), r(), r(), r()], i * 4); }
    geo.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4)); geo.setAttribute("aOwn", new THREE.InstancedBufferAttribute(own, 4));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: time, uA: col(layer, "color", "#1fc9b2"), uB: col(layer, "color2", "#f2c14e"), uC: col(layer, "color3", "#3f7bff"), uOpacity: { value: layer.opacity } },
      vertexShader: `attribute vec4 aAt, aOwn; uniform float uTime; varying vec2 vP; varying vec3 vC;
        void main(){
          vP = position.xy * 2.0; float s = aOwn.x * 6.283; vec3 p = aAt.xyz;
          p.x += sin(uTime * 0.17 + s) * 1.2; p.y += cos(uTime * 0.23 + s * 1.7) * 1.0; p.z += sin(uTime * 0.11 + s * 0.6) * 2.0;
          float open = 0.5 + 0.5 * sin(uTime * (0.5 + aOwn.y * 0.7) + aOwn.z * 6.283);
          vC = mix(uA, uC, aOwn.w);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); mv.xy += position.xy * aAt.w * vec2(1.0, 0.3 + 0.7 * open);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `uniform float uOpacity; uniform vec3 uA, uB; varying vec2 vP; varying vec3 vC;
        void main(){
          float d = length(vP); if (d > 0.98) discard;
          float rim = smoothstep(0.98, 0.82, d), ring = smoothstep(0.8, 0.62, d), mid = smoothstep(0.56, 0.4, d), pupil = smoothstep(0.28, 0.16, d);
          vec3 c = mix(vC, uB, ring); c = mix(c, uA * 0.45, mid); c = mix(c, vec3(0.01, 0.02, 0.04), pupil);
          c += smoothstep(0.16, 0.04, length(vP - vec2(-0.16, 0.2))) * 0.8;
          gl_FragColor = vec4(c, rim * uOpacity);${OUT}
        }`,
    }), n);
    m.frustumCulled = false; m.renderOrder = 2;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
