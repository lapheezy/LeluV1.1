#!/usr/bin/env node
/**
 * LÉLU — VoxCPM2 voice consistency: render the same sentences more than once.
 *
 *   node scripts/voxcpm-voice-consistency.cjs render --out <dir> --phase start
 *   ... (the live conversation) ...
 *   node scripts/voxcpm-voice-consistency.cjs render --out <dir> --phase after
 *   .venv-voxcpm/bin/python services/voxcpm/score_consistency.py --dir <dir>/wav --out <dir>/score.json
 *
 * Each request goes to the VoxCPM2 quality worker with `nocache: true`, so the
 * same text is really generated again instead of coming back from the LRU
 * cache. Every WAV and the worker's own timing headers are saved next to a
 * per-file JSON. A WAV that already exists is kept (a resumed run).
 */
const fs = require("node:fs");
const path = require("node:path");

const [mode, ...rest] = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? rest[i + 1] : fallback;
};

// The same three sentences as services/voxcpm/selfcheck.py (short, medium, repeat).
const SENTENCES = {
  s1: "Hello. I am Lélu, and this is my own voice.",
  s2: "I can see the stars from here. If you want, I will read you the whole night sky, name by name, until you fall asleep.",
  s3: "Hello, Lélu speaking. This is still my voice.",
};

async function render() {
  const worker = opt("worker", "http://127.0.0.1:8788");
  const out = path.resolve(opt("out", "."));
  const phase = opt("phase", "start");
  const wavDir = path.join(out, "wav");
  fs.mkdirSync(wavDir, { recursive: true });
  const rows = [];
  const jobs = [];
  if (phase === "start") {
    for (const rep of [1, 2]) for (const [label, text] of Object.entries(SENTENCES)) jobs.push({ label, text, rep });
  } else {
    for (const [label, text] of Object.entries(SENTENCES)) jobs.push({ label, text, rep: 3 });
  }
  for (const job of jobs) {
    const base = `${phase}-${job.label}-${job.rep}`;
    const file = path.join(wavDir, `${base}.wav`);
    const side = path.join(wavDir, `${base}.json`);
    if (fs.existsSync(file) && fs.existsSync(side)) {
      const row = JSON.parse(fs.readFileSync(side, "utf8"));
      rows.push(row);
      console.log(JSON.stringify({ ...row, skipped: "already rendered" }));
      continue;
    }
    const started = Date.now();
    const response = await fetch(`${worker}/v1/audio/speech`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ input: job.text, response_format: "wav", nocache: true }),
      signal: AbortSignal.timeout(900_000),
    });
    if (!response.ok) throw new Error(`${base}: HTTP ${response.status} ${await response.text()}`);
    const body = Buffer.from(await response.arrayBuffer());
    fs.writeFileSync(file, body);
    const headers = response.headers;
    const row = {
      phase,
      ...job,
      file: `${base}.wav`,
      bytes: body.length,
      wallMs: Date.now() - started,
      synthesisMs: Number(headers.get("x-lelu-synthesis-ms") || 0),
      audioSeconds: Number(headers.get("x-lelu-audio-seconds") || 0),
      rtf: headers.get("x-lelu-rtf") ? Number(headers.get("x-lelu-rtf")) : null,
      cached: headers.get("x-lelu-cached"),
    };
    fs.writeFileSync(side, JSON.stringify(row, null, 1));
    rows.push(row);
    console.log(JSON.stringify(row));
  }
  fs.writeFileSync(path.join(out, `render-${phase}.json`), JSON.stringify(rows, null, 1));
}

if (mode === "render") {
  render().catch((error) => {
    console.error(error);
    process.exit(1);
  });
} else {
  console.error("usage: render --out <dir> --phase start|after");
  process.exit(2);
}
