/**
 * ENVIRONMENTS (Mission 47.1): make one from a picture, see why it looks as it does, change anything, try it
 * on the whole app, approve it, and return to any version.
 *
 * It edits a DRAFT. Trying it is a proposal to the one authority (InterfaceOrchestrator); nothing becomes
 * the live environment without the person's approval. The draft survives closing the window or the app.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import EnvironmentEngine from "../../../../../core/environment/EnvironmentEngine";
import EnvironmentRegistry, { REGISTRY_KEY } from "../../../../../core/environment/EnvironmentRegistry";
import { BROWSER_FORMS, CORNERS, ENV_COMPOSITIONS, INTERACTIONS, NOTE_ENTRIES, PALETTE_KEYS, TAB_FORMS, validateEnvironment, type EnvironmentDefinition } from "../../../../../core/environment/EnvironmentSchema";
import { designFromImage, KITS } from "../../../../../core/environment/designer";
import { FORMS, type Form } from "../../../../../core/environment/forms";
import { describeFeatures, type ImageFeatures } from "../../../../../core/environment/imageAnalysis";
import { contrastRatio } from "../../../../../core/interface/DesignTokens";
import { FONT_LIBRARY, PERMITTED_FONT_LICENCES } from "../../../../../core/interface/FontLibrary";
import { readFontFile, type FontFileInfo } from "../../../../../core/interface/fontFile";
import ImportedFonts from "../../../../../core/interface/ImportedFonts";
import InterfaceOrchestrator from "../../../../../core/interface/InterfaceOrchestrator";
import KvStore from "../../../../../core/storage/KvStore";
import { imageUrl, listImages, putImage } from "../../../worlds/workspaceImages";
import { useGenesis } from "../../GenesisCore";
import GenesisWindowFrame from "../../GenesisWindowFrame";
import useInterface from "../../interface/useInterface";
import ThemeControls from "../ThemeControls";
import useEnvironment from "../useEnvironment";
import MiniPreview from "./MiniPreview";
import { pictureToEnvironment, STAGES, type Stage } from "./pictureToEnvironment";
import ByLelu from "./ByLelu";
import "./studio.css";

const DRAFT_KEY = "lelu.environment-draft.v1";
interface Draft { definition: EnvironmentDefinition; features?: ImageFeatures; decisions?: string[]; stages?: Stage[] }
const FORM_NAMES: Record<Form, string> = { fluid: "Water", branching: "Branches", petal: "Petals", crystalline: "Crystal", circuit: "Circuit", handdrawn: "Drawing", molten: "Molten", code: "Code", sprayed: "Spray", plumed: "Feathers", chromed: "Chrome", inked: "Ink", mirrored: "Mirrors", neutral: "Plain" };
const COLOUR_NAMES: Record<string, string> = { paper: "Surface", paper2: "Inset", ink: "Text", ink2: "Quiet text", accent: "Accent 1", accent2: "Accent 2", accent3: "Accent 3", rule: "Lines", frame: "Frames", bar: "Title bar", barInk: "Title text", danger: "Danger", success: "Success", warning: "Warning" };
const registryKey = () => EnvironmentRegistry.list().map((d) => `${d.id}@${d.version}`).join();
const fontKey = () => ImportedFonts.list().map((f) => `${f.id}:${f.faces?.length ?? 0}`).join();

function loadDraft(): Draft | null {
  const raw = KvStore.getInstance().get<Draft>(DRAFT_KEY), d = raw && validateEnvironment(raw.definition).definition;
  return d ? { ...raw, definition: d } : null;
}
/** Sets one value by path ("palette.accent") and lets the schema decide what is allowed. */
function withValue(d: EnvironmentDefinition, path: string, value: unknown): EnvironmentDefinition {
  const next = structuredClone(d) as unknown as Record<string, unknown>, keys = path.split(".");
  let at = next;
  for (const k of keys.slice(0, -1)) at = at[k] as Record<string, unknown>;
  at[keys.at(-1)!] = value;
  return validateEnvironment(next).definition ?? d;
}

