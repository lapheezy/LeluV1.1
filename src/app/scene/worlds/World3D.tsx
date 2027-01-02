/**
 * ==========================================================
 * LÉLU — WORLD 3D ADAPTER (WP21 · WP02)
 *
 * Draws a world's foundation, atmosphere and 3D-object layers as real
 * geometry in one WebGL scene. Everything is procedural (shaders,
 * instancing, generated meshes): no copied artwork, no image backdrops.
 * Particles move on the GPU (time uniform), so a frame costs one draw per
 * layer, not per particle. Counts scale with the world's density and the
 * quality tier.
 * ==========================================================
 */

import { useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { layersOf, type WorldConfig, type WorldLayer } from "../../../core/worlds/WorldSchema";
import { share } from "./shaderInputs";
import { Branches, CircuitNet, CrystalCluster, Flora, FormGalaxy, Kelp, Petals, Relief, SketchForms } from "./EnvironmentLayers";
import { Basalt, CodeColumns, CodeLines, OUT } from "./ElementalLayers";
import { Aerosol, GraffitiWall } from "./GraffitiLayers";
import { PeacockFan, PlumeDrift, PlumeEyes } from "./PeacockLayers";
import { ChromeDrops, LiquidChrome } from "./ChromiumLayers";
import { BoondocksCharacters, BoondocksTitle, DuskClouds, SuburbanStreet } from "./BoondocksLayers";
import { MirrorCorridor, MirrorMotes, MirrorShards } from "./MirrorLayers";
import { HazeBands, LightShafts, ParallaxFar, ParallaxFg, ParallaxMid } from "./DepthLayers";
import { Depth3D } from "./Depth3D";
import { fbm, riverX, rng, terrainHeight } from "../../../core/worlds/noise";

export interface RenderBudget {
  /** Multiplies particle and instance counts. */
  scale: number;
  /** Seconds since start, scaled by the world's motion (0 = still). */
  motion: number;
}

const num = (l: WorldLayer, k: string, d: number) => (typeof l.params[k] === "number" ? (l.params[k] as number) : d);
const str = (l: WorldLayer, k: string, d: string) => (typeof l.params[k] === "string" ? (l.params[k] as string) : d);
const col = (c: string) => new THREE.Color(c);

/** One shared clock uniform, advanced by the world's motion setting. */
function useClock(motion: number) {
  const u = useMemo(() => ({ value: 0 }), []);
  useFrame((_, dt) => {
    u.value += Math.min(dt, 0.1) * motion;
  });
  return u;
}

/* ------------------------------------------------------------------ *
 * Foundation
 * ------------------------------------------------------------------ */

function Sky({ world, layer, time }: { world: WorldConfig; layer: WorldLayer; time: { value: number } }) {
  const uniforms = useMemo(
    () => ({
      uTime: time,
      uTop: { value: col(world.palette.sky[0]) },
      uMid: { value: col(world.palette.sky[1]) },
      uLow: { value: col(world.palette.sky[2]) },
      uGlow: { value: col(world.palette.glow) },
      uSun: { value: num(layer, "sun", 0) },
      uGrid: { value: num(layer, "grid", 0) },
      uRays: { value: num(layer, "rays", 0) },
      uPaper: { value: num(layer, "paper", 0) },
      uTex: { value: num(layer, "tex", 0) },
      uClouds: { value: num(layer, "clouds", 0.42) },
      // Environments author the sky as the colours a person sees; the older theme families were tuned without this.
      uSrgb: { value: num(layer, "srgb", 0) },
      uFlash: { value: 0 },
    }),
    [world.palette, layer, time],
  );
  return (
    <mesh renderOrder={-10} userData={{ sky: uniforms }}>
      <sphereGeometry args={[400, 48, 24]} />
      <shaderMaterial
        side={THREE.BackSide}
        depthWrite={false}
        fog={false}
        // Round 14: each world compiles ONLY its own sky surface. With all thirteen in one program the driver needed 4 s to
        // link it and 5 s more for its first picture (software renderer, measured); a phone pays for the same length.
        defines={{ SKY_TEX: Math.round(uniforms.uTex.value) }}
        ref={share(uniforms)} uniforms={uniforms}
        vertexShader={`varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={`
          uniform vec3 uTop, uMid, uLow, uGlow; uniform float uSun, uGrid, uRays, uPaper, uFlash, uSrgb, uClouds, uTex; uniform float uTime;
          varying vec3 vDir;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
          float n2s(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1.0,0.0)), f.x), mix(h(i+vec2(0.0,1.0)), h(i+vec2(1.0,1.0)), f.x), f.y); }
          float fbmS(vec2 p){ float s = 0.0, a = 0.55; for (int i = 0; i < 4; i++) { s += a * n2s(p); p = p * 2.07 + vec2(11.3, 7.7); a *= 0.5; } return s; }
          void main(){
            float y = vDir.y;
            vec3 c = mix(uLow, uMid, smoothstep(-0.06, 0.24, y));
            c = mix(c, uTop, smoothstep(0.2, 0.86, y));
            // deeper zenith, brighter horizon: real value range instead of one flat wash
            c = mix(c, c * 0.68, smoothstep(0.5, 1.0, y) * (1.0 - uPaper) * 0.65);
            float band = exp(-abs(y - 0.015) * 8.0);
            c = mix(c, uGlow, band * 0.15 * (1.0 - uPaper * 0.8));
            // layered painted clouds, moving very slowly (never on paper skies)
            vec2 q = vDir.xz / max(0.18, abs(y) + 0.32);
            float cl = fbmS(q * vec2(1.3, 2.6) + vec2(uTime * 0.012, 0.0));
            float cl2 = fbmS(q * vec2(3.1, 5.2) + vec2(-uTime * 0.02, 3.0));
            float cloudMask = smoothstep(0.5, 0.79, cl + cl2 * 0.22) * smoothstep(0.02, 0.2, y) * smoothstep(0.9, 0.42, y);
            vec3 cloudCol = mix(uMid, uGlow, 0.4 + 0.35 * cl2) * (0.72 + 0.45 * smoothstep(0.7, 0.4, cl2));
            cloudCol = mix(cloudCol, uTop, smoothstep(0.4, 0.9, y) * 0.5);
            c = mix(c, cloudCol, cloudMask * uClouds * (1.0 - uPaper) * (1.0 - clamp(uGrid, 0.0, 1.0) * 0.65));
            // sun / moon glow low on the horizon
            float s = max(0.0, dot(vDir, normalize(vec3(0.3, 0.08, -1.0))));
            c += uGlow * uSun * (pow(s, 96.0) * 1.8 + pow(s, 14.0) * 0.42 + pow(s, 5.0) * 0.16);
            // god rays from above (water)
            if (uRays > 0.0) { float r = pow(max(0.0, sin(atan(vDir.x, vDir.z) * 18.0 + uTime * 0.2) * 0.5 + 0.5), 8.0); c += uGlow * r * smoothstep(0.0, 0.9, y) * 0.24 * uRays; }
            // holographic floor grid seen on the lower sky
            if (uGrid > 0.0 && y < 0.0) { vec2 g = vDir.xz / max(0.05, -y) * 4.0; vec2 f = abs(fract(g) - 0.5); float line = smoothstep(0.47, 0.5, max(f.x, f.y)); c += uGlow * line * 0.35 * uGrid * smoothstep(-0.02, -0.4, y); }
            // Per-world sky surface texture, value contrast and light source (round 8): no flat colour field behind the props.
            if (uTex > 0.5) {
              float ang = atan(vDir.x, -vDir.z);
              vec2 sp = vec2(ang * 2.2, y);
              
#if SKY_TEX == 1
              { // ocean: caustic web and a bright surface pool
                vec2 w = sp * vec2(5.0, 8.0) + vec2(uTime * 0.05, 0.0);
                float c1 = sin(w.x * 2.0 + sin(w.y * 1.7 + uTime * 0.25) * 2.0), c2 = sin(w.y * 2.3 - uTime * 0.2 + sin(w.x * 1.9) * 2.0);
                float ca = pow(clamp(1.0 - abs(c1 + c2) * 0.42, 0.0, 1.0), 5.0);
                c += mix(uGlow, vec3(0.8, 1.0, 0.95), 0.4) * ca * 0.5 * smoothstep(-0.1, 0.45, y + 0.15);
                c += uGlow * 0.14 * smoothstep(0.05, 0.7, y);
              }
#elif SKY_TEX == 2
              { // forest: dappled canopy light and drifting mist
                float dap = sin(sp.x * 21.0 + sin(sp.x * 6.0 + uTime * 0.25) * 2.0) * sin(y * 16.0 + sp.x * 4.0 + uTime * 0.1);
                float mist = fbmS(vec2(sp.x * 3.0 + uTime * 0.02, y * 6.0 + 2.0));
                c = mix(c, mix(uLow, uGlow, 0.5), smoothstep(0.45, 0.8, mist) * 0.34 * smoothstep(0.0, 0.35, y));
                c += mix(uGlow, uMid, 0.35) * pow(max(0.0, dap), 3.0) * 0.42 * smoothstep(-0.05, 0.3, y);
                c += uGlow * 0.12 * smoothstep(0.4, 0.85, y);
              }
#elif SKY_TEX == 3
              { // flower: petal bokeh and a warm sunrise bloom
                for (int i = 0; i < 3; i++) {
                  float fi = float(i);
                  vec2 qb = vec2(sp.x * (2.1 + fi * 0.9), y * (5.0 + fi * 2.0)) + vec2(uTime * 0.02 * (fi + 1.0), fi * 3.7);
                  vec2 fq = fract(qb) - 0.5;
                  float petals = smoothstep(0.34, 0.0, length(fq) - 0.13 * sin(atan(fq.y, fq.x) * 5.0 + fi * 2.0));
                  c += mix(uGlow, vec3(1.0, 0.85, 0.9), 0.5) * petals * (0.2 - fi * 0.05) * smoothstep(-0.02, 0.35, y);
                }
                float bloom = exp(-abs(y - 0.16) * 9.0) * (0.5 + 0.5 * sin(sp.x * 3.0 + uTime * 0.1));
                c += uGlow * bloom * 0.32;
              }
#elif SKY_TEX == 4
              { // crystal: prismatic glints and aurora bands
                float band = sin(sp.x * 7.0 + y * 12.0 + sin(sp.x * 2.0 + uTime * 0.15) * 2.0 + uTime * 0.2);
                vec3 prism = 0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + band * 2.2 + y * 6.0);
                c += prism * pow(max(0.0, band), 6.0) * 0.42 * smoothstep(0.0, 0.5, y);
                float glint = pow(max(0.0, sin(sp.x * 53.0 + y * 41.0 + uTime * 0.9)), 24.0);
                c += vec3(0.9, 0.95, 1.0) * glint * 0.55;
                c += uGlow * 0.12 * smoothstep(0.2, 0.75, y);
              }
#elif SKY_TEX == 5
              { // circuit: board grid, trace runs and pulsing nodes
                vec2 gb = vec2(sp.x * 8.0, y * 22.0);
                vec2 gf = abs(fract(gb) - 0.5);
                float gridL = smoothstep(0.46, 0.5, max(gf.x, gf.y));
                vec2 cid = floor(gb);
                float runH = step(0.72, h(cid)) * step(0.44, 1.0 - abs(gf.y)) * step(0.2, gf.x);
                float node = smoothstep(0.2, 0.06, length(gf - vec2(0.32, 0.5))) * step(0.8, h(cid + 7.0));
                float pulse = 0.55 + 0.45 * sin(uTime * 2.4 + cid.x * 1.7 + cid.y);
                c += uGlow * (gridL * 0.14 + runH * 0.32 * pulse + node * 0.75 * pulse) * smoothstep(-0.02, 0.25, y);
              }
#elif SKY_TEX == 6
              { // doodle: ruled paper, margin line and pencil hatching
                float rule = smoothstep(0.46, 0.5, abs(fract(y * 15.0) - 0.5));
                float margin = smoothstep(0.02, 0.0, abs(sp.x - 1.35));
                float hatch = step(0.92, fract(sp.x * 34.0 + y * 11.0 + sin(y * 20.0) * 0.25));
                c = mix(c, vec3(0.35, 0.55, 0.85), rule * 0.24 * smoothstep(0.0, 0.3, y) + margin * 0.34);
                c = mix(c, vec3(0.25, 0.25, 0.35), hatch * 0.16);
                c *= 0.93 + 0.07 * sin(sp.x * 30.0) * sin(y * 24.0);
              }
#elif SKY_TEX == 7
              { // volcano: rolling smoke lit from below and glowing ash veins
                float sm = fbmS(vec2(sp.x * 2.6 + uTime * 0.04, y * 4.4));
                float vein = pow(clamp(1.0 - abs(fbmS(vec2(sp.x * 5.0 - uTime * 0.03, y * 7.0)) - 0.5) * 5.0, 0.0, 1.0), 4.0);
                c = mix(c, vec3(0.16, 0.1, 0.11), smoothstep(0.42, 0.78, sm) * 0.5 * smoothstep(0.05, 0.45, y));
                c += uGlow * vein * 0.5 * smoothstep(0.55, 0.05, y) * (0.7 + 0.3 * sin(uTime * 0.8 + sp.x * 6.0));
                c += mix(uLow, uGlow, 0.6) * 0.22 * smoothstep(0.4, 0.0, y);
              }
#elif SKY_TEX == 8
              { // matrix: falling code rain columns and a green horizon glow
                vec2 gb = vec2(sp.x * 14.0, y * 5.0);
                vec2 cid = floor(gb); vec2 cf = fract(gb);
                float colOn = step(0.45, h(vec2(cid.x, 3.0)));
                float drop = fract(cf.y * 0.6 + h(vec2(cid.x, 9.0)) + uTime * (0.12 + 0.12 * h(vec2(cid.x, 5.0))));
                float glyph = step(0.42, h(cid + floor(uTime * 2.0) + 4.0)) * step(abs(cf.x - 0.5), 0.26) * step(abs(cf.y - 0.5), 0.28);
                float trail = pow(1.0 - drop, 2.5);
                c += uGlow * colOn * glyph * (0.16 + 0.5 * trail) * smoothstep(-0.1, 0.3, y);
                c += uGlow * 0.12 * exp(-abs(y - 0.05) * 7.0);
              }
#elif SKY_TEX == 9
              { // graffiti: brick courses, spray speckle and wall-wash lights
                vec2 gb = vec2(sp.x * 5.5, y * 13.0);
                float row = floor(gb.y), bx = fract(gb.x + 0.5 * mod(row, 2.0));
                float mortar = smoothstep(0.47, 0.5, abs(fract(gb.y) - 0.5)) + smoothstep(0.46, 0.5, abs(bx - 0.5));
                float specks = step(0.94, h(floor(vec2(sp.x * 90.0, y * 70.0)) + floor(uTime * 0.3)));
                float wash = pow(max(0.0, sin(sp.x * 3.0 + 0.6 + sin(y * 3.0))), 6.0);
                c = mix(c, c * 0.72, clamp(mortar * 0.45, 0.0, 0.45));
                c += mix(uMid, uGlow, 0.45) * specks * 0.16 + uGlow * wash * 0.18 * smoothstep(-0.05, 0.4, y);
              }
#elif SKY_TEX == 10
              { // peacock: shimmering eye-spots and iridescent bands
                for (int i = 0; i < 3; i++) {
                  float fi = float(i);
                  vec2 qb = vec2(sp.x * (1.7 + fi * 0.8), y * (4.6 + fi * 1.5)) + vec2(uTime * 0.025, fi * 2.3);
                  vec2 cell = fract(qb) - 0.5; float rr = length(cell * vec2(1.0, 1.15));
                  float eye = smoothstep(0.26, 0.1, rr);
                  float ring = smoothstep(0.34, 0.26, rr) * smoothstep(0.18, 0.26, rr);
                  vec3 ec = mix(vec3(0.05, 0.36, 0.38), vec3(0.10, 0.16, 0.46), 0.5 + 0.5 * sin(qb.x * 2.0 + qb.y * 3.0 + uTime * 0.15)); // round 14: teal and blue far eyes, not rainbow rings
                  c = mix(c, ec, max(eye, ring) * (0.26 - fi * 0.06) * smoothstep(0.0, 0.35, y));
                }
                c += uGlow * 0.14 * (0.5 + 0.5 * sin(sp.x * 5.0 + y * 14.0 + uTime * 0.2));
              }
#elif SKY_TEX == 11
              { // chromium: brushed metal streaks, studio softboxes and light sweep
                float sweep = exp(-pow((sp.x - 0.55 - 0.35 * sin(uTime * 0.15)) * 2.2, 2.0));
                float brush = 0.5 + 0.5 * sin(y * 110.0 + fbmS(vec2(sp.x * 8.0, y * 30.0)) * 5.0);
                float soft = smoothstep(0.35, 0.0, abs(y - 0.42 - 0.05 * sin(sp.x * 2.0 + uTime * 0.2)));
                c = mix(c, c * 0.74, brush * 0.32 * smoothstep(0.0, 0.3, y));
                c += uGlow * (sweep * 0.28 + soft * 0.16) * smoothstep(0.05, 0.4, y);
                c += uGlow * 0.1 * smoothstep(0.35, 0.7, y);
              }
#elif SKY_TEX == 12
              { // boondocks: dusk cloud bands and warm dust haze
                float bands = fbmS(vec2(sp.x * 2.2 + uTime * 0.02, y * 9.0)) * (0.6 + 0.4 * sin(sp.x * 3.0));
                float warm = smoothstep(0.0, 0.5, y) * exp(-abs(y - 0.2) * 4.0);
                c = mix(c, mix(uMid, uLow, 0.5), smoothstep(0.48, 0.8, bands) * 0.35 * smoothstep(0.02, 0.3, y));
                c += uGlow * warm * 0.28 * (0.7 + 0.3 * sin(sp.x * 4.0 + uTime * 0.1));
              }
#else
              { // mirror: violet space dust and glass glints
                float dustN = fbmS(vec2(sp.x * 4.0 + uTime * 0.02, y * 9.0));
                float glintM = pow(max(0.0, sin(sp.x * 41.0 + y * 63.0 + uTime * 0.4)), 26.0);
                c += mix(uMid, uGlow, 0.5) * smoothstep(0.5, 0.85, dustN) * 0.24;
                c += vec3(0.85, 0.92, 1.0) * glintM * 0.5;
              }
#endif

            }
            // paper grain
            if (uPaper > 0.0) { c *= 0.95 + 0.05 * n2s(vDir.xy * 140.0); }
            c += vec3(uFlash) * 0.6 * smoothstep(-0.1, 0.6, y);
            c += (h(gl_FragCoord.xy + fract(uTime)) - 0.5) * 0.012 * (1.0 - uPaper * 0.5);
            c = clamp(c, 0.0, 1.4);
            gl_FragColor = uSrgb > 0.5 ? linearToOutputTexel(vec4(c, 1.0)) : vec4(c, 1.0);
          }`}
      />
    </mesh>
  );
}

function Stars({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.round(num(layer, "count", 1500) * budget.scale);
  const geo = useMemo(() => {
    const r = rng(42);
    const p = new Float32Array(n * 3), s = new Float32Array(n), ph = new Float32Array(n), tn = new Float32Array(n), c = new Float32Array(n * 3);
    const tc = new THREE.Color();
    for (let i = 0; i < n; i++) {
      const u = r() * 2 - 1, a = r() * Math.PI * 2, rad = 300;
      const y = Math.abs(u) * 0.95 + 0.02;
      const q = Math.sqrt(1 - y * y);
      p.set([Math.cos(a) * q * rad, y * rad, Math.sin(a) * q * rad], i * 3);
      s[i] = 0.6 + r() ** 4 * 3.8;
      ph[i] = r() * 6.28;
      tn[i] = r();
      tc.setHSL(0.56 + (r() - 0.5) * 0.26, 0.5, 0.62 + r() * 0.24);
      c.set([tc.r, tc.g, tc.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(s, 1));
    g.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
    g.setAttribute("aTint", new THREE.BufferAttribute(tn, 1));
    g.setAttribute("aColor", new THREE.BufferAttribute(c, 3));
    return g;
  }, [n]);
  return (
    <points geometry={geo} renderOrder={-9}>
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        fog={false}
        ref={share({ uTime: time })}
        uniforms={{ uTime: time, uOpacity: { value: layer.opacity } }}
        vertexShader={`attribute float aSize, aPhase, aTint; attribute vec3 aColor; uniform float uTime; varying float vA; varying vec3 vC;
          void main(){ vA = 0.4 + 0.6 * (0.5 + 0.5 * sin(uTime * (1.1 + aTint * 1.6) + aPhase)); vC = aColor;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * (1.4 + aTint * 0.8) * (0.75 + 0.35 * vA); gl_Position = projectionMatrix * mvPosition; }`}
        fragmentShader={`uniform float uOpacity; varying float vA; varying vec3 vC;
          void main(){ vec2 q = gl_PointCoord - 0.5; float d = length(q); if (d > 0.5) discard;
            float core = smoothstep(0.2, 0.0, d); float halo = smoothstep(0.5, 0.0, d); halo *= halo;
            float spike = smoothstep(0.055, 0.0, abs(q.x)) * smoothstep(0.5, 0.06, abs(q.y)) + smoothstep(0.055, 0.0, abs(q.y)) * smoothstep(0.5, 0.06, abs(q.x));
            vec3 c = vC * (core * 1.7 + halo * 0.5 + 0.35) + vec3(1.0, 0.96, 0.9) * (core + spike * 0.45) * 0.75;
            gl_FragColor = vec4(c, (core + halo * 0.45 + spike * 0.22) * vA * uOpacity); }`}
      />
    </points>
  );
}

function Ocean({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-2}>
      <planeGeometry args={[400, 400, 150, 150]} />
      <shaderMaterial
        fog
        uniforms={THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uColor: { value: col(str(layer, "color", "#0b1626")) }, uSwell: { value: num(layer, "swell", 1) } }])}
        ref={(m: THREE.ShaderMaterial | null) => { if (m) m.uniforms.uTime = time; }}
        vertexShader={`#include <fog_pars_vertex>
          uniform float uTime, uSwell; varying float vH; varying vec3 vW;
          void main(){ vec3 p = position;
            float h = sin(p.x * 0.08 + uTime * 1.1) * 0.9 + sin(p.y * 0.11 - uTime * 0.8) * 0.7 + sin((p.x + p.y) * 0.21 + uTime * 1.9) * 0.34 + sin(p.x * 0.37 - p.y * 0.29 + uTime * 2.7) * 0.12;
            p.z += h * uSwell; vH = h; vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); vW = (modelMatrix * vec4(p, 1.0)).xyz; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }`}
        fragmentShader={`#include <fog_pars_fragment>
          uniform vec3 uColor; uniform float uTime; varying float vH; varying vec3 vW;
          float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
          float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main(){
            vec2 q = vW.xz;
            float n = n21(q * 0.35 + vec2(uTime * 0.25, uTime * 0.1)) * 0.6 + n21(q * 1.1 - vec2(uTime * 0.35, 0.0)) * 0.4;
            vec3 deep = uColor * 0.5; vec3 top = uColor * 1.5 + vec3(0.04, 0.13, 0.19);
            float crest = smoothstep(0.15, 1.2, vH);
            vec3 c = mix(deep, top, clamp(crest * 0.75 + n * 0.35, 0.0, 1.0));
            float foam = smoothstep(1.1, 1.65, vH + n * 0.65) * (0.5 + 0.5 * n21(q * 3.1 + uTime * 0.5));
            c = mix(c, vec3(0.86, 0.96, 1.0), foam * 0.7);
            float glint = pow(n21(q * 4.3 + vec2(uTime * 0.9, -uTime * 0.6)), 9.0) * smoothstep(0.0, 0.8, vH + 0.3);
            c += vec3(0.85, 0.95, 1.0) * glint * 0.85;
            vec3 V = normalize(cameraPosition - vW);
            c = mix(c, vec3(0.42, 0.7, 0.9), pow(1.0 - clamp(V.y, 0.0, 1.0), 3.0) * 0.25);
            gl_FragColor = vec4(c, 1.0);
            #include <fog_fragment>
          }`}
      />
    </mesh>
  );
}

function Terrain({ layer, seabed, time }: { layer: WorldLayer; seabed?: boolean; time: { value: number } }) {
  const height = num(layer, "height", seabed ? 3 : 8);
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(320, 320, 180, 180);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const ground = col(str(layer, "color", "#2f4a2a")), peak = col(str(layer, "peak", "#6b7a52")), snowC = new THREE.Color("#f8fafc");
    const snow = num(layer, "snow", 0);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      const y = seabed ? fbm(x * 0.04, z * 0.04, 4, 3) * height - 3 : terrainHeight(x, z, height);
      pos.setY(i, y);
      const t = Math.min(1, Math.max(0, (y + 2) / (height * 1.6)));
      c.copy(ground).lerp(peak, t);
      if (snow > 0) c.lerp(snowC, Math.min(1, snow * (0.55 + t)));
      c.multiplyScalar(0.8 + fbm(x * 0.2, z * 0.2, 2, 5) * 0.4);
      colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    g.computeVertexNormals();
    return g;
  }, [layer, height, seabed]);
  const river = useMemo(() => {
    if (seabed) return null;
    const pts: THREE.Vector3[] = [];
    for (let z = 60; z >= -160; z -= 4) pts.push(new THREE.Vector3(riverX(z), -1.55, z));
    const curve = new THREE.CatmullRomCurve3(pts);
    const g = new THREE.TubeGeometry(curve, 120, 2.6, 4, false);
    g.scale(1, 0.05, 1);
    g.translate(0, -1.5 * 0.95, 0);
    return g;
  }, [seabed]);
  const uniforms = useMemo(() => ({
    uGround: { value: col(str(layer, "color", "#2f4a2a")) },
    uPeak: { value: col(str(layer, "peak", seabed ? "#7cc6a4" : "#8a9a5e")) },
    uSnow: { value: num(layer, "snow", 0) }, uHeight: { value: height }, uSea: { value: seabed ? 1 : 0 },
  }), [layer, height, seabed]);
  return (
    <group>
      <mesh geometry={geo} receiveShadow>
        <shaderMaterial
          fog
          uniforms={THREE.UniformsUtils.merge([THREE.UniformsLib.fog, uniforms, { uTime: { value: 0 } }])}
          ref={(m: THREE.ShaderMaterial | null) => { if (m) m.uniforms.uTime = time; }}
          vertexShader={`#include <fog_pars_vertex>
            varying vec3 vW; varying vec3 vN;
            void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = mat3(modelMatrix) * normal; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
            }`}
          fragmentShader={`#include <fog_pars_fragment>
            uniform vec3 uGround, uPeak; uniform float uSnow, uHeight, uSea, uTime; varying vec3 vW; varying vec3 vN;
            float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
            float fbm(vec2 p){ return n21(p) * 0.55 + n21(p * 2.03 + 17.3) * 0.28 + n21(p * 4.11 + 9.1) * 0.17; }
            void main(){
              vec2 q = vW.xz; vec3 N = normalize(vN);
              float slope = clamp(N.y, 0.0, 1.0);
              float t = clamp((vW.y + 2.0) / (uHeight * 1.5 + 0.01), 0.0, 1.0);
              float big = fbm(q * 0.045 + 3.0), mid = fbm(q * 0.2 + 5.0), fine = n21(q * 1.9) * 0.55 + n21(q * 5.7 + 3.0) * 0.45;
              vec3 c = mix(uGround, uPeak, clamp(t * 0.8 + (mid - 0.5) * 0.55, 0.0, 1.0));
              c *= 0.46 + 0.66 * big + 0.5 * (mid - 0.5) + 0.34 * (fine - 0.5);
              float patchM = smoothstep(0.32, 0.72, mid * 0.55 + big * 0.55);
              c = mix(c * 0.66, c * 1.22, patchM);
              // steep faces: dark strata rock with grooves
              float steep = 1.0 - smoothstep(0.52, 0.84, slope);
              float strata = 0.5 + 0.5 * sin(vW.y * 3.6 + fbm(q * 0.11) * 6.0);
              vec3 rock = mix(uGround * 0.36, uPeak * 0.58, strata * 0.6 + 0.15) * (0.66 + 0.5 * fine);
              c = mix(c, rock, steep * 0.86);
              // ambient-occlusion feel: hollows dark, ridges catch light
              float ao = clamp(0.4 + 0.55 * big + 0.3 * slope + t * 0.32 + (fine - 0.5) * 0.12, 0.22, 1.35);
              c *= mix(1.0, ao, 0.8);
              float diff = max(dot(N, normalize(vec3(-0.45, 0.72, 0.52))), 0.0);
              float fill = max(dot(N, normalize(vec3(0.5, 0.25, 0.83))), 0.0);
              vec3 lit = c * (0.24 + 1.08 * diff + vec3(0.55, 0.72, 0.9) * 0.22 * fill);
              vec3 V = normalize(cameraPosition - vW);
              float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
              lit += mix(uPeak, vec3(1.0, 0.94, 0.76), 0.5) * fres * 0.22 * (1.0 - steep);
              if (uSnow > 0.0) { float sn = smoothstep(0.58 - uSnow * 0.4, 0.88, t + (mid - 0.5) * 0.4) * smoothstep(0.3, 0.7, slope); lit = mix(lit, vec3(0.9, 0.95, 1.0) * (0.68 + 0.55 * diff), sn); }
              if (uSea > 0.5) {
                float rip = 0.5 + 0.5 * sin(q.x * 2.1 + sin(q.y * 0.7) * 2.4 + fbm(q * 0.2) * 3.0);
                lit = mix(lit * 0.78, uPeak * (0.42 + 0.34 * rip + 0.2 * fine), 0.46);
                float ca = fbm(q * 0.26 + vec2(uTime * 0.07, -uTime * 0.05)), ca2 = fbm(q * 0.52 - vec2(uTime * 0.06, uTime * 0.08));
                float caust = pow(clamp(1.0 - abs(ca - ca2) * 3.4, 0.0, 1.0), 4.0);
                lit += vec3(0.42, 0.92, 0.86) * caust * 0.5 * smoothstep(-3.5, 3.0, vW.y);
                lit += vec3(0.02, 0.14, 0.2) * (0.4 + 0.3 * big);
              }
              gl_FragColor = vec4(lit, 1.0);
              #include <fog_fragment>
              ${OUT}
            }`}
        />
      </mesh>
      {river ? (
        <mesh geometry={river}>
          <shaderMaterial
            transparent
            uniforms={{ uTime: time, uCol: { value: col(str(layer, "river", "#7dd3fc")) } }}
            vertexShader={`varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`}
            fragmentShader={`uniform float uTime; uniform vec3 uCol; varying vec3 vW;
              void main(){
                // Round 14: water, not a striped flag: slow broken glints along the stream, darker in the middle, and banks that fade into the ground.
                float across = abs(vW.x - (sin(vW.z * 0.045) * 14.0 + sin(vW.z * 0.11) * 4.0)) / 2.6;
                float n1 = sin(vW.z * 0.9 + uTime * 0.9 + sin(vW.x * 1.7 + vW.z * 0.31) * 2.1), n2 = sin(vW.z * 2.3 + vW.x * 1.1 + uTime * 1.5 + n1);
                float glint = smoothstep(0.82, 1.0, n1 * 0.5 + n2 * 0.5) * (1.0 - across * 0.6);
                vec3 c = mix(uCol * 0.42, uCol * 0.78, 0.5 + 0.3 * n1 * 0.5 + across * 0.25) + uCol * glint * 0.5;
                float bank = 1.0 - smoothstep(0.55, 1.0, across);
                gl_FragColor = vec4(c, 0.78 * bank);
                ${OUT}
              }`}
          />
        </mesh>
      ) : null}
    </group>
  );
}

function LavaField({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  return (
    <mesh rotation-x={-Math.PI / 2} position-y={-2}>
      <planeGeometry args={[400, 400, 1, 1]} />
      <shaderMaterial
        fog
        uniforms={THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uRock: { value: col(str(layer, "color", "#1a0d0b")) }, uLava: { value: col(str(layer, "lava", "#ff5a12")) }, uCracks: { value: num(layer, "cracks", 0.7) }, uTime: { value: 0 } }])}
        ref={(m: THREE.ShaderMaterial | null) => { if (m) m.uniforms.uTime = time; }}
        vertexShader={`#include <fog_pars_vertex>
          varying vec3 vW;
          void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
          }`}
        fragmentShader={`#include <fog_pars_fragment>
          uniform vec3 uRock, uLava; uniform float uCracks, uTime; varying vec3 vW;
          vec2 hash2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
          float h21(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
          float n21(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
          float voro(vec2 x){ vec2 n = floor(x), f = fract(x); float m1 = 8.0, m2 = 8.0;
            for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 o = hash2(n + g); vec2 r = g + o - f; float d = dot(r, r); if (d < m1) { m2 = m1; m1 = d; } else if (d < m2) m2 = d; }
            return sqrt(m2) - sqrt(m1); }
          void main(){
            vec2 q = vW.xz; vec2 p = q * 0.055;
            float e = voro(p); float e2 = voro(p * 2.7 + 7.0);
            float pulse = 0.72 + 0.28 * sin(uTime * 1.1 + q.x * 0.05 + q.y * 0.03);
            float crack = smoothstep(0.115 * (0.7 + uCracks * 0.5), 0.0, e);
            float fine = smoothstep(0.05, 0.0, e2) * 0.3;
            float poolN = n21(q * 0.09 + vec2(uTime * 0.02, 0.0)) * 0.65 + n21(q * 0.24 - 3.0) * 0.35;
            float pool = smoothstep(0.58, 0.8, poolN);
            float swirl = 0.5 + 0.5 * sin(q.x * 0.35 + q.y * 0.22 + uTime * 0.9 + n21(q * 0.2) * 5.0);
            float hot = clamp(crack * (0.65 + 0.35 * pulse) + fine, 0.0, 1.0);
            float crust = h21(floor(q * 0.55)) * 0.4 + n21(q * 0.8) * 0.6;
            float ridges = n21(q * 2.3) * 0.6 + n21(q * 6.1) * 0.4;
            vec3 rock = uRock * (0.42 + 0.5 * crust + 0.25 * ridges);
            rock *= 0.55 + 0.45 * smoothstep(0.01, 0.16, e);
            vec3 lavaCol = mix(uLava, vec3(1.0, 0.82, 0.42), smoothstep(0.35, 0.95, hot) * 0.6 + pool * 0.25);
            vec3 c = rock + lavaCol * hot * 2.1 * pulse;
            c += lavaCol * pool * (0.85 + 0.45 * swirl) + vec3(1.0, 0.75, 0.35) * pool * pow(swirl, 4.0) * 0.5;
            c += uLava * 0.14 * (1.0 - smoothstep(0.0, 0.35, e)) * (1.0 - hot);
            gl_FragColor = vec4(c, 1.0);
            #include <fog_fragment>
            ${OUT}
          }`}
      />
    </mesh>
  );
}

function City({ layer, budget }: { layer: WorldLayer; budget: RenderBudget }) {
  const blocks = Math.round(num(layer, "blocks", 12));
  const toon = num(layer, "toon", 0) > 0;
  const fill = num(layer, "fill", 1), front = num(layer, "front", 30), ground = str(layer, "ground", "street");
  const { mesh, count } = useMemo(() => {
    const r = rng(9);
    const mats: THREE.Matrix4[] = [];
    const tints: number[] = [];
    const span = blocks * 7;
    for (let gx = -blocks; gx <= blocks; gx++)
      for (let gz = -blocks * 2; gz <= 2; gz++) {
        if (gx === 0 || gz % 4 === 0) continue; // avenues
        if (gz * 6.2 - 8 > front) continue; // the shoreline
        if (r() > fill * (0.82 * budget.scale + 0.2)) continue;
        const dist = Math.hypot(gx, gz + blocks) / blocks;
        const h = (2 + r() ** 2.2 * 26 * (1.2 - dist * 0.5)) * num(layer, "height", 1);
        const w = 2.2 + r() * 2.2, d = 2.2 + r() * 2.2;
        const m = new THREE.Matrix4().compose(new THREE.Vector3(gx * 6.2 + (r() - 0.5), h / 2 - 2, gz * 6.2 - 8), new THREE.Quaternion(), new THREE.Vector3(w, h, d));
        mats.push(m);
        tints.push(r());
      }
    void span;
    const geo = new THREE.BoxGeometry(1, 1, 1);
    geo.setAttribute("aTint", new THREE.InstancedBufferAttribute(new Float32Array(tints), 1));
    const material = new THREE.ShaderMaterial({
      fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uWin: { value: col(str(layer, "window", "#fde68a")) }, uNeon: { value: col(str(layer, "neon", "#f0abfc")) }, uToon: { value: toon ? 1 : 0 } }]),
      vertexShader: `#include <fog_pars_vertex>
        attribute float aTint; varying vec3 vLocal; varying vec3 vScale; varying vec3 vN; varying float vT;
        void main(){ vLocal = position; vT = aTint; vN = normal;
          vScale = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position,1.0); gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `#include <fog_pars_fragment>
        uniform vec3 uWin, uNeon; uniform float uToon; varying vec3 vLocal; varying vec3 vScale; varying vec3 vN; varying float vT;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
        void main(){
          vec3 base = mix(vec3(0.05,0.04,0.09), vec3(0.12,0.08,0.2), vT);
          if (uToon > 0.5) base = mix(vec3(0.35,0.2,0.55), vec3(0.95,0.45,0.6), vT) * (abs(vN.x) > 0.5 ? 0.7 : 1.0);
          vec2 uv = abs(vN.x) > 0.5 ? vec2(vLocal.z * vScale.z, vLocal.y * vScale.y) : vec2(vLocal.x * vScale.x, vLocal.y * vScale.y);
          vec2 cell = floor(uv * vec2(1.6, 1.3)); vec2 f = fract(uv * vec2(1.6, 1.3));
          float lit = step(0.55, h(cell + vT * 31.0)) * step(0.18, f.x) * step(f.x, 0.82) * step(0.2, f.y) * step(f.y, 0.75);
          vec3 c = base + uWin * lit * (0.6 + 0.4 * h(cell*1.7)) * (abs(vN.y) > 0.5 ? 0.0 : 1.0);
          // neon crown on the tallest
          float crown = step(vScale.y * 0.5 - 0.6, vLocal.y * vScale.y) * step(18.0, vScale.y);
          c = mix(c, uNeon * 1.6, crown);
          if (uToon > 0.5) { float edge = step(0.47, max(abs(vLocal.x), abs(vLocal.z))) * step(abs(vN.y), 0.5) + step(0.48, abs(vLocal.y)) * step(abs(vN.y), 0.5); c = mix(c, vec3(0.03), clamp(edge,0.0,1.0) * 0.85); c += uWin * lit * 0.3; }
          gl_FragColor = vec4(c, 1.0);
          #include <fog_fragment>
        }`,
    });
    const mesh = new THREE.InstancedMesh(geo, material, mats.length);
    mats.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false;
    return { mesh, count: mats.length };
  }, [layer, blocks, toon, budget.scale, fill, front]);
  return (
    <group>
      <primitive object={mesh} userData={{ count }} />
      <mesh rotation-x={-Math.PI / 2} position={[0, ground === "shore" ? -1.6 : -2.01, ground === "shore" ? front - 300 + 3 : 0]}>
        <planeGeometry args={[600, 600]} />
        <meshStandardMaterial color={toon ? "#3b2a5a" : "#07060c"} roughness={toon ? 1 : 0.12} metalness={toon ? 0 : 0.7} />
      </mesh>
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * Atmosphere: GPU particles
 * ------------------------------------------------------------------ */

type Flow = { fall: number; sway: number; size: number; streak?: boolean; blink?: boolean; rise?: boolean; box: [number, number, number]; y0: number };
const FLOWS: Record<string, Flow> = {
  rain: { fall: 38, sway: 0.4, size: 1, streak: true, box: [120, 60, 120], y0: -4 },
  snow: { fall: 2.2, sway: 1.6, size: 3.2, box: [120, 50, 120], y0: -4 },
  ash: { fall: 1.4, sway: 2.2, size: 2.4, box: [120, 50, 120], y0: -4 },
  embers: { fall: -4.5, sway: 1.8, size: 3.4, blink: true, rise: true, box: [90, 40, 90], y0: -3 },
  bubbles: { fall: -3, sway: 0.8, size: 5, rise: true, box: [90, 40, 90], y0: -4 },
  leaves: { fall: 2.6, sway: 3.5, size: 5, box: [110, 40, 110], y0: -3 },
  glints: { fall: 0.5, sway: 1.2, size: 2.6, blink: true, box: [80, 34, 80], y0: -3 },
  fireflies: { fall: 0, sway: 2.4, size: 4.2, blink: true, box: [90, 10, 90], y0: -1 },
};

function Particles({ layer, budget, time, wind }: { layer: WorldLayer; budget: RenderBudget; time: { value: number }; wind: number }) {
  const flow = FLOWS[layer.kind];
  const n = Math.max(10, Math.round(num(layer, "count", 600) * budget.scale));
  const geo = useMemo(() => {
    const r = rng(layer.kind.length * 97);
    const verts = flow.streak ? 2 : 1;
    const p = new Float32Array(n * verts * 3), seed = new Float32Array(n * verts), end = new Float32Array(n * verts);
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * flow.box[0], y = r() * flow.box[1], z = (r() - 0.5) * flow.box[2] - 20, s = r();
      for (let v = 0; v < verts; v++) {
        p.set([x, y, z], (i * verts + v) * 3);
        seed[i * verts + v] = s;
        end[i * verts + v] = v;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    g.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    return g;
  }, [n, flow, layer.kind]);
  const uniforms = useMemo(
    () => ({ uTime: time, uColor: { value: col(str(layer, "color", "#ffffff")) }, uOpacity: { value: layer.opacity }, uFall: { value: flow.fall }, uSway: { value: flow.sway }, uH: { value: flow.box[1] }, uY0: { value: flow.y0 }, uSize: { value: flow.size }, uWind: { value: wind }, uBlink: { value: flow.blink ? 1 : 0 } }),
    [time, layer, flow, wind],
  );
  const vs = `attribute float aSeed, aEnd; uniform float uTime, uFall, uSway, uH, uY0, uSize, uWind, uBlink; varying float vA;
    void main(){ vec3 p = position; float t = uTime * (0.7 + aSeed * 0.6);
      p.y = uY0 + mod(p.y - t * uFall, uH);
      p.x += sin(t * 0.7 + aSeed * 40.0) * uSway + uWind * mod(t * 3.0 + aSeed * 50.0, 40.0) * 0.3;
      p.z += cos(t * 0.5 + aSeed * 23.0) * uSway * 0.6;
      p.y -= aEnd * 1.6; p.x -= aEnd * uWind * 0.5;
      vA = uBlink > 0.5 ? pow(0.5 + 0.5 * sin(uTime * 3.0 + aSeed * 60.0), 3.0) : 1.0;
      vA *= smoothstep(0.0, 4.0, p.y - uY0) * smoothstep(uH, uH - 6.0, p.y - uY0);
      vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_PointSize = uSize * (60.0 / -mvPosition.z); gl_Position = projectionMatrix * mvPosition; }`;
  const fs = flow.streak
    ? `uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ gl_FragColor = vec4(uColor, 0.55 * uOpacity * vA); }`
    : `uniform vec3 uColor; uniform float uOpacity; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, 0.05, d); gl_FragColor = vec4(uColor * (1.0 + (1.0-d*2.0)*0.6), a * uOpacity * vA); }`;
  const additive = layer.kind === "embers" || layer.kind === "fireflies" || layer.kind === "glints" || layer.kind === "bubbles";
  return flow.streak ? (
    <lineSegments geometry={geo} frustumCulled={false}>
      <shaderMaterial transparent depthWrite={false} ref={share(uniforms)} uniforms={uniforms} vertexShader={vs} fragmentShader={fs} />
    </lineSegments>
  ) : (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial transparent depthWrite={false} blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} ref={share(uniforms)} uniforms={uniforms} vertexShader={vs} fragmentShader={fs} />
    </points>
  );
}

function Fog({ layer }: { layer: WorldLayer }) {
  const scene = useThree((s) => s.scene);
  useMemo(() => {
    scene.fog = new THREE.FogExp2(str(layer, "color", "#1b0b30"), num(layer, "density", 0.015) * layer.opacity);
  }, [scene, layer]);
  return null;
}

function Aurora({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const bands = Math.round(num(layer, "bands", 4));
  return (
    <group position={[0, 18, -90]}>
      {Array.from({ length: bands }, (_, i) => (
        <mesh key={i} position={[(i - bands / 2) * 18, i * 3, -i * 14]} rotation-y={(i - bands / 2) * 0.12}>
          <planeGeometry args={[180, 46, 120, 1]} />
          <shaderMaterial
            transparent
            depthWrite={false}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            fog={false}
            ref={share({ uTime: time })}
            uniforms={{ uTime: time, uA: { value: col(str(layer, "colorA", "#4ade80")) }, uB: { value: col(str(layer, "colorB", "#a78bfa")) }, uSeed: { value: i * 1.7 }, uOpacity: { value: layer.opacity } }}
            vertexShader={`uniform float uTime, uSeed; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x * 0.04 + uTime * 0.4 + uSeed) * 10.0 + sin(p.x * 0.11 - uTime * 0.7) * 3.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`}
            fragmentShader={`uniform vec3 uA, uB; uniform float uTime, uSeed, uOpacity; varying vec2 vUv;
              void main(){
                float curtain = pow(0.5 + 0.5 * sin(vUv.x * 90.0 + sin(vUv.x * 7.0 + uTime * 0.6 + uSeed) * 6.0), 3.0);
                float rays = pow(0.5 + 0.5 * sin(vUv.x * 260.0 + uTime * 0.8 + uSeed * 3.0), 5.0);
                float fadeY = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.3, vUv.y);
                float fadeX = smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
                vec3 c = mix(uA, uB, smoothstep(0.2, 1.0, vUv.y)) * (0.7 + 0.75 * rays + 0.4 * curtain);
                c += vec3(0.9, 1.0, 0.95) * pow(curtain * rays, 2.0) * 0.6;
                gl_FragColor = vec4(c, (0.16 + curtain * 0.44 + rays * 0.2) * fadeY * fadeX * 0.62 * uOpacity); }`}
          />
        </mesh>
      ))}
    </group>
  );
}

/** Soft round cloud puff sprite: white radial gradient fading to transparent edges. */
function softTexture() {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas"); c.width = c.height = 128;
  const g = c.getContext("2d")!;
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.62)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function Clouds({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.max(4, Math.round(num(layer, "count", 20) * budget.scale));
  const ref = useRef<THREE.Group>(null);
  const items = useMemo(() => {
    const r = rng(17);
    return Array.from({ length: n }, () => ({ x: (r() - 0.5) * 220, y: 16 + r() * 22, z: -30 - r() * 140, s: 30 + r() * 50 }));
  }, [n]);
  useFrame(() => {
    if (ref.current) ref.current.position.x = ((time.value * 2) % 60) - 30;
  });
  const tex = softTexture();
  return (
    <group ref={ref}>
      {items.map((c, i) => (
        <sprite key={i} position={[c.x, c.y, c.z]} scale={[c.s, c.s * 0.55, 1]}>
          <spriteMaterial map={tex ?? undefined} color={str(layer, "color", "#5b6278")} transparent opacity={0.75 * layer.opacity} depthWrite={false} />
        </sprite>
      ))}
    </group>
  );
}

function StormSpiral({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const R = num(layer, "radius", 30);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, num(layer, "height", 16), -60]}>
      <circleGeometry args={[R * 2.2, 96]} />
      <shaderMaterial
        transparent
        depthWrite={false}
        side={THREE.DoubleSide}
        fog={false}
        ref={share({ uTime: time })}
        uniforms={{ uTime: time, uArms: { value: num(layer, "arms", 5) }, uOpacity: { value: layer.opacity } }}
        vertexShader={`varying vec2 vUv; void main(){ vUv = uv - 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
        fragmentShader={`uniform float uTime, uArms, uOpacity; varying vec2 vUv;
          float n(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
          float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(n(i), n(i+vec2(1,0)), f.x), mix(n(i+vec2(0,1)), n(i+vec2(1,1)), f.x), f.y); }
          void main(){ float r = length(vUv) * 2.0; float a = atan(vUv.y, vUv.x);
            float spiral = sin(a * uArms + log(r + 0.02) * 9.0 + uTime * 0.6);
            float cloud = vn(vec2(a * 3.0 + uTime*0.2, r * 14.0)) * 0.6 + vn(vec2(a*9.0, r*40.0 - uTime)) * 0.4;
            float arms = smoothstep(-0.2, 0.9, spiral) * cloud;
            float eye = smoothstep(0.05, 0.12, r);
            float edge = smoothstep(1.0, 0.55, r);
            vec3 c = mix(vec3(0.35,0.38,0.5), vec3(0.92,0.94,1.0), arms);
            gl_FragColor = vec4(c, (0.25 + arms * 0.75) * eye * edge * uOpacity); }`}
      />
    </mesh>
  );
}

function Lightning({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const light = useRef<THREE.PointLight>(null);
  const bolt = useRef<THREE.Line>(null);
  const scene = useThree((s) => s.scene);
  const every = num(layer, "every", 4);
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(Array.from({ length: 14 }, () => new THREE.Vector3())), []);
  useFrame(() => {
    const cycle = time.value % every;
    const on = cycle < 0.09 || (cycle > 0.16 && cycle < 0.22);
    const k = on ? 1 : 0;
    if (light.current) light.current.intensity = k * 900;
    if (bolt.current) {
      bolt.current.visible = on;
      if (on && cycle < 0.02) {
        const seed = Math.floor(time.value / every);
        const r = rng(seed + 1);
        const x0 = (r() - 0.5) * 120, z0 = -60 - r() * 60;
        const pos = geo.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < 14; i++) pos.setXYZ(i, x0 + (r() - 0.5) * 6 * i * 0.4, 40 - i * 3.2, z0);
        pos.needsUpdate = true;
        if (light.current) light.current.position.set(x0, 30, z0 + 20);
      }
    }
    scene.traverse((o) => {
      const sky = (o as THREE.Mesh).userData?.sky;
      if (sky) sky.uFlash.value = k * layer.opacity;
    });
  });
  return (
    <group>
      <pointLight ref={light} color={str(layer, "color", "#c7d2fe")} distance={260} decay={1.2} />
      <primitive object={new THREE.Line(geo, new THREE.LineBasicMaterial({ color: str(layer, "color", "#e0e7ff") }))} ref={bolt} />
    </group>
  );
}

/* ------------------------------------------------------------------ *
 * 3D objects
 * ------------------------------------------------------------------ */

function Volcano({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const H = num(layer, "height", 14), R = num(layer, "radius", 16);
  const geo = useMemo(() => {
    const g = new THREE.ConeGeometry(R, H, 120, 32, true);
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const t = (y + H / 2) / H; // 0 base .. 1 top
      const crater = t > 0.86 ? 0.86 : t;
      const ridge = fbm(a * 2.4 + 1.3, y * 0.3, 4, 2) - 0.5;
      const gully = Math.abs(Math.sin(a * 8.0 + y * 0.22 + fbm(a * 2.0, 0.0, 2, 2) * 4.0));
      const rr = Math.hypot(x, z) * (1 + ridge * 0.42 - (gully - 0.5) * 0.1) + (t > 0.86 ? R * 0.14 : 0);
      pos.setXYZ(i, Math.cos(a) * rr, (crater - 0.5) * H, Math.sin(a) * rr);
    }
    g.computeVertexNormals();
    return g;
  }, [H, R]);
  return (
    <group position={[num(layer, "x", 0), H / 2 - 2.5, num(layer, "z", -38)]}>
      <mesh geometry={geo}>
        <shaderMaterial
          fog
          uniforms={THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uLava: { value: col(str(layer, "lava", "#ff6a1a")) }, uH: { value: H }, uTime: { value: 0 } }])}
          ref={(m: THREE.ShaderMaterial | null) => { if (m) m.uniforms.uTime = time; }}
          vertexShader={`#include <fog_pars_vertex>
            varying vec3 vP; varying vec3 vN; void main(){ vP = position; vN = normal; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
            }`}
          fragmentShader={`#include <fog_pars_fragment>
            uniform vec3 uLava; uniform float uH, uTime; varying vec3 vP; varying vec3 vN;
            float hc(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float nc(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hc(i), hc(i + vec2(1.0, 0.0)), f.x), mix(hc(i + vec2(0.0, 1.0)), hc(i + vec2(1.0, 1.0)), f.x), f.y); }
            float fbc(vec2 p){ return nc(p) * 0.55 + nc(p * 2.03 + 17.3) * 0.28 + nc(p * 4.11 + 9.1) * 0.17; }
            void main(){
              float t = vP.y / uH + 0.5; float a = atan(vP.z, vP.x);
              vec3 N = normalize(vN);
              float strata = 0.5 + 0.5 * sin(vP.y * 2.6 + fbc(vec2(a * 1.3, vP.y * 0.35)) * 6.0);
              float grain = nc(vec2(a * 14.0, vP.y * 2.2)) * 0.55 + nc(vec2(a * 40.0, vP.y * 6.0)) * 0.45;
              vec3 rock = mix(vec3(0.07, 0.045, 0.04), vec3(0.31, 0.17, 0.13), strata * 0.6 + grain * 0.35 + t * 0.1);
              float ch1 = pow(max(0.0, sin(a * 6.0 + sin(vP.y * 0.45 + 1.0) * 0.9)), 22.0);
              float ch2 = pow(max(0.0, sin(a * 11.0 - vP.y * 0.5 + 2.0)), 34.0);
              float ch3 = pow(max(0.0, sin(a * 3.0 + 0.7 + sin(vP.y * 0.3) * 1.4)), 16.0) * 0.7;
              float flow = clamp((ch1 + ch2 * 0.7 + ch3) * smoothstep(0.95, 0.7, t), 0.0, 1.0);
              float pulse = 0.62 + 0.38 * sin(uTime * 2.1 - vP.y * 0.55 + a * 2.0);
              float rim = smoothstep(0.8, 0.86, t);
              float lip = smoothstep(0.82, 0.86, t) * (0.7 + 0.3 * sin(a * 9.0 + uTime * 1.5));
              float diff = max(dot(N, normalize(vec3(-0.4, 0.65, 0.65))), 0.0);
              float under = pow(max(0.0, 0.5 - N.y * 0.5), 2.0);
              vec3 c = rock * (0.34 + 0.95 * diff + under * 0.35) + uLava * (0.05 + 0.32 * under * (1.0 - t));
              c += uLava * flow * pulse * (1.5 + 1.4 * ch1) + vec3(1.0, 0.85, 0.45) * pow(flow, 3.0) * 0.8 * pulse;
              c += mix(uLava, vec3(1.0, 0.9, 0.6), 0.5) * (rim * 2.2 + lip * 1.6);
              c += vec3(0.52, 0.32, 0.24) * smoothstep(0.76, 1.0, grain) * 0.26 * (1.0 - flow);
              c *= 0.86 + 0.28 * nc(vec2(a * 70.0, vP.y * 9.0));
              gl_FragColor = vec4(c, 1.0);
              #include <fog_fragment>
              ${OUT}
            }`}
        />
      </mesh>
      <Plume y={H / 2 - 1} color={str(layer, "lava", "#ff6a1a")} time={time} />
      <pointLight position={[0, H / 2 + 2, 0]} color={str(layer, "lava", "#ff6a1a")} intensity={600} distance={90} decay={1.4} />
      <mesh position={[0, H / 2 - H * 0.12, 0]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[R * 0.2, 40]} />
        <shaderMaterial
          transparent
          uniforms={{ uTime: time, uLava: { value: col(str(layer, "lava", "#ff6a1a")) } }}
          vertexShader={`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`}
          fragmentShader={`uniform float uTime; uniform vec3 uLava; varying vec2 vUv;
            void main(){ vec2 p = vUv - 0.5; float r = length(p) * 2.0; float sw = 0.5 + 0.5 * sin(atan(p.y, p.x) * 5.0 + r * 9.0 - uTime * 2.4 + sin(r * 5.0 - uTime) * 2.0);
              vec3 c = mix(vec3(1.0, 0.88, 0.5), uLava, smoothstep(0.15, 0.8, r + sw * 0.1));
              c += vec3(1.0, 0.92, 0.7) * pow(sw, 4.0) * (1.0 - r * 0.6) * 0.95;
              gl_FragColor = vec4(c * (1.2 + 0.3 * sin(uTime * 3.0)), 1.0 - smoothstep(0.84, 1.0, r)); ${OUT} }`}
        />
      </mesh>
    </group>
  );
}

function Plume({ y, color, time }: { y: number; color: string; time: { value: number } }) {
  const geo = useMemo(() => {
    const r = rng(12);
    const p = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) p.set([r(), r(), r()], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, []);
  return (
    <points geometry={geo} position-y={y} frustumCulled={false}>
      <shaderMaterial
        transparent
        depthWrite={false}
        ref={share({ uTime: time })}
        uniforms={{ uTime: time, uC: { value: col(color) } }}
        vertexShader={`uniform float uTime; varying float vK; varying float vS; void main(){ float k = fract(position.y + uTime * 0.055); vK = k; vS = position.z;
          float a = position.x * 6.283 + k * 4.2 + uTime * 0.15;
          vec3 p = vec3(cos(a) * (0.6 + k * 9.5) * position.z + k * 11.0, k * 36.0, sin(a) * (0.6 + k * 7.5) * position.z);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (90.0 + k * 620.0) / -mvPosition.z; gl_Position = projectionMatrix * mvPosition; }`}
        fragmentShader={`uniform vec3 uC; varying float vK; varying float vS; void main(){ float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard;
          float soft = smoothstep(0.5, 0.0, d); soft *= soft;
          vec3 smoke = mix(vec3(0.06, 0.05, 0.06), vec3(0.34, 0.29, 0.28), smoothstep(0.15, 0.7, vK));
          vec3 glow = mix(uC * 1.9, vec3(1.0, 0.82, 0.48), 0.35);
          vec3 c = mix(glow, smoke, smoothstep(0.0, 0.32, vK + (vS - 0.5) * 0.2));
          c += vec3(1.0, 0.55, 0.24) * (1.0 - smoothstep(0.0, 0.2, vK)) * 0.8;
          gl_FragColor = vec4(c, soft * (1.0 - smoothstep(0.75, 1.0, vK)) * 0.34); }`}
      />
    </points>
  );
}

function Planet({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = time.value * 0.05;
  });
  const R = num(layer, "radius", 4);
  return (
    <group position={[num(layer, "x", 14), num(layer, "y", 6), num(layer, "z", -24)]} rotation-z={0.35}>
      <group ref={ref}>
        <mesh>
          <sphereGeometry args={[R, 64, 32]} />
          <shaderMaterial
            uniforms={{ uC: { value: col(str(layer, "color", "#7c3aed")) }, uRing: { value: col(str(layer, "ring", "#f5c46b")) } }}
            vertexShader={`varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`}
            fragmentShader={`uniform vec3 uC, uRing; varying vec3 vN; varying vec3 vP;
              void main(){ float bands = sin(vP.y * 3.2 + sin(vP.x*1.3)*0.8) * 0.5 + 0.5; vec3 c = mix(uC * 0.6, uC * 1.3 + uRing*0.15, bands);
                float light = max(0.08, dot(vN, normalize(vec3(-0.6, 0.4, 0.7)))); float rimL = pow(1.0 - max(0.0, vN.z), 3.0);
                gl_FragColor = vec4(c * light + uRing * rimL * 0.6, 1.0); }`}
          />
        </mesh>
      </group>
      <mesh rotation-x={Math.PI / 2.3}>
        <ringGeometry args={[R * 1.35, R * 2.1, 96]} />
        <meshBasicMaterial color={str(layer, "ring", "#f5c46b")} transparent opacity={0.55} side={THREE.DoubleSide} />
      </mesh>
    </group>
  );
}

const ZODIAC = ["♈", "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐", "♑", "♒", "♓"];
function glyphTexture(glyph: string, color: string) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = 18;
  g.font = "84px 'Segoe UI Symbol', 'Noto Sans Symbols', 'DejaVu Sans', serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(`${glyph}︎`, 64, 68);
  return new THREE.CanvasTexture(c);
}

function ZodiacRing({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const ref = useRef<THREE.Group>(null);
  const R = num(layer, "radius", 11), color = str(layer, "color", "#f5c46b");
  const textures = useMemo(() => ZODIAC.map((g) => glyphTexture(g, color)), [color]);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = time.value * 0.08;
  });
  return (
    <group position={[0, 7, -18]} rotation-x={0.32}>
      <group ref={ref}>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[R, 0.08, 8, 160]} />
          <meshBasicMaterial color={color} />
        </mesh>
        <mesh rotation-x={Math.PI / 2}>
          <torusGeometry args={[R * 0.82, 0.04, 8, 160]} />
          <meshBasicMaterial color={color} transparent opacity={0.6} />
        </mesh>
        {ZODIAC.map((_, i) => {
          const a = (i / 12) * Math.PI * 2;
          return (
            <group key={i}>
              <sprite position={[Math.cos(a) * R * 0.91, 0, Math.sin(a) * R * 0.91]} scale={[1.7, 1.7, 1]}>
                <spriteMaterial map={textures[i]} transparent depthWrite={false} />
              </sprite>
              <mesh position={[Math.cos(a + Math.PI / 12) * R * 0.91, 0, Math.sin(a + Math.PI / 12) * R * 0.91]} rotation-y={-a - Math.PI / 12}>
                <boxGeometry args={[0.04, 0.04, R * 0.18]} />
                <meshBasicMaterial color={color} />
              </mesh>
            </group>
          );
        })}
      </group>
    </group>
  );
}

function Coral({ layer, budget }: { layer: WorldLayer; budget: RenderBudget }) {
  const n = Math.max(6, Math.round(num(layer, "count", 30) * budget.scale));
  const mesh = useMemo(() => {
    const r = rng(23);
    const mats: THREE.Matrix4[] = [];
    const cols: number[] = [];
    const a = col(str(layer, "color", "#f472b6")), b = col(str(layer, "glow", "#2dd4bf")), c = new THREE.Color();
    const branch = (p: THREE.Vector3, dir: THREE.Vector3, len: number, depth: number, tint: THREE.Color) => {
      const end = p.clone().addScaledVector(dir, len);
      const mid = p.clone().add(end).multiplyScalar(0.5);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
      mats.push(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(0.22 * (depth + 1) * 0.55, len, 0.22 * (depth + 1) * 0.55)));
      cols.push(tint.r, tint.g, tint.b);
      if (depth <= 0) {
        mats.push(new THREE.Matrix4().compose(end, new THREE.Quaternion(), new THREE.Vector3(0.5, 0.5, 0.5)));
        cols.push(b.r, b.g, b.b);
        return;
      }
      for (let k = 0; k < 2 + Math.floor(r() * 2); k++) {
        const d = dir.clone().add(new THREE.Vector3((r() - 0.5) * 1.3, 0.4 + r() * 0.4, (r() - 0.5) * 1.3)).normalize();
        branch(end, d, len * (0.65 + r() * 0.2), depth - 1, tint);
      }
    };
    for (let i = 0; i < n; i++) {
      const x = (r() - 0.5) * 90, z = -10 - r() * 70;
      c.copy(a).lerp(b, r() * 0.6).offsetHSL((r() - 0.5) * 0.12, 0, 0);
      branch(new THREE.Vector3(x, fbm(x * 0.04, z * 0.04, 4, 3) * 3 - 3, z), new THREE.Vector3(0, 1, 0), 1.6 + r() * 1.6, 3, c.clone());
    }
    const geo = new THREE.CylinderGeometry(0.5, 0.7, 1, 7);
    const material = new THREE.ShaderMaterial({
      uniforms: { uGlow: { value: col(str(layer, "glow", "#2dd4bf")) }, uTip: { value: col(str(layer, "color", "#f472b6")) } },
      vertexShader: `varying vec3 vN; varying vec3 vW; varying float vUp; varying vec3 vC;
        void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = wp.xyz; vUp = position.y + 0.5;
          vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          #ifdef USE_INSTANCING_COLOR
            vC = instanceColor;
          #else
            vC = vec3(0.8, 0.35, 0.55);
          #endif
          gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform vec3 uGlow, uTip; varying vec3 vN; varying vec3 vW; varying float vUp; varying vec3 vC;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){
          vec3 N = normalize(vN);
          float diff = max(dot(N, normalize(vec3(-0.35, 0.7, 0.6))), 0.0);
          float fill = max(dot(N, normalize(vec3(0.5, 0.15, 0.85))), 0.0);
          float pores = h(floor(vW.xz * 7.0 + vW.y * 3.0)) * 0.28 + 0.72;
          vec3 base = vC * (0.3 + 0.9 * diff + fill * 0.16) * pores;
          float tip = smoothstep(0.5, 1.0, vUp);
          vec3 c = base + uGlow * tip * (0.35 + 0.3 * sin(vUp * 9.0 + vW.y * 5.0));
          vec3 V = normalize(cameraPosition - vW);
          c += mix(uTip, vec3(1.0), 0.45) * pow(1.0 - max(dot(N, V), 0.0), 2.6) * 0.35;
          c *= 0.72 + 0.4 * smoothstep(-6.0, 5.0, vW.y);
          gl_FragColor = vec4(c, 1.0); ${OUT}
        }`,
    });
    const m = new THREE.InstancedMesh(geo, material, mats.length);
    mats.forEach((x, i) => m.setMatrixAt(i, x));
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cols), 3);
    m.frustumCulled = false;
    return m;
  }, [layer, n]);
  return <primitive object={mesh} />;
}

function Jellyfish({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.max(2, Math.round(num(layer, "count", 8) * budget.scale));
  const items = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: n }, () => ({ x: (r() - 0.5) * 60, y: 4 + r() * 14, z: -15 - r() * 50, s: 0.8 + r() * 1.4, p: r() * 6 }));
  }, [n]);
  const group = useRef<THREE.Group>(null);
  useFrame(() => {
    group.current?.children.forEach((c, i) => {
      const it = items[i];
      c.position.y = it.y + Math.sin(time.value * 0.8 + it.p) * 1.6;
      c.scale.set(it.s * (1 + Math.sin(time.value * 2 + it.p) * 0.08), it.s, it.s * (1 + Math.sin(time.value * 2 + it.p) * 0.08));
    });
  });
  const color = str(layer, "color", "#a5f3fc");
  const mats = useMemo(() => {
    const c = col(color);
    const bell = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uC: { value: c } },
      vertexShader: `varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vP = position; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform vec3 uC; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.1);
          float ribs = 0.72 + 0.28 * sin(vP.x * 11.0 + vP.z * 11.0 + vP.y * 4.0);
          float topGlow = smoothstep(0.7, 1.2, vP.y);
          vec3 c = uC * (0.32 + 1.35 * f) * ribs + vec3(0.92, 1.0, 1.0) * topGlow * 0.55;
          gl_FragColor = vec4(c, (0.1 + 0.78 * f) * ribs * (0.65 + 0.35 * topGlow)); ${OUT} }`,
    });
    const tent = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: c }, uTime: time },
      vertexShader: `uniform float uTime; varying float vY; void main(){ vY = clamp(position.y / 1.6 + 0.5, 0.0, 1.0);
        vec3 p = position; float k = 1.0 - vY; p.x += sin(uTime * 1.7 + p.y * 2.2 + position.z) * 0.16 * k; p.z += cos(uTime * 1.3 + p.y * 1.8) * 0.12 * k;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform vec3 uC; varying float vY; void main(){ vec3 c = mix(uC * 1.5, vec3(0.9, 1.0, 1.0), vY * 0.6); gl_FragColor = vec4(c, 0.18 + 0.42 * vY); ${OUT} }`,
    });
    return { bell, tent };
  }, [color, time]);
  useEffect(() => () => { mats.bell.dispose(); mats.tent.dispose(); }, [mats]);
  return (
    <group ref={group}>
      {items.map((it, i) => (
        <group key={i} position={[it.x, it.y, it.z]}>
          <mesh material={mats.bell}>
            <sphereGeometry args={[1.25, 26, 14, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          {Array.from({ length: 6 }, (_, k) => (
            <mesh key={k} material={mats.tent} position={[Math.cos(k) * 0.6, -1.6, Math.sin(k) * 0.6]}>
              <cylinderGeometry args={[0.035, 0.01, 3.4, 4]} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

function Trees({ layer, budget, terrain, time }: { layer: WorldLayer; budget: RenderBudget; terrain: WorldLayer | undefined; time: { value: number } }) {
  const n = Math.max(20, Math.round(num(layer, "count", 220) * Math.max(0.5, budget.scale) * 1.08));
  const season = str(layer, "season", "summer");
  const meshes = useMemo(() => {
    const r = rng(77);
    const height = terrain ? num(terrain, "height", 8) : 0;
    const base = col(str(layer, "color", "#2e6b3a"));
    const per = season === "winter" ? 1 : 3;
    const mats: THREE.Matrix4[] = [], tmat: THREE.Matrix4[] = [], cols: THREE.Color[] = [];
    const c = new THREE.Color(), e = new THREE.Euler(), zero = new THREE.Quaternion();
    for (let i = 0; i < n * 4 && tmat.length < n; i++) {
      const x = (r() - 0.5) * 150, z = 10 - r() * 130;
      if (Math.abs(x - riverX(z)) < 6) continue;
      if (Math.abs(x) < 12 && z > -10) continue; // keep the foreground open
      const y = terrain ? terrainHeight(x, z, height) : -2;
      const s = 1 + r() * 1.35;
      tmat.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y + 0.65 * s, z), zero, new THREE.Vector3(s * 0.95, s * 1.55, s * 0.95)));
      for (let k = 0; k < per; k++) {
        const oa = k * 2.094 + r() * 0.9, orad = k === 0 ? 0 : 0.66 * s;
        const sc = k === 0 ? 1.34 * s : 0.88 * s;
        e.set(r() * 0.5, r() * 6.28, r() * 0.5);
        mats.push(new THREE.Matrix4().compose(new THREE.Vector3(x + Math.cos(oa) * orad, y + (k === 0 ? 2.2 : 1.62) * s, z + Math.sin(oa) * orad), new THREE.Quaternion().setFromEuler(e),
          new THREE.Vector3(sc * (season === "winter" ? 0.9 : 1.06), sc * (season === "winter" ? 1.35 : 0.86), sc * (season === "winter" ? 0.9 : 1.06))));
        c.copy(base).offsetHSL((r() - 0.5) * 0.07, (r() - 0.5) * 0.22, (r() - 0.5) * 0.2 + (k === 0 ? 0.04 : 0));
        if (season === "winter" && r() > 0.4) c.lerp(new THREE.Color("#ffffff"), 0.35);
        cols.push(c.clone());
      }
    }
    const crownGeo = season === "winter" ? new THREE.ConeGeometry(1, 2.6, 8) : new THREE.IcosahedronGeometry(1, 1);
    const crownMat = new THREE.ShaderMaterial({
      uniforms: { uTime: time, uWarm: { value: col(str(layer, "warm", "#ffe6a8")) } },
      vertexShader: `uniform float uTime; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vO;
        void main(){ vec3 o = instanceMatrix[3].xyz; vec3 wp = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          float sw = sin(uTime * 0.9 + o.x * 0.25 + o.z * 0.2) * 0.13 + sin(uTime * 1.7 + o.z * 0.5) * 0.05;
          wp.x += sw * smoothstep(-1.0, 1.0, position.y); wp.z += sw * 0.6;
          vW = wp; vO = o; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          #ifdef USE_INSTANCING_COLOR
            vC = instanceColor;
          #else
            vC = vec3(0.2, 0.42, 0.2);
          #endif
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0); }`,
      fragmentShader: `uniform vec3 uWarm; varying vec3 vW; varying vec3 vN; varying vec3 vC; varying vec3 vO;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1.0, 0.0)), f.x), mix(h(i + vec2(0.0, 1.0)), h(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){
          vec3 N = normalize(vN);
          vec3 q = vW * 1.45;
          float clump = n(q.xz * 1.3 + q.y) * 0.5 + n(q.xy * 2.7 + 4.0) * 0.3 + n(q.zy * 5.1 + 9.0) * 0.2;
          vec3 leaf = vC * (0.34 + 0.98 * clump);
          float diff = max(dot(N, normalize(vec3(-0.45, 0.72, 0.5))), 0.0);
          float fill = max(dot(N, normalize(vec3(0.5, 0.2, 0.85))), 0.0);
          vec3 c = leaf * (0.28 + 0.95 * diff) + leaf * vec3(0.4, 0.62, 0.85) * fill * 0.3;
          float top = smoothstep(0.1, 0.85, N.y * 0.5 + 0.5 + (clump - 0.5) * 0.35);
          c = mix(c, c * 1.35 + uWarm * 0.24, top * 0.55);
          c *= 0.62 + 0.42 * smoothstep(-18.0, 9.0, vO.y) + 0.22;
          vec3 V = normalize(cameraPosition - vW);
          c += uWarm * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.26;
          c += uWarm * step(0.86, clump) * 0.18 * diff;
          gl_FragColor = vec4(c, 1.0); ${OUT}
        }`,
    });
    const trunkMat = new THREE.ShaderMaterial({
      vertexShader: `varying vec3 vW; varying vec3 vN; varying vec3 vL; void main(){ vec4 wp = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal); vL = position; gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `varying vec3 vW; varying vec3 vN; varying vec3 vL;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ float bark = sin(vL.y * 26.0 + h(floor(vec2(atan(vL.z, vL.x) * 3.0, vL.y * 9.0))) * 6.0) * 0.5 + 0.5;
          vec3 N = normalize(vN); float diff = max(dot(N, normalize(vec3(-0.45, 0.6, 0.65))), 0.0);
          vec3 c = mix(vec3(0.08, 0.05, 0.035), vec3(0.36, 0.24, 0.15), bark * 0.6 + 0.2) * (0.4 + 0.9 * diff);
          vec3 V = normalize(cameraPosition - vW);
          c += vec3(0.92, 0.72, 0.45) * pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.28;
          gl_FragColor = vec4(c, 1.0); ${OUT} }`,
    });
    const crowns = new THREE.InstancedMesh(crownGeo, crownMat, mats.length);
    mats.forEach((m, i) => { crowns.setMatrixAt(i, m); crowns.setColorAt(i, cols[i]); });
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.2, 1, 6), trunkMat, tmat.length);
    tmat.forEach((m, i) => trunks.setMatrixAt(i, m));
    crowns.frustumCulled = trunks.frustumCulled = false;
    return { crowns, trunks };
  }, [layer, n, season, terrain, time]);
  return (
    <group>
      <primitive object={meshes.crowns} />
      <primitive object={meshes.trunks} />
    </group>
  );
}

