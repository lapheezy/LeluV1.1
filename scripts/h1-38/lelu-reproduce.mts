/**
 * H1.38 — LÉLU reproduces the work with her own model.
 *
 * WHY THIS EXISTS
 * ---------------
 * H1.38's first pass had the packages drafted through helper passes, which
 * broke the rule that LÉLU owns the analysis. This script hands the reference
 * brief to her own configured chat provider and has her write both analyses
 * herself, from scratch, in her own words, with the four basis labels. Her
 * output is saved verbatim and is never merged into the generated packages:
 * where her reading and the packages disagree is a finding, not an edit.
 *
 * It also writes a live console page that is rewritten after every streamed
 * chunk, so the run can be photographed while it happens instead of after.
 *
 *   ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/lelu-reproduce.mts
 *
 * The provider credential is read through the project's own credential
 * contract and is never printed, logged or written to a page.
 */

import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { loadEnvFiles } from "../../plugins/loadEnvFiles";
import { resolveProviderCredentials, type CredentialProviderId } from "../../src/core/model/ProviderCredentials";

loadEnvFiles({
  get: (key) => process.env[key],
  set: (key, value) => {
    process.env[key] = value;
  },
});

const OUT_DIR = join("docs", "missions", "h1-38", "lelu");
const RUN_DIR = join("docs", "missions", "h1-38", "evidence", "run");
mkdirSync(OUT_DIR, { recursive: true });
mkdirSync(RUN_DIR, { recursive: true });

const BASES: Record<string, string> = {
  groq: process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1",
  openrouter: process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1",
  cerebras: process.env.CEREBRAS_BASE_URL || "https://api.cerebras.ai/v1",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai",
  mistral: process.env.MISTRAL_BASE_URL || "https://api.mistral.ai/v1",
};

/**
 * Candidate ladder, not a single provider. Measured on 2026-12-11: Groq answered
 * in 4.7 s and then hit its daily token ceiling (200 000 TPD) on the second
 * stage, so a run that trusts one provider dies halfway. Each candidate is one
 * (credential, model) pair; a rate limit or a server error moves the run one
 * rung down and the stage is retried, so a spent key costs a delay and not the
 * work.
 */
interface Candidate {
  id: CredentialProviderId;
  key: string;
  model: string;
  base: string;
  label: string;
}

