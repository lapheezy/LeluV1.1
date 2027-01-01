/**
 * The engineering gauntlet, end to end, with scripted answers in place
 * of a model: a real git repository, real branches, real test runs.
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import { createSocietyGauntlet, hasMoreInMind, lineWeight, originalLines, lookedBefore, mayStandAside, nextFile, missesNow, waitsForTheDay, worthKeeping } from "../plugins/societyGauntlet.ts";
import { comesFirst, nextChallenge, fileIdeas, freshRecord } from "../src/core/society/gauntlet/tools";
import type { ChallengeRecord } from "../src/core/society/gauntlet/contract";
import type { ChallengeSpec } from "../src/core/society/gauntlet/contract.ts";
import { actionFromCall, mayWrite, newReaches, parseActions, replaceOnce } from "../src/core/society/gauntlet/protocol.ts";
import { directoryOf, runUntil, storageAt, storageDir } from "./support/society.ts";
import { SocietyRuntime } from "../src/core/society/SocietyRuntime.ts";
import { challengeDetail, societyView } from "../src/core/society/view.ts";

const made: string[] = [];
after(() => made.forEach((d) => rmSync(d, { recursive: true, force: true })));

const SPEC: ChallengeSpec = {
  id: "t-add", level: 3, title: "Add two numbers", kind: "code", objective: "Write add(a, b).", initialState: "Nothing.", expectedOutcome: "add works.",
  capabilities: [], constraints: ["Small"], needs: [], writes: ["src/add.ts", "tests/add.test.ts"], startAt: ["src/old.ts"], regression: ["tests/old.test.ts"],
  acceptance: "t-add.ts", visual: [], budget: { turns: 4, minutes: 5, attempts: 2 }, setBy: "Claude",
};

/** A tiny project with a real history. */
function project(specs: ChallengeSpec[] = [SPEC]): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "gauntlet-"));
  made.push(root);
  for (const d of ["src", "tests/support", "leluverse/self/challenges/acceptance"]) mkdirSync(path.join(root, d), { recursive: true });
  const put = (f: string, s: string) => writeFileSync(path.join(root, f), s);
  put("src/old.ts", "export const old = 1;\n");
  put("tests/old.test.ts", 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { old } from "../src/old.ts";\ntest("old", () => assert.equal(old, 1));\n');
  put("tests/support/ignore-css.mjs", "");
  put("package.json", '{"type":"module"}');
  put(".gitignore", "node_modules\n");
  put("tsconfig.test.json", '{"compilerOptions":{"jsx":"react-jsx"}}');
  put("tsconfig.app.json", '{"compilerOptions":{"strict":true,"noEmit":true,"module":"esnext","moduleResolution":"bundler","allowImportingTsExtensions":true,"types":[]},"include":["src"]}');
  for (const s of specs) put(`leluverse/self/challenges/${s.id}.json`, JSON.stringify(s));
  put("leluverse/self/challenges/acceptance/t-add.ts", 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "../src/add.ts";\ntest("adds, negatives too", () => assert.equal(add(2, -5), -3));\n// SECRET-MARK\n');
  symlinkSync(path.resolve("node_modules"), path.join(root, "node_modules"), "dir");
  const git = (...a: string[]) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.local", ...a], { cwd: root });
  git("init", "-q");
  git("add", "-A");
  git("commit", "-q", "-m", "start");
  return root;
}

const WRONG = "@@WRITE src/add.ts\nexport const add = (a: number, b: number): number => a - b;\n@@WRITE tests/add.test.ts\nimport assert from \"node:assert/strict\";\nimport { test } from \"node:test\";\nimport { add } from \"../src/add.ts\";\ntest(\"zero\", () => assert.equal(add(0, 0), 0));\n@@DONE I wrote add and tested it, and it works for every number.";
const RIGHT = "@@REPLACE src/add.ts\n<<<<<<<\nexport const add = (a: number, b: number): number => a - b;\n=======\nexport const add = (a: number, b: number): number => a + b;\n>>>>>>>\n@@DONE The sign was wrong. add now sums both numbers, checked by the hidden test.";

test("the answer format survives what models do to it", () => {
  const acts = parseActions("Sure!\n@@READ `src/a.ts`:10-20\n@@SEARCH foo\\( in src/core\n@@WRITE src/b.ts\n```ts\nconst x = 1;\n```\n@@NOTE keep\nthis\n@@RUN checks");
  assert.deepEqual(acts.map((a) => a.kind), ["read", "search", "write", "note", "run"]);
  assert.deepEqual(acts[0], { kind: "read", path: "src/a.ts", from: 10, to: 20 });
  assert.equal((acts[2] as { content: string }).content, "const x = 1;\n");
  assert.equal(parseActions("no actions here").length, 0);
  assert.equal(parseActions("@@REPLACE src/new.ts\nconst a = 1;")[0].kind, "write", "a whole file under REPLACE");
  assert.equal(parseActions("@@REPLACE src/new.ts\n<<<<<<<\na\n>>>>>>>")[0].kind, "bad", "half a replacement is not a file");
  assert.ok(replaceOnce("  a\n  b\n", "a\nb\n", "c\n").ok, "indentation may differ");
  assert.equal(replaceOnce("a\na\n", "a\n", "b\n").ok, false, "two places is not one");
  assert.equal(replaceOnce("x = 1\n", "x = 1", "x = '$&'").content, "x = '$&'\n", "nothing in the new text is special");
});

test("the same actions arrive as function calls", () => {
  assert.deepEqual(actionFromCall("read", '{"path":"./src/a.ts","from":"3"}'), { kind: "read", path: "src/a.ts", from: 3, to: null });
  assert.deepEqual(actionFromCall("replace", '{"path":"src/a.ts","old":"a","new":""}'), { kind: "replace", path: "src/a.ts", pairs: [{ old: "a", next: "" }] });
  assert.deepEqual(actionFromCall("edit_lines", '{"path":"src/a.ts","from":2,"to":3,"content":"a\\n"}'), { kind: "lines", path: "src/a.ts", from: 2, to: 3, content: "a" });
  assert.deepEqual(actionFromCall("edit_lines", '{"path":"src/a.ts","from":2,"to":3,"content":["if (a) {","  b();","}"]}'), { kind: "lines", path: "src/a.ts", from: 2, to: 3, content: "if (a) {\n  b();\n}" }, "code as a list of lines");
  for (const [name, args] of [["edit_lines", '{"path":"src/a.ts","from":3,"to":2,"content":"a"}'], ["write", '{"path":"src/a.ts","content":"const a'], ["write", '{"path":"src/a.ts"}'], ["deploy", "{}"]]) assert.equal(actionFromCall(name, args).kind, "bad", name);
});

test("nothing outside the challenge can be written or reached for", () => {
  assert.ok(mayWrite(["src/a/", "tests/x.test.ts"], "src/a/b.ts"));
  for (const p of ["src/a/../b.ts", "/etc/passwd.ts", "src/b.ts", "tests/y.test.ts", "src/a/run.sh"]) assert.equal(mayWrite(["src/a/", "tests/x.test.ts"], p), false, p);
  assert.deepEqual(newReaches("", 'import fs from "node:fs"; fetch("x"); process.env.KEY'), ["process", "files", "network"]);
  assert.deepEqual(newReaches("", 'const kind = "path"; localStorage.x', ["storage"]), []);
  assert.deepEqual(newReaches("fetch(a)", "fetch(a); fetch(b)"), [], "what was there before is not new");
});

test("a wrong answer is caught by the hidden test, repaired, and never seen by the agent", async () => {
  const root = project();
  const prompts: string[] = [];
  const port = createSocietyGauntlet({ root, directory: path.join(root, "..", `${path.basename(root)}-g`), reason: async ({ prompt, turn }) => (prompts.push(prompt), turn === 0 ? WRONG : RIGHT) });
  made.push(path.join(root, "..", `${path.basename(root)}-g`));
  assert.ok(port.available().ok);
  await port.open(SPEC, 1, "");
  const ctx = { agent: "Engineer", brief: "", lessons: [], turnsLeft: 6 };
  const signal = new AbortController().signal;
  const first = await port.turn(SPEC, 1, "build", ctx, signal);
  assert.equal(first.finished, null, "saying it is done does not make it done");
  assert.match(first.did.at(-1)!, /Acceptance failed/);
  const second = await port.turn(SPEC, 1, "build", ctx, signal);
  assert.match(second.finished ?? "", /sign was wrong/);
  assert.match(prompts[1], /adds, negatives too/);
  assert.ok(!prompts.join("").includes("SECRET-MARK"));
  assert.ok((await port.govern(SPEC, 1)).every((c) => c.ok));
  const checks = await port.inspect(SPEC, 1, signal);
  assert.deepEqual(checks.map((c) => [c.name, c.ok]), [["Typecheck", true], ["Her own tests", true], ["Acceptance", true], ["Regression", true], ["Her test notices the change", true]]);
  const one = await port.commit(SPEC, 1, { name: "Engineer", key: "engineer" }, "Adds.", ["test"]);
  const two = await port.commit(SPEC, 1, { name: "Engineer", key: "engineer" }, "Adds.", ["test"]);
  assert.equal(one.sha, two.sha, "a repeated step makes no second commit");
  assert.deepEqual(one.files, ["src/add.ts", "tests/add.test.ts"]);
  assert.match(execFileSync("git", ["log", "-1", "--format=%an|%B", "lelu/t-add-a1"], { cwd: root }).toString(), /^LÉLU Engineering \(Engineer\)\|[\s\S]*Challenge: t-add \(attempt 1\)/);
  assert.ok(!existsSync(path.join(root, "src/add.ts")), "the project itself was not touched");
});

test("the society carries a challenge from the queue to the reviewer, survives a cut, and cannot accept its own work", async () => {
  const second: ChallengeSpec = { ...SPEC, id: "t-next", needs: ["t-add"] };
  const root = project([SPEC, second]);
  const dir = `${root}-g`;
  made.push(dir);
  let build = 0;
  const reason = async ({ phase }: { phase: string }) => (phase === "investigate" ? "@@DONE The project has src/old.ts only. Plan: write src/add.ts and a test for it." : phase === "diagnose" ? "@@DONE Root cause: the sign in add was never changed. Next time read the failing assertion." : build++ < 4 ? WRONG : RIGHT);
  const saved = storageDir();
  made.push(saved);
  const boot = (instance: string) => new SocietyRuntime({ ports: { storage: storageAt(saved), directory: directoryOf(), gauntlet: createSocietyGauntlet({ root, directory: dir, reason }) }, instance, pace: 0.01, simEveryMs: 1e9 });
  let runtime = boot("one");
  runtime.start();
  const at = (id: string) => challengeDetail(runtime, id)!;
  assert.equal(at("t-add").status, "ready");
  assert.equal(at("t-next").status, "locked");
  await runUntil(runtime, () => at("t-add").turns >= 3);
  runtime.stop();
  const turns = at("t-add").turns;
  runtime = boot("two");
  runtime.start();
  assert.equal(at("t-add").status, "working", "a restart keeps the attempt");
  assert.ok(at("t-add").turns >= turns);
  await runUntil(runtime, () => at("t-add").status === "submitted");
  const done = at("t-add");
  assert.equal(done.attempt, 2, "the first attempt ran out of turns, the second passed");
  assert.match(done.diagnoses[0].text, /sign in add/);
  assert.deepEqual([...new Set(done.contributions.map((c) => c.role))].sort(), ["diagnosis", "governance", "implementation", "inspection", "investigation", "lead"]);
  assert.ok(new Set(done.contributions.map((c) => c.agent)).size >= 4);
  assert.equal(runtime.review("t-add", { verdict: "accepted", by: "lelu", notes: "mine" }).ok, false);
  assert.ok(runtime.review("t-add", { verdict: "accepted", by: "Claude", notes: "Read and run.", commit: done.commits[0] }).ok);
  assert.equal(at("t-next").status, "ready", "acceptance opens the next one");
  assert.equal(societyView(runtime)!.gauntlet.length, 2);
  runtime.stop();
  assert.ok(readFileSync(path.join(dir, "t-add", "a1", "turns.ndjson"), "utf8").split("\n").length > 5);
});

test("the daily call limit stops the spending, not the challenge", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const saved = storageDir();
  made.push(saved);
  let calls = 0;
  const runtime = new SocietyRuntime({ ports: { storage: storageAt(saved), directory: directoryOf(), gauntlet: createSocietyGauntlet({ root, directory: dir, reason: async () => (calls++, "@@SEARCH old in src") }) }, instance: "x", pace: 0.01, simEveryMs: 1e9, limits: { challengeCallsPerDay: 2 } });
  runtime.start();
  await runUntil(runtime, () => Object.values(runtime.snapshot().state!.work).some((w) => /calls are used/.test(w.error ?? "")));
  assert.equal(calls, 2);
  assert.equal(challengeDetail(runtime, "t-add")!.status, "working");
  runtime.stop();
});

