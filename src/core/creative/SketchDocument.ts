/**
 * ==========================================================
 * LÉLU
 * SKETCH DOCUMENT — offline canvas document model
 *
 * A real, self-contained vector sketch document: layers of
 * strokes, shapes, text and imported images. Zero network —
 * the whole thing persists through the shared KvStore and
 * renders to PNG/JPG/SVG through plain Canvas/SVG APIs.
 *
 * The UI renders this model; agents and LÉLU drive it through
 * CreativeToolInterface — cognition is never coupled to the
 * canvas implementation.
 * ==========================================================
 */

import KvStore from "../storage/KvStore";

export type SketchStrokeTool = "pencil" | "pen" | "brush" | "eraser" | "line";
export type SketchShapeKind = "rect" | "ellipse";

export interface SketchPoint {
  x: number;
  y: number;
}

export interface SketchStroke {
  id: string;
  kind: "stroke";
  tool: SketchStrokeTool;
  color: string;
  size: number;
  opacity: number;
  /** Freehand tools: one point per sample. Shape tools: [start, end]. */
  points: SketchPoint[];
  shape?: SketchShapeKind;
  /** True when the stroke was drawn with the eraser tool. */
  erase: boolean;
  /** Filled shape (fill tool / bucket). */
  fill?: boolean;
}

export interface SketchTextElement {
  id: string;
  kind: "text";
  text: string;
  x: number;
  y: number;
  color: string;
  fontSize: number;
}

export interface SketchImageElement {
  id: string;
  kind: "image";
  x: number;
  y: number;
  width: number;
  height: number;
  dataUrl: string;
}

export type SketchElement = SketchStroke | SketchTextElement | SketchImageElement;

export interface SketchLayer {
  id: string;
  name: string;
  visible: boolean;
  opacity: number;
  locked: boolean;
  elements: SketchElement[];
}

export interface SketchDocument {
  id: string;
  name: string;
  width: number;
  height: number;
  background: string;
  layers: SketchLayer[];
  activeLayerId: string;
  createdAt: number;
  updatedAt: number;
}

export type SketchExportFormat = "png" | "jpg" | "svg";

/**
 * ==========================================================
 * SELECTION GEOMETRY
 *
 * The document model has always been able to draw; it could not answer
 * "which element is under this point?" or "move/resize this element".
 * Those are pure questions about the elements, so they live here — the
 * canvas surface stays a renderer, and the same functions are testable
 * without a DOM.
 * ==========================================================
 */

export interface SketchBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The box a single element occupies, in document pixels. */
export function elementBounds(element: SketchElement): SketchBounds {
  if (element.kind === "text") {
    // No font metrics outside a canvas: a deliberate, stable estimate.
    return {
      x: element.x,
      y: element.y,
      width: Math.max(1, element.text.length * element.fontSize * 0.55),
      height: Math.max(1, element.fontSize * 1.2),
    };
  }
  if (element.kind === "image") {
    return { x: element.x, y: element.y, width: Math.max(1, element.width), height: Math.max(1, element.height) };
  }
  const points = element.points;
  if (points.length === 0) {
    return { x: 0, y: 0, width: 0, height: 0 };
  }
  let minX = points[0].x;
  let minY = points[0].y;
  let maxX = points[0].x;
  let maxY = points[0].y;
  for (const point of points) {
    if (point.x < minX) minX = point.x;
    if (point.y < minY) minY = point.y;
    if (point.x > maxX) maxX = point.x;
    if (point.y > maxY) maxY = point.y;
  }
  const pad = element.size / 2;
  return { x: minX - pad, y: minY - pad, width: maxX - minX + pad * 2, height: maxY - minY + pad * 2 };
}

/** The box around every element in a selection, or null when empty. */
export function selectionBounds(elements: readonly SketchElement[]): SketchBounds | null {
  if (elements.length === 0) {
    return null;
  }
  const boxes = elements.map(elementBounds);
  const left = Math.min(...boxes.map((b) => b.x));
  const top = Math.min(...boxes.map((b) => b.y));
  const right = Math.max(...boxes.map((b) => b.x + b.width));
  const bottom = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: left, y: top, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
}

function distanceToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const lengthSq = dx * dx + dy * dy;
  if (lengthSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSq));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/**
 * Is this point on the element? Strokes hit on their path (with a
 * tolerance in document pixels), shapes on their outline, and text/images
 * on their box — the same rule a person would use with a pointer.
 */
export function hitTestElement(element: SketchElement, x: number, y: number, tolerance = 6): boolean {
  if (element.kind !== "stroke") {
    const box = elementBounds(element);
    return x >= box.x - tolerance && x <= box.x + box.width + tolerance && y >= box.y - tolerance && y <= box.y + box.height + tolerance;
  }
  const reach = Math.max(tolerance, element.size / 2 + tolerance);
  if (element.shape === "rect" || element.shape === "ellipse") {
    const box = elementBounds(element);
    if (element.fill) {
      return x >= box.x - reach && x <= box.x + box.width + reach && y >= box.y - reach && y <= box.y + box.height + reach;
    }
    // Outline: near any of the four edges.
      return (
      (x >= box.x - reach && x <= box.x + box.width + reach && Math.abs(y - box.y) <= reach) ||
      (x >= box.x - reach && x <= box.x + box.width + reach && Math.abs(y - (box.y + box.height)) <= reach) ||
      (y >= box.y - reach && y <= box.y + box.height + reach && Math.abs(x - box.x) <= reach) ||
      (y >= box.y - reach && y <= box.y + box.height + reach && Math.abs(x - (box.x + box.width)) <= reach)
    );
  }
  const points = element.points;
  if (points.length === 1) {
    return Math.hypot(x - points[0].x, y - points[0].y) <= reach;
  }
  for (let i = 1; i < points.length; i += 1) {
    if (distanceToSegment(x, y, points[i - 1].x, points[i - 1].y, points[i].x, points[i].y) <= reach) {
      return true;
    }
  }
  return false;
}

/**
 * ==========================================================
 * VISIBILITY TRUTH
 *
 * Both renderers already agreed about what is drawn: the canvas pass and the
 * SVG export skip a layer that is hidden or at or below zero opacity, and
 * both multiply a stroke's own opacity in. Selection and hit-testing asked a
 * different question — "is the layer flagged visible and unlocked?" — so a
 * fully transparent layer, and a stroke with zero opacity, stayed selectable,
 * movable and autosaved while nothing was drawn there.
 *
 * These two predicates are that agreement written once. Drawing, picking and
 * mutation all ask them, so visibility cannot drift between the three.
 * ==========================================================
 */

/** Hidden, or at or below zero alpha: the renderer draws none of this layer. */
export function layerIsDrawn(layer: SketchLayer): boolean {
  return layer.visible && layer.opacity > 0;
}

/**
 * Individually drawn inside a drawn layer. Only strokes carry their own
 * opacity, and both renderers multiply it into the layer's.
 */
export function elementIsDrawn(layer: SketchLayer, element: SketchElement): boolean {
  if (!layerIsDrawn(layer)) {
    return false;
  }
  return element.kind !== "stroke" || element.opacity > 0;
}

/**
 * The topmost element at a point, from the drawn, unlocked layers —
 * the same precedence the renderer uses (later layers and later
 * elements are drawn on top).
 */
export function findElementAt(
  doc: SketchDocument,
  x: number,
  y: number,
  tolerance = 6,
): { layerId: string; element: SketchElement } | null {
  for (let layerIndex = doc.layers.length - 1; layerIndex >= 0; layerIndex -= 1) {
    const layer = doc.layers[layerIndex];
    // A locked layer cannot be picked; an undrawn one is not in the paint
    // order at all, so the pointer reaches what is actually beneath it.
    if (!layerIsDrawn(layer) || layer.locked) {
      continue;
    }
    for (let elementIndex = layer.elements.length - 1; elementIndex >= 0; elementIndex -= 1) {
      const element = layer.elements[elementIndex];
      if (!elementIsDrawn(layer, element)) {
        continue;
      }
      if (hitTestElement(element, x, y, tolerance)) {
        return { layerId: layer.id, element };
      }
    }
  }
  return null;
}

