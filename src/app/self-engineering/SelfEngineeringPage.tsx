/**
 * ==========================================================
 * LÉLU — SELF ENGINEERING (H1.21H)
 *
 * One page for the loop a person can actually drive:
 *
 *   task → her edit → her test → the acceptance decision with its
 *   reason → the owner's approval → the apply → the commit
 *
 * It talks to the runtime's own routes:
 *   GET  /api/self/engineering/status
 *   POST /api/self/engineering/run    { objective }
 *   POST /api/self/engineering/apply  { runId, decision: "approve" }
 *
 * No sign-in and no token: the page is the app's own page, same-origin,
 * and the runtime's local development identity is what authorises it.
 * The approval is the button press, and the commit is made by the
 * apply path, not by a person at a terminal.
 * ==========================================================
 */

import { useCallback, useEffect, useState } from "react";

interface CheckResult {
  name: string;
  ok: boolean | null;
  detail?: string;
  exitCode?: number | null;
}

interface Attribution {
  at: number;
  actor: string;
  action: string;
  detail: string;
}

interface CycleTrigger {
  kind: "auto-after-commit" | "manual-goal" | "manual-objective";
  at: number;
  previousCommit?: string;
  previousRunId?: string;
  taskFieldEmpty?: boolean;
  pressed?: boolean;
}

interface RunResult {
  runId: string;
  objective: string;
  status: "awaiting-approval" | "failed" | "blocked";
  error?: string;
  summary: string;
  plan?: string;
  provider?: string;
  model?: string;
  filesChanged: string[];
  checks: CheckResult[];
  patch: string;
  attribution: Attribution[];
  trigger?: CycleTrigger;
}

interface ApplyResult {
  ok: boolean;
  runId: string;
  applied: string[];
  commit: string | null;
  commitError?: string | null;
  approval?: { by: string; provider: string; via: string; at: number };
  error?: string;
}

const ink = "#e8e6f2";
const dim = "rgba(232,230,242,0.62)";
const panel: React.CSSProperties = {
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 14,
  background: "rgba(12,10,26,0.82)",
  padding: 16,
};
const button: React.CSSProperties = {
  border: "1px solid rgba(125,211,252,0.35)",
  background: "rgba(125,211,252,0.12)",
  color: "#c7f0ff",
  borderRadius: 10,
  padding: "9px 16px",
  cursor: "pointer",
  fontSize: 13,
};
const mono: React.CSSProperties = {
  fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  fontSize: 11.5,
  lineHeight: 1.5,
  whiteSpace: "pre-wrap",
  wordBreak: "break-word",
  color: dim,
  margin: 0,
};

