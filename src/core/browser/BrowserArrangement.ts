/**
 * ==========================================================
 * LÉLU — HOW THE BROWSER IS ARRANGED (Mission 47.1, directive section 6)
 *
 * Pure. Open pages in, a rectangle for each page out. An arrangement never creates, closes or navigates a
 * page: it only says where each one is, so changing it cannot lose what is open. The same page element is
 * moved from one form to the next.
 * ==========================================================
 */
import { BROWSER_FORMS, TAB_FORMS, type BrowserForm, type TabForm } from "../environment/EnvironmentSchema";
import { formPoints, type Form } from "../environment/forms";

export type Side = "left" | "right" | "top" | "bottom";
/** A page's own place, as fractions of the page area so it survives a rotation or another window size. */
export interface PanePlace { x?: number; y?: number; w?: number; h?: number; z?: number; min?: boolean; max?: boolean; dock?: Side }
export interface TabGroup { id: string; name: string; tabs: string[]; collapsed?: boolean }
export interface SavedArrangement { name: string; at: number; form: BrowserForm | null; tabForm: TabForm | null; toolbar: "full" | "quiet" | null; places: Record<string, PanePlace>; groups: TabGroup[]; split: string[]; ratio: number; pages: Array<{ id: string; url: string; title: string }> }
export interface Arrangement {
  /** null = whatever the environment says. */
  form: BrowserForm | null;
  tabForm: TabForm | null;
  toolbar: "full" | "quiet" | null;
  places: Record<string, PanePlace>;
  groups: TabGroup[];
  /** The pages sharing a split, first one first; empty = the active page and the one used before it. */
  split: string[];
  ratio: number;
  order: string[];
  saved: SavedArrangement[];
}
export const emptyArrangement = (): Arrangement => ({ form: null, tabForm: null, toolbar: null, places: {}, groups: [], split: [], ratio: 0.5, order: [], saved: [] });

export type ArrangeOp =
  | { op: "form"; form: BrowserForm | null } | { op: "tabs"; tabForm: TabForm | null } | { op: "toolbar"; toolbar: "full" | "quiet" | null }
  | { op: "place"; id: string; x?: number; y?: number; w?: number; h?: number } | { op: "front"; id: string }
  | { op: "minimize" | "maximize" | "undock" | "restore"; id: string } | { op: "dock"; id: string; side: Side }
  | { op: "split"; ids: string[]; ratio?: number } | { op: "unsplit" }
  | { op: "group"; ids: string[]; name: string } | { op: "ungroup"; id: string } | { op: "collapse"; id: string; collapsed: boolean }
  | { op: "reorder"; id: string; to: number } | { op: "forget"; id: string }
  | { op: "save"; name: string; at: number; pages: SavedArrangement["pages"] } | { op: "load"; name: string; ids?: Record<string, string> } | { op: "delete"; name: string } | { op: "reset" };

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const fin = (n: unknown, d: number) => (typeof n === "number" && Number.isFinite(n) ? n : d);

