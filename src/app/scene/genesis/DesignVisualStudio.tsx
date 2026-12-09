/**
 * ==========================================================
 * LÉLU — DESIGN VISUAL STUDIO
 *
 * The gallery half of a workshop project. It shows real drawings, not
 * descriptions of drawings: each image is an SVG computed here from the
 * design record the workshop holds, and the numbers it was drawn from
 * sit next to it with their source.
 *
 * Three things can be on screen at once, and they are never confused:
 *   the live view      drawn now, for the colourway or configuration chosen;
 *   a recorded render  stored on the project when she rendered it, kept as it was;
 *   a revision         the same pass, redrawn with the change she proposed.
 *
 * The desktop layout is a large preview beside its specification; below
 * 720 px the two stack and the preview keeps a usable height.
 * ==========================================================
 */

import { useMemo, useState } from "react";
import type { DesignAttempt } from "../../../core/projects/workshop/WorkshopTypes";
import type { RecordedVisual } from "../../../core/projects/workshop/Workshop";
import { renderDesign, svgDataUrl, visualPlan, type DesignRender, type VisualRevision } from "../../../core/projects/workshop/Visual";

const label = { fontSize: 9.5, textTransform: "uppercase" as const, letterSpacing: "0.12em", opacity: 0.62 };
const small = { fontSize: 10.5, opacity: 0.8 };
const chip = (active: boolean): React.CSSProperties => ({
  border: active ? "1px solid rgba(196,181,253,0.7)" : "1px solid rgba(255,255,255,0.14)",
  background: active ? "rgba(167,139,250,0.24)" : "rgba(255,255,255,0.04)",
  color: "white",
  borderRadius: 999,
  padding: "4px 10px",
  fontSize: 10.5,
  cursor: "pointer",
  fontFamily: "inherit",
  whiteSpace: "nowrap" as const,
});

interface Props {
  design: DesignAttempt;
  earlier: DesignAttempt[];
  visuals: RecordedVisual[];
  revision: VisualRevision | null;
  visuallyComplete: boolean;
}

const css = `
.dvw-root { container-type: inline-size; }
.dvw-grid { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr); gap: 10px; margin-top: 10px; }
.dvw-preview { min-height: 300px; background: #0d0f16; border-radius: 10px; overflow: hidden; display: flex; align-items: center; justify-content: center; }
.dvw-preview img { width: 100%; height: auto; max-height: 460px; object-fit: contain; display: block; }
.dvw-strip { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 4px; }
.dvw-thumb { width: 54px; height: 70px; flex: 0 0 auto; border-radius: 6px; overflow: hidden; border: 1px solid rgba(255,255,255,0.14); background: #0d0f16; cursor: pointer; padding: 0; }
.dvw-thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
.dvw-compare { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.dvw-compare img { width: 100%; border-radius: 6px; background: #0d0f16; }
/* The panel is not the window: stack on the studio's own width, not the screen's. */
@container (max-width: 720px) {
  .dvw-grid { grid-template-columns: minmax(0, 1fr); }
  .dvw-preview img { max-height: 340px; }
}
@media (max-width: 720px) {
  .dvw-grid { grid-template-columns: minmax(0, 1fr); }
  .dvw-preview { min-height: 220px; }
  .dvw-preview img { max-height: 300px; }
}
`;

