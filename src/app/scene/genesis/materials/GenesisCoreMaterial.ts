import {
  Color,
  Data3DTexture,
  DataTexture,
  LinearFilter,
  RedFormat,
  RepeatWrapping,
  FrontSide,
  NormalBlending,
  RGBAFormat,
  ShaderMaterial,
  Vector3,
  Vector4,
} from "three";

/**
 * Value noise as a lookup.
 *
 * The living surface evaluates noise at up to ~30 points per pixel, and each
 * evaluation hashed eight lattice corners with sin(). Measured with software
 * rendering at 390×844: this one shader took 176 of the 216 ms of a frame. The
 * same lattice now lives in one 32³ texture; the GPU's own trilinear filter
 * does the eight-corner blend in a single fetch, and the look is unchanged.
 */
const NOISE_SIDE = 32;
let noiseTexture: Data3DTexture | null = null;
function sharedNoise(): Data3DTexture {
  if (noiseTexture) return noiseTexture;
  const data = new Uint8Array(NOISE_SIDE ** 3);
  let seed = 0x2f6e2b1;
  for (let i = 0; i < data.length; i += 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    data[i] = seed >>> 24;
  }
  const t = new Data3DTexture(data, NOISE_SIDE, NOISE_SIDE, NOISE_SIDE);
  t.format = RedFormat;
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  noiseTexture = t;
  return t;
}


/**
 * ==========================================================
 * LÉLUVERSE
 * GENESIS CORE MATERIAL — ONE MORPHING CORE
 *
 * The single surface of the ONE Core. Every engine state the
 * simulation owns (ocean, plasma, electric, crystal, halo,
 * bio) is expressed on THIS surface, weighted by the EngineBus
 * channels, so the Core morphs through its states instead of
 * wearing separate shells around it.
 *
 * Each engine is a VISIBLE INTERNAL SYSTEM of the one body:
 *   - ocean    → deep fluid gradients, flowing currents, caustics
 *   - plasma   → hot luminous cells that boil and travel
 *   - electric → bright filaments that cross the surface
 *   - bio      → cellular membranes + organic veins
 *   - crystal/halo → faceted mantle + fresnel rim accents
 *
 * The vertex displacement is deliberately SMOOTH — a living
 * undulation with subtle secondary morphology — so evolution is
 * carried by color, gradients and internal movement, not by
 * spike deformation.
 * ==========================================================
 */

export {
  CORE_STATE_PALETTE,
  blendCoreStateColorInto,
  deriveCoreStateWeights,
  type CoreStateInputs,
  type CoreStateWeights,
} from "./coreStateColor";

/**
 * The core's single material surface. Keep all visual inputs here so the
 * renderer can feed one living surface instead of stacking opaque shells.
 */
