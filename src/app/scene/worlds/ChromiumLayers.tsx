/**
 * The Chromium cosmos: polished mirror chrome in a dark studio-sky. There is no rainbow band: the metal reflects
 * a room (deep night sky, a far city line with lit windows, a dark polished floor) and one cool key light and one
 * warm light. Every big form also reflects the other forms: each pixel casts its reflected ray against the other
 * forms' spheres, so shapes show up in each other and slide as the camera and the forms turn. Same contract as
 * ElementalLayers.
 */
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { rng } from "../../../core/worlds/noise";
import { col, num, OUT, useDispose, type Props } from "./ElementalLayers";

/** Where the big forms stand and the sphere that stands in for each one when another form reflects it. */
const FORMS = [
  { c: [0, 8.8, -23], r: 12.1, spin: 0.045, wob: 0.5, geo: "ring" },
  { c: [-4.2, 12.6, -18.5], r: 6.4, spin: 0.16, wob: 0.36, geo: "knotA" },
  { c: [4.9, 14.8, -21.5], r: 5.4, spin: -0.13, wob: 0.32, geo: "knotB" },
  { c: [-8.8, 7.4, -22], r: 4.4, spin: 0.1, wob: 0.3, geo: "ballA" },
  { c: [9.2, 10.4, -24.5], r: 4.0, spin: -0.09, wob: 0.28, geo: "ballB" },
  { c: [-1.8, 16.6, -25], r: 4.0, spin: 0.12, wob: 0.26, geo: "tube" },
] as const;

const LIGHTS = `
vec3 coolDir(float t){ return normalize(vec3(0.48 * cos(t * 0.11), 0.62, -0.5 + 0.18 * sin(t * 0.08))); }
vec3 warmDir(float t){ return normalize(vec3(-0.66, 0.2 + 0.05 * sin(t * 0.07), 0.46 + 0.2 * sin(t * 0.06))); }
float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
`;

/** The room around the chrome: night sky, a far city, a dark polished floor, a cool light and a warm light. */
const ROOM = `
vec3 room(vec3 d, float t){
  float y = d.y, az = atan(d.z, d.x);
  vec3 c = mix(vec3(0.42, 0.58, 0.76), vec3(0.09, 0.17, 0.28), smoothstep(0.0, 0.32, y));
  c = mix(c, vec3(0.02, 0.038, 0.075), smoothstep(0.26, 0.9, y));
  // The far city: a low dark skyline of towers with small lit windows along the horizon.
  float towerH = 0.018 + 0.055 * (0.5 + 0.5 * sin(az * 23.0)) * (0.5 + 0.5 * sin(az * 7.0 + 1.7));
  float band = smoothstep(towerH + 0.016, towerH - 0.008, y) * smoothstep(-0.03, 0.004, y);
  c = mix(c, vec3(0.012, 0.018, 0.034), band * 0.88);
  vec2 cell = floor(vec2(az * 130.0, y * 190.0));
  float on = step(0.83, hsh(cell)) * band;
  c += mix(vec3(1.0, 0.7, 0.34), vec3(0.52, 0.8, 1.0), step(0.5, hsh(cell + 4.7))) * on * 0.85;
  // Floor: dark polished ground with a faint tile grid that only the reflected rays see.
  float fl = smoothstep(0.0, -0.035, y);
  vec3 fo = mix(vec3(0.08, 0.1, 0.14), vec3(0.014, 0.02, 0.036), smoothstep(-0.02, -0.55, y));
  vec2 gp = d.xz / max(0.08, -y + 0.06);
  float gl = smoothstep(0.955, 1.0, max(fract(gp.x * 0.33), fract(gp.y * 0.33)));
  fo += vec3(0.3, 0.42, 0.55) * gl * 0.1 * smoothstep(-0.7, -0.05, y);
  c = mix(c, fo, fl);
  // Stars high in the sky.
  float st = step(0.9965, hsh(floor(vec2(az * 200.0, y * 240.0)))) * smoothstep(0.3, 0.9, y) * (1.0 - fl);
  c += vec3(0.85, 0.93, 1.0) * st;
  // One cool light high and ahead, one warm light low and to the side. Both halos move slowly.
  vec3 cd = coolDir(t), wd = warmDir(t);
  float cs = max(dot(d, cd), 0.0), ws = max(dot(d, wd), 0.0);
  c += vec3(0.62, 0.84, 1.0) * (pow(cs, 150.0) * 3.0 + pow(cs, 14.0) * 0.42);
  c += vec3(1.0, 0.64, 0.3) * (pow(ws, 110.0) * 3.0 + pow(ws, 9.0) * 0.55);
  // A soft horizon glow, cool on the cool side and warm on the warm side.
  c += vec3(0.35, 0.55, 0.8) * exp(-abs(y) * 13.0) * 0.4 * smoothstep(0.1, 0.8, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(cd.x, 0.0, cd.z))));
  c += vec3(0.95, 0.48, 0.2) * exp(-abs(y) * 11.0) * 0.45 * smoothstep(0.1, 0.8, dot(normalize(vec3(d.x, 0.0, d.z)), normalize(vec3(wd.x, 0.0, wd.z))));
  return c;
}
`;

