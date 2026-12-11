/**
 * H1.38 — turn the run record into images.
 *
 * No browser can start in this workspace: the Playwright headless shell needs
 * libglib-2.0, which is not installed and cannot be installed without root, and
 * the cloud browser refuses 127.0.0.1 and file://. So the frames below are not
 * browser captures. They are rebuilt from `evidence/run/run-log.jsonl` and the
 * saved stage files, at the moment each stage ended, and every frame says so in
 * its footer. Sharp rasterises the SVG; a font is supplied through a local
 * fontconfig file because the image has no system fonts.
 *
 *   FONTCONFIG_FILE=tmp/fonts.conf ./node_modules/.bin/tsx --tsconfig tsconfig.test.json scripts/h1-38/render-run-shots.mts
 */

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const RUN = join("docs", "missions", "h1-38", "evidence", "run");
const SHEETS = join("docs", "missions", "h1-38", "sheets");
const SCREENS = join("docs", "missions", "h1-38", "evidence", "screens");
const LEK = join("docs", "missions", "h1-38", "lelu");
mkdirSync(SCREENS, { recursive: true });

const lines = readFileSync(join(RUN, "run-log.jsonl"), "utf8")
  .split("\n")
  .filter(Boolean)
  .map((line) => JSON.parse(line) as Record<string, unknown>);

const starts = lines.filter((entry) => entry.event === "run-start");
const start = starts[starts.length - 1];
const provider = String(start.provider);
const model = String(start.model);

let hops = 0;
try {
  hops = readFileSync(join(RUN, "provider-hops.log"), "utf8").split("\n").filter(Boolean).length;
} catch {
  hops = 0;
}

const ORDER = [
  "01-pendant-read",
  "02-pendant-dimensions",
  "03-pendant-components",
  "04-pendant-electrical",
  "05-vest-read",
  "06-vest-dimensions",
  "07-vest-components",
  "08-vest-electrical",
  "09-verdict",
];

const TITLES: Record<string, string> = {
  "01-pendant-read": "Pendant — visual and structural read",
  "02-pendant-dimensions": "Pendant — dimension and tolerance table",
  "03-pendant-components": "Pendant — components, BOM and construction",
  "04-pendant-electrical": "Pendant — electrical, tests, wearability",
  "05-vest-read": "Vest — visual and structural read",
  "06-vest-dimensions": "Vest — dimension, sizing and tolerance table",
  "07-vest-components": "Vest — components, BOM and construction",
  "08-vest-electrical": "Vest — electrical, tests, wearability",
  "09-verdict": "Both — verdict, order and open questions",
};

// One successful record per stage. Two stages failed on the first pass with an
// empty answer and were re-run; the last success is the one shown.
const records = ORDER.map((id) => {
  const success = lines.filter(
    (entry) => entry.event === "stage-end" && entry.id === id && entry.status === "done",
  );
  const last = success[success.length - 1];
  return {
    id,
    ok: Boolean(last),
    chars: Number(last?.chars ?? 0),
    seconds: Number(last?.seconds ?? 0),
    at: String(last?.at ?? ""),
  };
});

const textOf = (id: string): string => {
  try {
    return readFileSync(join(LEK, `${id}.md`), "utf8");
  } catch {
    return "";
  }
};

const esc = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  for (const raw of text.split("\n")) {
    if (raw.length <= width) {
      out.push(raw);
      continue;
    }
    let rest = raw;
    while (rest.length > width) {
      const cut = rest.lastIndexOf(" ", width);
      const at = cut > width * 0.55 ? cut : width;
      out.push(rest.slice(0, at));
      rest = rest.slice(at).trimStart();
    }
    out.push(rest);
  }
  return out;
}

const W = 1440;
const H = 900;
const S = 2;

