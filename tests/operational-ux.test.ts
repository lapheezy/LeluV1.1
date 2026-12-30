/** One record of what is on screen, start in stages, and unfinished work sorted rather than fed. */
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";

const memory = new Map<string, string>();
const page = new EventTarget() as EventTarget & Record<string, unknown>;
page.localStorage = {
  getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k), key: (i: number) => [...memory.keys()][i] ?? null,
  get length() { return memory.size; },
};
page.setTimeout = setTimeout;
page.clearTimeout = clearTimeout;
Object.assign(globalThis, { window: page });

const { default: SurfaceState } = await import("../src/core/interface/SurfaceState");
const stages = await import("../src/core/perf/startupStages");
const { recoveryOf } = await import("../src/core/presence/recovery");
const { plainLine } = await import("../src/app/scene/genesis/home/ReplyTicker");
const { commandFor } = await import("../plugins/selfJournalApi");
type PlaybookStep = Parameters<typeof commandFor>[1];
const { stageGroups } = await import("../plugins/startupStageChunks");

beforeEach(() => { memory.clear(); SurfaceState.resetForTests(); stages.resetStagesForTests(); });

test("opening one sheet folds the other, and the conversation is not a sheet", () => {
  SurfaceState.open("zodiac");
  SurfaceState.open("core");
  assert.equal(SurfaceState.openSheet(), "core");
  assert.equal(SurfaceState.get("zodiac"), "minimized", "the zodiac keeps its line");
  SurfaceState.open("recovery");
  assert.equal(SurfaceState.get("core"), "closed");
  assert.equal(SurfaceState.get("chat"), "open");
});

test("a zodiac that was closed is not brought back by flying past it", () => {
  SurfaceState.zodiacNear(true);
  assert.equal(SurfaceState.get("zodiac"), "minimized", "near offers a line, never the whole card");
  SurfaceState.close("zodiac");
  SurfaceState.zodiacNear(false);
  SurfaceState.zodiacNear(true);
  assert.equal(SurfaceState.get("zodiac"), "closed");
  SurfaceState.open("zodiac");
  SurfaceState.zodiacNear(false);
  assert.equal(SurfaceState.get("zodiac"), "open", "one they opened stays until they fold it");
});

test("a lowered chat is still lowered after a reload; an open sheet is not", () => {
  SurfaceState.minimize("chat");
  SurfaceState.open("core");
  SurfaceState.resetForTests();
  assert.equal(SurfaceState.get("chat"), "minimized");
  assert.equal(SurfaceState.openSheet(), null);
});

test("each stage starts once the one before it is done, and a listener that throws stops nobody", () => {
  const ran: string[] = [];
  stages.whenStage("brain", () => { throw new Error("optional"); });
  stages.whenStage("brain", () => ran.push("brain"));
  stages.whenStage("world", () => ran.push("world"));
  stages.beginStartup();
  assert.deepEqual(ran, []);
  stages.stageDone("conversation");
  assert.deepEqual(ran, ["brain"]);
  stages.stageDone("brain");
  assert.deepEqual(ran, ["brain", "world"]);
  stages.whenStage("world", () => ran.push("late"));
  assert.equal(ran.at(-1), "late", "somebody who asks afterwards is answered at once");
});

const talk = (id: string, updatedAt: number, over = {}) => ({ id, title: id, updatedAt, processing: false, messages: [{ role: "user", text: "hello" }], ...over });
const subject = (kind: string, id: string, over = {}) => ({ key: `${kind}:${id}`, kind, about: id, at: 50, conversationId: id, waved: false, ...over });
const sort = (priorities: unknown[], conversations: unknown[], over = {}) => recoveryOf({
  context: { priorities, running: [], turns: {} } as never, conversations: conversations as never, activeId: "now", openItems: () => [], dismissedAt: () => null, ...over,
});

test("five questions, and every conversation is under one of them", () => {
  const r = sort([subject("unanswered", "vest"), subject("asked-you", "voice", { waved: true }), subject("decision", "ship")], [talk("now", 90), talk("vest", 50), talk("voice", 50), talk("old", 10)]);
  assert.deepEqual(r.active.map((i) => i.conversationId), ["now"]);
  assert.deepEqual(r.tasks.map((i) => i.title), ["ship"]);
  assert.deepEqual(r.suggested.map((i) => i.conversationId), ["vest"]);
  assert.deepEqual(r.history.map((i) => [i.conversationId, i.dismissed]), [["voice", true], ["old", false]]);
  assert.equal(r.waiting, 2, "what was set aside does not count");
});

test("set aside holds until something new happens there", () => {
  const s = [subject("unanswered", "vest")];
  assert.equal(sort(s, [talk("vest", 50)], { dismissedAt: () => 60 }).suggested.length, 0);
  assert.equal(sort(s, [talk("vest", 50)], { dismissedAt: () => 40 }).suggested.length, 1);
});

test("the strip is one plain line", () => {
  assert.equal(plainLine("## Plan\n\n- **Hem**: see [the note](https://x.y)\n```ts\nlong()\n```"), "Plan Hem: see the note (code)");
  assert.ok(plainLine("word ".repeat(400)).length < 400);
});

test("nothing draws its own second recovery offer or its own zodiac visibility", () => {
  assert.equal(existsSync("src/app/scene/genesis/PreviousWorkRestore.tsx"), false);
  const from = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? from(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));
  assert.deepEqual(from("src/app/scene/genesis").filter((f) => readFileSync(f, "utf8").includes("previous-work-restore\"")), []);
});

test("the three start stages are bundled in the order they are needed", () => {
  const groups = stageGroups();
  assert.equal(groups.length, 3);
  for (let i = 1; i < groups.length; i += 1) assert.ok(groups[i - 1].priority > groups[i].priority && groups[i].priority > 0, "shared code goes to the earliest stage");
});

test("no step of the VPS workflow holds the whole secrets context", () => {
  const dir = ".github/workflows";
  for (const file of readdirSync(dir)) {
    assert.doesNotMatch(readFileSync(path.join(dir, file), "utf8").replace(/^\s*#.*$/gm, ""), /toJSON\(\s*secrets\s*\)/, file);
  }
  const yml = readFileSync(`${dir}/contabo-provider-env.yml`, "utf8");
  assert.equal(yml.match(/secrets\.LELU_VPS_SSH_KEY \}\}/g)?.length, 1, "one step reads the private key");
  assert.match(yml, /persist-credentials: false/);
});

test("she can replay the check herself: every step is one her runner executes", () => {
  const playbook = JSON.parse(readFileSync("leluverse/self/playbooks/operational-ux.json", "utf8")) as { steps: PlaybookStep[] };
  for (const step of playbook.steps) assert.equal(commandFor(process.cwd(), step, step.args as string[])[2], step.script);
});
