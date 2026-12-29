/**
 * ==========================================================
 * LÉLU — PRODUCT DEVELOPMENT SURFACE (H1.37)
 *
 * The studio showed the specification and the conversation. This surface
 * shows the work behind them: what the reference actually gave her, the
 * reconstruction and its deviations, the directions she would take
 * instead, the engineering that makes them buildable, and the verdicts.
 *
 * It reads one object — `developmentPackage(spec)` — and renders it. It
 * computes nothing itself, so a number on screen is the number the engine
 * produced. Nothing here is positioned over anything else: the panels are
 * in normal flow, each scrolling inside its own box, and the layout is
 * driven by `auto-fit` grids so a phone window and a desktop window get
 * the same data arranged for the space they have.
 * ==========================================================
 */

import { useMemo, useState } from "react";
import type { LeluProject } from "../../../core/projects/ProjectStore";
import { flagshipSpec } from "../../../core/projects/flagship/Turn";
import { developmentPackage, type AcceptanceCategory, type RenderRecord } from "../../../core/projects/flagship/Development";
import type { CountRecord, Deviation, FacetCoverage, ReferenceInput } from "../../../core/projects/flagship/Reference";
import type { Direction } from "../../../core/projects/flagship/Directions";

const INK = "#efece5";
const MUTED = "rgba(236,233,226,0.6)";
const FAINT = "rgba(236,233,226,0.4)";
const LINE = "rgba(255,255,255,0.1)";
const MONO = "ui-monospace, SFMono-Regular, Menlo, monospace";

const label: React.CSSProperties = { fontSize: 9.5, textTransform: "uppercase", letterSpacing: "0.12em", opacity: 0.6, fontWeight: 600 };
const body: React.CSSProperties = { fontSize: 11.5, lineHeight: 1.5, color: INK, overflowWrap: "anywhere" };
const note: React.CSSProperties = { fontSize: 10.5, lineHeight: 1.45, color: MUTED, overflowWrap: "anywhere" };

const chipBase: React.CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 4,
  borderRadius: 999,
  padding: "2px 7px",
  fontSize: 9.5,
  fontFamily: MONO,
  letterSpacing: "0.04em",
  border: `1px solid ${LINE}`,
  whiteSpace: "nowrap",
};

function toneFor(value: string): { background: string; border: string; color: string } {
  const text = value.toLowerCase();
  if (text === "pass" || text === "recommended" || text === "covered" || text === "specified" || text === "measured" || text === "recognised" || text === "buildable" || text === "accepted") {
    return { background: "rgba(74,222,128,0.14)", border: "rgba(74,222,128,0.4)", color: "#b9f7cf" };
  }
  if (text === "partial pass" || text === "viable" || text === "partial" || text === "estimated" || text === "marginal" || text === "superseded") {
    return { background: "rgba(251,191,36,0.14)", border: "rgba(251,191,36,0.4)", color: "#ffe1a3" };
  }
  if (text === "fail" || text === "rejected" || text === "unverified" || text === "not-buildable" || text === "blocking" || text === "open") {
    return { background: "rgba(248,113,113,0.14)", border: "rgba(248,113,113,0.42)", color: "#ffc4c4" };
  }
  return { background: "rgba(255,255,255,0.06)", border: LINE, color: MUTED };
}

function Chip({ value, title }: { value: string; title?: string }) {
  const tone = toneFor(value);
  return (
    <span title={title} style={{ ...chipBase, background: tone.background, border: `1px solid ${tone.border}`, color: tone.color }}>
      {value}
    </span>
  );
}

function svgUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section style={{ marginTop: 12 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <h4 style={{ margin: 0, fontSize: 11.5, fontWeight: 650, color: INK }}>{title}</h4>
        {subtitle ? <span style={note}>{subtitle}</span> : null}
      </div>
      <div style={{ marginTop: 6 }}>{children}</div>
    </section>
  );
}

function ScrollTable({ children, minWidth }: { children: React.ReactNode; minWidth: number }) {
  return (
    <div style={{ overflowX: "auto", WebkitOverflowScrolling: "touch", border: `1px solid ${LINE}`, borderRadius: 10 }}>
      <table style={{ width: "100%", minWidth, borderCollapse: "collapse", fontFamily: "inherit" }}>{children}</table>
    </div>
  );
}