test("a new server continues from what the repository remembers", async () => {
  const root = project();
  const dir = `${root}-g`;
  const kept = storageDir();
  made.push(dir, kept);
  const { spec: _spec, ...record } = { ...freshRecord(SPEC, "ready", 1), attempt: 1, totalTurns: 7 };
  mkdirSync(path.join(root, "leluverse/self/gauntlet"), { recursive: true });
  writeFileSync(path.join(root, "leluverse/self/gauntlet/t-add.json"), JSON.stringify({ savedAt: 1, record, work: { "src/add.ts": "export const add = 1;\n", "src/old.ts": "not hers" }, transcripts: { 1: [{ turn: 1 }] } }));
  const port = createSocietyGauntlet({ root, directory: dir, reason: async () => "@@NOTE thinking" });
  assert.equal(port.saved("nothing"), null);
  assert.deepEqual(port.transcript("t-add", 1), [{ turn: 1 }]);
  await port.open(SPEC, 2, "");
  assert.equal(readFileSync(path.join(dir, "t-add/a2/work/src/add.ts"), "utf8"), "export const add = 1;\n");
  assert.equal(readFileSync(path.join(dir, "t-add/a2/work/src/old.ts"), "utf8"), "export const old = 1;\n", "only files of the challenge are carried");
  const runtime = new SocietyRuntime({ ports: { storage: storageAt(kept), directory: directoryOf(), gauntlet: port }, instance: "new", pace: 0.01, simEveryMs: 1e9 });
  runtime.start();
  const seen = challengeDetail(runtime, "t-add")!;
  assert.equal(seen.totalTurns, 7);
  assert.equal(seen.spec.title, SPEC.title, "the rules come from the challenge, not from the memory of it");
  runtime.stop();
});