/** Move an element by a delta, keeping its own representation. */
export function translateElement(element: SketchElement, dx: number, dy: number): SketchElement {
  if (element.kind === "stroke") {
    return { ...element, points: element.points.map((point) => ({ x: point.x + dx, y: point.y + dy })) };
  }
  return { ...element, x: element.x + dx, y: element.y + dy };
}

/**
 * Scale an element about an origin. Strokes keep their number of points,
 * so a moved/resized stroke is still the same editable path; text scales
 * its font with its box, and images scale their frame.
 */
export function scaleElementAbout(element: SketchElement, factor: number, origin: SketchPoint): SketchElement {
  const safe = Math.max(0.05, factor);
  const sx = (value: number) => origin.x + (value - origin.x) * safe;
  const sy = (value: number) => origin.y + (value - origin.y) * safe;
  if (element.kind === "stroke") {
    return {
      ...element,
      points: element.points.map((point) => ({ x: sx(point.x), y: sy(point.y) })),
      size: Math.max(0.5, element.size * safe),
    };
  }
  if (element.kind === "text") {
    return { ...element, x: sx(element.x), y: sy(element.y), fontSize: Math.max(6, element.fontSize * safe) };
  }
  const box = elementBounds(element);
  return {
    ...element,
    x: sx(element.x),
    y: sy(element.y),
    width: Math.max(1, box.width * safe),
    height: Math.max(1, box.height * safe),
  };
}

/** Remove one element from whichever layer holds it. */
export function removeElement(doc: SketchDocument, elementId: string): SketchDocument {
  return {
    ...doc,
    layers: doc.layers.map((layer) => ({
      ...layer,
      elements: layer.elements.filter((element) => element.id !== elementId),
    })),
  };
}

/** Copy an element onto its own layer, slightly offset, and select the copy. */
export function duplicateElement(
  doc: SketchDocument,
  elementId: string,
): { doc: SketchDocument; elementId: string | null } {
  const layer = doc.layers.find((item) => item.elements.some((element) => element.id === elementId));
  const source = layer?.elements.find((element) => element.id === elementId);
  if (!layer || !source) {
    return { doc, elementId: null };
  }
  const id = makeId("el");
  const copy = translateElement(structuredClone(source), 12, 12);
  copy.id = id;
  return {
    doc: {
      ...doc,
      layers: doc.layers.map((item) => (item.id === layer.id ? { ...item, elements: [...item.elements, copy] } : item)),
    },
    elementId: id,
  };
}

/** Replace one element in place, in whichever layer holds it. */
export function replaceElement(doc: SketchDocument, next: SketchElement): SketchDocument {
  return {
    ...doc,
    layers: doc.layers.map((layer) => ({
      ...layer,
      elements: layer.elements.map((element) => (element.id === next.id ? next : element)),
    })),
  };
}

/**
 * ==========================================================
 * SELECTION OWNERSHIP
 *
 * A selection is transient UI state, but it is not ownerless: it points at
 * one element in one layer, and that layer can be hidden or locked while the
 * selection survives. The panel used to ask only "is something selected?",
 * so a hidden, locked or no-longer-on-screen selection could still be moved,
 * resized, nudged or deleted — and the change was autosaved.
 *
 * These functions answer the question a mutation actually needs answered:
 * "is this selection still something the person can see and edit?"
 * ==========================================================
 */

export interface SketchSelection {
  layerId: string;
  element: SketchElement;
  /**
   * The document actually draws it: its layer is drawn and, for a stroke,
   * its own opacity is above zero.
   */
  visible: boolean;
  /** The layer forbids editing it. */
  locked: boolean;
  /** Visible and unlocked: the only state in which a change may be committed. */
  editable: boolean;
}

