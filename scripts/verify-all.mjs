/**
 * Run every scripts/verify-*.ts, the way GitHub does.
 *
 *   node scripts/verify-all.mjs            all of them
 *   node scripts/verify-all.mjs memory     only names containing "memory"
 *   node scripts/verify-all.mjs --list     what would run, and what would not
 *
 * A script that needs a real account, a paid model or a write to GitHub is not
 * run here, and is never passed over in silence: it is named, with the reason
 * and the variable that turns it on. Everything else must pass.
 */
import { spawn } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** script → what it needs, and the variable by which a person asks for it. */
export const LIVE = {
  "agentic": { needs: "a real model; spends a few calls", enable: "LELU_VERIFY_LIVE" },
  "github-bridge": { needs: "to write a real branch to GitHub", enable: "LELU_VERIFY_GITHUB_WRITE" },
  "interface": { needs: "a real model; spends about five turns", enable: "LELU_VERIFY_LIVE" },
  "kimi-fireworks": { needs: "a paid Fireworks key", enable: "LELU_VERIFY_LIVE" },
  "provider-credentials": { needs: "real provider keys and a running server", enable: "LELU_VERIFY_LIVE" },
  "usage-supabase": { needs: "a real Supabase project and two test users", enable: "LELU_VERIFY_USERS" },
};

/** Scripts that are more than one process. Each argument list runs in turn; `{tmp}` is a fresh directory. */
export const PHASES = {
  "offline-recovery": [["{tmp}/store.json", "write"], ["{tmp}/store.json", "read"]],
};

export const scripts = () =>
  readdirSync("scripts").map((file) => /^verify-(.+)\.ts$/.exec(file)?.[1]).filter(Boolean).sort();

const TIMEOUT_MS = 5 * 60_000;
const CONCURRENCY = 4;
const github = Boolean(process.env.GITHUB_ACTIONS);

const runOnce = (name, args) => new Promise((resolve) => {
  const child = spawn("bun", ["run", `scripts/verify-${name}.ts`, ...args], { stdio: ["ignore", "pipe", "pipe"], detached: true });
  let output = "";
  child.stdout.on("data", (data) => (output += data));
  child.stderr.on("data", (data) => (output += data));
  // The whole group: some scripts start a server of their own.
  const stop = () => { try { process.kill(-child.pid, "SIGKILL"); } catch { /* already gone */ } };
  const timer = setTimeout(() => { output += `\nstopped after ${TIMEOUT_MS / 1000}s\n`; stop(); }, TIMEOUT_MS);
  child.on("error", (error) => { clearTimeout(timer); resolve({ code: 1, output: `${output}\n${error.message}` }); });
  child.on("exit", (code) => { clearTimeout(timer); stop(); setTimeout(() => resolve({ code: code ?? 1, output }), 50); });
});

async function run(name) {
  const tmp = mkdtempSync(path.join(os.tmpdir(), `lelu-verify-${name}-`));
  const started = Date.now();
  let code = 0;
  let output = "";
  for (const args of PHASES[name] ?? [[]]) {
    const result = await runOnce(name, args.map((arg) => arg.replace("{tmp}", tmp)));
    output += result.output;
    code = result.code;
    if (code !== 0) break;
  }
  rmSync(tmp, { recursive: true, force: true });
  return { name, code, output, seconds: Math.round((Date.now() - started) / 1000) };
}

async function main() {
  const args = process.argv.slice(2);
  const filter = args.find((arg) => !arg.startsWith("--"));
  const chosen = scripts().filter((name) => !filter || name.includes(filter));
  const skipped = chosen.filter((name) => LIVE[name] && !process.env[LIVE[name].enable]);
  const queue = chosen.filter((name) => !skipped.includes(name));
  for (const name of skipped) {
    const text = `not run: needs ${LIVE[name].needs}. Set ${LIVE[name].enable} to run it.`;
    console.log(github ? `::notice file=scripts/verify-${name}.ts::${text}` : `NOT RUN  ${name} — ${text}`);
  }
  if (args.includes("--list")) return void console.log(queue.join("\n"));

  const total = queue.length;
  const failed = [];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    for (let name = queue.shift(); name; name = queue.shift()) {
      const result = await run(name);
      const ok = result.code === 0;
      if (!ok) failed.push(name);
      const line = `${ok ? "PASS" : "FAIL"}  ${name} (${result.seconds}s)`;
      if (github) {
        console.log(`::group::${line}\n${result.output}\n::endgroup::`);
        if (!ok) console.log(`::error file=scripts/verify-${name}.ts::exit ${result.code}`);
      } else {
        console.log(ok ? line : `${line}\n${result.output.split("\n").slice(-40).join("\n")}`);
      }
    }
  }));
  console.log(`\n${total - failed.length}/${total} passed, ${skipped.length} not run${failed.length ? `. Failed: ${failed.join(", ")}` : ""}`);
  process.exit(failed.length || total === 0 ? 1 : 0);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) await main();
