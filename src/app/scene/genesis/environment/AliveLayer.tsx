/**
 * Round 13: what a living world grows, on the canvas over its stage. Every being is a real record of its form's life
 * (AliveEngine / aliveTheme): it is born, grows, drifts, turns, fades and dies; its young are like it but not equal.
 * Nothing here is a loop replay — the population and the season move on for good.
 */
import { useEffect, useRef } from "react";
import AliveEngine from "../../../../core/environment/AliveEngine";
import { ALTER, presenceOf, stageOf, type Being } from "../../../../core/environment/aliveTheme";
import { hexToLab, hueOf } from "../../../../core/environment/color";
import type { Form } from "../../../../core/environment/forms";
import EnvironmentEngine from "../../../../core/environment/EnvironmentEngine";
import useEnvironment from "./useEnvironment";

export default function AliveLayer() {
  const { shown } = useEnvironment();
  const canvas = useRef<HTMLCanvasElement>(null);
  const form = (shown?.geometry.form ?? null) as Form | null;

  useEffect(() => {
    const c = canvas.current, g = c?.getContext("2d");
    if (!c || !g || !form) return;
    const alive = AliveEngine.getInstance();
    let raf = 0, last = 0, hue = 220;
    const life = alive.life("cosmos", form), alter = ALTER[form];
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const w = innerWidth, h = innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      if (t - last < 33) return;
      last = t;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      const eng = EnvironmentEngine.getInstance().getView().shown;
      if (eng) {
        const p = alive.palette("cosmos", eng.palette);
        const h1 = hueOf(hexToLab(p.accent)), h2 = hueOf(hexToLab(p.accent2));
        hue = (h1 + ((h2 - h1 + 540) % 360 - 180) * 0.5 + 360) % 360;
      }
      const light = 62 + life.light * 12, base = hue + life.hue * 26;
      const unit = Math.min(w, h) / 100;
      for (const b of life.beings) drawBeing(g, b, form, w, h, unit, base, light, life.breath, alter.hue);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [form]);

  if (!form) return null;
  return <canvas ref={canvas} data-alive-beings={form} aria-hidden style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }} />;
}

