/**
 * H1.36 — PRESENTATION BOARDS.
 *
 * The board is composed from the specification file, not typed by hand:
 * every number on it is read from docs/missions/h1-36/evidence/<id>/spec.json,
 * and every photograph is a file on disk with its brief in briefs.json.
 * The HTML is then rendered by the browser and captured as a PNG.
 *
 * Run: node scripts/h1-36/board.mjs
 */

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = "docs/missions/h1-36";
const briefs = JSON.parse(readFileSync(join(ROOT, "renders/briefs.json"), "utf8"));

const PROJECTS = [
  {
    id: "eeg-pendant",
    name: "LÉLU EEG Sensor Pendant",
    kicker: "Flagship 01 · neural jewellery",
    images: [
      ["p-hero.jpg", "Hero", "wide"],
      ["p-turnaround-v2.jpg", "Turnaround", "wide"],
      ["p-worn.jpg", "Worn", ""],
      ["p-macro.jpg", "Dry contact macro", ""],
      ["p-exploded.jpg", "Exploded assembly", ""],
      ["p-electronics.jpg", "Electronics", ""],
      ["p-bail.jpg", "Bail and chain", ""],
      ["p-side-v2.jpg", "Side (rejected)", ""],
    ],
    quantities: ["q-teardrop", "q-mass", "q-runtime", "q-sensor-span", "q-contact-area", "q-cavity", "q-packed", "q-chain"],
    notes: [
      "Front and three-quarter are the design's face: copper teardrop, black display, blue three-bar mark.",
      "Six gold pads are specified; the generated rear view shows five. The drawing, not the photograph, carries the count.",
      "The side and rear photographs disagree with the hero on component placement. They are kept as rejected attempts, not as evidence of consistency.",
    ],
  },
  {
    id: "slime-vest",
    name: "LÉLU Slime Vest",
    kicker: "Flagship 02 · bio-responsive wear",
    images: [
      ["v-hero.jpg", "Hero on body", "wide"],
      ["v-turnaround-v2.jpg", "Turnaround", "wide"],
      ["v-material.jpg", "Gel material", ""],
      ["v-core.jpg", "Core dock", ""],
      ["v-node.jpg", "Sensor node", ""],
      ["v-closure.jpg", "Side closure", ""],
      ["v-exploded.jpg", "Layer breakdown", ""],
      ["v-flow.jpg", "Slime-flow geometry", ""],
      ["v-states.jpg", "Six states", "wide"],
    ],
    quantities: ["q-vest-area", "q-open-area", "q-total-mass", "q-gel-mass", "q-runtime", "q-core-node"],
    notes: [
      "Sensing and emotional-state interpretation are proposed capabilities, not validated medical functions.",
      "The six state images show a lighting proposal, not a measured emotional state.",
      "The turnaround keeps one garment across four views; earlier separate views did not.",
    ],
  },
];

const css = `
* { box-sizing: border-box; }
body { margin: 0; background: #08090b; color: #ece9e2; font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif; }
.board { width: 1400px; padding: 56px 56px 44px; }
.head { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 1px solid rgba(236,233,226,0.18); padding-bottom: 22px; }
.kicker { font-size: 12px; letter-spacing: 0.28em; text-transform: uppercase; color: #8fd9c6; }
h1 { font-size: 46px; margin: 10px 0 4px; letter-spacing: -0.02em; font-weight: 650; }
.sub { font-size: 14px; color: rgba(236,233,226,0.6); max-width: 780px; line-height: 1.5; }
.meta { text-align: right; font-family: ui-monospace, monospace; font-size: 11px; color: rgba(236,233,226,0.5); line-height: 1.7; }
.grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 12px; margin-top: 22px; }
figure { margin: 0; position: relative; border-radius: 10px; overflow: hidden; background: #111317; border: 1px solid rgba(236,233,226,0.1); }
figure img { width: 100%; height: 100%; object-fit: cover; display: block; }
figure.wide { grid-column: span 12; }
figure.half { grid-column: span 6; }
figure.third { grid-column: span 4; }
figure .cap { position: absolute; left: 10px; bottom: 8px; font-size: 10.5px; letter-spacing: 0.16em; text-transform: uppercase; color: rgba(255,255,255,0.85); background: rgba(0,0,0,0.45); padding: 3px 7px; border-radius: 999px; }
.two { display: grid; grid-template-columns: 1.15fr 1fr; gap: 26px; margin-top: 26px; }
h2 { font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; color: rgba(236,233,226,0.55); margin: 0 0 10px; font-weight: 600; }
table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
td { padding: 7px 0; border-bottom: 1px solid rgba(236,233,226,0.09); vertical-align: top; }
td.num { font-family: ui-monospace, monospace; text-align: right; white-space: nowrap; color: #cfeee4; }
td.formula { color: rgba(236,233,226,0.5); font-size: 11px; font-family: ui-monospace, monospace; }
ul { margin: 0; padding-left: 16px; font-size: 12.5px; line-height: 1.6; color: rgba(236,233,226,0.82); }
li { margin-bottom: 7px; }
.checks { display: flex; flex-direction: column; gap: 6px; font-size: 12px; }
.check { display: flex; gap: 8px; align-items: baseline; padding: 7px 9px; border-radius: 8px; background: rgba(255,255,255,0.03); border: 1px solid rgba(236,233,226,0.09); }
.check.fail { border-color: rgba(248,113,113,0.4); background: rgba(248,113,113,0.07); }
.mark { width: 14px; text-align: center; }
.sig { margin-top: 28px; border-top: 1px solid rgba(236,233,226,0.16); padding-top: 14px; font-family: ui-monospace, monospace; font-size: 10.5px; color: rgba(236,233,226,0.45); line-height: 1.7; }
`;

