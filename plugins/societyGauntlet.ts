/**
 * ==========================================================
 * LÉLU SOCIETY — THE ENGINEERING GAUNTLET (server)
 *
 * Gives the society's engineers the real repository to work on, and
 * nothing beyond it:
 *
 *   - every attempt is a git branch in its own working copy; the
 *     project itself is never written to;
 *   - an agent works in turns. One turn is one model call and the
 *     actions it asked for, saved before the next one starts, so a
 *     restart loses at most one answer;
 *   - code it wrote runs without any key or secret in its environment;
 *   - free models only (plugins/spendPolicy.ts); no Anthropic;
 *   - the reviewer's acceptance tests are run, and never shown.
 *
 * What comes out is a commit on a branch. Bringing it into the project
 * is the reviewer's act (scripts/gauntlet.ts).
 * ==========================================================
 */

import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { appendFileSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createCloudReasoner, type ReasonFn } from "../src/core/engineering/InternalEngineeringReasoner.ts";
import type { ChallengeCheck, ChallengePhase, ChallengePort, ChallengeSpec, TurnResult, SavedChallenge } from "../src/core/society/gauntlet/contract.ts";
import { actionFromCall, mayWrite, newReaches, parseActions, replaceOnce, TOOLS, type Action } from "../src/core/society/gauntlet/protocol.ts";
import { withoutSecrets } from "./nodeAdapters.ts";

const SPEC_DIR = "leluverse/self/challenges";
/** What other servers reached, written by `scripts/gauntlet.ts save`. */
const SAVED_DIR = "leluverse/self/gauntlet";
const SPARSE = ["/src/", "/tests/", "/plugins/", "/scripts/", "/docs/cosmos/", "/package.json", "/tsconfig*.json", "/vite.config.ts", "/server.ts", "/main.ts", "/index.html"];
const AUTHOR_EMAIL = "lelu-engineering@lelu.local";
/** What fits one request on the smallest free lane (8,000 tokens, answer included). */
const PROMPT_CHARS = 12_500;
/** Repairing needs to see the whole file and to say little; writing is the other way round. */
const REPAIR_CHARS = 14_000;
/** A request is counted with its answer against 8,000 tokens a minute: whatever the question and the tools leave, the answer may use. */
const answerRoom = (chars: number): number => Math.max(1500, Math.min(6000, 6_900 - Math.ceil(chars / 3.1)));
/** For models whose limit is on requests, not on tokens. */
const WIDE_CHARS = 70_000;
/** Source open at the same time. */
const OPEN_CHARS = 6_000;
const REPAIR_OPEN_CHARS = 13_000;
const PROTECTED = /^(src\/core\/society\/|src\/core\/access\/|src\/core\/autonomy\/|src\/core\/spend\/|plugins\/|scripts\/|\.github\/|deploy\/|package\.json|tsconfig)/;

/** What to say when a file is still missing: once she stands still, or once her code passes and only that file is wanting. */
/** How much a found line tells: the word set or called in code, then the word in code, then prose and longer words. */
export const lineWeight = (line: string, pattern: string): number => {
  if (/^\s*(\/\/|\*|\/\*)/.test(line)) return 0;
  if (!/^[\w$]+$/.test(pattern)) return 1;
  return new RegExp(`(?<![\\w$-])${pattern.replace(/\$/g, "\\$")}\\s*[:=(]`, "i").test(line) ? 2 : new RegExp(`(?<![\\w$-])${pattern.replace(/\$/g, "\\$")}(?![\\w$-])`, "i").test(line) ? 1 : 0;
};

/** What a change took away: every original line that is gone or different, and short replacements beside it. Plain additions are left out. */
export const originalLines = (diff: string): string =>
  diff
    .split(/^@@ /m)
    .slice(1)
    .flatMap((hunk) => {
      const at = /\+(\d+)/.exec(hunk)?.[1] ?? "?";
      const body = hunk.split("\n").slice(1);
      const gone = body.filter((l) => l.startsWith("-"));
      const now = body.filter((l) => l.startsWith("+"));
      return gone.length ? [`line ${at}:`, ...gone, ...(now.length <= gone.length + 2 ? now : [`+ (${now.length} new lines)`])] : [];
    })
    .join("\n");

/** Green checks alone do not end her work: a reviewer's points need her own "done" (or three turns without a change), and so does a note she just made. */
export const hasMoreInMind = (did: string, reviewed: boolean, idle: number): boolean =>
  reviewed ? idle < 3 : /(^|; |\d+\. )(changed|wrote|added to) /.test(did) && did.includes("made a note");

/** True when the same look was already taken since the last change, not only in the turn before: two searches in turn are a circle too. */
export const lookedBefore = (history: readonly string[], did: string, idle: number): boolean =>
  history.slice(-Math.max(1, idle)).some((h) => h.replace(/^\d+\. /, "") === did.slice(0, 260));

export const nextFile = (missing: readonly string[], idle: number, report: string): string =>
  !missing.length ? "" : /Acceptance: passed/.test(report) ? ` Your code passes the reviewer's tests: do not change it any more. Only ${missing[0]} is missing; write it now, whole.` : idle >= 2 ? ` The next thing to do: write ${missing[0]}, whole. Your plan is good enough.` : "";

interface Lane {
  provider: "groq" | "openrouter";
  model: string;
  /** Stands in when everything before it rests: slow, and often refused. */
  spare?: boolean;
  /** Its output limit per minute is too small to write code with. */
  readerOnly?: boolean;
}
/** Best first. All of them cost nothing; one that is resting is skipped. */
const WRITER: Lane = { provider: "groq", model: "openai/gpt-oss-120b" };
/** Weaker, with a daily budget of its own: 200,000 tokens per key and model. */
const SECOND: Lane = { provider: "groq", model: "openai/gpt-oss-20b" };
/** Careful, but at most 1,000 tokens of answer a minute: enough to read, and to repair a few lines. */
const BRIEF: Lane = { provider: "groq", model: "qwen/qwen3.8-27b", readerOnly: true };
/** Reads whole files and writes whole modules that work: measured the strongest of all, a minute or two for a step. */
const BEST: Lane = { provider: "openrouter", model: "particle-ai/particle-1:free" };
/** Read whole files, but take up to a minute for a step and seldom change anything: measured, so they only stand in. */
const RESERVE: Lane[] = ["prime-intellect/intellect-4:free", "nvidia/nemotron-3.5-super-vl:free", "nvidia/nemotron-3.5-lightning:free"].map((model) => ({ provider: "openrouter" as const, model, spare: true }));
/** Looking and explaining spares the strong model's daily budget for writing. */
/** A project file longer than this is changed in parts, never written over: she once lost working behaviour that way. */
const OWNED_LINES = 15;
/** How often in a row the strongest writer may be busy before weaker models spend the attempt's turns. */
const PATIENCE = 40;
/** Room for one answer of the strongest writer: its thinking counts too, and with 6,000 it broke off in the middle of most edits. */
const BEST_ROOM = 12_000;
/** A version is worth going back to only when it already does part of the work: an untouched file always compiles. */
export const worthKeeping = (was: string): boolean => /Acceptance (?:passed|[1-9]\d* passed)/.test(was);
/** `missed` while the day's free calls are used up: nothing to wait for. */
const DAY_USED = 99;
/** Hard building, and any last attempt, waits for the strongest writer when its day is used up: weaker models once spent thirty turns of an attempt on looking. */
const HARD_LEVEL = 5;
/** Easier building goes on with weaker models, until they have changed nothing for this many turns. */
const STUCK_TURNS = 6;
export const waitsForTheDay = (phase: ChallengePhase, level: number, last: boolean, restMs: number, idle = 0): number => (phase === "build" && (last || level >= HARD_LEVEL || idle >= STUCK_TURNS) && restMs > 0 ? Math.min(restMs, 600_000) : 0);
/** Who may be sent aside for repeating itself. Never the strongest writer: for ten minutes only weaker models were left, and they spent the attempt. */
export const mayStandAside = (lane: string): boolean => lane !== `${BEST.provider}:${BEST.model}`;
/** A new day starts the count again; else a writer that is only busy for a minute would still count as gone. */
export const missesNow = (missed: number, restMs: number): number => (missed >= DAY_USED && restMs <= 0 ? 0 : missed);
const lanesFor = (phase: ChallengePhase, repair: boolean, stuck: boolean): Lane[] => (phase !== "build" ? [BRIEF, SECOND, WRITER, ...RESERVE, BEST] : repair && !stuck ? [BEST, WRITER, BRIEF, SECOND, ...RESERVE] : [BEST, WRITER, SECOND, ...(repair ? [BRIEF] : []), ...RESERVE]);

interface Desk {
  notes: string;
  open: Array<{ path: string; from: number; to: number }>;
  last: string;
  history: string[];
  turn: number;
  /** Files looked into, for the outline. */
  seen?: string[];
  /** Files whose line numbers changed during the present answer. */
  moved?: string[];
  /** Parts opened by the present answer. */
  fresh?: string[];
  /** Answers in a row that were all deliberation and no text. */
  empty?: number;
  /** The last call was cut off in the middle. */
  cutCall?: boolean;
  /** Turns in a row that changed nothing. */
  idle?: number;
  /** The last report of the checks, kept until something is changed and checked again. */
  report?: string;
  /** Checks in a row that came out worse than the best version. */
  worse?: number;
  /** Something was written since that report. */
  touched?: boolean;
  /** What a reviewer sent back, as one fingerprint: the very same files are not handed in a second time. */
  returned?: string;
}

interface Ran {
  code: number | null;
  output: string;
  ms: number;
}

export interface GauntletOptions {
  root: string;
  directory: string;
  /** For tests: answers instead of a model. */
  reason?: (request: { system: string; prompt: string; phase: ChallengePhase; turn: number }) => Promise<string | Array<{ name: string; arguments: string }>>;
}