function Crystals({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.max(1, Math.round(num(layer, "count", 5) * Math.max(0.6, budget.scale)));
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    ref.current?.children.forEach((c, i) => {
      c.rotation.y = time.value * (0.2 + i * 0.05);
      c.position.y = 3 + Math.sin(time.value + i) * 0.8 + (i % 2) * 4;
    });
  });
  const color = str(layer, "color", "#c084fc");
  return (
    <group ref={ref}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return (
          <group key={i} position={[Math.cos(a) * 16, 3, -20 + Math.sin(a) * 10]}>
            <mesh scale={[1.4, 3, 1.4]}>
              <octahedronGeometry args={[1, 0]} />
              <meshStandardMaterial color={color} emissive={color} emissiveIntensity={0.5} metalness={0.6} roughness={0.15} transparent opacity={0.85} />
            </mesh>
            <mesh scale={[1.45, 3.05, 1.45]}>
              <octahedronGeometry args={[1, 0]} />
              <meshBasicMaterial color="#ffffff" wireframe transparent opacity={0.5} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}

function NeuralSphere({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const R = num(layer, "radius", 6), nodes = Math.max(40, Math.round(num(layer, "nodes", 220) * budget.scale));
  const { points, lines } = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < nodes; i++) {
      const y = 1 - (i / (nodes - 1)) * 2, rad = Math.sqrt(1 - y * y), th = golden * i;
      pts.push(new THREE.Vector3(Math.cos(th) * rad * R, y * R, Math.sin(th) * rad * R));
    }
    const seg: number[] = [];
    pts.forEach((p, i) => {
      const near = pts.map((q, j) => [p.distanceToSquared(q), j] as const).filter(([, j]) => j > i).sort((a, b) => a[0] - b[0]).slice(0, 2);
      near.forEach(([, j]) => seg.push(p.x, p.y, p.z, pts[j].x, pts[j].y, pts[j].z));
    });
    const lg = new THREE.BufferGeometry();
    lg.setAttribute("position", new THREE.BufferAttribute(new Float32Array(seg), 3));
    const pg = new THREE.BufferGeometry().setFromPoints(pts);
    return { points: pg, lines: lg };
  }, [R, nodes]);
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = time.value * 0.15;
  });
  const color = str(layer, "color", "#a78bfa");
  return (
    <group ref={ref} position={[num(layer, "x", 0), num(layer, "y", 6), num(layer, "z", -20)]}>
      <lineSegments geometry={lines}>
        <lineBasicMaterial color={color} transparent opacity={0.45} blending={THREE.AdditiveBlending} />
      </lineSegments>
      <points geometry={points}>
        <pointsMaterial color={color} size={0.35} transparent opacity={0.95} blending={THREE.AdditiveBlending} />
      </points>
      <mesh>
        <sphereGeometry args={[R * 0.3, 24, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}

function Pyramid({ layer }: { layer: WorldLayer }) {
  const S = num(layer, "size", 12), steps = 6, color = str(layer, "color", "#d7b072");
  return (
    <group position={[num(layer, "x", 8), -2, num(layer, "z", -40)]}>
      {Array.from({ length: steps }, (_, i) => {
        const w = S * 2 * (1 - i / steps);
        const h = (S * 0.9) / steps;
        return (
          <mesh key={i} position={[0, h * i + h / 2, 0]}>
            <boxGeometry args={[w, h, w]} />
            <meshStandardMaterial color={color} roughness={0.9} />
          </mesh>
        );
      })}
    </group>
  );
}

function WavePacket({ layer, time }: { layer: WorldLayer; time: { value: number } }) {
  const S = num(layer, "size", 30);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -1, -16]}>
      <planeGeometry args={[S, S, 180, 180]} />
      <shaderMaterial
        transparent
        side={THREE.DoubleSide}
        ref={share({ uTime: time })}
        uniforms={{ uTime: time, uColor: { value: col(str(layer, "color", "#38bdf8")) } }}
        vertexShader={`uniform float uTime; varying float vH; varying vec2 vP;
          void main(){ vec3 p = position; vP = p.xy; vec2 s1 = vec2(-3.0, 15.0), s2 = vec2(3.0, 15.0);
            float k = 1.6; float r1 = length(p.xy - s1), r2 = length(p.xy - s2);
            float h = (cos(k*r1 - uTime*2.0) + cos(k*r2 - uTime*2.0)) * 0.5 * smoothstep(15.0, 0.0, p.y + 0.0) ;
            h *= exp(-length(p.xy) * 0.03); p.z = h * 2.2; vH = h; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`}
        fragmentShader={`uniform vec3 uColor; varying float vH; varying vec2 vP;
          void main(){ float grid = step(0.94, fract(vP.x*0.8)) + step(0.94, fract(vP.y*0.8)); vec3 c = uColor * (0.35 + vH*0.9) + vec3(1.0)*grid*0.12;
            gl_FragColor = vec4(c, 0.55 + abs(vH)*0.4); }`}
      />
    </mesh>
  );
}

