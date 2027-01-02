/**
 * ==========================================================
 * EAGLE EYE — EXPLORING THE ONE GLOBE
 *
 * A child of the body mesh. It owns nothing canonical: EarthCore
 * says where to look and which pictures are wanted, this flies the
 * ONE camera there, fetches the ground patch for the place in view,
 * and reports back what is really on screen (place, scale, source,
 * date). A hand on the globe always wins over a flight.
 *
 * Also draws the outer atmosphere: one shell, one draw call.
 * ==========================================================
 */
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AddEquation, BackSide, CustomBlending, OneFactor, ZeroFactor, ClampToEdgeWrapping, Color, LinearFilter, LinearMipmapLinearFilter, Quaternion, RepeatWrapping, ShaderMaterial, SRGBColorSpace, Vector3, type Mesh, type PerspectiveCamera, Texture } from "three";

import EarthCore from "../../../../core/earth/EarthCore";
import { altitudeForZoom, choosePasses, detailFor, EARTH_KM, IMAGERY, joinedSource, observedCandidates, previewUrl, scaleForSpan, zoomForAltitude, type DetailRequest, type ImagerySource, type PassPreview } from "../../../../core/earth/EarthImagery";
import { claimCinematicCamera, cameraOwner } from "../cameraOwnership";
import { cancelCameraFlight } from "../cameraFlight";
import { EARTH_HOME_DISTANCE, setEarthHome } from "../earthHome";
import { getEarthMix } from "../body/bodyState";
import type GenesisCoreMaterial from "../materials/GenesisCoreMaterial";
import { loadPicture, releasePicture, solidTexture } from "../render/earthTextures";
import { groundSpanKm, homeAltitude, placeInWorld, placeUnder } from "./earthFrame";

interface Controls {
  target: Vector3;
  minDistance: number;
  rotateSpeed: number;
  zoomSpeed: number;
  update: () => unknown;
}

const AIR = {
  vertexShader: /* glsl */ `
    varying vec3 vWorld;
    void main() {
      vec4 w = modelMatrix * vec4(position, 1.0);
      vWorld = w.xyz;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 uCenter;
    uniform float uRadius;
    uniform vec3 uSunDir;
    uniform float uMix;
    uniform vec3 uDay;
    uniform vec3 uDusk;
    varying vec3 vWorld;
    void main() {
      // Where this line of sight passes closest to the ground, and how high.
      vec3 ray = normalize(vWorld - cameraPosition);
      vec3 toCenter = uCenter - cameraPosition;
      vec3 nearest = cameraPosition + ray * max(dot(toCenter, ray), 0.0) - uCenter;
      float height = max(length(nearest) / uRadius - 1.0, 0.0);
      float sun = dot(normalize(nearest), uSunDir);
      float thin = exp(-height * 62.0);
      float wide = exp(-height * 17.0) * 0.22;
      float lit = smoothstep(-0.30, 0.45, sun);
      float dusk = smoothstep(-0.32, -0.02, sun) * (1.0 - smoothstep(0.0, 0.34, sun));
      vec3 color = mix(uDay, uDusk, dusk * 0.75) * lit;
      float a = (thin * 0.9 + wide) * smoothstep(0.155, 0.09, height);
      gl_FragColor = vec4(color * a * uMix, 1.0);
    }`,
};

const centerWorld = new Vector3();
const scaleWorld = new Vector3();
const bodyQuat = new Quaternion();
const direction = new Vector3();
const from = new Vector3();
const to = new Vector3();
const axis = new Vector3();
const NEAR = 0.1;