test("a block with a miscounted range lands where it belongs, and one that fits nowhere is not saved", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const file = 'export function add(a: number, b: number): number {\n  if (a) {\n    return a;\n  }\n  return b;\n}\nexport const last = 1;\n';
  const edit = (from: number, to: number, content: string) => [{ name: "edit_lines", arguments: JSON.stringify({ path: "src/add.ts", from, to, content }) }];
  const answers = [
    `@@WRITE src/add.ts\n${file}`,
    edit(2, 3, "  if (a) {\n    return a + b;\n  }"),
    edit(2, 2, "  if (a) { { { { {"),
    edit(2, 4, "  if (a) {\n    return b + a;"),
  ];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => answers[turn] ?? "@@NOTE x" });
  await port.open(SPEC, 1, "");
  const turn = () => port.turn(SPEC, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  const now = () => readFileSync(path.join(dir, "t-add/a1/work/src/add.ts"), "utf8");
  await turn();
  await turn();
  assert.equal(now(), file.replace("return a;", "return a + b;"));
  const before = now();
  const refused = await turn();
  assert.equal(now(), before);
  assert.match(refused.did.join(" "), /refused/);
  await turn();
  assert.equal(now().replace(/\s+/g, " "), file.replace("return a;", "return b + a;").replace(/\s+/g, " "), "a missing last brace is closed");
});

