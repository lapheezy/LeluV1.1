/**
 * Round 13: what a living world grows, on the canvas over its stage. Every being is a real record of its form's life
 * (AliveEngine / aliveTheme): it is born, grows, drifts, turns, fades and dies; its young are like it but not equal.
 * Nothing here is a loop replay — the population and the season move on for good.
 *
 * Round 14: they belong to the place. A being has a distance; what stands on the ground stands where the stage's own
 * camera would put it, at the size it has from there, with a shadow under it; far ones are smaller and paler and lie
 * behind near ones. Each form moves in its own way. The pictures are painted once (beingSprites), so a frame is a few
 * dozen drawImage calls, and a phone gets fewer of them.
 */
import { useEffect, useRef } from "react";
import AliveEngine from "../../../../core/environment/AliveEngine";
import { presenceOf, stageOf, type Being } from "../../../../core/environment/aliveTheme";
import { hexToLab, hueOf } from "../../../../core/environment/color";
import type { Form } from "../../../../core/environment/forms";
import EnvironmentEngine from "../../../../core/environment/EnvironmentEngine";
import { GLOWS, HUES, MID, R, shadowSprite, SPRITE, spriteOf, STANDS, type Pen } from "./beingSprites";
import { isPhone } from "./environmentDevice";
import useEnvironment from "./useEnvironment";

/** The stage's camera (WorldStage CameraRig): it looks 0.13 rad up, 55 degrees tall, about 7 units above the ground. */
const PITCH = 0.13, TALL = 2 * Math.tan((55 * Math.PI) / 360), EYE = 7;
/** Where the ground is on screen at a distance (share of the height), and how many pixels a unit has there. */
const groundAt = (d: number) => 0.5 + Math.tan(PITCH + Math.atan(EYE / d)) / TALL;