function frame(activeIndex: number): string {
  const upTo = records.slice(0, activeIndex + 1);
  const elapsed = upTo.reduce((sum, record) => sum + record.seconds, 0);
  const chars = upTo.reduce((sum, record) => sum + record.chars, 0);
  const doneCount = records.filter((record, index) => index <= activeIndex && record.ok).length;

  const rows = records
    .map((record, index) => {
      const visible = index <= activeIndex;
      const tone = !visible ? "#39424c" : record.ok ? "#5fd0a0" : "#ef7c7c";
      const mark = !visible ? ".." : record.ok ? "OK" : "!!";
      const y = index * 32;
      return `<rect x="0" y="${y}" width="446" height="32" fill="${index === activeIndex ? "#121a20" : "none"}"/>
        <text x="10" y="${y + 21}" fill="${tone}" font-size="12.5">${mark}</text>
        <text x="46" y="${y + 21}" fill="#c3ccd7" font-size="12">${esc(TITLES[record.id].length > 44 ? TITLES[record.id].slice(0, 43) + "…" : TITLES[record.id])}</text>
        <text x="398" y="${y + 21}" fill="#7c8896" font-size="11.5" text-anchor="end">${visible ? record.chars.toLocaleString("en-AU") : ""}</text>
        <text x="452" y="${y + 21}" fill="#7c8896" font-size="11.5" text-anchor="end">${visible ? `${record.seconds.toFixed(1)}s` : ""}</text>`;
    })
    .join("");

  const body = textOf(records[activeIndex].id);
  const tail = body.split("\n").filter((line) => line.trim()).slice(-44).join("\n");
  const wrapped = wrap(tail, 104).slice(-40);
  const stream = wrapped
    .map(
      (line, index) =>
        `<text x="486" y="${132 + index * 17}" fill="#c3ccd7" font-size="12" xml:space="preserve">${esc(line)}</text>`,
    )
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * S}" height="${H * S}" viewBox="0 0 ${W} ${H}">
  <rect width="${W}" height="${H}" fill="#0b0d10"/>
  <text x="20" y="30" fill="#8ee7c8" font-size="14" letter-spacing="1.6">LÉLU · H1.38 REPRODUCTION</text>
  <text x="392" y="30" fill="#7c8896" font-size="11.5">provider <tspan fill="#d7dde5">${esc(provider)}</tspan> · model <tspan fill="#d7dde5">${esc(model)}</tspan></text>
  <text x="1420" y="30" fill="#7c8896" font-size="11.5" text-anchor="end">stage time <tspan fill="#d7dde5">${elapsed.toFixed(1)}s</tspan> · output <tspan fill="#d7dde5">${chars.toLocaleString("en-AU")}</tspan> chars · ${doneCount}/9 complete · ${hops} provider hop(s)</text>
  <line x1="0" y1="44" x2="${W}" y2="44" stroke="#1d232b"/>
  <rect x="20" y="54" width="1400" height="3" fill="#1d232b"/>
  <rect x="20" y="54" width="${((activeIndex + 1) / 9) * 1400}" height="3" fill="#5fd0a0"/>
  <line x1="466" y1="44" x2="466" y2="872" stroke="#1d232b"/>
  <g transform="translate(20, 74)">${rows}</g>
  <text x="486" y="82" fill="#7c8896" font-size="11" letter-spacing="1.3">${esc((TITLES[records[activeIndex].id] ?? "").toUpperCase())} — SAVED VERBATIM</text>
  <line x1="486" y1="96" x2="1420" y2="96" stroke="#1d232b"/>
  ${stream}
  <line x1="0" y1="878" x2="${W}" y2="878" stroke="#1d232b"/>
  <text x="20" y="894" fill="#5d6873" font-size="10.5">Frame rebuilt from evidence/run/run-log.jsonl at the end of this stage — not a browser capture. Stage text is her saved output, unedited.</text>
</svg>`;
}

const frames: Array<{ file: string; index: number }> = [
  { file: "run-01-pendant-read.png", index: 0 },
  { file: "run-02-pendant-dimensions.png", index: 1 },
  { file: "run-03-pendant-components.png", index: 2 },
  { file: "run-04-vest-read.png", index: 4 },
  { file: "run-05-vest-dimensions.png", index: 5 },
  { file: "run-06-verdict.png", index: 8 },
];

for (const item of frames) {
  const svg = Buffer.from(frame(item.index));
  writeFileSync(join(SCREENS, item.file.replace(/\.png$/, ".svg")), svg);
  await sharp(svg).resize({ width: W }).png().toFile(join(SCREENS, item.file));
  console.log("frame", item.file);
}

for (const name of readdirSync(SHEETS).filter((file) => file.endsWith(".svg"))) {
  const svg = readFileSync(join(SHEETS, name));
  const out = join(SCREENS, `sheet-${name.replace(/\.svg$/, ".png")}`);
  await sharp(svg, { density: 150 }).resize({ width: 1400 }).png().toFile(out);
  console.log("sheet", out);
}

console.log("done");
