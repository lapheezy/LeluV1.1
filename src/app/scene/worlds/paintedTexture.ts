/**
 * PAINTINGS THAT WAIT THEIR TURN (round 14). A world's walls, lawns and leaves are painted on canvases in code. Boondocks
 * has thirteen of them; painted together at the moment the world arrived they held the page for 11 s (software renderer,
 * profiled), and every change of quality painted them all again.
 *   - a painting is made when its piece is about to be shown, one at a time (WorldStage prepareInSlices calls paintNow);
 *   - it is kept, so the same world never paints the same thing twice;
 *   - a phone gets it at half the width: more than its screen can show.
 */
import * as THREE from "three";

const kept = new Map<string, HTMLCanvasElement>();
const waiting = new WeakMap<THREE.Texture, () => void>();
const phone = () => typeof window !== "undefined" && Math.min(window.innerWidth, window.innerHeight) <= 500;

export function painted(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, { aniso = 8, shrink = true } = {}): THREE.CanvasTexture {
  const k = shrink && phone() ? 0.5 : 1, id = `${key}@${k}`;
  let cv = kept.get(id);
  const fresh = !cv;
  if (!cv) { cv = document.createElement("canvas"); cv.width = w * k; cv.height = h * k; }
  const canvas = cv, t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  if (!fresh) return t; // painted before: CanvasTexture marks itself for upload
  t.version = 0; // nothing to upload yet
  waiting.set(t, () => {
    if (!kept.has(id)) {
      // On the processor, not on the graphics card: there thousands of little strokes queued up in front of the picture
      // itself, and each question to the card waited 2.4 s behind them (software renderer, measured).
      const g = canvas.getContext("2d", { willReadFrequently: true })!;
      g.setTransform(k, 0, 0, k, 0, 0); g.lineJoin = "round"; g.lineCap = "round"; draw(g);
      kept.set(id, canvas);
    }
    t.needsUpdate = true;
  });
  // Never left blank, whoever draws it.
  window.setTimeout(() => paintNow(t), 15000);
  return t;
}

/** Paints it if it is still waiting. True when there was work. */
export function paintNow(t: THREE.Texture): boolean {
  const work = waiting.get(t);
  if (!work) return false;
  waiting.delete(t); work();
  return true;
}

/** Every texture a material reads, its own and its shader's. */
export function texturesOf(m: THREE.Material): THREE.Texture[] {
  const out: THREE.Texture[] = [], take = (v: unknown) => { if ((v as THREE.Texture | null)?.isTexture) out.push(v as THREE.Texture); };
  Object.values(m).forEach(take);
  Object.values((m as THREE.ShaderMaterial).uniforms ?? {}).forEach((u) => take(u?.value));
  return out;
}
