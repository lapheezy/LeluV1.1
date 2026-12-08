/**
 * ==========================================================
 * LÉLU
 * AGENT DEVELOPMENT PANEL — review surface for H1.21A
 *
 * This is where an agent's development stops being metadata and
 * becomes a decision: the traits it has actually earned, the
 * proposals waiting for the owner, the evidence and contradictions
 * behind each one, the revision history, and the role scenarios it
 * has been measured on.
 *
 * Everything here calls the REAL engine. "Accept" is
 * AgentDevelopmentEngine.decide(); "Restore" is rollback(); the
 * scenario button runs the agent through the one AgentRunner and
 * scores the answer with the same evaluator the proof harness uses.
 * Nothing in this file can promote a trait by itself — there is no
 * code path here that does.
 * ==========================================================
 */

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import type { LeluAgent } from "../../../core/agents/AgentTypes";
import AgentRunner from "../../../core/agents/AgentRunner";
import AgentDevelopmentEngine from "../../../core/identity/personality/AgentDevelopmentEngine";
import AgentReflectionScheduler from "../../../core/identity/personality/AgentReflectionScheduler";
import MediatedStore from "../../../core/persistence/MediatedStore";
import { contractFor } from "../../../core/identity/personality/AgentIdentityContract";
import type { AgentPersonalityProfile, PersonalityEvidence } from "../../../core/identity/personality/AgentPersonalityProfile";
import { scenariosFor } from "../../../core/identity/personality/RoleScenarios";
import { evaluateResponse } from "../../../core/identity/personality/ScenarioEvaluator";

interface GenesisAgentDevelopmentProps {
  agent: LeluAgent;
}

const sectionStyle: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.1)",
  borderRadius: 14,
  padding: 14,
  background: "rgba(255,255,255,0.03)",
};

const eyebrow: CSSProperties = {
  fontSize: 10.5,
  textTransform: "uppercase",
  letterSpacing: "0.14em",
  opacity: 0.62,
  marginBottom: 8,
};

const chip: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 999,
  background: "rgba(255,255,255,0.06)",
  color: "white",
  padding: "5px 11px",
  fontSize: 11,
  cursor: "pointer",
  fontFamily: "inherit",
};

const STATUS_COLOR: Record<string, string> = {
  candidate: "rgba(148,163,184,0.9)",
  emerging: "rgba(74,222,128,0.9)",
  established: "rgba(34,211,238,0.95)",
  evolving: "rgba(250,204,21,0.95)",
  declining: "rgba(251,146,60,0.95)",
  retired: "rgba(248,113,113,0.9)",
};