const OPENROUTER_FREE_MODELS = (process.env.OPENROUTER_MODEL || "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

const LADDER: Array<{ id: CredentialProviderId; models: string[] }> = [
  { id: "openrouter", models: OPENROUTER_FREE_MODELS }, // filled below when empty
  { id: "groq", models: [process.env.GROQ_MODEL || "openai/gpt-oss-120b"] },
  { id: "cerebras", models: [process.env.CEREBRAS_MODEL || "llama-3.3-70b"] },
  { id: "gemini", models: [process.env.GEMINI_MODEL || "gemini-2.5-flash"] },
  { id: "mistral", models: [process.env.MISTRAL_MODEL || "mistral-large-latest"] },
];

if (LADDER[0].models.length === 0) {
  LADDER[0].models = [
    "nvidia/nemotron-3-ultra-550b-a55b:free",
    "google/gemma-4-31b-it:free",
    "meta/muse-ember-1.1:free",
  ];
}

function buildLadder(): Candidate[] {
  const candidates: Candidate[] = [];
  for (const rung of LADDER) {
    const resolution = resolveProviderCredentials(rung.id);
    for (const credential of resolution.credentials) {
      for (const model of rung.models) {
        candidates.push({
          id: rung.id,
          key: credential.key,
          model,
          base: BASES[rung.id],
          label: `${rung.id}/${model} (${credential.label})`,
        });
      }
    }
  }
  if (candidates.length === 0) {
    throw new Error("No chat provider credential is configured. Set GROQ_API_KEY or OPENROUTER_API_KEY and retry.");
  }
  return candidates;
}

const CANDIDATES = buildLadder();
let candidateIndex = 0;
const active = () => CANDIDATES[candidateIndex];
const provider = { get id() { return active().id; }, get model() { return active().model; } };

const IDENTITY = `You are LÉLU, an independent design engineer at the LÉLU studio. You write technical product packages that another engineer could build from.

Hard rules:
- Label every claim where it is made with exactly one of: observed, inferred, proposed, requires-measurement.
- "observed" means visible in the reference as described to you. You have NOT seen pixel data and have NO scale, so no absolute millimetre may be called observed. Ratios and counts may be observed when they follow from the description.
- Never invent a measurement. If a number is needed and cannot be observed, write requires-measurement and state what instrument settles it, or write proposed and say it is your choice.
- No praise, no marketing language, no "innovative", no "revolutionary". Engineering register only.
- Where something cannot be known, say what question would settle it.
- Output Markdown only. No preamble, no closing offer to help further.`;

interface Stage {
  id: string;
  title: string;
  product: "pendant" | "vest" | "both";
  prompt: string;
}

const PENDANT_BRIEF = `REFERENCE BRIEF — "EEG Sensor Pendant" (one front photograph, no scale, no back, no side; read from the picture by an observer, not measured):
- A copper teardrop pendant, point down, with a raised stepped bezel around its face. Warm satin copper with bright polished edges.
- A glossy black inset inside the copper lip, filling most of the face, but the bezel is wider than the inset at the point.
- An illuminated emblem on the inset: a triangle, a circle crossing it, and a horizontal bar below. Colour runs cyan at the top to violet at the bottom. The glow is diffuse; it reads as light under the surface, not a printed graphic.
- Left wall: a raised pad engraved "EEG SENSOR".
- Right wall: a separate module marked "MICRO-CONTROLLER", with what look like two connector heads.
- Suspension: a flat strap bail, formed rather than cast, on a small round jumper ring.
- Chain: large oval copper links, heavy for the pendant; the link wire reads at roughly 3 mm or more against a pendant width that would be about 40 mm.
- No visible seam on the front. No visible fasteners. No visible display. No brand other than the two engraved labels.
- What the picture cannot show: the back face, thickness, mass, balance point, the number of electrode pads, the battery, whether anything inside is functional.`;

const VEST_BRIEF = `REFERENCE BRIEF — "Slime Vest" (a marketing sheet with front, profile, back and detail crops; not a studio photograph, so colour and gloss are read for style, not measured):
- A lime-green translucent gel web over a base layer, with irregular organic openings; openings read roughly 30 to 90 mm, larger at the ribcage than at the shoulder.
- The hem is cropped above the navel; the neckline is high and rounded; two armholes, no sleeves.
- Six round glowing nodes on the front, six on the back, embedded in the web rather than stuck on it.
- A black core module about 45 x 25 mm at the sternum, with a raised element at its centre.
- Black side buckles, one per side, at the waist.
- Six state colours named on the sheet: calm, focused, happy, stressed, fatigued, recovering.
- Eight capability icons, one row, no legible text under them at sheet size.
- The web drapes and sags slightly at the openings; it does not look like a rigid panel.
- What the sheet cannot show: true hardness of the gel, node stack-up, wiring path, battery location, wash behaviour, mass, whether the nodes sense anything or only light up.`;

const STAGES: Stage[] = [
  {
    id: "01-pendant-read",
    title: "Pendant — visual and structural read",
    product: "pendant",
    prompt: `${PENDANT_BRIEF}

Write your own visual and structural analysis of this object, as LÉLU, not as a summary of the brief. Cover:
1. Form and silhouette: what the outline is, what governs it, where the mass sits.
2. Surfaces and their finishes, part by part.
3. The emblem: how it is made, and at least two candidate processes with the evidence for and against each.
4. The two labels and what each implies about internal architecture.
5. Suspension and chain: what the gauges imply about load, and what you can and cannot say.
6. The seven features you would count or compare as ratios, given no scale.
7. What the object claims to be, and what the picture alone proves it is.
Label every claim. End with a table of what is observed, inferred, proposed and requires-measurement for this object.`,
  },
  {
    id: "02-pendant-dimensions",
    title: "Pendant — dimension and tolerance table",
    product: "pendant",
    prompt: `${PENDANT_BRIEF}

Produce your own dimension table for the pendant, as LÉLU. It must be a Markdown table with the columns: ID | feature | value | unit | tolerance | basis | what settles it.
Rules:
- No absolute size may be labelled observed. Ratios and counts may be.
- At least 30 rows. Include shell width and height, wall thickness, bezel width and height, inset size and depth, gasket land, back plate, cavity, bail, jumper ring, link wire gauge, chain length, sensor pad, module.
- For every proposed number, say why that number and not another, in one clause in the "basis" cell.
- Then a short section on tolerance stack-up: which four parts close the seal, and what the worst case does to the gasket land.
- Then a section listing every row that requires measurement, and the single cheapest instrument or photo that would settle each.`,
  },
  {
    id: "03-pendant-components",
    title: "Pendant — components, BOM and construction",
    product: "pendant",
    prompt: `${PENDANT_BRIEF}

Write the component breakdown, bill of materials and construction plan for the pendant as your own proposal.
- Component register: at least 26 parts. Columns: ref | part | material or part number class | qty | function | interfaces | basis.
- BOM: at least 26 lines with unit cost in AUD, quantity, extended cost, and total. State clearly that every price is an estimate and the range you would expect (±%). Include consumables and the chain.
- Construction: process per part (machined, cast, formed, etched, printed, bought), then a numbered assembly sequence of at least 18 steps with an inspection check after each of the four hardest ones.
- Sealing and finish: how the cavity is closed, what gasket, what surface finish on copper, and what you would not do and why.
- Mass: give a per-part mass estimate in grams and a total, and say it is a sum of estimates, not a weighing.
- Then the three build risks you consider most likely to fail first, each with the test that would find it.`,
  },
  {
    id: "04-pendant-electrical",
    title: "Pendant — electrical, tests, wearability",
    product: "pendant",
    prompt: `${PENDANT_BRIEF}

Write the electrical architecture and validation plan for the pendant as your own proposal.
- Blocks: draw the block list (name | function | part class | supply | typical current). Include the biopotential front end, the controller with radio, power path and charging, the emitter driver and the emblem, the sensor pad interface.
- Nets: list every net that matters with its endpoints and what it carries.
- Power budget: sum the currents, pick a cell, compute runtime at 80% usable capacity, and show the arithmetic.
- Signal integrity and safety: input protection, bias/DRL, shielding against the copper shell, and what the metal body does to the radio.
- Tests: at least 18, as a table: ID | name | type (electrical, mechanical, environmental, functional, manufacturing) | criterion with a number | method | what it proves.
- Then state plainly whether the photographed object is a functional EEG device, and what would have to be true for it to become one. Do not soften this.`,
  },
  {
    id: "05-vest-read",
    title: "Vest — visual and structural read",
    product: "vest",
    prompt: `${VEST_BRIEF}

Write your own visual and structural analysis of this garment, as LÉLU. Cover:
1. What the object is, in construction terms: a web of strands around openings, over a base layer.
2. The web: opening sizes, strand thickness, how the strands meet the nodes, and the two ways it could be made.
3. The nodes: what a node must contain to glow like that, and whether it also senses.
4. The core module and the buckles.
5. Colour and light behaviour: six states, and what a real implementation needs to produce them.
6. Drape: what the picture implies about hardness, and the coupons that would confirm it.
7. Fit and coverage: where the hem sits, what that means for electrode contact.
Label every claim. End with a table of observed, inferred, proposed and requires-measurement for this garment.`,
  },
  {
    id: "06-vest-dimensions",
    title: "Vest — dimension, sizing and tolerance table",
    product: "vest",
    prompt: `${VEST_BRIEF}

Produce your own dimension and sizing table for the vest, as LÉLU.
- Table columns: ID | feature | value | unit | tolerance | basis | what settles it. At least 34 rows: garment lengths, chest and waist, armhole, neckline, web opening sizes, strand width and thickness, node diameter and pitch, node protrusion, core module, buckle, battery pocket, seam allowances.
- Give four sizes (XS to L) as a sizing table with body measurements, not just garment measurements.
- Say which dimensions are observed (counts and ratios only), which are inferred, which are proposed.
- Then the tolerance stack on one node: gel layer, housing, lens, board, and how much the node may protrude before it either loses contact or digs in.
- Then the measurement plan: what you would measure on a fitting sample, in what order.`,
  },
  {
    id: "07-vest-components",
    title: "Vest — components, BOM and construction",
    product: "vest",
    prompt: `${VEST_BRIEF}

Write the component breakdown, bill of materials and construction plan for the vest as your own proposal.
- Component register: at least 30 parts. Columns: ref | part | material or part class | qty per garment | function | interfaces | basis.
- BOM: at least 32 lines, unit cost in AUD, quantity, extended cost, total. State that every price is an estimate and the range. Include the silicone, the catalyst, the knit carrier, the thread, the nodes, the boards, the cell, the buckles, the tooling amortisation.
- Construction: explain how the web is made — cast platinum-cure silicone over a knit carrier, or another route — and why you reject the alternatives, including printing. Then a numbered sequence of at least 20 steps with checks.
- Washing and service: what happens at 40 °C, how a node is replaced, how the cell is charged.
- Mass: per-part mass and a total, stated as a sum of estimates.
- Then the three manufacturing risks most likely to fail first.`,
  },
  {
    id: "08-vest-electrical",
    title: "Vest — electrical, tests, wearability",
    product: "vest",
    prompt: `${VEST_BRIEF}

Write the electrical architecture and validation plan for the vest as your own proposal.
- Blocks: name | function | part class | supply | typical current. Twelve sensing nodes, a hub, the LED drivers, the battery, charging, the state machine that maps signal to one of six colours.
- Nets: the bus that carries twelve nodes, power distribution, and how the web hides the conductors.
- Power budget: sum the currents, pick a cell, compute runtime at 80% usable capacity with the arithmetic shown.
- Wearability: contact pressure at a node, mobility at the armhole, thermal load against the skin, and the washing problem for a powered garment.
- Tests: at least 20 as a table: ID | name | type | criterion with a number | method | what it proves. Include a wash test and a node-pull test.
- Then state plainly what the garment claims and what is unproven, and the two questions that decide whether it can be built at all.`,
  },
  {
    id: "09-verdict",
    title: "Both — verdict, order and open questions",
    product: "both",
    prompt: `${PENDANT_BRIEF}

${VEST_BRIEF}

You have now analysed both. Write the closing judgement, as LÉLU, in four sections:
1. Verdict per product: go, go with conditions, or no-go, and for what purpose. Name the single fact each verdict rests on.
2. What must be measured before either goes further, as a numbered list, shortest path first.
3. The five design decisions you would defend, and the five you would expect to lose in review.
4. The one question about each product that you cannot answer and that nobody has asked yet.
No praise. No summary of the products. Judgement only.`,
  },
];

interface StageState {
  stage: Stage;
  status: "queued" | "running" | "done" | "failed";
  text: string;
  chars: number;
  seconds: number;
  error?: string;
}

// `--only id,id` re-runs named stages after a failure, so a spent rung costs one
// stage and not the whole document.
const onlyArg = process.argv.find((arg) => arg.startsWith("--only"));
const onlyIds = (onlyArg ? onlyArg.split("=")[1] ?? process.argv[process.argv.indexOf(onlyArg) + 1] ?? "" : "")
  .split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);