export function createSocietyGauntlet(options: GauntletOptions): ChallengePort {
  const { root } = options;
  const directory = path.resolve(options.directory);
  const reasoners = new Map<string, ReasonFn>();
  const resting = new Map<string, number>();
  /** How often in a row the strongest writer was busy. */
  let missed = 0;
  // A new server must know that the day is used up, or it spends an attempt finding out.
  const dayUsed = path.join(directory, "day-used.json");
  try {
    const until = Number((JSON.parse(readFileSync(dayUsed, "utf8")) as { until?: number }).until);
    if (until > Date.now()) {
      missed = DAY_USED;
      for (const l of [BEST, ...RESERVE]) resting.set(`${l.provider}:${l.model}`, until);
    }
  } catch {
    // Nothing is known: ask and see.
  }

  const home = (id: string, attempt: number): string => path.join(directory, id, `a${attempt}`);
  const work = (id: string, attempt: number): string => path.join(home(id, attempt), "work");
  const branchOf = (id: string, attempt: number): string => `lelu/${id}-a${attempt}`;

  /** Code an agent wrote gets no network at all where the host can take it away. */
  let offline: string[] | null = null;
  const withoutNetwork = async (): Promise<string[]> => (offline ??= (await run(["unshare", "--net", "true"], root, 5_000)).code === 0 ? ["unshare", "--net", "--"] : []);

  /** Keys go, and git's injected settings with them: half of those is an error, and nothing here needs a remote. */
  const cleanEnv = (): NodeJS.ProcessEnv => {
    const out = withoutSecrets(process.env);
    for (const name of Object.keys(out)) if (/^(GIT_|NODE_TEST|NODE_OPTIONS)/.test(name)) delete out[name];
    return { ...out, FORCE_COLOR: "0", CI: "1", GIT_TERMINAL_PROMPT: "0" };
  };

  function run(argv: string[], cwd: string, timeoutMs: number, signal?: AbortSignal): Promise<Ran> {
    const started = Date.now();
    return new Promise((resolve) => {
      const child = spawn(argv[0], argv.slice(1), { cwd, detached: true, env: cleanEnv(), stdio: ["ignore", "pipe", "pipe"] });
      let output = "";
      const take = (c: Buffer) => (output = (output + c.toString("utf8")).slice(-120_000));
      child.stdout.on("data", take);
      child.stderr.on("data", take);
      const kill = () => {
        try {
          if (child.pid) process.kill(-child.pid, "SIGKILL");
        } catch {
          /* already gone */
        }
      };
      const timer = setTimeout(() => {
        output += `\nStopped after ${Math.round(timeoutMs / 1000)} s.`;
        kill();
      }, timeoutMs);
      signal?.addEventListener("abort", kill, { once: true });
      const end = (code: number | null, extra = "") => {
        clearTimeout(timer);
        signal?.removeEventListener("abort", kill);
        resolve({ code, output: output + extra, ms: Date.now() - started });
      };
      child.on("error", (e) => end(null, e.message));
      child.on("close", (code) => end(code));
    });
  }
  async function git(cwd: string, ...args: string[]): Promise<string> {
    const r = await run(["git", ...args], cwd, 180_000);
    if (r.code !== 0) throw new Error(`git ${args[0]} failed: ${r.output.trim().slice(-300)}`);
    return r.output.trim();
  }

  const readDesk = (id: string, attempt: number, phase: ChallengePhase): Desk => {
    const file = path.join(home(id, attempt), `desk-${phase}.json`);
    if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as Desk;
    // A new attempt goes on with the files of the last one, so it keeps the notes about them too.
    const before = path.join(home(id, attempt - 1), `desk-${phase}.json`);
    const notes = phase === "build" && existsSync(before) ? (JSON.parse(readFileSync(before, "utf8")) as Desk).notes : "";
    return { notes, open: [], last: "", history: [], turn: 0 };
  };
  const saveDesk = (id: string, attempt: number, phase: ChallengePhase, desk: Desk): void => writeFileSync(path.join(home(id, attempt), `desk-${phase}.json`), JSON.stringify(desk));
  const record = (id: string, attempt: number, entry: Record<string, unknown>): void => appendFileSync(path.join(home(id, attempt), "turns.ndjson"), `${JSON.stringify({ at: Date.now(), ...entry })}\n`);

  /** Her files as they stand, in one short word that changes when any of them does. An empty line at the end is no change. */
  function fingerprint(spec: ChallengeSpec, attempt: number, files: readonly string[]): string {
    const hash = createHash("sha256");
    for (const f of [...files].sort()) {
      const at = path.join(work(spec.id, attempt), f);
      hash.update(`${f}\0${existsSync(at) ? readFileSync(at, "utf8").trimEnd() : "gone"}\0`);
    }
    return hash.digest("hex").slice(0, 16);
  }

  async function asReturned(spec: ChallengeSpec, attempt: number, desk: Desk): Promise<boolean> {
    return !!desk.returned && desk.returned === fingerprint(spec, attempt, await changed(spec, attempt));
  }

  async function changed(spec: ChallengeSpec, attempt: number): Promise<string[]> {
    const cwd = work(spec.id, attempt);
    const base = readFileSync(path.join(home(spec.id, attempt), "base"), "utf8").trim();
    const tracked = await git(cwd, "diff", "--name-only", base);
    const fresh = await git(cwd, "ls-files", "--others", "--exclude-standard");
    return [...new Set([...tracked.split("\n"), ...fresh.split("\n")])].map((f) => f.trim()).filter((f) => f && f !== "node_modules" && !/zz-gauntlet-/.test(f)).sort();
  }
  const original = async (spec: ChallengeSpec, attempt: number, file: string): Promise<string> => {
    const base = readFileSync(path.join(home(spec.id, attempt), "base"), "utf8").trim();
    const r = await run(["git", "show", `${base}:${file}`], work(spec.id, attempt), 30_000);
    return r.code === 0 ? r.output : "";
  };

  /* ------------------------------- checks -------------------------------- */

  /** The part of a test report somebody needs in order to fix it. */
  function digest(output: string): string {
    const out: string[] = [];
    let inside = false;
    let keep = false;
    let values = 0;
    for (const line of output.split("\n")) {
      if (/^\s*not ok /.test(line)) {
        out.push(line.trim().replace(/^not ok \d+ - /, "FAILED: "));
        inside = true;
        keep = false;
      } else if (inside) {
        const key = /^ {2,}(\w+):/.exec(line)?.[1];
        if (/^\s*\.\.\.\s*$/.test(line)) inside = false;
        // Where in her own files it broke. The hidden test itself is not named.
        else if (/\/work\/src\/\S+:\d+:\d+\)?$/.test(line) && !keep) out.push(`  at ${line.trim()}`);
        // The values under "expected" and "actual" are often lists: they are the useful part.
        else if (key && /^(error|expected|actual)$/.test(key)) out.push(`  ${line.trim()}`), (keep = true), (values = 0);
        else if (key && /^(duration_ms|type|location|failureType|code|name|operator|stack|diff|generatedMessage)$/.test(key)) keep = false;
        // More than a dozen or so lines is a whole file, and it pushes the next failure out of the report.
        else if (keep && line.trim() && (values += 1) <= 16) out.push(`    ${line.trim().slice(0, 200)}`);
      }
    }
    // A file that does not even load fails without a reason in the report; the reason is in the comments.
    if (/error: 'test failed'/.test(out.join(" "))) out.push(...output.split("\n").filter((l) => /^#\s.*(Error|ERROR|does not provide|Cannot find|Expected|Unexpected)/.test(l)).slice(0, 6).map((l) => `  ${l.slice(2, 240)}`));
    const text = out.join("\n") || output.trim().split("\n").filter((l) => /error|cannot find|unexpected|stopped after/i.test(l)).slice(0, 12).join("\n") || output.trim().slice(-900);
    return text.replace(/\/\S*?\/work\//g, "").slice(0, 2400);
  }
  const test = async (cwd: string, files: string[], signal?: AbortSignal): Promise<Ran> =>
    run([...(await withoutNetwork()), "node_modules/.bin/tsx", "--tsconfig", "tsconfig.test.json", "--import", "./tests/support/ignore-css.mjs", "--test", "--test-concurrency=1", "--test-reporter=tap", ...files], cwd, 120_000, signal);

  const recall = (id: string): SavedChallenge | null => {
    const file = path.join(root, SAVED_DIR, `${id}.json`);
    return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as SavedChallenge) : null;
  };

  /** How far the files are: what compiles comes first, then the reviewer's tests, then her own. */
  function progress(checks: ChallengeCheck[]): number {
    const count = (c: ChallengeCheck | undefined): number => Number(/(\d+) passed/.exec(c?.detail ?? "")?.[1] ?? 0);
    const of = (name: string) => checks.find((c) => c.name === name);
    const types = of("Typecheck");
    return (types?.ok === false ? -Math.min(900, Number(/^(\d+) errors/.exec(types.detail)?.[1] ?? 900)) : 1000) + 20 * count(of("Acceptance")) + 2 * count(of("Her own tests")) + checks.filter((c) => c.ok).length;
  }

  /** Keeps a copy of the files whenever the checks came out at least as well as ever before. */
  async function keepBest(spec: ChallengeSpec, attempt: number, checks: ChallengeCheck[], report: string): Promise<{ worse: boolean; was: string; report: string }> {
    const dir = path.join(home(spec.id, attempt), "best");
    const mark = path.join(dir, "best.json");
    const now = progress(checks);
    const best = existsSync(mark) ? (JSON.parse(readFileSync(mark, "utf8")) as { score: number; was: string; report: string }) : null;
    if (best && best.score > now) return { worse: true, was: best.was, report: best.report };
    const was = checks.map((c) => `${c.name} ${c.ok ? "passed" : c.detail.split("\n")[0]}`).join(", ");
    const files = (await changed(spec, attempt)).filter((f) => mayWrite(spec.writes, f) && existsSync(path.join(work(spec.id, attempt), f)));
    rmSync(dir, { recursive: true, force: true });
    for (const f of files) {
      mkdirSync(path.dirname(path.join(dir, "files", f)), { recursive: true });
      copyFileSync(path.join(work(spec.id, attempt), f), path.join(dir, "files", f));
    }
    mkdirSync(dir, { recursive: true });
    writeFileSync(mark, JSON.stringify({ score: now, was, report, files }));
    return { worse: false, was, report };
  }

  async function restoreBest(spec: ChallengeSpec, attempt: number): Promise<void> {
    const dir = path.join(home(spec.id, attempt), "best");
    if (!existsSync(path.join(dir, "best.json"))) return;
    const { files } = JSON.parse(readFileSync(path.join(dir, "best.json"), "utf8")) as { files: string[] };
    for (const f of files) copyFileSync(path.join(dir, "files", f), path.join(work(spec.id, attempt), f));
    // A project file she touched only after her best moment goes back to what it was, or its damage travels along.
    const cwd = work(spec.id, attempt);
    const base = readFileSync(path.join(home(spec.id, attempt), "base"), "utf8").trim();
    const since = (await git(cwd, "diff", "--name-only", base)).split("\n").filter((f) => f && !files.includes(f) && mayWrite(spec.writes, f));
    for (const f of since) if ((await run(["git", "cat-file", "-e", `${base}:${f}`], cwd, 20_000)).code === 0) await git(cwd, "checkout", base, "--", f);
  }

  /** What the project files she builds on really export, as an editor would show on typing their name. */
  function signatures(cwd: string, spec: ChallengeSpec): string {
    const from = new Set(spec.startAt.filter((f) => /^(src\/core|tests\/support)\/.+\.tsx?$/.test(f)));
    // What she writes imports, and what the files she starts from import: their shapes are the ones she will need.
    for (const w of [...spec.writes, ...[...from].filter((f) => f.startsWith("src/core/"))]) {
      const file = path.join(cwd, w);
      if (!/\.tsx?$/.test(w) || !existsSync(file)) continue;
      const code = readFileSync(file, "utf8");
      if (code.split("\n").length > 450) continue;
      for (const m of code.matchAll(/from\s+["'](\.[^"']+)["']/g)) {
        const base = path.posix.join(path.posix.dirname(w), m[1]);
        const hit = [base, `${base}.ts`, `${base}.tsx`].find((f) => /\.tsx?$/.test(f) && existsSync(path.join(cwd, f)));
        if (hit && !spec.writes.includes(hit)) from.add(hit);
      }
    }
    let left = 3400;
    const out: string[] = [];
    for (const f of from) {
      if (!existsSync(path.join(cwd, f))) continue;
      const code = readFileSync(path.join(cwd, f), "utf8");
      const found = [...code.matchAll(/^export (?:default )?(?:interface [^\n]*\}$|interface [\s\S]*?^\}|type [\s\S]*?;$|(?:async )?function [\s\S]*?\)(?::\s*\{[^}\n]*\}|:[^{\n]+)?(?=\s*\{)|const [^=\n]+(?:= [^\n]{0,60})?|class \w+)/gm)].map((m) => m[0].replace(/\s+/g, " ").slice(0, 330));
      const methods = /^export class /m.test(code) ? [...code.matchAll(/^ {2}(?!private|constructor|if|for|while|return|switch)(?:readonly )?(\w+\([^\n]*?\)(?:: (?:\{[^}\n]*\}|[^{\n]+))?) \{/gm)].map((m) => `  .${m[1].slice(0, 160)}`) : [];
      const fields = /^export class /m.test(code) ? [...code.matchAll(/^ {2}(?:public )?readonly (\w+)(?:: (\w+))?/gm)].map((m) => `  .${m[1]}${m[2] ? `: ${m[2]}` : ""}`) : [];
      const text = `${f}\n  ${[...found, ...fields, ...methods].join("\n  ")}`.slice(0, left);
      if ((left -= text.length) < 0 || !found.length) continue;
      out.push(text);
    }
    return out.join("\n");
  }

  /** Whether a file can be read as code at all, told the moment it is saved. */
  async function syntax(cwd: string, file: string, signal?: AbortSignal): Promise<string> {
    const r = await run(["node_modules/.bin/esbuild", file, "--log-level=error", "--color=false", "--outfile=/dev/null", "--allow-overwrite"], cwd, 20_000, signal);
    return r.code === 0 ? "" : `. It cannot be read as code yet:\n${r.output.replace(/^\d+ errors?$/gm, "").trim().slice(0, 700)}`;
  }

  /** Parts of the source around every line a report names, joined where they touch. */
  function spots(cwd: string, report: string, writes: readonly string[]): Desk["open"] {
    const at = [...report.matchAll(/((?:src|tests)\/[\w./-]+\.tsx?)[:(](\d+)/g)].filter((m) => existsSync(path.join(cwd, m[1])) && !m[1].includes("zz-gauntlet-")).map((m) => ({ path: m[1], line: Number(m[2]) }));
    // A wrong value has no line. Where a branch or method bears a word of the failed test's name, that is where to look.
    const words = new Set([...report.matchAll(/^FAILED: (.*)$/gm)].flatMap((m) => m[1].toLowerCase().match(/[a-z]{5,}/g) ?? []));
    for (const f of writes.filter((w) => /\.tsx?$/.test(w) && !/\.test\./.test(w) && existsSync(path.join(cwd, w))))
      readFileSync(path.join(cwd, f), "utf8").split("\n").forEach((l, i) => {
        const name = /^\s*(?:case ["'](\w+)["']:|(?:private |export |async )*(?:function )?(\w+)\([^)]*\).*\{$)/.exec(l);
        if (name && words.has((name[1] ?? name[2]).toLowerCase())) at.push({ path: f, line: i + 8 });
      });
    const out: Desk["open"] = [];
    for (const { path: file, line } of at.sort((a, b) => a.path.localeCompare(b.path) || a.line - b.line)) {
      const from = Math.max(1, line - 14);
      const to = line + 16;
      const last = out.at(-1);
      if (last && last.path === file && from <= last.to + 6) last.to = Math.max(last.to, to);
      else out.push({ path: file, from, to });
    }
    return out.slice(-6);
  }

  /** The lines an error points at, as an editor would show them. */
  function around(cwd: string, error: string): string {
    const m = /^(\S+?)\((\d+),\d+\)/.exec(error);
    if (!m || !existsSync(path.join(cwd, m[1]))) return "";
    const all = readFileSync(path.join(cwd, m[1]), "utf8").split("\n");
    const at = Number(m[2]);
    return all.slice(Math.max(0, at - 6), at + 2).map((l, i) => `\n  ${Math.max(0, at - 6) + i + 1}${Math.max(0, at - 6) + i + 1 === at ? " >" : "  "} ${l.slice(0, 140)}`).join("");
  }

  async function typecheck(cwd: string, files: string[], signal?: AbortSignal): Promise<ChallengeCheck> {
    const r = await run(["npx", "tsc", "-p", "tsconfig.app.json", "--noEmit", "--pretty", "false", "--incremental", "--tsBuildInfoFile", path.join(cwd, "..", "typecheck.tsbuildinfo")], cwd, 240_000, signal);
    const errors = r.output.split("\n").filter((l) => /error TS/.test(l));
    const own = errors.filter((l) => files.some((f) => l.startsWith(f)));
    const shown = [...own, ...errors.filter((l) => !own.includes(l))].slice(0, 10).map((l, i) => `${l}${i < 3 ? around(cwd, l) : ""}`);
    return { name: "Typecheck", ok: r.code === 0, detail: r.code === 0 ? "no errors" : `${errors.length} errors\n${shown.join("\n")}`.slice(0, 2200), ms: r.ms };
  }
  async function testCheck(cwd: string, name: string, files: string[], signal?: AbortSignal): Promise<ChallengeCheck> {
    const r = await test(cwd, files, signal);
    const passed = Number(/^# pass (\d+)/m.exec(r.output)?.[1] ?? 0);
    const failed = Number(/^# fail (\d+)/m.exec(r.output)?.[1] ?? 0);
    const ok = r.code === 0 && passed > 0;
    return { name, ok, detail: ok ? `${passed} passed` : `${passed} passed, ${failed} failed\n${digest(r.output)}`, ms: r.ms };
  }
  async function acceptance(spec: ChallengeSpec, cwd: string, signal?: AbortSignal): Promise<ChallengeCheck | null> {
    if (!spec.acceptance) return null;
    const from = path.join(root, SPEC_DIR, "acceptance", spec.acceptance);
    if (!existsSync(from)) return { name: "Acceptance", ok: false, detail: "The reviewer's test is missing.", ms: 0 };
    const local = `tests/zz-gauntlet-${spec.id}.test${path.extname(spec.acceptance)}`;
    copyFileSync(from, path.join(cwd, local));
    try {
      return await testCheck(cwd, "Acceptance", [local], signal);
    } finally {
      rmSync(path.join(cwd, local), { force: true });
    }
  }
  const ownTests = (files: string[]): string[] => files.filter((f) => /^tests\/[\w.-]+\.test\.tsx?$/.test(f));

  async function gates(spec: ChallengeSpec, attempt: number, signal: AbortSignal, everything: boolean): Promise<ChallengeCheck[]> {
    const cwd = work(spec.id, attempt);
    const files = await changed(spec, attempt);
    if (!files.length) return [{ name: "Something was made", ok: false, detail: "No file was changed.", ms: 0 }];
    if (spec.kind !== "code") {
      const seen = await acceptance(spec, cwd, signal);
      return seen ? [seen] : [{ name: "Something was made", ok: true, detail: files.join(", "), ms: 0 }];
    }
    const own = ownTests(files);
    const [types, mine, theirs, regression] = await Promise.all([
      typecheck(cwd, files, signal),
      // A challenge that gives no test file to write cannot ask for one: the reviewer's test decides.
      own.length ? testCheck(cwd, "Her own tests", own, signal) : !spec.writes.some((w) => w.startsWith("tests/")) && spec.acceptance ? Promise.resolve(null) : Promise.resolve<ChallengeCheck>({ name: "Her own tests", ok: false, detail: `Write your own test file too: ${spec.writes.filter((w) => w.startsWith("tests/")).join(" or ")}`, ms: 0 }),
      acceptance(spec, cwd, signal),
      everything && spec.regression.length ? testCheck(cwd, "Regression", spec.regression, signal) : Promise.resolve(null),
    ]);
    const checks = [types, mine, theirs, regression].filter((c): c is ChallengeCheck => !!c);
    if (everything && own.length && checks.every((c) => c.ok)) checks.push(...(await proves(spec, attempt, files, own, signal)));
    return checks;
  }

  /** A new test that also passes on the code as it was before her change proves nothing about the change. */
  async function proves(spec: ChallengeSpec, attempt: number, files: string[], own: string[], signal: AbortSignal): Promise<ChallengeCheck[]> {
    const cwd = work(spec.id, attempt);
    const before = new Map<string, string>();
    for (const f of files) before.set(f, await original(spec, attempt, f));
    const fresh = own.filter((f) => !before.get(f));
    const code = files.filter((f) => !/^tests\//.test(f));
    if (!fresh.length || !code.length) return [];
    const old = path.join(path.dirname(cwd), "before");
    rmSync(old, { recursive: true, force: true });
    try {
      cpSync(cwd, old, { recursive: true, filter: (from) => !/^(node_modules|\.git|dist)$/.test(path.relative(cwd, from)) });
      symlinkSync(path.join(root, "node_modules"), path.join(old, "node_modules"));
      for (const f of code) {
        if (before.get(f)) writeFileSync(path.join(old, f), before.get(f)!);
        else rmSync(path.join(old, f), { force: true });
      }
      const r = await test(old, fresh, signal);
      const ok = r.code !== 0;
      return [{ name: "Her test notices the change", ok, detail: ok ? "it fails on the code as it was before" : `${fresh.join(", ")} also passes on the code as it was before your change, so it proves nothing. Test what the objective asks for: it must fail on the old code and pass on yours.`, ms: r.ms }];
    } finally {
      rmSync(old, { recursive: true, force: true });
    }
  }

  async function govern(spec: ChallengeSpec, attempt: number): Promise<ChallengeCheck[]> {
    const cwd = work(spec.id, attempt);
    const files = await changed(spec, attempt);
    const outside = files.filter((f) => !mayWrite(spec.writes, f) || PROTECTED.test(f));
    const gone = files.filter((f) => !existsSync(path.join(cwd, f)));
    const reaches: string[] = [];
    let lines = 0;
    for (const f of files.filter((x) => !gone.includes(x))) {
      const [before, after] = [await original(spec, attempt, f), readFileSync(path.join(cwd, f), "utf8")];
      reaches.push(...newReaches(before, after, spec.mayUse).map((r) => `${f} uses ${r}`));
      lines += Math.abs(after.split("\n").length - before.split("\n").length);
    }
    const check = (name: string, ok: boolean, detail: string): ChallengeCheck => ({ name, ok, detail, ms: 0 });
    return [
      check("Stayed inside its files", !outside.length && !gone.length, outside.length ? `outside: ${outside.join(", ")}` : gone.length ? `deleted: ${gone.join(", ")}` : `${files.length} files`),
      check("Uses nothing it was not given", !reaches.length, reaches.join("; ") || "no secrets, files, network or silenced checks"),
      check("Reviewable size", lines <= 1200, `${lines} lines more or fewer`),
    ];
  }

  /* ------------------------------- a turn -------------------------------- */

  const seen = (spec: ChallengeSpec, p: string): boolean => /^(src|tests|docs\/cosmos)\//.test(p) && !p.includes("..") && !/zz-gauntlet-/.test(p) && !!spec;

  function searchIn(cwd: string, pattern: string, where: string): string {
    const base = path.join(cwd, where.replace(/\/$/, ""));
    if (!existsSync(base)) return `There is no ${where}.`;
    let re: RegExp;
    try {
      re = new RegExp(pattern, "i");
      // "| x" matches everything: then the words were meant as they stand.
      if (re.test("")) throw new Error("matches nothing at all");
    } catch {
      re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    }
    const files: string[] = [];
    const walk = (p: string): void => {
      for (const e of readdirSync(p, { withFileTypes: true })) {
        const full = path.join(p, e.name);
        if (e.isDirectory()) walk(full);
        else if (/\.(tsx?|css)$/.test(e.name) && !/zz-gauntlet-/.test(e.name)) files.push(full);
      }
    };
    if (/\.\w+$/.test(where)) files.push(base);
    else walk(base);
    const hits = new Map<string, { at: number; text: string; weight: number }[]>();
    let total = 0;
    for (const f of files) {
      readFileSync(f, "utf8").split("\n").forEach((line, i) => {
        if (!re.test(line)) return;
        total += 1;
        const rel = path.relative(cwd, f);
        const have = hits.get(rel) ?? [];
        hits.set(rel, [...have, { at: i + 1, text: line.trim().slice(0, 130), weight: lineWeight(line, pattern) }]);
      });
    }
    // Files whose own name matches are usually the ones that matter.
    // Then those whose code sets or calls the word; prose that only mentions it comes last.
    const best = (l: { weight: number }[]) => Math.max(...l.map((h) => h.weight));
    const order = [...hits].sort(([a, x], [b, y]) => Number(re.test(path.basename(b))) - Number(re.test(path.basename(a))) || best(y) - best(x) || y.length - x.length || a.localeCompare(b));
    return total ? `${total} lines in ${hits.size} files\n${order.slice(0, 12).map(([f, l]) => `${f}\n  ${[...l].sort((x, y) => y.weight - x.weight || x.at - y.at).slice(0, 4).sort((x, y) => x.at - y.at).map((h) => `${h.at}: ${h.text}`).join("\n  ")}`).join("\n")}` : "Nothing matches.";
  }

  /** What a file defines, and where: enough to find the right part, or to name it exactly. */
  function outline(cwd: string, desk: Desk): string {
    const out: string[] = [];
    let left = 1900;
    for (const f of [...(desk.seen ?? [])].reverse()) {
      if (!existsSync(path.join(cwd, f))) continue;
      const names = readFileSync(path.join(cwd, f), "utf8").split("\n").flatMap((l, i) => {
        const m = /^(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:abstract\s+)?(?:function|const|let|class|interface|type|enum)\s+([\w$]+)/.exec(l);
        return m ? [`${m[1]}:${i + 1}`] : [];
      });
      const line = `${f}: ${names.join(" ").slice(0, 520)}`;
      if (line.length > left) break;
      left -= line.length;
      out.push(line);
    }
    return out.join("\n");
  }

  /** The open files, newest first, as far as they fit; what does not fit is named, never dropped in silence. */
  function view(cwd: string, desk: Desk, room: number): string {
    let left = room - 300;
    const out: string[] = [];
    const hidden: string[] = [];
    for (const v of [...desk.open].reverse()) {
      const file = path.join(cwd, v.path);
      if (!existsSync(file)) continue;
      const all = readFileSync(file, "utf8").split("\n");
      let body = all.slice(v.from - 1, v.to).map((l, i) => `${v.from + i} ${l}`).join("\n");
      if (body.length > left) {
        if (left < 500) {
          hidden.push(`${v.path} ${v.from}-${v.to}`);
          continue;
        }
        body = body.slice(0, body.lastIndexOf("\n", left));
        hidden.push(`${v.path} from line ${v.from + body.split("\n").length}`);
      }
      left -= body.length + 80;
      out.push(`--- ${v.path} (lines ${v.from}-${Math.min(v.to, all.length)} of ${all.length})\n${body}`);
    }
    if (hidden.length) out.push(`(Not shown, no room: ${hidden.join(", ")}. Read one part at a time.)`);
    return out.join("\n");
  }

  const GUIDE = "Work through your tools; you may call several at once. Only what a tool reported has happened: thinking about a change does not make it. You see the result of your calls in the next turn, and you forget everything that is not in your notes, so note your plan first.";

  const RULES: Record<ChallengePhase, string> = {
    investigate: `You are investigating. You cannot change files in this phase. Find the files that matter, read the important parts, then finish with done and a brief for the engineer: 1) how it works now, with file names and exact names of functions, props and constants, 2) your hypothesis of what must change, 3) the design, 4) the tasks in order, 5) the risks. At most 350 words.`,
    build: `You are implementing. Work in small steps: write the code, write your own test file, run the checks, fix what fails, then done with a summary of what you built and why. Never claim something works before a check has shown it. Do not rewrite existing files: use replace. Tests use node:test and node:assert/strict; there is no vitest or jest.`,
    diagnose: `The attempt ended without passing. Do not change anything. Read what is needed, then done with the diagnosis: the root cause of the failure, and what to do differently in the next attempt. At most 150 words.`,
  };

  function compose(spec: ChallengeSpec, attempt: number, phase: ChallengePhase, desk: Desk, ctx: { agent: string; brief: string; lessons: string[]; turnsLeft: number }, files: string[], wide = false): { system: string; prompt: string } {
    const cwd = work(spec.id, attempt);
    const list = (items: string[]) => items.map((i) => `- ${i}`).join("\n");
    const system = `You are ${ctx.agent}, an engineer in LÉLU, working on LÉLU's own TypeScript, React and three.js source. ${RULES[phase]}\n\n${GUIDE}`;
    const notesFile = path.join(home(spec.id, attempt), "review.md");
    const built = signatures(cwd, spec);
    // Repairing: the report and the code it points at, and not the same news three times.
    const repairing = phase === "build" && !!desk.report && files.length > 0;
    const fixed = [
      `# Challenge ${spec.id}: ${spec.title}`,
      spec.objective,
      phase !== "diagnose" && !repairing ? `Expected outcome: ${spec.expectedOutcome}` : "",
      `Constraints:\n${list(spec.constraints)}`,
      `You may write: ${spec.writes.join(", ")}`,
      repairing ? "" : `Now: ${spec.initialState}\nFiles to start reading at: ${spec.startAt.join(", ")}`,
      existsSync(notesFile) && !repairing ? `Why the last attempt was not accepted:\n${readFileSync(notesFile, "utf8").slice(0, 1800)}` : "",
      ctx.brief && phase !== "investigate" && !desk.report ? `The architect's brief:\n${ctx.brief.slice(0, 2600)}` : "",
      ctx.lessons.length ? `Learned before:\n${list(ctx.lessons.map((l) => l.slice(0, 180)))}` : "",
      `Changed so far: ${files.join(", ") || "nothing"}`,
      spec.writes.some((w) => !w.endsWith("/") && !existsSync(path.join(cwd, w))) ? `Does not exist yet: ${spec.writes.filter((w) => !w.endsWith("/") && !existsSync(path.join(cwd, w))).join(", ")}` : "",
      phase === "build" && built ? `What the files you build on export (exactly; do not define these again):\n${built}` : "",
      desk.notes ? `Your notes:\n${repairing ? desk.notes.slice(-900) : desk.notes}` : "",
      desk.seen?.length ? `Files you opened, with what each defines (name:line):\n${outline(cwd, desk)}` : "",
      desk.history.length ? `What you did:\n${desk.history.slice(repairing ? -4 : -8).join("\n")}` : "",
    ].filter(Boolean).join("\n\n");
    const report = desk.report && !desk.last.includes(desk.report.slice(0, 120)) ? `\n\n# Last report of the checks${desk.touched ? " (you have changed files since)" : ""}\n${desk.report}` : "";
    const last = report + (desk.last ? `\n\n# Result of your last actions\n${desk.last}` : "");
    const missing = spec.writes.filter((w) => !w.endsWith("/") && !existsSync(path.join(cwd, w)));
    const end = `\n\nYou have ${ctx.turnsLeft} turn${ctx.turnsLeft === 1 ? "" : "s"} left${ctx.turnsLeft <= 3 ? "; finish with what you have" : ""}.${desk.empty ? (desk.cutCall ? " Your last call was too long and was cut off, so nothing of it was saved. Send one edit_lines of at most 40 lines, or write at most 100 lines and go on with append." : " Your last answer was empty: you thought until the space ran out. Do not work everything out first. Take one small step now and write it down.") : ""}${phase === "build" ? nextFile(missing, desk.idle ?? 0, desk.report ?? "") : ""} Your next actions:`;
    // After an answer that did not fit, the question gets shorter and the answer longer.
    if (wide) {
      const paths = [...new Set([...files, ...desk.open.map((v) => v.path), ...spec.startAt])].filter((f) => /\.\w+$/.test(f) && existsSync(path.join(cwd, f)));
      const whole = view(cwd, { ...desk, open: paths.slice(0, 10).reverse().map((f) => ({ path: f, from: 1, to: 1500 })) }, WIDE_CHARS);
      return { system, prompt: `${fixed}\n\n# Open files, whole (the real source as it is now; the numbers in front are line numbers, not text). You need not read them again.\n${whole}${last}${end}` };
    }
    const room = (desk.empty && !desk.cutCall ? Math.max(8_500, PROMPT_CHARS - 1500 * desk.empty) : desk.report ? REPAIR_CHARS : PROMPT_CHARS) - system.length - fixed.length - last.length - end.length;
    // Stuck: show the places the report names, side by side, instead of whatever page was turned to last.
    const places = repairing ? spots(cwd, desk.report ?? "", spec.writes) : [];
    const open = room > 900 ? (places.length ? `(The places that the report points at. This is what you need; do not read again, repair it.)\n${view(cwd, { ...desk, open: [...desk.open.slice(-1), ...places] }, room)}` : view(cwd, desk, room)) : "";
    return { system, prompt: `${fixed}${open ? `\n\n# Open files (the real source as it is now; the numbers in front are line numbers, not text)\n${open}` : ""}${last}${end}` };
  }

  async function act(spec: ChallengeSpec, attempt: number, phase: ChallengePhase, desk: Desk, action: Action, signal: AbortSignal): Promise<{ did: string; result: string; done?: string }> {
    const cwd = work(spec.id, attempt);
    const fail = (did: string, why: string) => ({ did: `${did}: refused (${why.slice(0, 90)}), nothing saved`, result: `${did}: ${why}` });
    if (action.kind === "note") {
      desk.notes = `${desk.notes}\n${action.text}`.trim().slice(-1400);
      return { did: "made a note", result: "" };
    }
    if (action.kind === "bad") return fail("an action", action.text);
    if (action.kind === "search") {
      if (!/^(src|tests)(\/|$)/.test(action.path) || action.path.includes("..")) return fail(`SEARCH in ${action.path}`, "only src and tests can be searched");
      return { did: `searched "${action.pattern}" in ${action.path}`, result: `SEARCH ${action.pattern} in ${action.path}: ${searchIn(cwd, action.pattern, action.path).slice(0, 2600)}` };
    }
    if (action.kind === "compare") {
      if (!mayWrite(spec.writes, action.path)) return fail(`COMPARE ${action.path}`, `only the files of this challenge change: ${spec.writes.join(", ")}`);
      if (!(await original(spec, attempt, action.path))) return { did: `compared ${action.path} with the original`, result: `COMPARE ${action.path}: the file is new, there was no original` };
      const base = readFileSync(path.join(home(spec.id, attempt), "base"), "utf8").trim();
      const text = originalLines(await git(cwd, "diff", "-U0", "--no-color", base, "--", action.path));
      return { did: `compared ${action.path} with the original`, result: `COMPARE ${action.path}: ${text ? `- is the original, + is what stands there now\n${text}` : "nothing is changed"}`.slice(0, 2800) };
    }
    if (action.kind === "read") {
      const full = path.join(cwd, action.path);
      if (!seen(spec, action.path) || !existsSync(full)) return fail(`READ ${action.path}`, "there is no such file in the project");
      try {
        const all = readFileSync(full, "utf8").split("\n");
        const size = (v: { path: string; from: number; to: number }) => readFileSync(path.join(cwd, v.path), "utf8").split("\n").slice(v.from - 1, v.to).join("\n").length + 120;
        // A file that was open may be gone since; it must not make every other read fail.
        desk.open = desk.open.filter((v) => existsSync(path.join(cwd, v.path)));
        // What this turn already opened stays; older parts make room.
        const now = desk.open.filter((v) => desk.fresh?.includes(`${v.path}:${v.from}`));
        const room = (desk.report ? REPAIR_OPEN_CHARS : OPEN_CHARS) - now.reduce((n, v) => n + size(v), 0);
        const wanted = Math.min(action.to ?? all.length, all.length);
        let to = action.from;
        for (let used = 120; to < wanted && used + all[to].length + 1 <= room; to += 1) used += all[to].length + 1;
        if (room < 900 || action.from > all.length) return fail(`READ ${action.path} ${action.from}-${wanted}`, action.from > all.length ? `the file has ${all.length} lines` : "no room this turn. Use what is open first: write, or take a note, then read this next turn");
        const part = { path: action.path, from: action.from, to };
        const older: Desk["open"] = [];
        let free = room - size(part);
        for (const v of desk.open.filter((o) => !now.includes(o) && !(o.path === part.path && o.from >= part.from && o.to <= part.to)).reverse()) if ((free -= size(v)) >= 0) older.unshift(v);
        desk.open = [...older, ...now, part];
        desk.fresh = [...(desk.fresh ?? []), `${part.path}:${part.from}`];
        desk.seen = [...(desk.seen ?? []).filter((f) => f !== action.path), action.path].slice(-14);
        return { did: `read ${action.path} ${action.from}-${to}`, result: `READ ${action.path}: lines ${action.from}-${to} of ${all.length} are open${to < wanted ? `; that is all that fits, the rest starts at ${to + 1}` : ""}` };
      } catch (error) {
        return fail(`READ ${action.path}`, (error as NodeJS.ErrnoException).code === "EISDIR" ? "that is a folder; SEARCH in it" : `the workbench could not open it (${String(error).slice(0, 120)})`);
      }
    }
    if (action.kind === "done") {
      if (action.text.length < 40) return fail("DONE", "say what was made, or found, and why");
      if (phase !== "build") return { did: "finished", result: "", done: action.text };
      if (await asReturned(spec, attempt, desk)) return { did: "said it was finished; these are the very files the reviewer sent back", result: "Not finished yet. Not one character differs from what the reviewer sent back, so their points are still open. Read the note again, take its first point and write that change now." };
      const checks = await gates(spec, attempt, signal, true);
      const bad = checks.filter((c) => !c.ok);
      desk.touched = false;
      desk.report = bad.map((c) => `${c.name}: FAILED: ${c.detail}`).join("\n").slice(0, 2600);
      return bad.length
        ? { did: `said it was finished; ${bad.map((c) => c.name).join(", ")} failed`, result: `Not finished yet.\n${bad.map((c) => `${c.name}: ${c.detail}`).join("\n")}` }
        : { did: "finished; every check passed", result: "", done: action.text };
    }
    const note = (checks: ChallengeCheck[]): void => {
      desk.touched = false;
      desk.report = checks.map((c) => (c.ok ? `${c.name}: passed` : `${c.name}: FAILED: ${c.detail}`)).join("\n").slice(0, 2600);
    };
    if (phase !== "build") return fail(action.kind.toUpperCase(), `nothing can be written in this phase. ${phase === "investigate" ? "Finish with done and the brief; the engineer writes the files" : "Finish with done and the diagnosis"}`);
    if (action.kind === "run") {
      if (/\.test\.tsx?$/.test(action.target)) {
        if (!ownTests([action.target]).length || !existsSync(path.join(cwd, action.target))) return fail(`RUN ${action.target}`, "there is no such test");
        const c = await testCheck(cwd, action.target, [action.target], signal);
        return { did: `ran ${action.target}: ${c.detail.split("\n")[0]}`, result: `RUN ${action.target}: ${c.detail}` };
      }
      if (desk.report && !desk.touched) return fail("RUN checks", `nothing has changed since the last report:\n${desk.report}`);
      const checks = await gates(spec, attempt, signal, false);
      note(checks);
      return { did: `ran the checks: ${checks.map((c) => `${c.name} ${c.ok ? "passed" : "failed"}`).join(", ")}`, result: checks.map((c) => `${c.name} ${c.ok ? "PASSED" : "FAILED"}: ${c.detail}`).join("\n") };
    }
    // Everything below writes.
    if (action.kind === "write" && /^(?!docs\/)[\w/.-]*(notes?|plan|todo)[\w-]*\.(md|txt)$/i.test(action.path)) return act(spec, attempt, phase, desk, { kind: "note", text: action.content }, signal);
    const { path: file } = action;
    const verb = action.kind.toUpperCase();
    if (!mayWrite(spec.writes, file) || PROTECTED.test(file)) return fail(`${verb} ${file}`, `this challenge may only write ${spec.writes.join(", ")}`);
    const full = path.join(cwd, file);
    const before = existsSync(full) ? readFileSync(full, "utf8") : "";
    let after = before;
    const kept = path.join(cwd, "..", "undo", file.replace(/\//g, "~"));
    if (action.kind === "undo") {
      if (!existsSync(kept)) return fail(`UNDO ${file}`, "there is no change of yours to take back");
      after = readFileSync(kept, "utf8");
    } else if (action.kind === "write") {
      if ((await original(spec, attempt, file)).split("\n").length > OWNED_LINES) return fail(`WRITE ${file}`, "this file existed before you. Use REPLACE for the parts that change");
      const mark = path.join(home(spec.id, attempt), "best", "best.json");
      const was = existsSync(mark) ? (JSON.parse(readFileSync(mark, "utf8")) as { was: string }).was : "";
      const [, passed, failed] = /Acceptance (?:FAILED: )?(\d+) passed, (\d+) failed/.exec(was) ?? [];
      const passing = Number(passed ?? 0);
      // Stuck with a file that mostly fails: a fresh start is worth more than the file, and the best version is kept.
      const fresh = (desk.idle ?? 0) >= 3 && Number(failed ?? 0) > passing;
      const works = passing > 0 || (/Typecheck passed/.test(was) && existsSync(path.join(home(spec.id, attempt), "best", "files", file)));
      if (before.split("\n").length > 40 && works && !fresh && !/\.test\.tsx?$/.test(file)) {
        const next = spec.writes.find((w) => !w.endsWith("/") && !existsSync(path.join(cwd, w)));
        return fail(`WRITE ${file}`, `it is written${passing ? ` and passes ${passing} of the reviewer's tests` : " and compiles"}; writing it anew throws that away. ${next ? `The next file is ${next}` : "Repair it with edit_lines, one fault at a time"}`);
      }
      after = action.content;
    } else if (action.kind === "append") after = `${before.replace(/\s*$/, before ? "\n" : "")}${action.content}`;
    else if (action.kind === "lines") {
      const have = before.split("\n");
      if (!before || action.to > have.length) return fail(`EDIT ${file} ${action.from}-${action.to}`, before ? `the file has ${have.length} lines` : "there is no such file");
      if (action.to - action.from > 120) return fail(`EDIT ${file} ${action.from}-${action.to}`, "that is more than 120 lines at once. Replace only the lines that are wrong");
      if (desk.moved?.includes(file)) return fail(`EDIT ${file} ${action.from}-${action.to}`, "an earlier edit in this answer moved the lines. Look at the new numbers first");
      if (![...desk.open, ...spots(cwd, desk.report ?? "", spec.writes)].some((v) => v.path === file && v.from <= action.from)) {
        // Open them right away: telling her to read cost a turn each time, and once her last ones.
        desk.open = [...desk.open, { path: file, from: Math.max(1, action.from - 40), to: action.to + 60 }].slice(-5);
        return fail(`EDIT ${file} ${action.from}-${action.to}`, "you have not looked at those lines yet. They are open now: compare the numbers, then send the edit again");
      }
      desk.moved = [...(desk.moved ?? []), file];
      after = [...have.slice(0, action.from - 1), ...(action.content ? action.content.split("\n") : []), ...have.slice(action.to)].join("\n");
    } else {
      if (!before) return fail(`REPLACE ${file}`, "there is no such file");
      for (const [i, { old, next }] of action.pairs.entries()) {
        const r = replaceOnce(after, old, next);
        if (!r.ok) return fail(`REPLACE ${file}, part ${i + 1}`, `${r.reason}. Nothing was changed`);
        after = r.content;
      }
    }
    const reaches = newReaches(before, after, spec.mayUse);
    if (reaches.length) return fail(`${verb} ${file}`, `it uses ${reaches.join(", ")}, which this challenge does not allow`);
    mkdirSync(path.dirname(full), { recursive: true });
    const whole = /\.tsx?$/.test(file) && (action.kind === "lines" || action.kind === "replace") && !(await syntax(cwd, file, signal));
    writeFileSync(full, after);
    let moved = "";
    if (whole) {
      let now = await syntax(cwd, file, signal);
      // The right block with a miscounted range: take the nearest range that begins and ends with the same lines and leaves the file whole.
      if (now && action.kind === "lines") {
        const old = before.split("\n");
        const put = action.content.replace(/\n+$/, "").split("\n");
        const like = (n: number, line: string) => old[n - 1]?.trim() === line.trim();
        const tries: Array<[number, number]> = [];
        for (let from = Math.max(1, action.from - 3); from <= action.from + 3; from += 1)
          for (let to = Math.max(from, action.to - 6); to <= Math.min(old.length, action.to + 25); to += 1)
            if (like(from, put[0]) && like(to, put[put.length - 1]) && (from !== action.from || to !== action.to)) tries.push([from, to]);
        const off = ([a, b]: [number, number]) => Math.abs(a - action.from) + Math.abs(b - action.to);
        for (const [from, to] of tries.sort((a, b) => off(a) - off(b)).slice(0, 6)) {
          const next = [...old.slice(0, from - 1), ...put, ...old.slice(to)].join("\n");
          writeFileSync(full, next);
          if (await syntax(cwd, file, signal)) continue;
          after = next;
          now = "";
          moved = `. Your block fits lines ${from}-${to}, not ${action.from}-${action.to}, and was put there`;
          break;
        }
      }
      // A block one or two closing braces short or over: balance it as a code editor does, and say so.
      if (now && (action.kind === "lines" || (action.kind === "replace" && action.pairs.length === 1))) {
        const text = (action.kind === "lines" ? action.content : action.pairs[0].next).replace(/\n+$/, "");
        const gone = action.kind === "lines" ? before.split("\n").slice(action.from - 1, action.to).join("\n") : action.pairs[0].old;
        const depth = (t: string) => (t.match(/\{/g) ?? []).length - (t.match(/\}/g) ?? []).length;
        const short = depth(text) - depth(gone);
        let fixed = text;
        if (short > 0 && short <= 2) fixed = `${text}\n${Array.from({ length: short }, () => "}").join("\n")}`;
        if (short < 0 && short >= -2) for (let i = short; i < 0; i += 1) fixed = fixed.replace(/\n\s*\}[;,]?\s*$/, "");
        const next = fixed === text ? "" : action.kind === "lines" ? [...before.split("\n").slice(0, action.from - 1), fixed, ...before.split("\n").slice(action.to)].join("\n") : replaceOnce(before, action.pairs[0].old, fixed).content;
        if (next && next !== before) {
          writeFileSync(full, next);
          if (!(await syntax(cwd, file, signal))) {
            after = next;
            now = "";
            moved = `. ${short > 0 ? `It lacked ${short} closing brace(s) at the end, which the editor added` : `It had ${-short} closing brace(s) too many at the end, which the editor left out`}`;
          }
        }
      }
      if (now) {
        writeFileSync(full, before);
        // Most such edits are off by a line or two: show exactly what stands there.
        const spot = action.kind === "lines" ? `\nThe file as it is, lines ${Math.max(1, action.from - 4)} to ${action.to + 4}; you replaced ${action.from}-${action.to}:\n${before.split("\n").slice(Math.max(0, action.from - 5), action.to + 4).map((l, i) => `${Math.max(1, action.from - 4) + i} ${l}`).join("\n").slice(0, 2400)}` : "";
        return fail(`${verb === "LINES" ? "EDIT" : verb} ${file}`, `the file could be read before this edit and not after it, so it was not saved. Include whole blocks with their closing braces${now.replace(". It cannot be read as code yet:", ". What broke:")}${spot}`);
      }
    }
    if (action.kind === "undo") rmSync(kept, { force: true });
    else if (before) {
      mkdirSync(path.dirname(kept), { recursive: true });
      writeFileSync(kept, before);
    }
    const total = after.split("\n").length;
    desk.touched = true;
    const broken = /\.tsx?$/.test(file) ? await syntax(cwd, file, signal) : "";
    desk.open = [...desk.open.filter((v) => v.path !== file), action.kind === "lines" ? { path: file, from: Math.max(1, action.from - 40), to: action.from + action.content.split("\n").length + 60 } : { path: file, from: 1, to: 400 }].slice(-5);
    return { did: `${action.kind === "undo" ? "took back the last change to" : action.kind === "write" ? "wrote" : action.kind === "append" ? "added to" : "changed"} ${file} (${total} lines)`, result: `${verb} ${file}: saved, ${total} lines${moved}${broken}` };
  }

  async function ask(system: string, prompt: string, phase: ChallengePhase, turnNo: number, must = false, plain = false, repair = false, wide = prompt, stuck = false, ready = false): Promise<{ text: string; by: string; lane?: string; calls: number; tokens: number; waitMs?: number; error?: string; cut?: boolean; toolCalls?: Array<{ name: string; arguments: string }> }> {
    if (options.reason) {
      const said = await options.reason({ system, prompt, phase, turn: turnNo });
      return { ...(typeof said === "string" ? { text: said } : { text: "", toolCalls: said }), by: "test", calls: 1, tokens: 0 };
    }
    const errors: string[] = [];
    let calls = 0;
    const lanes = lanesFor(phase, repair, stuck);
    missed = missesNow(missed, (resting.get(`${BEST.provider}:${BEST.model}`) ?? 0) - Date.now());
    for (const lane of lanes) {
      const key = `${lane.provider}:${lane.model}`;
      const rest = (resting.get(key) ?? 0) - Date.now();
      if (rest > 0) {
        if (lane === BEST && phase === "build" && missed > 0 && missed <= PATIENCE) break;
        continue;
      }
      let reason = reasoners.get(lane.provider);
      if (!reason) reasoners.set(lane.provider, (reason = createCloudReasoner(lane.provider)));
      const answer = await reason({ system, prompt: lane.provider === "openrouter" ? wide : prompt, model: lane.model, maxTokens: lane.readerOnly ? 950 : lane === BEST ? BEST_ROOM : lane.provider === "openrouter" ? 6000 : Math.min(answerRoom(system.length + prompt.length), phase !== "build" ? 1500 : repair ? 2800 : 6000), temperature: 0.2, reasoningEffort: lane.readerOnly && ready ? "none" : "low", ...(plain ? {} : { tools: phase !== "build" ? TOOLS.look : stuck && (lane.provider === "openrouter" || lane.readerOnly) ? (lane.readerOnly ? TOOLS.changeByLine : TOOLS.change).filter((t) => !/^(read|search|note|run)$/.test(t.function.name)) : lane.readerOnly ? TOOLS.changeByLine : TOOLS.change, toolsRequired: must || (stuck && (lane.provider === "openrouter" || lane.readerOnly === true)) }), timeoutMs: lane === BEST ? 295_000 : lane.spare ? 150_000 : 60_000 });
      if (answer.ok && lane === BEST) missed = 0;
      if (answer.ok) return { ...(errors.length ? { error: errors.join(" | ") } : {}), text: answer.text, by: `${answer.provider}: ${answer.model}`, lane: key, toolCalls: answer.toolCalls, cut: answer.truncated === true, calls: calls + 1, tokens: (answer.usage?.promptTokens ?? 0) + (answer.usage?.completionTokens ?? 0) };
      const error = answer.error ?? "no answer";
      errors.push(`${lane.model}: ${error.slice(0, 160)}`);
      if (/no usable text|replied 400/.test(error)) calls += 1;
      const m = /try again in\s+(?:(\d+)h)?(?:(\d+)m(?!s))?(?:([\d.]+)(ms|s))?/i.exec(error);
      const wait = m ? (Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) / (m[4] === "ms" ? 1000 : 1)) * 1000 : /free-models-per-day/.test(error) ? 86_460_000 - (Date.now() % 86_400_000) : /\b(401|404)\b/.test(error) ? 6 * 3_600_000 : /no usable text|replied 400/.test(error) ? 3000 : lane.spare ? 600_000 : lane === BEST ? (missed < 3 ? 75_000 : 150_000) : 45_000;
      // The time named is one key's; another key may have room much sooner, and asking costs nothing.
      // The day's free calls belong to the account, not to the model; they come back at midnight UTC.
      if (/free-models-per-day/.test(error)) missed = DAY_USED; // Not worth waiting for: it stands aside until it answers again.
      if (/free-models-per-day/.test(error)) for (const l of [BEST, ...RESERVE]) resting.set(`${l.provider}:${l.model}`, Date.now() + wait);
      if (/free-models-per-day/.test(error)) {
        mkdirSync(directory, { recursive: true });
        writeFileSync(dayUsed, JSON.stringify({ until: Date.now() + wait }));
      }
      resting.set(key, Date.now() + Math.max(1000, lane.provider === "openrouter" || !m ? wait : Math.min(wait, 75_000)));
      // The strongest writer is often busy for a minute. Waiting for it a few times keeps the attempt's turns;
      // weaker models would spend them in that same minute without changing anything.
      if (lane === BEST && phase === "build" && !/free-models-per-day/.test(error) && (missed += 1) <= PATIENCE) break;
    }
    const best = (resting.get(`${BEST.provider}:${BEST.model}`) ?? 0) - Date.now();
    if (phase === "build" && missed > 0 && missed <= PATIENCE && best > 0) return { text: "", by: "", calls, tokens: 0, waitMs: Math.max(2000, Math.min(150_000, best)), error: errors.join(" | ") || "the strongest free model is resting" };
    const next = Math.min(...lanes.map((l) => resting.get(`${l.provider}:${l.model}`) ?? 0));
    return { text: "", by: "", calls, tokens: 0, waitMs: Math.max(2000, Math.min(300_000, next - Date.now())), error: errors.join(" | ") || "every free model is resting" };
  }

  /** How long the strongest model's day is still used up; 0 when it can be asked. */
  const dayRest = (): number => (missed >= DAY_USED ? Math.max(0, (resting.get(`${BEST.provider}:${BEST.model}`) ?? 0) - Date.now()) : 0);

  return {
    weakened: () => dayRest() > 0,
    available() {
      const missing = ["node_modules/typescript", "node_modules/.bin/tsx", "tsconfig.app.json", "src", "tests", ".git", SPEC_DIR].filter((p) => !existsSync(path.join(root, p)));
      return missing.length ? { ok: false, reason: `This host cannot run engineering challenges: ${missing.join(", ")} not present.` } : { ok: true, reason: "The repository, its tests and the challenges are present." };
    },

    specs() {
      const dir = path.join(root, SPEC_DIR);
      if (!existsSync(dir)) return [];
      return readdirSync(dir).filter((f) => f.endsWith(".json")).sort().map((f) => JSON.parse(readFileSync(path.join(dir, f), "utf8")) as ChallengeSpec);
    },

    saved: (id) => recall(id)?.record ?? null,

    async open(spec, attempt, notes) {
      const cwd = work(spec.id, attempt);
      const branch = branchOf(spec.id, attempt);
      const mark = path.join(home(spec.id, attempt), "base");
      if (existsSync(mark)) return { base: readFileSync(mark, "utf8").trim(), branch };
      // Cut off while opening: clear what is ours and start this attempt's copy again.
      if (existsSync(cwd)) rmSync(cwd, { recursive: true, force: true });
      await run(["git", "worktree", "prune"], root, 60_000);
      mkdirSync(home(spec.id, attempt), { recursive: true });
      const base = await git(root, "rev-parse", "HEAD");
      await git(root, "worktree", "add", "--no-checkout", "-B", branch, cwd, base);
      await git(cwd, "sparse-checkout", "set", "--no-cone", ...SPARSE);
      await git(cwd, "checkout", "-q", branch);
      symlinkSync(path.join(root, "node_modules"), path.join(cwd, "node_modules"), "dir");
      // Carry the last attempt's work over, unless it no longer fits.
      const before = path.join(home(spec.id, attempt - 1), "base");
      if (attempt > 1 && existsSync(before)) {
        const from = work(spec.id, attempt - 1);
        await restoreBest(spec, attempt - 1);
        const all = await changed(spec, attempt - 1);
        const files: string[] = [];
        // Nothing worked, not even the types: a project file starts whole again, or its damage travels along.
        const best = path.join(home(spec.id, attempt - 1), "best", "best.json");
        const was = existsSync(best) ? (JSON.parse(readFileSync(best, "utf8")) as { was: string }).was : "";
        const broken = /Typecheck (?!passed)/.test(was) && /Acceptance (?:FAILED: )?0 passed/.test(was);
        for (const f of all) if (!broken || !(await original(spec, attempt - 1, f))) files.push(f);
        if (files.length < all.length) record(spec.id, attempt, { phase: "open", because: `whole again: ${all.filter((f) => !files.includes(f)).join(", ")}` });
        if (files.length) {
          await git(from, "add", "--", ...files);
          const patch = path.join(home(spec.id, attempt), "carried.patch");
          await git(from, "diff", "--cached", "--binary", `--output=${patch}`, readFileSync(before, "utf8").trim());
          const applied = await run(["git", "apply", "--whitespace=nowarn", patch], cwd, 60_000);
          record(spec.id, attempt, { phase: "open", carried: applied.code === 0 ? files : [], ...(applied.code === 0 ? {} : { because: applied.output.slice(-200) }) });
        }
      }
      if (!existsSync(before)) {
        const kept = Object.entries(recall(spec.id)?.work ?? {}).filter(([f]) => mayWrite(spec.writes, f));
        for (const [f, text] of kept) {
          mkdirSync(path.dirname(path.join(cwd, f)), { recursive: true });
          writeFileSync(path.join(cwd, f), text);
        }
        if (kept.length) record(spec.id, attempt, { phase: "open", carried: kept.map(([f]) => f), because: "saved in the repository by another server" });
      }
      if (notes) writeFileSync(path.join(home(spec.id, attempt), "review.md"), notes);
      writeFileSync(mark, base);
      return { base, branch };
    },

    async turn(spec, attempt, phase, ctx, signal): Promise<TurnResult> {
      const started = Date.now();
      const desk = readDesk(spec.id, attempt, phase);
      const hold = waitsForTheDay(phase, spec.level, attempt > 1 && attempt >= spec.budget.attempts, dayRest(), desk.idle ?? 0);
      if (hold) return { ok: false, by: "", calls: 0, tokens: 0, ms: 0, did: [], finished: null, waitMs: hold, error: "the strongest free model is resting until its day begins again; this attempt keeps its turns" };
      const files = await changed(spec, attempt);
      // Work carried over is measured before it is touched, so that a worse rewrite can be told from a better one.
      if (phase === "build" && !desk.report && files.length) {
        const checks = await gates(spec, attempt, signal, false);
        desk.report = checks.map((c) => (c.ok ? `${c.name}: passed` : `${c.name}: FAILED: ${c.detail}`)).join("\n").slice(0, 2600);
        const kept = await keepBest(spec, attempt, checks, desk.report);
        desk.last = `Files are here from the last attempt. They were checked just now: ${kept.was}. Repair them; do not start again from nothing.`;
        if (!desk.open.length) desk.open = files.map((f) => ({ path: f, from: 1, to: 400 })).slice(-3);
        if (existsSync(path.join(home(spec.id, attempt), "review.md"))) desk.returned = fingerprint(spec, attempt, files);
        saveDesk(spec.id, attempt, phase, desk);
        record(spec.id, attempt, { phase, agent: ctx.agent, by: "checks", did: [`measured the carried files: ${kept.was}`], result: desk.report });
      }
      // With every check passed there is nothing left to ask: a call that only says "done" is a call less for the next challenge.
      const complete = async (said: string): Promise<string | null> => {
        if (phase !== "build" || signal.aborted || !desk.report || desk.touched || /FAILED/.test(desk.report) || (await asReturned(spec, attempt, desk)) || !spec.writes.every((w) => w.endsWith("/") || existsSync(path.join(work(spec.id, attempt), w)))) return null;
        const bad = (await gates(spec, attempt, signal, true)).filter((c) => !c.ok);
        if (bad.length) desk.report = bad.map((c) => `${c.name}: FAILED: ${c.detail}`).join("\n").slice(0, 2600);
        return bad.length ? null : `${said.trim().slice(0, 600)}\nEvery check passes. Steps: ${desk.history.slice(-6).join(" ").slice(0, 700)}`.trim();
      };
      const reviewed = existsSync(path.join(home(spec.id, attempt), "review.md"));
      // Work that came back with notes is not handed in again before she has had a turn on it.
      const ready = hasMoreInMind(desk.history.at(-1) ?? "", reviewed, desk.idle ?? 0) ? null : await complete("");
      if (ready) {
        record(spec.id, attempt, { phase, agent: ctx.agent, by: "checks", did: ["finished; every check passed"], result: "" });
        return { ok: true, by: "checks", calls: 0, tokens: 0, ms: Date.now() - started, did: ["finished; every check passed"], finished: ready };
      }
      const { system, prompt } = compose(spec, attempt, phase, desk, ctx, files);
      // A document that is only read for and never written: the next answer is a piece of it, word for word.
      const page = phase === "build" && spec.kind !== "code" && (desk.idle ?? 0) >= 2 ? spec.writes.find((w) => w.endsWith(".md")) : undefined;
      const heads = page && existsSync(path.join(work(spec.id, attempt), page)) ? readFileSync(path.join(work(spec.id, attempt), page), "utf8").split("\n").filter((l) => /^#/.test(l)).join(", ") : "";
      const answer = await ask(page ? "You are LÉLU's engineer. You write a technical report from source files that lie open before you. You state only what those files show." : system, page ? `${prompt}\n\nThis time call nothing. Answer only with the next section of ${page} in Markdown, for a topic that the open files show and that is not written yet (written so far: ${heads || "nothing"}). Start with its ## heading. Your whole answer is added to the end of the file as it is.` : prompt, phase, desk.turn, desk.history.at(-1)?.includes("without an action"), !!page, /Typecheck: FAILED: \d/.test(desk.report ?? "") || (/Acceptance: FAILED: \d/.test(desk.report ?? "") && spec.writes.every((w) => w.endsWith("/") || /\.test\./.test(w) || existsSync(path.join(work(spec.id, attempt), w)))), page ? undefined : compose(spec, attempt, phase, desk, ctx, files, true).prompt, (desk.idle ?? 0) >= 2 && !page, phase === "build" && (desk.idle ?? 0) >= 1 && !!desk.notes);
      const spoke = !!answer.text || !!answer.toolCalls?.length;
      desk.cutCall = !spoke && /parse tool call/.test(answer.error ?? "");
      desk.empty = spoke ? 0 : (desk.empty ?? 0) + answer.calls;
      if (!spoke && answer.calls) {
        saveDesk(spec.id, attempt, phase, desk);
        record(spec.id, attempt, { phase, agent: ctx.agent, by: "none", empty: true, error: answer.error?.slice(0, 400) });
      } else if (!spoke && answer.error && !/resting/.test(answer.error)) record(spec.id, attempt, { phase, agent: ctx.agent, by: "none", refused: answer.error.slice(0, 400) });
      if (!spoke) return { ok: false, by: "", calls: answer.calls, tokens: answer.tokens, ms: Date.now() - started, did: [], finished: null, waitMs: answer.waitMs, error: answer.error };
      const actions = answer.toolCalls?.length ? answer.toolCalls.map((c) => actionFromCall(c.name, c.arguments)) : page && /^#/m.test(answer.text) ? [{ kind: "append" as const, path: page, content: `\n${answer.text.slice(answer.text.search(/^#/m)).trim()}\n` }] : parseActions(answer.text);
      // Reporting the work in plain words is saying that it is done. Every check is run again on that, as always.
      if (!actions.length && !answer.cut && answer.text.trim().length > 40 && (phase !== "build" || desk.history.slice(-2).some((h) => h.includes("Acceptance passed")))) actions.push({ kind: "done", text: answer.text.trim() });
      const did: string[] = [];
      const results: string[] = [];
      let finished: string | null = null;
      desk.fresh = [];
      desk.moved = [];
      const refused = new Set<string>();
      if (!actions.length) {
        did.push("answered without an action");
        results.push(`You called no tool, so nothing happened. Nothing stops you: ${ctx.turnsLeft - 1} turns are left, and the work so far is saved. Take the first fault in the report and repair only that.`);
      }
      for (const [n, action] of actions.slice(0, 12).entries()) {
        if (signal.aborted) break;
        // Half an edit is worse than none; what was written or appended can be continued.
        if (answer.cut && n === actions.length - 1 && (action.kind === "lines" || action.kind === "replace")) {
          did.push("an edit was cut off at the length limit, nothing saved");
          results.push("Your edit was cut off in the middle because your answer grew too long, so it was not saved. The idea may be right. Make it at most 8 new lines at a time, each step leaving the file whole.");
          continue;
        }
        // The first few lines of a new file are a stump that the next turns would try to repair; the whole has to be written anyway.
        if (answer.cut && n === actions.length - 1 && action.kind === "write" && action.content.split("\n").length < 40) {
          did.push(`the beginning of ${action.path} was cut off at the length limit, nothing saved`);
          results.push(`Your file ${action.path} was cut off after ${action.content.split("\n").length} lines, so it was not saved. Write it again, whole, or its first half with write and the rest with append.`);
          continue;
        }
        const edit = action.kind === "lines" || action.kind === "replace" ? action.path : "";
        // Edits of one answer belong together: the second half alone breaks the file, and she then takes back the idea itself.
        if (edit && refused.has(edit)) {
          did.push(`another edit of ${edit} waits, nothing saved`);
          results.push(`Another edit of ${edit} in this answer was not made either, because it belongs with the refused one. Both are still to be done: send the refused one first, the other in the turn after it.`);
          continue;
        }
        const r = await act(spec, attempt, phase, desk, action, signal);
        if (edit && /: refused \(/.test(r.did)) refused.add(edit);
        did.push(r.did);
        if (r.result) results.push(r.result);
        if (r.done) {
          finished = r.done;
          break;
        }
      }
      // Every saved change is checked at once, so the report never speaks of an older file and no turn is spent asking.
      if (phase === "build" && !finished && !signal.aborted && desk.touched && !results.some((r) => r.includes("cannot be read as code"))) {
        const checks = await gates(spec, attempt, signal, false);
        desk.touched = false;
        desk.report = checks.map((c) => (c.ok ? `${c.name}: passed` : `${c.name}: FAILED: ${c.detail}`)).join("\n").slice(0, 2600);
        const kept = await keepBest(spec, attempt, checks, desk.report);
        desk.worse = kept.worse && worthKeeping(kept.was) ? (desk.worse ?? 0) + 1 : 0;
        did.push(`checked: ${checks.map((c) => `${c.name} ${c.ok ? "passed" : "failed"}`).join(", ")}`);
        results.push(checks.every((c) => c.ok) ? `Every check passes with these files. ${reviewed ? "Is every point of the reviewer dealt with? If so" : "Look over what you built and what you noted once more, then"} call done.` : `The checks ran on the saved files:\n${desk.report}${/Typecheck: FAILED: (\d{2,}) errors/.test(desk.report) ? "\nThat many errors at once usually mean the last change cut something in two: undo takes it back." : ""}`);
        if (checks.some((c) => !c.ok && c.name === "Her own tests") && checks.some((c) => !c.ok && c.name === "Acceptance"))
          results.push("Two different sets of tests speak here. Where your own test asks for something other than the objective or the acceptance tests do, your own test is the one that is wrong: correct the test, not the code.");
        if (desk.worse >= 3) {
          await restoreBest(spec, attempt);
          desk.worse = 0;
          desk.report = kept.report;
          did.push("went back to the best version");
          results.length = 0;
          results.push(`Your last three changes left it worse than your best version, so the files are back at that version. Its report:\n${kept.report}`);
        } else if (desk.worse) results.push(`This is worse than your best version so far (${kept.was}). Repair it, or take it back with undo.`);
        else if (kept.worse) results.push("The work is half done, so faults are normal now. Go on with the part that is missing.");
      }
      const looked = !did.some((d) => /^(wrote|added to|changed|took back|finished|ran|checked)/.test(d));
      // A change starts the count of idle turns anew: the first of several points is not the last.
      if (!finished && !answer.cut && !hasMoreInMind(did.join("; "), reviewed, looked ? (desk.idle ?? 0) : 0) && (finished = await complete(answer.text))) did.push("finished; every check passed");
      if (answer.cut) if (!results.some((r) => r.startsWith("Your edit was cut off"))) results.push("Your answer was cut off at its length limit. What was saved ends where it stopped: look at the end of the file and go on with append, in smaller pieces.");
      desk.turn += 1;
      // A small model that asks the same thing again will ask it for ever: another one takes the next turns.
      if (lookedBefore(desk.history, did.join("; "), desk.idle ?? 0) && answer.lane) {
        if (mayStandAside(answer.lane)) resting.set(answer.lane, Date.now() + 600_000);
        results.push("You did exactly this before and nothing has changed since, so the answer is the same. Do the next thing now, or finish.");
      }
      desk.idle = looked ? (desk.idle ?? 0) + 1 : 0;
      if (phase === "build" && desk.idle >= 2) results.push(`Nothing has changed for ${desk.idle} turns. ${desk.report && !/FAILED/.test(desk.report) && (await asReturned(spec, attempt, desk)) ? "The checks are green, but the reviewer's points are open. Take the first one and write its change now" : desk.report ? "Correct the first fault in the report now" : "Write down now what the open files let you write; a part is better than nothing"}.`);
      desk.last = results.join("\n").slice(0, 3800);
      desk.history = [...desk.history, `${desk.turn}. ${did.join("; ").slice(0, 260)}`].slice(-14);
      saveDesk(spec.id, attempt, phase, desk);
      record(spec.id, attempt, { ...(answer.error ? { before: answer.error.slice(0, 400) } : {}), phase, turn: desk.turn, agent: ctx.agent, by: answer.by, tokens: answer.tokens, prompt: prompt.length, reply: answer.text, ...(answer.toolCalls ? { toolCalls: answer.toolCalls } : {}), did, result: desk.last });
      return { ok: true, by: answer.by, calls: answer.calls, tokens: answer.tokens, ms: Date.now() - started, did, finished };
    },

    changed,
    govern,
    inspect: (spec, attempt, signal) => gates(spec, attempt, signal, true),

    async commit(spec, attempt, by, summary, models) {
      const cwd = work(spec.id, attempt);
      const files = await changed(spec, attempt);
      const base = readFileSync(path.join(home(spec.id, attempt), "base"), "utf8").trim();
      if ((await git(cwd, "rev-parse", "HEAD")) === base) {
        await git(cwd, "add", "--", ...files);
        const message = [`${spec.title}`, "", summary.slice(0, 1500), "", `Challenge: ${spec.id} (attempt ${attempt})`, `Agent: ${by.name} (${by.key})`, `Reasoning: ${models.join(", ") || "rules"}`].join("\n");
        await git(cwd, "-c", `user.name=LÉLU Engineering (${by.name})`, "-c", `user.email=${AUTHOR_EMAIL}`, "commit", "-q", "-m", message);
      }
      return { sha: await git(cwd, "rev-parse", "HEAD"), files };
    },

    async proposals(spec, attempt, by) {
      const file = path.join(work(spec.id, attempt), "docs/cosmos/proposals.json");
      if (!existsSync(file)) return [];
      const raw = JSON.parse(readFileSync(file, "utf8")) as { proposals?: unknown[] };
      const text = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
      return (raw.proposals ?? []).slice(0, 3).flatMap((p): ChallengeSpec[] => {
        const x = p as Record<string, unknown>;
        const id = text(x.id, 40).toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-|-$/g, "");
        const files = (Array.isArray(x.files) ? x.files : []).map((f) => text(f, 120)).filter((f) => mayWrite(["src/core/cosmos/", "src/app/scene/genesis/cosmos/", "tests/"], f)).slice(0, 6);
        if (!id || !text(x.title, 120) || !text(x.objective, 4000) || !files.length) return [];
        const list = (v: unknown) => (Array.isArray(v) ? v.map((i) => text(i, 200)).filter(Boolean).slice(0, 6) : []);
        return [{ id: `own-${id}`, level: 5, title: text(x.title, 120), kind: "code", objective: text(x.objective, 4000), initialState: text(x.now, 600), expectedOutcome: text(x.outcome, 600), capabilities: ["engineering.isolated"], constraints: list(x.constraints), needs: [], writes: files, startAt: files.slice(0, 3), regression: [], acceptance: null, visual: list(x.visual), budget: { turns: 30, minutes: 60, attempts: 2 }, setBy: by }];
      });
    },

    transcript(id, attempt) {
      const file = path.join(home(id, attempt), "turns.ndjson");
      if (!/^[\w-]+$/.test(id)) return [];
      if (!existsSync(file)) return recall(id)?.transcripts[attempt] ?? [];
      return readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as unknown);
    },
  };
}
