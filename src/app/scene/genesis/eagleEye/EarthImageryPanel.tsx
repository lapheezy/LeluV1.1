/**
 * EAGLE EYE — WHAT AM I LOOKING AT?
 *
 * One card that keeps a picture and its evidence together: where the view
 * is, how much ground it covers, which satellite product is on the globe,
 * from when, and how far to trust it. Observed, reference and illustrative
 * content each carry their own word and colour, never colour alone.
 */
import { useState, type CSSProperties } from "react";

import type EarthCore from "../../../../core/earth/EarthCore";
import { DEFAULT_IMAGERY, explainEarth, IMAGERY, type EarthScale, type ImageryClass } from "../../../../core/earth/EarthImagery";
import type { EarthState } from "../../../../core/earth/EarthTypes";

export const SCALE_LABEL: Record<EarthScale, string> = {
  global: "Globe",
  continental: "Continent",
  country: "Country",
  city: "City",
  local: "Local",
};
/** EarthCore zoom that lands in the middle of each scale. */
const SCALE_ZOOM: Array<[EarthScale, number]> = [
  ["global", 0.5],
  ["continental", 1.9],
  ["country", 3.8],
  ["city", 5.6],
  ["local", 6.9],
];
const CLASS_LOOK: Record<ImageryClass, { word: string; color: string }> = {
  observed: { word: "OBSERVED", color: "#6ee7b7" },
  reference: { word: "REFERENCE", color: "#93c5fd" },
  illustrative: { word: "ILLUSTRATIVE", color: "#fcd34d" },
};

const button = (active: boolean): CSSProperties => ({
  flex: "1 1 auto",
  minHeight: 36,
  padding: "0 8px",
  borderRadius: 10,
  border: `1px solid ${active ? "rgba(125,211,252,0.75)" : "rgba(255,255,255,0.14)"}`,
  background: active ? "rgba(14,116,144,0.45)" : "rgba(255,255,255,0.04)",
  color: active ? "#f0f9ff" : "#cbd5e1",
  fontSize: 12,
  fontWeight: 600,
  fontFamily: "inherit",
  cursor: "pointer",
  whiteSpace: "nowrap",
  touchAction: "manipulation",
});

function Badge({ kind }: { kind: ImageryClass }) {
  const look = CLASS_LOOK[kind];
  return (
    <span style={{ flexShrink: 0, padding: "1px 6px", borderRadius: 5, border: `1px solid ${look.color}88`, color: look.color, fontSize: 10, fontWeight: 700, letterSpacing: "0.04em" }}>
      {look.word}
    </span>
  );
}

const degrees = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;

export default function EarthImageryPanel({ state, earth }: { state: EarthState; earth: EarthCore }) {
  const [open, setOpen] = useState(false);
  const view = state.view;
  const imagery = state.imagery ?? DEFAULT_IMAGERY;
  const top = imagery.shown[0] ?? IMAGERY.surface;
  const place = state.placeContext;
  const near = place && view && Math.abs(place.lat - view.focus.lat) < 2 && Math.abs(place.lon - view.focus.lon) < 2 ? place : null;

  const goTo = (zoom: number) => {
    const at = view?.focus ?? state.camera ?? { lat: 20, lon: 10 };
    void earth.execute({ op: "set_camera", lat: at.lat, lon: at.lon, zoom });
  };

  return (
    <section
      data-testid="earth-imagery"
      data-scale={view?.scale ?? ""}
      data-imagery={top.id}
      data-imagery-class={top.kind}
      aria-label="What the globe is showing"
      style={{
        boxSizing: "border-box",
        width: "100%",
                padding: 10,
        borderRadius: 14,
        border: "1px solid rgba(148,197,255,0.2)",
        background: "rgba(4,9,20,0.86)",
        color: "#e2e8f0",
        fontSize: 12,
        lineHeight: 1.4,
        textAlign: "left",
        pointerEvents: "auto",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontVariantNumeric: "tabular-nums" }}>
        <strong style={{ color: "#f8fafc", minWidth: 0 }}>
          {near ? `${near.name}${near.country ? `, ${near.country}` : ""}` : view ? `${degrees(view.focus.lat, "N", "S")}, ${degrees(view.focus.lon, "E", "W")}` : "Earth"}
        </strong>
        {view ? <span style={{ flexShrink: 0, color: "#cbd5e1" }}>{Math.round(view.spanKm).toLocaleString("en-US")} km across</span> : null}
      </div>
      <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
        <Badge kind={top.kind} />
        <span>{top.name}, {top.when}. Confidence {top.confidence}.</span>
      </div>
      {imagery.loading ? <div role="status" style={{ marginTop: 4, color: "#7dd3fc" }}>Loading a sharper picture of this place…</div> : null}
      {imagery.problem ? <div role="status" style={{ marginTop: 4, color: "#fcd34d" }}>{imagery.problem[0].toUpperCase() + imagery.problem.slice(1)}.</div> : null}

      {open ? (
        <div style={{ marginTop: 6, maxHeight: "24vh", overflowY: "auto", overscrollBehavior: "contain" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 36, cursor: "pointer" }}>
            <input type="checkbox" data-testid="earth-illustrative" checked={Boolean(state.illustrative)} onChange={(e) => void earth.execute({ op: "set_illustrative", enabled: e.target.checked })} />
            <span>Example air and sea routes</span>
            <Badge kind="illustrative" />
          </label>
          {explainEarth(state).split("\n").map((line) => (
            <p key={line} style={{ margin: "4px 0 0" }}>{line}</p>
          ))}
          <p style={{ margin: "8px 0 0", color: "#a9b8cc" }}>{[...new Set(imagery.shown.map((s) => s.attribution))].join(". ")}.</p>
        </div>
      ) : null}

      <div role="group" aria-label="Zoom level" style={{ display: "flex", gap: 4, marginTop: 8 }}>
        {SCALE_ZOOM.map(([scale, zoom]) => (
          <button key={scale} type="button" data-testid={`earth-scale-${scale}`} aria-pressed={view?.scale === scale} onClick={() => goTo(zoom)} style={{ ...button(view?.scale === scale), padding: "0 4px", fontSize: 11 }}>
            {SCALE_LABEL[scale]}
          </button>
        ))}
      </div>
      {/* Room for the host's "Eagle Eye" close button, bottom right. */}
      <div style={{ display: "flex", gap: 4, marginTop: 4, paddingRight: "var(--earth-close, 118px)" }}>
        <button type="button" data-testid="earth-reference" aria-pressed={imagery.mode === "reference"} onClick={() => void earth.execute({ op: "set_imagery", mode: "reference" })} style={button(imagery.mode === "reference")}>
          Map
        </button>
        <button type="button" data-testid="earth-observed" aria-pressed={imagery.mode === "observed"} onClick={() => void earth.execute({ op: "set_imagery", mode: "observed" })} style={button(imagery.mode === "observed")}>
          Latest pass
        </button>
        <button type="button" data-testid="earth-explain" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={button(open)}>
          {open ? "Less" : "Details"}
        </button>
      </div>
    </section>
  );
}