function Traffic({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.max(10, Math.round(num(layer, "count", 80) * budget.scale));
  const geo = useMemo(() => {
    const r = rng(5);
    const p = new Float32Array(n * 3), s = new Float32Array(n), dir = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const lane = r() > 0.5;
      p.set(lane ? [(r() - 0.5) * 1.6 + 0, -1.6, 0] : [0, -1.6, -8 - 6.2 * 4 * Math.floor(r() * 4)], i * 3);
      s[i] = r();
      dir[i] = lane ? 0 : 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    g.setAttribute("aSeed", new THREE.BufferAttribute(s, 1));
    g.setAttribute("aDir", new THREE.BufferAttribute(dir, 1));
    return g;
  }, [n]);
  return (
    <points geometry={geo} frustumCulled={false}>
      <shaderMaterial
        transparent
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        ref={share({ uTime: time })}
        uniforms={{ uTime: time, uHead: { value: col(str(layer, "head", "#fef3c7")) }, uTail: { value: col(str(layer, "tail", "#f43f5e")) } }}
        vertexShader={`attribute float aSeed, aDir; uniform float uTime; varying float vSide; varying float vDir;
          void main(){ vec3 p = position; float t = mod(uTime * (6.0 + aSeed * 6.0) + aSeed * 300.0, 240.0) - 200.0; vSide = step(0.5, fract(aSeed * 7.0)); vDir = aDir;
            if (aDir < 0.5) { p.z = vSide > 0.5 ? t : -t - 160.0; p.x += vSide > 0.5 ? 0.9 : -0.9; } else { p.x = vSide > 0.5 ? t + 80.0 : -t - 80.0; }
            vec4 mvPosition = modelViewMatrix * vec4(p, 1.0); gl_PointSize = (240.0 + 90.0 * aSeed) / -mvPosition.z; gl_Position = projectionMatrix * mvPosition; }`}
        fragmentShader={`uniform vec3 uHead, uTail; varying float vSide; varying float vDir;
          void main(){ vec2 q = gl_PointCoord - 0.5; if (vDir < 0.5) q = vec2(q.x * 2.1, q.y * 0.65); else q = vec2(q.x * 0.6, q.y * 2.1);
            float d = length(q); if (d > 0.5) discard;
            float glow = pow(smoothstep(0.5, 0.0, d), 2.0); float core = smoothstep(0.18, 0.0, d);
            vec3 c = mix(uTail, uHead, vSide) * (0.8 + 1.3 * glow) + vec3(1.0) * core * 0.7;
            gl_FragColor = vec4(c, clamp(glow * 0.85 + core, 0.0, 1.0)); }`}
      />
    </points>
  );
}

function Prisms({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.max(2, Math.round(num(layer, "count", 6) * Math.max(0.6, budget.scale)));
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    ref.current?.children.forEach((c, i) => {
      c.rotation.set(time.value * 0.2 + i, time.value * 0.3 + i * 2, 0);
    });
  });
  return (
    <group ref={ref}>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2;
        return (
          <mesh key={i} position={[Math.cos(a) * (10 + (i % 3) * 5), 3 + (i % 3) * 3, -22 + Math.sin(a) * 8]} scale={1.6 + (i % 3) * 0.6}>
            <cylinderGeometry args={[1.4, 1.4, 3.6, 3]} />
            <shaderMaterial
              transparent
              ref={share({ uTime: time })}
              uniforms={{ uTime: time }}
              vertexShader={`varying vec3 vN; varying vec3 vV; void main(){ vec4 mvPosition = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mvPosition.xyz); gl_Position = projectionMatrix * mvPosition; }`}
              fragmentShader={`uniform float uTime; varying vec3 vN; varying vec3 vV;
                void main(){ float f = 1.0 - abs(dot(vN, vV)); vec3 rainbow = 0.5 + 0.5*cos(6.2831*(f*1.4 + uTime*0.05 + vec3(0.0,0.33,0.67)));
                  gl_FragColor = vec4(rainbow * (0.35 + f*1.3), 0.35 + f*0.6); }`}
            />
          </mesh>
        );
      })}
    </group>
  );
}