export default function SelfEngineeringPage() {
  const [objective, setObjective] = useState(
    "Add a small pure helper in src/core/selfdev that turns an acceptance refusal code into a short label, and a NEW top-level test in tests/ that asserts inside-existing-test says it is inside an existing test.",
  );
  const [run, setRun] = useState<RunResult | null>(null);
  const [busy, setBusy] = useState<"idle" | "running" | "applying">("idle");
  const [error, setError] = useState<string | null>(null);
  const [applied, setApplied] = useState<ApplyResult | null>(null);
  const [status, setStatus] = useState<string>("checking…");
  /*
   * PART 17: after a commit the loop starts the next cycle by itself. The page
   * follows it by polling the newest persisted run; nothing is typed and no
   * start button is pressed.
   */
  const [autoNext, setAutoNext] = useState<{ commit: string; at: number } | null>(null);
  /*
   * H1.21H part 5: an apply is a real write plus a git commit, and under load
   * it took 90+ seconds with nothing on screen to say so. A silent wait looks
   * like a dead page, so the wait counts the seconds and says what is running.
   */
  const [applySeconds, setApplySeconds] = useState(0);

  useEffect(() => {
    if (busy !== "applying") {
      setApplySeconds(0);
      return;
    }
    const startedAt = Date.now();
    const timer = setInterval(() => setApplySeconds(Math.round((Date.now() - startedAt) / 1000)), 1_000);
    return () => clearInterval(timer);
  }, [busy]);

  useEffect(() => {
    if (!autoNext) return;
    let stopped = false;
    const previousRunId = run?.runId ?? null;
    const poll = async () => {
      try {
        const response = await fetch("/api/self/engineering/run/latest");
        const body = (await response.json()) as { ok?: boolean; run?: RunResult };
        if (stopped || !body.run) return;
        if (body.run.runId === previousRunId) return;
        if (body.run.trigger?.kind !== "auto-after-commit") return;
        setRun(body.run);
        setApplied(null);
        setAutoNext(null);
        setError(null);
      } catch {
        /* the next poll tries again */
      }
    };
    const timer = setInterval(() => void poll(), 2_000);
    void poll();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [autoNext, run?.runId]);

  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch("/api/self/engineering/status");
        const body = (await response.json()) as {
          ok?: boolean;
          authority?: string;
          reasoning?: { configured?: boolean; model?: string | null };
          lane?: { ok: boolean; provider: string | null; model: string | null; waitSeconds: number };
        };
        /*
         * PART 16: the header prints the lane the loop chose from the ledger,
         * not the provider's default model. With no lane has room it says how
         * long until the first one frees.
         */
        const laneText = body.lane
          ? body.lane.ok && body.lane.model
            ? `reasoning ${body.lane.provider} ${body.lane.model}`
            : `no lane with room${body.lane.waitSeconds > 0 ? ` (first frees in ${body.lane.waitSeconds}s)` : ""}`
          : body.reasoning?.configured
            ? `reasoning ${body.reasoning.model}`
            : "no reasoning key";
        setStatus(
          response.ok && body.ok
            ? `loop ready · ${body.authority} · ${laneText}`
            : `loop unavailable (${body.authority ?? response.status})`,
        );
      } catch (caught) {
        setStatus(`loop unreachable: ${caught instanceof Error ? caught.message : String(caught)}`);
      }
    })();
  }, []);

  const start = useCallback(async () => {
    setBusy("running");
    setError(null);
    setApplied(null);
    setRun(null);
    try {
      const response = await fetch("/api/self/engineering/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ objective }),
      });
      const body = (await response.json()) as { ok?: boolean; run?: RunResult; error?: string };
      if (body.run) setRun(body.run);
      else setError(body.error ?? `The run returned no result (HTTP ${response.status}).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("idle");
    }
  }, [objective]);

  /*
   * Hand her the goal, not the task: she reads the repository's real file list
   * and chooses the defect and the reason herself. Nothing in the page says
   * what to change.
   */
  const handGoal = useCallback(async () => {
    setBusy("running");
    setError(null);
    setApplied(null);
    setRun(null);
    /*
     * PART 14: a goal run left the PREVIOUS objective in the field, so the page
     * said one thing and the run did another. The field is cleared when she is
     * handed the goal, and the task on the page is then the task she chose.
     */
    setObjective("");
    try {
      const response = await fetch("/api/self/engineering/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal: true }),
      });
      const body = (await response.json()) as { ok?: boolean; run?: RunResult; error?: string };
      if (body.run) setRun(body.run);
      else setError(body.error ?? `The run returned no result (HTTP ${response.status}).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("idle");
    }
  }, []);

  const approve = useCallback(async () => {
    if (!run) return;
    setBusy("applying");
    setError(null);
    try {
      const response = await fetch("/api/self/engineering/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: run.runId, decision: "approve" }),
      });
      const body = (await response.json()) as ApplyResult & { error?: string };
      setApplied(body);
      if (response.ok && body.commit) {
        /* The loop starts the next cycle itself; the page only follows it. */
        setAutoNext({ commit: body.commit, at: Date.now() });
      }
      if (!response.ok) setError(body.error ?? `Apply failed (HTTP ${response.status}).`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy("idle");
    }
  }, [run]);

  /*
   * PART 16: a run with revisions records a check.test-acceptance per round.
   * The page showed the FIRST one — the failed round — while the final round
   * passed and the change was waiting for approval. The last record is the
   * run's real acceptance decision.
   */
  const acceptance = [...(run?.attribution ?? [])].reverse().find((entry) => entry.action === "check.test-acceptance");
  const committed = applied?.commit ?? null;
  const waiting = run?.status === "awaiting-approval" && !committed;

  return (
    <div style={{ minHeight: "100vh", background: "#07060f", color: ink, padding: "28px 22px", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 1040, margin: "0 auto", display: "grid", gap: 16 }}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: "0.16em", textTransform: "uppercase", color: "rgba(199,240,255,0.7)" }}>
              LÉLU · Self Engineering
            </div>
            <h1 style={{ margin: "4px 0 0", fontSize: 24 }}>The loop, end to end</h1>
            <p style={{ margin: "6px 0 0", color: dim, fontSize: 13 }}>
              Task → her edit and test → the acceptance decision → your approval → the apply → the commit.
            </p>
          </div>
          <a href="/" style={{ color: "#c7f0ff", fontSize: 13 }}>← back to LÉLU</a>
        </header>

        <section style={panel}>
          <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: dim }}>Loop state</div>
          <div style={{ fontSize: 15, marginTop: 6 }} data-testid="loop-state">
            {busy === "running"
              ? "running — she is reading, editing and testing"
              : busy === "applying"
                ? `applying — writing the files and committing (${applySeconds}s)`
                : autoNext
                  ? `next cycle started by the loop after commit ${autoNext.commit.slice(0, 8)} — she is choosing and reading`
                  : committed
                    ? `applied and committed ${committed.slice(0, 8)}`
                    : waiting
                      ? "awaiting your approval"
                      : run
                        ? `run ended ${run.status}`
                        : "idle"}
          </div>
          <div style={{ fontSize: 12, color: dim, marginTop: 4 }}>{status}</div>
        </section>

        <section style={panel}>
          <label htmlFor="objective" style={{ fontSize: 13, color: dim }}>The task you give her</label>
          <textarea
            id="objective"
            value={objective}
            onChange={(event) => setObjective(event.target.value)}
            rows={3}
            style={{ width: "100%", marginTop: 8, boxSizing: "border-box", background: "rgba(255,255,255,0.04)", color: ink, border: "1px solid rgba(255,255,255,0.14)", borderRadius: 10, padding: 10, fontSize: 13 }}
          />
          <div style={{ marginTop: 10, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" onClick={() => void start()} disabled={busy !== "idle"} style={{ ...button, opacity: busy === "idle" ? 1 : 0.5 }}>
              {busy === "running" ? "Running…" : "Run the loop"}
            </button>
            <button type="button" onClick={() => void handGoal()} disabled={busy !== "idle"} style={{ ...button, opacity: busy === "idle" ? 1 : 0.5 }} data-testid="hand-goal">
              {busy === "running" ? "She is choosing…" : "Hand her the goal — she chooses the work"}
            </button>
          </div>
        </section>

        {error ? (
          <section style={{ ...panel, borderColor: "rgba(248,113,113,0.5)" }}>
            <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: "#fca5a5" }}>Refused</div>
            <p style={{ margin: "6px 0 0", fontSize: 13 }}>{error}</p>
          </section>
        ) : null}

        {run ? (
          <>
            <section style={panel}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: dim }}>Run {run.runId}</div>
                <div style={{ fontSize: 12, color: dim }}>{run.provider} / {run.model}</div>
              </div>
              {run.trigger ? (
                <div style={{ marginTop: 6, fontSize: 12, color: "#c7f0ff" }} data-testid="run-trigger">
                  {run.trigger.kind === "auto-after-commit"
                    ? `Started by the loop itself after commit ${run.trigger.previousCommit?.slice(0, 8) ?? "?"} · ` +
                      `${new Date(run.trigger.at).toISOString()} · task field empty · no button pressed`
                    : `Started by ${run.trigger.kind} · ${new Date(run.trigger.at).toISOString()}`}
                </div>
              ) : null}
              <p style={{ margin: "8px 0 0", fontSize: 13 }}>{run.summary}</p>
              {run.plan ? <p style={{ margin: "6px 0 0", fontSize: 12.5, color: dim }}>{run.plan}</p> : null}
              <div style={{ marginTop: 10, fontSize: 12.5 }}>
                <strong>Files she changed:</strong> {run.filesChanged.length > 0 ? run.filesChanged.join(", ") : "none"}
              </div>
            </section>

            <section style={panel}>
              <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: dim }}>Her diff</div>
              <pre style={{ ...mono, marginTop: 8, maxHeight: 340, overflow: "auto" }}>{run.patch || "(no diff)"}</pre>
            </section>

            <section style={panel}>
              <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: dim }}>Checks and acceptance</div>
              <ul style={{ margin: "8px 0 0", paddingLeft: 18, fontSize: 12.5, lineHeight: 1.7 }}>
                {run.checks.map((check) => (
                  <li key={`${check.name}-${check.detail ?? ""}`} style={{ color: check.ok === true ? "#86efac" : check.ok === false ? "#fca5a5" : dim }}>
                    <strong>{check.name}</strong>: {String(check.detail ?? "").slice(0, 220) || (check.ok === true ? "ok" : "failed")}
                  </li>
                ))}
              </ul>
              <div style={{ marginTop: 10, fontSize: 13, color: acceptance?.detail.includes("refused") || acceptance?.detail.match(/^[a-z-]+:/) ? "#fca5a5" : "#86efac" }}>
                <strong>Acceptance:</strong> {acceptance ? acceptance.detail : "no acceptance record"}
              </div>
            </section>

            <section style={panel}>
              <div style={{ fontSize: 11, letterSpacing: "0.14em", textTransform: "uppercase", color: dim }}>Your approval</div>
              {committed ? (
                <div style={{ marginTop: 8, fontSize: 13 }} data-testid="commit">
                  <div style={{ color: "#86efac" }}>
                    Applied {applied?.applied.length ?? 0} file(s) and committed {committed.slice(0, 8)}.
                  </div>
                  <div style={{ ...mono, color: "#86efac", marginTop: 4 }}>{committed}</div>
                  {applied?.approval ? (
                    <div style={{ color: dim, marginTop: 4 }}>
                      Approval: {applied.approval.by} ({applied.approval.provider}, {applied.approval.via})
                    </div>
                  ) : null}
                </div>
              ) : waiting ? (
                <div style={{ marginTop: 8, display: "grid", gap: 10 }}>
                  <div style={{ fontSize: 13, color: dim }}>
                    Applying writes these files to the real project and commits them. Every check above passed against this exact patch.
                  </div>
                  <button type="button" onClick={() => void approve()} disabled={busy !== "idle"} style={{ ...button, justifySelf: "start", opacity: busy === "idle" ? 1 : 0.5 }}>
                    {busy === "applying" ? `Applying and committing… ${applySeconds}s` : `Approve and apply ${run.filesChanged.length} file(s)`}
                  </button>
                </div>
              ) : (
                <p style={{ margin: "8px 0 0", fontSize: 13, color: dim }}>
                  This run is <strong>{run.status}</strong>, so there is nothing to approve. A change is only offered for approval when every check passed.
                </p>
              )}
              {applied && !applied.commit ? (
                <div style={{ marginTop: 12, fontSize: 13 }} data-testid="commit">
                  <div style={{ color: "#fca5a5" }}>{applied.error ?? applied.commitError ?? "The apply did not commit."}</div>
                </div>
              ) : null}
            </section>
          </>
        ) : null}
      </div>
    </div>
  );
}