export default class GenesisCoreMaterial extends ShaderMaterial {
  constructor() {
    super({
      transparent: true,
      depthTest: true,
      depthWrite: false,
      side: FrontSide,
      blending: NormalBlending,
      toneMapped: false,
      defines: {},
      uniforms: {
        uTime: { value: 0 },
        uActivity: { value: 0 },
        uEvolution: { value: 0 },
        uMutation: { value: 0 },
        uAwareness: { value: 0 },
        uGrowth: { value: 0 },
        uFormChange: { value: 0 },
        uInstability: { value: 0 },
        uPlasma: { value: 0.35 },
        uOceanBlend: { value: 0.25 },
        uOceanFlow: { value: 0.5 },
        uOceanDepth: { value: 0.5 },
        uOceanFoam: { value: 0.2 },
        uOceanCurrent: { value: 0.5 },
        uColorShift: { value: 0 },
        uCoreColor: { value: new Color("#009CFF") },
        uGlowColor: { value: new Color("#4BD9FF") },
        // Engine-state channels — the same EngineBus weights drive the
        // surface, the particles, the arcs and the rings.
        uStateOcean: { value: 0 },
        uStatePlasma: { value: 1 },
        uStateElectric: { value: 0 },
        uStateCrystal: { value: 0 },
        uStateHalo: { value: 1 },
        uStateBio: { value: 0 },
        // ONE body, three looks: 0 = the LÉLU core, 1 = the Earth, in between = merged.
        // The Earth maps are NASA satellite products (render/earthTextures.ts).
        uEarthMix: { value: 0 },
        uEarthMap: { value: new DataTexture(new Uint8Array([20, 70, 130, 255]), 1, 1, RGBAFormat) },
        // R city lights · G water · B cloud. One fetch instead of three.
        uEarthData: { value: new DataTexture(new Uint8Array([0, 255, 0, 255]), 1, 1, RGBAFormat) },
        // A sharper ground patch for the place being looked at (0 = none).
        uDetailMap: { value: new DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, RGBAFormat) },
        uDetailBox: { value: new Vector4(0, 0, 1, 1) },
        uDetailMix: { value: 0 },
        uCloudMix: { value: 1 },
        // Close to the ground the map is lit evenly, so a place can be read at
        // night. The globe itself always shows the true day and night.
        uStudy: { value: 0 },
        // World-space direction of the real Sun, set every frame.
        uSunDir: { value: new Vector3(-0.72, 0.38, 0.58).normalize() },
        uNoise3D: { value: sharedNoise() },
        // The same Sun in the globe's own frame, turned once per frame on the CPU.
        uSunLocal: { value: new Vector3(0, 0, 1) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uActivity;
        uniform float uEvolution;
        uniform float uMutation;
        uniform float uGrowth;
        uniform float uFormChange;
        uniform float uPlasma;
        uniform float uInstability;
        uniform float uOceanDepth;
        uniform float uOceanCurrent;
        uniform float uOceanFlow;
        uniform float uStateOcean;
        uniform float uStatePlasma;
        uniform float uStateElectric;
        uniform float uStateCrystal;
        uniform float uStateBio;
        uniform float uEarthMix;

        varying vec3 vNormal;
        varying vec3 vPosition;
        varying vec3 vWorldPosition;
        varying float vField;
        varying vec3 vWorldNormal;
        uniform highp sampler3D uNoise3D;

        float noise(vec3 p) {
          vec3 cell = floor(p);
          vec3 local = fract(p);
          local = local * local * (3.0 - 2.0 * local);
          return textureLod(uNoise3D, (cell + local + 0.5) / 32.0, 0.0).r;
        }

        void main() {
          vec3 p = position;
          #ifdef EARTH_SETTLED
          vWorldNormal = normalize(mat3(modelMatrix) * normalize(position));
          vNormal = vWorldNormal;
          vField = 0.0;
          vPosition = position;
          vWorldPosition = (modelMatrix * vec4(p, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          #else
          float t = uTime;

          // Baseline living flow field.
          float flow = noise(position * 3.2 + vec3(t * 0.08, t * 0.12, -t * 0.06));
          float ribbon = 0.5 + 0.5 * sin(position.y * 18.0 + position.x * 7.0 + t * (2.4 + uPlasma * 1.8));
          float turbulence = 0.5 + 0.5 * sin(position.z * 28.0 - position.x * 13.0 + t * (3.2 + uInstability * 2.0));
          float field = mix(mix(flow, ribbon, 0.46), turbulence, 0.24 + uFormChange * 0.22);
          vField = field;

          // OCEAN — smooth fluid undulation rolling over the surface.
          float oceanWave =
            sin(position.x * 6.0 + t * (2.2 + uOceanCurrent * 2.0)) *
            sin(position.y * 5.0 - t * 1.7 + uOceanFlow * 3.0);
          oceanWave += sin(position.z * 7.0 + t * 1.5) * 0.6;

          // PLASMA — hot turbulent swell.
          float plasmaSwell = 0.5 + 0.5 * noise(position * 4.5 + vec3(t * 0.35, -t * 0.25, t * 0.4));

          // ELECTRIC — faint surface crackle (one accent of the morph, not its face).
          float crackle = sin(position.x * 25.0 + t * 8.0) * sin(position.y * 18.0 - t * 6.0);
          crackle += sin(position.z * 30.0 + t * 12.0) * 0.5;

          // CRYSTAL — facet pulse.
          float crystal = sin(t * 2.0 + position.y * 8.0) * 0.032 + sin(t * 0.8 + position.x * 4.0) * 0.018;

          // BIO — organic growth bumps.
          float bio = 0.5 + 0.5 * noise(position * 6.0 + vec3(t * 0.1, -t * 0.07, t * 0.05));

          float stateMorph = clamp(uStateOcean + uStatePlasma + uStateElectric + uStateCrystal + uStateBio, 0.0, 1.25);

          // Living undulation — smooth fluid motion is the base of every state,
          // so the Core stays ONE rounded body that swells with its energy
          // instead of a spike-deforming ball. Spikes are only a subtle accent.
          float response = 0.03 + uActivity * 0.05 + uEvolution * 0.04 + uMutation * 0.04 + uFormChange * 0.05;
          float undulation =
            field * response * (0.55 + stateMorph * 0.55) +
            oceanWave * 0.05 * uStateOcean +
            plasmaSwell * 0.045 * uStatePlasma;

          // Secondary morphology — electric crackle and bio bumps stay subtle.
          float spike = crackle * 0.018 * uStateElectric * (0.4 + uActivity * 0.5);
          float bumps = bio * 0.035 * uStateBio;

          float displacement = undulation + spike + bumps + crystal * 0.45 * uStateCrystal;

          // The Earth look sits on the SAME sphere: calm its surface so the
          // continents read cleanly, while the merged look keeps some life.
          float earthMix = clamp(uEarthMix, 0.0, 1.0);
          displacement *= 1.0 - smoothstep(0.0, 0.9, earthMix);

          vec3 sphereDir = normalize(position);
          vWorldNormal = normalize(mat3(modelMatrix) * sphereDir);

          p += normal * displacement;
          vNormal = normalize(normalMatrix * normal);
          vPosition = position;
          vWorldPosition = (modelMatrix * vec4(p, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
          #endif
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uActivity;
        uniform float uEvolution;
        uniform float uMutation;
        uniform float uAwareness;
        uniform float uGrowth;
        uniform float uFormChange;
        uniform float uInstability;
        uniform float uPlasma;
        uniform float uOceanFlow;
        uniform float uOceanFoam;
        uniform float uOceanCurrent;
        uniform float uColorShift;
        uniform float uStateOcean;
        uniform float uStatePlasma;
        uniform float uStateElectric;
        uniform float uStateCrystal;
        uniform float uStateHalo;
        uniform float uStateBio;
        uniform vec3 uCoreColor;
        uniform vec3 uGlowColor;
        uniform float uEarthMix;
        uniform sampler2D uEarthMap;
        uniform vec3 uSunDir;

        varying vec3 vNormal;
        varying vec3 vPosition;
        varying vec3 vWorldPosition;
        varying float vField;
        varying vec3 vWorldNormal;
        uniform highp sampler3D uNoise3D;
        uniform sampler2D uEarthData;
        uniform vec3 uSunLocal;
        uniform sampler2D uDetailMap;
        uniform vec4 uDetailBox;
        uniform float uDetailMix;
        uniform float uCloudMix;
        uniform float uStudy;

        float hash(vec3 p) {
          return textureLod(uNoise3D, (floor(p) + 0.5) / 32.0, 0.0).r;
        }

        float noise(vec3 p) {
          vec3 cell = floor(p);
          vec3 local = fract(p);
          local = local * local * (3.0 - 2.0 * local);
          return textureLod(uNoise3D, (cell + local + 0.5) / 32.0, 0.0).r;
        }

        float fbm(vec3 p) {
          float v = 0.0;
          float a = 0.55;
          for (int i = 0; i < 3; i++) {
            v += a * noise(p);
            p = p * 2.02 + vec3(11.3, 7.7, 5.1);
            a *= 0.55;
          }
          return v;
        }

        float ridged(vec3 p) {
          float v = 0.0;
          float a = 0.6;
          for (int i = 0; i < 3; i++) {
            float n = 1.0 - abs(2.0 * noise(p) - 1.0);
            v += a * n * n;
            p = p * 2.03 + vec3(13.1, 3.7, 9.2);
            a *= 0.5;
          }
          return v;
        }

        // Cheap cellular distance field — bio membranes and organic forms.
        float cells(vec3 p) {
          vec3 i = floor(p);
          vec3 f = fract(p);
          float d1 = 8.0;
          float d2 = 8.0;
          for (int x = -1; x <= 1; x++)
          for (int y = -1; y <= 1; y++)
          for (int z = -1; z <= 1; z++) {
            vec3 o = vec3(float(x), float(y), float(z));
            vec3 r = o + hash(i + o) - f;
            float d = dot(r, r);
            if (d < d1) { d2 = d1; d1 = d; }
            else if (d < d2) { d2 = d; }
          }
          return sqrt(d1);
        }

        vec3 hue(float h) {
          vec3 k = vec3(1.0, 2.0 / 3.0, 1.0 / 3.0);
          vec3 p = abs(fract(vec3(h) + k) * 6.0 - 3.0);
          return clamp(p - 1.0, 0.0, 1.0);
        }

        // ---- THE EARTH ------------------------------------------------------
        // Same mapping as latLonToUnit(): longitude runs toward -z, so east is
        // to the right as seen from outside. Per fragment, because a value
        // interpolated between vertices smears the whole map across 180°.
        vec2 earthUv(vec3 d) {
          return vec2(0.5 - atan(d.z, d.x) / 6.283185307, 0.5 + asin(clamp(d.y, -1.0, 1.0)) / 3.141592654);
        }

        vec3 filmic(vec3 x) {
          return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
        }

        vec3 earthSurface(vec3 d, vec3 N, vec3 V, vec3 L) {
          vec2 uv = earthUv(d);
          // The 180° seam: undo the jump, or the mip level collapses into a line.
          vec2 gx = dFdx(uv);
          vec2 gy = dFdy(uv);
          gx.x -= floor(gx.x + 0.5);
          gy.x -= floor(gy.x + 0.5);

          vec3 ground = textureGrad(uEarthMap, uv, gx, gy).rgb;
          vec3 data = textureGrad(uEarthData, uv, gx, gy).rgb;
          float water = data.g;

          if (uDetailMix > 0.001) {
            vec2 q = (uv - uDetailBox.xy) / (uDetailBox.zw - uDetailBox.xy);
            vec2 e = smoothstep(vec2(0.0), vec2(0.08), q) * smoothstep(vec2(0.0), vec2(0.08), 1.0 - q);
            // A whole-world picture has no edges to hide, only its two poles.
            float whole = step(0.99, uDetailBox.z - uDetailBox.x);
            float inside = mix(e.x * e.y, 1.0, whole);
            if (inside > 0.0) {
              vec4 fine = textureGrad(uDetailMap, q, gx / (uDetailBox.zw - uDetailBox.xy), gy / (uDetailBox.zw - uDetailBox.xy));
              // Black is "no data" in every NASA product used here.
              float has = fine.a * smoothstep(0.002, 0.012, max(fine.r, max(fine.g, fine.b)));
              ground = mix(ground, fine.rgb, inside * has * uDetailMix);
            }
          }

          float ndl = mix(dot(N, L), 0.44, uStudy);
          float ndv = max(dot(N, V), 0.0);
          float day = smoothstep(-0.10, 0.22, ndl);
          float light = max(ndl, 0.0);
          float cloud = smoothstep(0.06, 0.95, data.b) * uCloudMix;

          // Cloud shadow: the cloud a little toward the Sun darkens this ground.
          float shade = 0.0;
          #ifdef CLOUD_SHADOWS
          if (uCloudMix > 0.01) {
            vec3 toward = normalize(d + uSunLocal * 0.012);
            shade = textureGrad(uEarthData, earthUv(toward), gx, gy).b * uCloudMix * (1.0 - cloud) * 0.55;
          }
          #endif

          vec3 sunColor = mix(vec3(1.0, 0.52, 0.28), vec3(1.0, 0.97, 0.92), smoothstep(0.0, 0.32, ndl));
          vec3 lit = ground * sunColor * (light * 3.1 * (1.0 - shade) + 0.02 * day);

          // Sea: darker than land from above, with one soft sun reflection.
          vec3 H = normalize(L + V);
          float glint = pow(max(dot(N, H), 0.0), 220.0) * 0.34 + pow(max(dot(N, H), 0.0), 26.0) * 0.035;
          lit += sunColor * glint * (1.0 - uStudy) * water * (1.0 - cloud) * day;

          lit = mix(lit, vec3(0.93, 0.96, 1.0) * sunColor * (light * 2.1 + 0.03 * day), cloud * 0.94);

          // City lights belong to the night side and shine through thin cloud only.
          float night = 1.0 - smoothstep(-0.16, 0.05, ndl);
          vec3 lamps = vec3(1.0, 0.68, 0.34) * pow(data.r, 1.5) * 1.9 * (1.0 - cloud * 0.85);
          lit += lamps * night;
          lit += ground * vec3(0.010, 0.018, 0.034) * night;

          // Air in front of the ground: more of it toward the limb.
          float air = pow(1.0 - ndv, 3.2);
          vec3 airColor = mix(vec3(0.95, 0.40, 0.18), vec3(0.22, 0.50, 1.0), smoothstep(-0.05, 0.35, ndl));
          lit = mix(lit, airColor * (0.15 + light * 0.95), clamp(air * 0.82 + 0.035, 0.0, 1.0) * day);

          vec3 shown = pow(filmic(lit), vec3(1.0 / 2.2));
          // Dither: a dark gradient on an 8-bit phone screen shows bands.
          return shown + (hash(vec3(gl_FragCoord.xy, 1.0)) - 0.5) / 255.0;
        }

        void main() {
          float earthMix = clamp(uEarthMix, 0.0, 1.0);
          vec3 worldN = normalize(vWorldNormal);
          vec3 V0 = normalize(cameraPosition - vWorldPosition);
          vec3 earthCol = vec3(0.0);
          // Settled on the Earth the living core is not visible, so this build of
          // the shader does not contain it: drivers may flatten a branch and run
          // both sides, and the smaller program also compiles sooner.
          #ifdef EARTH_SETTLED
          gl_FragColor = vec4(earthSurface(normalize(vPosition), worldN, V0, normalize(uSunDir)), 1.0);
          #else
          if (earthMix > 0.001) earthCol = earthSurface(normalize(vPosition), worldN, V0, normalize(uSunDir));

          vec3 normal = normalize(vNormal);
          vec3 viewDir = normalize(cameraPosition - vWorldPosition);
          float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.4);
          float t = uTime;
          vec3 p = vPosition;

          float activity = clamp(
            uActivity + uAwareness * 0.25 + uEvolution * 0.25 + uGrowth * 0.15 + uFormChange * 0.2,
            0.0, 1.0
          );

          // ---- OCEAN: deep fluid gradients + flowing currents + caustics ----
          vec3 oceanFlow = vec3(t * 0.12, -t * 0.09, t * 0.06);
          float oceanField = fbm(p * 1.6 + oceanFlow);
          float oceanRidged = ridged(p * 2.1 - oceanFlow * 1.3);
          float current = 0.5 + 0.5 * sin(p.x * 3.0 + p.y * 1.5 - p.z * 2.2 + t * (0.5 + uOceanCurrent * 1.5));
          float caustic = smoothstep(0.32, 0.95, oceanRidged);
          vec3 oceanDeep = vec3(0.01, 0.14, 0.32);
          vec3 oceanMid = vec3(0.02, 0.42, 0.58);
          vec3 oceanLight = vec3(0.4, 0.95, 1.0);
          vec3 oceanColor = mix(oceanDeep, oceanMid, clamp(oceanField * 0.6 + current * 0.4, 0.0, 1.0));
          oceanColor = mix(oceanColor, oceanLight, caustic * (0.3 + uOceanFoam * 0.35));

          // ---- PLASMA: hot luminous regions that boil and travel ----
          vec3 plasmaFlow = vec3(-t * 0.2, t * 0.14, t * 0.09);
          float plasmaCell = fbm(p * 2.4 + plasmaFlow);
          float plasmaHeat = pow(clamp(plasmaCell * 1.35 - 0.35, 0.0, 1.0), 2.2);
          float plasmaBoil = ridged(p * 4.0 - plasmaFlow * 2.0);
          vec3 plasmaDeep = vec3(0.5, 0.05, 0.02);
          vec3 plasmaCore = vec3(1.0, 0.42, 0.08);
          vec3 plasmaHot = vec3(1.0, 0.94, 0.6);
          vec3 plasmaColor = mix(plasmaDeep, plasmaCore, plasmaHeat);
          plasmaColor = mix(plasmaColor, plasmaHot, pow(plasmaBoil, 2.0) * (0.5 + plasmaHeat * 0.6));

          // ---- ELECTRIC: bright filaments crossing the surface ----
          vec3 electricFlow = vec3(t * 0.4, -t * 0.3, t * 0.5);
          float filament = noise(p * 7.0 + electricFlow);
          float filament2 = noise(p * 9.0 - electricFlow * 1.6 + vec3(7.0, 3.0, 0.0));
          float arc = smoothstep(0.6, 1.0, max(filament, filament2));
          float flicker = step(0.5, noise(p * 3.0 + vec3(t * 5.0, t * 3.0, 0.0)));
          arc *= flicker;
          vec3 electricColor = mix(vec3(0.35, 0.75, 1.0), vec3(1.0), arc);
          float electricGlow = arc * (0.5 + activity * 1.1);

          // ---- BIO: cellular membranes + organic veins ----
          float cellDist = uStateBio > 0.01 ? cells(p * 1.8 + vec3(t * 0.05, -t * 0.04, t * 0.03)) : 1.0;
          float membrane = 1.0 - smoothstep(0.05, 0.22, cellDist);
          float vein = smoothstep(0.7, 1.0, ridged(p * 3.0 + vec3(t * 0.08, -t * 0.06, t * 0.1)));
          float organic = 0.5 + 0.5 * sin(p.x * 4.0 + p.y * 3.0 - t * 1.1);
          vec3 bioDeep = vec3(0.02, 0.26, 0.1);
          vec3 bioToxic = vec3(0.25, 0.88, 0.32);
          vec3 bioViolet = vec3(0.55, 0.2, 0.6);
          vec3 bioColor = mix(bioDeep, bioToxic, clamp(organic * 0.7 + membrane * 0.3, 0.0, 1.0));
          bioColor = mix(bioColor, bioViolet, membrane * (0.35 + uMutation * 0.5));

          // ---- CRYSTAL: faceted mantle ----
          float crystal = abs(sin(p.y * 20.0 + t * 2.5)) + abs(sin(p.x * 14.0 - t)) * 0.5;
          crystal /= 1.5;

          // ---- BASE: the state-blended living color ----
          float stateEnergy = clamp(uStateOcean + uStatePlasma + uStateElectric + uStateCrystal + uStateBio, 0.0, 1.5);
          vec3 base = mix(uCoreColor, uGlowColor, 0.2 + 0.2 * noise(p * 2.0 + vec3(t * 0.1)));
          vec3 color = base * (0.6 + stateEnergy * 0.45);

          // OCEAN layer — the surface itself becomes fluid.
          color = mix(color, oceanColor, uStateOcean * 0.85);
          color += oceanLight * caustic * 0.5 * uStateOcean * (0.3 + activity * 0.7);

          // PLASMA layer — hot regions move through the same surface.
          color = mix(color, plasmaColor, uStatePlasma * 0.85);
          color += plasmaHot * plasmaHeat * 0.85 * uStatePlasma;

          // ELECTRIC layer — filaments travel across the body.
          color = mix(color, electricColor, arc * uStateElectric * 0.9);
          color += vec3(0.45, 0.92, 1.0) * electricGlow * uStateElectric;

          // BIO layer — organic membranes and veins emerge from the core.
          color = mix(color, bioColor, clamp(membrane * 0.55 + vein * 0.45, 0.0, 1.0) * uStateBio);
          color += bioToxic * (vein * 0.55 + membrane * 0.35) * uStateBio * (0.4 + uMutation * 0.6);

          // CRYSTAL + HALO accents on the same surface.
          color = mix(color, vec3(1.0) * (0.55 + crystal * 1.1), uStateCrystal * 0.4);
          color += uGlowColor * fresnel * 0.5 * uStateCrystal;
          color += uGlowColor * fresnel * (0.14 + activity * 0.18);
          color += uCoreColor * pow(fresnel, 1.5) * 0.24 * uStateHalo;
          color += vec3(1.0) * pow(fresnel, 2.2) * (0.05 + uEvolution * 0.18) * (0.4 + uStateHalo * 0.6);

          // Spectral evolution shimmer — keeps hue drifting between states.
          vec3 spectral = hue(fract(uColorShift * 1.6 + t * 0.08 + vField * 0.25));
          color = mix(color, spectral, clamp(0.04 + uColorShift * 0.25 + uEvolution * 0.05, 0.03, 0.22));

          // Breathing light — the same heartbeat every layer shares.
          color *= 0.84 + 0.16 * sin(t * 2.2 + vField * 6.0) * (0.5 + activity * 0.5) + activity * 0.08;

          // Gentle HDR compression, then a saturation lift so blended states
          // stay vivid instead of washing toward white.
          color = color / (1.0 + max(color, vec3(0.0)) * 0.45);
          float lum = dot(color, vec3(0.299, 0.587, 0.114));
          color = mix(vec3(lum), color, 1.18);

          // ---- THE SAME BODY AS THE EARTH (0 = core, 1 = earth) ----
          // Real satellite surface, graded on its own (see earthSurface).
          // Merged: the living core energy reads through the Earth surface
          // (peaks between the two ends, zero at pure core and pure earth).
          float mergeBand = clamp(4.0 * earthMix * (1.0 - earthMix), 0.0, 1.0);
          // Merged reads as the Earth first: the surface takes over quickly so
          // the continents stay readable, then the core's living light sits on
          // top as veins and a limb halo instead of washing the globe out.
          float earthWeight = smoothstep(0.0, 0.72, earthMix);
          vec3 mergedGlow = (uGlowColor * 0.30 + plasmaHot * plasmaHeat * 0.38 + oceanLight * caustic * 0.22) * (0.22 + fresnel * 0.9);
          color = mix(color, earthCol, earthWeight);
          color += mergedGlow * mergeBand;

          color = clamp(color, vec3(0.02), vec3(1.0));

          float coreAlpha = clamp(0.88 + fresnel * 0.08 + activity * 0.05 - uInstability * 0.05, 0.74, 0.97);
          // The Earth look is a solid globe (the core look keeps its soft edge).
          float alpha = mix(coreAlpha, 0.995, smoothstep(0.05, 0.5, earthMix));
          gl_FragColor = vec4(color, alpha);
          #endif
        }
      `,
    });
    this.settleOnEarth(true);
  }

  /** Two builds of one surface: the plain Earth, or core / morph / merged. */
  settleOnEarth(settled: boolean): void {
    this.build("EARTH_SETTLED", settled);
  }
  /** Clouds darken the ground beneath them (see graphicsQuality.ts). */
  cloudShadows(on: boolean): void {
    this.build("CLOUD_SHADOWS", on);
  }
  private build(name: string, on: boolean): void {
    if (name in this.defines === on) return;
    if (on) this.defines[name] = 1;
    else delete this.defines[name];
    this.needsUpdate = true;
  }
}
