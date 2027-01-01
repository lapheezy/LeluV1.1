/**
 * ==========================================================
 * MOTION PANEL — choose a body, see how it moves, change it
 *
 * Plain React, inline styles, every control at least 40 px high.
 * The panel never keeps its own copy of the motion: it reads the
 * body from the store and sends commands back to it.
 * ==========================================================
 */

import React, { useEffect, useState, useSyncExternalStore } from "react";
import { motionStore, type MotionStore } from "../../../../core/cosmos/motion/MotionStore";
import {
  followBody,
  followedBody,
  subscribeFollow,
} from "../../../../core/cosmos/motion/follow";
import type { MotionMode } from "../../../../core/cosmos/motion/MotionEngine";
import RegionList from "./RegionList";
import { flyThere, sceneOpen } from "./flyThere";
import { NEIGHBOUR_SYSTEMS } from "./NeighbourSystems";
import { usePhoneBudget } from "../phoneBudget";
import type { Vec3 } from "../../../../core/cosmos/motion/kinematics";
import {
  DEFAULT_FORM,
  commandFromForm,
  describeArrival,
  describeMotion,
  type MotionForm,
} from "../../../../core/cosmos/motion/motionForm";

// The neighbour systems come from their own list, never typed again here.
const NEIGHBOURS = NEIGHBOUR_SYSTEMS.map((system) => ({
  id: system.id,
  label: `Solar system ${system.id.slice("solar-system-".length)}`,
  home: system.home,
  follow: 45 * system.scale,
}));

export const HOMES: Record<string, Vec3> = {
  "great-core": { x: 0, y: 1.15, z: 0 },
  core: { x: 0, y: 0, z: -25 },
  "solar-system": { x: 60, y: -5, z: -50 },
  "zodiac-signs": { x: 0, y: 0, z: -30 },
  zodiac: { x: 100, y: 10, z: -90 },
  ...Object.fromEntries(NEIGHBOURS.map((n) => [n.id, n.home])),
};

// How far the camera stands from each body when it follows it, so the
// whole object fits in the picture.
export const FOLLOW_DISTANCES: Record<string, number> = {
  "great-core": 8,
  core: 12,
  "solar-system": 45,
  "zodiac-signs": 40,
  zodiac: 140,
  ...Object.fromEntries(NEIGHBOURS.map((n) => [n.id, n.follow])),
};

const OBJECTS: { id: string; label: string }[] = [
  { id: "great-core", label: "Great Core" },
  { id: "core", label: "LÉLU Core, farther out" },
  { id: "solar-system", label: "Solar system" },
  ...NEIGHBOURS.map((n) => ({ id: n.id, label: n.label })),
  { id: "zodiac-signs", label: "Zodiac wheel" },
  { id: "zodiac", label: "Zodiac observatory" },
];

// What the phone's scene does not draw, so the phone's list leaves it out.
const PHONE_HIDDEN = new Set<string>(NEIGHBOURS.map((n) => n.id));

/* The wheel of the signs and the observatory are one object now (ZodiacSky):
 * whichever name a person picks, the one real wheel is what moves. */
const DRAWN_AS: Record<string, string> = { "zodiac-signs": "zodiac" };

const MODES: { id: MotionMode; label: string }[] = [
  { id: "still", label: "Still" },
  { id: "cruise", label: "Cruise" },
  { id: "orbit", label: "Orbit" },
  { id: "drift", label: "Drift" },
  { id: "highspeed", label: "High speed" },
  { id: "lightspeed", label: "Light speed" },
  { id: "cinematic", label: "Cinematic" },
];

interface Field {
  key: keyof MotionForm;
  label: string;
  min: number;
  max: number;
  step: number;
}

const SPEED: Field = { key: "speed", label: "Speed", min: 0, max: 50, step: 0.5 };
const ACCEL: Field = { key: "acceleration", label: "Acceleration", min: 0.1, max: 20, step: 0.1 };
const HEADING: Field = { key: "heading", label: "Heading", min: 0, max: 360, step: 1 };
const CLIMB: Field = { key: "climb", label: "Climb", min: -90, max: 90, step: 1 };
const DISTANCE: Field = { key: "distance", label: "Distance", min: 0, max: 500, step: 1 };