export default function EnvironmentStudio({ onClose }: { onClose: () => void }) {
  const genesis = useGenesis(), engine = EnvironmentEngine.getInstance(), { shown } = useEnvironment(), view = useInterface();
  useSyncExternalStore(EnvironmentRegistry.subscribe, registryKey, registryKey);
  useSyncExternalStore(ImportedFonts.subscribe, fontKey, fontKey);
  const [draft, setDraftState] = useState<Draft | null>(loadDraft);
  const [stages, setStages] = useState<Stage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [say, setSay] = useState<{ ok: boolean; text: string } | null>(null);
  const [part, setPart] = useState("look");
  const [pictures, setPictures] = useState<Array<{ src: string; url: string }>>([]);
  const last = useRef<{ blob?: Blob; src?: string; name: string } | null>(null);
  const d = draft?.definition ?? null;

  const setDraft = (next: Draft | null) => { setDraftState(next); if (next) KvStore.getInstance().set(DRAFT_KEY, next); else KvStore.getInstance().remove(DRAFT_KEY); };
  const edit = (path: string, value: unknown) => draft && setDraft({ ...draft, definition: withValue(draft.definition, path, value) });

  useEffect(() => {
    let live = true;
    void listImages(12).then((all) => Promise.all(all.map(async (src) => ({ src, url: (await imageUrl(src)) ?? "" })))).then((all) => live && setPictures(all.filter((p) => p.url))).catch(() => undefined);
    return () => { live = false; };
  }, [draft?.definition.assets.source]);

  // While a draft of this environment is being tried on the whole app, edits show there too.
  const trying = view.previewing?.next.environment ?? null, tryingId = view.previewing?.id;
  useEffect(() => {
    if (!d || !trying || trying.id !== d.id || JSON.stringify(trying) === JSON.stringify(d)) return;
    const t = window.setTimeout(() => {
      const o = InterfaceOrchestrator.getInstance();
      const r = engine.preview(d, `Try ${d.name}`, "immediate");
      if (r.ok && tryingId) o.decide(tryingId, "rejected");
    }, 260);
    return () => window.clearTimeout(t);
  }, [d, trying, tryingId, engine]);

  async function make(input: { blob?: Blob; src?: string; name: string }, form?: Form) {
    last.current = input;
    setBusy(true);
    setSay(null);
    let now: Stage[] = STAGES;
    try {
      const r = await pictureToEnvironment({ ...input, id: EnvironmentRegistry.freeId(input.name), form }, (s) => { now = s; setStages(s); });
      setDraft({ definition: r.definition, features: r.features, decisions: r.decisions, stages: now });
      setStages(null);
      setSay({ ok: true, text: `${r.definition.name} is ready to look at. Nothing in the app has changed yet.` });
    } catch (e) {
      setSay({ ok: false, text: `${((m) => m.charAt(0).toUpperCase() + m.slice(1))(e instanceof Error ? e.message : "it did not work")}. Your environment is as it was${draft ? ", and so is your last draft" : ""}.` });
    } finally { setBusy(false); }
  }
  const pick = (file: File | undefined) => file && void make({ blob: file, name: nameFrom(file.name) });
  const reshape = (form: Form) => {
    if (!d) return;
    if (draft?.features) {
      const r = designFromImage(draft.features, { id: d.id, name: d.name, origin: d.origin === "builtin" ? "user" : (d.origin as "image"), form, parent: d.parent, assets: d.assets, motifs: d.motifs });
      setDraft({ ...draft, definition: { ...r.definition, version: d.version }, decisions: r.decisions });
    } else {
      const k = KITS[form], next = validateEnvironment({ ...d, geometry: { ...d.geometry, form, corner: k.corner }, windows: { composition: k.composition }, browser: { ...d.browser, form: k.browser, tabs: k.tabs }, notifications: { ...d.notifications, entry: k.entry }, interaction: k.interaction, world: { ...d.world, layers: d.world.layers.map((l) => (l.kind === "form-galaxy" ? { ...l, params: { ...l.params, form } } : l)) } }).definition;
      if (next) setDraft({ ...draft!, definition: next });
    }
  };
  const start = (from: EnvironmentDefinition) => {
    const builtin = from.origin === "builtin";
    setDraft({ definition: builtin ? { ...structuredClone(from), id: EnvironmentRegistry.freeId(`my-${from.id}`), name: `My ${from.name}`.slice(0, 60), origin: "user", parent: from.id, version: 1 } : structuredClone(from) });
    setSay(null);
  };
  const tryIt = () => {
    if (!d) return;
    const r = engine.preview(d, `Turn the app into ${d.name}`);
    if (!r.ok) return setSay({ ok: false, text: r.reason ?? "It could not be shown." });
    genesis.minimizeModule("environments");
  };
  const save = () => {
    if (!d) return;
    const r = EnvironmentRegistry.save(d);
    if (r.definition && draft) setDraft({ ...draft, definition: r.definition });
    setSay(r.definition ? { ok: true, text: `Saved ${r.definition.name}, version ${r.definition.version}. It is in your list; the app has not changed.` } : { ok: false, text: r.issues.join("; ") });
  };
  const readable = useMemo(() => (d ? ([["Text", d.palette.ink, d.palette.paper], ["Quiet text", d.palette.ink2, d.palette.paper], ["Title bar", d.palette.barInk, d.palette.bar], ["On a button", d.palette.paper, d.palette.accent]] as const).map(([n, a, b]) => ({ n, r: contrastRatio(a, b) })) : []), [d]);

  return (
    <GenesisWindowFrame title="Environments" onClose={onClose} width="min(94vw, 760px)">
      <div className="es" data-environment-studio-window>
        <section>
          <h3>Worlds and themes</h3>
          <ThemeControls />
        </section>
        <section className="es-start">
          <label className="es-pick" data-busy={busy}>
            <b>{busy ? "Working…" : "Choose a picture"}</b>
            <span>Its colours, shapes, light and grain become a new environment. The picture stays on this device.</span>
            <input type="file" accept="image/*" disabled={busy} data-environment-file onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ""; }} />
          </label>
          {pictures.length ? <div className="es-pictures" aria-label="Pictures already here">{pictures.map((p) => <button key={p.src} type="button" data-cl-keep disabled={busy} aria-label="Use this picture" data-on={d?.assets.source === p.src} onClick={() => void make({ src: p.src, name: "Picture world" })}><img src={p.url} alt="" /></button>)}</div> : null}
          {stages && (busy || say?.ok === false) ? <ol className="es-stages">{stages.map((s) => <StageRow key={s.id} s={s} />)}</ol> : null}
          {say ? <p className="es-say" role="status" data-ok={say.ok}>{say.text}{!say.ok && last.current ? <button type="button" onClick={() => void make(last.current!)}>Try again</button> : null}</p> : null}
        </section>

        {d && draft ? (
          <>
            <section className="es-draft">
              <div className="es-name"><input aria-label="Name" value={d.name} maxLength={60} onChange={(e) => setDraft({ ...draft, definition: { ...d, name: e.target.value } })} onBlur={() => !d.name.trim() && edit("name", "Untitled")} /><small>Draft{d.version > 1 ? `, version ${d.version}` : ""}</small></div>
              <MiniPreview d={d} />
              <div className="es-actions">
                <button type="button" data-primary data-environment-try onClick={tryIt}>Try it on the whole app</button>
                <button type="button" data-environment-save onClick={save}>Save version</button>
                <button type="button" onClick={() => { setDraft(null); setStages(null); setSay(null); }}>Discard draft</button>
              </div>
              <p className="es-read">{readable.map((r) => <span key={r.n} data-ok={r.r >= 4.5 || (r.n === "On a button" && r.r >= 3)}>{r.n} {r.r.toFixed(1)}:1</span>)}</p>
            </section>

            {draft.features ? (
              <section>
                <h3>What was read</h3>
                <div className="es-swatches">{draft.features.palette.map((s) => <i key={s.hex} style={{ background: s.hex, flexGrow: Math.max(0.06, s.share) }} title={`${s.hex} ${Math.round(s.share * 100)}%`} />)}</div>
                <ul className="es-list">{describeFeatures(draft.features).map((t) => <li key={t}>{t}</li>)}</ul>
                <details><summary>How that became the design</summary><ul className="es-list">{(draft.decisions ?? []).map((t) => <li key={t}>{t}</li>)}{(draft.stages ?? []).filter((s) => s.note).map((s) => <li key={s.id}>{s.note}</li>)}</ul></details>
              </section>
            ) : null}

            <section>
              <h3>Structure</h3>
              <div className="es-chips" role="radiogroup" aria-label="Structure">{FORMS.map((f) => { const score = draft.features?.forms.find((s) => s.form === f)?.score; return <button key={f} type="button" role="radio" aria-checked={d.geometry.form === f} data-form={f} onClick={() => reshape(f)}>{FORM_NAMES[f]}{score !== undefined ? <small>{Math.round(score * 100)}</small> : null}</button>; })}</div>
              <div className="es-parts" role="tablist">{[["look", "Colour"], ["type", "Type"], ["shape", "Shape"], ["surface", "Surface"], ["parts", "Browser and notices"], ["move", "Movement"], ["world", "Galaxy"]].map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={part === id} data-part={id} onClick={() => setPart(id)}>{label}</button>)}</div>
              <div className="es-edit" key={part}>
                {part === "look" ? <div className="es-colours">{PALETTE_KEYS.map((k) => <label key={k}><input type="color" value={d.palette[k]} data-colour={k} onChange={(e) => edit(`palette.${k}`, e.target.value)} /><span>{COLOUR_NAMES[k]}</span></label>)}</div> : null}
                {part === "type" ? <TypeEditor d={d} edit={edit} say={(ok, text) => setSay({ ok, text })} /> : null}
                {part === "shape" ? <><Pick label="Corners" path="geometry.corner" all={CORNERS} d={d} edit={edit} /><Pick label="Window arrangement" path="windows.composition" all={ENV_COMPOSITIONS} d={d} edit={edit} /><Slide label="Corner size" path="geometry.radius" lo={0} hi={48} step={1} d={d} edit={edit} /><Slide label="Line weight" path="geometry.rule" lo={0} hi={4} step={0.5} d={d} edit={edit} /><Slide label="Spacing" path="geometry.density" lo={0.8} hi={1.25} step={0.01} d={d} edit={edit} /></> : null}
                {part === "surface" ? <><Slide label="Solidity" path="materials.opacity" lo={0.55} hi={1} step={0.01} d={d} edit={edit} /><Slide label="Blur behind" path="materials.blur" lo={0} hi={40} step={1} d={d} edit={edit} /><Slide label="Shadow" path="materials.shadow" lo={0} hi={1} step={0.02} d={d} edit={edit} /><Slide label="Glow" path="materials.glow" lo={0} hi={1} step={0.02} d={d} edit={edit} /><Slide label="Grain from the picture" path="materials.textureOpacity" lo={0} hi={1} step={0.02} d={d} edit={edit} /><Slide label="Light from left to right" path="lighting.from.0" lo={-1} hi={1} step={0.05} d={d} edit={edit} /></> : null}
                {part === "parts" ? <><Pick label="Browser" path="browser.form" all={BROWSER_FORMS} d={d} edit={edit} /><Pick label="Tabs" path="browser.tabs" all={TAB_FORMS} d={d} edit={edit} /><Pick label="Toolbar" path="browser.toolbar" all={["full", "quiet"]} d={d} edit={edit} /><Pick label="Notices arrive" path="notifications.entry" all={NOTE_ENTRIES} d={d} edit={edit} /><Pick label="Notices sit" path="notifications.place" all={["top", "bottom"]} d={d} edit={edit} /></> : null}
                {part === "move" ? <><Pick label="Character" path="motion.profile" all={["still", "calm", "fluid", "lively"]} d={d} edit={edit} /><Pick label="Touch" path="interaction" all={INTERACTIONS} d={d} edit={edit} /><Slide label="Speed of controls (ms)" path="motion.durationMs" lo={0} hi={900} step={20} d={d} edit={edit} /><Slide label="Length of the change (ms)" path="transition.durationMs" lo={400} hi={6000} step={100} d={d} edit={edit} /></> : null}
                {part === "world" ? <div className="es-layers">{d.world.layers.filter((l) => l.slot !== "motion" && l.slot !== "spatialUI").map((l) => <div key={l.id}><span>{l.kind.replace(/-/g, " ")}</span><input type="range" aria-label={`${l.kind} strength`} min={0} max={1} step={0.05} value={l.opacity} onChange={(e) => edit("world.layers", d.world.layers.map((x) => (x.id === l.id ? { ...x, opacity: +e.target.value } : x)))} /><button type="button" disabled={l.kind === "sky" || l.kind === "form-galaxy"} onClick={() => edit("world.layers", d.world.layers.filter((x) => x.id !== l.id))}>Remove</button></div>)}</div> : null}
              </div>
            </section>
          </>
        ) : null}

        <ByLelu onEdit={start} />
        <section>
          <h3>Your environments</h3>
          <div className="es-library">{EnvironmentRegistry.list().map((e) => <Saved key={e.id} e={e} on={shown?.id === e.id} liveVersion={shown?.id === e.id ? shown.version : null} onUse={(x) => engine.apply(x)} onEdit={start} onExport={exportOne} onRemove={(id) => EnvironmentRegistry.remove(id)} />)}</div>
          <div className="es-actions">
            {shown ? <button type="button" onClick={() => engine.leave()}>Return to the original Cosmos</button> : null}
            <button type="button" disabled={!view.canUndo} data-environment-undo onClick={() => engine.restorePrevious()}>Go back one change</button>
            <label className="es-file">Import an environment file<input type="file" accept="application/json,.json" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void f.text().then((t) => { const r = validateEnvironment(JSON.parse(t)); if (!r.definition) throw new Error(r.issues.join("; ")); setDraft({ definition: { ...r.definition, id: EnvironmentRegistry.freeId(r.definition.id), origin: "user" } }); setSay({ ok: true, text: `${r.definition.name} was read. Pictures and grain made on another device do not travel with the file.` }); }).catch((x: unknown) => setSay({ ok: false, text: `That file is not an environment (${x instanceof Error ? x.message.slice(0, 120) : "unreadable"})` })); }} /></label>
          </div>
        </section>
      </div>
    </GenesisWindowFrame>
  );
}