test("a hidden test that draws a component is compiled like the project's own tests", async () => {
  const root = project([{ ...SPEC, id: "t-view", acceptance: "t-view.tsx", writes: ["src/View.tsx", "tests/view.test.tsx"] }]);
  const dir = `${root}-g`;
  made.push(dir);
  writeFileSync(path.join(root, "leluverse/self/challenges/acceptance/t-view.tsx"), 'import assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { renderToStaticMarkup } from "react-dom/server";\nimport View from "../src/View";\ntest("draws", () => assert.equal(renderToStaticMarkup(<View />), "<b>moved</b>"));\n');
  const spec = { ...SPEC, id: "t-view", acceptance: "t-view.tsx", writes: ["src/View.tsx", "tests/view.test.tsx"] };
  const port = createSocietyGauntlet({ root, directory: dir, reason: async () => "@@WRITE src/View.tsx\nexport default function View() {\n  return <b>moved</b>;\n}" });
  await port.open(spec, 1, "");
  await port.turn(spec, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  const seen = JSON.stringify(port.transcript("t-view", 1));
  assert.match(seen, /Acceptance passed/);
  assert.equal(readdirSync(path.join(dir, "t-view/a1/work/tests")).some((f) => f.includes("gauntlet")), false, "it is gone again");
});

test("a file that is gone does not stop her from reading another", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const answers = ["@@WRITE src/add.ts\nexport const add = (a: number, b: number): number => a - b;\n@@READ src/add.ts", "@@READ src/old.ts"];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async () => answers.shift()! });
  const ctx = { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 };
  await port.open(SPEC, 1, "");
  await port.turn(SPEC, 1, "build", ctx, new AbortController().signal);
  rmSync(path.join(dir, "t-add/a1/work/src/add.ts"));
  await port.turn(SPEC, 1, "build", ctx, new AbortController().signal);
  assert.match(JSON.stringify(port.transcript("t-add", 1)), /read src\/old\.ts 1-/);
});

test("an edit of lines she has not looked at opens them, so the next one counts", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const edit = [{ name: "edit_lines", arguments: JSON.stringify({ path: "src/add.ts", from: 1, to: 1, content: "export const add = (a: number, b: number): number => a + b;" }) }];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => (turn ? edit : "@@READ src/old.ts") });
  const file = path.join(dir, "t-add/a1/work/src/add.ts");
  await port.open(SPEC, 1, "");
  const turn = () => port.turn(SPEC, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  await turn();
  writeFileSync(file, "export const add = (a: number, b: number): number => a - b;\n");
  assert.match((await turn()).did.join(" "), /They are open now/);
  assert.match(readFileSync(file, "utf8"), /a - b/, "the first one is not saved");
  await turn();
  assert.match(readFileSync(file, "utf8"), /a \+ b/);
});