/** Where a selection lives, and whether it may be changed. Null when the id is not in the document. */
export function resolveSelection(doc: SketchDocument, elementId: string | null): SketchSelection | null {
  if (!elementId) {
    return null;
  }
  for (const layer of doc.layers) {
    const element = layer.elements.find((item) => item.id === elementId);
    if (element) {
      const drawn = elementIsDrawn(layer, element);
      return {
        layerId: layer.id,
        element,
        visible: drawn,
        locked: layer.locked,
        editable: drawn && !layer.locked,
      };
    }
  }
  return null;
}

export type SelectionCommand =
  | { type: "nudge"; dx: number; dy: number }
  | { type: "delete" }
  | { type: "duplicate" }
  | { type: "clear" };

/**
 * The keyboard contract, kept as a value so it can be proven without a DOM.
 * Shift changes the nudge step; Cmd/Ctrl+D duplicates; Escape lets go.
 */
export function selectionCommandForKey(input: {
  key: string;
  shiftKey?: boolean;
  metaKey?: boolean;
  ctrlKey?: boolean;
}): SelectionCommand | null {
  if (input.key === "Escape") {
    return { type: "clear" };
  }
  if ((input.metaKey || input.ctrlKey) && input.key.toLowerCase() === "d") {
    return { type: "duplicate" };
  }
  if (input.key === "Delete" || input.key === "Backspace") {
    return { type: "delete" };
  }
  const step = input.shiftKey ? 10 : 1;
  if (input.key === "ArrowLeft") {
    return { type: "nudge", dx: -step, dy: 0 };
  }
  if (input.key === "ArrowRight") {
    return { type: "nudge", dx: step, dy: 0 };
  }
  if (input.key === "ArrowUp") {
    return { type: "nudge", dx: 0, dy: -step };
  }
  if (input.key === "ArrowDown") {
    return { type: "nudge", dx: 0, dy: step };
  }
  return null;
}

/**
 * Apply one selection command, or refuse it.
 *
 * A refusal returns the document **by identity**, not a copy, so no caller can
 * persist an unauthorised change even by forgetting to inspect `applied`.
 */
export function applySelectionCommand(
  doc: SketchDocument,
  elementId: string | null,
  command: SelectionCommand,
): { doc: SketchDocument; selectedId: string | null; applied: boolean } {
  if (command.type === "clear") {
    return { doc, selectedId: null, applied: true };
  }
  const selection = resolveSelection(doc, elementId);
  if (!selection || !selection.editable) {
    return { doc, selectedId: elementId, applied: false };
  }
  if (command.type === "delete") {
    return { doc: removeElement(doc, selection.element.id), selectedId: null, applied: true };
  }
  if (command.type === "duplicate") {
    const result = duplicateElement(doc, selection.element.id);
    return result.elementId
      ? { doc: result.doc, selectedId: result.elementId, applied: true }
      : { doc, selectedId: elementId, applied: false };
  }
  return {
    doc: replaceElement(doc, translateElement(selection.element, command.dx, command.dy)),
    selectedId: elementId,
    applied: true,
  };
}


type Listener = (documents: SketchDocument[]) => void;

function makeId(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
}

export function emptyDocument(name: string, width = 1200, height = 900): SketchDocument {
  const now = Date.now();
  const layer: SketchLayer = {
    id: makeId("layer"),
    name: "Layer 1",
    visible: true,
    opacity: 1,
    locked: false,
    elements: [],
  };
  return {
    id: makeId("sketch"),
    name,
    width,
    height,
    background: "#0b1020",
    layers: [layer],
    activeLayerId: layer.id,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Renders the document to a canvas using the real element model.
 * Returns null when the browser cannot create the canvas.
 */
export function renderDocumentToCanvas(doc: SketchDocument): HTMLCanvasElement | null {
  const canvas = document.createElement("canvas");
  canvas.width = doc.width;
  canvas.height = doc.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return null;
  }

  ctx.fillStyle = doc.background;
  ctx.fillRect(0, 0, doc.width, doc.height);

  for (const layer of doc.layers) {
    if (!layerIsDrawn(layer)) {
      continue;
    }
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity));
    for (const element of layer.elements) {
      drawElement(ctx, element);
    }
    ctx.restore();
  }

  return canvas;
}