function Tornado({ layer, budget, time }: { layer: WorldLayer; budget: RenderBudget; time: { value: number } }) {
  const n = Math.max(300, Math.round(2400 * budget.scale));
  const geo = useMemo(() => {
    const r = rng(8);
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) p.set([r(), r(), r()], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(p, 3));
    return g;
  }, [n]);
  return (
    <points geometry={geo} position={[num(layer, "x", -18), -2, num(layer, "z", -50)]} frustumCulled={false}>
      <shaderMaterial
        transparent
        depthWrite={false}
        ref={share({ uTime: time })}
        uniforms={{ uTime: time }}
        vertexShader={`uniform float uTime; void main(){ float h = position.y; float rad = 0.6 + h*h*9.0 + position.z*1.2; float a = position.x*6.283 + uTime*(3.0 - h*1.5);
          vec3 p = vec3(cos(a)*rad, h*34.0, sin(a)*rad); vec4 mvPosition = modelViewMatrix * vec4(p,1.0); gl_PointSize = 120.0 / -mvPosition.z; gl_Position = projectionMatrix * mvPosition; }`}
        fragmentShader={`void main(){ float d = length(gl_PointCoord-0.5); gl_FragColor = vec4(vec3(0.55,0.55,0.62), smoothstep(0.5,0.0,d)*0.35); }`}
      />
    </points>
  );
}

