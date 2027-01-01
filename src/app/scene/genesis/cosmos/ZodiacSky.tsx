/**
 * ==========================================================
 * LÉLU — THE ZODIAC SKY (Earth, ring, constellations, true positions)
 *
 * Earth sits at the centre of the zodiac ring. Every body is drawn at its TRUE apparent ecliptic
 * longitude and latitude of date (src/core/astro, within an arcminute of JPL Horizons). Radii are
 * compressed for legibility; angles are exact. Around the ring stand the real star figures of the
 * zodiac constellations (Hipparcos), rotated to today's ecliptic, so they sit ~24° off the tropical
 * signs — the real sky. The Ascendant and Midheaven are drawn on the ring from true local sidereal
 * time, and Earth turns with true Greenwich sidereal time.
 *
 * The look stays the LÉLU cosmos look: additive cyan/violet glow, element-tinted signs.
 * ==========================================================
 */
import { memo, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import {
  AdditiveBlending, BackSide, BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Object3D, Vector3,
} from "three";
import type { LiveSky } from "../../../../core/astro/liveSky";
import { useLiveSky } from "../../../../core/astro/useLiveSky";
import { type BodyId } from "../../../../core/astro/ephemeris";
import { zodiacConstellations } from "../../../../core/astro/constellations";
import { ZODIAC_SIGNS } from "../engines/ZodiacObservatory";
import { setZodiacFocus } from "./zodiacFocus";
import { ZODIAC_CENTER } from "./zodiacView";

/** Radii in scene units. Angles are exact, radii are only for legibility. */
const SKY = {
  earth: 3.3,
  ring: 52,
  shell: 66,
  /** Phone: star figures and bodies stay inside the ring, leaving the outer band to the sign names. */
  phoneShell: 44,
  planet: { moon: 10, mercury: 16, venus: 21, sun: 26, mars: 30.5, jupiter: 35, saturn: 39, uranus: 43, neptune: 46, pluto: 49 } as Record<BodyId, number>,
};
const FOCUS_DISTANCE = 580;
/** drei <Html> distanceFactor for desktop detail labels: ~11 px text when the whole ring fills a phone screen. */
const LABEL_DF = 360;
/** Sign names are fixed CSS pixels (no distanceFactor): 15 px Noto Sans, weight 600 → 11 px cap height on
 *  every screen. Phone: world radius 88 puts every glyph+name box outside the ring (checked against world
 *  radius 54: ring 52 plus its ticks, and planet max 49), clear of all star art (drawn at phoneShell 44),
 *  inside the screen edge, below the tallest Eagle Eye readout header and above the workspace pill, and
 *  off the SPATIAL side tab. Desktop uses a wider radius so the constellation shell (66) stays clear. */
const SIGN_NAME_PX = 15;
const SIGN_RADIUS = { phone: 88, wide: 120 };

const RAD = Math.PI / 180;
/** Ecliptic (lon°, lat°, radius) → local scene offset. +y = north ecliptic pole; longitude runs
 *  counter-clockwise seen from the north, so 0° Aries is +x and 90° Cancer is −z. */
function ecl(r: number, lon: number, lat = 0): [number, number, number] {
  const b = lat * RAD, l = lon * RAD;
  return [r * Math.cos(b) * Math.cos(l), r * Math.sin(b), -r * Math.cos(b) * Math.sin(l)];
}

const ELEMENT_HUE: Record<string, number> = { fire: 8, earth: 100, air: 195, water: 245 };
const BODY_HUE: Record<BodyId, number> = {
  sun: 45, moon: 215, mercury: 30, venus: 335, mars: 8, jupiter: 35, saturn: 52, uranus: 185, neptune: 228, pluto: 280,
};
const BODY_SIZE: Record<BodyId, number> = {
  sun: 1.5, moon: 0.7, mercury: 0.5, venus: 0.75, mars: 0.65, jupiter: 1.1, saturn: 0.95, uranus: 0.7, neptune: 0.7, pluto: 0.45,
};

function segments(pairs: Array<[number, number, number]>, color: Color | ((i: number) => Color)): BufferGeometry {
  const g = new BufferGeometry();
  const pos: number[] = [], col: number[] = [];
  pairs.forEach((p, i) => {
    pos.push(p[0], p[1], p[2]);
    const c = typeof color === "function" ? color(i) : color;
    col.push(c.r, c.g, c.b);
  });
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new Float32BufferAttribute(col, 3));
  return g;
}