const nameFrom = (file: string) => { const s = file.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim(); return /^(img|dsc|image|photo|screenshot|\d|[0-9a-f]{8})/i.test(s) || !s ? "Picture world" : s.charAt(0).toUpperCase() + s.slice(1, 40); };
function exportOne(d: EnvironmentDefinition) {
  const a = document.createElement("a"), u = URL.createObjectURL(new Blob([EnvironmentRegistry.exportJson(d)], { type: "application/json" }));
  a.href = u; a.download = `${d.id}-v${d.version}.lelu-environment.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(u), 4000);
}
function StageRow({ s }: { s: Stage }) { return <li data-state={s.state}><b>{s.label}</b><small>{s.state === "run" ? "working" : s.state === "wait" ? "" : s.state === "failed" ? s.note : `${s.ms} ms`}</small></li>; }

interface EditProps { label: string; path: string; d: EnvironmentDefinition; edit: (path: string, v: unknown) => void }
const at = (d: EnvironmentDefinition, path: string) => path.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)?.[k], d);
function Slide({ label, path, d, edit, lo, hi, step }: EditProps & { lo: number; hi: number; step: number }) {
  const v = at(d, path) as number;
  return <label className="es-slide"><span>{label}</span><input type="range" min={lo} max={hi} step={step} value={v} data-edit={path} onChange={(e) => edit(path, +e.target.value)} /><output>{Math.round(v * 100) / 100}</output></label>;
}
function Pick({ label, path, d, edit, all }: EditProps & { all: readonly string[] }) {
  return <label className="es-field"><span>{label}</span><select value={String(at(d, path))} data-edit={path} onChange={(e) => edit(path, e.target.value)}>{all.map((x) => <option key={x} value={x}>{x.charAt(0).toUpperCase() + x.slice(1)}</option>)}</select></label>;
}

function TypeEditor({ d, edit, say }: { d: EnvironmentDefinition; edit: EditProps["edit"]; say: (ok: boolean, text: string) => void }) {
  const mine = ImportedFonts.list();
  const [file, setFile] = useState<{ info: FontFileInfo; blob: Blob } | null>(null);
  const [licence, setLicence] = useState("");
  const choose = (label: string, path: string, only?: string) => (
    <label className="es-field"><span>{label}</span><select value={String(at(d, path))} data-edit={path} onChange={(e) => edit(path, e.target.value)}>
      {mine.length ? <optgroup label="Yours">{mine.map((f) => <option key={f.id} value={f.id}>{f.family}</option>)}</optgroup> : null}
      <optgroup label="Library">{FONT_LIBRARY.filter((f) => !only || f.category === only).map((f) => <option key={f.id} value={f.id}>{f.family}</option>)}</optgroup>
    </select></label>
  );
  const open = async (f: File | undefined) => {
    if (!f) return;
    try {
      if (f.size > 8e6) throw new Error("the font is larger than 8 MB");
      const buf = await f.arrayBuffer(), info = await readFontFile(new Uint8Array(buf), f.name);
      // The browser is the judge of whether it can draw this font; a broken file never gets as far as the library.
      await new FontFace("lelu-font-check", buf).load().catch(() => { throw new Error("this browser cannot draw that font"); });
      if (info.restricted) throw new Error(`the maker of ${info.family} does not allow it to be embedded`);
      setFile({ info, blob: f });
      setLicence(info.suggestedLicence ?? "");
    } catch (e) { setFile(null); say(false, `Font not added: ${e instanceof Error ? e.message : "unreadable file"}`); }
  };
  const add = async () => {
    if (!file) return;
    const { info } = file, wght = info.axes.find((a) => a.tag === "wght");
    const r = ImportedFonts.add({ family: info.family, url: await putImage(file.blob, true), licence, weight: wght ? `${Math.round(wght.min)} ${Math.round(wght.max)}` : String(info.weight), ...(info.style === "italic" ? { style: "italic" } : {}), axes: info.axes });
    if (!r.font) return say(false, r.error ?? "Font not added");
    edit("typography.heading", r.font.id);
    setFile(null);
    say(true, `${r.font.family} is in your library and is now the heading font of this draft.`);
  };
  const axes = mine.find((f) => f.id === d.typography.heading || f.id === d.typography.body)?.axes?.filter((a) => a.tag !== "wght") ?? [];
  return (
    <>
      {choose("Headings", "typography.heading")}{choose("Reading", "typography.body")}{choose("Code", "typography.mono", "mono")}
      <Slide label="Size" path="typography.size" lo={13} hi={20} step={0.5} d={d} edit={edit} /><Slide label="Step between sizes" path="typography.ratio" lo={1.05} hi={1.5} step={0.01} d={d} edit={edit} /><Slide label="Heading weight" path="typography.headWeight" lo={100} hi={900} step={100} d={d} edit={edit} /><Slide label="Line height" path="typography.lineHeight" lo={1.25} hi={2} step={0.01} d={d} edit={edit} />
      {axes.map((a) => <label className="es-slide" key={a.tag}><span>Axis {a.tag}</span><input type="range" min={a.min} max={a.max} step={(a.max - a.min) / 100} value={d.typography.axes?.[a.tag] ?? a.default} onChange={(e) => edit("typography.axes", { ...d.typography.axes, [a.tag]: +e.target.value })} /><output>{Math.round(d.typography.axes?.[a.tag] ?? a.default)}</output></label>)}
      <label className="es-file">Add your own font (WOFF2, WOFF, TTF, OTF)<input type="file" accept=".woff2,.woff,.ttf,.otf,font/*" data-font-file onChange={(e) => { void open(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {file ? (
        <div className="es-font" data-font-found>
          <b>{file.info.family}</b> {file.info.subfamily}, weight {file.info.weight}{file.info.axes.length ? `, adjustable: ${file.info.axes.map((a) => `${a.tag} ${a.min} to ${a.max}`).join(", ")}` : ""}.{file.info.complete ? "" : " Read from the file name: WOFF2 does not show its details."}
          <p>{file.info.licenceText ? `The file says: ${file.info.licenceText.slice(0, 180)}` : "The file does not say what its licence is."}</p>
          <label className="es-field"><span>Licence that lets you use it</span><select value={licence} data-font-licence onChange={(e) => setLicence(e.target.value)}><option value="">Choose…</option>{PERMITTED_FONT_LICENCES.map((l) => <option key={l} value={l}>{l === "user-owned" ? "I made or own this font" : l === "licensed" ? "I have a licence for it" : l}</option>)}</select></label>
          <button type="button" disabled={!licence} data-font-add onClick={() => void add()}>Add to my fonts</button>
        </div>
      ) : null}
      {mine.length ? <ul className="es-list">{mine.map((f) => <li key={f.id}>{f.family} ({f.licence}{f.faces?.length ? `, ${f.faces.length + 1} files` : ""}) <button type="button" onClick={() => ImportedFonts.remove(f.id)}>Remove</button></li>)}</ul> : null}
      <p className="es-hint">{d.typography.rationale}</p>
    </>
  );
}

function Saved({ e, on, liveVersion, onUse, onEdit, onExport, onRemove }: { e: EnvironmentDefinition; on: boolean; liveVersion: number | null; onUse: (d: EnvironmentDefinition) => void; onEdit: (d: EnvironmentDefinition) => void; onExport: (d: EnvironmentDefinition) => void; onRemove: (id: string) => void }) {
  const [open, setOpen] = useState(false), versions = EnvironmentRegistry.versions(e.id), p = e.palette;
  return (
    <div className="es-saved" data-saved={e.id} data-on={on}>
      <button type="button" data-cl-keep className="es-tile" aria-expanded={open} onClick={() => setOpen((x) => !x)} style={{ background: `linear-gradient(120deg, ${e.world.palette.sky.join(", ")})`, color: p.ink }}>
        <span style={{ background: p.paper }}><b>{e.name}</b><small>{on ? "On now" : e.origin === "builtin" ? "Built in" : e.origin === "lelu" ? "Made by LÉLU" : e.origin === "image" ? "From a picture" : "Yours"}{versions.length > 1 ? `, ${versions.length} versions` : ""}</small></span><i style={{ background: p.accent }} /><i style={{ background: p.accent2 }} /><i style={{ background: p.accent3 }} />
      </button>
      {open ? <div className="es-actions">
        {versions.map((v) => <button key={v.version} type="button" data-use={`${v.id}@${v.version}`} disabled={on && liveVersion === v.version} onClick={() => onUse(v)}>{versions.length > 1 ? `Use version ${v.version}` : "Use"}</button>)}
        <button type="button" onClick={() => onEdit(e)}>{e.origin === "builtin" ? "Edit a copy" : "Edit"}</button><button type="button" onClick={() => onExport(e)}>Export</button>
        {e.origin !== "builtin" && !on ? <button type="button" onClick={() => window.confirm(`Delete every saved version of ${e.name}?`) && onRemove(e.id)}>Delete</button> : null}
      </div> : null}
    </div>
  );
}
export { DRAFT_KEY, REGISTRY_KEY };
