/**
 * LÉLU — one member of the society, or one relationship, as recorded.
 *
 * Everything here is read from the server's saved state. The "state of
 * mind" line is computed from measured things (recent results, queue,
 * failures in a row) and says so, with its reasons beside it.
 */

import { LIFECYCLE, type Relationship } from "../../../../core/society/contract";
import type { AgentProfileView, WorkView } from "../../../../core/society/view";
import SocietyClient from "../../../../core/society/SocietyClient";
import { useState } from "react";
import { ACTIVITY_COLOUR, ago, useSociety, useSocietyDetail } from "./useSociety";
import "./society.css";

const nameOf = (names: Map<string, string>, key: string | null) => (key ? (names.get(key) ?? (key === "supervisor" ? "the supervisor" : key)) : "nobody");

export function useNames(): Map<string, string> {
  const { view } = useSociety();
  return new Map(view?.agents.map((a) => [a.key, a.name]) ?? []);
}

export function ActivityPill({ activity, working }: { activity: string; working: boolean }) {
  return (
    <span className="so-pill" data-working={working ? "true" : "false"} style={{ color: ACTIVITY_COLOUR[activity] }}>
      <i style={{ background: ACTIVITY_COLOUR[activity] }} />
      {activity}
    </span>
  );
}

export function WorkLine({ work, names }: { work: WorkView; names: Map<string, string> }) {
  return (
    <li className="so-work" data-status={work.status}>
      <div>
        <b>{work.title}</b>
        <span className="so-status">{work.status}</span>
      </div>
      <small>
        {nameOf(names, work.assignedTo)}
        {work.createdBy !== work.assignedTo ? `, asked by ${nameOf(names, work.createdBy)}` : ""} · {work.status === "active" ? `step ${Math.min(work.steps.done + 1, work.steps.total)} of ${work.steps.total}` : ago(work.finishedAt ?? work.createdAt)}
      </small>
      <p>{work.outcome ?? work.error ?? `Because: ${work.because}`}</p>
    </li>
  );
}