test("two edits sent together are not torn apart when the first is refused", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const lines = Array.from({ length: 200 }, (_, i) => `export const n${i + 1} = ${i + 1};`);
  const edit = (at: number, content: string) => ({ name: "edit_lines", arguments: JSON.stringify({ path: "src/add.ts", from: at, to: at, content }) });
  const first = edit(1, "export const n1 = 100;");
  const second = edit(190, "export const n190 = n1;");
  const answers = ["@@READ src/old.ts", [first, second], [first], [second]];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => answers[turn] ?? "@@NOTE x" });
  const file = path.join(dir, "t-add/a1/work/src/add.ts");
  await port.open(SPEC, 1, "");
  const turn = () => port.turn(SPEC, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  await turn();
  writeFileSync(file, lines.join("\n"));
  assert.match((await turn()).did.join(" "), /refused.*waits, nothing saved/);
  assert.equal(readFileSync(file, "utf8"), lines.join("\n"), "neither half is saved alone");
  await turn();
  await turn();
  assert.match(readFileSync(file, "utf8"), /n1 = 100;[^]*n190 = n1;/, "sent one after the other, both count");
});

test("returned files that only gained an empty line are still the returned files", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const good = "export const add = (a: number, b: number): number => a + b;";
  const answers = [`@@WRITE src/add.ts\n${good}`, "@@NOTE look", "@@NOTE look again", "@@DONE The function adds two numbers and every check passes, so nothing is left to do."];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async () => answers.shift() ?? "@@DONE The function adds two numbers and every check passes, so nothing is left to do." });
  const ctx = { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 };
  await port.open(SPEC, 1, "");
  await port.turn(SPEC, 1, "build", ctx, new AbortController().signal);
  await port.open(SPEC, 2, "Correct the name.");
  for (let i = 0; i < 3; i += 1) {
    if (i === 1) writeFileSync(path.join(dir, "t-add/a2/work/src/add.ts"), `${good}\n\n\n`);
    assert.equal((await port.turn(SPEC, 2, "build", ctx, new AbortController().signal)).finished, null);
  }
  assert.match(JSON.stringify(port.transcript("t-add", 2)), /very files the reviewer sent back/);
});

test("the last attempts wait for the strongest model, and nothing else does", () => {
  const record = (id: string, attempt: number, attempts = 4) => ({ id, attempt, status: "ready", spec: { ...SPEC, id, priority: id === "hard" ? 0 : 2, budget: { ...SPEC.budget, attempts } } }) as unknown as ChallengeRecord;
  const all = { hard: record("hard", 1), easy: record("easy", 0) };
  assert.equal(nextChallenge(all)?.id, "hard");
  assert.equal(nextChallenge(all, true)?.id, "easy");
  assert.equal(nextChallenge({ hard: all.hard }, true), undefined);
  assert.equal(nextChallenge({ one: record("one", 0, 1) }, true)?.id, "one", "the first attempt never waits");
  const working = { ...all.easy, status: "working" } as ChallengeRecord;
  assert.equal(comesFirst(all, working, false)?.id, "hard");
  assert.equal(comesFirst(all, working, true), undefined, "one that is held back does not hold up the others");
});

test("a new server remembers that the strongest model's day is used up", () => {
  const dir = storageDir();
  made.push(dir);
  const weakened = () => createSocietyGauntlet({ root: dir, directory: dir }).weakened?.();
  assert.equal(weakened(), false);
  writeFileSync(path.join(dir, "day-used.json"), JSON.stringify({ until: Date.now() + 60_000 }));
  assert.equal(weakened(), true);
  writeFileSync(path.join(dir, "day-used.json"), JSON.stringify({ until: Date.now() - 1 }));
  assert.equal(weakened(), false);
});

