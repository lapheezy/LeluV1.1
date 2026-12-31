/** The environment's structure on a plain 2D canvas, drawn once: what is shown where WebGL cannot run. */
import { useEffect, useRef } from "react";
import { FORMS, formPoints, type Form } from "../../../core/environment/forms";
import type { WorldConfig } from "../../../core/worlds/WorldSchema";

export default function FlatForm({ world }: { world: WorldConfig }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current, g = c?.getContext("2d");
    if (!c || !g) return;
    const w = (c.width = c.clientWidth || 390), h = (c.height = c.clientHeight || 844), layer = world.layers.find((l) => l.kind === "form-galaxy");
    const form = (FORMS as readonly string[]).includes(String(layer?.params.form)) ? (layer!.params.form as Form) : "neutral";
    const n = 2600, p = formPoints(form, n), s = Math.min(w, h * 0.6) * 0.46, cx = w / 2, cy = h * 0.36, a = 0.35;
    const tint = [String(layer?.params.color ?? world.palette.glow), String(layer?.params.color2 ?? world.palette.accent)];
    for (let i = 0; i < n; i++) {
      const x = p[i * 3] * Math.cos(a) - p[i * 3 + 2] * Math.sin(a), z = p[i * 3] * Math.sin(a) + p[i * 3 + 2] * Math.cos(a), y = p[i * 3 + 1] + z * 0.28;
      g.fillStyle = tint[i % 3 ? 0 : 1];
      g.globalAlpha = 0.45 + 0.4 * ((z + 1) / 2);
      g.fillRect(cx + x * s, cy - y * s, 1.8, 1.8);
    }
  }, [world]);
  return <div className="ws-flat" data-world-flat><canvas ref={ref} style={{ width: "100%", height: "100%" }} /></div>;
}
