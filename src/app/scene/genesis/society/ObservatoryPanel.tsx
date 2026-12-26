/**
 * ==========================================================
 * LÉLU — EVOLUTION OBSERVATORY
 *
 * What the society is doing and has done, read from the server's saved
 * state and its event ledger. Every number on this panel is a count of
 * records that can be opened; the History page lists the records
 * themselves. When the server does not answer, the panel says so and how
 * old the last reading is.
 * ==========================================================
 */

import { useEffect, useState } from "react";
import GenesisWindowFrame from "../GenesisWindowFrame";
import Gauntlet from "./Gauntlet";
import SocietyClient from "../../../../core/society/SocietyClient";
import type { RegionSnapshot, CosmosRegion } from "../../../../core/society/livingCosmos";
import { planetPosition, structurePosition } from "../../../../core/society/livingCosmos";
import type { RegionView, SocietyEventsPage, SocietyView } from "../../../../core/society/view";
import { openSocietyMap } from "./openMap";
import { ActivityPill, AgentLive, RelationshipHistory, useNames, WorkLine } from "./SocietyDetail";
import { visitRegion } from "./visitRegion";
import { ago, useSociety, useSocietyDetail } from "./useSociety";
import "./society.css";

const TABS = ["Society", "Cosmos", "Engineering", "Cognition", "Continuity", "History"] as const;
type Tab = (typeof TABS)[number];

function Meter({ label, value, max, note }: { label: string; value: number; max: number; note?: string }) {
  return (
    <div className="so-meter">
      <span>{label}</span>
      <b>{note ?? `${value} of ${max}`}</b>
      <i role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
        <em style={{ width: `${Math.min(100, (value / Math.max(max, 0.0001)) * 100)}%` }} />
      </i>
    </div>
  );
}

function useControl(): [string, (a: Parameters<SocietyClient["control"]>[0]) => void] {
  const [answer, setAnswer] = useState("");
  return [answer, (a) => void SocietyClient.getInstance().control(a).then((r) => setAnswer(r.reason))];
}

function SocietyTab({ view }: { view: SocietyView }) {
  const [open, setOpen] = useState<{ kind: "agent" | "relationship"; id: string } | null>(null);
  const offices = view.agents.filter((a) => a.rank !== "agent");
  if (open)
    return (
      <>
        <button type="button" className="so-back" onClick={() => setOpen(null)}>← Everyone</button>
        {open.kind === "agent" ? <AgentLive agentKey={open.id} onRelationship={(id) => setOpen({ kind: "relationship", id })} /> : <RelationshipHistory id={open.id} onAgent={(id) => setOpen({ kind: "agent", id })} />}
      </>
    );
  return (
    <>
      <div className="so-actions">
        <button type="button" onClick={() => openSocietyMap()}>Open the living map</button>
      </div>
      {offices.map((o) => (
        <div key={o.key} className="so-office">
          {[o, ...view.agents.filter((a) => a.rank === "agent" && a.office === o.key)].map((a) => (
            <button key={a.key} type="button" className="so-member" data-rank={a.rank} data-observatory-agent={a.key} onClick={() => setOpen({ kind: "agent", id: a.key })}>
              <b>{a.name}</b>
              <ActivityPill activity={a.activity} working={a.working} />
              <small>{a.current?.title ?? a.detail}</small>
            </button>
          ))}
        </div>
      ))}
    </>
  );
}

/** A region from above, as it was when the snapshot was taken. Drawn from the saved positions. */
export function RegionPlanView({ shot, tick }: { shot: Pick<RegionSnapshot, "planets" | "structures" | "hue" | "accent">; tick: number }) {
  const reach = Math.max(4, ...shot.planets.map((p) => p.orbit)) + 1.6;
  return (
    <svg viewBox={`${-reach} ${-reach} ${reach * 2} ${reach * 2}`} className="so-plan" role="img" aria-label={`${shot.planets.length} planets, ${shot.structures.length} structures`}>
      <circle r="0.9" fill={`hsl(${shot.hue} 85% 65%)`} />
      {shot.planets.map((p) => {
        const [x, , z] = planetPosition(p, tick);
        return (
          <g key={p.id}>
            <circle r={p.orbit} fill="none" stroke="rgba(148,163,184,.25)" strokeWidth="0.05" />
            <circle cx={x} cy={z} r={p.size} fill={`hsl(${p.hue} 60% 55%)`} />
          </g>
        );
      })}
      {shot.structures.map((s) => {
        const [x, , z] = structurePosition(shot, s, tick);
        return <rect key={s.id} x={x - 0.28} y={z - 0.28} width="0.56" height="0.56" transform={`rotate(45 ${x} ${z})`} fill={`hsl(${s.hue} 90% 75%)`} fillOpacity={0.3 + s.integrity * 0.7} stroke={s.integrity < 0.55 ? "#f87171" : "none"} strokeWidth="0.12" />;
      })}
    </svg>
  );
}

