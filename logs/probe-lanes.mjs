/**
 * One small ask per Groq model, to learn the day's real room.
 * The numbers go into the day ledger through the app's own pure functions.
 */
import { readFileSync, writeFileSync } from "node:fs";

const env = readFileSync(".env.local", "utf8");
const key = (name) => {
  const line = env.split("\n").find((row) => row.startsWith(`${name}=`));
  return line ? line.slice(name.length + 1).replace(/^["']|["']$/g, "").trim() : "";
};

const keys = ["GROQ_API_KEY_1", "GROQ_API_KEY_2", "GROQ_API_KEY_3"].map((n) => ({ name: n, value: key(n) }));
const out = [];
for (const model of ["openai/gpt-oss-120b", "qwen/qwen3.8-27b"]) {
  for (const k of keys) {
    if (!k.value) {
      out.push({ model, key: k.name, status: null, detail: "not set" });
      continue;
    }
    const started = Date.now();
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { authorization: `Bearer ${k.value}`, "content-type": "application/json" },
      body: JSON.stringify({ model, messages: [{ role: "user", content: "Reply with the word ok." }], max_tokens: 4 }),
    });
    const text = await res.text();
    out.push({
      model,
      key: k.name,
      status: res.status,
      ms: Date.now() - started,
      detail: text.slice(0, 700),
      usage: (() => {
        try {
          return JSON.parse(text).usage ?? null;
        } catch {
          return null;
        }
      })(),
    });
    if (res.status === 200) break;
  }
}
writeFileSync("logs/part15-probe.json", `${JSON.stringify(out, null, 1)}\n`);
for (const row of out) {
  console.log(row.model, row.key, row.status ?? "-", row.ms ? `${row.ms}ms` : "", row.usage ? JSON.stringify(row.usage) : row.detail.slice(0, 160));
}
