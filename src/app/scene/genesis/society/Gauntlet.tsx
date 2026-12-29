/**
 * LÉLU — the engineering challenges, as the server recorded them: who
 * worked on each, what every turn did, which checks passed, and what the
 * reviewer decided. Failed attempts stay in the record.
 */

import { useState } from "react";
import type { ChallengeRecord, ChallengeStatus } from "../../../../core/society/gauntlet/contract";
import type { ChallengeView, SocietyView } from "../../../../core/society/view";
import { useNames } from "./SocietyDetail";
import { ago, useSocietyDetail } from "./useSociety";

const STATUS: Record<ChallengeStatus, [string, string]> = {
  locked: ["waits for an earlier one", "#64748b"],
  proposed: ["her own idea, not authorised yet", "#c4b5fd"],
  ready: ["next in the queue", "#7dd3fc"],
  working: ["being worked on", "#34d399"],
  submitted: ["waiting for review", "#fcd34d"],
  accepted: ["accepted", "#a3e635"],
  failed: ["not solved", "#f87171"],
};
type Turn = { at: number; phase: string; turn?: number; agent?: string; by?: string; did?: string[] };

function Detail({ id, stamp }: { id: string; stamp: number }) {
  const names = useNames();
  const { data, error } = useSocietyDetail<{ record: ChallengeRecord; attempt: number; turns: Turn[] }>("challenge", id, stamp);
  if (!data) return <p className="so-quiet">{error || "Reading the record…"}</p>;
  const { record, turns } = data;
  const name = (k: string) => names.get(k) ?? k;
  return (
    <>
      <p>{record.spec.objective.split("\n")[0]}</p>
      <h4>Who did what</h4>
      <ul className="so-list">
        {record.contributions.map((c, i) => (
          <li key={i}><b>{name(c.agent)}</b> <small>{c.role} · {ago(c.at)}</small><p>{c.text}</p></li>
        ))}
      </ul>
      {record.checks.length ? <h4>Checks</h4> : null}
      <ul className="so-list">{record.checks.map((c) => <li key={c.name}>{c.ok ? "✓" : "✗"} {c.name} <small>{c.detail.split("\n")[0]}</small></li>)}</ul>
      {record.reviews.length ? <h4>Reviews</h4> : null}
      <ul className="so-list">{[...record.reviews].reverse().map((r, i) => <li key={i}><b>{r.by}: {r.verdict}</b> <small>{ago(r.at)}</small><p>{r.notes}</p></li>)}</ul>
      {record.diagnoses.length ? <h4>What went wrong before</h4> : null}
      <ul className="so-list">{[...record.diagnoses].reverse().map((d, i) => <li key={i}><small>Attempt {d.attempt}, by {name(d.by)}</small><p>{d.text.slice(0, 700)}</p></li>)}</ul>
      <h4>Attempt {data.attempt}, turn by turn</h4>
      <ul className="so-list">
        {turns.filter((t) => t.did).map((t, i) => <li key={i}>{t.did!.join("; ").slice(0, 260)} <small>{t.agent} · {t.phase} {t.turn} · {t.by}</small></li>)}
      </ul>
      {record.commits.length ? <p className="so-quiet">Commit {record.commits.at(-1)!.slice(0, 10)} on {record.branch}: {record.files.join(", ")}</p> : null}
    </>
  );
}

function Challenge({ c, open, onToggle }: { c: ChallengeView; open: boolean; onToggle: () => void }) {
  const names = useNames();
  const [text, colour] = STATUS[c.status];
  const who = [...new Set(c.contributions.map((x) => names.get(x.agent) ?? x.agent))];
  return (
    <div className="so-card" data-challenge={c.id} data-status={c.status}>
      <button type="button" className="so-cardhead" aria-expanded={open} onClick={onToggle}>
        <i style={{ background: colour }} /> <b>{c.title}</b> <small>Level {c.level} · {text}</small>
      </button>
      {c.attempt ? (
        <p className="so-quiet">
          Attempt {c.attempt} of {c.attempts} · {c.totalTurns} turns · {Math.round(c.tokens / 1000)}k tokens · {who.join(", ")}
        </p>
      ) : null}
      {open ? <Detail id={c.id} stamp={c.updatedAt} /> : null}
    </div>
  );
}

export default function Gauntlet({ view }: { view: SocietyView }) {
  const [open, setOpen] = useState<string | null>(null);
  const all = view.gauntlet ?? [];
  if (!all.length) return null;
  const count = (s: ChallengeStatus) => all.filter((c) => c.status === s).length;
  return (
    <section aria-label="Engineering challenges">
      <h4>Engineering challenges</h4>
      <p>
        {count("accepted")} accepted, {count("submitted")} waiting for review, {count("failed")} not solved, of {all.length}. Her agents work on these alone; they cannot accept their own work.
      </p>
      <p className="so-quiet">Model calls today: {view.budget.challengeCalls ?? 0} of {view.limits.challengeCallsPerDay}.</p>
      {all.map((c) => <Challenge key={c.id} c={c} open={open === c.id} onToggle={() => setOpen(open === c.id ? null : c.id)} />)}
    </section>
  );
}