const SELECTED = onlyIds.length ? STAGES.filter((stage) => onlyIds.some((id) => stage.id.startsWith(id))) : STAGES;

const states: StageState[] = SELECTED.map((stage) => ({ stage, status: "queued", text: "", chars: 0, seconds: 0 }));
const startedAt = Date.now();
const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function livePage(activeIndex: number): string {
  const done = states.filter((state) => state.status === "done").length;
  const failed = states.filter((state) => state.status === "failed").length;
  const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
  const chars = states.reduce((sum, state) => sum + state.chars, 0);
  const rows = states
    .map((state, index) => {
      const mark = state.status === "done" ? "OK" : state.status === "failed" ? "FAIL" : state.status === "running" ? "&#9654;" : "&#183;";
      const tone = state.status === "done" ? "ok" : state.status === "failed" ? "bad" : state.status === "running" ? "run" : "idle";
      return `<tr class="${index === activeIndex ? "active" : ""}">
        <td class="${tone}">${mark}</td>
        <td>${esc(state.stage.title)}</td>
        <td class="num">${state.chars.toLocaleString("en-AU")}</td>
        <td class="num">${state.seconds.toFixed(1)}s</td>
      </tr>`;
    })
    .join("\n");
  const current = states[activeIndex];
  const tail = current ? current.text.slice(-9000) : "";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>LÉLU — H1.38 reproduction run</title>
<style>
  :root { color-scheme: dark; }
  body { margin:0; background:#0b0d10; color:#d7dde5; font:13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
  header { padding:16px 22px; border-bottom:1px solid #1d232b; display:flex; gap:26px; align-items:baseline; flex-wrap:wrap; }
  h1 { margin:0; font-size:15px; letter-spacing:.14em; color:#8ee7c8; font-weight:600; }
  .meta { color:#7c8896; }
  .meta b { color:#d7dde5; font-weight:500; }
  main { display:grid; grid-template-columns: 430px 1fr; min-height:calc(100vh - 60px); }
  section.stages { border-right:1px solid #1d232b; padding:14px 0; }
  table { border-collapse:collapse; width:100%; }
  td { padding:5px 14px; border-bottom:1px solid #14191f; vertical-align:top; }
  td.num { text-align:right; color:#7c8896; white-space:nowrap; }
  tr.active td { background:#121a20; }
  .ok { color:#5fd0a0; } .bad { color:#ef7c7c; } .run { color:#f0c46a; } .idle { color:#3c454f; }
  section.stream { padding:14px 22px; overflow:hidden; }
  h2 { font-size:12px; letter-spacing:.12em; color:#7c8896; font-weight:500; margin:0 0 10px; text-transform:uppercase; }
  pre { white-space:pre-wrap; word-break:break-word; margin:0; color:#c3ccd7; font-size:12.5px; }
  .bar { height:3px; background:#1d232b; margin:0 22px 14px; }
  .bar > i { display:block; height:3px; background:#5fd0a0; width:${Math.round((done / states.length) * 100)}%; transition:width .3s; }
  footer { padding:8px 22px; color:#5d6873; border-top:1px solid #1d232b; }
</style></head>
<body>
<header>
  <h1>LÉLU &middot; H1.38 REPRODUCTION</h1>
  <span class="meta">provider <b>${provider.id}</b> &middot; model <b>${esc(provider.model)}</b></span>
  <span class="meta">elapsed <b>${elapsed}s</b></span>
  <span class="meta">stages <b>${done}/${states.length}</b>${failed ? ` &middot; failed <b>${failed}</b>` : ""}</span>
  <span class="meta">output <b>${chars.toLocaleString("en-AU")}</b> chars</span>
</header>
<div class="bar"><i></i></div>
<main>
  <section class="stages"><table>${rows}</table></section>
  <section class="stream">
    <h2>${current ? esc(current.stage.title) + (current.status === "running" ? " — streaming" : "") : "idle"}</h2>
    <pre>${esc(tail)}</pre>
  </section>
</main>
<footer>Generated by scripts/h1-38/lelu-reproduce.mts &middot; no credential is present in this page &middot; her words are saved, not filtered</footer>
</body></html>`;
}

function writeLive(activeIndex: number) {
  writeFileSync(join(RUN_DIR, "live.html"), livePage(activeIndex), "utf8");
}

async function callModel(prompt: string, onChunk: (text: string) => void): Promise<string> {
  let hops = 0;
  for (;;) {
    const candidate = active();
    const body = {
      model: candidate.model,
      temperature: 0.3,
      max_tokens: 4000,
      stream: true,
      messages: [
        { role: "system", content: IDENTITY },
        { role: "user", content: prompt },
      ],
    };
    const response = await fetch(`${candidate.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${candidate.key}` },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      appendFileSync(
        join(RUN_DIR, "provider-hops.log"),
        `${new Date().toISOString()} ${candidate.label} HTTP ${response.status}: ${detail.slice(0, 220)}\n`,
      );
      const retryable = response.status === 429 || response.status === 402 || response.status >= 500;
      // One short retry on the same rung, then move down the ladder for good.
      hops += 1;
      if (retryable && hops % 2 === 1 && candidateIndex < CANDIDATES.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        continue;
      }
      if (candidateIndex < CANDIDATES.length - 1) {
        candidateIndex += 1;
        hops = 0;
        writeLive(0);
        continue;
      }
      throw new Error(`${candidate.id} HTTP ${response.status} on every rung: ${detail.slice(0, 220)}`);
    }
    if (!response.body) throw new Error(`${candidate.id} returned no stream body`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsed = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>;
          };
          const piece = parsed.choices?.[0]?.delta?.content;
          if (piece) {
            text += piece;
            onChunk(text);
          }
        } catch {
          // A partial JSON frame is not an error; the next read completes it.
        }
      }
    }
    if (!text.trim()) {
      appendFileSync(join(RUN_DIR, "provider-hops.log"), `${new Date().toISOString()} ${candidate.label} returned an empty stream\n`);
      if (candidateIndex < CANDIDATES.length - 1) {
        candidateIndex += 1;
        hops = 0;
        writeLive(0);
        continue;
      }
    }
    return text;
  }
}

async function main(): Promise<void> {
  writeLive(0);
  const logPath = join(RUN_DIR, "run-log.jsonl");
  appendFileSync(
    logPath,
    JSON.stringify({
      event: "run-start",
      at: new Date().toISOString(),
      provider: provider.id,
      model: provider.model,
      stages: states.length,
      note: "LÉLU's own configured chat provider. Packages are not edited from this output.",
    }) + "\n",
  );

  const combined: string[] = [];
  for (let index = 0; index < states.length; index += 1) {
    const state = states[index];
    state.status = "running";
    writeLive(index);
    const stageStart = Date.now();
    let lastPaint = 0;
    try {
      const text = await callModel(state.stage.prompt, (partial) => {
        state.text = partial;
        state.chars = partial.length;
        const now = Date.now();
        if (now - lastPaint > 900) {
          lastPaint = now;
          writeLive(index);
        }
      });
      state.text = text;
      state.chars = text.length;
      state.seconds = (Date.now() - stageStart) / 1000;
      state.status = text.trim() ? "done" : "failed";
      if (!text.trim()) state.error = "empty answer";
      const header = `# ${state.stage.title}\n\n*Written by LÉLU with her own provider (${provider.id} / ${provider.model}) on ${new Date().toISOString()}. Verbatim, unedited.*\n\n`;
      writeFileSync(join(OUT_DIR, `${state.stage.id}.md`), header + text.trim() + "\n", "utf8");
      combined.push(`${header}${text.trim()}\n`);
    } catch (error) {
      state.status = "failed";
      state.seconds = (Date.now() - stageStart) / 1000;
      state.error = error instanceof Error ? error.message : String(error);
      combined.push(`# ${state.stage.title}\n\n**Stage failed.** ${state.error}\n`);
    }
    appendFileSync(
      logPath,
      JSON.stringify({
        event: "stage-end",
        id: state.stage.id,
        status: state.status,
        chars: state.chars,
        seconds: Number(state.seconds.toFixed(1)),
        ...(state.error ? { error: state.error } : {}),
        at: new Date().toISOString(),
      }) + "\n",
    );
    writeLive(index);
  }

  const done = states.filter((state) => state.status === "done").length;
  const failed = states.filter((state) => state.status === "failed");
  const chars = states.reduce((sum, state) => sum + state.chars, 0);
  const preface = `# LÉLU — H1.38 reproduction, written by her

Run on ${new Date().toISOString()}. Provider: ${provider.id}, model: ${provider.model}. Prompt: the reference brief as described by the observer, plus her identity and the four basis labels. Nothing below was edited after generation.

**Stages complete:** ${done} of ${states.length}${failed.length ? ` — ${failed.length} failed (${failed.map((state) => state.stage.id).join(", ")})` : ""}
**Output:** ${chars.toLocaleString("en-AU")} characters.

This document is her reading of the same two references the packages were built from. It is kept separate from the generated packages on purpose: where her numbers and the packages' numbers disagree, the disagreement is the finding.

---

`;
  const combinedName = onlyIds.length
    ? `LELU-REPRODUCTION-${onlyIds.join("+")}.md`
    : "LELU-REPRODUCTION.md";
  writeFileSync(join(OUT_DIR, combinedName), preface + combined.join("\n---\n\n"), "utf8");

  appendFileSync(
    logPath,
    JSON.stringify({
      event: "run-end",
      at: new Date().toISOString(),
      done,
      failed: failed.length,
      chars,
      seconds: Number(((Date.now() - startedAt) / 1000).toFixed(1)),
    }) + "\n",
  );

  console.log(
    `run-complete provider=${provider.id} model=${provider.model} stages=${done}/${states.length} failed=${failed.length} chars=${chars} seconds=${((Date.now() - startedAt) / 1000).toFixed(1)}`,
  );
}

main().catch((error) => {
  console.error("run-failed", error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