const label = (hue: number, size: number): React.CSSProperties => ({
  color: `hsl(${hue}, 74%, 80%)`,
  fontSize: size,
  fontWeight: 600,
  letterSpacing: "0.06em",
  // A dark halo, not a box: the text stays readable over the star field.
  textShadow: `0 0 4px #02040f, 0 0 8px #02040f, 0 0 10px hsl(${hue}, 80%, 40%)`,
  whiteSpace: "nowrap",
  fontFamily: "system-ui, sans-serif",
  textAlign: "center",
  pointerEvents: "none",
});

/* ─────────────────────────── the ring ─────────────────────────── */

const SignRing = memo(function SignRing({ wide }: { wide: boolean }) {
  const geo = useMemo(() => {
    const pairs: Array<[number, number, number]> = [];
    const colors: Color[] = [];
    // arcs, tinted by element, one degree per segment
    for (let d = 0; d < 360; d++) {
      const sign = ZODIAC_SIGNS[Math.floor(d / 30)];
      const c = new Color().setHSL(ELEMENT_HUE[sign.element] / 360, 0.75, 0.6);
      pairs.push(ecl(SKY.ring, d), ecl(SKY.ring, d + 1)); colors.push(c, c);
    }
    // 5° ticks, longer at 10° and the sign boundaries (every 30°)
    for (let d = 0; d < 360; d += 5) {
      const len = d % 30 === 0 ? 3.4 : d % 10 === 0 ? 2 : 1.1;
      const c = new Color().setHSL(0.55, 0.6, d % 30 === 0 ? 0.75 : 0.5);
      pairs.push(ecl(SKY.ring - len, d), ecl(SKY.ring + (d % 30 === 0 ? 1.2 : 0), d)); colors.push(c, c);
    }
    return segments(pairs, (i) => colors[i]);
  }, []);
  useEffect(() => () => geo.dispose(), [geo]);

  return (
    <group>
      <lineSegments geometry={geo}>
        <lineBasicMaterial vertexColors transparent opacity={0.75} blending={AdditiveBlending} depthWrite={false} />
      </lineSegments>
      {ZODIAC_SIGNS.map((sign, i) => {
        // Outside the sky, one label per sign on a clear band: the symbol above its full name.
        // Fixed 15 px (11 px cap height, measured in the shots), equal 30° spacing around the ring.
        // No distanceFactor: the names must not shrink with camera depth or screen size.
        const p = ecl(wide ? SIGN_RADIUS.wide : SIGN_RADIUS.phone, i * 30 + 15);
        const hue = ELEMENT_HUE[sign.element];
        return (
          <group key={sign.name} position={p}>
            <Html center style={{ pointerEvents: "none" }} zIndexRange={[5, 0]}>
              <div
                data-zodiac-sign={sign.name}
                data-cosmos-chip="zodiac-sign"
                style={{ ...label(hue, SIGN_NAME_PX), letterSpacing: 0, lineHeight: "15px", fontWeight: 600 }}
              >
                <div data-zodiac-glyph={sign.name} style={{ fontSize: 13, lineHeight: "11px", height: 11, marginBottom: 1 }}>{sign.symbol}</div>
                <div data-zodiac-name={sign.name} style={{ fontSize: SIGN_NAME_PX, lineHeight: "15px", height: 15 }}>{sign.name}</div>
              </div>
            </Html>
          </group>
        );
      })}
    </group>
  );
});

/* ─────────────────────────── Earth ─────────────────────────── */