const out = [];

for (const project of PROJECTS) {
  const record = JSON.parse(readFileSync(join(ROOT, "evidence", project.id, "spec.json"), "utf8"));
  const spec = record.spec;
  /* The accepted version the conversation reached in the app, when it exists. */
  let later = null;
  try {
    const finalRecord = JSON.parse(readFileSync(join(ROOT, "evidence", project.id, "final-spec.json"), "utf8"));
    const finalSpec = finalRecord.spec;
    const changed = Object.keys(finalSpec.params)
      .filter((key) => finalSpec.params[key] !== spec.params[key])
      .map((key) => `${key} ${spec.params[key]} → ${finalSpec.params[key]}`);
    later = { version: finalSpec.version, hash: finalSpec.hash, accepted: finalSpec.checks.every((check) => check.status === "pass"), changed, failures: finalSpec.checks.filter((check) => check.status === "fail").map((check) => check.id) };
  } catch {
    later = null;
  }
  const answers = record.modelAnswer ?? {};
  const imageDir = project.id === "eeg-pendant" ? "pendant" : "vest";
  const figures = project.images
    .map(([file, caption, size]) => {
      const kind = size === "wide" ? "wide" : "third";
      return `<figure class="${kind}"><img src="${imageDir}/${file}" alt="${caption}"><span class="cap">${caption}</span></figure>`;
    })
    .join("");
  const rows = project.quantities
    .map((id) => {
      const quantity = spec.quantities.find((entry) => entry.id === id);
      if (!quantity) return "";
      return `<tr><td>${quantity.label}</td><td class="num">${quantity.value} ${quantity.unit}</td><td class="formula">${quantity.formula}</td></tr>`;
    })
    .join("");
  const checks = spec.checks
    .map((check) => `<div class="check ${check.status}"><span class="mark">${check.status === "pass" ? "✓" : "✗"}</span><span><strong>${check.claim}</strong><br><span style="color:rgba(236,233,226,0.6)">${check.detail}</span></span></div>`)
    .join("");
  const expansion = (answers.expansion ?? []).map((item) => `<li>${item}</li>`).join("");
  const limits = [...(answers.riskNotes ?? []), ...(spec.limitations ?? [])].map((item) => `<li>${item}</li>`).join("");
  const laterBlock = later
    ? `<h2 style="margin-top:22px">What the design conversation changed afterwards</h2>
       <div style="font-size:12.5px;line-height:1.65;color:rgba(236,233,226,0.82)">The renders on this board are from the model's design pass (v${spec.version}, ${spec.hash}). In LÉLU's own project chat, four provider turns moved ${later.changed.length} parameter(s) and reached v${later.version} (${later.hash}): ${later.accepted ? "accepted, all checks pass" : `still failing ${later.failures.join(", ")}`}.<br><span style="font-family:ui-monospace,monospace;font-size:11px;color:rgba(236,233,226,0.55)">${later.changed.join(" · ")}</span></div>`
    : "";
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${project.name} · board</title><style>${css}</style></head><body>
<div class="board">
  <div class="head">
    <div>
      <div class="kicker">${project.kicker}</div>
      <h1>${answers.boardHeadline ?? project.name}</h1>
      <div class="sub">${answers.boardSubline ?? ""} ${answers.designLanguage ?? ""}</div>
    </div>
    <div class="meta">
      ${project.name}<br>
      specification v${spec.version} · ${spec.hash}<br>
      ${spec.interpretedBy === "model" ? `intent accepted from ${record.attempts[0]?.provider} / ${record.attempts[0]?.model}` : "no model intent accepted"}<br>
      ${record.attempts[0]?.latencyMs ?? 0} ms · ${(record.attempts[0]?.chars ?? 0)} characters
    </div>
  </div>
  <div class="grid">${figures}</div>
  <div class="two">
    <div>
      <h2>Calculations · from the specification's own parameters</h2>
      <table>${rows}</table>
      <h2 style="margin-top:22px">Checks</h2>
      <div class="checks">${checks}</div>
    </div>
    <div>
      <h2>Expansion · decided by her, set by the accepted intent</h2>
      <ul>${expansion}</ul>
      <h2 style="margin-top:22px">What this does not establish</h2>
      <ul>${limits}</ul>
      ${laterBlock}
    </div>
  </div>
  <div class="sig">
    ${project.notes.join("<br>")}<br>
    Photographs: hosted image model through renderer support, from the brief in renders/briefs.json. Technical drawings: vector geometry computed from the same specification.<br>
    H1.36 · evidence under docs/missions/h1-36. Not a validated medical device.
  </div>
</div></body></html>`;
  const file = join(ROOT, "renders", `${project.id}-board.html`);
  writeFileSync(file, html);
  out.push(file);
}

console.log(out.join("\n"));