export function AgentLive({ agentKey, onRelationship }: { agentKey: string; onRelationship?: (id: string) => void }) {
  const society = useSociety();
  const names = useNames();
  const member = society.view?.agents.find((a) => a.key === agentKey);
  const { data, error } = useSocietyDetail<AgentProfileView>("agent", agentKey, society.view?.seq);
  const [answer, setAnswer] = useState("");
  if (!member) return null;
  const record = data?.record;
  const control = async (kind: string) => setAnswer((await SocietyClient.getInstance().control({ kind, agent: agentKey })).reason);
  return (
    <section className="so-agent" data-society-agent={agentKey}>
      <h3>
        {member.name} <ActivityPill activity={member.activity} working={member.working} />
      </h3>
      <p className="so-doing">{member.current ? member.current.title : member.detail}</p>
      <p className="so-quiet">
        {member.available ? `Reachable, last seen ${ago(member.heartbeatAt)}` : "Not reachable right now"} · last real work {ago(member.lastWorkAt)}
      </p>
      {!member.working && !member.suspended && member.wakeAt > Date.now() ? (
        <p className="so-quiet">
          Wakes {ago(member.wakeAt)}: {member.wakeReason}
        </p>
      ) : null}
      <ol className="so-stages" aria-label={`Lifecycle stage: ${member.stage}`}>
        {LIFECYCLE.map((s, i) => (
          <li key={s} data-on={i === member.stageIndex ? "true" : "false"} title={s.toLowerCase()} />
        ))}
      </ol>
      <p className="so-quiet">Stage: {member.stage.toLowerCase()}</p>

      <h4>Condition: {member.affect.label}</h4>
      <p className="so-quiet">Calculated from its work, not a feeling: {member.affect.drivers.join("; ")}.</p>
      <dl>
        <div><dt>Work</dt><dd>{member.completed} finished, {member.failed} failed, {member.open} open</dd></div>
        <div><dt>Checks</dt><dd>{member.verifiedOk} passed, {member.verifiedBad} did not</dd></div>
        <div><dt>Recovered</dt><dd>{member.recovered} time{member.recovered === 1 ? "" : "s"} after an interruption</dd></div>
        <div><dt>Reports to</dt><dd>{member.reportsTo ? nameOf(names, member.reportsTo) : "the owner"}</dd></div>
      </dl>
      {member.suspended ? <p className="so-warn">Paused by {nameOf(names, member.suspended.by)}: {member.suspended.reason}</p> : null}
      <div className="so-actions">
        <button type="button" onClick={() => void control(member.suspended ? "resume" : "suspend")}>{member.suspended ? "Let it continue" : "Pause this agent"}</button>
        {answer ? <span role="status">{answer}</span> : null}
      </div>
      {error ? <p className="so-warn">{error}</p> : null}

      {data && record ? (
        <>
          <h4>Its rounds</h4>
          <ul className="so-list">{data.duties.length ? data.duties.map((d) => <li key={d.id}>{d.title} <small>{d.dueAt ? ago(d.dueAt) : "at the next chance"}</small></li>) : <li>Works when it is asked.</li>}</ul>
          <h4>Relationships</h4>
          <ul className="so-list">
            {data.relationships.slice(0, 12).map((r) => (
              <li key={r.id}>
                <button type="button" disabled={!onRelationship} onClick={() => onRelationship?.(r.id)}>
                  {nameOf(names, r.a === agentKey ? r.b : r.a)} <small>{r.kinds.join(", ")} · {r.total}</small>
                </button>
              </li>
            ))}
            {data.relationships.length ? null : <li>None yet. They form when agents work together.</li>}
          </ul>
          <h4>Work</h4>
          <ul className="so-list">{data.work.slice(0, 8).map((w) => <WorkLine key={w.id} work={w} names={names} />)}</ul>
          <h4>What it remembers ({Object.values(data.memoryCounts).reduce((n, c) => n + c, 0)})</h4>
          <ul className="so-list">
            {data.memories.filter((m) => m.kind !== "development").slice(0, 8).map((m) => (
              <li key={m.id}>
                {m.text} <small>{m.kind}{m.strength > 1 ? ` · confirmed ${m.strength} times` : ""}{m.learnedFrom ? ` · taught by ${nameOf(names, m.learnedFrom)}` : ""}</small>
              </li>
            ))}
          </ul>
          <h4>Development</h4>
          <ul className="so-list">{data.development.map((d) => <li key={d.id}>{d.text} <small>{ago(d.at)}</small></li>)}</ul>
          <h4>Timeline</h4>
          <ul className="so-list">{[...record.timeline].reverse().slice(0, 12).map((d, i) => <li key={i}>{d.text} <small>{ago(d.at)}</small></li>)}</ul>
          <details>
            <summary>What it may do</summary>
            <p className="so-quiet">Allowed: {data.permissions.join(", ") || "nothing"}.</p>
            <p className="so-quiet">Only the owner: {data.ownerOnly.join(", ")}.</p>
          </details>
        </>
      ) : null}
    </section>
  );
}

export function RelationshipHistory({ id, onAgent }: { id: string; onAgent?: (key: string) => void }) {
  const { view } = useSociety();
  const names = useNames();
  const { data, error } = useSocietyDetail<Relationship>("relationship", id, view?.relationships.find((r) => r.id === id)?.total);
  if (error && !data) return <p className="so-warn">{error}</p>;
  if (!data) return <p className="so-quiet">Reading the history…</p>;
  return (
    <section className="so-agent" data-society-relationship={id}>
      <h3>
        {[data.a, data.b].map((k, i) => (
          <span key={k}>
            {i ? " and " : ""}
            <button type="button" className="so-link" onClick={() => onAgent?.(k)}>{nameOf(names, k)}</button>
          </span>
        ))}
      </h3>
      <p className="so-quiet">
        {data.total} interaction{data.total === 1 ? "" : "s"} since {new Date(data.firstAt).toLocaleString()}
        {data.trust === null ? "" : `. ${Math.round(data.trust * 100)}% of those with a result went well`}.
      </p>
      <dl>{Object.entries(data.counts).map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n}</dd></div>)}</dl>
      {data.changes.length ? (
        <>
          <h4>How it changed</h4>
          <ul className="so-list">{[...data.changes].reverse().map((c, i) => <li key={i}>{c.text} <small>{ago(c.at)}</small></li>)}</ul>
        </>
      ) : null}
      <h4>Interactions</h4>
      <ul className="so-list">
        {[...data.interactions].reverse().map((x, i) => (
          <li key={i} data-outcome={x.outcome}>
            {x.text} <small>{nameOf(names, x.from)} to {nameOf(names, x.to)} · {x.kind} · {ago(x.at)} · record {x.seq}</small>
          </li>
        ))}
      </ul>
    </section>
  );
}