const Earth = memo(function Earth({ sky }: { sky: LiveSky }) {
  const spin = useRef<Group>(null);
  // Real spin: Greenwich apparent sidereal angle, advanced by the real rate between ticks.
  const base = useRef({ gast: 0, at: Date.now() });
  useEffect(() => {
    base.current = { gast: sky.angles?.gast ?? 0, at: sky.at };
  }, [sky]);
  const eps = sky.angles?.obliquity ?? 23.4393;

  // Graticule so the turning is visible.
  const grat = useMemo(() => {
    const pairs: Array<[number, number, number]> = [];
    const R = SKY.earth * 1.012;
    const pt = (lat: number, lon: number): [number, number, number] => {
      const la = lat * RAD, lo = lon * RAD;
      return [R * Math.cos(la) * Math.cos(lo), R * Math.sin(la), -R * Math.cos(la) * Math.sin(lo)];
    };
    for (let lon = 0; lon < 360; lon += 30) for (let lat = -90; lat < 90; lat += 10) pairs.push(pt(lat, lon), pt(lat + 10, lon));
    for (const lat of [-60, -30, 0, 30, 60]) for (let lon = 0; lon < 360; lon += 10) pairs.push(pt(lat, lon), pt(lat, lon + 10));
    return segments(pairs, new Color("#7cd4ff"));
  }, []);
  useEffect(() => () => grat.dispose(), [grat]);

  useFrame(() => {
    if (!spin.current) return;
    const dtDays = (Date.now() - base.current.at) / 86400000;
    spin.current.rotation.y = (base.current.gast + dtDays * 360.98564736629) * RAD;
  });

  const pin = sky.observer ? (() => {
    const la = sky.observer.latitude * RAD, lo = sky.observer.longitude * RAD, R = SKY.earth * 1.03;
    return [R * Math.cos(la) * Math.cos(lo), R * Math.sin(la), -R * Math.cos(la) * Math.sin(lo)] as [number, number, number];
  })() : null;

  return (
    <group position={[0, 0, 0]} rotation={[-eps * RAD, 0, 0]}>
      <group ref={spin}>
        <mesh>
          <sphereGeometry args={[SKY.earth, 32, 24]} />
          <meshBasicMaterial color="#2a6fc0" />
        </mesh>
        <lineSegments geometry={grat}>
          <lineBasicMaterial vertexColors transparent opacity={0.35} blending={AdditiveBlending} depthWrite={false} />
        </lineSegments>
        {pin && (
          <mesh position={pin}>
            <sphereGeometry args={[0.22, 10, 10]} />
            <meshBasicMaterial color="#ffe08a" />
          </mesh>
        )}
      </group>
      <mesh>
        <sphereGeometry args={[SKY.earth * 1.18, 24, 18]} />
        <meshBasicMaterial color="#66bbff" transparent opacity={0.13} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      <Html position={[0, -SKY.earth - 1.4, 0]} center distanceFactor={LABEL_DF} style={{ pointerEvents: "none" }} zIndexRange={[9, 0]}>
        <div data-cosmos-chip="earth" style={{ ...label(200, 11), fontWeight: 800 }}>EARTH</div>
      </Html>
    </group>
  );
});

/* ─────────────────────────── bodies at true longitude ─────────────────────────── */

const Bodies = memo(function Bodies({ sky, wide }: { sky: LiveSky; wide: boolean }) {
  return (
    <group>
      {sky.bodies.map((b) => {
        const r = SKY.planet[b.id];
        const hue = BODY_HUE[b.id];
        const color = new Color().setHSL(hue / 360, 0.75, 0.62);
        const here = ecl(r, b.longitude, b.latitude);
        const onRing = ecl(SKY.ring, b.longitude);
        const spoke = segments([ecl(r + 0.8, b.longitude), onRing], color);
        return (
          <group key={b.id}>
            <lineSegments geometry={spoke}>
              <lineBasicMaterial vertexColors transparent opacity={0.28} blending={AdditiveBlending} depthWrite={false} />
            </lineSegments>
            <mesh position={onRing}>
              <sphereGeometry args={[wide ? 0.55 : 0.8, 8, 8]} />
              <meshBasicMaterial color={color} />
            </mesh>
            <group position={here}>
              <mesh>
                <sphereGeometry args={[BODY_SIZE[b.id] * (wide ? 1 : 1.25), 14, 14]} />
                <meshBasicMaterial color={color} />
              </mesh>
              <mesh>
                <sphereGeometry args={[BODY_SIZE[b.id] * 2.1, 10, 10]} />
                <meshBasicMaterial color={color} transparent opacity={0.14} blending={AdditiveBlending} depthWrite={false} />
              </mesh>
              {/* Phone: the coloured orb and its ring marker carry the true position; the glyph text
                  would crowd the sign names, and the dock list below names every body and degree.
                  Desktop: the glyph label is kept beside its orb. */}
              {wide ? (
                <Html center distanceFactor={LABEL_DF} style={{ pointerEvents: "none" }} zIndexRange={[6, 0]}>
                  <div data-cosmos-chip="body" style={{ ...label(hue, 14), fontWeight: 700, letterSpacing: 0 }}>{b.symbol}</div>
                </Html>
              ) : null}
            </group>
          </group>
        );
      })}
    </group>
  );
});

/* ─────────────────────────── angles on the ring ─────────────────────────── */