export default function DesignVisualStudio({ design, earlier, visuals, revision, visuallyComplete }: Props) {
  const [generation, setGeneration] = useState<string>("current");
  const [viewIndex, setViewIndex] = useState(0);
  const [variant, setVariant] = useState<string>(visualPlan(design).variants[0]?.id ?? "midnight");
  const [configuration, setConfiguration] = useState<string>("");
  const [storedId, setStoredId] = useState<string | null>(null);
  /* H1.35: compare any two recorded drawings, not only the first pair. */
  const [compareA, setCompareA] = useState<string | null>(null);
  const [compareB, setCompareB] = useState<string | null>(null);
  const compare = compareA !== null && compareB !== null;

  const active = generation === "current" ? design : earlier.find((entry) => `gen-${entry.version}-${entry.stage}` === generation) ?? design;
  const plan = visualPlan(active);
  const configurationId = configuration || plan.configurations[0]?.id || "";
  const spec = plan.views[Math.min(viewIndex, plan.views.length - 1)];

  const live = useMemo(
    () => renderDesign(active, { variant, configuration: configurationId }),
    [active, variant, configurationId],
  );
  const available = useMemo(() => new Set(live.map((entry) => `${entry.kind}-${entry.view}-${entry.viewLabel}`)), [live]);

  const recorded = visuals;
  const compareWith = (id: string | null) => recorded.find((entry) => entry.itemId === id) ?? null;
  const left = compareWith(compareA);
  const right = compareWith(compareB);
  const stored = storedId ? recorded.find((entry) => entry.itemId === storedId) ?? null : null;
  const current: DesignRender | undefined = live.find((entry) => entry.viewLabel === spec?.label) ?? live[0];
  const preview = stored ? { svg: stored.svg, label: `${stored.viewLabel} · recorded`, note: stored.note } : current ? { svg: current.svg, label: `${current.viewLabel} · ${current.kind}`, note: current.note } : null;
  const touched = recorded.filter((entry) => entry.revision);
  /* Compare like with like: the original of the same view, never a front against a detail. */
  const firstRecorded = recorded.find((entry) => !entry.revision && entry.viewLabel === touched[0]?.viewLabel) ?? recorded.find((entry) => !entry.revision) ?? recorded[0];

  if (plan.views.length === 0 || !preview) return null;

  return (
    <div className="dvw-root" data-testid="visual-studio" style={{ marginTop: 10, border: "1px solid rgba(125,211,252,0.3)", borderRadius: 12, padding: 10, background: "rgba(8,145,178,0.05)" }}>
      <style>{css}</style>

      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <div style={label}>Visual studio · {plan.views.length} views · {plan.variants.length} {design.domain === "fashion" ? "colourways" : "finishes"}</div>
        <div style={{ fontSize: 10, borderRadius: 999, padding: "3px 8px", border: "1px solid rgba(255,255,255,0.16)", background: visuallyComplete ? "rgba(74,222,128,0.16)" : "rgba(251,191,36,0.14)" }}>
          {visuallyComplete ? "visually complete" : recorded.length === 0 ? "not rendered yet" : "drawn · revision open"}
        </div>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
        {[{ id: "current", label: `Mk ${design.version} · ${design.stage} · current` }, ...earlier.map((entry) => ({ id: `gen-${entry.version}-${entry.stage}`, label: `Mk ${entry.version} · ${entry.stage} · earlier` }))].map((entry) => (
          <button
            key={entry.id}
            type="button"
            data-testid={`visual-generation-${entry.id}`}
            onClick={() => {
              setGeneration(entry.id);
              setViewIndex(0);
              setStoredId(null);
            }}
            style={chip(generation === entry.id)}
          >
            {entry.label}
          </button>
        ))}
      </div>

      <div className="dvw-grid">
        <div>
          <div className="dvw-preview" data-testid="visual-preview">
            <img src={svgDataUrl(preview.svg)} alt={`${active.title} — ${preview.label}`} />
          </div>
          <div style={{ ...small, marginTop: 5, opacity: 0.62 }}>
            {preview.label} · {preview.note}
          </div>

          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 8 }}>
            {plan.views.map((entry, index) => (
              <button
                key={`${entry.label}-${index}`}
                type="button"
                data-testid={`visual-view-${entry.label.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
                onClick={() => {
                  setViewIndex(index);
                  setStoredId(null);
                }}
                style={chip(index === viewIndex && !stored)}
              >
                {entry.label}
                {!available.has(`${entry.kind}-${entry.view}-${entry.label}`) ? " (n/a)" : ""}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
            {plan.variants.map((entry) => (
              <button
                key={entry.id}
                type="button"
                data-testid={`visual-variant-${entry.id}`}
                title={entry.detail}
                onClick={() => {
                  setVariant(entry.id);
                  setStoredId(null);
                }}
                style={{ ...chip(entry.id === variant), fontSize: 10 }}
              >
                {entry.label}
              </button>
            ))}
          </div>

          {plan.configurations.length > 1 ? (
            <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
              {plan.configurations.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  data-testid={`visual-config-${entry.id}`}
                  title={entry.detail}
                  onClick={() => {
                    setConfiguration(entry.id);
                    setStoredId(null);
                  }}
                  style={{ ...chip(entry.id === configurationId), fontSize: 10 }}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <div style={label}>Drawn from</div>
          <div style={{ display: "flex", flexDirection: "column", gap: 3, marginTop: 4 }}>
            {(current?.geometry ?? []).map((entry) => (
              <div key={entry.id} style={{ display: "flex", gap: 6, fontSize: 10.5, alignItems: "baseline" }}>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{entry.label}</span>
                <span style={{ fontVariantNumeric: "tabular-nums", color: "#9be8ff", whiteSpace: "nowrap" }}>{entry.value} {entry.unit}</span>
                <span style={{ fontSize: 8.5, opacity: 0.5, whiteSpace: "nowrap" }}>{entry.source.replace("quantity ", "")}</span>
              </div>
            ))}
          </div>
          <div style={{ ...small, marginTop: 4, opacity: 0.55 }}>
            Every image above is vector geometry computed from these values. A drawing is not a measurement or a photograph.
          </div>

          <div style={{ ...label, marginTop: 10 }}>Design on screen</div>
          <div style={{ fontSize: 12, fontWeight: 700, marginTop: 2 }}>{active.title}</div>
          <div style={{ ...small, marginTop: 2 }}>{active.premise}</div>
          <div style={{ ...small, marginTop: 3, opacity: 0.65 }}>
            {active.classification} · {active.checks.filter((check) => check.status === "pass").length}/{active.checks.length} checks ·{" "}
            {active.configurations.length} recorded configuration(s)
          </div>

          {revision ? (
            <div data-testid="visual-revision-proposal" style={{ marginTop: 9, border: "1px solid rgba(251,191,36,0.36)", borderRadius: 9, padding: "7px 9px", background: "rgba(251,191,36,0.06)" }}>
              <div style={{ fontSize: 11.5, fontWeight: 600 }}>{revision.title}</div>
              <div style={small}>{revision.observation}</div>
              <div style={{ ...small, marginTop: 3, opacity: 0.75 }}>{revision.evidence}</div>
              <div style={{ ...small, marginTop: 3, opacity: 0.75 }}>Change: {revision.change}</div>
              <div style={{ ...small, marginTop: 3, opacity: 0.6 }}>Cost: {revision.cost}</div>
            </div>
          ) : null}

          {recorded.length > 0 ? (
            <>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 10, gap: 6 }}>
                <div style={label}>Recorded drawings · {recorded.length}</div>
                <button
                  type="button"
                  data-testid="visual-compare"
                  onClick={() => {
                    if (compare) {
                      setCompareA(null);
                      setCompareB(null);
                      return;
                    }
                    setCompareA(firstRecorded?.itemId ?? recorded[0]?.itemId ?? null);
                    setCompareB((touched[0] ?? recorded[recorded.length - 1])?.itemId ?? null);
                  }}
                  style={{ ...chip(compare), fontSize: 9.5, padding: "3px 8px" }}
                >
                  {compare ? "hide compare" : "compare two versions"}
                </button>
              </div>
              <div className="dvw-strip" data-testid="visual-history" style={{ marginTop: 5 }}>
                {recorded.map((entry) => (
                  <button
                    key={entry.itemId}
                    type="button"
                    className="dvw-thumb"
                    title={`${entry.viewLabel} · ${entry.variantLabel}${entry.revision ? " · revised" : ""}`}
                    onClick={() => setStoredId(entry.itemId)}
                    style={{ borderColor: entry.itemId === storedId ? "rgba(196,181,253,0.8)" : undefined }}
                  >
                    <img src={svgDataUrl(entry.svg)} alt={`${entry.viewLabel} recorded`} />
                  </button>
                ))}
              </div>
              {compare && left && right ? (
                <>
                  <div style={{ display: "flex", gap: 4, marginTop: 6, flexWrap: "wrap" }}>
                    <select
                      data-testid="visual-compare-a"
                      aria-label="First drawing to compare"
                      value={compareA ?? ""}
                      onChange={(event) => setCompareA(event.target.value)}
                      style={{ flex: 1, minWidth: 0, fontSize: 9.5, background: "rgba(255,255,255,0.08)", color: "white", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 6, padding: "3px 4px" }}
                    >
                      {recorded.map((entry) => (
                        <option key={entry.itemId} value={entry.itemId}>
                          {entry.viewLabel} · {entry.variantLabel}{entry.revision ? ` · ${entry.revision}` : " · original"} · {entry.hash}
                        </option>
                      ))}
                    </select>
                    <select
                      data-testid="visual-compare-b"
                      aria-label="Second drawing to compare"
                      value={compareB ?? ""}
                      onChange={(event) => setCompareB(event.target.value)}
                      style={{ flex: 1, minWidth: 0, fontSize: 9.5, background: "rgba(255,255,255,0.08)", color: "white", border: "1px solid rgba(255,255,255,0.16)", borderRadius: 6, padding: "3px 4px" }}
                    >
                      {recorded.map((entry) => (
                        <option key={entry.itemId} value={entry.itemId}>
                          {entry.viewLabel} · {entry.variantLabel}{entry.revision ? ` · ${entry.revision}` : " · original"} · {entry.hash}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="dvw-compare" data-testid="visual-compare-pair" style={{ marginTop: 6 }}>
                    <div>
                      <img src={svgDataUrl(left.svg)} alt="first compared render" />
                      <div style={{ ...small, fontSize: 9 }}>
                        {left.revision ? "revised" : "original"} · {left.viewLabel} · {left.variantLabel}
                      </div>
                    </div>
                    <div>
                      <img src={svgDataUrl(right.svg)} alt="second compared render" />
                      <div style={{ ...small, fontSize: 9 }}>
                        {right.revision ? "revised" : "original"} · {right.viewLabel} · {right.variantLabel}
                      </div>
                    </div>
                  </div>
                </>
              ) : null}
            </>
          ) : (
            <div style={{ ...small, marginTop: 10, opacity: 0.6 }}>
              No drawing is recorded for this pass yet. Use the workshop step below to draw it.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
