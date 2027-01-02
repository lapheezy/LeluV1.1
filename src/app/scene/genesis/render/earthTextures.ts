/**
 * ==========================================================
 * LÉLU — THE EARTH'S PICTURES, LOADED PROGRESSIVELY
 *
 * Real NASA maps (public/cosmos/earth, built by
 * scripts/cosmos/build-earth-textures.mjs). The globe is drawable
 * from its first frame: ocean colour → 1K map (≈32 KB) → 2K → 4K,
 * each step only when the one before is on screen and the device's
 * texture budget allows it. A step that fails leaves the previous
 * picture in place and is retried once.
 *
 * Decoding happens off the main thread (ImageBitmap) where the
 * browser supports it; files are cached by the HTTP cache and the
 * service worker, so a second visit does not download them again.
 * ==========================================================
 */
import { ClampToEdgeWrapping, DataTexture, LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, RGBAFormat, SRGBColorSpace, Texture, type WebGLRenderer } from "three";

import { getGraphics, subscribeGraphics } from "../graphicsQuality";

export const EARTH_ASSETS = `${import.meta.env?.BASE_URL ?? "/"}cosmos/earth/`;

export async function loadPicture(url: string, signal?: AbortSignal): Promise<Texture> {
  const res = await fetch(url, { signal, mode: "cors" });
  const type = res.headers.get("content-type") ?? "";
  // GIBS reports a failed layer as HTTP 200 with an XML document.
  if (!res.ok || !type.startsWith("image/")) throw new Error(`HTTP ${res.status} ${type || "no type"}`);
  const blob = await res.blob();
  const texture = new Texture();
  if (typeof createImageBitmap === "function") {
    try {
      // Flipped while decoding: WebGL ignores flipY for ImageBitmap sources.
      texture.image = await createImageBitmap(blob, { imageOrientation: "flipY", premultiplyAlpha: "none", colorSpaceConversion: "none" });
      texture.flipY = false;
    } catch {
      /* fall through to the image element */
    }
  }
  if (!texture.image) {
    const img = new Image();
    const objectUrl = URL.createObjectURL(blob);
    img.src = objectUrl;
    try {
      await img.decode();
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
    texture.image = img;
  }
  texture.needsUpdate = true;
  return texture;
}

/** Free the decoded copy in main memory as well as the one on the GPU. */
export function releasePicture(texture: Texture | null | undefined): void {
  if (!texture) return;
  (texture.image as Partial<ImageBitmap> | null)?.close?.();
  texture.dispose();
}

export function solidTexture(r: number, g: number, b: number): DataTexture {
  const t = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, RGBAFormat);
  t.needsUpdate = true;
  return t;
}

interface Slot {
  kind: "day" | "data";
  ext: string;
  sizes: number[];
  apply: (texture: Texture) => void;
}

/**
 * Load the world maps into a material. Returns the cleanup.
 * `onStep` reports what is on screen, for diagnostics and proofs.
 */
export function streamEarth(
  gl: WebGLRenderer,
  apply: { day: (t: Texture) => void; data: (t: Texture) => void },
  onStep: (step: { kind: string; size: number; ms: number }) => void,
): () => void {
  const abort = new AbortController();
  const held = new Map<string, Texture>();
  const slots: Slot[] = [
    { kind: "day", ext: "webp", sizes: [1024, 2048, 4096], apply: apply.day },
    { kind: "data", ext: "jpg", sizes: [1024, 2048], apply: apply.data },
  ];
  const anisotropy = getGraphics().level >= 2 ? Math.min(8, gl.capabilities.getMaxAnisotropy()) : 1;
  const born = performance.now();
  const at = new Map<string, number>();

  const load = async (slot: Slot, size: number) => {
    const texture = await loadPicture(`${EARTH_ASSETS}${slot.kind}-${size}.${slot.ext}`, abort.signal);
    if (abort.signal.aborted) return releasePicture(texture);
    texture.colorSpace = slot.kind === "day" ? SRGBColorSpace : NoColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = ClampToEdgeWrapping;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.anisotropy = anisotropy;
    // Upload now, between frames, instead of inside the next one.
    gl.initTexture(texture);
    slot.apply(texture);
    releasePicture(held.get(slot.kind));
    held.set(slot.kind, texture);
    at.set(slot.kind, size);
    onStep({ kind: slot.kind, size, ms: Math.round(performance.now() - born) });
  };

  let running = false;
  const pump = async () => {
    if (running) return;
    running = true;
    try {
      for (let pass = 0; pass < 3 && !abort.signal.aborted; pass += 1) {
        const budget = getGraphics().textureSize;
        const jobs = slots.flatMap((slot) => {
          const size = slot.sizes[pass];
          if (size === undefined || size > budget || (at.get(slot.kind) ?? 0) >= size) return [];
          return [load(slot, size).catch(async (error) => {
            if (abort.signal.aborted) return;
            await new Promise((r) => setTimeout(r, 1500));
            if (!abort.signal.aborted) await load(slot, size).catch(() => console.warn(`[earth] ${slot.kind} ${size} unavailable, keeping the smaller map`, error));
          })];
        });
        await Promise.all(jobs);
        // Let the page breathe: the larger maps are never worth a dropped tap.
        await new Promise((r) => setTimeout(r, pass === 0 ? 250 : 700));
      }
    } finally {
      running = false;
    }
  };
  void pump();
  const off = subscribeGraphics(() => void pump());

  return () => {
    abort.abort();
    off();
    held.forEach(releasePicture);
    held.clear();
  };
}