function drawBeing(g: CanvasRenderingContext2D, b: Being, form: Form, w: number, h: number, unit: number, baseHue: number, light: number, breath: number, hueTurn: number) {
  const x = w * (0.5 + b.x * 0.46), y = h * (1 - b.y * 0.92), pres = presenceOf(b) * (0.55 + 0.45 * stageOf(b));
  if (pres <= 0.01) return;
  const size = Math.max(5, b.size * unit * 1.35) * (0.55 + 0.65 * stageOf(b));
  const hue = (baseHue + b.hue * 46 + hueTurn * 0.08 + 360) % 360, sat = 72 + b.shape * 22;
  const alpha = Math.min(1, pres) * 0.72;
  const fill = `hsla(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${light.toFixed(0)}%, ${alpha.toFixed(3)})`;
  const soft = `hsla(${hue.toFixed(0)}, ${sat.toFixed(0)}%, ${Math.min(88, light + 18).toFixed(0)}%, ${(alpha * 0.45).toFixed(3)})`;
  g.save();
  g.translate(x, y);
  g.globalCompositeOperation = form === "molten" || form === "fluid" || form === "code" ? "lighter" : "source-over";
  g.rotate(b.angle);
  switch (form) {
    case "fluid": { // a plankton bell with trailing threads
      g.fillStyle = soft; g.beginPath(); g.arc(0, 0, size, Math.PI, 0); g.closePath(); g.fill();
      g.strokeStyle = fill; g.lineWidth = Math.max(0.8, size * 0.1);
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * size * 0.32, 0); g.quadraticCurveTo(i * size * 0.32 + Math.sin(size + i) * size * 0.4, size * 0.9, i * size * 0.26, size * (1.7 + 0.3 * Math.sin(size * 0.2 + i))); g.stroke(); }
      g.fillStyle = fill; g.beginPath(); g.arc(0, -size * 0.3, size * 0.24, 0, 6.283); g.fill(); break;
    }
    case "branching": { // a sprig with leaves
      const grow = 0.7 + 0.3 * stageOf(b);
      g.strokeStyle = fill; g.lineWidth = Math.max(1, size * 0.14); g.beginPath(); g.moveTo(0, size * 0.9); g.lineTo(0, -size * grow); g.stroke();
      g.fillStyle = fill;
      for (let i = 0; i < 4; i++) { const ly = size * (0.5 - i * 0.38) * grow, dir = i % 2 ? 1 : -1; g.beginPath(); g.ellipse(dir * size * 0.55, ly, size * 0.55, size * 0.2, dir * 0.6, 0, 6.283); g.fill(); }
      break;
    }
    case "petal": { // a blossom of five petals
      g.fillStyle = soft;
      for (let i = 0; i < 5; i++) { g.save(); g.rotate(b.angle + (i * 6.283) / 5 + breath * 0.04); g.beginPath(); g.ellipse(0, -size * 0.72, size * 0.46, size * 0.78, 0, 0, 6.283); g.fill(); g.restore(); }
      g.fillStyle = fill; g.beginPath(); g.arc(0, 0, size * 0.3, 0, 6.283); g.fill(); break;
    }
    case "crystalline": { // an ice star growing arm by arm
      g.strokeStyle = fill; g.lineWidth = Math.max(0.8, size * 0.09); g.lineCap = "round";
      const arms = 3 + Math.floor(b.shape * 3);
      for (let i = 0; i < arms; i++) { g.save(); g.rotate((i * 6.283) / arms); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -size); g.moveTo(0, -size * 0.55); g.lineTo(size * 0.26, -size * 0.78); g.moveTo(0, -size * 0.55); g.lineTo(-size * 0.26, -size * 0.78); g.stroke(); g.restore(); }
      g.fillStyle = soft; g.beginPath(); g.arc(0, 0, size * 0.22, 0, 6.283); g.fill(); break;
    }
    case "circuit": { // a chip pad with its traces
      g.strokeStyle = fill; g.lineWidth = Math.max(0.8, size * 0.1);
      g.beginPath(); g.moveTo(-size, 0); g.lineTo(-size * 0.3, 0); g.lineTo(-size * 0.3, -size * 0.4); g.moveTo(size, 0); g.lineTo(size * 0.3, 0); g.lineTo(size * 0.3, size * 0.4); g.stroke();
      g.fillStyle = soft; const s = size * 0.55; g.fillRect(-s, -s, s * 2, s * 2);
      g.strokeStyle = fill; g.strokeRect(-s, -s, s * 2, s * 2);
      g.fillStyle = fill; g.beginPath(); g.arc(0, 0, size * 0.2, 0, 6.283); g.fill(); break;
    }
    case "handdrawn": { // a wandering pen mark
      g.strokeStyle = fill; g.lineWidth = Math.max(1, size * 0.1); g.lineJoin = "round"; g.beginPath();
      for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + b.angle, r = size * (0.55 + 0.4 * Math.sin(i * 2.3 + b.shape * 9)); const px = Math.cos(a) * r, py = Math.sin(a) * r; if (i) g.lineTo(px, py); else g.moveTo(px, py); }
      g.stroke(); break;
    }
    case "neutral": { // a sparkle
      g.fillStyle = fill; g.beginPath();
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, r = i % 2 ? size * 0.28 : size; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill(); break;
    }
    case "molten": { // a glowing ember trailing drips
      const grad = g.createRadialGradient(0, 0, 0, 0, 0, size * 1.8);
      grad.addColorStop(0, `hsla(${(hue).toFixed(0)}, 100%, 82%, ${(alpha).toFixed(3)})`);
      grad.addColorStop(0.45, `hsla(${((hue + 24) % 360).toFixed(0)}, 96%, 56%, ${(alpha * 0.65).toFixed(3)})`);
      grad.addColorStop(1, "hsla(20, 100%, 50%, 0)");
      g.fillStyle = grad; g.beginPath(); g.arc(0, 0, size * 1.8, 0, 6.283); g.fill();
      g.fillStyle = fill; g.beginPath(); g.ellipse(0, -size * 0.2, size * 0.34, size * 0.66, 0, 0, 6.283); g.fill(); break;
    }
    case "code": { // a falling glyph
      g.fillStyle = fill; g.font = `700 ${Math.round(size * 1.35)}px ui-monospace, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
      const glyphs = "01{}<>/=+*#λ"; g.fillText(glyphs[Math.abs(Math.floor(b.shape * 97 + b.id * 3)) % glyphs.length], 0, 0); break;
    }
    case "sprayed": { // a paint splash and its run
      g.fillStyle = soft; g.beginPath();
      for (let i = 0; i < 11; i++) { const a = (i / 11) * 6.283, r = size * (0.62 + 0.38 * Math.abs(Math.sin(i * 1.9 + b.shape * 8))); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fill();
      g.fillStyle = fill; g.beginPath(); g.ellipse(0, 0, size * 0.36, size * 0.26, 0.4, 0, 6.283); g.fill();
      g.fillRect(-size * 0.06, 0, size * 0.12, size * (0.9 + 0.5 * b.shape)); break;
    }
    case "plumed": { // a feather with its eye
      g.fillStyle = soft; g.beginPath(); g.ellipse(0, 0, size * 0.36, size * 1.15, 0, 0, 6.283); g.fill();
      g.strokeStyle = fill; g.lineWidth = Math.max(0.8, size * 0.08); g.beginPath(); g.moveTo(0, size * 1.1); g.lineTo(0, -size * 1.1); g.stroke();
      g.fillStyle = fill; g.beginPath(); g.ellipse(0, -size * 0.55, size * 0.3, size * 0.4, 0, 0, 6.283); g.fill();
      g.fillStyle = `hsla(${((hue + 180) % 360).toFixed(0)}, 85%, 78%, ${alpha.toFixed(3)})`; g.beginPath(); g.arc(0, -size * 0.55, size * 0.12, 0, 6.283); g.fill(); break;
    }
    case "chromed": { // a liquid metal drop with a glint
      const grad = g.createRadialGradient(-size * 0.3, -size * 0.35, size * 0.05, 0, 0, size);
      grad.addColorStop(0, `hsla(${hue.toFixed(0)}, 30%, 96%, ${alpha.toFixed(3)})`);
      grad.addColorStop(0.55, `hsla(${hue.toFixed(0)}, 45%, 62%, ${(alpha * 0.8).toFixed(3)})`);
      grad.addColorStop(1, `hsla(${hue.toFixed(0)}, 35%, 18%, ${alpha.toFixed(3)})`);
      g.fillStyle = grad; g.beginPath(); g.arc(0, 0, size * (0.72 + 0.2 * Math.sin(size)), 0, 6.283); g.fill();
      g.fillStyle = `rgba(255,255,255,${(alpha * 0.7).toFixed(3)})`; g.beginPath(); g.ellipse(-size * 0.28, -size * 0.34, size * 0.2, size * 0.11, -0.6, 0, 6.283); g.fill(); break;
    }
    case "inked": { // a falling leaf
      g.fillStyle = fill; g.beginPath(); g.moveTo(0, size); g.bezierCurveTo(size * 0.85, size * 0.2, size * 0.55, -size * 0.9, 0, -size); g.bezierCurveTo(-size * 0.55, -size * 0.9, -size * 0.85, size * 0.2, 0, size); g.fill();
      g.strokeStyle = `hsla(${((hue + 30) % 360).toFixed(0)}, 70%, 30%, ${alpha.toFixed(3)})`; g.lineWidth = Math.max(0.8, size * 0.08); g.beginPath(); g.moveTo(0, size * 0.9); g.lineTo(0, -size * 0.8); g.stroke(); break;
    }
    case "mirrored": { // a small pane reflecting
      g.fillStyle = soft; g.strokeStyle = fill; g.lineWidth = Math.max(0.8, size * 0.08);
      g.beginPath(); g.rect(-size * 0.6, -size * 0.85, size * 1.2, size * 1.7); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(-size * 0.3, size * 0.5); g.lineTo(size * 0.32, -size * 0.55); g.stroke(); break;
    }
  }
  g.restore();
}
