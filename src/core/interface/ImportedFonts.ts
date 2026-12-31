/**
 * The person's own fonts. The file stays in this browser's library ("img:" key of the shared local store);
 * this list says what it is and under which licence they said it may be used. An environment names a font by
 * id, and InterfaceOrchestrator attaches the entry when such an environment is proposed or restored.
 */
import KvStore from "../storage/KvStore";
import { validateCustomFont, type CustomFont } from "./FontLibrary";

export const FONTS_KEY = "lelu.fonts.v1";
const listeners = new Set<() => void>();
let cache: CustomFont[] | null = null;
const ImportedFonts = {
  subscribe(fn: () => void): () => void { listeners.add(fn); return () => void listeners.delete(fn); },
  list(): CustomFont[] {
    if (!cache) { const raw = KvStore.getInstance().get<unknown[]>(FONTS_KEY); cache = (Array.isArray(raw) ? raw : []).map((f) => validateCustomFont(f).font).filter((f): f is CustomFont => !!f); }
    return cache;
  },
  /** Adds a font, or another weight or style of a family that is already there. */
  add(input: unknown): { font?: CustomFont; error?: string } {
    const { font, error } = validateCustomFont(input);
    if (!font) return { error };
    const have = this.list().find((f) => f.id === font.id);
    if (have) {
      const faces = [{ url: have.url, weight: have.weight, style: have.style }, ...(have.faces ?? [])].filter((x) => (x.weight ?? "400") !== (font.weight ?? "400") || (x.style ?? "normal") !== (font.style ?? "normal"));
      if (faces.length) font.faces = faces.slice(0, 11);
    }
    this.write([...this.list().filter((f) => f.id !== font.id), font]);
    return { font };
  },
  remove(id: string): void { this.write(this.list().filter((f) => f.id !== id)); },
  /** The fonts a definition names that live here. */
  usedBy(d: unknown): CustomFont[] {
    const t = (d as { typography?: { body?: unknown; heading?: unknown; mono?: unknown } } | null | undefined)?.typography;
    return t ? this.list().filter((f) => f.id === t.body || f.id === t.heading || f.id === t.mono) : [];
  },
  write(next: CustomFont[]): void { cache = next; KvStore.getInstance().set(FONTS_KEY, next); listeners.forEach((l) => l()); },
  resetForTests(): void { cache = null; },
};
export default ImportedFonts;
