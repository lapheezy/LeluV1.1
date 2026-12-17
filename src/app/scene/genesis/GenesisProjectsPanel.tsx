/**
 * ==========================================================
 * LÉLU
 * GENESIS PROJECTS PANEL — the Workspace / project system
 *
 * Real creative work organized into persistent projects:
 * conversations, files, images, sketches, renders, videos,
 * tasks, notes, references, memories and outputs. Agents are
 * assignable to projects; project context feeds cognition and
 * agent delegation (ProjectStore.contextFor).
 * ==========================================================
 */

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import GenesisWindowFrame from "./GenesisWindowFrame";
import { NeuralEmbedSlot, NeuralToggle } from "./neural/NeuralEmbedSlot";
import ProjectStore, { PROJECT_ITEM_LABELS, type LeluProject } from "../../../core/projects/ProjectStore";
import { adoptProductWorkflowRecord, type ProductWorkflowRecord, type ProductWorkflowStageRecord } from "../../../core/projects/ProductWorkflow";
import CreativeObjects from "../../../core/couture/objects";
import { dispatchToolCall } from "../../../core/tools/ToolDispatcher";
import type { CapabilityFamily } from "../../../core/tools/CapabilityFamilies";
import AgentStore from "../../../core/agents/AgentStore";
import RenderStore, { type RenderOutput } from "../../../core/creative/RenderStore";
import SketchStore, { type SketchDocument } from "../../../core/creative/SketchDocument";
import AIService from "../../../core/AIService";
import { brief, ensureDirection, recordDecision, type AtelierBrief } from "../../../core/projects/ProjectAtelier";
import { lessonFor, runWorkshopStep, workshopState } from "../../../core/projects/workshop/Workshop";
import DesignVisualStudio from "./DesignVisualStudio";
import DesignStudioChat from "./DesignStudioChat";
import FlagshipStudio from "./FlagshipStudio";
import { Archive, ArchiveRestore, Image as ImageIcon, MoreHorizontal, Pause, Play, Plus, StickyNote, Trash2, Upload } from "lucide-react";
import { CircularControl, type RadialMenuDefinition, type RadialMenuItemSpec } from "../../../core/interaction";

const fieldStyle: CSSProperties = {
  boxSizing: "border-box",
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.14)",
  borderRadius: 8,
  padding: "7px 9px",
  color: "white",
  fontSize: 12,
  outline: "none",
  fontFamily: "inherit",
};

const chipButton: CSSProperties = {
  border: "1px solid rgba(255,255,255,0.16)",
  borderRadius: 8,
  background: "rgba(255,255,255,0.06)",
  color: "white",
  padding: "6px 11px",
  fontSize: 11.5,
  cursor: "pointer",
  fontFamily: "inherit",
};

interface GenesisProjectsPanelProps {
  onClose: () => void;
}

const kindLabel: Record<string, string> = {
  construction: "Construction",
  material: "Material",
  component: "Component",
  combination: "Combination",
  improvement: "Improvement",
  variation: "Variation",
  test: "Test",
};

/**
 * The atelier half of a project: what it is for, what has been decided,
 * and the next three moves that build on it.
 *
 * Renders nothing at all for a project with no creative domain — a
 * research or engineering project keeps the workspace it has always had.
 */
