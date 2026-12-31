/**
 * PICTURE → ENVIRONMENT, in the browser (Mission 47.1). The stages the person sees are the stages that run:
 *   import → analysis → features → design → assets → assembly
 * The first three must succeed. An asset that cannot be made is reported and left out; the environment is
 * still complete without it. Nothing here touches what is on screen: the result is a draft.
 */
import { ornamentSvg, textureTile, traceMotifs } from "../../../../../core/environment/assetForge";
import { mixHex } from "../../../../../core/environment/color";
import { designFromImage, type Designed } from "../../../../../core/environment/designer";
import type { EnvironmentDefinition } from "../../../../../core/environment/EnvironmentSchema";
import type { Form } from "../../../../../core/environment/forms";
import { analyseImage, type ImageFeatures, type Pixels } from "../../../../../core/environment/imageAnalysis";
import { imageUrl, loadImage, putImage } from "../../../worlds/workspaceImages";

export type StageId = "import" | "analysis" | "design" | "assets" | "assembly";
export interface Stage { id: StageId; label: string; state: "wait" | "run" | "done" | "part" | "failed"; ms?: number; note?: string }
export const STAGES: Stage[] = [
  { id: "import", label: "Open the picture", state: "wait" },
  { id: "analysis", label: "Read colours, shapes and light", state: "wait" },
  { id: "design", label: "Write the design", state: "wait" },
  { id: "assets", label: "Make grain, ornament and ground", state: "wait" },
  { id: "assembly", label: "Put the environment together", state: "wait" },
];
export interface PictureResult extends Designed { features: ImageFeatures; assets: EnvironmentDefinition["assets"]; motifs: string[] }

const canvas = (w: number, h: number) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
const png = (c: HTMLCanvasElement, type = "image/png", q?: number) => new Promise<Blob>((ok, fail) => c.toBlob((b) => (b ? ok(b) : fail(new Error("the image could not be written"))), type, q));
function draw(im: CanvasImageSource, w: number, h: number, max: number): { c: HTMLCanvasElement; px: Pixels } {
  const k = Math.min(1, max / Math.max(w, h)), c = canvas(Math.max(8, Math.round(w * k)), Math.max(8, Math.round(h * k))), g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(im, 0, 0, c.width, c.height);
  return { c, px: g.getImageData(0, 0, c.width, c.height) };
}
const paint = (p: Pixels) => { const c = canvas(p.width, p.height); c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(p.data), p.width, p.height), 0, 0); return c; };
const breathe = () => new Promise((r) => setTimeout(r, 0));

export async function pictureToEnvironment(input: { blob?: Blob; src?: string; name: string; id: string; form?: Form }, onStage: (s: Stage[]) => void): Promise<PictureResult> {
  let stages = STAGES.map((s) => ({ ...s }));
  const set = (id: StageId, p: Partial<Stage>) => { stages = stages.map((s) => (s.id === id ? { ...s, ...p } : s)); onStage(stages); };
  async function run<T>(id: StageId, fn: () => Promise<T> | T): Promise<T> {
    set(id, { state: "run" });
    await breathe();
    const t = performance.now();
    try { const r = await fn(); set(id, { state: "done", ms: Math.round(performance.now() - t) }); return r; }
    catch (e) { set(id, { state: "failed", ms: Math.round(performance.now() - t), note: e instanceof Error ? e.message : "it did not work" }); throw e; }
  }

  const pic = await run("import", async () => {
    const own = input.blob ? URL.createObjectURL(input.blob) : null, url = own ?? (input.src ? await imageUrl(input.src) : null);
    if (!url) throw new Error("that picture is no longer stored on this device");
    try {
      const im = await loadImage(url).catch(() => { throw new Error("this file could not be opened as a picture"); });
      return { small: draw(im, im.naturalWidth, im.naturalHeight, 200).px, large: draw(im, im.naturalWidth, im.naturalHeight, 1024) };
    } finally { if (own) URL.revokeObjectURL(own); }
  });
  const features = await run("analysis", () => analyseImage(pic.small));
  const first = await run("design", () => designFromImage(features, { id: input.id, name: input.name, origin: "image", form: input.form }));

  const assets: EnvironmentDefinition["assets"] = {}, missing: string[] = [];
  let motifs: string[] = [];
  await run("assets", async () => {
    const make = async (what: string, fn: () => Promise<void>) => { try { await fn(); } catch (e) { missing.push(`${what}: ${e instanceof Error ? e.message : "not made"}`); } await breathe(); };
    await make("copy of the picture", async () => { assets.source = input.src ?? (await putImage(await png(pic.large.c, "image/jpeg", 0.86))); });
    await make("grain", async () => { assets.texture = await putImage(await png(paint(textureTile(pic.large.px, 256))), true); });
    await make("ornament", async () => {
      motifs = traceMotifs(pic.small, features.palette[0].hex);
      const svg = ornamentSvg(motifs);
      if (!svg) throw new Error("no clear outline in this picture");
      assets.ornament = await putImage(new Blob([svg], { type: "image/svg+xml" }), true);
    });
    await make("ground", async () => {
      // The picture's light and dark become height. Colours are pulled to the design, so it reads as land, not as a photo.
      const c = canvas(96, 96), g = c.getContext("2d", { willReadFrequently: true })!, p = first.definition.palette;
      g.filter = "blur(1.5px)";
      g.drawImage(pic.large.c, 0, 0, 96, 96);
      const d = g.getImageData(0, 0, 96, 96), ramp = [p.rule, p.frame, mixHex(p.frame, p.accent, 0.35), mixHex(p.frame, p.accent, 0.7), mixHex(p.accent, p.ink, 0.25)].map((h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
      for (let i = 0; i < d.data.length; i += 4) {
        const l = (d.data[i] * 0.299 + d.data[i + 1] * 0.587 + d.data[i + 2] * 0.114) / 255, at = Math.min(3.999, l * 4), a = ramp[Math.floor(at)], b = ramp[Math.floor(at) + 1], t = at % 1;
        for (let k = 0; k < 3; k++) d.data[i + k] = (a[k] + (b[k] - a[k]) * t) * 0.7 + d.data[i + k] * 0.3;
      }
      g.putImageData(d, 0, 0);
      assets.relief = await putImage(await png(c), true);
    });
  });
  if (missing.length) set("assets", { state: "part", note: `Left out: ${missing.join("; ")}` });
  const done = await run("assembly", () => designFromImage(features, { id: input.id, name: input.name, origin: "image", form: input.form, assets, motifs }));
  return { ...done, features, assets, motifs };
}