export default function EarthNavigator({ radius, material }: { radius: number; material: GenesisCoreMaterial }) {
  const { camera, size, gl } = useThree();
  const controls = useThree((s) => s.controls) as unknown as Controls | null;
  const shell = useRef<Mesh>(null);
  const earth = useMemo(() => EarthCore.getInstance(), []);

  const air = useMemo(
    () =>
      new ShaderMaterial({
        ...AIR,
        side: BackSide,
        transparent: true,
        depthWrite: false,
        // Light is added over whatever is behind, and the canvas stays as
        // transparent as it was: writing alpha here drew a dark disc.
        blending: CustomBlending,
        blendEquation: AddEquation,
        blendSrc: OneFactor,
        blendDst: OneFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
        toneMapped: false,
        uniforms: {
          uCenter: { value: new Vector3() },
          uRadius: { value: 1 },
          uSunDir: material.uniforms.uSunDir,
          uMix: { value: 0 },
          uDay: { value: new Color(0.25, 0.53, 1.0) },
          uDusk: { value: new Color(1.0, 0.42, 0.18) },
        },
      }),
    [material],
  );
  useEffect(() => () => air.dispose(), [air]);

  /* ------------------------------------------------------ where to look */
  const flight = useRef<{ lat: number; lon: number; altitude: number; start: number; dir0: Vector3; alt0: number; target0: Vector3; seconds: number } | null>(null);
  const wanted = useRef<{ lat: number; lon: number; zoom: number } | null>(null);
  useEffect(() => {
    let seen = earth.getState().camera;
    let zoom = earth.getState().cameraZoom;
    const read = () => {
      const s = earth.getState();
      if (!s.camera || (s.camera === seen && s.cameraZoom === zoom)) return;
      const first = seen === null;
      seen = s.camera;
      zoom = s.cameraZoom;
      // EarthCore starts with a default place so questions always have a
      // coordinate. That is not a request: opening Eagle Eye keeps the view.
      if (first && zoom === 0.5 && s.camera.lat === 0 && s.camera.lon === 10) return;
      wanted.current = { lat: s.camera.lat, lon: s.camera.lon, zoom };
    };
    if (earth.getState().active && seen && !(seen.lat === 0 && seen.lon === 10)) wanted.current = { lat: seen.lat, lon: seen.lon, zoom };
    return earth.subscribe(read);
  }, [earth]);

  /* ------------------------------------------------- the picture in view */
  const patch = useRef<{ key: string; texture: Texture | null; source: ImagerySource | null; abort: AbortController | null; failed: Map<string, number> }>({ key: "", texture: null, source: null, abort: null, failed: new Map() });
  const empty = useMemo(() => solidTexture(0, 0, 0), []);
  useEffect(() => {
    const p = patch.current;
    return () => {
      p.abort?.abort();
      material.uniforms.uDetailMix.value = 0;
      material.uniforms.uDetailMap.value = empty;
      releasePicture(p.texture);
      p.texture = null;
      empty.dispose();
    };
  }, [empty, material]);

  const clearPatch = () => {
    const p = patch.current;
    p.abort?.abort();
    p.abort = null;
    p.key = "";
    p.source = null;
  };

  /** Load the first candidate that really has a picture of this place. */
  const show = async (key: string, candidates: DetailRequest[]) => {
    const p = patch.current;
    if (p.key === key) return;
    if (performance.now() < (p.failed.get(key) ?? 0)) return;
    p.abort?.abort();
    const abort = new AbortController();
    p.abort = abort;
    // Replaced by a newer view, or simply too slow: either way, let go.
    const patience = (ms: number) => (AbortSignal.any ? AbortSignal.any([abort.signal, AbortSignal.timeout(ms)]) : abort.signal);
    p.key = key;
    earth.reportImagery({ loading: true, problem: null });
    const put = (texture: Texture, request: DetailRequest, source: ImagerySource) => {
      const [w, so, e, n] = request.box;
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = e - w >= 359 ? RepeatWrapping : ClampToEdgeWrapping;
      texture.wrapT = ClampToEdgeWrapping;
      texture.minFilter = LinearMipmapLinearFilter;
      texture.magFilter = LinearFilter;
      texture.anisotropy = Math.min(4, gl.capabilities.getMaxAnisotropy());
      gl.initTexture(texture);
      const old = p.texture;
      p.texture = texture;
      p.source = source;
      material.uniforms.uDetailMap.value = texture;
      material.uniforms.uDetailBox.value.set((w + 180) / 360, (so + 90) / 180, (e + 180) / 360, (n + 90) / 180);
      material.uniforms.uDetailMix.value = 0;
      releasePicture(old);
      report(null);
    };
    const passes = candidates.length > 2;
    if (passes) {
      // Look at every day at once as thumbnails, then load only the ones worth it.
      const previews = await Promise.all(candidates.map((c) => preview(previewUrl(c), patience(9_000))));
      if (abort.signal.aborted) return;
      const chosen = choosePasses(previews).map((i) => candidates[i]);
      const loaded = await Promise.all(chosen.map((c) => loadPicture(c.url, patience(20_000)).catch(() => null)));
      const got = chosen.flatMap((c, i) => (loaded[i] ? [{ source: c.source, texture: loaded[i] as Texture }] : []));
      if (abort.signal.aborted) return got.forEach((g) => releasePicture(g.texture));
      if (got.length) return put(join(got.map((g) => g.texture)), chosen[0], joinedSource(got.map((g) => g.source)));
    } else {
      for (const c of candidates) {
        try {
          const texture = await loadPicture(c.url, patience(20_000));
          if (abort.signal.aborted) return releasePicture(texture);
          return put(texture, c, c.source);
        } catch {
          if (abort.signal.aborted) return;
        }
      }
    }
    p.failed.set(key, performance.now() + 30_000);
    p.source = null;
    report(passes ? "no clear satellite pass over this place in the last ten days" : "the satellite service did not answer; showing the stored map");
  };

  const report = (problem: string | null) => {
    const mode = earth.getState().imagery?.mode ?? "reference";
    const source = patch.current.source;
    const shown: ImagerySource[] = source ? [source] : [];
    if (!shown.some((s) => s.id === "surface") && source?.id !== "viirs") shown.push(IMAGERY.surface);
    if (material.uniforms.uCloudMix.value > 0.1 && source?.id !== "viirs") shown.push(IMAGERY.clouds);
    if (mode !== "observed") shown.push(IMAGERY.night);
    earth.reportImagery({ mode, shown, loading: false, problem });
  };

  const lifted = useRef(0);
  const tick = useRef({ at: 0, clouds: true, settledKey: "", settledAt: 0, mode: "reference" });

  useFrame((_, delta) => {
    const mesh = shell.current;
    const body = mesh?.parent;
    if (!mesh || !body) return;
    const mix = getEarthMix();
    mesh.visible = mix > 0.02;
    body.getWorldPosition(centerWorld);
    body.getWorldScale(scaleWorld);
    body.getWorldQuaternion(bodyQuat);
    const R = radius * scaleWorld.x;
    air.uniforms.uCenter.value.copy(centerWorld);
    air.uniforms.uRadius.value = R;
    air.uniforms.uMix.value = mix;
    setEarthHome(mix > 0.5 && camera.position.distanceTo(centerWorld) < EARTH_HOME_DISTANCE * scaleWorld.x);
    if (!controls) return;
    /* The two poses the app itself sets (first view, "reset") look at the
       origin, which leaves the globe under the header. Same pose, lowered. */
    if (mix > 0.5 && controls.target.lengthSq() < 1e-6 && Math.abs(camera.position.x) < 1e-3 && Math.abs(camera.position.y) < 1e-3 && (Math.abs(camera.position.z - 5) < 1e-3 || Math.abs(camera.position.z - 6.8) < 1e-3)) {
      const halfHeight = Math.tan(((camera as PerspectiveCamera).fov * Math.PI) / 360) * camera.position.z;
      const lift = centerWorld.y - halfHeight * (size.width <= 720 ? 0.2 : 0.3);
      camera.position.y += lift;
      controls.target.y += lift;
    }

    const cam = camera as PerspectiveCamera;
    const aspect = size.width / Math.max(1, size.height);
    const home = homeAltitude(cam.fov, aspect);
    direction.copy(cam.position).sub(centerWorld);
    let altitude = Math.max(0.0001, direction.length() / R - 1);
    direction.normalize();

    const exploring = earth.getState().active;

    /* ---- fly ---- */
    if (wanted.current && mix > 0.4) {
      const w = wanted.current;
      wanted.current = null;
      cancelCameraFlight();
      claimCinematicCamera();
      const goal = altitudeForZoom(w.zoom, home);
      const turn = direction.angleTo(placeInWorld(w.lat, w.lon, bodyQuat, to));
      flight.current = { lat: w.lat, lon: w.lon, altitude: goal, start: performance.now(), dir0: direction.clone(), alt0: altitude, target0: controls.target.clone(), seconds: 1.4 + turn * 0.7 + Math.abs(Math.log(goal / altitude)) * 0.22 };
    }
    const f = flight.current;
    if (f && cameraOwner() === "user") flight.current = null;
    else if (f) {
      const raw = Math.min(1, (performance.now() - f.start) / 1000 / f.seconds);
      const t = raw * raw * raw * (raw * (raw * 6 - 15) + 10);
      placeInWorld(f.lat, f.lon, bodyQuat, to);
      from.copy(f.dir0);
      const angle = from.angleTo(to);
      axis.crossVectors(from, to);
      if (axis.lengthSq() < 1e-10) axis.set(0, 1, 0);
      from.applyAxisAngle(axis.normalize(), angle * t);
      // A long way round climbs first, so the globe turns beneath the viewer.
      const climb = Math.sin(Math.PI * t) * Math.min(1.4, angle) * 0.9;
      altitude = Math.exp(Math.log(f.alt0) * (1 - t) + Math.log(f.altitude) * t) + climb;
      cam.position.copy(centerWorld).addScaledVector(from, R * (1 + altitude));
      controls.target.lerpVectors(f.target0, centerWorld, Math.min(1, t * 1.6));
      if (raw >= 1) flight.current = null;
    }

    /* ---- hands on the globe ---- */
    const onEarth = mix > 0.5 && controls.target.distanceTo(centerWorld) < R * 1.6;
    if (onEarth) {
      // Leaning in turns "zoom at the scene" into "zoom at the Earth".
      if (!f && (altitude < 2.4 || exploring)) controls.target.lerp(centerWorld, Math.min(1, delta * 5));
      const centred = controls.target.distanceTo(centerWorld) < R * 0.05;
      controls.minDistance = centred ? R * 1.006 : 0.06;
      controls.rotateSpeed = 0.5 * Math.min(1, Math.max(0.004, altitude / 1.6));
      controls.zoomSpeed = 1.2 * Math.min(1, Math.max(0.03, altitude / 0.9));
      if (altitude < 0.006) cam.position.copy(centerWorld).addScaledVector(direction, R * 1.006);
    } else if (controls.minDistance !== 0.06) {
      controls.minDistance = 0.06;
      controls.rotateSpeed = 0.5;
      controls.zoomSpeed = 1.2;
    }
    /* Eagle Eye's controls stand on the lower part of a phone: centre the
       picture in the part that is still free. A shifted projection, so the
       orbit, the place under the centre and every projected label agree. */
    const liftGoal = exploring && onEarth && size.width <= 720 ? size.height * 0.12 : 0;
    const lift = Math.abs(liftGoal - lifted.current) < 0.5 ? liftGoal : lifted.current + (liftGoal - lifted.current) * Math.min(1, delta * 4);
    if (lift !== lifted.current || (lift > 0 && cam.view?.fullWidth !== size.width)) {
      lifted.current = lift;
      if (lift > 0) cam.setViewOffset(size.width, size.height, 0, lift, size.width, size.height);
      else cam.clearViewOffset();
    }
    const near = onEarth ? Math.min(NEAR, Math.max(0.0015, altitude * R * 0.35)) : NEAR;
    if (Math.abs(near - cam.near) > cam.near * 0.15) {
      cam.near = near;
      cam.updateProjectionMatrix();
    }

    /* ---- pictures ---- */
    const u = material.uniforms;
    const observedWorld = patch.current.source?.id === "viirs";
    // An observed picture was taken in daylight everywhere: show all of it.
    const study = observedWorld ? 1 : Math.min(1, Math.max(0, (1.5 - altitude) / 0.7));
    u.uStudy.value += (study - u.uStudy.value) * Math.min(1, delta * 4);
    const hasPatch = Boolean(patch.current.source);
    u.uDetailMix.value += ((hasPatch ? 1 : 0) - u.uDetailMix.value) * Math.min(1, delta * 3.2);
    const span = groundSpanKm(altitude, cam.fov, aspect);
    // Archived clouds give the globe its look; over a place they only hide it.
    const clouds = observedWorld ? 0 : Math.min(1, Math.max(0, (altitude - 0.18) / 0.7));
    u.uCloudMix.value += (clouds - u.uCloudMix.value) * Math.min(1, delta * 4);

    const now = performance.now();
    if (mix < 0.5 || now - tick.current.at < 300) return;
    tick.current.at = now;
    const cloudsOn = u.uCloudMix.value > 0.1;
    if (cloudsOn !== tick.current.clouds) {
      tick.current.clouds = cloudsOn;
      report(earth.getState().imagery?.problem ?? null);
    }
    if (flight.current) return;
    const focus = placeUnder(direction, bodyQuat);
    const s = earth.getState();
    if (s.active) earth.reportView({ focus, altitudeKm: altitude * EARTH_KM, spanKm: span, scale: scaleForSpan(span), zoom: zoomForAltitude(altitude, home) });
    const mode = s.imagery?.mode ?? "reference";
    const candidates = mode === "observed" ? observedCandidates(focus, span, Date.now(), aspect < 0.75) : [detailFor(focus, span, aspect < 0.75)].filter((c): c is DetailRequest => c !== null);
    const key = candidates[0]?.key ?? "";
    if (key !== tick.current.settledKey) {
      tick.current.settledKey = key;
      tick.current.settledAt = now;
      return;
    }
    if (!key) {
      if (patch.current.key) {
        clearPatch();
        report(null);
      }
    } else if (now - tick.current.settledAt > 350) void show(key, candidates);
  });

  return (
    <mesh ref={shell} material={air} renderOrder={202} raycast={() => null} frustumCulled={false} scale={1.155}>
      <sphereGeometry args={[radius, 56, 36]} />
    </mesh>
  );
}