export function arrange(a: Arrangement, o: ArrangeOp): Arrangement {
  const place = (id: string, p: Partial<PanePlace>): Arrangement => ({ ...a, places: { ...a.places, [id]: { ...a.places[id], ...p } } });
  const topZ = Math.max(0, ...Object.values(a.places).map((p) => p.z ?? 0)) + 1;
  switch (o.op) {
    case "form": return { ...a, form: o.form && BROWSER_FORMS.includes(o.form) ? o.form : null, places: Object.fromEntries(Object.entries(a.places).map(([k, p]) => [k, { ...p, max: false }])) };
    case "tabs": return { ...a, tabForm: o.tabForm && TAB_FORMS.includes(o.tabForm) ? o.tabForm : null };
    case "toolbar": return { ...a, toolbar: o.toolbar };
    case "place": { const p = a.places[o.id] ?? {}; return place(o.id, { ...(o.x !== undefined ? { x: clamp(fin(o.x, p.x ?? 0), -0.6, 1.6) } : {}), ...(o.y !== undefined ? { y: clamp(fin(o.y, p.y ?? 0), 0, 1.6) } : {}), ...(o.w !== undefined ? { w: clamp(fin(o.w, 0.5), 0.2, 1) } : {}), ...(o.h !== undefined ? { h: clamp(fin(o.h, 0.5), 0.18, 1) } : {}), z: topZ }); }
    case "front": return place(o.id, { z: topZ });
    case "minimize": return place(o.id, { min: true, max: false });
    case "maximize": return { ...a, places: Object.fromEntries([...Object.entries(a.places).map(([k, p]) => [k, { ...p, max: false }] as const), [o.id, { ...a.places[o.id], max: true, min: false }]]) };
    case "restore": return place(o.id, { min: false, max: false });
    case "dock": return place(o.id, { dock: o.side, min: false, max: false });
    case "undock": return place(o.id, { dock: undefined });
    case "split": { const ids = [...new Set(o.ids)].slice(0, 3); return ids.length < 2 ? a : { ...a, form: "split", split: ids, ratio: clamp(o.ratio ?? a.ratio, 0.2, 0.8), places: Object.fromEntries(Object.entries(a.places).map(([k, p]) => [k, ids.includes(k) ? { ...p, min: false, max: false, dock: undefined } : { ...p, max: false }])) }; }
    case "unsplit": return { ...a, form: a.form === "split" ? null : a.form, split: [] };
    case "group": { const ids = [...new Set(o.ids)]; if (!ids.length) return a; const rest = a.groups.map((g) => ({ ...g, tabs: g.tabs.filter((t) => !ids.includes(t)) })).filter((g) => g.tabs.length); const name = o.name.trim().slice(0, 40) || "Group"; return { ...a, groups: [...rest, { id: `g${ids[0]}`, name, tabs: ids }] }; }
    case "ungroup": return { ...a, groups: a.groups.filter((g) => g.id !== o.id) };
    case "collapse": return { ...a, groups: a.groups.map((g) => (g.id === o.id ? { ...g, collapsed: o.collapsed } : g)) };
    case "reorder": { const rest = a.order.filter((x) => x !== o.id); rest.splice(clamp(o.to, 0, rest.length), 0, o.id); return { ...a, order: rest }; }
    case "forget": { const { [o.id]: _gone, ...places } = a.places; return { ...a, places, order: a.order.filter((x) => x !== o.id), split: a.split.filter((x) => x !== o.id), groups: a.groups.map((g) => ({ ...g, tabs: g.tabs.filter((t) => t !== o.id) })).filter((g) => g.tabs.length) }; }
    case "save": { const { saved, order: _o, ...now } = a, name = o.name.trim().slice(0, 40) || "Layout"; return { ...a, saved: [{ ...structuredClone(now), name, at: o.at, pages: o.pages }, ...saved.filter((s) => s.name !== name)].slice(0, 12) }; }
    case "load": {
      const s = a.saved.find((x) => x.name === o.name);
      if (!s) return a;
      // A page reopened by the restore has a new id: its place follows it.
      const to = (id: string) => o.ids?.[id] ?? id;
      return { ...a, form: s.form, tabForm: s.tabForm, toolbar: s.toolbar, ratio: s.ratio, split: s.split.map(to), groups: s.groups.map((g) => ({ ...g, tabs: g.tabs.map(to) })), places: Object.fromEntries(Object.entries(s.places).map(([k, p]) => [to(k), p])), order: s.pages.map((p) => to(p.id)) };
    }
    case "delete": return { ...a, saved: a.saved.filter((s) => s.name !== o.name) };
    case "reset": return { ...emptyArrangement(), saved: a.saved, order: a.order };
  }
}

/** Anything stored, or proposed by a tool, made safe to use. */
export function validateArrangement(raw: unknown): Arrangement {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Arrangement>, e = emptyArrangement();
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 60) : []);
  return {
    ...e, form: BROWSER_FORMS.includes(r.form as BrowserForm) ? r.form! : null, tabForm: TAB_FORMS.includes(r.tabForm as TabForm) ? r.tabForm! : null, toolbar: r.toolbar === "full" || r.toolbar === "quiet" ? r.toolbar : null,
    places: r.places && typeof r.places === "object" ? Object.fromEntries(Object.entries(r.places).filter(([, p]) => p && typeof p === "object").slice(0, 60)) : {},
    groups: (Array.isArray(r.groups) ? r.groups : []).filter((g) => g && typeof g.id === "string" && Array.isArray(g.tabs)).map((g) => ({ id: g.id, name: String(g.name ?? "Group").slice(0, 40), tabs: ids(g.tabs), ...(g.collapsed ? { collapsed: true } : {}) })),
    split: ids(r.split), order: ids(r.order), ratio: clamp(fin(r.ratio, 0.5), 0.2, 0.8), saved: (Array.isArray(r.saved) ? r.saved : []).filter((s) => s && typeof s.name === "string" && Array.isArray(s.pages)).slice(0, 12),
  };
}

