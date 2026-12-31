/**
 * Reads a font file the person chose: its family, weight, style, variable axes and the licence written
 * inside it. TTF, OTF and WOFF are read fully; WOFF2 is Brotli-packed, which a browser will draw but not
 * unpack for us, so only its header is checked and the name comes from the file name. Pure (no DOM).
 */
export type FontFormat = "ttf" | "otf" | "woff" | "woff2";
export interface FontAxis { tag: string; min: number; default: number; max: number }
export interface FontFileInfo {
  format: FontFormat;
  family: string;
  subfamily: string;
  weight: number;
  style: "normal" | "italic";
  axes: FontAxis[];
  /** The licence text or link stored in the file, if it has one. */
  licenceText?: string;
  /** What that text says, when it is one we know. */
  suggestedLicence?: "OFL-1.1" | "Apache-2.0" | "MIT" | "Ubuntu";
  /** The maker switched embedding off in the file itself. */
  restricted: boolean;
  /** Everything above was read from the file (false: only from its name). */
  complete: boolean;
}

type Tables = Map<string, Uint8Array>;
const tag = (d: DataView, o: number) => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

async function inflate(b: Uint8Array): Promise<Uint8Array> {
  const s = new Blob([b as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate"));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

function sfntTables(bytes: Uint8Array): Tables {
  const d = view(bytes), n = d.getUint16(4), out: Tables = new Map();
  for (let i = 0; i < n; i++) { const o = 12 + i * 16, at = d.getUint32(o + 8), len = d.getUint32(o + 12); if (at + len <= bytes.length) out.set(tag(d, o), bytes.subarray(at, at + len)); }
  return out;
}
async function woffTables(bytes: Uint8Array): Promise<Tables> {
  const d = view(bytes), n = d.getUint16(12), out: Tables = new Map();
  for (let i = 0; i < n; i++) {
    const o = 44 + i * 20, t = tag(d, o), at = d.getUint32(o + 4), comp = d.getUint32(o + 8), orig = d.getUint32(o + 12);
    if (!["name", "OS/2", "fvar"].includes(t) || at + comp > bytes.length) continue;
    const part = bytes.subarray(at, at + comp);
    out.set(t, comp < orig ? await inflate(part) : part);
  }
  return out;
}

function names(b: Uint8Array | undefined): Record<number, string> {
  const out: Record<number, string> = {};
  if (!b || b.length < 6) return out;
  const d = view(b), n = d.getUint16(2), base = d.getUint16(4);
  for (let i = 0; i < n; i++) {
    const o = 6 + i * 12;
    if (o + 12 > b.length) break;
    const platform = d.getUint16(o), language = d.getUint16(o + 4), id = d.getUint16(o + 6), len = d.getUint16(o + 8), at = base + d.getUint16(o + 10);
    if (at + len > b.length || ![1, 2, 13, 14, 16, 17].includes(id)) continue;
    const raw = b.subarray(at, at + len);
    const s = platform === 1 ? String.fromCharCode(...raw.subarray(0, 4000)) : Array.from({ length: Math.min(4000, len >> 1) }, (_, k) => String.fromCharCode((raw[k * 2] << 8) | raw[k * 2 + 1])).join("");
    if (s.trim() && (!out[id] || (platform === 3 && language === 0x409))) out[id] = s.trim();
  }
  return out;
}

const WEIGHTS: Array<[RegExp, number]> = [[/thin|hairline/i, 100], [/(extra|ultra)[ -]?light/i, 200], [/semi[ -]?bold|demi/i, 600], [/(extra|ultra)[ -]?bold/i, 800], [/black|heavy/i, 900], [/light/i, 300], [/medium/i, 500], [/bold/i, 700]];
const weightFrom = (s: string) => { const n = /(?:^|[-_ ])([1-9]00)(?:$|[-_ .])/.exec(s); return n ? +n[1] : WEIGHTS.find(([r]) => r.test(s))?.[1] ?? 400; };
export const familyName = (s: string) => s.replace(/[^\w -]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

export async function readFontFile(bytes: Uint8Array, fileName: string): Promise<FontFileInfo> {
  if (bytes.length < 60) throw new Error("the file is too small to be a font");
  const d = view(bytes), sig = d.getUint32(0);
  const format: FontFormat | null = sig === 0x00010000 || sig === 0x74727565 ? "ttf" : sig === 0x4f54544f ? "otf" : sig === 0x774f4646 ? "woff" : sig === 0x774f4632 ? "woff2" : null;
  if (!format) throw new Error("this is not a WOFF2, WOFF, TTF or OTF font");
  const stem = fileName.replace(/\.[^.]+$/, "");
  const fromName = familyName(stem.replace(/[-_ ](variable.*|regular|thin|hairline|(extra|ultra|semi|demi)?[ -]?(light|bold)|medium|black|heavy|italic|oblique|[1-9]00).*$/i, "").replace(/\[.*$/, "").replace(/([a-z])([A-Z])/g, "$1 $2")) || "Imported font";
  if (format === "woff2") return { format, family: fromName, subfamily: "", weight: weightFrom(stem), style: /italic|oblique/i.test(stem) ? "italic" : "normal", axes: [], restricted: false, complete: false };

  const t = format === "woff" ? await woffTables(bytes) : sfntTables(bytes), n = names(t.get("name")), os2 = t.get("OS/2"), fvar = t.get("fvar");
  const axes: FontAxis[] = [];
  if (fvar && fvar.length >= 16) {
    const f = view(fvar), at = f.getUint16(4), count = f.getUint16(8), size = f.getUint16(10);
    for (let i = 0; i < Math.min(count, 12); i++) { const o = at + i * size; if (o + 16 <= fvar.length) axes.push({ tag: tag(f, o), min: f.getInt32(o + 4) / 65536, default: f.getInt32(o + 8) / 65536, max: f.getInt32(o + 12) / 65536 }); }
  }
  const o = os2 && os2.length >= 64 ? view(os2) : null, licenceText = [n[13], n[14]].filter(Boolean).join(" ").slice(0, 600) || undefined;
  const sub = n[17] ?? n[2] ?? "";
  const says = licenceText ?? "";
  const suggestedLicence = /open font licen|scripts\.sil\.org|openfontlicense/i.test(says) ? "OFL-1.1" : /apache/i.test(says) ? "Apache-2.0" : /ubuntu font/i.test(says) ? "Ubuntu" : /\bMIT\b/.test(says) ? "MIT" : undefined;
  return {
    format, family: familyName(n[16] ?? n[1] ?? "") || fromName, subfamily: sub,
    weight: o ? Math.max(100, Math.min(900, Math.round(o.getUint16(4) / 100) * 100)) || 400 : weightFrom(sub),
    style: (o && o.getUint16(62) & 1) || /italic|oblique/i.test(sub) ? "italic" : "normal",
    axes, ...(licenceText ? { licenceText } : {}), ...(suggestedLicence ? { suggestedLicence } : {}),
    // Bits 0-3 of fsType: exactly 2 means "may not be embedded".
    restricted: !!o && (o.getUint16(8) & 0xf) === 2, complete: !!n[1] || !!n[16],
  };
}