const SCENE = `
uniform vec4 uShapePos[6];
uniform vec3 uCool, uWarm;
${LIGHTS}
${ROOM}
/** A ray from ro along rd: if it strikes another polished form, shade that hit; otherwise show the room. */
vec3 chromeScene(vec3 ro, vec3 rd, float t, out float hit){
  float best = 1e9, bi = -1.0;
  for (int i = 0; i < 6; i++) {
    vec3 oc = ro - uShapePos[i].xyz;
    float r = uShapePos[i].w;
    float b = dot(oc, rd), cc = dot(oc, oc) - r * r, h = b * b - cc;
    if (h > 0.0) { float tt = -b - sqrt(h); if (tt > 0.05 && tt < best) { best = tt; bi = float(i); } }
  }
  hit = 0.0;
  if (bi >= 0.0) {
    vec3 c0 = vec3(0.0);
    for (int i = 0; i < 6; i++) if (float(i) == bi) c0 = uShapePos[i].xyz;
    vec3 H = ro + rd * best, n = normalize(H - c0), rr = reflect(rd, n);
    // The reflected form is itself chrome: it carries the room in its own reflection plus the two lights.
    vec3 c = room(rr, t) * 0.82;
    vec3 cd = coolDir(t), wd = warmDir(t);
    c += vec3(1.0) * pow(max(dot(n, normalize(cd - rd)), 0.0), 60.0) * 1.1;
    c += uWarm * pow(max(dot(n, normalize(wd - rd)), 0.0), 50.0) * 0.9;
    c += vec3(0.5, 0.68, 0.9) * 0.06 * pow(1.0 - max(dot(n, -rd), 0.0), 3.0);
    hit = 1.0;
    return c;
  }
  return room(rd, t);
}
`;

const FRAG = `
uniform float uTime, uOpacity;
varying vec3 vN, vP;
varying vec2 vUv;
${SCENE}
void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vP);
  vec3 R = reflect(-V, N);
  float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float hit;
  vec3 c = chromeScene(vP + N * 0.06, R, uTime, hit);
  // Cool the shadows a touch, so the mirror reads as silver steel against the warm light.
  c = mix(c, c * vec3(0.9, 0.96, 1.05), 0.5) * (0.9 + 0.34 * fres);
  c += mix(uCool, uWarm, fres) * 0.07;
  // Two crisp speculars: one cool, one warm.
  vec3 cd = coolDir(uTime), wd = warmDir(uTime);
  c += vec3(0.92, 0.97, 1.0) * pow(max(dot(N, normalize(cd + V)), 0.0), 240.0) * 2.2;
  c += uWarm * pow(max(dot(N, normalize(wd + V)), 0.0), 170.0) * 1.9;
  // A faint polish grain, so no face is a flat fill.
  float g = hsh(floor(vUv * vec2(140.0, 90.0)));
  c *= 0.965 + 0.06 * g;
  gl_FragColor = vec4(c, uOpacity);${OUT}
}
`;

/** Polished metal that mirrors the room and the other forms; wobble lets the surface run like liquid. */
function chromeMaterial(layer: Props["layer"], time: { value: number }, wobble: number, spin: number, shared: Shared): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uTime: time, uWobble: { value: wobble }, uSpin: { value: spin }, uOpacity: { value: layer.opacity } },
    vertexShader: `uniform float uTime, uWobble, uSpin; varying vec3 vN, vP; varying vec2 vUv;
      void main(){
        vec3 p = position;
        float a = uTime * uSpin, b = a * 0.62;
        mat2 ry = mat2(cos(a), -sin(a), sin(a), cos(a)); p.xz = ry * p.xz;
        mat2 rx = mat2(cos(b), -sin(b), sin(b), cos(b)); p.yz = rx * p.yz;
        p += normal * sin(uTime * 0.85 + position.y * 0.55 + position.x * 0.37 + position.z * 0.21) * uWobble;
        vP = (modelMatrix * vec4(p, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal); vUv = uv;
        gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
      }`,
    fragmentShader: FRAG,
  });
}
type Shared = { uCool: { value: THREE.Color }; uWarm: { value: THREE.Color }; uShapePos: { value: THREE.Vector4[] } };

function sharedOf(layer: Props["layer"]): Shared {
  return {
    uCool: col(layer, "cool", "#8fd3ff"),
    uWarm: col(layer, "warm", "#ffb45e"),
    uShapePos: { value: FORMS.map((f) => new THREE.Vector4(f.c[0], f.c[1], f.c[2], f.r)) },
  };
}

