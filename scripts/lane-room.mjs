#!/usr/bin/env node
/**
 * ==========================================================
 * LANE ROOM — what each reasoning lane really has left today
 *
 * PART 13. Groq's 200,000-token day went to 199,921 in 38 minutes and the next
 * run discovered it in the middle of a change. This script asks each configured
 * lane the size of ask a long step really makes (`max_tokens: 8500`), prints the
 * answer, and writes the day's note so the next run starts with the numbers.
 *
 * It is a measurement, not a probe: a five-token ping proves a key is accepted
 * and says nothing about room for a real change.
 *
 * Free providers only. No paid credit is spent (`spend` is not marked in the
 * playbook for that reason).
 *
 *   node scripts/lane-room.mjs            # measure and write the note
 *   node scripts/lane-room.mjs --dry-run  # print only
 * ==========================================================
 */

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const DAY = new Date().toISOString().slice(0, 10);
const NOTE_DIR = path.join("docs", "missions", "h1-21h", "lanes");
const MAX_TOKENS = 8_500;
const PROMPT_CHARS = 18_000;

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const GROQ_MODEL = "openai/gpt-oss-120b";
const OPENROUTER_MODEL = "nvidia/nemotron-3-ultra-550b-a55b:free";

function readEnv() {
  const env = {};
  let raw = "";
  try {
    raw = readFileSync(".env.local", "utf8");
  } catch {
    return env;
  }
  for (const line of raw.split("\n")) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2].trim().replace(/^["']|["']$/g, "");
  }
  return env;
}

function lanes(env) {
  const found = [];
  for (const [name, value] of Object.entries(env)) {
    if (!value) continue;
    if (/^GROQ_API_KEY(_\d+)?$/.test(name)) found.push({ slot: name, provider: "Groq", url: GROQ_URL, model: GROQ_MODEL, key: value });
    if (/^OPENROUTER_API_KEY(_\d+)?$/.test(name)) found.push({ slot: name, provider: "OpenRouter", url: OPENROUTER_URL, model: OPENROUTER_MODEL, key: value });
  }
  return found;
}

function body(model) {
  const filler = "The guard reads the edits in order and refuses the whole set when one range needs no change. "
    .repeat(160)
    .slice(0, PROMPT_CHARS);
  return JSON.stringify({
    model,
    max_tokens: MAX_TOKENS,
    temperature: 0,
    reasoning_effort: "low",
    messages: [{ role: "user", content: `${filler}\nReply with the single word READY.` }],
  });
}

function refusal(detail) {
  const used = detail.match(/Used\s+(\d+)/i)?.[1] ?? "?";
  const limit = detail.match(/Limit\s+(\d+)/i)?.[1] ?? "?";
  const wait = detail.match(/try again in\s+([\d.]+m[\d.]+s|[\d.]+s)/i)?.[1] ?? null;
  const reset = detail.match(/reset\D{0,20}(\d{4}-\d{2}-\d{2}T[\d:.]+Z)/i)?.[1] ?? null;
  return { used, limit, wait, reset };
}

async function measure(lane) {
  const started = Date.now();
  try {
    const res = await fetch(lane.url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${lane.key}`,
        ...(lane.provider === "OpenRouter" ? { "HTTP-Referer": "https://lelu.local", "X-Title": "LELU" } : {}),
      },
      body: body(lane.model),
    });
    const text = await res.text();
    let note = "";
    let tokens = null;
    try {
      const json = JSON.parse(text);
      note = `${json.choices?.[0]?.finish_reason ?? "no choice"} ${JSON.stringify(json.choices?.[0]?.message?.content ?? "").slice(0, 32)}`;
      tokens = json.usage?.total_tokens ?? null;
    } catch {
      note = text.slice(0, 220).replace(/\s+/g, " ");
    }
    return {
      ...lane,
      status: res.status,
      ms: Date.now() - started,
      ok: res.ok,
      tokens,
      note,
      refusal: res.ok ? null : refusal(`${text} ${note}`),
    };
  } catch (error) {
    return { ...lane, status: 0, ms: Date.now() - started, ok: false, tokens: null, note: error.message, refusal: null };
  }
}

function noteOf(results) {
  const open = results.filter((lane) => lane.ok);
  const rows = results.map((lane) => {
    const state = lane.ok ? `answered in ${lane.ms}ms, ${lane.tokens ?? "?"} tokens` : `refused (HTTP ${lane.status})`;
    const room = lane.ok ? "open" : lane.refusal?.reset ?? (lane.refusal?.wait ? `again in ${lane.refusal.wait}` : "refused");
    return `| ${lane.provider} | ${lane.slot} | ${lane.model} | ${state} | ${room} |`;
  });
  return [
    `# Reasoning lanes — ${DAY}`,
    "",
    `Measured with the ask a long step makes: \`max_tokens: ${MAX_TOKENS}\`, a ${PROMPT_CHARS}-character prompt, \`temperature: 0\`.`,
    "",
    "| lane | slot | model | result | room |",
    "| --- | --- | --- | --- | --- |",
    ...rows,
    "",
    `Lane chosen for the next long ask: ${open.length > 0 ? `${open[0].provider} (${open[0].slot})` : "none — the loop waits and retries"}.`,
    "",
    "A lane that refused is not disabled: its own words say when it opens again.",
    "",
  ].join("\n");
}

const results = [];
for (const lane of lanes(readEnv())) {
  results.push(await measure(lane));
}
for (const lane of results) {
  const line = `${lane.provider} ${lane.slot} ${lane.model} HTTP ${lane.status} ${lane.ms}ms :: ${lane.note}`;
  console.log(line);
  if (lane.refusal) console.log(`  room: used ${lane.refusal.used} of ${lane.refusal.limit}, wait ${lane.refusal.wait ?? "-"}, reset ${lane.refusal.reset ?? "-"}`);
}
if (!process.argv.includes("--dry-run")) {
  mkdirSync(NOTE_DIR, { recursive: true });
  const file = path.join(NOTE_DIR, `${DAY}.md`);
  writeFileSync(file, noteOf(results));
  console.log(`note: ${file}`);
}