const Angles = memo(function Angles({ sky, wide }: { sky: LiveSky; wide: boolean }) {
  if (!sky.angles) return null;
  const marks: Array<{ key: string; lon: number; text: string }> = [
    { key: "asc", lon: sky.angles.ascendant, text: "ASC" },
    { key: "mc", lon: sky.angles.midheaven, text: "MC" },
    { key: "dsc", lon: sky.angles.descendant, text: "DSC" },
    { key: "ic", lon: sky.angles.imumCoeli, text: "IC" },
  ];
  const color = new Color("#ffd27a");
  const horizon = segments([ecl(SKY.ring, sky.angles.ascendant), ecl(SKY.ring, sky.angles.descendant)], color);
  const meridian = segments([ecl(SKY.ring, sky.angles.midheaven), ecl(SKY.ring, sky.angles.imumCoeli)], new Color("#9fe6ff"));
  return (
    <group>
      <lineSegments geometry={horizon}>
        <lineBasicMaterial vertexColors transparent opacity={0.3} blending={AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <lineSegments geometry={meridian}>
        <lineBasicMaterial vertexColors transparent opacity={0.18} blending={AdditiveBlending} depthWrite={false} />
      </lineSegments>
      {marks.map((m) => (
        <group key={m.key} position={ecl(SKY.ring, m.lon)}>
          <mesh>
            <octahedronGeometry args={[1.1, 0]} />
            <meshBasicMaterial color={m.key === "asc" ? "#ffd27a" : "#ffffff"} />
          </mesh>
          {wide ? (
            <Html position={ecl(-7, m.lon)} center distanceFactor={LABEL_DF} style={{ pointerEvents: "none" }} zIndexRange={[7, 0]}>
              <div data-cosmos-chip="angle" style={{ ...label(m.key === "asc" ? 42 : 200, 10), fontWeight: 800 }}>{m.text}</div>
            </Html>
          ) : null}
        </group>
      ))}
    </group>
  );
});

/* ─────────────────────────── constellations ─────────────────────────── */

const Constellations = memo(function Constellations({ at, lean, wide }: { at: number; lean: boolean; wide: boolean }) {
  // Phone: the star figures are drawn simpler and smaller, inside the ring (phoneShell 44), so the outer
  // band stays clear for the sign glyph and name. Desktop keeps the full shell (66) and its names.
  const shell = wide ? SKY.shell : SKY.phoneShell;
  // Recompute at most once an hour: precession moves a star by well under an arcsecond in that time.
  const hour = Math.floor(at / 3600_000);
  const shapes = useMemo(() => zodiacConstellations(new Date(hour * 3600_000)), [hour]);
  const geo = useMemo(() => {
    const pairs: Array<[number, number, number]> = [];
    const colors: Color[] = [];
    for (const c of shapes) {
      const hue = c.id === "Oph" ? 165 : 262;
      const col = new Color().setHSL(hue / 360, 0.55, c.id === "Oph" ? 0.42 : 0.62);
      for (const path of c.lines) for (let i = 0; i + 1 < path.length; i++) {
        pairs.push(ecl(shell, path[i][0], path[i][1]), ecl(shell, path[i + 1][0], path[i + 1][1]));
        colors.push(col, col);
      }
    }
    return segments(pairs, (i) => colors[i]);
  }, [shapes, shell]);
  useEffect(() => () => geo.dispose(), [geo]);

  const stars = useMemo(() => shapes.flatMap((c) => c.stars.map((s) => ({ ...s, oph: c.id === "Oph" }))), [shapes]);
  const mesh = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = mesh.current;
    if (!m) return;
    const o = new Object3D();
    const tint = new Color();
    stars.forEach((s, i) => {
      const p = ecl(shell, s.lon, s.lat);
      o.position.set(p[0], p[1], p[2]);
      o.scale.setScalar(0.28 + Math.max(0, 5.2 - s.mag) * 0.2);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix as Matrix4);
      m.setColorAt(i, tint.set(s.name === "Antares" ? "#ff9a6a" : s.oph ? "#8fe3d0" : "#dfe6ff"));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  }, [stars, shell]);

  return (
    <group>
      <lineSegments geometry={geo}>
        <lineBasicMaterial vertexColors transparent opacity={0.55} blending={AdditiveBlending} depthWrite={false} />
      </lineSegments>
      <instancedMesh ref={mesh} args={[undefined, undefined, stars.length]} key={stars.length}>
        <sphereGeometry args={[1, 6, 6]} />
        <meshBasicMaterial transparent opacity={0.95} blending={AdditiveBlending} depthWrite={false} />
      </instancedMesh>
      {/* Constellation names are desktop detail: on a phone they sit on the sign names.
          The star figures and stars stay at their true longitudes; on the phone they are drawn smaller
          inside the ring so the sign names have a clear band outside. */}
      {wide && shapes.map((c) => {
        // Ophiuchus' figure stands 14° north of the ecliptic and its label would land on top of Earth when seen from
        // above; keep every name near the ring plane (the figure itself stays at its true latitude).
        const p = ecl(SKY.shell + 3, c.centerLon, Math.max(-9, Math.min(9, c.centerLat)));
        return (
          <group key={c.id} position={p}>
            <Html center distanceFactor={LABEL_DF} style={{ pointerEvents: "none" }} zIndexRange={[4, 0]}>
              <div data-cosmos-chip="constellation" style={{ ...label(c.id === "Oph" ? 165 : 262, 9), opacity: 0.72, letterSpacing: "0.04em" }}>
                {c.name.toUpperCase()}
                {c.id === "Oph" ? <div style={{ fontSize: 7, opacity: 0.8 }}>THE 13TH</div> : null}
              </div>
            </Html>
          </group>
        );
      })}
      {!lean && wide && stars.filter((s) => s.name && s.mag <= 1.45).map((s) => (
        <group key={s.name} position={ecl(SKY.shell, s.lon, s.lat)}>
          <Html position={[0, -1.6, 0]} center distanceFactor={LABEL_DF} style={{ pointerEvents: "none" }} zIndexRange={[3, 0]}>
            <div data-cosmos-chip="star" style={{ ...label(215, 8), opacity: 0.8, letterSpacing: "0.04em" }}>{s.name}</div>
          </Html>
        </group>
      ))}
    </group>
  );
});