function RegionDetail({ region, seq, onLeave }: { region: RegionView; seq: number; onLeave: () => void }) {
  const names = useNames();
  const { data, error } = useSocietyDetail<CosmosRegion & { tick: number }>("region", region.id, seq);
  const [answer, control] = useControl();
  const shots = data?.snapshots ?? [];
  // The earliest saved picture beside the region as it is now.
  const before = shots[0];
  return (
    <div className="so-region" data-observatory-region={region.id}>
      <p>{region.concept}</p>
      <div className="so-actions">
        <button type="button" onClick={() => (onLeave(), visitRegion(region))}>Fly there</button>
        <button type="button" onClick={() => control({ kind: "develop", region: region.id })}>Ask for more development</button>
        {answer ? <span role="status">{answer}</span> : null}
      </div>
      {error ? <p className="so-warn">{error}</p> : null}
      {before && data ? (
        <div className="so-shots">
          <figure><RegionPlanView shot={before} tick={before.tick} /><figcaption>{ago(before.at)}: {before.structures.length} structures</figcaption></figure>
          <figure><RegionPlanView shot={{ ...region, hue: region.star.hue }} tick={data.tick} /><figcaption>Now: {region.structures.length} structures</figcaption></figure>
        </div>
      ) : null}
      <h4>Life</h4>
      <div className="so-meters">
        <Meter label="Plants" value={region.ecosystem.flora} max={1} note={`${Math.round(region.ecosystem.flora * 100)}%`} />
        <Meter label="Grazers" value={region.ecosystem.grazers} max={1} note={`${Math.round(region.ecosystem.grazers * 100)}%`} />
        <Meter label="Predators" value={region.ecosystem.predators} max={0.2} note={`${(region.ecosystem.predators * 100).toFixed(1)}%`} />
      </div>
      <h4>Structures</h4>
      <ul className="so-list">
        {region.structures.map((s) => (
          <li key={s.id}>
            {s.name} <small>built by {names.get(s.builtBy) ?? s.builtBy}, {Math.round(s.integrity * 100)}% sound{s.repairs ? `, repaired ${s.repairs} time${s.repairs === 1 ? "" : "s"}` : ""}</small>
          </li>
        ))}
        {region.structures.length ? null : <li>None yet.</li>}
      </ul>
      {data ? (
        <>
          <h4>Its history</h4>
          <ul className="so-list">
            {[...data.history].reverse().slice(0, 20).map((h, i) => (
              <li key={i}>
                {h.text} <small>{h.by ? (names.get(h.by) ?? h.by) : "the simulation"} · {ago(h.at)}</small>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
}

function CosmosTab({ view, onLeave }: { view: SocietyView; onLeave: () => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const { regions, totals, tick } = view.cosmos;
  return (
    <>
      <p className="so-quiet">
        Simulated time {tick}, one step every {Math.round(view.simEveryMs / 1000)} s. {totals.founded} regions founded, {totals.built} structures built, {totals.defects} damaged by weather, {totals.repaired} repairs.
      </p>
      {regions.map((r) => (
        <div key={r.id} className="so-card">
          <button type="button" className="so-cardhead" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
            <i style={{ background: `hsl(${r.star.hue} 85% 65%)` }} />
            <b>{r.name}</b>
            <small>{r.planets.length} planets · {r.structures.length} structures · {r.weather.kind.replace("-", " ")}{r.health.defects ? ` · ${r.health.defects} damaged` : ""}</small>
          </button>
          <Meter label="Developed" value={r.health.development} max={1} note={`${Math.round(r.health.development * 100)}%`} />
          {open === r.id ? <RegionDetail region={r} seq={view.seq} onLeave={onLeave} /> : r.lastChange ? <p className="so-quiet">{r.lastChange}</p> : null}
        </div>
      ))}
      {regions.length ? null : <p className="so-quiet">No region has been founded yet.</p>}
    </>
  );
}

function Patch({ id }: { id: string }) {
  const { data, error } = useSocietyDetail<{ patch: string }>("patch", id);
  return error ? <p className="so-warn">{error}</p> : <pre className="so-patch">{data?.patch ?? "Reading…"}</pre>;
}

function EngineeringTab({ view }: { view: SocietyView }) {
  const names = useNames();
  const [answer, control] = useControl();
  const [open, setOpen] = useState<string | null>(null);
  const work = view.work.filter((w) => w.tool.startsWith("engineering.") || w.tool.endsWith(".patch"));
  return (
    <>
      <Gauntlet view={view} />
      <h4>Waiting for you</h4>
      <ul className="so-list">
        {[...view.approvals].reverse().map((a) => (
          <li key={a.id}>
            <b>{a.title}</b> <small>{names.get(a.requestedBy) ?? a.requestedBy} · {ago(a.at)}{a.decision ? ` · ${a.decision}` : ""}</small>
            <p>{a.detail}</p>
            <div className="so-actions">
              {a.ref?.startsWith("patch:") ? <button type="button" onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? "Hide the change" : "Read the change"}</button> : null}
              {a.decision ? null : (
                <>
                  <button type="button" onClick={() => control({ kind: "approve", id: a.id })}>Approve</button>
                  <button type="button" onClick={() => control({ kind: "reject", id: a.id })}>Reject</button>
                </>
              )}
            </div>
            {open === a.id && a.ref ? <Patch id={a.ref.slice(6)} /> : null}
          </li>
        ))}
        {view.approvals.length ? null : <li>Nothing.</li>}
      </ul>
      {answer ? <p role="status">{answer}</p> : null}
      <p className="so-quiet">Approving records your decision. No agent can change the real source; the patch is applied by you or your engineer.</p>
      <h4>Engineering work</h4>
      <ul className="so-list">{work.length ? work.map((w) => <WorkLine key={w.id} work={w} names={names} />) : <li>None in the recent record.</li>}</ul>
    </>
  );
}

function CognitionTab({ view }: { view: SocietyView }) {
  const names = useNames();
  return (
    <>
      <p>
        LÉLU's focus is <b>{view.focus.area}</b>. {view.focus.because}
      </p>
      <h4>Latest entries in her chronicle</h4>
      <ul className="so-list">{[...view.chronicle].reverse().slice(0, 6).map((c, i) => <li key={i}>{c.text} <small>{names.get(c.by) ?? c.by} · {ago(c.at)} · records {c.fromSeq} to {c.toSeq}</small></li>)}</ul>
      <h4>Decisions</h4>
      <ul className="so-list">{[...view.decisions].reverse().slice(0, 14).map((d) => <li key={d.id}><b>{d.decision}</b> <small>{names.get(d.by) ?? d.by} · {ago(d.at)}</small><p>{d.because}</p></li>)}</ul>
      <h4>Predictions, and how they turned out</h4>
      <ul className="so-list">
        {[...view.forecasts].reverse().slice(0, 8).map((f, i) => (
          <li key={i}>
            {f.metric}: expected {Math.round(f.expected * 100)}%{f.actual === null ? `, checked ${ago(f.dueAt)}` : `, it was ${Math.round(f.actual * 100)}%`}
          </li>
        ))}
        {view.forecasts.length ? null : <li>None yet.</li>}
      </ul>
      <h4>Objectives in progress</h4>
      <ul className="so-list">{view.work.filter((w) => !w.finishedAt).map((w) => <WorkLine key={w.id} work={w} names={names} />)}</ul>
    </>
  );
}

function ContinuityTab({ view }: { view: SocietyView }) {
  const [answer, control] = useControl();
  const [sure, setSure] = useState(false);
  const halted = view.emergency ?? view.paused;
  return (
    <>
      <p>
        {view.mode === "leader" ? "This server is running the society" : "Another process is running the society; this one stands by"}. It first started {ago(view.createdAt)} and has been started {view.boots} time{view.boots === 1 ? "" : "s"}.
      </p>
      {view.degraded ? <p className="so-warn">It cannot save, so it is not acting: {view.degraded}</p> : null}
      <h4>Today's limits</h4>
      <div className="so-meters">
        <Meter label="Changes to the Cosmos" value={view.budget.cosmosWrites} max={view.limits.cosmosWritesPerDay} />
        <Meter label="Engineering runs" value={view.budget.engineeringRuns} max={view.limits.engineeringRunsPerDay} />
        <Meter label="Calls to free models" value={view.budget.modelCalls} max={view.limits.modelCallsPerDay} />
      </div>
      <h4>The record</h4>
      <p>{view.audit.ok ? `Ma'at has verified ${view.audit.throughSeq} of ${view.seq} records and found no break.` : `Ma'at found the record broken after entry ${view.audit.throughSeq}.`}</p>
      <p className="so-quiet">{view.totals.completed} pieces of work finished, {view.totals.failed} failed, {view.totals.recovered} resumed after an interruption, {view.totals.duplicatesPrevented} repeats prevented.</p>
      <h4>Restarts</h4>
      <ul className="so-list">
        {[...view.recoveries].reverse().map((r, i) => <li key={i}>{r.clean ? "Normal restart" : "Recovered after being cut off"}, {Math.round(r.downMs / 1000)} s away, {r.resumedWork.length} piece{r.resumedWork.length === 1 ? "" : "s"} of work resumed <small>{ago(r.at)}</small></li>)}
        {view.recoveries.length ? null : <li>None yet.</li>}
      </ul>
      <h4>Stop or continue</h4>
      {halted ? <p className="so-warn">Stopped {ago(halted.at)}: {halted.reason}</p> : null}
      <div className="so-actions">
        {halted ? <button type="button" onClick={() => control({ kind: "resume-all" })}>Let everyone continue</button> : <button type="button" onClick={() => control({ kind: "pause-all" })}>Pause everyone</button>}
        {view.emergency ? null : sure ? <button type="button" className="so-danger" onClick={() => (setSure(false), control({ kind: "emergency-stop" }))}>Yes, stop everything now</button> : <button type="button" className="so-danger" onClick={() => setSure(true)}>Emergency stop</button>}
        {answer ? <span role="status">{answer}</span> : null}
      </div>
    </>
  );
}

function HistoryTab({ seq }: { seq: number }) {
  const names = useNames();
  const [page, setPage] = useState<SocietyEventsPage | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    SocietyClient.getInstance().events<SocietyEventsPage>(300).then((p) => live && (setPage(p), setError("")), (e: Error) => live && setError(e.message));
    return () => void (live = false);
  }, [seq]);
  const q = filter.trim().toLowerCase();
  const shown = [...(page?.events ?? [])].reverse().filter((e) => !q || `${e.type} ${e.text} ${names.get(e.actor) ?? e.actor}`.toLowerCase().includes(q));
  return (
    <>
      <input className="so-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter by agent, kind or words" aria-label="Filter the history" />
      {error ? <p className="so-warn">{error}</p> : null}
      <ol className="so-events" data-observatory-events={shown.length}>
        {shown.map((e) => (
          <li key={e.seq}>
            <time title={new Date(e.at).toLocaleString()}>{ago(e.at)}</time>
            <div>
              {e.text}
              <small>{names.get(e.actor) ?? e.actor} · {e.type} · record {e.seq} · {e.hash.slice(0, 8)}</small>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function ObservatoryPanel({ onClose }: { onClose: () => void }) {
  const { view, status, reason, at, roster } = useSociety();
  const [tab, setTab] = useState<Tab>("Society");
  const working = view?.agents.filter((a) => a.working).length ?? 0;
  return (
    <GenesisWindowFrame eyebrow="LÉLU · Evolution" title="Evolution Observatory" onClose={onClose} width="min(720px, calc(100vw - 32px))" maxHeight="min(82vh, 860px)" elevation="focus">
      <div className="so-panel" data-observatory data-status={status}>
        {view ? (
          <header className="so-head">
            <p>
              <b>{working}</b> of {view.agents.length} working now · <b>{view.totals.completed}</b> pieces of work finished · <b>{view.relationships.length}</b> relationships · <b>{view.cosmos.regions.length}</b> regions
            </p>
            {status === "live" ? null : <p className="so-warn">The server is not answering. This is what it said {ago(at)}.</p>}
            {roster === "sign-in-needed" ? <p className="so-quiet">Agents you made on this device join the society once you are signed in.</p> : null}
          </header>
        ) : (
          <p className="so-warn">{status === "connecting" ? "Asking the server…" : status === "off" ? reason : `The server is not answering. ${reason}`}</p>
        )}
        {view ? (
          <>
            <nav className="so-tabs" role="tablist">
              {TABS.map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} data-observatory-tab={t} onClick={() => setTab(t)}>{t}</button>)}
            </nav>
            <div className="so-body">
              {tab === "Society" ? <SocietyTab view={view} /> : tab === "Cosmos" ? <CosmosTab view={view} onLeave={onClose} /> : tab === "Engineering" ? <EngineeringTab view={view} /> : tab === "Cognition" ? <CognitionTab view={view} /> : tab === "Continuity" ? <ContinuityTab view={view} /> : <HistoryTab seq={view.seq} />}
            </div>
          </>
        ) : null}
      </div>
    </GenesisWindowFrame>
  );
}
