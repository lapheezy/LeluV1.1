/**
 * ONE WebGL capability probe for the whole app.
 *
 * A WebGL probe is itself a WebGL context. Phones keep only a few contexts
 * alive, so every throwaway probe steals one from the world and from LÉLU's
 * body. This module reads the renderer string from a LIVE canvas — the
 * Genesis world canvas or her body canvas — and caches it. No code path
 * here calls getContext(): it only accepts a context a renderer already
 * created.
 */

export interface WebglCapability {
  webgl: boolean;
  renderer: string;
}

let cached: WebglCapability | null = null;
const listeners = new Set<() => void>();
const liveCanvases = new WeakSet<HTMLCanvasElement>();

function readRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): string {
  try {
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    if (info) return String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) ?? "");
    return String(gl.getParameter(gl.RENDERER) ?? "");
  } catch {
    return "";
  }
}

/** Record the context of a canvas that is already drawing. */
export function registerWebglContext(
  gl: WebGLRenderingContext | WebGL2RenderingContext | null | undefined,
  canvas?: HTMLCanvasElement | null,
): WebglCapability {
  if (canvas) liveCanvases.add(canvas);
  if (!gl) return cached ?? { webgl: false, renderer: "" };
  const renderer = readRenderer(gl);
  if (!cached || cached.webgl !== true || cached.renderer !== renderer) {
    cached = { webgl: true, renderer };
    for (const listener of listeners) listener();
  }
  return cached;
}

/** The cached capability, or null before the first live canvas exists. */
export function getWebglCapability(): WebglCapability | null {
  return cached;
}

export function subscribeWebglCapability(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True only for a canvas that registered a live WebGL context (never probes). */
export function hasWebglContext(canvas: HTMLCanvasElement | null | undefined): boolean {
  return Boolean(canvas && liveCanvases.has(canvas));
}

/** Snapshot for useSyncExternalStore. */
export function getWebglCapabilitySnapshot(): WebglCapability | null {
  return cached;
}