/** The big forms: a great molten ring, knots folded through it, two balls and a tube, every one a mirror. */
export function LiquidChrome({ layer, scale, time }: Props) {
  const group = useMemo(() => {
    const g = new THREE.Group(), low = scale < 0.75, shared = sharedOf(layer);
    const add = (geo: THREE.BufferGeometry, i: number) => {
      const f = FORMS[i];
      const m = new THREE.Mesh(geo, chromeMaterial(layer, time, f.wob, f.spin, shared));
      m.position.set(f.c[0], f.c[1], f.c[2]);
      m.rotation.set([0.55, 0.9, 1.3, 0.3, -0.4, 0.8][i], [0.25, 0.7, -0.4, 0.2, 0.5, 0.1][i], 0.3 + i * 0.2);
      g.add(m);
    };
    add(new THREE.TorusGeometry(9.6, 2.5, low ? 14 : 22, low ? 40 : 72), 0);
    add(new THREE.TorusKnotGeometry(4.7, 1.5, low ? 64 : 104, low ? 10 : 16), 1);
    add(new THREE.TorusKnotGeometry(4.0, 1.3, low ? 54 : 92, low ? 10 : 14), 2);
    add(new THREE.SphereGeometry(3.9, low ? 22 : 36, low ? 16 : 24), 3);
    add(new THREE.SphereGeometry(3.5, low ? 20 : 32, low ? 14 : 22), 4);
    add(new THREE.CapsuleGeometry(2.1, 8.4, low ? 6 : 10, low ? 14 : 22), 5);
    // The floor of the room: a dark mirror that catches the forms and the two lights from below.
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.ShaderMaterial({
        uniforms: { ...shared, uTime: time },
        vertexShader: `varying vec3 vN, vP; void main(){ vP = (modelMatrix * vec4(position, 1.0)).xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0); }`,
        fragmentShader: `uniform float uTime; varying vec3 vN, vP; ${SCENE}
          void main(){
            vec3 N = normalize(vN), V = normalize(cameraPosition - vP), R = reflect(-V, N);
            float dist = length(vP.xz + vec2(0.0, 20.0));
            float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
            float hit; vec3 c = chromeScene(vP + N * 0.04, normalize(R + vec3(0.0, 0.0, 0.0)), uTime, hit);
            // Brushed steel floor: the image is dimmed and loses contrast with distance and at steep angles.
            c = mix(c, c * 0.9, 0.35) * (0.42 + 0.24 * fres);
            vec2 gp = vP.xz * 0.25;
            float seam = smoothstep(0.97, 1.0, max(fract(gp.x), fract(gp.y)));
            c += vec3(0.25, 0.34, 0.45) * seam * 0.08;
            c = mix(c, vec3(0.012, 0.02, 0.036), smoothstep(24.0, 90.0, abs(dist)) * 0.92);
            gl_FragColor = vec4(c, 1.0);${OUT}
          }`,
      }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -6.2, -20);
    g.add(floor);
    return g;
  }, [layer, scale, time]);
  useEffect(() => () => { group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); }, [group]);
  return <primitive object={group} />;
}

/** Polished drops caught in orbit: some far and small, some close to the lens, all mirroring the same room. */
export function ChromeDrops({ layer, scale, time }: Props) {
  const mesh = useMemo(() => {
    const n = Math.max(10, Math.round(num(layer, "count", 30) * Math.max(0.5, scale))), r = rng(59), geo = new THREE.SphereGeometry(1, 18, 12);
    const phase = new Float32Array(n);
    for (let i = 0; i < n; i++) phase[i] = r();
    geo.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
    const m = new THREE.InstancedMesh(geo, new THREE.ShaderMaterial({
      uniforms: { ...sharedOf(layer), uTime: time, uOpacity: { value: layer.opacity } },
      vertexShader: `attribute float aPhase; uniform float uTime; varying vec3 vN, vP; varying vec2 vUv;
        void main(){
          float k = 1.0 + 0.16 * sin(uTime * 0.9 + aPhase * 6.283);
          vec4 wp = modelMatrix * instanceMatrix * vec4(position * k, 1.0);
          vP = wp.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vUv = uv;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }`,
      fragmentShader: FRAG,
    }), n);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), rr = rng(71);
    for (let i = 0; i < n; i++) {
      const near = i < 6, z = near ? 2 + rr() * 12 : -38 + rr() * 24, wide = (34 - Math.min(z, 24)) * 0.24, scaleD = near ? 0.22 + rr() * 0.22 : 0.5 + rr() ** 2 * 2.0;
      const x = near ? (i % 2 ? 1 : -1) * (2.6 + rr() * 5.5) : (rr() - 0.5) * 2 * wide, y = near ? 0.5 + rr() * 9 : -3 + rr() * 28;
      M.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rr() * 6, rr() * 6, rr() * 6)), new THREE.Vector3(scaleD * (1 + rr() * 0.35), scaleD, scaleD));
      m.setMatrixAt(i, M);
    }
    m.frustumCulled = false;
    m.renderOrder = 1;
    return m;
  }, [layer, scale, time]);
  useDispose(mesh);
  return <primitive object={mesh} />;
}