export interface Pane { id: string; x: number; y: number; w: number; h: number; z: number; scale: number; rotateY: number; opacity: number; shown: boolean; /** Only one page takes touches; the others come forward when tapped. */ live: boolean; /** A title bar with its own controls. */ bar: boolean; /** Can be dragged and resized. */ free: boolean; round?: boolean }
export interface PageLayout { panes: Pane[]; tray: string[]; divider: { x: number; y: number; w: number; h: number; vertical: boolean } | null }
export interface LayoutInput { ids: string[]; active: string; recent?: string[]; w: number; h: number; form: BrowserForm; a: Arrangement; shape?: Form }

export function pageLayout({ ids, active, recent = [], w: W, h: H, form, a, shape = "neutral" }: LayoutInput): PageLayout {
  const phone = W < 620, G = phone ? 8 : 14, place = (id: string) => a.places[id] ?? {};
  const hidden = new Set(a.groups.filter((g) => g.collapsed).flatMap((g) => g.tabs).filter((t) => t !== active));
  const tray = ids.filter((id) => place(id).min && id !== active);
  const open = ids.filter((id) => !tray.includes(id) && !hidden.has(id));
  const out = new Map<string, Pane>();
  const put = (id: string, x: number, y: number, w: number, h: number, more: Partial<Pane> = {}) => { const live = id === active; out.set(id, { id, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), z: live ? 50 : 10, scale: 1, rotateY: 0, opacity: 1, shown: true, live, bar: false, free: false, ...more }); };
  const hide = (id: string) => out.set(id, { id, x: 0, y: 0, w: Math.round(W), h: Math.round(H), z: 0, scale: 1, rotateY: 0, opacity: 0, shown: false, live: false, bar: false, free: false });
  let divider: PageLayout["divider"] = null;

  const max = open.find((id) => place(id).max && id === active);
  if (max) { put(max, 0, 0, W, H, { bar: true }); return { panes: ids.map((id) => out.get(id) ?? (hide(id), out.get(id)!)), tray, divider }; }

  // Docked pages take an edge first; the form gets what is left.
  let x = 0, y = 0, w = W, h = H;
  const docked = form === "conventional" || form === "immersive" ? [] : open.filter((id) => place(id).dock);
  for (const id of docked) {
    const side = place(id).dock!, vertical = side === "left" || side === "right", size = Math.round(vertical ? Math.min(w * 0.45, Math.max(150, W * 0.34)) : Math.min(h * 0.45, Math.max(130, H * 0.34)));
    put(id, side === "right" ? x + w - size : x, side === "bottom" ? y + h - size : y, vertical ? size : w, vertical ? h : size, { bar: true, z: 40, live: id === active });
    if (vertical) { w -= size; if (side === "left") x += size; } else { h -= size; if (side === "top") y += size; }
  }
  const rest = open.filter((id) => !docked.includes(id)), main = rest.includes(active) ? active : rest[0];
  const near = rest.filter((id) => id !== main);
  const cx = x + w / 2, cy = y + h / 2;

  switch (rest.length ? form : "none") {
    case "split": {
      const want = a.split.filter((id) => rest.includes(id)), pair = want.length > 1 ? want : [main, ...recent, ...near].filter((id, i, all) => id && rest.includes(id) && all.indexOf(id) === i).slice(0, 2);
      if (!pair.includes(main)) pair[pair.length - 1] = main;
      if (pair.length < 2) { put(main, x, y, w, h); break; }
      const side = !phone, r = a.ratio, gap = 10;
      const sizes = pair.length === 2 ? [r, 1 - r] : [1 / 3, 1 / 3, 1 / 3], total = (side ? w : h) - gap * (pair.length - 1);
      let at = 0;
      pair.forEach((id, i) => { const s = total * sizes[i]; if (side) put(id, x + at, y, s, h, { bar: true }); else put(id, x, y + at, w, s, { bar: true }); at += s + gap; });
      if (pair.length === 2) divider = side ? { x: x + total * r, y, w: gap, h, vertical: true } : { x, y: y + total * r, w, h: gap, vertical: false };
      break;
    }
    case "research": {
      if (!near.length) { put(main, x, y, w, h, { bar: true }); break; }
      if (phone) { const th = Math.min(132, h * 0.27), tw = Math.min(150, (w - G) / Math.min(2.4, near.length) - G); put(main, x, y, w, h - th - G, { bar: true }); near.forEach((id, i) => put(id, x + G + i * (tw + G), y + h - th, tw, th - 4, { bar: true })); }
      else { const side = Math.min(360, w * 0.34), each = Math.max(120, (h - G * near.length) / Math.min(4, near.length)); put(main, x, y, w - side - G, h, { bar: true }); near.forEach((id, i) => put(id, x + w - side, y + i * (each + G), side, each, { bar: true })); }
      break;
    }
    case "spatial": {
      // An arc: the page being read is in front, its neighbours turn toward it.
      const mw = w * (phone ? 0.84 : 0.62), mh = h * (phone ? 0.9 : 0.92);
      const i0 = rest.indexOf(main);
      rest.forEach((id) => { const k = rest.indexOf(id) - i0, d = Math.abs(k); if (!k) put(id, cx - mw / 2, cy - mh / 2, mw, mh, { bar: true, z: 50 }); else put(id, cx - mw / 2 + Math.sign(k) * (w * (phone ? 0.3 : 0.27) + (d - 1) * w * 0.1), cy - mh / 2, mw, mh, { bar: true, scale: Math.max(0.5, 0.84 - d * 0.09), rotateY: -Math.sign(k) * Math.min(58, 40 + d * 6), z: 40 - d, opacity: d > 3 ? 0 : 1, shown: d <= 3 }); });
      break;
    }
    case "galaxy": {
      // Pages stand where the arms of the environment's own galaxy are; the one being read is its core.
      const mw = w * (phone ? 0.88 : 0.6), mh = h * (phone ? 0.62 : 0.74), size = phone ? 92 : 150, p = formPoints(shape, Math.max(64, near.length * 16));
      put(main, cx - mw / 2, phone ? y + h - mh - G : cy - mh / 2, mw, mh, { bar: true, free: true });
      near.forEach((id, i) => {
        const j = Math.floor(((i + 0.5) / near.length) * (p.length / 3)), ang = Math.atan2(p[j * 3 + 1], p[j * 3]) + i * 0.4;
        const at = phone ? { px: x + G + ((i % 4) * (w - G * 2 - size)) / Math.max(1, Math.min(3, near.length - 1)), py: y + G + Math.floor(i / 4) * 70 + Math.abs(Math.sin(ang * 2)) * 44 } : { px: cx + Math.cos(ang) * w * 0.41 - size / 2, py: cy + Math.sin(ang) * h * 0.4 - size / 2 };
        put(id, clamp(at.px, x + 4, x + w - size - 4), clamp(at.py, y + 4, y + h - size - 4), size, size, { round: true, z: 60 + i });
      });
      break;
    }
    case "wall": {
      // Posters on one wall: the page being read fills most of it, the others are pasted in a band above, touching.
      if (!near.length) { put(main, x, y, w, h, { bar: true }); break; }
      const rows = !phone && near.length > 5 ? 2 : 1, per = Math.ceil(near.length / rows), band = Math.min(h * 0.32, (phone ? 118 : 148) * rows), each = Math.max(phone ? 96 : 120, w / per), th = band / rows;
      near.forEach((id, i) => put(id, x + (i % per) * (per > 1 ? Math.min(each, (w - each) / (per - 1)) : each), y + Math.floor(i / per) * th, Math.min(each, w * 0.5), th - 4, { bar: true, z: 20 + i }));
      put(main, x, y + band, w, h - band, { bar: true });
      break;
    }
    case "feathers": {
      // A hand fan: the page being read stands at the foot, the others open along an arc above it, turned toward the sides.
      if (!near.length) { put(main, x, y, w, h, { bar: true }); break; }
      const mw = w * (phone ? 0.86 : 0.56), mh = h * (phone ? 0.58 : 0.66), cxm = x + w / 2, base = y + h, R = h * (phone ? 0.46 : 0.58);
      put(main, cxm - mw / 2, base - mh, mw, mh, { bar: true, z: 40 });
      near.forEach((id, i) => {
        const t = near.length === 1 ? 0 : i / (near.length - 1) - 0.5, ang = t * (phone ? 1.5 : 1.25), size = (phone ? 72 : 104) * (1 - Math.abs(t) * 0.25);
        const px = cxm + Math.sin(ang) * R * 1.35 - size / 2, py = base - mh * 0.78 - Math.cos(ang) * R - size / 2;
        put(id, clamp(px, x + 4, x + w - size - 4), clamp(py, y + 4, base - mh - 8), size, size, { bar: true, round: true, rotateY: -t * 34, z: 20 + i });
      });
      break;
    }
    case "corridor": {
      // Parallel mirrors: the page being read stands full in the middle and the others stand behind it as reflections, each narrower and smaller.
      if (!near.length) { put(main, x, y, w, h, { bar: true }); break; }
      if (phone) { const top = y + 4, tw = (w - G * 3) / 2, rows = Math.ceil(near.length / 2);
        near.forEach((id, i) => put(id, x + G + (i % 2) * (tw + G), top + Math.floor(i / 2) * 64, tw, 58, { bar: true, z: 20 + i }));
        put(main, x, top + rows * 64 + 6, w, Math.max(120, h - rows * 64 - 10), { bar: true, z: 40 }); break; }
      const mw = w * 0.44, mh = h * 0.84; put(main, cx - mw / 2, cy - mh / 2, mw, mh, { bar: true, z: 50 });
      near.forEach((id, i) => { const k = Math.floor(i / 2), side = i % 2 ? 1 : -1, rw = Math.max(70, mw * (0.72 - k * 0.14)), rh = Math.max(70, mh * (0.74 - k * 0.14)), rx = side < 0 ? cx - mw / 2 - G - rw + k * 10 : cx + mw / 2 + G - k * 10, ry = cy - rh / 2;
        put(id, clamp(rx, x + 2, x + w - rw - 2), clamp(ry, y + 4, y + h - rh - 4), rw, rh, { bar: true, opacity: Math.max(0.5, 0.9 - k * 0.14), z: 30 - i }); });
      break;
    }
    case "mirror": {
      // A polished surface: the page being read is the object, the others stand as its reflections on both sides (below it on a phone).
      if (!near.length) { put(main, x, y, w, h, { bar: true }); break; }
      if (phone) { const top = y + 4, tw = (w - G * 3) / 2, rows = Math.ceil(near.length / 2);
        near.forEach((id, i) => put(id, x + G + (i % 2) * (tw + G), top + Math.floor(i / 2) * 64, tw, 58, { bar: true, z: 20 + i }));
        put(main, x, top + rows * 64 + 6, w, Math.max(120, h - rows * 64 - 10), { bar: true, z: 40 }); break; }
      const mw = w * 0.5, mh = h * 0.8; put(main, cx - mw / 2, cy - mh / 2, mw, mh, { bar: true, z: 50 });
      near.forEach((id, i) => { const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), rw = Math.max(90, mw * (0.46 - k * 0.1)), rh = Math.max(80, mh * (0.52 - k * 0.1)), rx = side < 0 ? cx - mw / 2 - rw - G - k * 6 : cx + mw / 2 + G + k * 6, ry = cy - rh / 2 + (k % 2 ? 1 : -1) * k * 10;
        put(id, clamp(rx, x + 2, x + w - rw - 2), clamp(ry, y + 4, y + h - rh - 4), rw, rh, { bar: true, opacity: Math.max(0.55, 0.92 - k * 0.12), rotateY: side * -28, z: 30 - i }); });
      break;
    }
    case "street": {
      // Houses along one street: the page being read is the front room, the others stand beside it as neighbours, each a little smaller.
      if (!near.length) { put(main, x, y, w, h, { bar: true }); break; }
      if (phone) { const top = y + 4, rh = 92, tw = Math.min(120, (w - G * 4) / 2);
        near.forEach((id, i) => { put(id, x + G + (i % 2) * (tw + G), top + Math.floor(i / 2) * (rh + G), tw, rh, { bar: true, z: 20 + i }); });
        const used = Math.ceil(near.length / 2) * (rh + G); put(main, x, top + used + 4, w, Math.max(120, h - used - 8), { bar: true, z: 40 }); break; }
      const n2 = near.length, tw = Math.min(240, (w - G * (n2 + 4)) / (n2 + 1)), th = h * 0.42, total = tw * (n2 + 1) + G * n2, left = x + Math.max(G, (w - total) / 2);
      near.forEach((id, i) => put(id, left + i * (tw + G), y + G + (i % 2) * 14, tw, th, { bar: true, z: 20 + i }));
      put(main, left + Math.round(n2 / 2) * (tw + G), y + th + G * 2 + 14, tw, Math.max(160, h - th - G * 3 - 14), { bar: true, z: 40 });
      break;
    }
    case "canvas": case "documents": case "floating": {
      rest.forEach((id) => {
        const n = ids.indexOf(id), p = place(id), i = near.indexOf(id);
        let d: { x: number; y: number; w: number; h: number };
        if (form === "floating") d = id === main ? { x: phone ? 0.03 : 0.16, y: near.length ? (phone ? 0.23 : 0.05) : 0.04, w: phone ? 0.94 : 0.68, h: near.length ? (phone ? 0.73 : 0.88) : 0.92 } : phone ? { x: 0.03 + (i % 3) * 0.325, y: 0.02 + Math.floor(i / 3) * 0.05, w: 0.3, h: 0.19 } : { x: i % 2 ? 0.79 : 0.02, y: 0.08 + Math.floor(i / 2) * 0.3, w: 0.2, h: 0.26 };
        else if (form === "canvas") { const c = phone ? 2 : 3; d = { x: 0.03 + (n % c) * (phone ? 0.5 : 0.33) , y: 0.03 + Math.floor(n / c) * (phone ? 0.36 : 0.5) + (n % c) * 0.03, w: phone ? 0.46 : 0.3, h: phone ? 0.32 : 0.44 }; }
        else d = phone ? { x: 0.02 + (n % 4) * 0.045, y: 0.02 + (n % 4) * 0.075, w: 0.82, h: 0.68 } : { x: 0.03 + (n % 5) * 0.09, y: 0.03 + (n % 5) * 0.075, w: 0.56, h: 0.62 };
        // A place the person chose belongs to the free forms; floating keeps its own satellites until they are moved.
        const pw = (p.w ?? d.w) * w, ph = (p.h ?? d.h) * h;
        put(id, x + clamp((p.x ?? d.x) * w, -pw * 0.6, w - pw * 0.4), y + clamp((p.y ?? d.y) * h, 0, h - 40), pw, ph, { bar: true, free: true, z: (id === main && form !== "canvas" ? 500 : 10) + (p.z ?? n * 0.01) * 1 });
      });
      break;
    }
    case "none": break;
    default: put(main, x, y, w, h);
  }
  const ranks = [...out.values()].sort((m, n) => m.z - n.z);
  ranks.forEach((p, i) => { p.z = i + 1; });
  return { panes: ids.map((id) => { if (!out.has(id)) hide(id); return out.get(id)!; }), tray, divider };
}