function drawElement(ctx: CanvasRenderingContext2D, element: SketchElement): void {
  if (element.kind === "stroke") {
    if (element.erase) {
      // Eraser strokes punch through using destination-out so they
      // remove content below on this layer.
      ctx.save();
      ctx.globalCompositeOperation = "destination-out";
    }
    ctx.strokeStyle = element.color;
    ctx.lineWidth = element.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalAlpha *= element.opacity;

    if (element.shape === "rect") {
      const [start, end] = element.points;
      if (element.fill) {
        ctx.fillStyle = element.color;
        ctx.fillRect(
          Math.min(start.x, end.x),
          Math.min(start.y, end.y),
          Math.abs(end.x - start.x),
          Math.abs(end.y - start.y),
        );
      } else {
        ctx.strokeRect(
          Math.min(start.x, end.x),
          Math.min(start.y, end.y),
          Math.abs(end.x - start.x),
          Math.abs(end.y - start.y),
        );
      }
    } else if (element.shape === "ellipse") {
      const [start, end] = element.points;
      ctx.beginPath();
      ctx.ellipse(
        (start.x + end.x) / 2,
        (start.y + end.y) / 2,
        Math.abs(end.x - start.x) / 2,
        Math.abs(end.y - start.y) / 2,
        0,
        0,
        Math.PI * 2,
      );
      if (element.fill) {
        ctx.fillStyle = element.color;
        ctx.fill();
      } else {
        ctx.stroke();
      }
    } else {
      if (element.points.length === 1) {
        ctx.beginPath();
        ctx.arc(element.points[0].x, element.points[0].y, element.size / 2, 0, Math.PI * 2);
        ctx.fillStyle = element.color;
        ctx.fill();
      } else if (element.points.length > 1) {
        ctx.beginPath();
        ctx.moveTo(element.points[0].x, element.points[0].y);
        for (const point of element.points.slice(1)) {
          ctx.lineTo(point.x, point.y);
        }
        ctx.stroke();
      }
    }
    if (element.erase) {
      ctx.restore();
    }
    return;
  }

  if (element.kind === "text") {
    ctx.save();
    ctx.fillStyle = element.color;
    ctx.font = `${element.fontSize}px "Inter", system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillText(element.text, element.x, element.y);
    ctx.restore();
    return;
  }

  // image — decoded through a module cache so redraws never flicker.
  let image = imageCache.get(element.dataUrl);
  if (!image) {
    image = new Image();
    imageCache.set(element.dataUrl, image);
    image.src = element.dataUrl;
  }
  if (image.complete) {
    ctx.drawImage(image, element.x, element.y, element.width, element.height);
  }
}

const imageCache = new Map<string, HTMLImageElement>();

/**
 * Preload every embedded image in a document so the next render pass
 * draws them synchronously. Returns a promise resolving when all are
 * decoded (or failed).
 */
export function preloadSketchImages(doc: SketchDocument): Promise<void> {
  const urls = new Set<string>();
  for (const layer of doc.layers) {
    for (const element of layer.elements) {
      if (element.kind === "image") {
        urls.add(element.dataUrl);
      }
    }
  }
  const pending: Promise<void>[] = [];
  for (const url of urls) {
    const cached = imageCache.get(url);
    if (cached?.complete) {
      continue;
    }
    pending.push(
      new Promise((resolve) => {
        const image = new Image();
        imageCache.set(url, image);
        image.onload = () => resolve();
        image.onerror = () => resolve();
        image.src = url;
      }),
    );
  }
  return Promise.all(pending).then(() => undefined);
}

/** Export the document to a data URL (png/jpg) or an SVG string. */
export function exportDocument(doc: SketchDocument, format: SketchExportFormat): string {
  if (format === "svg") {
    return documentToSvg(doc);
  }
  const canvas = renderDocumentToCanvas(doc);
  if (!canvas) {
    return "";
  }
  return format === "jpg" ? canvas.toDataURL("image/jpeg", 0.92) : canvas.toDataURL("image/png");
}

function documentToSvg(doc: SketchDocument): string {
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${doc.width}" height="${doc.height}" viewBox="0 0 ${doc.width} ${doc.height}">`,
    `<rect width="${doc.width}" height="${doc.height}" fill="${doc.background}"/>`,
  ];
  for (const layer of doc.layers) {
    if (!layerIsDrawn(layer)) {
      continue;
    }
    parts.push(`<g opacity="${layer.opacity}">`);
    for (const element of layer.elements) {
      if (element.kind === "stroke") {
        if (element.shape === "rect") {
          const [s, e] = element.points;
          parts.push(
            `<rect x="${Math.min(s.x, e.x)}" y="${Math.min(s.y, e.y)}" width="${Math.abs(e.x - s.x)}" height="${Math.abs(e.y - s.y)}" fill="${element.fill ? element.color : "none"}" stroke="${element.fill ? "none" : element.color}" stroke-width="${element.size}" opacity="${element.opacity}"/>`,
          );
        } else if (element.shape === "ellipse") {
          const [s, e] = element.points;
          parts.push(
            `<ellipse cx="${(s.x + e.x) / 2}" cy="${(s.y + e.y) / 2}" rx="${Math.abs(e.x - s.x) / 2}" ry="${Math.abs(e.y - s.y) / 2}" fill="${element.fill ? element.color : "none"}" stroke="${element.fill ? "none" : element.color}" stroke-width="${element.size}" opacity="${element.opacity}"/>`,
          );
        } else {
          const points = element.points.map((p) => `${p.x},${p.y}`).join(" ");
          parts.push(
            `<polyline points="${points}" fill="none" stroke="${element.color}" stroke-width="${element.size}" stroke-linecap="round" stroke-linejoin="round" opacity="${element.opacity}"/>`,
          );
        }
      } else if (element.kind === "text") {
        parts.push(
          `<text x="${element.x}" y="${element.y + element.fontSize}" fill="${element.color}" font-size="${element.fontSize}" font-family="Inter, system-ui, sans-serif">${escapeXml(element.text)}</text>`,
        );
      } else {
        parts.push(
          `<image x="${element.x}" y="${element.y}" width="${element.width}" height="${element.height}" href="${element.dataUrl}" preserveAspectRatio="xMidYMid slice"/>`,
        );
      }
    }
    parts.push(`</g>`);
  }
  parts.push(`</svg>`);
  return parts.join("\n");
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/* ==========================================================
 * SKETCH STORE — persistent document library
 * ========================================================== */

export default class SketchStore {
  private static instance: SketchStore | null = null;

  private readonly kv = KvStore.getInstance();
  private readonly listeners = new Set<Listener>();

  private constructor() {}

  public static getInstance(): SketchStore {
    if (!SketchStore.instance) {
      SketchStore.instance = new SketchStore();
    }
    return SketchStore.instance;
  }

  private static readonly KEY = "sketches.v1";

  public list(): SketchDocument[] {
    const docs = this.kv.get<SketchDocument[]>(SketchStore.KEY) ?? [];
    return docs.sort((a, b) => b.updatedAt - a.updatedAt);
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener(this.list());
      } catch (error) {
        console.error("[Lélu SketchStore] listener threw (contained)", error);
      }
    }
  }

  public get(id: string): SketchDocument | undefined {
    return this.list().find((doc) => doc.id === id);
  }

  public save(doc: SketchDocument): void {
    const updated: SketchDocument = { ...doc, updatedAt: Date.now() };
    const existing = this.list().filter((item) => item.id !== doc.id);
    this.kv.set(SketchStore.KEY, [updated, ...existing]);
    this.notify();
  }

  public create(name: string, width?: number, height?: number): SketchDocument {
    const doc = emptyDocument(name, width, height);
    this.kv.set(SketchStore.KEY, [doc, ...this.list()]);
    this.notify();
    return doc;
  }

  public remove(id: string): void {
    this.kv.set(SketchStore.KEY, this.list().filter((doc) => doc.id !== id));
    this.notify();
  }
}