export default function AliveLayer() {
  const { shown } = useEnvironment();
  const canvas = useRef<HTMLCanvasElement>(null);
  const form = (shown?.geometry.form ?? null) as Form | null;

  useEffect(() => {
    // Kept on the processor: a few dozen small stamps take it about a millisecond, while on the graphics card they
    // queued up in front of the stage's own picture (Matrix: 96 ms a frame with them, 31 without; measured).
    const c = canvas.current, g = c?.getContext("2d", { willReadFrequently: true });
    if (!c || !g || !form) return;
    const alive = AliveEngine.getInstance(), life = alive.life("cosmos", form), phone = isPhone(), most = phone ? 16 : 28;
    let raf = 0, last = 0, lastHue = -1e9, hue = 220;
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      // Fifteen to twenty pictures a second are enough for drifting leaves, and leave the other frames to the stage.
      if (t - last < (phone ? 64 : 48) || document.hidden) return;
      last = t;
      const w = innerWidth, h = innerHeight, dpr = Math.min(1.25, window.devicePixelRatio || 1), W = Math.round(w * dpr), H = Math.round(h * dpr);
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      if (t - lastHue > 1000) {
        lastHue = t;
        const eng = EnvironmentEngine.getInstance().getView().shown;
        if (eng) hue = hueOf(hexToLab(alive.palette("cosmos", eng.palette).accent));
      }
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      // Far to near, so that near ones stand in front.
      const seen = life.beings.slice(-most).sort((a, b) => b.z - a.z);
      for (const b of seen) place(g, b, form, w, h, hue, alive.still ? 0 : t / 1000);
      g.setTransform(1, 0, 0, 1, 0, 0);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [form]);

  if (!form) return null;
  return <canvas ref={canvas} data-alive-beings={form} aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />;
}

function place(g: Pen, b: Being, form: Form, w: number, h: number, worldHue: number, t: number) {
  const stage = stageOf(b), pres = presenceOf(b);
  if (pres <= 0.02) return;
  const [own, spread] = HUES[form], picture = spriteOf(form, (own ?? worldHue) + b.hue * spread, b.shape);
  const stands = STANDS.has(form), d = stands ? 21 + b.z * 46 : 15 + b.z * 42, unit = h / (TALL * d);
  // Height in the world's own units: a shoot is knee-high from here, a leaf a hand wide. Size never depends on the window's shape.
  const size = (stands ? 1.0 : 0.62) * (0.55 + 0.5 * b.size) * (0.35 + 0.65 * stage) * unit, k = size / R;
  const beat = t * (0.8 + b.shape * 0.7) + b.id * 1.7;
  let x = w * (0.5 + b.x * 0.52), y = stands ? h * groundAt(d) : h * (1 - b.y * 0.92), turn = b.angle, sx = 1, sy = 1, skew = 0;
  switch (form) {
    case "fluid": { const p = Math.sin(beat * 1.9); sx = 1 + 0.11 * p; sy = 1 - 0.13 * p; y -= p * size * 0.14; turn = Math.sin(beat * 0.5) * 0.2; skew = Math.sin(beat * 0.9) * 0.14; break; } // the bell pumps and glides
    case "branching": turn = 0; skew = Math.sin(beat * 0.7) * 0.07 + Math.sin(beat * 1.9) * 0.02; sy = 0.4 + 0.6 * stage; break; // rooted, the wind takes the top
    case "petal": turn = 0; skew = Math.sin(beat * 0.9) * 0.10; sx = 0.6 + 0.4 * stage; break; // nods on its stem, opens as it grows
    case "crystalline": turn = b.angle + t * 0.05 * (b.shape - 0.5); sx = 0.55 + 0.45 * Math.abs(Math.cos(beat * 0.35)); break; // turns in the light as it sinks
    case "circuit": turn = 0; break; // stands; only its window pulses (below)
    case "handdrawn": { const take = Math.floor(t * 5) + b.id; turn = (b.shape - 0.5) * 0.5 + Math.sin(take * 2.1) * 0.035; x += Math.sin(take * 3.3) * 0.8; break; } // redrawn five times a second
    case "neutral": turn = 0; sx = sy = 0.85 + 0.15 * Math.sin(beat * 2); break;
    case "molten": x += Math.sin(beat * 2.3) * size * 0.5; turn = beat * 0.6; sx = sy = 0.88 + 0.12 * Math.sin(beat * 7.0); break; // tumbles in hot air and flickers
    case "code": turn = 0; x = Math.round(x / 18) * 18; y = Math.round(y / 18) * 18; break; // keeps to its column
    case "sprayed": { const side = Math.max(-1, Math.min(1, b.x * 1.4)); turn = 0; sx = 1 - Math.abs(side) * 0.45; g.globalAlpha = 1; skew = 0; g.save(); g.transform(1, -side * 0.28, 0, 1, 0, side * 0.28 * x); stamp(g, picture, x, y, k * sx, k * Math.min(1, 0.5 + stage), 0, 0, pres * (1 - b.z * 0.3)); g.restore(); return; } // lies on the wall, which runs away from us
    case "plumed": sx = Math.cos(beat * 0.8) * 0.75 + 0.25; x += Math.sin(beat * 0.8) * size * 0.9; turn = Math.sin(beat * 0.8) * 0.7; break; // rocks down like a feather
    case "chromed": { const p = Math.sin(beat * 1.6); sx = 1 + 0.07 * p; sy = 1 - 0.07 * p; turn = 0; break; } // heavy liquid, quivering
    case "inked": sx = Math.cos(beat * 1.5); sy = 0.8 + 0.2 * Math.sin(beat * 1.1); x += Math.sin(beat * 0.75) * size * 1.5; turn = b.angle + Math.sin(beat * 0.75) * 0.9; break; // flips over and over, swinging from side to side
    case "mirrored": sx = Math.cos(beat * 0.3) * 0.8 + (Math.cos(beat * 0.3) < 0 ? -0.2 : 0.2); turn = b.angle * 0.12; break; // turns about its own upright
  }
  const far = 1 - b.z * 0.42;
  if (stands) {
    // Contact shadow: dark where it touches, thrown to the lower right, away from the light.
    const s = shadowSprite(), sw = size * (form === "circuit" ? 2.5 : 1.15 * (0.5 + 0.5 * stage)), sh = sw * 0.30;
    g.globalAlpha = pres * far; g.drawImage(s, x - sw * 0.42, y - sh * 0.5, sw, sh);
    if (form !== "circuit") { g.globalAlpha = pres * far * 0.5; g.drawImage(s, x - sw * 0.1, y - sh * 0.45, sw * 1.5, sh * 0.9); }
    y -= size * (form === "circuit" ? 0.85 : 1.5) * (form === "circuit" ? 1 : sy); // from its foot to the middle of its picture
  }
  if (GLOWS.has(form)) g.globalCompositeOperation = "lighter";
  stamp(g, picture, x, y, k * sx, k * sy, turn, skew, pres * far * (form === "circuit" ? 0.8 + 0.2 * Math.sin(beat * 3) : 1));
  g.globalCompositeOperation = "source-over";
}
/** One picture: turned about its middle, or leaning from its foot. */
function stamp(g: Pen, picture: HTMLCanvasElement, x: number, y: number, kx: number, ky: number, turn: number, skew: number, alpha: number) {
  g.save();
  g.globalAlpha = Math.max(0, Math.min(1, alpha));
  g.translate(x, y); if (turn) g.rotate(turn);
  if (skew) { const foot = 66 * ky; g.transform(1, 0, -skew, 1, skew * foot, 0); }
  g.scale(kx, ky);
  g.drawImage(picture, -MID, -MID, SPRITE, SPRITE);
  g.restore();
}