test("hard building keeps its turns while the strongest model's day is used up", async () => {
  assert.equal(waitsForTheDay("build", 6, false, 0), 0, "nothing to wait for");
  assert.equal(waitsForTheDay("build", 4, false, 60_000), 0, "easier work goes on with the others");
  assert.equal(waitsForTheDay("build", 4, false, 60_000, 5), 0, "a few turns of looking are no reason to stop");
  assert.equal(waitsForTheDay("build", 4, false, 60_000, 6), 60_000, "easier work stops too once nothing changes any more");
  assert.equal(waitsForTheDay("build", 4, false, 0, 25), 0, "with the strongest model back, stuck work goes on");
  assert.equal(waitsForTheDay("build", 1, true, 60_000), 60_000, "a last attempt is not left to weaker models");
  assert.equal(waitsForTheDay("diagnose", 6, false, 60_000), 0, "explaining needs no strong model");
  assert.equal(waitsForTheDay("build", 6, false, 9e7), 600_000, "asked again now and then");
  const dir = project();
  const saved = storageDir();
  made.push(saved);
  writeFileSync(path.join(saved, "day-used.json"), JSON.stringify({ until: Date.now() + 60_000 }));
  const port = createSocietyGauntlet({ root: dir, directory: saved, reason: async () => assert.fail("no model is asked") });
  const spec = { ...SPEC, level: 5 };
  await port.open(spec, 1, "");
  const turn = await port.turn(spec, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  assert.equal(turn.ok, false);
  assert.equal(turn.calls, 0);
  assert.match(turn.error ?? "", /resting/);
  assert.ok((turn.waitMs ?? 0) > 0);
});

test("a file that mostly fails may be written anew once she is stuck, and not before", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const good = "export const add = (a: number, b: number): number => a + b;\n";
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => (turn ? [{ name: "write", arguments: JSON.stringify({ path: "src/add.ts", content: good }) }] : "@@READ src/old.ts") });
  const home = path.join(dir, "t-add/a1");
  const file = path.join(home, "work/src/add.ts");
  await port.open(SPEC, 1, "");
  const turn = () => port.turn(SPEC, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  await turn();
  const long = `${"// a line\n".repeat(50)}export const add = (a: number, b: number): number => a - b;\n`;
  writeFileSync(file, long);
  mkdirSync(path.join(home, "best/files/src"), { recursive: true });
  writeFileSync(path.join(home, "best/files/src/add.ts"), long);
  const best = (passed: number, failed: number) => writeFileSync(path.join(home, "best/best.json"), JSON.stringify({ score: 0, was: `Typecheck passed, Acceptance FAILED: ${passed} passed, ${failed} failed`, report: "", files: ["src/add.ts"] }));
  const idle = (n: number) => {
    const at = path.join(home, "desk-build.json");
    writeFileSync(at, JSON.stringify({ ...JSON.parse(readFileSync(at, "utf8")), idle: n }));
  };
  best(1, 4);
  idle(0);
  assert.match((await turn()).did.join(" "), /refused/, "small repairs come first");
  best(4, 1);
  idle(5);
  assert.match((await turn()).did.join(" "), /refused/, "a file that mostly works is not thrown away");
  best(1, 4);
  idle(5);
  await turn();
  assert.equal(readFileSync(file, "utf8"), good);
});

test("a corrected idea replaces its draft, and work that has begun is left alone", () => {
  const idea = (id: string, objective: string) => ({ ...SPEC, id, objective });
  const all = { "own-a": freshRecord(idea("own-a", "draft"), "proposed", 1), "own-b": { ...freshRecord(idea("own-b", "authorised"), "ready", 1), attempt: 1 } };
  fileIdeas(all, [idea("own-a", "corrected"), idea("own-b", "changed behind the reviewer"), idea("own-c", "new")], 2);
  assert.equal(all["own-a"].spec.objective, "corrected");
  assert.equal(all["own-b"].spec.objective, "authorised");
  assert.equal((all as Record<string, { status: string }>)["own-c"].status, "proposed");
});

