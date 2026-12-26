/**
 * LÉLU — check the agent society on the REAL server.
 *
 *   npx tsx scripts/verify-agent-society.ts [--engineering] [--json out.json]
 *
 * Starts server.ts on a spare port with its own temporary directory, lets
 * the society work at a fast pace, kills the process without warning in
 * the middle of a job, starts it again, and compares. Then it adds an
 * agent, stops and restarts everything, and tries the controls without
 * permission. Nothing touches the real society and no model is called.
 * `--engineering` also waits for one real repair in an isolated copy
 * (about two minutes: it typechecks the whole project).
 */

import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { GENESIS_HASH, verifyChain } from "../src/core/society/ledger";
import type { SocietyEvent, SocietyState } from "../src/core/society/contract";
import type { SocietyView } from "../src/core/society/view";

const args = process.argv.slice(2);
const engineering = args.includes("--engineering");
const out = args.includes("--json") ? args[args.indexOf("--json") + 1] : null;
const dir = mkdtempSync(path.join(os.tmpdir(), "lelu-society-check-"));
const port = 20_000 + Math.floor(Math.random() * 20_000);
const base = `http://127.0.0.1:${port}/api/society`;
const token = "society-check";
const results: Array<{ check: string; ok: boolean; detail: string }> = [];
let child: ChildProcess | null = null;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const check = (name: string, ok: boolean, detail: string): void => {
  results.push({ check: name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: ${detail}`);
};

function start(): void {
  // The production runtime is bun; Node with tsx runs the same file.
  const bun = [path.join(os.homedir(), ".bun/bin/bun"), "/usr/local/bin/bun"].find(existsSync);
  const [cmd, argv] = bun ? [bun, ["run", "server.ts"]] : [process.execPath, ["--import", "tsx", "server.ts"]];
  child = spawn(cmd, argv, {
    env: { ...process.env, PORT: String(port), HOST: "127.0.0.1", LELU_RUNTIME_STORE: path.join(dir, "runtime.json"), LELU_SOCIETY_DIR: path.join(dir, "society"), LELU_SOCIETY_PACE: "0.02", LELU_SOCIETY_TICK_MS: "150", LELU_SOCIETY_SIM_MS: "500", LELU_SOCIETY_MODEL_CALLS_PER_DAY: "0", LELU_SOCIETY_ENGINEERING: engineering ? "on" : "off", LELU_ENGINEER_TOKEN: token, LELU_SOCIETY: "on" },
    stdio: "ignore",
  });
}
async function view(): Promise<SocietyView | null> {
  try {
    const v = (await (await fetch(`${base}/state`)).json()) as SocietyView;
    return v.available ? v : null;
  } catch {
    return null;
  }
}
async function until(what: string, seconds: number, ok: (v: SocietyView) => boolean): Promise<SocietyView> {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    const v = await view();
    if (v && ok(v)) return v;
    await sleep(100);
  }
  throw new Error(`Waited ${seconds} s for: ${what}`);
}
const stop = (signal: NodeJS.Signals): Promise<void> =>
  new Promise((done) => {
    if (!child || child.exitCode !== null || child.signalCode) return done();
    child.once("exit", () => done());
    child.kill(signal);
  });
/** The runtime's file store keeps each value as JSON text. */
const saved = (): SocietyState => JSON.parse((JSON.parse(readFileSync(path.join(dir, "society/state.json"), "utf8")) as { values: { value: string } }).values.value) as SocietyState;
const ledger = (): SocietyEvent[] => {
  const folder = path.join(dir, "society/ledger");
  return readdirSync(folder).sort().flatMap((f) => readFileSync(path.join(folder, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as SocietyEvent));
};
const post = (route: string, body: unknown, auth = true) => fetch(`${base}/${route}`, { method: "POST", headers: { "content-type": "application/json", ...(auth ? { "x-lelu-token": token } : {}) }, body: JSON.stringify(body) });

try {
  start();
  const first = await until("work under way in the first region", 60, (v) => v.totals.completed >= 12 && v.work.some((w) => w.status === "active" && w.steps.total > 1));
  check("Works with nobody connected", true, `${first.totals.completed} pieces of work finished by ${first.agents.filter((a) => a.completed).length} agents; nobody asked for any of it`);

  await stop("SIGKILL");
  const atDeath = saved();
  const unfinished = Object.values(atDeath.work).filter((w) => w.status === "active");
  start();
  const second = await until("the second start", 60, (v) => v.boots === 2 && v.mode === "leader");
  const record = second.recoveries.at(-1)!;
  check("Killed without warning, continues", !record.clean && unfinished.every((w) => record.resumedWork.includes(w.id)), `${unfinished.length} unfinished: ${unfinished.map((w) => w.title).join("; ") || "none"}; all resumed`);
  check("Identities and history kept", Object.keys(atDeath.agents).every((k) => second.agents.some((a) => a.key === k && a.completed >= atDeath.agents[k].completed)), `${second.agents.length} agents, the same ones`);
  const after = await until("the cut-off work finished", 60, (v) => unfinished.every((w) => v.work.find((x) => x.id === w.id)?.status === "done"));
  check("The interrupted work was finished", true, `${after.totals.completed} finished in all, ${after.totals.duplicatesPrevented} repeats prevented`);

  const agent = { id: "0a1b2c3d-0000-4000-8000-00000000c0de", name: "Verification Newcomer", role: "Steward", description: "Added while the society was running.", tools: ["sketch"], capabilities: ["checking"], createdAt: Date.now(), updatedAt: Date.now() };
  // 401/403: not signed in, or not the owner. 503: no login service on this host, so nobody can prove who they are.
  const isRefusal = (r: Response): boolean => [401, 403, 503].includes(r.status);
  const refused = await post("agents", { agents: [agent] }, false);
  check("A stranger cannot add an agent", isRefusal(refused), `HTTP ${refused.status}`);
  await post("agents", { agents: [agent] });
  const joined = await until("the new agent working and mentored", 90, (v) => (v.agents.find((a) => a.key === agent.id)?.completed ?? 0) > 0 && v.relationships.some((r) => (r.a === agent.id || r.b === agent.id) && r.kinds.includes("mentorship")));
  check("A new agent joins by itself", true, `${joined.agents.find((a) => a.key === agent.id)!.completed} finished, ${joined.relationships.filter((r) => r.a === agent.id || r.b === agent.id).length} relationships`);

  const denied = await post("control", { kind: "emergency-stop" }, false);
  check("A stranger cannot stop it", isRefusal(denied) && !(await view())!.emergency, `HTTP ${denied.status}`);
  await post("control", { kind: "emergency-stop", reason: "check" });
  const stopped = (await view())!;
  await sleep(1500);
  const still = (await view())!;
  check("Emergency stop holds", !!still.emergency && still.seq === stopped.seq, `no event in 1.5 s at a pace of several a second`);
  await post("control", { kind: "resume-all" });

  if (engineering) {
    const v = await until("a repair waiting for the owner", 300, (x) => x.approvals.some((a) => a.permission === "engineering.apply"));
    const approval = v.approvals.find((a) => a.permission === "engineering.apply")!;
    const patch = (await (await fetch(`${base}/patch/${approval.ref!.slice(6)}`, { headers: { "x-lelu-token": token } })).json()) as { patch: string };
    check("Real repair, tested, waiting for the owner", /^--- a\//m.test(patch.patch), approval.title);
  }

  await stop("SIGTERM");
  start();
  const third = await until("the third start", 60, (v) => v.boots === 3 && v.mode === "leader");
  check("A normal stop is clean", third.recoveries.at(-1)!.clean && third.agents.some((a) => a.key === agent.id), "saved, lock released, the new agent still there");
  await stop("SIGTERM");
  const events = ledger();
  const chain = verifyChain(events as never, { seq: 0, hash: GENESIS_HASH });
  check("One unbroken ledger over three processes", chain.ok, `${events.length} events, each sealed by the one before`);
  const done = events.filter((e) => e.type === "work.completed").map((e) => e.workId);
  check("Nothing finished twice", new Set(done).size === done.length, `${done.length} completions, all different`);
  const crashed = events.filter((e) => /TypeError|is not a function|is not an object|is not iterable|Cannot read|is not defined/.test(e.text));
  check("No fault hidden behind a retry", crashed.length === 0, crashed[0]?.text ?? "none in the ledger");
  const lessons = events.filter((e) => e.type === "knowledge.shared" && e.subject === agent.id).length;
  check("The newcomer was taught once, not repeatedly", lessons === 1, `${lessons} lesson${lessons === 1 ? "" : "s"} sent`);
  check("Counters equal the ledger", saved().totals.completed === done.length, `${saved().totals.completed} counted, ${done.length} recorded`);
} catch (error) {
  check("Ran to the end", false, error instanceof Error ? error.message : String(error));
} finally {
  await stop("SIGKILL");
  rmSync(dir, { recursive: true, force: true });
}
if (out) writeFileSync(out, `${JSON.stringify(results, null, 2)}\n`);
process.exit(results.every((r) => r.ok) ? 0 : 1);
