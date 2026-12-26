/**
 * LÉLU — THE REVIEWER'S DESK FOR THE ENGINEERING GAUNTLET
 *
 *   npx tsx scripts/gauntlet.ts status
 *   npx tsx scripts/gauntlet.ts show <id> [attempt] [--raw]
 *   npx tsx scripts/gauntlet.ts accept <id>    --by Claude --notes "why" [--scores design=2,tests=3]
 *   npx tsx scripts/gauntlet.ts return <id>    --by Claude --notes "what is wrong"
 *   npx tsx scripts/gauntlet.ts fail <id>      --by Claude --notes "why"
 *   npx tsx scripts/gauntlet.ts authorise <id> --by Claude --notes "why"
 *
 * `accept` first takes her commit onto the current branch, with her
 * agent as its author, and only then records the review. Nothing is
 * pushed. The server is LELU_URL (default http://127.0.0.1:8080) and the
 * reviewer needs LELU_ENGINEER_TOKEN.
 */

import { execFileSync } from "node:child_process";
import type { ChallengeRecord } from "../src/core/society/gauntlet/contract";
import type { ChallengeView } from "../src/core/society/view";

const base = process.env.LELU_URL ?? "http://127.0.0.1:8080";
const headers = { "Content-Type": "application/json", ...(process.env.LELU_ENGINEER_TOKEN ? { Authorization: `Bearer ${process.env.LELU_ENGINEER_TOKEN}` } : {}) };
const [command = "status", id = "", ...rest] = process.argv.slice(2);
const option = (name: string): string => {
  const i = rest.indexOf(`--${name}`);
  return i >= 0 ? (rest[i + 1] ?? "") : "";
};
const git = (...args: string[]): string => execFileSync("git", args, { encoding: "utf8" }).trim();

async function call<T>(path: string, body?: unknown): Promise<T> {
  const r = await fetch(`${base}/api/society/${path}`, { headers, ...(body ? { method: "POST", body: JSON.stringify(body) } : {}) });
  const data = (await r.json()) as T & { error?: string; reason?: string };
  if (!r.ok) throw new Error(data.error ?? data.reason ?? `HTTP ${r.status}`);
  return data;
}
type Detail = { record: ChallengeRecord; attempt: number; turns: Array<Record<string, unknown> & { did?: string[] }> };

if (command === "status") {
  const view = await call<{ gauntlet?: ChallengeView[]; budget?: { challengeCalls?: number }; limits?: { challengeCallsPerDay: number }; reason?: string }>("state");
  if (!view.gauntlet) throw new Error(view.reason ?? "The society is not running there.");
  console.log(`Calls today: ${view.budget?.challengeCalls ?? 0} of ${view.limits?.challengeCallsPerDay}`);
  for (const c of view.gauntlet) console.log(`L${c.level} ${c.id.padEnd(18)} ${c.status.padEnd(10)} attempt ${c.attempt}/${c.attempts}  ${String(c.totalTurns).padStart(3)} turns  ${String(c.tokens).padStart(7)} tokens  ${c.contributions.map((x) => x.agent).filter((a, i, l) => l.indexOf(a) === i).join(", ")}`);
} else if (command === "show") {
  const attempt = /^\d+$/.test(rest[0] ?? "") ? `&attempt=${rest[0]}` : "";
  const { record: r, attempt: n, turns } = await call<Detail>(`challenge/${id}?x=1${attempt}${rest.includes("--raw") ? "&raw=1" : ""}`);
  console.log(`${r.id}: ${r.status}, attempt ${r.attempt}, branch ${r.branch}, commits ${r.commits.join(" ") || "none"}\nFiles: ${r.files.join(", ")}\n\nBrief:\n${r.brief}\n\nSummary:\n${r.summary}\n\nAttempt ${n}:`);
  for (const t of turns) {
    console.log(`${String(t.phase).padEnd(11)} ${t.turn ?? ""} [${t.by ?? ""}] ${t.did?.join("; ") ?? ""}`);
    if (rest.includes("--raw")) console.log(`${String(t.reply ?? "")}\n--> ${String(t.result ?? "")}\n`);
  }
  for (const c of r.checks) console.log(`${c.ok ? "ok  " : "FAIL"} ${c.name}: ${c.detail}`);
  for (const d of r.diagnoses) console.log(`\nDiagnosis of attempt ${d.attempt} by ${d.by}: ${d.text}`);
  for (const v of r.reviews) console.log(`\nReview by ${v.by}: ${v.verdict}. ${v.notes}`);
} else if (["accept", "return", "fail", "authorise"].includes(command)) {
  const by = option("by");
  const notes = option("notes");
  if (!id || !by || !notes) throw new Error("A review needs the challenge, --by and --notes.");
  let commit: string | undefined;
  if (command === "accept") {
    const { record } = await call<Detail>(`challenge/${id}`);
    const sha = record.commits.at(-1);
    if (record.status !== "submitted" || !sha) throw new Error(`${id} is ${record.status}; only submitted work can be accepted.`);
    if (git("status", "--porcelain", "--untracked-files=no")) throw new Error("Commit or put away your own changes first, so hers stay separate.");
    git("cherry-pick", sha);
    commit = git("rev-parse", "HEAD");
    console.log(`Her commit is on this branch as ${commit}.`);
  }
  const scores = Object.fromEntries(option("scores").split(",").filter(Boolean).map((p) => p.split("=")).map(([k, v]) => [k, Number(v)]));
  const verdict = { accept: "accepted", return: "returned", fail: "failed", authorise: "authorised" }[command];
  const result = await call<{ reason: string }>(`review/${id}`, { verdict, by, notes, commit, ...(option("attempts") ? { attempts: Number(option("attempts")) } : {}), ...(Object.keys(scores).length ? { scores } : {}) });
  console.log(result.reason);
} else throw new Error("Use status, show, accept, return, fail or authorise.");
