/**
 * ==========================================================
 * LÉLU HOME — STILL EARTH + CORE (NO WebGL)
 *
 * On a phone or a software rasteriser the 3D world canvas is not
 * mounted (it cost seconds of main-thread time and drew nothing).
 * The home still has to show the ONE body: Earth from the repo's
 * Earth map, with the Core's luminous orbital rings around it.
 *
 * Everything here is a still picture:
 *   - earthStillGlobe.webp is the repo's own map
 *     (PlanetTextures.earthSurfacePixels + cloudPixels, 512 px),
 *     projected onto a sphere and lit with the same daylight,
 *     clouds and blue atmosphere rim as GenesisCoreMaterial. It is
 *     baked once and inlined, so no WebGL, no worker and no network
 *     request are needed for the first screen.
 *   - the rings reuse the CoreOrbitalRings colours and the Core
 *     palette (uCoreColor #009CFF, uGlowColor #4BD9FF), drawn as
 *     one static SVG with gradients — no filters, no animation.
 *
 * The whole picture is one button at the same centre and size as the
 * old 3D tap target, so tap-the-core still opens Chat Universe and
 * CoreHoldGesture still sees a hold-to-voice over it.
 * ==========================================================
 */

import { memo } from "react";
import { useGenesisState } from "../GenesisCore";
import { setUniverseOpen, useUniverseOpen } from "../chat/universe/universeOpen";
import earthStillGlobe from "./earthStillGlobe.webp?inline";

/* CoreOrbitalRings.RING_SEEDS colours, in the order the 3D rings use. */
const RINGS = [
  { rx: 154, ry: 54, rotate: -20, color: "#7df9ff", width: 2.0, opacity: 0.58 },
  { rx: 168, ry: 58, rotate: 24, color: "#38bdf8", width: 1.8, opacity: 0.5 },
  { rx: 182, ry: 64, rotate: -52, color: "#c084fc", width: 1.5, opacity: 0.44 },
  { rx: 148, ry: 40, rotate: 56, color: "#f472b6", width: 1.4, opacity: 0.42 },
] as const;

/* Tiny static sparks on the rings; positions are in the 400×400 viewBox. */
const SPARKS = [
  { x: 301, y: 127, r: 2.3, color: "#e0fbff" },
  { x: 82, y: 276, r: 2.1, color: "#fbcfe8" },
  { x: 247, y: 328, r: 1.9, color: "#bae6fd" },
  { x: 116, y: 162, r: 1.8, color: "#e9d5ff" },
  { x: 332, y: 242, r: 1.7, color: "#a5f3fc" },
] as const;

function StillEarthCore() {
  const { openPanel } = useGenesisState();
  const universeOpen = useUniverseOpen();

  return (
    <button
      type="button"
      aria-label="Open chat as the Core does"
      data-lelu-core-tap=""
      data-lelu-still-earth=""
      onClick={() => {
        if (universeOpen) {
          setUniverseOpen(false);
          return;
        }
        /*
         * Set the shared open flag as well as sending the normal open event.
         * The still is ready with the first screen, while the Chat Universe
         * and its listener load a chunk later; an event alone sent on that
         * first tap had no listener yet and was lost (measured). The flag is
         * read by GenesisInterface and ChatUniverse, so the same tap opens
         * the Universe from the first frame on.
         */
        openPanel("chat");
        setUniverseOpen(true);
      }}
      style={{
        position: "absolute",
        left: "50%",
        top: "42%",
        transform: "translate(-50%, -50%)",
        width: "min(90vw, 360px)",
        aspectRatio: "1 / 1",
        border: 0,
        padding: 0,
        borderRadius: "50%",
        background: "transparent",
        cursor: "pointer",
        outlineOffset: 6,
      }}
    >
      {/* Soft Core halo behind the body. SVG gradient, not a CSS blur. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        <defs>
          <radialGradient id="lelu-still-core-halo" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#4BD9FF" stopOpacity="0.34" />
            <stop offset="44%" stopColor="#38bdf8" stopOpacity="0.24" />
            <stop offset="62%" stopColor="#7df9ff" stopOpacity="0.14" />
            <stop offset="78%" stopColor="#c084fc" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="200" cy="200" r="196" fill="url(#lelu-still-core-halo)" />
      </svg>

      {/* The Earth still: repo Earth map projected to a lit sphere. */}
      <img
        src={earthStillGlobe}
        alt=""
        aria-hidden="true"
        draggable={false}
        decoding="sync"
        width={512}
        height={512}
        data-lelu-still-earth-globe=""
        style={{
          position: "absolute",
          left: "50%",
          top: "50%",
          width: "68%",
          height: "68%",
          transform: "translate(-50%, -50%)",
          borderRadius: "50%",
          pointerEvents: "none",
          userSelect: "none",
        }}
      />

      {/* The Core look: the same four ring colours as CoreOrbitalRings. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 400 400"
        style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}
      >
        <defs>
          <linearGradient id="lelu-still-core-rim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.85" />
            <stop offset="45%" stopColor="#7df9ff" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#4BD9FF" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <circle cx="200" cy="200" r="137" fill="none" stroke="url(#lelu-still-core-rim)" strokeWidth="1.6" />
        {RINGS.map((ring) => (
          <g key={ring.color} transform={`rotate(${ring.rotate} 200 200)`}>
            <ellipse
              cx="200"
              cy="200"
              rx={ring.rx}
              ry={ring.ry}
              fill="none"
              stroke={ring.color}
              strokeWidth={ring.width}
              strokeOpacity={ring.opacity}
            />
          </g>
        ))}
        <ellipse
          cx="200"
          cy="200"
          rx="190"
          ry="72"
          transform="rotate(10 200 200)"
          fill="none"
          stroke="#bae6fd"
          strokeWidth="1"
          strokeOpacity="0.24"
          strokeDasharray="2 7"
        />
        {SPARKS.map((spark) => (
          <g key={`${spark.x}-${spark.y}`}>
            <circle cx={spark.x} cy={spark.y} r={spark.r * 3} fill={spark.color} fillOpacity="0.16" />
            <circle cx={spark.x} cy={spark.y} r={spark.r} fill={spark.color} />
          </g>
        ))}
      </svg>
    </button>
  );
}

export default memo(StillEarthCore);
