/** What LÉLU designs: ask her for one, and see every attempt she made, with what failed and what she learned. */
import { useState, useSyncExternalStore } from "react";
import EnvironmentRegistry from "../../../../../core/environment/EnvironmentRegistry";
import type { EnvironmentDefinition } from "../../../../../core/environment/EnvironmentSchema";
import VisualAuthor, { STUDIES_KEY, type Study } from "../../../../../core/environment/VisualAuthor";
import KvStore from "../../../../../core/storage/KvStore";

const SAID: Record<Study["outcome"], string> = { presented: "waiting for your decision", saved: "kept in the library", approved: "you kept it", rejected: "you did not want it", superseded: "replaced by a newer one", failed: "did not pass her own checks, so it was not shown" };
const key = () => JSON.stringify(KvStore.getInstance().get(STUDIES_KEY) ?? []).length + (VisualAuthor.studies()[0]?.id ?? "") + (VisualAuthor.studies()[0]?.outcome ?? "");

export default function ByLelu({ onEdit }: { onEdit: (d: EnvironmentDefinition) => void }) {
  useSyncExternalStore(VisualAuthor.subscribe, key, key);
  const [idea, setIdea] = useState(""), [busy, setBusy] = useState(false), [say, setSay] = useState("");
  const studies = VisualAuthor.studies(), chance = studies.length && studies[0].outcome === "presented" ? undefined : VisualAuthor.opportunities()[0];
  async function ask(concept: string, trigger: Study["trigger"]) {
    setBusy(true); setSay("She is designing: three variants, each built and measured in an isolated preview.");
    try { const r = await VisualAuthor.design({ concept, trigger }); setSay(r.ok ? `${r.study.name} is on screen as a preview. Keep it or refuse it in the bar.` : `Not shown: ${r.reason}`); }
    catch (e) { setSay(e instanceof Error ? e.message : "It did not work."); }
    setBusy(false);
  }
  return (
    <section data-by-lelu>
      <h3>Designed by LÉLU</h3>
      <form className="es-ask" onSubmit={(e) => { e.preventDefault(); if (idea.trim()) void ask(idea.trim(), "asked"); }}>
        <input value={idea} disabled={busy} onChange={(e) => setIdea(e.target.value)} placeholder="A place, a material, a kind of light" aria-label="An idea for a new environment" />
        <button type="submit" disabled={busy || !idea.trim()} data-ask-lelu>{busy ? "Designing" : "Ask her"}</button>
      </form>
      {chance && !busy ? <p className="es-hint">She noticed: {chance.evidence}. <button type="button" data-lelu-idea onClick={() => void ask(chance.concept, "noticed")}>Let her try “{chance.concept}”</button></p> : null}
      {say ? <p role="status">{say}</p> : null}
      {studies.slice(0, 8).map((s) => {
        const d = s.environment ? EnvironmentRegistry.get(s.environment.id, s.environment.version) : null;
        return (
          <details key={s.id} className="es-study" data-study={s.outcome}>
            <summary><b>{s.name}</b> <small>{SAID[s.outcome]}</small></summary>
            <p>{s.concept}. {s.because.join(". ")}.</p>
            <ul className="es-list">{s.variants.map((v, i) => <li key={i}>{v.form}, {v.browser} browser: {Math.round(v.score * 100)} of 100{v.failed.length ? `; failed: ${v.failed.join("; ")}` : ""}</li>)}</ul>
            {s.revisions.slice(1).map((r) => <p key={r.version}>Version {r.version}: {r.fixes.join("; ")}. {r.failed.length ? `Still failing: ${r.failed.join("; ")}` : "Passed."}</p>)}
            {s.lessons.length ? <p>Learned: {s.lessons.join(". ")}.</p> : null}
            {d ? <button type="button" onClick={() => onEdit(d)}>Open it in the editor</button> : null}
          </details>
        );
      })}
    </section>
  );
}