function AtelierSection({ project, onDecide }: { project: LeluProject; onDecide: () => void }) {
  const summary: AtelierBrief | null = brief(project);
  if (!summary) return null;

  const develop = (id: string) => {
    if (recordDecision(project.id, id)) onDecide();
  };

  return (
    <div style={{ border: "1px solid rgba(125,211,252,0.28)", borderRadius: 14, padding: 12, background: "rgba(34,211,238,0.04)" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.7 }}>
          {summary.label} · {summary.decisions.length} decision(s) · {summary.groundedIn} record(s) read
        </div>
        <div style={{ fontSize: 11, color: "#9be8ff" }}>Next · {summary.nextAction.title}</div>
      </div>

      <div style={{ fontSize: 12, opacity: 0.8, marginTop: 6, overflowWrap: "anywhere" }}>{summary.purpose}</div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 9 }}>
        {summary.concepts.map((concept) => (
          <span
            key={concept.id}
            title={concept.premise}
            style={{
              fontSize: 10.5,
              borderRadius: 999,
              padding: "4px 9px",
              border: concept.status === "committed" ? "1px solid rgba(125,211,252,0.45)" : "1px solid rgba(255,255,255,0.12)",
              background: concept.status === "committed" ? "rgba(34,211,238,0.16)" : "rgba(255,255,255,0.03)",
              opacity: concept.status === "committed" ? 1 : 0.7,
            }}
          >
            {concept.status === "committed" ? "● " : "○ "}
            {concept.title}
          </span>
        ))}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 10 }}>
        {summary.suggestions.map((suggestion) => (
          <div
            key={suggestion.id}
            style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "9px 10px", background: "rgba(255,255,255,0.02)" }}
          >
            <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
              <span style={{ fontSize: 9.5, textTransform: "uppercase", letterSpacing: "0.08em", color: "#9be8ff" }}>
                {kindLabel[suggestion.kind] ?? suggestion.kind}
              </span>
              <span style={{ fontSize: 12.5, fontWeight: 600 }}>{suggestion.title}</span>
            </div>
            <div style={{ fontSize: 11.5, opacity: 0.78, marginTop: 3, overflowWrap: "anywhere" }}>{suggestion.detail}</div>
            <div style={{ fontSize: 10.5, opacity: 0.55, marginTop: 4, overflowWrap: "anywhere" }}>{suggestion.why}</div>
            <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6, flexWrap: "wrap" }}>
              <span style={{ fontSize: 11, opacity: 0.8, flex: 1, minWidth: 160 }}>▸ {suggestion.nextAction}</span>
              <button
                type="button"
                onClick={() => develop(suggestion.id)}
                style={{ ...chipButton, background: "rgba(34, 211, 238, 0.18)", border: "1px solid rgba(125,211,252,0.45)" }}
              >
                Develop →
              </button>
            </div>
          </div>
        ))}
      </div>

      {summary.decisions.length > 0 ? (
        <div style={{ marginTop: 10 }}>
          <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6, marginBottom: 5 }}>
            Design history
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {summary.decisions.slice(-4).reverse().map((decision) => (
              <div key={decision.id} style={{ fontSize: 11, opacity: 0.72, overflowWrap: "anywhere" }}>
                {new Date(decision.at).toLocaleDateString()} · decided “{decision.title}”
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

const small: CSSProperties = { fontSize: 10.5, opacity: 0.72, overflowWrap: "anywhere" };
const label: CSSProperties = { fontSize: 9.5, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6 };

/**
 * The design workshop half of a creative project.
 *
 * H1.29's atelier offers the knowledge; this offers the design that came
 * out of it, with the numbers it produced and the checks that judged it.
 * It renders nothing for a project with no atelier, and it never shows a
 * corrected design before the correction is recorded on the project.
 */
function DesignWorkshopSection({ project, onRun }: { project: LeluProject; onRun: () => void }) {
  const state = workshopState(project);
  if (!state) return null;
  const design = state.attempt;
  const passed = design.checks.filter((check) => check.status === "pass").length;
  const openFlaws = design.checks.filter((check) => check.status === "fail");
  const classificationTone =
    design.classification === "retained"
      ? "rgba(167,139,250,0.2)"
      : design.classification === "guided"
        ? "rgba(251,191,36,0.16)"
        : "rgba(34,211,238,0.16)";

  return (
    <div data-testid="design-workshop" style={{ border: "1px solid rgba(167,139,250,0.32)", borderRadius: 14, padding: 12, background: "rgba(167,139,250,0.05)", textAlign: "left" }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={label}>
          Design workshop · {design.domain} · Mk {design.version}
          {design.generation === 2 && design.engineRevision ? ` · engine rev ${design.engineRevision}` : ""} · pass {design.stage}
        </div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <span style={{ fontSize: 9.5, borderRadius: 999, padding: "3px 8px", background: classificationTone, border: "1px solid rgba(255,255,255,0.14)" }}>
            {design.classification}
          </span>
          <span style={{ fontSize: 9.5, borderRadius: 999, padding: "3px 8px", background: design.accepted ? "rgba(74,222,128,0.16)" : "rgba(248,113,113,0.14)", border: "1px solid rgba(255,255,255,0.14)" }}>
            {design.accepted ? "accepted" : "not accepted"} · {passed}/{design.checks.length} checks
          </span>
        </div>
      </div>

      <div style={{ fontSize: 13, fontWeight: 700, marginTop: 6 }}>{design.title}</div>
      <div style={{ ...small, marginTop: 2 }}>{design.premise}</div>
      <div style={{ ...small, marginTop: 4, opacity: 0.6 }}>{state.note}</div>

      {state.engineFinding ? (
        <details data-testid="engine-finding" style={{ marginTop: 8, border: "1px solid rgba(251,191,36,0.36)", borderRadius: 10, padding: "7px 9px", background: "rgba(251,191,36,0.06)" }} open>
          <summary style={{ fontSize: 11.5, fontWeight: 600, cursor: "pointer" }}>Engine limit found by this pass · {state.engineFinding.title}</summary>
          <div style={{ ...small, marginTop: 4 }}>{state.engineFinding.limitation}</div>
          <div style={{ ...small, marginTop: 3, opacity: 0.72 }}>Plan: {state.engineFinding.plan}</div>
          <div style={{ ...small, marginTop: 3, opacity: 0.62 }}>Verification: {state.engineFinding.verification}</div>
        </details>
      ) : null}

      <DesignVisualStudio
        design={design}
        earlier={state.earlier}
        visuals={state.visuals}
        revision={state.revision}
        visuallyComplete={state.visuallyComplete}
      />

      <DesignStudioChat project={project} design={design} onChanged={onRun} />

      {openFlaws.length > 0 ? (
        <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
          {openFlaws.map((check) => {
            const lesson = lessonFor(check.id);
            return (
              <div key={check.id} style={{ border: "1px solid rgba(248,113,113,0.35)", borderRadius: 10, padding: "7px 9px", background: "rgba(248,113,113,0.06)" }}>
                <div style={{ fontSize: 11.5, fontWeight: 600 }}>✗ {check.claim}{check.blocks ? "" : " (minor)"}</div>
                <div style={small}>{check.detail}</div>
                {lesson ? (
                  <details style={{ marginTop: 4 }}>
                    <summary style={{ fontSize: 10.5, color: "#fcd34d", cursor: "pointer" }}>
                      Freebuff's explanation · {lesson.title}
                    </summary>
                    <div style={{ ...small, marginTop: 4 }}>{lesson.principle}</div>
                    <div style={{ ...small, marginTop: 3, opacity: 0.62 }}>Why: {lesson.derivation}</div>
                  </details>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 10, marginTop: 10 }}>
        <div>
          <div style={label}>Components</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
            {design.components.map((component) => (
              <div key={component.id} style={{ fontSize: 10.5, opacity: 0.82 }}>
                <span style={{ fontWeight: 600 }}>{component.name}</span> · {component.material} · {component.size}
                <div style={{ opacity: 0.6 }}>{component.role}</div>
              </div>
            ))}
          </div>
        </div>

        <div>
          <div style={label}>Calculations · assumptions and derivations</div>
          <div style={{ maxHeight: 210, overflowY: "auto", marginTop: 4, display: "flex", flexDirection: "column", gap: 3 }}>
            {design.quantities.map((quantity) => (
              <div key={quantity.id} style={{ display: "flex", gap: 6, alignItems: "baseline", fontSize: 10.5 }}>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{quantity.label}</span>
                <span style={{ fontVariantNumeric: "tabular-nums", color: "#9be8ff", whiteSpace: "nowrap" }}>
                  {quantity.value} {quantity.unit}
                </span>
                <span style={{ fontSize: 9, opacity: 0.5, whiteSpace: "nowrap" }}>{quantity.basis === "assumed" ? "assumed" : "derived"}</span>
                <span style={{ display: "none" }}>{quantity.formula}</span>
              </div>
            ))}
          </div>
          <div style={{ ...small, marginTop: 4, opacity: 0.55 }}>
            Every derived value is computed from the assumed inputs above; none is a measurement.
          </div>
        </div>
      </div>

      <details style={{ marginTop: 10 }}>
        <summary style={{ ...label, cursor: "pointer" }}>All checks · {passed}/{design.checks.length}</summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5 }}>
          {design.checks.map((check) => (
            <div key={check.id} style={{ fontSize: 10.5, opacity: check.status === "pass" ? 0.7 : 1, color: check.status === "fail" ? "#fca5a5" : undefined }}>
              {check.status === "pass" ? "✓" : "✗"} {check.claim} — <span style={{ opacity: 0.75 }}>{check.detail}</span>
            </div>
          ))}
        </div>
      </details>

      {design.remedies.length > 0 && state.history.corrections > 0 ? (
        <details style={{ marginTop: 8 }}>
          <summary style={{ ...label, cursor: "pointer" }}>Remedies evaluated · chosen and rejected</summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5 }}>
            {design.remedies.map((remedy) => (
              <div key={remedy.id} style={{ fontSize: 10.5 }}>
                <span style={{ color: remedy.accepted ? "#86efac" : "#fca5a5" }}>{remedy.accepted ? "chosen" : "rejected"}</span> ·{" "}
                {remedy.label} — {remedy.change}. <span style={{ opacity: 0.65 }}>{remedy.why}</span>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      {design.configurations.length > 0 ? (
        <div style={{ marginTop: 10 }}>
          <div style={label}>{design.domain === "fashion" ? "Configurations from the same parts" : "Finish variants"}</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 4 }}>
            {design.configurations.map((configuration) => (
              <div key={configuration.id} style={{ fontSize: 10.5, opacity: 0.8 }}>
                <span style={{ fontWeight: 600 }}>{configuration.name}</span> · {configuration.parts.join(" + ")}
                {configuration.comfortC !== null ? ` · ≈${configuration.comfortC} °C` : ""} · {configuration.note}
              </div>
            ))}
          </div>
          {design.domain === "fashion" ? (
            <div style={{ ...small, marginTop: 3, opacity: 0.5 }}>Comfort values are estimates from the stated clo model, not measurements.</div>
          ) : null}
        </div>
      ) : null}

      <details style={{ marginTop: 8 }}>
        <summary style={{ ...label, cursor: "pointer" }}>Construction plan · {design.construction.length} steps</summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5 }}>
          {design.construction.map((step, index) => (
            <div key={`${step}-${index}`} style={{ fontSize: 10.5, opacity: 0.82 }}>
              {index + 1}. {step}
            </div>
          ))}
        </div>
      </details>

      <details style={{ marginTop: 8 }}>
        <summary style={{ ...label, cursor: "pointer" }}>Likely failure points · {design.failurePoints.length}</summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5 }}>
          {design.failurePoints.map((point) => (
            <div key={point.id} style={{ fontSize: 10.5, opacity: 0.82 }}>
              <span style={{ color: point.likelihood === "high" ? "#fca5a5" : point.likelihood === "medium" ? "#fcd34d" : "#86efac" }}>{point.likelihood}</span> · {point.risk} — {point.mitigation}
            </div>
          ))}
        </div>
      </details>

      {state.earlier.length > 0 ? (
        <details style={{ marginTop: 8 }}>
          <summary style={{ ...label, cursor: "pointer" }}>Earlier generation · {state.earlier.length} design(s) kept</summary>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 5 }}>
            {state.earlier.map((earlier) => (
              <div key={`${earlier.title}-${earlier.version}`} style={{ fontSize: 10.5, opacity: 0.82 }}>
                <span style={{ fontWeight: 600 }}>{earlier.title}</span> · {earlier.classification} ·{" "}
                {earlier.accepted ? "accepted" : "not accepted"} · {earlier.checks.filter((check) => check.status === "pass").length}/{earlier.checks.length} checks ·{" "}
                {earlier.construction.length} construction steps
              </div>
            ))}
            <div style={{ ...small, marginTop: 2, opacity: 0.55 }}>
              The earlier passes stay on the project with the numbers they were recorded with; the new engine revision is not applied to them.
            </div>
          </div>
        </details>
      ) : null}

      {state.next ? (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10, flexWrap: "wrap" }}>
          <button
            type="button"
            data-testid="design-run"
            onClick={() => {
              runWorkshopStep(project.id);
              onRun();
            }}
            style={{ ...chipButton, background: "rgba(167,139,250,0.2)", border: "1px solid rgba(196,181,253,0.5)" }}
          >
            {state.next.label} →
          </button>
          <span style={{ ...small, flex: 1, minWidth: 180, opacity: 0.62 }}>{state.next.detail}</span>
        </div>
      ) : (
        <div style={{ ...small, marginTop: 10, opacity: 0.6 }}>
          {design.accepted
            ? state.visuallyComplete
              ? "Accepted and drawn. The next pass needs a new constraint recorded on this project."
              : "Accepted by its checks, but not visually complete: no drawings are recorded for this pass yet."
            : "Waiting for the lesson that unlocks the next step."}
        </div>
      )}
    </div>
  );
}

/**
 * The project's design area: every saved creative object and product
 * workflow run that records this project id, and the real product engines.
 * Filtering is exact, so one project never shows another project's work.
 */
function ProjectDesignArea({ project }: { project: LeluProject }) {
  const objects = useMemo(() => CreativeObjects.getInstance(), []);
  const store = useMemo(() => ProjectStore.getInstance(), []);
  const [, setObjectsTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => objects.subscribe(() => setObjectsTick((tick) => tick + 1)), [objects]);
  useEffect(() => {
    setDrafts({});
    setMessage("");
  }, [project.id]);

  const projectObjects = objects.list({ projectId: project.id, includeArchived: true });
  const runItems = store.workflowRuns(project.id);
  const runs = runItems.map((item) => ({ item, record: item.data as ProductWorkflowRecord | undefined }));

  const runUnifiedWorkflow = async (product: "vest" | "pendant") => {
    setBusy(`${product}-workflow`);
    setMessage(
      product === "pendant"
        ? "Running the unified pendant workflow (P4 reference/spec → jewellery variations + flagship package → local 3D → datasheet PDF → delivery)…"
        : "Running the unified vest workflow (P4 reference → P5 pattern/BOM/docs → P6 local 3D runtime → delivery)…",
    );
    try {
      const response = await fetch("/api/product-workflow/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId: project.id,
          projectName: project.name,
          product,
          outputRoot: `docs/missions/universal-creative-engineering-autonomy/evidence/p8/app-runs/${product}`,
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        record?: ProductWorkflowRecord;
        runDir?: string;
        manifestPath?: string | null;
      };
      if (!payload.record) throw new Error(payload.error || `The workflow route answered HTTP ${response.status} without a run record.`);
      const record = payload.record;
      adoptProductWorkflowRecord(record);
      setObjectsTick((tick) => tick + 1);
      const stages = record.stages ?? [];
      const passed = stages.filter((stage) => stage.status === "succeeded").length;
      const delivered = record.delivery?.delivered ? `${record.delivery.artifacts?.length ?? 0} delivered file(s)` : record.delivery?.reason ?? "not delivered";
      const productLabel = product === "pendant" ? "pendant" : "vest";
      if (payload.ok === false || record.status !== "succeeded") {
        setMessage(`Unified ${productLabel} workflow ${record.status}: ${passed}/${stages.length} stage(s) succeeded · ${delivered}${record.reason ? ` · ${record.reason}` : ""} · run ${record.id}`);
      } else {
        setMessage(`Unified ${productLabel} workflow succeeded: ${passed}/${stages.length} stage(s) · ${delivered}${record.draft?.retained ? " · draft retained" : ""} · run ${record.id}`);
      }
    } catch (error) {
      setMessage(`Unified ${product} workflow error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setObjectsTick((tick) => tick + 1);
      setBusy(null);
    }
  };

  const runVariation = async (product: "fashion" | "jewellery") => {
    setBusy(product);
    setMessage(`Running ${product} variation through the real tool…`);
    const scope: CapabilityFamily[] = ["core", "fashion", "jewellery", "couture", "creative", "forge", "product"];
    const toolName = product === "fashion" ? "workshop_fashion_variation" : "workshop_jewellery_variation";
    const axes =
      product === "fashion"
        ? { generation: 1, stage: "attempt", version: 1 }
        : { generation: 2, stage: "attempt", version: 2, finish: "copper", configuration: "oval" };
    const variantId = `${product}-${project.id.slice(0, 8)}-${Date.now().toString(36)}`;
    try {
      const result = await dispatchToolCall(
        {
          id: `p3-ui-${product}-${Date.now()}`,
          name: toolName,
          arguments: { projectId: project.id, id: variantId, axes },
        },
        `p3-ui-${project.id}`,
        {
          request: {
            prompt: `Run a ${product} variation for project ${project.name}`,
            timestamp: Date.now(),
            capabilityScope: scope,
          },
        } as never,
      );
      setMessage(result.ok ? result.content : `Refused or failed: ${result.content}`);
    } catch (error) {
      setMessage(`Tool error: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setObjectsTick((tick) => tick + 1);
      setBusy(null);
    }
  };

  const latestDetailed = [...runs].reverse().map((entry) => entry.record).find((record) => record?.workflow === "pendant-product-chain" || record?.workflow === "vest-product-chain") ?? [...runs].reverse().map((entry) => entry.record).find((record) => Boolean(record?.stages?.length));
  const latestStages = latestDetailed?.stages ?? [];
  const latestOutputItems = latestDetailed
    ? (store.get(project.id)?.items ?? []).filter((item) => item.meta?.source === "product-workflow-artifact" && item.meta?.workflowId === latestDetailed.id)
    : [];
  const pipeline = latestDetailed?.pipeline;
  const checkpoint = project.checkpoint;
  const describeStage = (stage: ProductWorkflowStageRecord): string => {
    const output = stage.outputs as Record<string, unknown> | undefined;
    if (typeof output?.summary === "string") return output.summary;
    if (output && typeof output.pieces === "number") return `${output.pieces} pieces · ${String(output.bomLines ?? 0)} BOM lines · ${String(output.sewingSteps ?? 0)} sewing steps`;
    if (output && typeof output.delivered === "boolean") return output.delivered ? `delivered ${String(output.files ?? 0)} file(s)` : String(output.reason ?? "not delivered");
    if (output && typeof output.passed === "number") return `${output.passed}/${output.total} checks passed`;
    if (output && typeof output.triangles === "number") return `${output.triangles} triangles · genus ${String(output.genus)} · STEP read-back ${output.step && (output.step as { readBackOk?: boolean }).readBackOk ? "ok" : "failed"}`;
    if (output && typeof output.exitCode === "number") return `P6 runtime exit ${String(output.exitCode)}`;
    if (output && typeof output.chestWidthMm === "number") return `chest ${output.chestWidthMm} mm · ${String(output.openingCount ?? "")} openings`;
    return stage.validation ? `${stage.validation.checks.filter((check) => check.ok).length}/${stage.validation.checks.length} validation check(s)` : "";
  };

  const saveObject = (id: string, name: string) => {
    const saved = objects.setName(id, name);
    if (!saved) {
      setMessage(`Could not save object ${id}: the name must not be empty.`);
      return;
    }
    setDrafts((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
    setObjectsTick((tick) => tick + 1);
    setMessage(`Saved object ${saved.id} as “${saved.name}” · revision ${saved.revision} · project ${saved.projectId}`);
  };

  return (
    <div
      data-testid="design-area"
      data-project-id={project.id}
      style={{ border: "1px solid rgba(125,211,252,0.32)", borderRadius: 14, padding: 12, background: "rgba(34,211,238,0.04)", textAlign: "left" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
        <div style={label}>Design area · project {project.id}</div>
        <div data-testid="design-counts" style={{ fontSize: 11, color: "#9be8ff" }}>
          objects: {projectObjects.length} · runs: {runs.length}
        </div>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 9, alignItems: "center" }}>
        <button
          type="button"
          data-testid="run-vest-workflow"
          disabled={busy !== null}
          onClick={() => void runUnifiedWorkflow("vest")}
          style={{ ...chipButton, background: "rgba(52,211,153,0.18)", border: "1px solid rgba(110,231,183,0.55)", fontWeight: 600 }}
        >
          {busy === "vest-workflow" ? "Running unified vest workflow…" : "Run vest workflow →"}
        </button>
        <button
          type="button"
          data-testid="run-pendant-workflow"
          disabled={busy !== null}
          onClick={() => void runUnifiedWorkflow("pendant")}
          style={{ ...chipButton, background: "rgba(251,191,36,0.2)", border: "1px solid rgba(252,211,77,0.55)", fontWeight: 600 }}
        >
          {busy === "pendant-workflow" ? "Running unified pendant workflow…" : "Run pendant workflow →"}
        </button>
        <button
          type="button"
          data-testid="run-fashion-variation"
          disabled={busy !== null}
          onClick={() => void runVariation("fashion")}
          style={{ ...chipButton, background: "rgba(167,139,250,0.2)", border: "1px solid rgba(196,181,253,0.5)" }}
        >
          {busy === "fashion" ? "Running fashion variation…" : "Run fashion variation →"}
        </button>
        <button
          type="button"
          data-testid="run-jewellery-variation"
          disabled={busy !== null}
          onClick={() => void runVariation("jewellery")}
          style={{ ...chipButton, background: "rgba(251,191,36,0.16)", border: "1px solid rgba(252,211,77,0.45)" }}
        >
          {busy === "jewellery" ? "Running jewellery variation…" : "Run jewellery variation →"}
        </button>
        <span data-testid="design-area-message" style={{ ...small, flex: 1, minWidth: 180, opacity: 0.78 }}>
          {message || "Run a real product tool or edit a saved object."}
        </span>
      </div>

      {latestDetailed ? (
        <div data-testid="workflow-panel" data-workflow-id={latestDetailed.id} data-project-id={project.id} data-product={latestDetailed.product ?? ""} style={{ marginTop: 10, border: "1px solid rgba(125,211,252,0.28)", borderRadius: 12, padding: 10, background: "rgba(8,47,73,0.28)" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5 }}>
            <span style={{ fontWeight: 700 }}>Unified {latestDetailed.product === "eeg-pendant" || latestDetailed.workflow === "pendant-product-chain" ? "pendant" : "vest"} workflow · {latestDetailed.id}</span>
            <span data-testid="workflow-status" data-status={latestDetailed.status} style={{ color: latestDetailed.status === "succeeded" ? "#86efac" : latestDetailed.status === "failed" ? "#fca5a5" : "#fcd34d", fontWeight: 600 }}>
              {latestDetailed.status}
            </span>
            <span data-testid="workflow-draft" style={{ opacity: 0.7 }}>
              draft: {latestDetailed.draft ? `${latestDetailed.draft.status} · retained=${String(latestDetailed.draft.retained)} · ${latestDetailed.draft.artifacts.length} file(s)` : "none"}
            </span>
            <span data-testid="workflow-delivery" style={{ opacity: 0.7 }}>
              delivery: {latestDetailed.delivery?.delivered ? `${latestDetailed.delivery.artifacts?.length ?? 0} verified file(s)` : "not delivered"}
            </span>
          </div>
          {latestDetailed.reason ? <div style={{ ...small, marginTop: 3, color: "#fcd34d" }}>{latestDetailed.reason}</div> : null}
          <div data-testid="workflow-stages" style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 7 }}>
            {latestStages.map((stage) => (
              <div
                key={stage.id}
                data-testid="workflow-stage"
                data-stage-id={stage.id}
                data-status={stage.status}
                data-final-status={stage.finalStatus ?? stage.status}
                style={{ display: "grid", gridTemplateColumns: "22px 1fr auto", gap: 8, alignItems: "baseline", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 8, padding: "5px 7px", background: "rgba(255,255,255,0.025)" }}
              >
                <span style={{ opacity: 0.55, fontSize: 10.5 }}>{stage.index}</span>
                <span style={{ minWidth: 0 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600 }}>{stage.title}</span>
                  <span style={{ ...small, display: "block", opacity: 0.68 }}>
                    {stage.tool ?? stage.capability ?? "—"} · {describeStage(stage)}
                    {stage.retryAttempts > 0 ? ` · retries ${stage.retryAttempts} · ${stage.correctiveAction ?? ""}` : ""}
                  </span>
                </span>
                <span
                  data-testid="workflow-stage-status"
                  style={{ fontSize: 10.5, fontWeight: 600, color: stage.status === "succeeded" ? "#86efac" : stage.status === "failed" ? "#fca5a5" : stage.status === "waiting_approval" ? "#fcd34d" : "#94a3b8" }}
                >
                  {stage.status}
                </span>
              </div>
            ))}
          </div>
          <div data-testid="pipeline-state" data-pipeline-next={pipeline?.next ?? ""} data-checkpoint-status={checkpoint?.status ?? "none"} style={{ marginTop: 8, border: "1px solid rgba(167,139,250,0.28)", borderRadius: 10, padding: "7px 8px", background: "rgba(76,29,149,0.16)" }}>
            <div style={{ ...label, color: "#c4b5fd" }}>StudioPipeline state</div>
            <div data-testid="pipeline-described" style={{ ...small, marginTop: 3, opacity: 0.9 }}>{pipeline?.described ?? "StudioPipeline has not advanced for this project."}</div>
            <div data-testid="pipeline-checkpoint" style={{ ...small, marginTop: 3, opacity: 0.78 }}>
              checkpoint: {checkpoint?.status ?? "none"} · {checkpoint?.summary ?? "no checkpoint"}
              {checkpoint?.nextAction ? ` · next: ${checkpoint.nextAction}` : ""}
            </div>
          </div>
          <div data-testid="workflow-assets" style={{ marginTop: 8 }}>
            <div style={label}>Delivered assets · {(latestDetailed.delivery?.artifacts ?? []).length} file(s) · project output items · {latestOutputItems.length}</div>
            <div data-testid="workflow-asset-list" style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 3 }}>
              {(latestDetailed.delivery?.artifacts ?? []).map((artifact) => (
                <div key={artifact.path} data-testid="workflow-asset" data-path={artifact.path} style={{ ...small, opacity: 0.78, overflowWrap: "anywhere" }}>
                  {artifact.path.split("/").pop()} · {artifact.stageId ?? "delivery"} · {artifact.bytes} B · sha256 {artifact.sha256.slice(0, 12)}…
                </div>
              ))}
              {(latestDetailed.delivery?.artifacts ?? []).length === 0 ? <div style={{ ...small, opacity: 0.6 }}>No delivered files: {latestDetailed.delivery?.reason ?? "delivery has not happened"}.</div> : null}
            </div>
            <div data-testid="project-output-items" style={{ display: "flex", flexDirection: "column", gap: 2, marginTop: 5 }}>
              {latestOutputItems.map((item) => (
                <div key={item.id} data-testid="project-output-item" data-ref={item.ref ?? ""} style={{ ...small, opacity: 0.85, overflowWrap: "anywhere" }}>
                  output item · {item.title} · {String(item.meta?.stageId ?? "delivery")} · {String(item.meta?.bytes ?? "?")} B
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      <div style={{ marginTop: 10 }}>
        <div style={label}>Saved objects · {projectObjects.length}</div>
        <div data-testid="project-objects" style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 5 }}>
          {projectObjects.map((object) => (
            <div
              key={object.id}
              data-testid="project-object"
              data-object-id={object.id}
              data-project-id={object.projectId ?? ""}
              style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "8px 9px", background: "rgba(255,255,255,0.02)" }}
            >
              <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5 }}>
                <span style={{ fontWeight: 600 }}>{object.id}</span>
                <span style={{ opacity: 0.7 }}>{object.kind}</span>
                <span style={{ opacity: 0.55, overflowWrap: "anywhere" }}>project {object.projectId ?? "unassigned"} · r{object.revision}</span>
              </div>
              <div style={{ ...small, marginTop: 2, opacity: 0.8 }}>“{object.name}”</div>
              <div style={{ display: "flex", gap: 6, marginTop: 6, flexWrap: "wrap" }}>
                <input
                  data-testid="object-name-input"
                  aria-label={`Object name ${object.id}`}
                  value={drafts[object.id] ?? object.name}
                  onChange={(event) => setDrafts((current) => ({ ...current, [object.id]: event.target.value }))}
                  style={{ ...fieldStyle, flex: 1, minWidth: 160 }}
                />
                <button type="button" data-testid="save-object" onClick={() => saveObject(object.id, drafts[object.id] ?? object.name)} style={chipButton}>
                  Save object
                </button>
              </div>
            </div>
          ))}
          {projectObjects.length === 0 ? <div style={{ ...small, opacity: 0.55 }}>No saved objects for this project yet.</div> : null}
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div style={label}>Run records · {runs.length}</div>
        <div data-testid="project-runs" style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 5 }}>
          {runs.map(({ item, record }) => (
            <div
              key={item.id}
              data-testid="project-run"
              data-workflow-id={record?.id ?? item.ref ?? ""}
              data-project-id={item.projectId ?? ""}
              style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, padding: "8px 9px", background: "rgba(255,255,255,0.02)" }}
            >
              <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap", fontSize: 11.5 }}>
                <span style={{ fontWeight: 600 }}>{record?.id ?? item.ref ?? item.id}</span>
                <span style={{ color: record?.status === "succeeded" ? "#86efac" : record?.status === "failed" ? "#fca5a5" : "#fcd34d" }}>
                  {record?.status ?? item.meta?.status ?? "unknown"}
                </span>
                <span style={{ opacity: 0.6 }}>project {item.projectId ?? "unassigned"}</span>
              </div>
              <div style={{ ...small, marginTop: 2, opacity: 0.75 }}>
                {record
                  ? `${record.tool} · ${record.steps.length} step(s) · ${record.artifacts.length} artefact(s)${record.reason ? ` · ${record.reason}` : ""}`
                  : item.text}
              </div>
              {record?.artifacts.length ? (
                <div style={{ ...small, marginTop: 3, opacity: 0.58, overflowWrap: "anywhere" }}>{record.artifacts.join(" · ")}</div>
              ) : null}
            </div>
          ))}
          {runs.length === 0 ? <div style={{ ...small, opacity: 0.55 }}>No run records for this project yet.</div> : null}
        </div>
      </div>
    </div>
  );
}