function when(at: number): string {
  return new Date(at).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function GenesisAgentDevelopment({ agent }: GenesisAgentDevelopmentProps) {
  const engine = useMemo(() => AgentDevelopmentEngine.getInstance(), []);
  const runner = useMemo(() => AgentRunner.getInstance(), []);
  const contract = useMemo(() => contractFor(agent), [agent]);

  const [profile, setProfile] = useState<AgentPersonalityProfile>(() => engine.profileFor(agent));
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [expandedProposal, setExpandedProposal] = useState<string | null>(null);

  useEffect(() => {
    setProfile(engine.profileFor(agent));
    setNotice(null);
    setExpandedProposal(null);
  }, [agent, engine]);

  const refresh = () => setProfile(engine.profileFor(agent));

  const pending = profile.proposals.filter((proposal) => proposal.status === "pending");
  const decided = profile.proposals.filter((proposal) => proposal.status !== "pending").slice(-4).reverse();
  const earned = profile.traits.filter(
    (trait) => trait.status === "emerging" || trait.status === "established" || trait.status === "evolving",
  );
  const measurement = engine.measurement(agent);
  const reflection = AgentReflectionScheduler.configure(MediatedStore.getInstance()).status(agent.id);

  const evidenceById = new Map<string, PersonalityEvidence>(profile.evidence.map((item) => [item.id, item]));

  function reflect() {
    setBusy(true);
    try {
      const scheduler = AgentReflectionScheduler.configure(MediatedStore.getInstance());
      const run = scheduler.run([agent], { reason: "owner", force: true });
      const decision = run.decisions[0];
      setNotice(
        decision?.reflected
          ? `Reflected: ${decision.reason}`
          : `Reflection refused — ${decision?.reason ?? "no decision returned."}`,
      );
      refresh();
    } finally {
      setBusy(false);
    }
  }

  function decide(proposalId: string, accept: boolean) {
    try {
      const result = engine.decide(agent, proposalId, accept ? "accept" : "reject", {
        by: "owner",
        reason: accept ? undefined : rejectReason.trim() || "Rejected in the Agents panel.",
      });
      setNotice(
        result.ok
          ? `${accept ? "Accepted" : "Rejected"}: ${result.summary}`
          : `Not decided — ${result.reason}`,
      );
      if (result.ok) setRejectReason("");
      refresh();
    } catch (error) {
      setNotice(`Not decided — ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  function restore(revision: number) {
    const result = engine.rollback(agent, revision, "owner");
    setNotice(result.ok ? `Restored — ${result.summary}` : `Not restored — ${result.reason}`);
    refresh();
  }

  async function runScenarios() {
    setBusy(true);
    setNotice(null);
    try {
      const scenarios = scenariosFor({ ...agent, roleClass: contract.roleClass }).slice(0, 2);
      const results: string[] = [];
      for (const scenario of scenarios) {
        const run = await runner.run(agent.id, scenario.situation, undefined, undefined, { delegatedBy: "user" });
        const provider = run.response?.provider ?? "none";
        if (!run.ok || !run.response || provider === "offline") {
          results.push(`${scenario.id}: no provider answered (${run.error ?? provider}); nothing recorded.`);
          continue;
        }
        const evaluation = evaluateResponse(scenario, run.response.text);
        engine.recordScenario(agent, {
          id: scenario.id,
          score: evaluation.score,
          passed: evaluation.passed,
          note: `${provider}/${run.response.model} · stance ${evaluation.stance ?? "none"} · ${
            evaluation.criticalFailures.length
          } critical failure(s)${evaluation.claimsSubjectiveFeeling ? " · claimed subjective feeling" : ""}`,
        });
        results.push(`${scenario.id}: ${evaluation.score.toFixed(2)} → ${evaluation.passed ? "pass" : "fail"} (${provider})`);
      }
      setNotice(results.join(" · ") || "No scenarios matched this agent's role.");
      refresh();
    } catch (error) {
      setNotice(`Scenario run failed — ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="agent-development" style={{ ...sectionStyle, display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, flexWrap: "wrap" }}>
        <div style={eyebrow}>Development · {contract.roleClass}</div>
        <div style={{ fontSize: 11, opacity: 0.6, marginLeft: "auto" }}>
          revision {profile.revision} · {profile.status} · {profile.evidence.length} observation(s)
        </div>
      </div>

      {!profile.integrity.ok ? (
        <div style={{ fontSize: 11.5, color: "#fca5a5", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span>
            Authored identity changed ({profile.integrity.mismatches.join(", ")}). Development is frozen until the agent record is restored.
          </span>
          <button
            type="button"
            data-testid="agent-development-reauthor"
            onClick={() => {
              const result = engine.reauthor(agent, "owner");
              setNotice(result.ok ? result.summary ?? "Re-baselined." : result.reason ?? "Refused.");
              refresh();
            }}
            style={{ ...chip, padding: "3px 9px", fontSize: 10.5 }}
          >
            Re-baseline identity (owner)
          </button>
        </div>
      ) : null}

      {/* traits */}
      <div>
        <div style={eyebrow}>Earned traits · {earned.length}</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {profile.traits.map((trait) => (
            <span
              key={trait.id}
              title={`${trait.description} — evidence ${trait.evidenceCount}, contradictions ${trait.contrarianCount}`}
              style={{
                fontSize: 10.5,
                border: `1px solid ${trait.status === "candidate" ? "rgba(255,255,255,0.12)" : STATUS_COLOR[trait.status] ?? "rgba(255,255,255,0.2)"}`,
                borderRadius: 999,
                padding: "4px 10px",
                color: STATUS_COLOR[trait.status] ?? "inherit",
                opacity: trait.status === "candidate" ? 0.72 : 1,
              }}
            >
              {trait.name} · {trait.status} · {trait.evidenceCount}✓/{trait.contrarianCount}✗
            </span>
          ))}
        </div>
      </div>

      {/* accepted procedures: what the agent is actually given */}
      <div data-testid="agent-development-procedures">
        <div style={eyebrow}>
          Procedures given to this agent · {profile.procedures.length}
        </div>
        {profile.procedures.length === 0 ? (
          <div style={{ fontSize: 11.5, opacity: 0.55 }}>
            None yet. A trait is only installed as a procedure, so no accepted change can be a label without one.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {profile.procedures.map((accepted) => {
              const trait = profile.traits.find((item) => item.id === accepted.traitId);
              const procedure = accepted.procedure;
              return (
                <div
                  key={`${accepted.traitId}-${accepted.revision}`}
                  style={{ border: "1px solid rgba(74,222,128,0.32)", borderRadius: 12, padding: 10, background: "rgba(74,222,128,0.05)" }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {trait?.name ?? accepted.traitId} · {procedure.roleClass} procedure
                    <span style={{ fontWeight: 400, opacity: 0.6 }}> · revision {accepted.revision} · {accepted.proposalId}</span>
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.8, marginTop: 5, lineHeight: 1.5 }}>
                    <strong>When:</strong> {procedure.trigger}
                  </div>
                  <ol style={{ margin: "4px 0 0 16px", padding: 0, fontSize: 11, opacity: 0.85, lineHeight: 1.5 }}>
                    {procedure.steps.map((step) => (
                      <li key={step}>{step}</li>
                    ))}
                  </ol>
                  <div style={{ fontSize: 11, opacity: 0.8, marginTop: 4, lineHeight: 1.5 }}>
                    <strong>Change the decision if:</strong> {procedure.decisionEvidence.join(" ")}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.8, lineHeight: 1.5 }}>
                    <strong>Done when:</strong> {procedure.successCriterion}
                  </div>
                  <div style={{ fontSize: 11, opacity: 0.65, lineHeight: 1.5 }}>
                    <strong>Not for:</strong> {procedure.boundaries.join(" ")}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* review queue */}
      <div data-testid="agent-development-proposals">
        <div style={eyebrow}>Proposals awaiting your review · {pending.length}</div>
        {pending.length === 0 ? (
          <div style={{ fontSize: 11.5, opacity: 0.55 }}>
            Nothing is pending. Evidence becomes a proposal only when it is strong enough, and only an acceptance changes a trait.
          </div>
        ) : null}
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {pending.map((proposal) => {
            const trait = profile.traits.find((item) => item.id === proposal.traitId);
            const supporting = proposal.evidenceIds.map((id) => evidenceById.get(id)).filter(Boolean) as PersonalityEvidence[];
            const contradictions = profile.evidence.filter(
              (item) => item.traitId === proposal.traitId && item.contradiction,
            );
            const open = expandedProposal === proposal.id;
            return (
              <div
                key={proposal.id}
                style={{ border: "1px solid rgba(125,211,252,0.3)", borderRadius: 12, padding: 10, background: "rgba(34,211,238,0.06)" }}
              >
                <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 600 }}>
                    {trait?.name ?? proposal.traitId} → emerging
                  </span>
                  <span style={{ fontSize: 10.5, opacity: 0.6 }}>
                    {supporting.length} supporting · {contradictions.length} contradictory
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedProposal(open ? null : proposal.id)}
                    style={{ ...chip, marginLeft: "auto", fontSize: 10.5 }}
                  >
                    {open ? "Hide evidence" : "Evidence"}
                  </button>
                  <button
                    type="button"
                    data-testid={`agent-development-accept-${proposal.id}`}
                    onClick={() => decide(proposal.id, true)}
                    style={{ ...chip, background: "rgba(74,222,128,0.18)", border: "1px solid rgba(74,222,128,0.45)" }}
                  >
                    Accept
                  </button>
                  <button
                    type="button"
                    data-testid={`agent-development-reject-${proposal.id}`}
                    onClick={() => decide(proposal.id, false)}
                    style={{ ...chip, background: "rgba(248,113,113,0.12)", border: "1px solid rgba(248,113,113,0.4)" }}
                  >
                    Reject
                  </button>
                </div>
                <div style={{ fontSize: 11.5, opacity: 0.8, marginTop: 6, lineHeight: 1.5 }}>{proposal.rationale}</div>
                {proposal.procedure ? (
                  <div
                    data-testid={`agent-development-procedure-${proposal.id}`}
                    style={{ marginTop: 6, borderLeft: "2px solid rgba(125,211,252,0.55)", paddingLeft: 8, fontSize: 11, opacity: 0.85, lineHeight: 1.5 }}
                  >
                    <div style={{ textTransform: "uppercase", letterSpacing: "0.12em", fontSize: 9.5, opacity: 0.7 }}>
                      Procedure it would install
                    </div>
                    <div>
                      <strong>When:</strong> {proposal.procedure.trigger}
                    </div>
                    <div>
                      <strong>Does:</strong> {proposal.procedure.steps.join(" ")}
                    </div>
                    <div>
                      <strong>Done when:</strong> {proposal.procedure.successCriterion}
                    </div>
                    <div style={{ opacity: 0.8 }}>
                      <strong>Not for:</strong> {proposal.procedure.boundaries.join(" ")}
                    </div>
                  </div>
                ) : (
                  <div style={{ marginTop: 6, fontSize: 11, color: "#fca5a5" }}>
                    No procedure: accepting this would change wording, not behaviour.
                  </div>
                )}
                {open ? (
                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                    {supporting.map((item) => (
                      <div key={item.id} style={{ fontSize: 11, opacity: 0.85, borderLeft: "2px solid rgba(74,222,128,0.5)", paddingLeft: 8 }}>
                        {when(item.at)} · {item.kind}
                        {item.provenance?.scenarioId ? ` · ${item.provenance.scenarioId}` : ""} — {item.detail}
                      </div>
                    ))}
                    {contradictions.map((item) => (
                      <div key={item.id} style={{ fontSize: 11, opacity: 0.85, borderLeft: "2px solid rgba(248,113,113,0.55)", paddingLeft: 8 }}>
                        {when(item.at)} · contradiction — {item.detail}
                      </div>
                    ))}
                    <input
                      value={rejectReason}
                      onChange={(event) => setRejectReason(event.target.value)}
                      placeholder="Reason for rejecting (recorded, not erased)"
                      style={{
                        marginTop: 4,
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: 8,
                        padding: "6px 8px",
                        color: "white",
                        fontSize: 11,
                        fontFamily: "inherit",
                      }}
                    />
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* actions */}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          data-testid="agent-development-reflect"
          onClick={reflect}
          disabled={busy}
          style={{ ...chip, opacity: busy ? 0.5 : 1 }}
        >
          Reflect on evidence
        </button>
        <button
          type="button"
          data-testid="agent-development-run-scenarios"
          onClick={() => void runScenarios()}
          disabled={busy}
          style={{ ...chip, opacity: busy ? 0.5 : 1, background: "rgba(34,211,238,0.14)", border: "1px solid rgba(125,211,252,0.4)" }}
        >
          {busy ? "Running…" : "Run role scenarios"}
        </button>
        <span style={{ fontSize: 10.5, opacity: 0.55 }}>
          {reflection ? `last reflection ${when(reflection.lastAt)}` : "never reflected"}
        </span>
      </div>

      {notice ? (
        <div data-testid="agent-development-notice" style={{ fontSize: 11.5, opacity: 0.85, lineHeight: 1.5 }}>
          {notice}
        </div>
      ) : null}

      {/* measurement */}
      <div style={{ fontSize: 11.5, opacity: 0.8, lineHeight: 1.55 }}>
        <span style={eyebrow}>Scenario measurement</span>
        {measurement.samples === 0 ? (
          <div style={{ opacity: 0.6 }}>No role scenarios recorded for this agent yet.</div>
        ) : (
          <div>
            {measurement.samples} scenario{measurement.samples === 1 ? "" : "s"}
            {measurement.before !== null && measurement.after !== null ? (
              <>
                {" "}· before {measurement.before.toFixed(2)} → after {measurement.after.toFixed(2)} (
                {measurement.delta !== null && measurement.delta >= 0 ? "+" : ""}
                {measurement.delta?.toFixed(2)})
              </>
            ) : null}
            <div style={{ opacity: 0.6 }}>{measurement.caveat}</div>
            <div style={{ marginTop: 6, display: "flex", flexDirection: "column", gap: 3 }}>
              {profile.scenarios.slice(-4).reverse().map((record, index) => (
                <div key={`${record.id}-${record.at}-${index}`} style={{ fontSize: 10.5, opacity: 0.8 }}>
                  {when(record.at)} · {record.id} · {record.score.toFixed(2)} · {record.passed ? "pass" : "fail"}
                  {record.note ? ` · ${record.note}` : ""}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* history */}
      {decided.length > 0 || profile.history.length > 0 ? (
        <div>
          <div style={eyebrow}>Development history</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {decided.map((proposal) => (
              <div key={proposal.id} style={{ fontSize: 10.5, opacity: 0.8 }}>
                {proposal.decidedAt ? when(proposal.decidedAt) : when(proposal.at)} · {proposal.traitId} ·{" "}
                <span style={{ color: proposal.status === "accepted" ? "rgba(74,222,128,0.95)" : "rgba(248,113,113,0.9)" }}>
                  {proposal.status}
                </span>{" "}
                · by {proposal.decidedBy ?? "unknown"}
                {proposal.rejectionReason ? ` — ${proposal.rejectionReason}` : ""}
              </div>
            ))}
            {profile.history
              .slice()
              .reverse()
              .slice(0, 4)
              .map((snapshot) => (
                <div key={`${snapshot.revision}-${snapshot.at}`} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 10.5, opacity: 0.8 }}>
                  <span>
                    {when(snapshot.at)} · revision {snapshot.revision} · {snapshot.summary}
                  </span>
                  <button type="button" onClick={() => restore(snapshot.revision)} style={{ ...chip, padding: "2px 8px", fontSize: 10 }}>
                    Restore
                  </button>
                </div>
              ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