/** What a pass holds, read from a 32-pixel thumbnail; null when it cannot be had. */
async function preview(url: string, signal: AbortSignal): Promise<PassPreview | null> {
  try {
    const texture = await loadPicture(url, signal);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return null;
    ctx.drawImage(texture.image as CanvasImageSource, 0, 0, 32, 32);
    releasePicture(texture);
    const px = ctx.getImageData(0, 0, 32, 32).data;
    const mask = new Uint8Array(px.length / 4);
    let covered = 0;
    let cloudy = 0;
    for (let i = 0; i < px.length; i += 4) {
      const low = Math.min(px[i], px[i + 1], px[i + 2]);
      const high = Math.max(px[i], px[i + 1], px[i + 2]);
      if (px[i + 3] < 200 || high < 5) continue;
      mask[i / 4] = 1;
      covered += 1;
      if (low > 170 && high - low < 28) cloudy += 1;
    }
    return { mask, cloudy: covered ? cloudy / covered : 0 };
  } catch {
    return null;
  }
}

/** Several passes of one box as a single picture, the first on top. */
function join(textures: Texture[]): Texture {
  if (textures.length === 1) return textures[0];
  const first = textures[0].image as ImageBitmap;
  const canvas = document.createElement("canvas");
  canvas.width = first.width;
  canvas.height = first.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return textures[0];
  for (let i = textures.length - 1; i >= 0; i -= 1) ctx.drawImage(textures[i].image as CanvasImageSource, 0, 0);
  const joined = new Texture(canvas);
  joined.flipY = textures[0].flipY;
  joined.needsUpdate = true;
  textures.forEach(releasePicture);
  return joined;
}
