/**
 * The Chromium cosmos: liquid mirror metal. Every form reflects a sky band built from the colours of the other
 * worlds, taken from the reflected view vector, so seams and highlights slide as the camera and the key light move.
 * There is no flat grey: the metal is the reflection, a Fresnel rim and a moving specular glint. Same contract as
 * ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

const ENV = `
vec3 chromeEnv(vec3 d){
  float y = d.y * 0.5 + 0.5, az = atan(d.z, d.x);
  // Ocean and peacock below, crystal blue and flower pink above, volcano gold at the top.
  vec3 c = mix(vec3(0.02, 0.08, 0.10), vec3(0.05, 0.42, 0.55), smoothstep(0.05, 0.4, y));
  c = mix(c, vec3(0.20, 0.25, 0.95), smoothstep(0.3, 0.62, y));
  c = mix(c, vec3(0.86, 0.24, 0.55), smoothstep(0.6, 0.86, y));
  c = mix(c, vec3(0.96, 0.52, 0.22), smoothstep(0.84, 1.0, y));
  // Forest green, wildflower gold, matrix phosphor and graffiti magenta run as streaks round the band.
  c += vec3(0.25, 0.9, 0.5) * smoothstep(0.78, 1.0, sin(az * 2.0 + 1.3) * 0.5 + 0.5) * (1.0 - abs(d.y));
  c += vec3(0.95, 0.9, 0.25) * smoothstep(0.84, 1.0, sin(az * 3.0 + 4.0) * 0.5 + 0.5) * (1.0 - abs(d.y));
  c += vec3(0.08, 0.85, 0.35) * smoothstep(0.9, 1.0, sin(az * 5.0 - 2.0) * 0.5 + 0.5) * smoothstep(0.55, 0.0, y);
  c += vec3(0.9, 0.3, 0.8) * smoothstep(0.92, 1.0, sin(az * 2.0 + 5.0) * 0.5 + 0.5) * smoothstep(0.35, 0.0, y);
  return c;
}
float chromeSpec(vec3 R, vec3 N, vec3 V, float t){
  vec3 L = normalize(vec3(cos(t * 0.33), 0.75, sin(t * 0.27)));
  vec3 H = normalize(L + V);
  return pow(max(dot(N, H), 0.0), 160.0) * 1.6 + pow(max(dot(R, L), 0.0), 24.0) * 0.45;
}`;

/** Polished metal shaded from the reflected view vector; \`wobble\` lets the surface run like liquid. */
function chromeMaterial(layer: Props["layer"], time: { value: number }, wobble: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uWobble: { value: wobble }, uCool: col(layer, "cool", "#5fd0ff"), uWarm: col(layer, "warm", "#ffb45e"), uOpacity: { value: layer.opacity } },
    vertexShader: `uniform float uTime, uWobble; varying vec3 vN, vP;
      void main(){
        vec3 p = position + normal * sin(uTime * 0.85 + position.y * 0.55 + position.x * 0.37 + position.z * 0.21) * uWobble;
        vP = (modelMatrix * vec4(p, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uCool, uWarm; varying vec3 vN, vP; ${ENV}
      void main(){
        vec3 N = normalize(vN), V = normalize(cameraPosition - vP), R = reflect(-V, N);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
        vec3 c = chromeEnv(normalize(R + vec3(0.0, 0.04, 0.0))) * (0.82 + 0.3 * fres) + mix(uCool, uWarm, fres) * 0.12;
        c += vec3(1.0, 0.98, 0.94) * chromeSpec(R, N, V, uTime);
        gl_FragColor = vec4(c, uOpacity);${OUT}
      }`,
  });
}

/** The big forms: a great molten ring, knots folded through it and drops caught in orbit. */
export function LiquidChrome({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const g = new THREE.Group(), low = scale < 0.75;
    const add = (geo: THREE.BufferGeometry, wob: number, x: number, y: number, z: number, rx: number, ry: number, s: number | [number, number, number] = 1) => {
      const m = new THREE.Mesh(geo, chromeMaterial(layer, time, wob)); m.position.set(x, y, z); m.rotation.set(rx, ry, 0.4);
      if (typeof s === "number") m.scale.setScalar(s); else m.scale.set(...s); g.add(m);
    };
    add(new THREE.TorusGeometry(11, 2.6, low ? 14 : 22, low ? 40 : 72), 0.55, 0, 8.5, -21, 0.55, 0.25);
    add(new THREE.TorusKnotGeometry(5.2, 1.7, low ? 64 : 104, low ? 10 : 16), 0.42, -3.5, 11.5, -16.5, 0.9, 0.7);
    add(new THREE.TorusKnotGeometry(4.4, 1.5, low ? 54 : 92, low ? 10 : 14), 0.36, 14.5, 15.5, -24, 1.3, -0.4);
    add(new THREE.SphereGeometry(5.6, low ? 22 : 36, low ? 16 : 24), 0.5, -17.5, 10, -23, 0, 0, [1.2, 0.9, 1.2]);
    add(new THREE.SphereGeometry(4.2, low ? 20 : 32, low ? 14 : 22), 0.44, 19, 7.5, -21, 0, 0);
    add(new THREE.CapsuleGeometry(2.4, 9, low ? 6 : 10, low ? 14 : 22), 0.4, 4.5, 13.5, -19, 0.9, 0.35);
    return g;
  }, [layer, scale, time]);
  useEffect(() => () => { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }, [group]);
  return <primitive object={group} />;
}

/** Liquid chrome caught in orbit: drops that wobble and mirror the same band of worlds. */
export function ChromeDrops({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(8, Math.round(num(layer, "count", 26) * Math.max(0.5, scale))), r = rng(59), geo = new THREE.SphereGeometry(1, 18, 12);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) phase[i] = r();
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { uTime: time, uCool: col(layer, "cool", "#5fd0ff"), uWarm: col(layer, "warm", "#ffb45e"), uOpacity: { value: layer.opacity } },
      vertexShader: `attribute float aPhase; uniform float uTime; varying vec3 vN, vP;
        void main(){
          float k = 1.0 + 0.16 * sin(uTime * 0.9 + aPhase * 6.283);
          vec4 wp = modelMatrix * instanceMatrix * vec4(position * k, 1.0);
          vP = wp.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: `uniform float uTime, uOpacity; uniform vec3 uCool, uWarm; varying vec3 vN, vP; ${ENV}
        void main(){
          vec3 N = normalize(vN), V = normalize(cameraPosition - vP), R = reflect(-V, N);
          float fres = pow(1.0 - max(dot(N, V), 0.0), 2.5);
          vec3 c = chromeEnv(normalize(R + vec3(0.0, 0.04, 0.0))) * (0.82 + 0.3 * fres) + mix(uCool, uWarm, fres) * 0.12;
          c += vec3(1.0, 0.98, 0.94) * chromeSpec(R, N, V, uTime);
          gl_FragColor = vec4(c, uOpacity);${OUT}
        }`,
    }), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), rr = rng(71);
    for (let i = 0; i < n; i++) {
      const z = -36 + rr() * 24, wide = (34 - z) * 0.6, scaleD = 0.55 + rr() ** 2 * 2.1;
      M.compose(new THREE.Vector3((rr() - 0.5) * 2 * wide, -3 + rr() * 27, z), q.setFromEuler(e.set(rr() * 6, rr() * 6, rr() * 6)), new THREE.Vector3(scaleD * (1 + rr() * 0.5), scaleD, scaleD));
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