const FIELDS: Record<MotionMode, Field[]> = {
  still: [],
  cruise: [SPEED, ACCEL, HEADING, CLIMB, DISTANCE],
  orbit: [
    { key: "semiMajor", label: "Semi-major axis", min: 1, max: 200, step: 1 },
    { key: "eccentricity", label: "Eccentricity", min: 0, max: 0.9, step: 0.01 },
    { key: "inclination", label: "Inclination", min: 0, max: 180, step: 1 },
    { key: "period", label: "Period", min: 1, max: 600, step: 1 },
  ],
  drift: [SPEED, HEADING, CLIMB],
  highspeed: [SPEED, ACCEL, HEADING, CLIMB, DISTANCE],
  lightspeed: [
    { key: "beta", label: "Share of light speed", min: 0, max: 0.99, step: 0.01 },
    HEADING,
    CLIMB,
    DISTANCE,
  ],
  cinematic: [
    { key: "multiplier", label: "Multiplier", min: 0, max: 100, step: 1 },
    HEADING,
    CLIMB,
  ],
};

const ROW: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  marginBottom: 8,
};
const LABEL: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
  fontSize: 13,
  minHeight: 40,
};
const CONTROL: React.CSSProperties = {
  minHeight: 40,
  fontSize: 14,
  padding: "0 8px",
  boxSizing: "border-box",
  background: "rgba(255,255,255,0.08)",
  color: "inherit",
  border: "1px solid rgba(255,255,255,0.25)",
  borderRadius: 8,
};
const BUTTON: React.CSSProperties = {
  minHeight: 40,
  minWidth: 40,
  padding: "0 12px",
  fontSize: 14,
  cursor: "pointer",
  background: "rgba(255,255,255,0.08)",
  color: "inherit",
  border: "1px solid rgba(255,255,255,0.25)",
  borderRadius: 8,
};
// The open list of a select is drawn by the browser, so each option needs a
// dark colour of its own to stay readable.
const OPTION: React.CSSProperties = { color: "#111" };

export interface MotionPanelProps {
  store?: MotionStore;
  onClose?: () => void;
}