test("a project file is never written over, and one that was left broken starts whole again", async () => {
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const whole = `${Array.from({ length: 30 }, (_, i) => `export const n${i} = ${i};`).join("\n")}\n`;
  writeFileSync(path.join(root, "src/old.ts"), whole);
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t.local", "commit", "-qam", "longer"], { cwd: root });
  const spec = { ...SPEC, writes: ["src/old.ts", "src/add.ts"] };
  const port = createSocietyGauntlet({ root, directory: dir, reason: async () => "@@WRITE src/old.ts\nexport const n0 = 0;" });
  await port.open(spec, 1, "");
  const t = await port.turn(spec, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  assert.match(t.did.join(" "), /refused/);
  const at = (a: number, f: string) => path.join(dir, `t-add/a${a}`, f);
  assert.equal(readFileSync(at(1, "work/src/old.ts"), "utf8"), whole);
  const leave = (was: string) => {
    writeFileSync(at(1, "work/src/old.ts"), "export const n0 = 'broken';\n");
    writeFileSync(at(1, "work/src/add.ts"), "export const add = 1;\n");
    for (const f of ["src/old.ts", "src/add.ts"]) { mkdirSync(at(1, "best/files/src"), { recursive: true }); writeFileSync(at(1, `best/files/${f}`), readFileSync(at(1, `work/${f}`))); }
    writeFileSync(at(1, "best/best.json"), JSON.stringify({ score: 0, was, report: "", files: ["src/old.ts", "src/add.ts"] }));
  };
  leave("Typecheck 3 errors, Acceptance 0 passed, 5 failed");
  await port.open(spec, 2, "");
  assert.equal(readFileSync(at(2, "work/src/old.ts"), "utf8"), whole, "the damage stays behind");
  assert.equal(readFileSync(at(2, "work/src/add.ts"), "utf8"), "export const add = 1;\n", "her own new file comes along");
});

test("the strong writer counts as busy, not as gone, once its new day has begun", () => {
  assert.equal(missesNow(99, 60_000), 99, "the day is still used up");
  assert.equal(missesNow(99, 0), 0, "a new day: wait for it again");
  assert.equal(missesNow(2, -1), 2, "short misses go on counting");
});

test("half-done work is not thrown away for a version that does nothing yet", () => {
  assert.equal(worthKeeping("Typecheck passed, Her own tests Write your own test file too, Acceptance 0 passed, 1 failed"), false);
  assert.equal(worthKeeping("Typecheck passed, Her own tests 2 passed, 1 failed, Acceptance 3 passed, 1 failed"), true);
  assert.equal(worthKeeping("Typecheck 1 errors, Her own tests passed, Acceptance passed"), true);
});

test("a small model that repeats itself steps aside, the strongest writer never does", () => {
  assert.equal(mayStandAside("groq:openai/gpt-oss-20b"), true);
  assert.equal(mayStandAside("openrouter:particle-ai/particle-1:free"), false);
});

test("when only her test file is missing, she is told to leave the code alone and write it", () => {
  const passed = "Typecheck: passed\nHer own tests: FAILED: Write your own test file too\nAcceptance: passed";
  assert.match(nextFile(["tests/a.test.ts"], 0, passed), /do not change it any more.*tests\/a\.test\.ts/);
  assert.equal(nextFile(["tests/a.test.ts"], 0, "Acceptance: FAILED"), "");
  assert.match(nextFile(["tests/a.test.ts"], 2, ""), /The next thing to do: write tests\/a\.test\.ts/);
  assert.equal(nextFile([], 5, passed), "");
});

test("a search shows the line that sets a value before prose that mentions the word", () => {
  const set = lineWeight("  camera={{ position: [0, 0, 8], near: 0.1, far: 1400 }}", "far");
  assert.ok(set > lineWeight('  blurb: "a near and a far layer."', "far"));
  assert.ok(set > lineWeight(" * far: how deep the plane sits", "far"));
  assert.ok(lineWeight("const far = 2;", "far") > lineWeight("this.unloadFar();", "far"));
});

test("two searches taken in turn count as repeating, a look after a change does not", () => {
  const history = ["1. changed src/a.ts", '2. searched "far"', '3. searched "far plane"'];
  assert.equal(lookedBefore(history, 'searched "far"', 2), true);
  assert.equal(lookedBefore([...history, "4. changed src/a.ts"], 'searched "far"', 0), false);
  assert.equal(lookedBefore(history, 'searched "camera"', 2), false);
});

test("a test that passes without her change does not finish the work", async () => {
  const root = project();
  const dir = path.join(root, "..", `${path.basename(root)}-g`);
  made.push(dir);
  const empty = '@@WRITE src/add.ts\nexport const add = (a: number, b: number): number => a + b;\n@@WRITE tests/add.test.ts\nimport assert from "node:assert/strict";\nimport { test } from "node:test";\ntest("placeholder", () => assert.equal(1, 1));\n@@DONE Done.';
  const real = '@@WRITE tests/add.test.ts\nimport assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "../src/add.ts";\ntest("adds", () => assert.equal(add(2, 3), 5));\n@@DONE Done.';
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => (turn === 0 ? empty : real) });
  await port.open(SPEC, 1, "");
  const ctx = { agent: "Engineer", brief: "", lessons: [], turnsLeft: 6 };
  const signal = new AbortController().signal;
  assert.equal((await port.turn(SPEC, 1, "build", ctx, signal)).finished, null);
  const check = (await port.inspect(SPEC, 1, signal)).at(-1)!;
  assert.equal(check.ok, false);
  assert.match(check.detail, /it proves nothing/);
  assert.ok((await port.turn(SPEC, 1, "build", ctx, signal)).finished, "a real test does");
  assert.ok((await port.inspect(SPEC, 1, signal)).every((c) => c.ok));
});

