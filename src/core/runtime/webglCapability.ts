/**
 * ONE WebGL capability check for the whole app.
 *
 * Phones keep only a few contexts alive, so this never keeps a probe alive.
 * Normally it reads the renderer string from a LIVE canvas — the Genesis
 * world canvas or her body canvas — and caches it.
 *
 * `probeWebglCapability()` is the one exception, and it exists for speed:
 * on a software rasteriser the world's full-size, antialiased WebGL canvas
 * took ~5 s just to size (measured at 390x844 on SwiftShader, 2026-12-31).
 * The scene cannot know that canvas is dead before it exists, unless a tiny
 * 1x1 context is asked once first. The probe is released immediately with
 * WEBGL_lose_context and is never registered as a live canvas.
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

/**
 * Read the device's WebGL capability once, before any live canvas exists.
 *
 * Creates a 1x1 context with antialiasing off, reads its renderer string,
 * then loses the context immediately so no context slot is held. Returns the
 * cached answer on every later call; a server render (no document) answers
 * "no WebGL" without caching it.
 */
export function probeWebglCapability(): WebglCapability {
  if (cached) return cached;
  if (typeof document === "undefined") return { webgl: false, renderer: "" };
  let webgl = false;
  let renderer = "";
  try {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const options: WebGLContextAttributes = {
      alpha: true,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
    };
    const gl = (canvas.getContext("webgl2", options) ?? canvas.getContext("webgl", options)) as
      | WebGLRenderingContext
      | WebGL2RenderingContext
      | null;
    if (gl) {
      webgl = true;
      renderer = readRenderer(gl);
      try {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      } catch {
        /* losing the probe is best effort; it is tiny either way */
      }
    }
  } catch {
    webgl = false;
  }
  cached = { webgl, renderer };
  for (const listener of listeners) listener();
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