/* ---------------- tabs as structures ---------------- */

export interface TabNode { id: string; x: number; y: number; w: number; h: number; rotate: number; /** Title shown; otherwise only the page's mark. */ named: boolean }
export interface TabLayout { nodes: TabNode[]; width: number; height: number; /** Drawn behind the tabs: the current, the limb, the trace that joins them. */ path: string }

export function tabLayout(form: TabForm, ids: string[], active: string, W: number, parents: Record<string, string | undefined> = {}): TabLayout {
  const n = ids.length, nodes: TabNode[] = [], f = (v: number) => v.toFixed(1);
  const add = (id: string, x: number, y: number, w: number, h: number, rotate = 0, named = true) => nodes.push({ id, x, y, w, h, rotate, named });
  switch (form) {
    case "bubbles": {
      let x = 10;
      ids.forEach((id, i) => { const on = id === active, w = on ? 138 : 46; add(id, x, 13 + Math.sin(i * 1.5) * 9, w, 46, 0, on); x += w + 12; });
      const last = nodes.at(-1)!, width = Math.max(W, last.x + last.w + 12);
      return { nodes, width, height: 74, path: `M0 38 ${Array.from({ length: Math.ceil(width / 56) }, (_, i) => `Q${i * 56 + 14} ${i % 2 ? 56 : 20} ${i * 56 + 28} 38 T${(i + 1) * 56} 38`).join(" ")}` };
    }
    case "branches": {
      // A page opened from another grows out of it.
      const depth = (id: string, seen = 0): number => { const p = parents[id]; return p && ids.includes(p) && seen < 3 ? 1 + depth(p, seen + 1) : 0; };
      let path = "";
      const cols = Math.max(1, Math.floor((W - 34) / 128)), rows = Math.max(1, Math.min(3, Math.ceil(n / cols))), stem = 14;
      const per = Math.ceil(n / rows);
      ids.forEach((id, i) => {
        const row = i % rows, col = Math.floor(i / rows), x = 30 + col * 128 + Math.min(18, depth(id) * 9), y = 6 + row * 36;
        add(id, x, y, 118, 32);
        const p = nodes.find((k) => k.id === parents[id]);
        path += p ? `M${f(p.x + 12)} ${f(p.y + 30)} C${f(p.x + 6)} ${f(y + 16)} ${f(x - 14)} ${f(y + 16)} ${f(x)} ${f(y + 16)} ` : `M${stem + col * 128} ${rows * 36 + 6} C${stem + col * 128} ${f(y + 18)} ${f(x - 12)} ${f(y + 16)} ${f(x)} ${f(y + 16)} `;
      });
      return { nodes, width: Math.max(W, 30 + per * 128 + 12), height: rows * 36 + 10, path: `M0 ${rows * 36 + 6} L${Math.max(W, per * 128)} ${rows * 36 + 6} ${path}` };
    }
    case "petals": {
      // An open fan round the page being read.
      const R = 58, cx = Math.max(W / 2, n * 27 + 20), cy = 88, others = ids.filter((t) => t !== active);
      others.forEach((id, i) => { const span = Math.min(Math.PI * 0.94, others.length * 0.5), t = others.length === 1 ? -Math.PI * 0.82 : -Math.PI / 2 - span / 2 + (span * i) / (others.length - 1), wide = Math.max(1, others.length / 5); add(id, cx + Math.cos(t) * R * 1.75 * wide - 22, cy + Math.sin(t) * R - 24, 44, 48, (t * 180) / Math.PI + 90, false); });
      add(active, cx - 62, cy - 24, 124, 40);
      return { nodes, width: Math.max(W, cx * 2), height: 110, path: "" };
    }
    case "shards": {
      const w = Math.max(96, Math.min(150, (W - 34) / Math.max(1, n) + 14));
      // The open one is wider: between its mark and its close key there has to be room for its name.
      let x = 6;
      ids.forEach((id, i) => { const mine = id === active ? Math.max(w, 158) : w; add(id, x, i % 2 ? 12 : 4, mine, 40); x += mine - 14; });
      return { nodes, width: Math.max(W, x + 26), height: 56, path: "" };
    }
    case "nodes": {
      const w = 104, gap = 26;
      ids.forEach((id, i) => add(id, 14 + i * (w + gap), i % 2 ? 44 : 6, w, 34));
      const path = nodes.map((k, i) => { const m = nodes[i + 1]; if (!m) return ""; const mx = k.x + k.w + gap / 2; return `M${f(k.x + k.w)} ${f(k.y + 17)} H${f(mx)} V${f(m.y + 17)} H${f(m.x)} `; }).join("");
      return { nodes, width: Math.max(W, 14 + n * (w + gap) + 12), height: 84, path: `M0 ${nodes[0].y + 17} H${nodes[0].x} ${path}` };
    }
    case "notes": {
      const w = 108;
      ids.forEach((id, i) => add(id, 12 + i * (w + 6), 10 + (i % 3) * 3, w, 44, [-3, 2, -1.2, 3.2][i % 4]));
      return { nodes, width: Math.max(W, 12 + n * (w + 6) + 12), height: 70, path: "" };
    }
    case "vents": {
      // Vents along one line of lava: the open one stands higher.
      const w = 116;
      ids.forEach((id, i) => { const on = id === active; add(id, 10 + i * (w - 6) + (i > ids.indexOf(active) ? 22 : 0), on ? 4 : 14, on ? w + 22 : w, on ? 44 : 34); });
      const width = Math.max(W, 10 + n * (w - 6) + 44);
      return { nodes, width, height: 56, path: `M0 51 ${Array.from({ length: Math.ceil(width / 40) }, (_, i) => `Q${i * 40 + 10} ${i % 2 ? 54 : 48} ${i * 40 + 20} 51 T${(i + 1) * 40} 51`).join(" ")}` };
    }
    case "lines": {
      // Lines of one listing, two to a row on a phone, read left to right and down.
      const cols = Math.max(1, Math.floor((W - 12) / 176)), rows = Math.max(1, Math.min(3, Math.ceil(n / cols))), per = Math.ceil(n / rows), w = Math.max(168, Math.min(260, (W - 16) / Math.max(cols, 1) - 6));
      ids.forEach((id, i) => add(id, 8 + Math.floor(i / rows) * (w + 6), 4 + (i % rows) * 34, w, 32));
      return { nodes, width: Math.max(W, 8 + per * (w + 6) + 4), height: rows * 34 + 6, path: "" };
    }
    case "stickers": {
      // Name stickers slapped on by hand: none of them straight, each a little over the last.
      const w = 124;
      ids.forEach((id, i) => add(id, 10 + i * (w - 4), 10 + (i % 2) * 5, w, 46, [-2.4, 1.6, -0.8, 2.6, -1.8][i % 5]));
      return { nodes, width: Math.max(W, 10 + n * (w - 4) + 18), height: 70, path: "" };
    }
    case "frames": {
      // Rectangular frames set inside each other along one line: the open one is the widest, with a double rim.
      const gap = 8, widths = ids.map((id) => (id === active ? 134 : 62)), total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1), left = Math.max(6, Math.round((Math.max(W, total + 12) - total) / 2));
      let x = left; ids.forEach((id, i) => { const w = widths[i], on = id === active; add(id, x, on ? 2 : 8, w, on ? 42 : 34, 0, on); x += w + gap; });
      return { nodes, width: Math.max(W, total + 12), height: 48, path: "" };
    }
    case "eyes": {
      // Eyes set along a feather's arc: the open one is the wide pupil, the others sit a little lower on either side.
      const gap = 6, widths = ids.map((id) => (id === active ? 116 : 54)), total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1), left = Math.max(6, Math.round((Math.max(W, total + 12) - total) / 2)), mid = (n - 1) / 2;
      let x = left;
      ids.forEach((id, i) => { const w = widths[i], t = n === 1 ? 0 : i - mid, y = 4 + Math.round(Math.abs(t) * 18), on = id === active; add(id, x, y, w, on ? 40 : 34, t * 7, on); x += w + gap; });
      return { nodes, width: Math.max(W, total + 12), height: 4 + Math.round(mid * 18) + 44, path: "" };
    }
    case "windows": {
      // House windows along a wall, two floors high; the open one is a wide lit window with a sill.
      const gap = 6, widths = ids.map((id) => (id === active ? 122 : 56)), total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1), left = Math.max(6, Math.round((Math.max(W, total + 12) - total) / 2));
      let x = left; ids.forEach((id, i) => { const w = widths[i], on = id === active; add(id, x, i % 2 ? 26 : 4, w, on ? 42 : 36, 0, on); x += w + gap; });
      return { nodes, width: Math.max(W, total + 12), height: 72, path: "" };
    }
    case "seams": {
      // Plates welded side by side on one polished band; the open one is a seam of light, a little wider and lifted.
      const gap = 4, widths = ids.map((id) => (id === active ? 132 : 58)), total = widths.reduce((a, b) => a + b, 0) + gap * (n - 1), left = Math.max(6, Math.round((Math.max(W, total + 12) - total) / 2));
      let x = left; ids.forEach((id, i) => { const w = widths[i], on = id === active; add(id, x, on ? 2 : 10 + (i % 2) * 3, w, on ? 40 : 34, 0, on); x += w + gap; });
      return { nodes, width: Math.max(W, total + 12), height: 48, path: "" };
    }
    default: {
      const w = 132;
      ids.forEach((id, i) => add(id, 8 + i * (w + 4), 6, w, 34));
      return { nodes, width: Math.max(W, 8 + n * (w + 4) + 12), height: 40, path: "" };
    }
  }
}