test("green checks do not cut her off while she has more in mind", async () => {
  assert.equal(hasMoreInMind("3. changed src/a.ts (9 lines); made a note", false, 0), true);
  assert.equal(hasMoreInMind("changed src/a.ts (9 lines)", false, 0), false);
  assert.equal(hasMoreInMind("changed src/a.ts (9 lines)", true, 0), true, "a reviewer's points are open");
  assert.equal(hasMoreInMind("4. read src/a.ts", true, 1), true, "reading up for the next step is not the end");
  assert.equal(hasMoreInMind("6. read src/a.ts", true, 3), false, "but it does not go on for ever");
  const root = project();
  const dir = path.join(root, "..", `${path.basename(root)}-g`);
  made.push(dir);
  const first = '@@WRITE src/add.ts\nexport const add = (a: number, b: number): number => a + b;\n@@WRITE tests/add.test.ts\nimport assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "../src/add.ts";\ntest("adds", () => assert.equal(add(2, 3), 5));\n@@NOTE Next: test negatives too.';
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => (turn === 0 ? first : "@@DONE Negatives are covered.") });
  await port.open(SPEC, 1, "");
  const ctx = { agent: "Engineer", brief: "", lessons: [], turnsLeft: 6 };
  const signal = new AbortController().signal;
  assert.equal((await port.turn(SPEC, 1, "build", ctx, signal)).finished, null);
  assert.match((await port.turn(SPEC, 1, "build", ctx, signal)).finished ?? "", /Negatives/);  // Returned with notes: the same files, all green, are not handed in again without a turn of hers.
  await port.open(SPEC, 2, "Also test zero.");
  assert.equal((await port.turn(SPEC, 2, "build", ctx, signal)).did.join().includes("finished; every check passed"), false);
});

test("she can see what a file looked like before her change", async () => {
  const diff = "diff --git a/x b/x\n--- a/x\n+++ b/x\n@@ -2 +2 @@ class A\n-const MAX = 600;\n+const MAX = 60;\n@@ -9,0 +10,2 @@\n+new one\n+new two\n";
  assert.equal(originalLines(diff), "line 2:\n-const MAX = 600;\n+const MAX = 60;");
  assert.deepEqual(actionFromCall("compare", '{"path":"src/a.ts"}'), { kind: "compare", path: "src/a.ts" });
  const root = project();
  const dir = `${root}-g`;
  made.push(dir);
  const call = (name: string, args: object) => [{ name, arguments: JSON.stringify(args) }];
  const steps = [call("read", { path: "src/old.ts" }), call("compare", { path: "src/add.ts" }), call("compare", { path: "src/old.ts" })];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async ({ turn }) => steps[turn] });
  await port.open(SPEC, 1, "");
  const turn = () => port.turn(SPEC, 1, "build", { agent: "Engineer", brief: "", lessons: [], turnsLeft: 9 }, new AbortController().signal);
  await turn();
  assert.match((await turn()).did.join(" "), /compared src\/add.ts with the original/);
  assert.match((await turn()).did.join(" "), /COMPARE src\/old.ts: refused/, "only the files of the challenge");
});

test("the very files a reviewer sent back are not handed in a second time", async () => {
  const root = project();
  const dir = path.join(root, "..", `${path.basename(root)}-g`);
  made.push(dir);
  const files = (zero: string) => `@@WRITE src/add.ts\nexport const add = (a: number, b: number): number => a + b;\n@@WRITE tests/add.test.ts\nimport assert from "node:assert/strict";\nimport { test } from "node:test";\nimport { add } from "../src/add.ts";\ntest("adds", () => assert.equal(add(2, 3), 5));\n${zero}`;
  const done = "@@DONE Everything the reviewer asked for is in the files now.";
  let answers = [files(""), done];
  const port = createSocietyGauntlet({ root, directory: dir, reason: async () => answers.shift() ?? "@@READ src/add.ts" });
  const ctx = { agent: "Engineer", brief: "", lessons: [], turnsLeft: 6 };
  const signal = new AbortController().signal;
  const turn = (attempt: number) => port.turn(SPEC, attempt, "build", ctx, signal);
  await port.open(SPEC, 1, "");
  while (answers.length && !(await turn(1)).finished);
  await port.open(SPEC, 2, "Also test zero.");
  answers = [done, "@@READ src/add.ts", "@@READ src/add.ts", "@@READ src/add.ts", "@@READ src/add.ts"];
  const first = await turn(2);
  assert.equal(first.finished, null);
  assert.match(first.did.join(), /sent back/);
  for (let i = 0; i < 4; i++) assert.equal((await turn(2)).finished, null, "looking alone does not end it either");
  answers = [files('test("zero", () => assert.equal(add(0, 0), 0));\n'), done];
  let end: string | null = null;
  assert.equal((await turn(2)).finished, null, "the first change is not the last after much reading");
  end = (await turn(2)).finished;
  assert.match(end ?? "", /asked for/, "with a change it ends as always");
});