export default function GenesisProjectsPanel({ onClose }: GenesisProjectsPanelProps) {
  const store = useMemo(() => ProjectStore.getInstance(), []);
  const agents = useMemo(() => AgentStore.getInstance(), []);
  const renders = useMemo(() => RenderStore.getInstance(), []);
  const sketches = useMemo(() => SketchStore.getInstance(), []);

  const [projects, setProjects] = useState<LeluProject[]>(() => store.list());
  /*
   * Which project the workspace is on.
   *
   * Navigation can ask for one by name (“open this project” from the dial),
   * and the request lives in the store rather than in a prop this panel has
   * no way to receive: the panel adopts it here and keeps it while the store
   * still holds that project.
   */
  /*
   * A workspace opens on its hub, not on one project.
   *
   * This used to adopt `store.list()[0]` — the most recently updated
   * project — so whichever project had been touched last owned the
   * screen, and the two seeded ones owned it on a fresh install. No
   * project is primary: selection happens when someone picks one or
   * navigation asks for one by name.
   */
  const [projectId, setProjectId] = useState<string | null>(() => store.focusedProject()?.id ?? null);
  const [newName, setNewName] = useState("");
  // M17.2-WP02: the Neural Map card inside Projects.
  const [neural, setNeural] = useState(false);
  const [newDesc, setNewDesc] = useState("");
  const [noteTitle, setNoteTitle] = useState("");
  const [noteText, setNoteText] = useState("");
  const [referenceUrl, setReferenceUrl] = useState("");
  const [memoryCount, setMemoryCount] = useState<number | null>(null);
  const [renderList, setRenderList] = useState<RenderOutput[]>(() => renders.list());
  const [sketchList, setSketchList] = useState<SketchDocument[]>(() => sketches.list());

  useEffect(() => {
    return store.subscribe((next) => {
      setProjects(next);
      setProjectId((current) => {
        /* An explicit navigation request outranks the selection on screen. */
        const focused = store.focusedProject()?.id;
        if (focused) return focused;
        return current && next.some((project) => project.id === current) ? current : null;
      });
    });
  }, [store]);

  useEffect(() => {
    return renders.subscribe((next) => setRenderList(next));
  }, [renders]);

  useEffect(() => {
    return sketches.subscribe((next) => setSketchList(next));
  }, [sketches]);

  useEffect(() => {
    void AIService.getInstance()
      .getMemories(500)
      .then((memories) => setMemoryCount(memories.length))
      .catch(() => setMemoryCount(null));
  }, []);

  const project = projects.find((item) => item.id === projectId) ?? null;

  /*
   * A creative project gets its standing direction the first time its
   * workspace is opened, so it can never be the empty project cognition
   * asks "what should I prioritize there?" about. Idempotent: it writes
   * only when objective and next action are both empty, never over a
   * direction already set.
   */
  useEffect(() => {
    if (!project) return;
    if (ensureDirection(project.id)) setProjects(store.list());
  }, [project, store]);

  /*
   * A project's lifecycle and its "add" actions are rings held from one
   * circular control each — the same interaction as the Spatial Bar — not
   * rows of chips that grow a new toolbar on every screen width.
   */
  const projectActions: RadialMenuItemSpec[] = project
    ? [
        ...(project.status !== "archived"
          ? [
              {
                id: "toggle-pause",
                label: project.status === "paused" ? "Resume" : "Pause",
                icon: project.status === "paused" ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />,
                onSelect: () => store.update(project.id, { status: project.status === "paused" ? "active" : "paused" }),
              },
            ]
          : []),
        {
          id: "toggle-archive",
          label: project.status === "archived" ? "Restore" : "Archive",
          icon: project.status === "archived" ? <ArchiveRestore size={18} aria-hidden /> : <Archive size={18} aria-hidden />,
          onSelect: () => store.update(project.id, { status: project.status === "archived" ? "active" : "archived" }),
        },
        {
          id: "delete",
          label: "Delete project",
          icon: <Trash2 size={18} aria-hidden />,
          tone: "danger" as const,
          onSelect: () => store.remove(project.id),
        },
      ]
    : [];

  const projectMenu: RadialMenuDefinition = {
    id: `project-actions-${project?.id ?? "none"}`,
    label: project?.name ?? "Project",
    items: projectActions,
  };

  const addMenu: RadialMenuDefinition = {
    id: `project-add-${project?.id ?? "none"}`,
    label: "Add to project",
    items: [
      { id: "file", label: "File", icon: <Upload size={18} aria-hidden />, onSelect: () => attachFile("file") },
      { id: "image", label: "Image", icon: <ImageIcon size={18} aria-hidden />, onSelect: () => attachFile("image") },
      { id: "memory", label: "Memory excerpt", icon: <StickyNote size={18} aria-hidden />, onSelect: attachMemoryExcerpt },
    ],
  };

  function createProject() {
    const name = newName.trim() || `Project ${projects.length + 1}`;
    const created = store.create({ name, description: newDesc.trim() });
    setNewName("");
    setNewDesc("");
    setProjectId(created.id);
  }

  function attachFile(kind: "file" | "image") {
    if (!project) {
      return;
    }
    const input = document.createElement("input");
    input.type = "file";
    input.accept = kind === "image" ? "image/*" : "*/*";
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        store.addItem(project.id, {
          kind,
          title: file.name,
          ref: String(reader.result),
        });
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  function attachMemoryExcerpt() {
    if (!project) {
      return;
    }
    void AIService.getInstance()
      .getMemories(200)
      .then((memories) => {
        const memory = memories[Math.floor(Math.random() * Math.min(memories.length, 12))];
        if (!memory) {
          return;
        }
        store.addItem(project.id, {
          kind: "memory",
          title: `Memory · ${memory.category}`,
          text: memory.response.slice(0, 240),
        });
      });
  }

  return (
    <GenesisWindowFrame
      eyebrow="LÉLU · Workspace"
      title="Projects · organize creative work"
      onClose={onClose}
      width="min(96vw, 1100px)"
      maxHeight="min(92svh, 900px)"
      elevation="focus"
    >
      <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 8 }}>
        <NeuralToggle host="projects" open={neural} onToggle={() => setNeural(!neural)} />
      </div>
      <NeuralEmbedSlot
        open={neural}
        host="projects"
        hostLabel="Projects"
        focus={projectId ? `record:project:${projectId}` : null}
        context={projects.slice(0, 8).map((p) => ({ id: `record:project:${p.id}`, label: p.name }))}
        hostActions={[{ id: "select-project", label: "Show here", when: (e) => e.type === "project" && projects.some((p) => p.id === e.sourceId), run: (e) => setProjectId(e.sourceId) }]}
        unindexed="a project's items (notes, files, renders) are counted on the project, not indexed one by one; conversations join a project through the chat's own project link"
        onClose={() => setNeural(false)}
        style={{ width: "100%", maxWidth: 560, maxHeight: 420, marginBottom: 10 }}
      />
      <div data-lelu-reflow="columns" style={{ display: "flex", gap: 14, minHeight: "min(70svh, 660px)", minWidth: 0 }}>
        {/* ---------------------------------------------- project list */}
        <div
          style={{
            width: 250,
            flexShrink: 0,
            display: "flex",
            flexDirection: "column",
            gap: 8,
            border: "1px solid rgba(255,255,255,0.1)",
            borderRadius: 14,
            padding: 12,
            background: "rgba(255,255,255,0.03)",
            /* Without minHeight the column is never shorter than its content,
               so `overflowY: auto` cannot engage and the whole window scrolls
               the project list away instead of the list scrolling itself. */
            minHeight: 0,
            overflowY: "auto",
            overscrollBehavior: "contain",
          }}
        >
          <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6 }}>
            Projects · {projects.length}
          </div>
          <input data-testid="project-name-input" value={newName} onChange={(event) => setNewName(event.target.value)} placeholder="Project name" style={fieldStyle} />
          <input data-testid="project-description-input" value={newDesc} onChange={(event) => setNewDesc(event.target.value)} placeholder="Description (optional)" style={fieldStyle} />
          <button type="button" data-testid="create-project" onClick={createProject} style={{ ...chipButton, background: "rgba(34, 211, 238, 0.16)" }}>
            ＋ Create project
          </button>
          {projects.map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid="project-list-item"
              data-project-id={item.id}
              data-project-name={item.name}
              onClick={() => setProjectId(item.id)}
              style={{
                textAlign: "left",
                borderRadius: 10,
                padding: "10px 11px",
                border: projectId === item.id ? "1px solid rgba(125, 211, 252, 0.45)" : "1px solid rgba(255,255,255,0.1)",
                background: projectId === item.id ? "rgba(34, 211, 238, 0.1)" : "rgba(255,255,255,0.02)",
                color: "white",
                cursor: "pointer",
                fontFamily: "inherit",
                opacity: item.status === "archived" ? 0.6 : 1,
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 600 }}>{item.name}</div>
              {item.objective ? (
                <div style={{ fontSize: 10.5, opacity: 0.65, marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {item.objective}
                </div>
              ) : null}
              <div style={{ fontSize: 10.5, opacity: 0.6, marginTop: 2 }}>
                {item.items.length} item(s) · {item.agentIds.length} agent(s) ·{" "}
                <span style={{ color: "#9be8ff" }}>{item.status}</span>
                {item.priority ? ` · ${item.priority}` : ""}
                {item.location ? ` · ${item.location}` : ""}
              </div>
            </button>
          ))}
        </div>

        {/* ---------------------------------------------- project detail */}
        {!project ? (
          <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6 }}>
              The hub · {projects.length} project(s), each independent
            </div>
            {projects.length === 0 ? (
              <div style={{ opacity: 0.6, fontSize: 12.5 }}>Create a project to start organizing work.</div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 10 }}>
                {projects.map((item) => {
                  const summary = brief(item);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setProjectId(item.id)}
                      style={{
                        textAlign: "left",
                        borderRadius: 12,
                        padding: "12px 13px",
                        border: "1px solid rgba(255,255,255,0.12)",
                        background: "rgba(255,255,255,0.03)",
                        color: "white",
                        cursor: "pointer",
                        fontFamily: "inherit",
                        opacity: item.status === "archived" ? 0.55 : 1,
                        display: "flex",
                        flexDirection: "column",
                        gap: 5,
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "baseline" }}>
                        <span style={{ fontSize: 13.5, fontWeight: 700 }}>{item.name}</span>
                        <span style={{ fontSize: 9.5, opacity: 0.55 }}>{item.status}</span>
                      </div>
                      {summary ? (
                        <span style={{ fontSize: 9.5, textTransform: "uppercase", letterSpacing: "0.1em", color: "#9be8ff" }}>
                          {summary.label}
                        </span>
                      ) : null}
                      <span style={{ fontSize: 11.5, opacity: 0.75, overflowWrap: "anywhere" }}>
                        {(item.objective || item.description || "No direction recorded yet.").slice(0, 150)}
                      </span>
                      {summary ? (
                        <span style={{ fontSize: 10.5, opacity: 0.6, marginTop: 2 }}>
                          Next · {summary.nextAction.title}
                        </span>
                      ) : null}
                      <span style={{ fontSize: 10, opacity: 0.5, marginTop: 2 }}>
                        {item.items.length} item(s) · {item.agentIds.length} agent(s)
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ) : (
          <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 12, overflowY: "auto", overscrollBehavior: "contain", paddingRight: 4 }}>
            <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: 1, minWidth: 200 }}>
                <input
                  value={project.name}
                  onChange={(event) => store.update(project.id, { name: event.target.value })}
                  style={{ ...fieldStyle, fontSize: 16, fontWeight: 700 }}
                />
                <input
                  value={project.description}
                  onChange={(event) => store.update(project.id, { description: event.target.value })}
                  placeholder="Project description"
                  style={{ ...fieldStyle, marginTop: 6 }}
                />
              </div>
              <CircularControl
                label={`${project.name} actions`}
                icon={<MoreHorizontal size={18} aria-hidden />}
                menu={projectMenu}
                size={44}
                testId="project-action-control"
              />
              {project.schedule && (
                <div style={{ fontSize: 10.5, opacity: 0.6, marginTop: 6 }}>
                  Schedule: {project.schedule.frequency}{project.schedule.nextRun ? ` · next: ${new Date(project.schedule.nextRun).toLocaleString()}` : ""}{project.schedule.lastRun ? ` · last: ${new Date(project.schedule.lastRun).toLocaleString()}` : ""}
                </div>
              )}
            </div>

            <ProjectDesignArea project={project} />

            {/* agents */}
            <div style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6, marginBottom: 8 }}>
                Assigned agents · {project.agentIds.length}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {agents.runnable().map((agent) => {
                  const assigned = project.agentIds.includes(agent.id);
                  return (
                    <button
                      key={agent.id}
                      type="button"
                      onClick={() => (assigned ? store.unassignAgent(project.id, agent.id) : store.assignAgent(project.id, agent.id))}
                      style={{
                        ...chipButton,
                        background: assigned ? "rgba(34, 211, 238, 0.16)" : "rgba(255,255,255,0.04)",
                        border: assigned ? "1px solid rgba(125, 211, 252, 0.45)" : "1px solid rgba(255,255,255,0.1)",
                      }}
                    >
                      {assigned ? "✓ " : ""}
                      {agent.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* creative direction — only for a project that has an atelier */}
            <AtelierSection project={project} onDecide={() => setProjects(store.list())} />

            {/* the design that came out of it — numbers, checks, corrections */}
            <DesignWorkshopSection project={project} onRun={() => setProjects(store.list())} />

            {/* H1.36 flagship products: own specification, own drawings, own conversation */}
            <FlagshipStudio project={project} onChanged={() => setProjects(store.list())} />

            {/* objective + tasks */}
            {(project.objective || project.actionableTasks?.length) ? (
              <div style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 12 }}>
                <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6, marginBottom: 8 }}>
                  Objective · {project.priority ?? ""} {project.location ? `· targets ${project.location}` : ""}
                </div>
                {project.objective ? (
                  <div style={{ fontSize: 12.5, opacity: 0.85, marginBottom: 8, overflowWrap: "anywhere" }}>{project.objective}</div>
                ) : null}
                {project.actionableTasks && project.actionableTasks.length > 0 ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
                    {project.actionableTasks.map((task, index) => (
                      <div key={`${task}-${index}`} style={{ display: "flex", gap: 8, fontSize: 11.5, opacity: 0.75, alignItems: "flex-start" }}>
                        <span style={{ color: "#9be8ff", flexShrink: 0 }}>▸</span>
                        <span>{task}</span>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* add items */}
            <div style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6, marginBottom: 8 }}>
                Add to project
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <CircularControl
                  label="Add to project — hold for sources"
                  icon={<Plus size={18} aria-hidden />}
                  menu={addMenu}
                  size={44}
                  tone="accent"
                  testId="project-add-control"
                />
                <span style={{ fontSize: 11, opacity: 0.62 }}>File, image or a memory excerpt</span>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                <input value={noteTitle} onChange={(event) => setNoteTitle(event.target.value)} placeholder="Note title" style={{ ...fieldStyle, width: 150 }} />
                <input value={noteText} onChange={(event) => setNoteText(event.target.value)} placeholder="Note text" style={{ ...fieldStyle, flex: 1, minWidth: 180 }} />
                <button
                  type="button"
                  onClick={() => {
                    if (noteTitle.trim() || noteText.trim()) {
                      store.addNote(project.id, noteTitle.trim() || "Note", noteText.trim());
                      setNoteTitle("");
                      setNoteText("");
                    }
                  }}
                  style={chipButton}
                >
                  ＋ Note
                </button>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                <input value={referenceUrl} onChange={(event) => setReferenceUrl(event.target.value)} placeholder="Reference link (URL)" style={{ ...fieldStyle, flex: 1, minWidth: 200 }} />
                <button
                  type="button"
                  onClick={() => {
                    if (referenceUrl.trim()) {
                      store.addItem(project.id, { kind: "reference", title: referenceUrl.trim(), ref: referenceUrl.trim() });
                      setReferenceUrl("");
                    }
                  }}
                  style={chipButton}
                >
                  ＋ Reference
                </button>
              </div>
              {renderList.length > 0 ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>Attach a render:</span>
                  <select
                    onChange={(event) => {
                      const render = renderList.find((item) => item.id === event.target.value);
                      if (render) {
                        store.addItem(project.id, { kind: "output", title: render.name, ref: render.output, assetIds: [render.id] });
                        renders.attachToProject(render, project.id);
                      }
                      event.target.value = "";
                    }}
                    style={{ ...fieldStyle, width: 240 }}
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Select render…
                    </option>
                    {renderList.map((render) => (
                      <option key={render.id} value={render.id}>
                        {render.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
              {sketchList.length > 0 ? (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8, alignItems: "center" }}>
                  <span style={{ fontSize: 11, opacity: 0.7 }}>Attach a sketch:</span>
                  <select
                    onChange={(event) => {
                      const sketch = sketchList.find((item) => item.id === event.target.value);
                      if (sketch) {
                        store.addItem(project.id, { kind: "sketch", title: sketch.name, assetIds: [sketch.id] });
                      }
                      event.target.value = "";
                    }}
                    style={{ ...fieldStyle, width: 240 }}
                    defaultValue=""
                  >
                    <option value="" disabled>
                      Select sketch…
                    </option>
                    {sketchList.map((sketch) => (
                      <option key={sketch.id} value={sketch.id}>
                        {sketch.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}
            </div>

            {/* items */}
            <div style={{ border: "1px solid rgba(255,255,255,0.1)", borderRadius: 14, padding: 12 }}>
              <div style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.14em", opacity: 0.6, marginBottom: 8 }}>
                Items · {project.items.length} {memoryCount !== null ? `· ${memoryCount} local memories available` : ""}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: "min(38svh, 340px)", overflowY: "auto" }}>
                {project.items.map((item) => (
                  <div
                    key={item.id}
                    style={{
                      display: "flex",
                      gap: 10,
                      alignItems: "flex-start",
                      border: "1px solid rgba(255,255,255,0.08)",
                      borderRadius: 10,
                      padding: "8px 10px",
                      background: "rgba(255,255,255,0.02)",
                      fontSize: 12,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 9.5,
                        borderRadius: 999,
                        padding: "3px 8px",
                        flexShrink: 0,
                        background:
                          item.kind === "render" || item.kind === "output"
                            ? "rgba(167,139,250,0.16)"
                            : item.kind === "note" || item.kind === "memory"
                              ? "rgba(34,211,238,0.14)"
                              : "rgba(255,255,255,0.08)",
                        textTransform: "uppercase",
                        letterSpacing: "0.08em",
                      }}
                    >
                      {PROJECT_ITEM_LABELS[item.kind]}
                    </span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, overflowWrap: "anywhere" }}>{item.title}</div>
                      {item.text ? <div style={{ opacity: 0.7, marginTop: 2, overflowWrap: "anywhere" }}>{item.text}</div> : null}
                      {item.kind === "image" && item.ref ? (
                        <img src={item.ref} alt={item.title} style={{ maxWidth: 160, maxHeight: 110, borderRadius: 8, marginTop: 6, objectFit: "cover" }} />
                      ) : null}
                      {item.kind === "render" && item.ref ? (
                        <img src={item.ref} alt={item.title} style={{ maxWidth: 160, maxHeight: 110, borderRadius: 8, marginTop: 6, objectFit: "cover" }} />
                      ) : null}
                      {item.kind === "reference" && item.ref ? (
                        <a href={item.ref} target="_blank" rel="noreferrer" style={{ color: "#9be8ff", fontSize: 11, display: "block", marginTop: 3, overflowWrap: "anywhere" }}>
                          {item.ref}
                        </a>
                      ) : null}
                    </div>
                    <button type="button" onClick={() => store.removeItem(project.id, item.id)} style={{ ...chipButton, fontSize: 10, padding: "3px 8px", color: "#fca5a5", flexShrink: 0 }}>
                      ✕
                    </button>
                  </div>
                ))}
                {project.items.length === 0 ? (
                  <div style={{ fontSize: 12, opacity: 0.55 }}>No items yet — add notes, files, references, sketches, renders or memories.</div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </div>
    </GenesisWindowFrame>
  );
}