export default function MotionPanel({ store = motionStore(), onClose }: MotionPanelProps) {
  const [picked, setPicked] = useState<string>("great-core");
  const [form, setForm] = useState<MotionForm>(DEFAULT_FORM);
  const [alert, setAlert] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const followed = useSyncExternalStore(subscribeFollow, followedBody, followedBody);
  const phone = usePhoneBudget();
  const objects = phone ? OBJECTS.filter((o) => !PHONE_HIDDEN.has(o.id)) : OBJECTS;
  // A body the phone does not offer falls back to the Great Core.
  const shown = objects.some((o) => o.id === picked) ? picked : "great-core";
  const chosen = DRAWN_AS[shown] ?? shown;

  // Every body is registered before it is used, so the store knows all three
  // as soon as the panel is drawn once (engine.add is idempotent).
  for (const o of objects) store.body(o.id, HOMES[o.id]);

  const home = HOMES[chosen] ?? HOMES.core;
  const state = store.body(chosen, home);

  // Twice a second the store is moved on and the sentence is recomputed from
  // the live state. The scene behind the panel draws no frames, so the panel
  // itself keeps the clock going while it is open.
  useEffect(() => {
    const timer = setInterval(() => {
      store.tick(Date.now());
      setTick((n) => n + 1);
    }, 500);
    return () => clearInterval(timer);
  }, [store]);

  const setField = (key: keyof MotionForm, value: number) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const report = (res: { ok: boolean; reason: string }) => {
    setAlert(res.ok ? null : res.reason || "command refused");
  };

  const go = () => {
    const current = store.body(chosen, home);
    report(store.command(chosen, commandFromForm(form, current)));
  };

  const togglePause = () => {
    const current = store.body(chosen, home);
    report(current.paused ? store.resume(chosen) : store.pause(chosen));
  };

  const returnHome = () => {
    report(
      store.command(chosen, {
        mode: "cruise",
        destination: { x: home.x, y: home.y, z: home.z },
        speed: 20,
        acceleration: 5,
      }),
    );
  };

  const toggleFollow = () => {
    if (followed === chosen) {
      followBody(null);
    } else {
      followBody(chosen, FOLLOW_DISTANCES[chosen] ?? 12);
    }
  };

  const cameraHome = () => {
    followBody(null);
    flyThere({ x: 0, y: 0, z: 6.8 }, { x: 0, y: 0, z: 0 });
    // On a phone the scene is unmounted while the panel is open, so nobody
    // hears the flight: close the panel and let the scene come back to it.
    if (!sceneOpen()) onClose?.();
  };

  const setTime = (value: number) => {
    report(store.setTimeScale(chosen, value));
  };

  const fields = FIELDS[form.mode] ?? [];

  return (
    <section
      aria-label="Motion controls"
      style={{ padding: 12, paddingBottom: 96, fontSize: 14 }}
    >
      <div style={ROW}>
        <label style={LABEL}>
          Object
          <select
            aria-label="Object"
            value={shown}
            onChange={(e) => {
              setPicked(e.target.value);
              setAlert(null);
            }}
            style={CONTROL}
          >
            {objects.map((o) => (
              <option key={o.id} value={o.id} style={OPTION}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p role="status" style={{ margin: "0 0 8px", minHeight: 20 }}>
        {describeMotion(state)}
      </p>

      <p aria-label="Arrival" style={{ margin: "0 0 8px", minHeight: 20 }}>
        {describeArrival(state)}
      </p>

      <div style={ROW}>
        <label style={LABEL}>
          Motion mode
          <select
            aria-label="Motion mode"
            value={form.mode}
            onChange={(e) =>
              setForm((prev) => ({ ...prev, mode: e.target.value as MotionMode }))
            }
            style={CONTROL}
          >
            {MODES.map((m) => (
              <option key={m.id} value={m.id} style={OPTION}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {fields.map((f) => (
        <div style={ROW} key={String(f.key)}>
          <label style={LABEL}>
            {f.label}
            <input
              type="range"
              aria-label={f.label}
              min={f.min}
              max={f.max}
              step={f.step}
              value={Number(form[f.key])}
              onChange={(e) => setField(f.key, Number(e.target.value))}
              style={CONTROL}
            />
            <span>{String(form[f.key])}</span>
          </label>
        </div>
      ))}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <button type="button" onClick={go} style={BUTTON}>
          Go
        </button>
        <button type="button" onClick={togglePause} style={BUTTON}>
          {state.paused ? "Resume" : "Pause"}
        </button>
        <button type="button" onClick={returnHome} style={BUTTON}>
          Return home
        </button>
        <button
          type="button"
          onClick={toggleFollow}
          aria-pressed={followed === chosen}
          style={BUTTON}
        >
          {followed === chosen ? "Stop following" : "Follow"}
        </button>
        <button type="button" onClick={cameraHome} style={BUTTON}>
          Camera home
        </button>
        {onClose ? (
          <button type="button" onClick={onClose} style={BUTTON}>
            Close
          </button>
        ) : null}
      </div>

      <div style={ROW}>
        <label style={LABEL}>
          Turning
          <input
            type="range"
            aria-label="Turning"
            min={-180}
            max={180}
            step={1}
            value={Math.round((state.spin.rate * 180) / Math.PI)}
            onChange={(e) =>
              report(
                store.setSpin(chosen, {
                  axis: { x: 0, y: 1, z: 0 },
                  rate: (Number(e.target.value) * Math.PI) / 180,
                }),
              )
            }
            style={CONTROL}
          />
          <span>{Math.round((state.spin.rate * 180) / Math.PI)} degrees per second</span>
        </label>
      </div>

      <div style={ROW}>
        <label style={LABEL}>
          Time
          <input
            type="range"
            aria-label="Time"
            min={0}
            max={10}
            step={0.1}
            value={state.timeScale}
            onChange={(e) => setTime(Number(e.target.value))}
            style={CONTROL}
          />
          <span>{state.timeScale}</span>
        </label>
      </div>

      {alert ? (
        <p role="alert" style={{ color: "#b00020", margin: 0 }}>
          {alert}
        </p>
      ) : null}
      <RegionList onGone={onClose} />
    </section>
  );
}