const th: React.CSSProperties = {
  textAlign: "left",
  fontSize: 9.5,
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: FAINT,
  fontWeight: 600,
  padding: "7px 9px",
  borderBottom: `1px solid ${LINE}`,
  whiteSpace: "nowrap",
};
const td: React.CSSProperties = { fontSize: 11, lineHeight: 1.4, color: INK, padding: "7px 9px", borderBottom: "1px solid rgba(255,255,255,0.06)", verticalAlign: "top" };
const tdNum: React.CSSProperties = { ...td, fontFamily: MONO, textAlign: "right", whiteSpace: "nowrap", color: "#cfeee4" };

/* --------------------------------- reference ------------------------------ */

function ReferenceTab({ pkg }: { pkg: ReturnType<typeof developmentPackage> }) {
  const reference = pkg.reference;
  return (
    <div>
      {reference.fidelityPossible ? null : (
        <div
          data-testid="flagship-dev-no-original"
          style={{
            marginTop: 8,
            border: "1px solid rgba(248,113,113,0.42)",
            background: "rgba(248,113,113,0.07)",
            borderRadius: 10,
            padding: "8px 10px",
          }}
        >
          <div style={{ fontSize: 11.5, fontWeight: 650, color: "#ffc9c9" }}>No original photograph is present</div>
          <div style={note}>{reference.note} No fidelity comparison against an original is claimed anywhere in this package.</div>
        </div>
      )}

      <Section title="Declared inputs" subtitle={`${reference.inputs.length} input(s) · ${reference.inputs.filter((input) => input.usableForFidelity).length} usable for a fidelity comparison`}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(240px, 100%), 1fr))", gap: 8 }}>
          {reference.inputs.map((input: ReferenceInput) => (
            <div key={input.id} style={{ border: `1px solid ${LINE}`, borderRadius: 10, padding: "8px 10px", background: "rgba(255,255,255,0.03)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 6, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: INK }}>{input.name}</span>
                <Chip value={input.kind} />
              </div>
              <div style={{ ...note, marginTop: 4 }}>{input.received}</div>
              <div style={{ ...note, opacity: 0.72, marginTop: 4 }}>{input.note}</div>
              {input.path ? (
                <div style={{ fontFamily: MONO, fontSize: 9.5, color: FAINT, marginTop: 4, overflowWrap: "anywhere" }}>{input.path}</div>
              ) : null}
            </div>
          ))}
        </div>
      </Section>

      <Section title="Facet coverage" subtitle={`${reference.coveredFacets} of ${reference.facets.length} facets have an observation`}>
        <ScrollTable minWidth={430}>
          <thead>
            <tr>
              <th style={th}>Facet</th>
              <th style={th}>Written</th>
              <th style={th}>Checkable</th>
              <th style={th}>Status</th>
            </tr>
          </thead>
          <tbody>
            {reference.facets.map((facet: FacetCoverage) => (
              <tr key={facet.facet}>
                <td style={td}>
                  {facet.label}
                  <div style={{ ...note, fontSize: 10, marginTop: 2 }}>{facet.note}</div>
                </td>
                <td style={tdNum}>{facet.written}</td>
                <td style={tdNum}>{facet.verified}</td>
                <td style={td}>
                  <Chip value={facet.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </ScrollTable>
      </Section>

      <Section title="Count ledger" subtitle="a count is specified only when an input states it">
        <ScrollTable minWidth={560}>
          <thead>
            <tr>
              <th style={th}>Component</th>
              <th style={th}>Count</th>
              <th style={th}>Basis</th>
              <th style={th}>Placement</th>
              <th style={th}>Confirmed by</th>
            </tr>
          </thead>
          <tbody>
            {reference.counts.map((count: CountRecord) => (
              <tr key={count.id}>
                <td style={td}>{count.name}</td>
                <td style={tdNum}>{count.count}</td>
                <td style={td}>
                  <Chip value={count.basis} />
                </td>
                <td style={{ ...td, color: MUTED }}>{count.placement}</td>
                <td style={{ ...td, color: MUTED }}>{count.confirms}</td>
              </tr>
            ))}
          </tbody>
        </ScrollTable>
      </Section>

      <Section title="What the reference does not settle" subtitle="each of these is answered by a decision, not by a measurement">
        <ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 4 }}>
          {reference.unresolved.map((line) => (
            <li key={line} style={note}>
              {line}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

/* ------------------------------- reconstruction --------------------------- */

function ReconstructionTab({ pkg }: { pkg: ReturnType<typeof developmentPackage> }) {
  const sheets = pkg.drawings.filter((drawing) => drawing.reconstruction);
  const deviations = pkg.comparison.deviations;
  return (
    <div>
      <Section title="Eight views, one parameter set" subtitle={`${sheets.length} sheets · ${pkg.comparison.against === "against-original" ? "compared against the original" : "compared against the written reading"}`}>
        <div
          data-testid="flagship-dev-filmstrip"
          style={{
            display: "flex",
            gap: 8,
            overflowX: "auto",
            WebkitOverflowScrolling: "touch",
            paddingBottom: 6,
            scrollSnapType: "x proximity",
          }}
        >
          {sheets.map((drawing) => (
            <figure
              key={drawing.devView}
              style={{
                margin: 0,
                flex: "0 0 auto",
                width: "min(210px, 72%)",
                scrollSnapAlign: "start",
                border: `1px solid ${LINE}`,
                borderRadius: 10,
                background: "#0b0e12",
                padding: 6,
              }}
            >
              <img
                src={svgUrl(drawing.svg)}
                alt={`${pkg.title} ${drawing.viewLabel}`}
                loading="lazy"
                style={{ display: "block", width: "100%", aspectRatio: "720 / 860", objectFit: "contain", borderRadius: 6, background: "#0b0e12" }}
              />
              <figcaption style={{ marginTop: 5 }}>
                <div style={{ ...label, opacity: 0.85 }}>{drawing.viewLabel}</div>
                <div style={{ ...note, fontSize: 9.5, marginTop: 2 }}>{drawing.note}</div>
                <div style={{ fontFamily: MONO, fontSize: 8.5, color: FAINT, marginTop: 2 }}>{drawing.hash}</div>
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Deviations from the reference" subtitle={`${pkg.comparison.resolved} settled · ${pkg.comparison.open} open · ${pkg.comparison.blocking} blocking`}>
        <div style={note}>{pkg.comparison.verdict}</div>
        <div style={{ marginTop: 6 }}>
          <ScrollTable minWidth={680}>
            <thead>
              <tr>
                <th style={th}>Trait</th>
                <th style={th}>Reference</th>
                <th style={th}>Reconstruction</th>
                <th style={th}>Severity</th>
                <th style={th}>Basis</th>
                <th style={th}>Settled</th>
              </tr>
            </thead>
            <tbody>
              {deviations.map((deviation: Deviation) => (
                <tr key={deviation.id}>
                  <td style={td}>
                    {deviation.trait}
                    <div style={{ ...note, fontSize: 10, marginTop: 2 }}>view · {deviation.view}</div>
                  </td>
                  <td style={{ ...td, color: MUTED }}>{deviation.reference}</td>
                  <td style={{ ...td, color: MUTED }}>
                    {deviation.reconstruction}
                    <div style={{ ...note, fontSize: 10, marginTop: 2 }}>Settled by: {deviation.check}</div>
                  </td>
                  <td style={td}>
                    <Chip value={deviation.severity} />
                  </td>
                  <td style={td}>
                    <Chip value={deviation.basis} />
                  </td>
                  <td style={td}>{deviation.resolved ? <Chip value="pass" /> : <Chip value="open" />}</td>
                </tr>
              ))}
            </tbody>
          </ScrollTable>
        </div>
      </Section>
    </div>
  );
}

/* --------------------------------- directions ----------------------------- */

function DirectionCard({ direction }: { direction: Direction }) {
  const evidence = direction.evidence;
  const delta = direction.delta;
  const sign = (value: number, unit: string) => `${value > 0 ? "+" : ""}${value} ${unit}`;
  return (
    <article
      data-testid={`flagship-dev-direction-${direction.id}`}
      style={{ border: `1px solid ${LINE}`, borderRadius: 12, padding: "9px 11px", background: direction.verdict === "rejected" ? "rgba(248,113,113,0.05)" : "rgba(255,255,255,0.03)" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <h5 style={{ margin: 0, fontSize: 12.5, fontWeight: 650, color: INK }}>{direction.name}</h5>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <Chip value={direction.verdict} />
          <span style={{ ...chipBase, color: MUTED }}>{direction.kind}</span>
        </div>
      </div>
      <div style={{ ...body, marginTop: 4 }}>{direction.thesis}</div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(150px, 100%), 1fr))", gap: 6, marginTop: 8 }}>
        {[
          { k: "Mass", v: `${evidence.massG} g`, d: sign(delta.massG, "g") },
          { k: "Runtime", v: `${evidence.runtimeH} h`, d: sign(delta.runtimeH, "h") },
          { k: "Parts", v: `${evidence.parts}`, d: sign(delta.parts, "") },
          { k: "Parts cost", v: `${evidence.costAud} AUD`, d: sign(delta.costAud, "AUD") },
          { k: "Checks", v: `${evidence.checksPass}/${evidence.checksTotal}`, d: evidence.blockingFailures.length ? `${evidence.blockingFailures.length} blocking` : "none blocking" },
        ].map((cell) => (
          <div key={cell.k} style={{ border: "1px solid rgba(255,255,255,0.07)", borderRadius: 8, padding: "5px 7px" }}>
            <div style={{ ...label, opacity: 0.55 }}>{cell.k}</div>
            <div style={{ fontFamily: MONO, fontSize: 11.5, color: INK, marginTop: 1 }}>{cell.v}</div>
            <div style={{ fontFamily: MONO, fontSize: 9, color: FAINT }}>{cell.d}</div>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(220px, 100%), 1fr))", gap: 8, marginTop: 8 }}>
        <div>
          <div style={label}>What changes</div>
          <ul style={{ margin: "3px 0 0", paddingLeft: 15, display: "grid", gap: 2 }}>
            {direction.changes.map((line) => (
              <li key={line} style={{ ...note, fontSize: 10.5 }}>
                {line}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div style={label}>What it achieves</div>
          <ul style={{ margin: "3px 0 0", paddingLeft: 15, display: "grid", gap: 2 }}>
            {direction.accomplishes.map((line) => (
              <li key={line} style={{ ...note, fontSize: 10.5 }}>
                {line}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div style={label}>What it costs</div>
          <ul style={{ margin: "3px 0 0", paddingLeft: 15, display: "grid", gap: 2 }}>
            {direction.tradeoffs.map((line) => (
              <li key={line} style={{ ...note, fontSize: 10.5 }}>
                {line}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div style={{ ...note, marginTop: 8, color: FAINT }}>
        <strong style={{ color: MUTED }}>Why this verdict:</strong> {direction.reason}
        {direction.checks.length > 0 ? ` Own checks: ${direction.checks.map((check) => `${check.status === "pass" ? "✓" : "✗"} ${check.detail}`).join(" ")}` : ""}
      </div>
      <div style={{ fontFamily: MONO, fontSize: 9, color: FAINT, marginTop: 4 }}>
        numbers computed by the engine from {direction.specHash} · resolved deviations: {direction.resolves.length ? direction.resolves.join(", ") : "none"}
      </div>
    </article>
  );
}

function DirectionsTab({ pkg }: { pkg: ReturnType<typeof developmentPackage> }) {
  const order = { recommended: 0, viable: 1, rejected: 2 } as const;
  const directions = [...pkg.directions].sort((a, b) => order[a.verdict] - order[b.verdict] || a.delta.massG - b.delta.massG);
  return (
    <div style={{ display: "grid", gap: 8, marginTop: 8 }}>
      <div style={note}>
        {directions.length} directions, {directions.filter((direction) => direction.verdict === "recommended").length} recommended. Each changes architecture, not colour, and pays for the change in grams, watt-hours, parts and estimated cost.
      </div>
      {directions.map((direction) => (
        <DirectionCard key={direction.id} direction={direction} />
      ))}
    </div>
  );
}

/* -------------------------------- engineering ----------------------------- */

function EngineeringTab({ pkg }: { pkg: ReturnType<typeof developmentPackage> }) {
  const engineering = pkg.engineering;
  return (
    <div
      data-testid="flagship-dev-engineering"
      style={{ maxHeight: "min(70svh, 620px)", overflowY: "auto", WebkitOverflowScrolling: "touch", paddingRight: 4, marginTop: 8 }}
    >
      <Section title="Bill of materials" subtitle={`${engineering.bom.length} lines · ${engineering.bomCostAud} AUD estimated parts cost · no supplier has quoted`}>
        <ScrollTable minWidth={760}>
          <thead>
            <tr>
              <th style={th}>Ref</th>
              <th style={th}>Part</th>
              <th style={th}>Qty</th>
              <th style={th}>Material</th>
              <th style={th}>Process</th>
              <th style={th}>Unit mass</th>
              <th style={th}>Unit cost</th>
            </tr>
          </thead>
          <tbody>
            {engineering.bom.map((line) => (
              <tr key={line.ref}>
                <td style={{ ...td, fontFamily: MONO, whiteSpace: "nowrap" }}>{line.ref}</td>
                <td style={td}>
                  {line.name}
                  <div style={{ ...note, fontSize: 10, marginTop: 1 }}>{line.note}</div>
                </td>
                <td style={tdNum}>{line.qty}</td>
                <td style={{ ...td, color: MUTED }}>{line.material}</td>
                <td style={{ ...td, color: MUTED }}>{line.process}</td>
                <td style={tdNum}>
                  {line.unitMassG} g<div style={{ fontFamily: MONO, fontSize: 9, color: FAINT }}>{line.massBasis}</div>
                </td>
                <td style={tdNum}>
                  {line.unitCostAud} AUD<div style={{ fontFamily: MONO, fontSize: 9, color: FAINT }}>{line.costBasis}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </ScrollTable>
      </Section>

      <Section title="Mass roll-up" subtitle={`${engineering.mass.sumG} g of parts against ${engineering.mass.specTotalG} g in the specification`}>
        <div style={{ ...note, color: engineering.mass.reconciled ? "rgba(74,222,128,0.85)" : "rgba(251,191,36,0.9)" }}>{engineering.mass.note}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(210px, 100%), 1fr))", gap: 6, marginTop: 6 }}>
          {engineering.mass.lines.map((line) => (
            <div key={line.ref} style={{ display: "flex", justifyContent: "space-between", gap: 8, borderBottom: "1px solid rgba(255,255,255,0.06)", padding: "3px 0" }}>
              <span style={{ ...note, fontSize: 10.5 }}>
                {line.ref} · {line.name}
                <span style={{ fontFamily: MONO, fontSize: 9, color: FAINT }}> ×{line.qty}</span>
              </span>
              <span style={{ fontFamily: MONO, fontSize: 10.5, color: INK, whiteSpace: "nowrap" }}>{line.totalG} g</span>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Exploded assembly" subtitle={`${engineering.exploded.length} stages · ${engineering.exploded.reduce((sum, stage) => sum + stage.timeMin, 0)} min`}>
        <div style={{ display: "grid", gap: 6 }}>
          {engineering.exploded.map((stage) => (
            <div key={stage.id} style={{ border: `1px solid ${LINE}`, borderRadius: 9, padding: "7px 9px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: INK }}>
                  {stage.order}. {stage.name}
                </span>
                <span style={{ ...chipBase, color: MUTED }}>
                  {stage.parts.join(" · ")} · {stage.timeMin} min
                </span>
              </div>
              <div style={{ ...note, marginTop: 3 }}>{stage.operation}</div>
              <div style={{ ...note, fontSize: 10, color: FAINT, marginTop: 2 }}>
                Tooling: {stage.tooling} · Risk: {stage.risk}
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Cross-section" subtitle={engineering.section.cut}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginBottom: 6 }}>
          <Chip value={engineering.section.fits ? "pass" : "fail"} />
          <span style={note}>
            stack {engineering.section.stackMm} mm against {engineering.section.availableMm} mm available ({engineering.section.slackMm} mm slack)
          </span>
        </div>
        <div style={{ display: "grid", gap: 4 }}>
          {engineering.section.layers.map((layer) => (
            <div key={`${layer.name}-${layer.part}`} style={{ display: "grid", gridTemplateColumns: "minmax(0,1.4fr) minmax(0,1fr) auto", gap: 8, alignItems: "center", borderBottom: "1px solid rgba(255,255,255,0.06)", padding: "3px 0" }}>
              <span style={{ ...note, fontSize: 10.5 }}>
                {layer.name} <span style={{ fontFamily: MONO, fontSize: 9, color: FAINT }}>{layer.part}</span>
              </span>
              <span style={{ ...note, fontSize: 10, color: FAINT }}>{layer.material}</span>
              <span style={{ fontFamily: MONO, fontSize: 10.5, color: INK, whiteSpace: "nowrap" }}>
                {layer.thicknessMm} mm ± {layer.toleranceMm}
              </span>
            </div>
          ))}
        </div>
        <div style={{ ...note, marginTop: 6 }}>{engineering.section.note}</div>
      </Section>

      <Section title="Component placement" subtitle={engineering.placement.plane}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <Chip value={engineering.placement.fits ? "pass" : "fail"} />
          <span style={note}>
            required {engineering.placement.requiredClearanceMm} mm · measured {engineering.placement.measuredClearanceMm} mm · {engineering.placement.items.length} items
          </span>
        </div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 6 }}>
          {engineering.placement.items.map((item) => (
            <span key={item.id} style={{ ...chipBase, color: MUTED }}>
              {item.name} · {item.xMm},{item.yMm} · Ø{item.diaMm}
            </span>
          ))}
        </div>
        <div style={{ ...note, marginTop: 6 }}>{engineering.placement.note}</div>
      </Section>

      <Section title="Electrical architecture" subtitle={`${engineering.electrical.totalLoadMw} mW across ${engineering.electrical.rails.length} rails · ${engineering.electrical.batteryMwh} mWh · ${engineering.electrical.runtimeH} h`}>
        <ScrollTable minWidth={560}>
          <thead>
            <tr>
              <th style={th}>Rail</th>
              <th style={th}>Voltage</th>
              <th style={th}>Consumers</th>
              <th style={th}>Load</th>
              <th style={th}>Current</th>
            </tr>
          </thead>
          <tbody>
            {engineering.electrical.rails.map((rail) => (
              <tr key={rail.rail}>
                <td style={td}>{rail.rail}</td>
                <td style={{ ...td, fontFamily: MONO }}>{rail.voltage}</td>
                <td style={{ ...td, color: MUTED }}>{rail.consumers.join(", ")}</td>
                <td style={tdNum}>{rail.loadMw} mW</td>
                <td style={tdNum}>{rail.currentMa} mA</td>
              </tr>
            ))}
          </tbody>
        </ScrollTable>
        <div style={{ ...note, marginTop: 6 }}>{engineering.electrical.note}</div>
        <div style={{ ...note, marginTop: 4 }}>Bus: {engineering.electrical.bus}</div>
        <div style={{ ...note, marginTop: 4 }}>Protection: {engineering.electrical.protection.join(" · ")}</div>
      </Section>

      <Section title="Material specifications">
        <ScrollTable minWidth={620}>
          <thead>
            <tr>
              <th style={th}>Part</th>
              <th style={th}>Grade</th>
              <th style={th}>Finish</th>
              <th style={th}>Process</th>
              <th style={th}>Tolerance</th>
            </tr>
          </thead>
          <tbody>
            {engineering.materials.map((material) => (
              <tr key={material.part}>
                <td style={{ ...td, fontFamily: MONO, whiteSpace: "nowrap" }}>{material.part}</td>
                <td style={td}>{material.grade}</td>
                <td style={{ ...td, color: MUTED }}>{material.finish}</td>
                <td style={{ ...td, color: MUTED }}>{material.process}</td>
                <td style={{ ...td, color: MUTED }}>{material.tolerance}</td>
              </tr>
            ))}
          </tbody>
        </ScrollTable>
      </Section>

      <Section title="Risk register" subtitle={`${engineering.risks.filter((risk) => risk.status === "open").length} open · ${engineering.risks.filter((risk) => risk.status === "test-required").length} need a test`}>
        <div style={{ display: "grid", gap: 5 }}>
          {engineering.risks.map((risk) => (
            <div key={risk.id} style={{ border: `1px solid ${risk.severity >= 4 ? "rgba(248,113,113,0.32)" : LINE}`, borderRadius: 9, padding: "6px 9px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <span style={{ fontSize: 11.5, fontWeight: 600, color: INK }}>{risk.hazard}</span>
                <span style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                  <Chip value={risk.status} />
                  <span style={{ ...chipBase, color: MUTED }}>
                    {risk.severity}×{risk.likelihood} = {risk.score}
                  </span>
                </span>
              </div>
              <div style={{ ...note, marginTop: 3 }}>
                {risk.cause} <span style={{ color: FAINT }}>Mitigation: {risk.mitigation}</span>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Feasibility">
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
          <Chip value={engineering.feasibility.verdict} />
          <span style={note}>{engineering.feasibility.note}</span>
        </div>
        {engineering.feasibility.blockers.length > 0 ? (
          <ul style={{ margin: "6px 0 0", paddingLeft: 16 }}>
            {engineering.feasibility.blockers.map((blocker) => (
              <li key={blocker} style={{ ...note, color: "#ffc4c4" }}>
                {blocker}
              </li>
            ))}
          </ul>
        ) : null}
        <div style={{ ...label, marginTop: 8 }}>Enablers</div>
        <ul style={{ margin: "3px 0 0", paddingLeft: 16 }}>
          {engineering.feasibility.enablers.map((enabler) => (
            <li key={enabler} style={note}>
              {enabler}
            </li>
          ))}
        </ul>
        <div style={{ ...label, marginTop: 8 }}>What this package does not establish</div>
        <ul style={{ margin: "3px 0 0", paddingLeft: 16 }}>
          {engineering.gaps.map((gap) => (
            <li key={gap} style={note}>
              {gap}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

/* --------------------------------- evidence ------------------------------- */

function VerdictCard({ category }: { category: AcceptanceCategory }) {
  return (
    <div
      data-testid={`flagship-dev-acceptance-${category.id}`}
      style={{ border: `1px solid ${LINE}`, borderRadius: 10, padding: "8px 10px", background: "rgba(255,255,255,0.03)" }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <span style={{ fontSize: 11.5, fontWeight: 600, color: INK }}>{category.label}</span>
        <Chip value={category.status} />
      </div>
      <div style={{ ...note, marginTop: 4 }}>{category.reason}</div>
      <ul style={{ margin: "5px 0 0", paddingLeft: 15, display: "grid", gap: 2 }}>
        {category.evidence.map((line, index) => (
          <li key={`${category.id}-${index}`} style={{ ...note, fontSize: 10, fontFamily: MONO, color: FAINT }}>
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

function RenderRow({ record }: { record: RenderRecord }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1.2fr) minmax(0,1fr) auto", gap: 8, alignItems: "baseline", borderBottom: "1px solid rgba(255,255,255,0.06)", padding: "5px 0" }}>
      <span style={{ ...note, fontSize: 10.5 }}>
        <span style={{ fontFamily: MONO, color: INK }}>{record.file}</span> · {record.deliverable}
      </span>
      <span style={{ ...note, fontSize: 10, color: FAINT }}>
        {record.source} · {record.controlling}
        <div style={{ fontSize: 9.5 }}>{record.note}</div>
      </span>
      <Chip value={record.verdict} />
    </div>
  );
}

function EvidenceTab({ pkg }: { pkg: ReturnType<typeof developmentPackage> }) {
  return (
    <div>
      <Section title="Generated images and their verdicts" subtitle={pkg.renders.length === 0 ? "no render record is compiled yet" : `${pkg.renders.length} file(s)`}>
        {pkg.renders.length === 0 ? (
          <div style={note}>The render trail is recorded in docs/missions/h1-37/renders/provenance.json. Nothing is shown here until that record is compiled into the studio.</div>
        ) : (
          <div style={{ display: "grid", gap: 2 }}>
            {pkg.renders.map((record) => (
              <RenderRow key={record.file} record={record} />
            ))}
          </div>
        )}
      </Section>

      <Section title="Acceptance" subtitle={`${pkg.tally.pass} PASS · ${pkg.tally.partial} PARTIAL PASS · ${pkg.tally.fail} FAIL`}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(260px, 100%), 1fr))", gap: 8 }}>
          {pkg.acceptance.map((category) => (
            <VerdictCard key={category.id} category={category} />
          ))}
        </div>
      </Section>

      <Section title="In one read">
        <ul style={{ margin: 0, paddingLeft: 16, display: "grid", gap: 3 }}>
          {pkg.summary.map((line) => (
            <li key={line} style={note}>
              {line}
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}

/* ---------------------------------- surface ------------------------------- */

type TabId = "reference" | "reconstruction" | "directions" | "engineering" | "evidence";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "reference", label: "Reference" },
  { id: "reconstruction", label: "Reconstruction" },
  { id: "directions", label: "Directions" },
  { id: "engineering", label: "Engineering" },
  { id: "evidence", label: "Evidence" },
];

export default function FlagshipDevelopment({ project }: { project: LeluProject }) {
  const [tab, setTab] = useState<TabId>("reference");
  const spec = flagshipSpec(project);
  const pkg = useMemo(() => (spec ? developmentPackage(spec) : null), [spec?.hash, spec?.version, spec?.id]);

  if (!spec || !pkg) return null;

  return (
    <section
      data-testid="flagship-dev"
      style={{
        marginTop: 10,
        border: "1px solid rgba(196,181,253,0.32)",
        borderRadius: 14,
        padding: 12,
        background: "rgba(76,29,149,0.08)",
        textAlign: "left",
        minWidth: 0,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "baseline" }}>
        <div>
          <div style={label}>Development · reference, reconstruction, directions, engineering</div>
          <div style={{ ...note, marginTop: 2 }}>
            {pkg.reference.verifiedObservations} of {pkg.reference.observations.length} observations rest on a stated input · {pkg.drawings.length} sheets · {pkg.directions.length} directions
          </div>
        </div>
        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
          <span style={{ ...chipBase, background: "rgba(74,222,128,0.14)", border: "1px solid rgba(74,222,128,0.4)", color: "#b9f7cf" }}>{pkg.tally.pass} pass</span>
          <span style={{ ...chipBase, background: "rgba(251,191,36,0.14)", border: "1px solid rgba(251,191,36,0.4)", color: "#ffe1a3" }}>{pkg.tally.partial} partial</span>
          <span style={{ ...chipBase, background: "rgba(248,113,113,0.14)", border: "1px solid rgba(248,113,113,0.42)", color: "#ffc4c4" }}>{pkg.tally.fail} fail</span>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Product development sections"
        style={{ display: "flex", gap: 5, flexWrap: "wrap", marginTop: 9 }}
      >
        {TABS.map((entry) => {
          const active = entry.id === tab;
          return (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={`flagship-dev-tab-${entry.id}`}
              onClick={() => setTab(entry.id)}
              style={{
                border: active ? "1px solid rgba(196,181,253,0.75)" : `1px solid ${LINE}`,
                background: active ? "rgba(167,139,250,0.24)" : "rgba(255,255,255,0.04)",
                color: INK,
                borderRadius: 999,
                padding: "5px 11px",
                fontSize: 10.5,
                fontFamily: "inherit",
                cursor: "pointer",
                whiteSpace: "nowrap",
                minHeight: 28,
              }}
            >
              {entry.label}
            </button>
          );
        })}
      </div>

      <div style={{ marginTop: 4, minWidth: 0 }}>
        {tab === "reference" ? <ReferenceTab pkg={pkg} /> : null}
        {tab === "reconstruction" ? <ReconstructionTab pkg={pkg} /> : null}
        {tab === "directions" ? <DirectionsTab pkg={pkg} /> : null}
        {tab === "engineering" ? <EngineeringTab pkg={pkg} /> : null}
        {tab === "evidence" ? <EvidenceTab pkg={pkg} /> : null}
      </div>
    </section>
  );
}