/* ─────────────────────────── focus probe ─────────────────────────── */

function FocusProbe({ backdrop }: { backdrop: React.RefObject<Group | null> }) {
  const { camera } = useThree();
  const last = useRef(0);
  const fwd = useRef(new Vector3());
  useFrame(() => {
    const t = performance.now();
    if (t - last.current < 250) return;
    last.current = t;
    const dx = camera.position.x - ZODIAC_CENTER.x, dy = camera.position.y - ZODIAC_CENTER.y, dz = camera.position.z - ZODIAC_CENTER.z;
    // "Near" means close AND looking at it: the origin is only ~135 units away, and the core view must not
    // raise the zodiac readout.
    const dist = Math.hypot(dx, dy, dz);
    camera.getWorldDirection(fwd.current);
    const facing = dist > 0 && (-(dx * fwd.current.x + dy * fwd.current.y + dz * fwd.current.z)) / dist > 0.8;
    const near = dist < FOCUS_DISTANCE && facing;
    setZodiacFocus(near);
    if (backdrop.current) backdrop.current.visible = near;
  });
  useEffect(() => () => setZodiacFocus(false), []);
  return null;
}

/* ─────────────────────────── the whole sky ─────────────────────────── */

export default function ZodiacSky({ lean = false }: { lean?: boolean }) {
  const sky = useLiveSky();
  const backdrop = useRef<Group>(null);
  const wide = typeof window !== "undefined" && window.innerWidth >= 720;
  return (
    <group position={[ZODIAC_CENTER.x, ZODIAC_CENTER.y, ZODIAC_CENTER.z]} name="zodiac-sky">
      <FocusProbe backdrop={backdrop} />
      {/* Deep-space backdrop, only while the camera is near the zodiac: on a phone the Cosmos canvas
          sits over the DOM sky, so without it the ring would float over a sunset gradient. */}
      <group ref={backdrop} visible={false}>
        <mesh renderOrder={-100}>
          <sphereGeometry args={[FOCUS_DISTANCE * 1.02, 24, 16]} />
          <meshBasicMaterial color="#04061a" side={BackSide} transparent opacity={0.97} depthWrite={false} />
        </mesh>
      </group>
      <SignRing wide={wide} />
      <Constellations at={sky.at} lean={lean} wide={wide} />
      <Earth sky={sky} />
      <Bodies sky={sky} wide={wide} />
      <Angles sky={sky} wide={wide} />
      {wide ? (
        <Html position={[0, SKY.shell + 14, 0]} center distanceFactor={LABEL_DF} style={{ pointerEvents: "none" }} zIndexRange={[8, 0]}>
          <div data-cosmos-chip="zodiac-title" style={{ ...label(200, 11), letterSpacing: "0.28em" }}>✦ ZODIAC ✦</div>
        </Html>
      ) : null}
    </group>
  );
}