/* ------------------------------------------------------------------ *
 * The scene
 * ------------------------------------------------------------------ */

export function WorldScene({ world, budget }: { world: WorldConfig; budget: RenderBudget }) {
  const time = useClock(budget.motion);
  const scene = useThree((s) => s.scene);
  const motionLayer = layersOf(world, "motion")[0];
  const wind = motionLayer ? num(motionLayer, "wind", 0.5) : 0.5;
  const found = layersOf(world, "foundation");
  const atmo = layersOf(world, "atmosphere");
  const objs = layersOf(world, "objects3d");
  const terrain = found.find((l) => l.kind === "terrain");
  if (!atmo.some((l) => l.kind === "fog")) scene.fog = null;
  const sunny = found.find((l) => l.kind === "sky");
  return (
    <>
      <ambientLight intensity={0.55} color={world.palette.sky[2]} />
      <hemisphereLight args={[world.palette.sky[2], "#0a0a12", 0.7]} />
      <directionalLight position={[-30, 40, 20]} intensity={sunny && num(sunny, "sun", 0) ? 1.6 : 0.8} color={world.palette.glow} />
      {found.map((l) => {
        const k = `${l.id}`;
        switch (l.kind) {
          case "sky":
            return <Sky key={k} world={world} layer={l} time={time} />;
          case "stars":
            return <Stars key={k} layer={l} budget={budget} time={time} />;
          case "ocean":
            return <Ocean key={k} layer={l} time={time} />;
          case "terrain":
            return <Terrain key={k} layer={l} time={time} />;
          case "seabed":
            return <Terrain key={k} layer={l} seabed time={time} />;
          case "lava-field":
            return <LavaField key={k} layer={l} time={time} />;
          case "city":
            return <City key={k} layer={l} budget={budget} />;
          case "relief":
            return <Relief key={k} layer={l} scale={budget.scale} time={time} />;
          default:
            return null;
        }
      })}
      {objs.map((l) => {
        const k = l.id;
        const t = l.transform;
        const node = (() => {
          switch (l.kind) {
            case "volcano":
              return <Volcano layer={l} time={time} />;
            case "planet":
              return <Planet layer={l} time={time} />;
            case "zodiac-ring":
              return <ZodiacRing layer={l} time={time} />;
            case "coral":
              return <Coral layer={l} budget={budget} />;
            case "jellyfish":
              return <Jellyfish layer={l} budget={budget} time={time} />;
            case "trees":
              return <Trees layer={l} budget={budget} terrain={terrain} time={time} />;
            case "crystal":
              return <Crystals layer={l} budget={budget} time={time} />;
            case "neural-sphere":
              return <NeuralSphere layer={l} budget={budget} time={time} />;
            case "pyramid":
              return <Pyramid layer={l} />;
            case "wave-packet":
              return <WavePacket layer={l} time={time} />;
            case "traffic":
              return <Traffic layer={l} budget={budget} time={time} />;
            case "prism":
              return <Prisms layer={l} budget={budget} time={time} />;
            case "tornado":
              return <Tornado layer={l} budget={budget} time={time} />;
            case "form-galaxy":
              return <FormGalaxy layer={l} scale={budget.scale} time={time} />;
            case "kelp":
              return <Kelp layer={l} scale={budget.scale} time={time} />;
            case "branches":
              return <Branches layer={l} scale={budget.scale} time={time} />;
            case "flora":
              return <Flora layer={l} scale={budget.scale} time={time} />;
            case "crystal-cluster":
              return <CrystalCluster layer={l} scale={budget.scale} time={time} sky={world.palette.sky} />;
            case "circuit-net":
              return <CircuitNet layer={l} scale={budget.scale} time={time} />;
            case "sketch-forms":
              return <SketchForms layer={l} scale={budget.scale} time={time} />;
            case "basalt":
              return <Basalt layer={l} scale={budget.scale} time={time} />;
            case "code-columns":
              return <CodeColumns layer={l} scale={budget.scale} time={time} />;
            case "graffiti-wall":
              return <GraffitiWall layer={l} scale={budget.scale} time={time} />;
            case "peacock-fan":
              return <PeacockFan layer={l} scale={budget.scale} time={time} />;
            case "plume-eyes":
              return <PlumeEyes layer={l} scale={budget.scale} time={time} />;
            case "plume-drift":
              return <PlumeDrift layer={l} scale={budget.scale} time={time} />;
            case "liquid-chrome":
              return <LiquidChrome layer={l} scale={budget.scale} time={time} />;
            case "chrome-drops":
              return <ChromeDrops layer={l} scale={budget.scale} time={time} />;
            case "suburban-street":
              return <SuburbanStreet layer={l} scale={budget.scale} time={time} />;
            case "dusk-clouds":
              return <DuskClouds layer={l} scale={budget.scale} time={time} />;
            case "toon-characters":
              return <BoondocksCharacters layer={l} scale={budget.scale} time={time} />;
            case "toon-title":
              return <BoondocksTitle layer={l} scale={budget.scale} time={time} />;
            case "mirror-corridor":
              return <MirrorCorridor layer={l} scale={budget.scale} time={time} />;
            case "mirror-shards":
              return <MirrorShards layer={l} scale={budget.scale} time={time} />;
            case "code-lines":
              return <CodeLines layer={l} scale={budget.scale} time={time} />;
            case "depth-3d":
              return <Depth3D layer={l} scale={budget.scale} time={time} />;
            case "parallax-far":
              return <ParallaxFar layer={l} scale={budget.scale} time={time} />;
            case "parallax-mid":
              return <ParallaxMid layer={l} scale={budget.scale} time={time} />;
            case "parallax-fg":
              return <ParallaxFg layer={l} scale={budget.scale} time={time} />;
            default:
              return null;
          }
        })();
        return (
          <group key={k} position={[t.x, t.y, t.z]} scale={t.scale} rotation-y={(t.rotation * Math.PI) / 180} userData={{ layer: l.id }}>
            {node}
          </group>
        );
      })}
      {atmo.map((l) => {
        const k = l.id;
        if (FLOWS[l.kind]) return <Particles key={k} layer={l} budget={budget} time={time} wind={wind} />;
        switch (l.kind) {
          case "fog":
            return <Fog key={k} layer={l} />;
          case "aurora":
            return <Aurora key={k} layer={l} time={time} />;
          case "clouds":
            return <Clouds key={k} layer={l} budget={budget} time={time} />;
          case "storm-spiral":
            return <StormSpiral key={k} layer={l} time={time} />;
          case "lightning":
            return <Lightning key={k} layer={l} time={time} />;
          case "aerosol":
            return <Aerosol key={k} layer={l} scale={budget.scale} time={time} />;
          case "motes":
            return <MirrorMotes key={k} layer={l} scale={budget.scale} time={time} />;
          case "petals":
            return <Petals key={k} layer={l} scale={budget.scale} time={time} />;
          case "haze-bands":
            return <HazeBands key={k} layer={l} scale={budget.scale} time={time} />;
          case "light-shafts":
            return <LightShafts key={k} layer={l} scale={budget.scale} time={time} />;
          default:
            return null;
        }
      })}
    </>
  );
}
