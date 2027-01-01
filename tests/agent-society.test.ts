/**
 * LÉLU — the agent society: acceptance tests A to J.
 *
 * The real runtime over the real file storage, with a clock the test
 * moves. Nothing about the agents' work is mocked except, in J, the host
 * tools (the real ones are exercised by scripts/verify-agent-society.ts).
 */

import assert from "node:assert/strict";
import { appendFileSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, type TestContext } from "node:test";
import { createSocietyStorage, forgetInstanceForTests } from "../plugins/societyStorage.ts";
import { sameBehaviour } from "../plugins/societyEngineering.ts";
import { boardIdentities, identityKeys, identityOf } from "../src/core/society/directory";
import { AGENT_TEMPLATES, agentFromTemplate, EXECUTIVE_AGENT_TEMPLATES } from "../src/core/agents/AgentTemplates";
import type { LeluAgent } from "../src/core/agents/AgentTypes";
import type { SocietyIdentity, SocietyLimits } from "../src/core/society/contract";
import { LIFECYCLE } from "../src/core/society/contract";
import { authorize, grantsFor, OWNER_ONLY } from "../src/core/society/governance";
import { GENESIS_HASH, verifyChain } from "../src/core/society/ledger";
import { createWorld, foundRegion, stepCosmos } from "../src/core/society/livingCosmos";
import type { EngineeringPort, RepoFinding, SocietyPorts } from "../src/core/society/ports";
import { SocietyRuntime } from "../src/core/society/SocietyRuntime";
import { cleanAgent } from "../src/core/society/boot";
import { buildCosmosDestinations } from "../src/core/cosmos/CosmosLiveMap";
import { EXECUTIVES } from "../src/core/executive/ExecutiveBoard";
import { v3Graph } from "../src/core/neural/multiverse/Aspects";
import { agentProfile, relationshipDetail, societyView, workDetail } from "../src/core/society/view";

const START = Date.parse("2026-01-05T08:00:00Z");

class Directory {
  private listeners = new Set<() => void>();
  constructor(public agents: LeluAgent[]) {}
  list = (): SocietyIdentity[] => {
    const keys = identityKeys(this.agents);
    return [...boardIdentities(), ...this.agents.map((a) => identityOf(a, keys.get(a.id)!))];
  };
  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
  change(agents: LeluAgent[]) {
    this.agents = agents;
    for (const l of this.listeners) l();
  }
}
const roster = () => [...AGENT_TEMPLATES, ...EXECUTIVE_AGENT_TEMPLATES].map((t) => agentFromTemplate(t));

let serial = 0;
function world(t: TestContext, extra: Partial<SocietyPorts> = {}, limits: Partial<SocietyLimits> = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "society-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const clock = { now: START };
  const directory = new Directory(roster());
  const boot = (quick = false) => {
    const storage = createSocietyStorage(dir);
    let saves = 0;
    if (quick) {
      // Same runtime, values held in memory: a day of real fsyncs would measure the disk.
      const ledger: Array<{ seq: number }> = [];
      Object.assign(storage, {
        writeState: () => void (saves += 1),
        writeWorld: () => undefined,
        appendEvents: (e: Array<{ seq: number }>) => void ledger.push(...structuredClone(e)),
        lastEvent: () => ledger.at(-1) ?? null,
        readEvents: (since: number, limit: number) => ledger.slice(since, since + limit),
        memory: { read: () => null, write: () => undefined },
        beat: () => true,
      });
    }
    const instance = `test-${(serial += 1)}`;
    const runtime = new SocietyRuntime({ ports: { storage: storage as never, directory, ...extra }, instance, now: () => clock.now, limits, seed: 7 });
    runtime.start();
    return { storage, runtime, instance, saves: () => saves };
  };
  /** `seconds` of society time, two seconds a pass. */
  const run = async (runtime: SocietyRuntime, seconds: number, until?: () => boolean, pass = 2) => {
    for (let i = 0; i < seconds / pass; i += 1) {
      clock.now += pass * 1000;
      await runtime.tick();
      if (until?.()) return true;
    }
    return false;
  };
  const events = (storage: ReturnType<typeof createSocietyStorage>) => storage.readEvents(0, 1e6) as unknown as Array<{ seq: number; type: string; actor: string; workId: string | null; text: string; data?: Record<string, unknown> }>;
  return { dir, clock, directory, boot, run, events };
}

test("A. the society starts and keeps working with nobody asking", async (t) => {
  const w = world(t);
  const { runtime, storage } = w.boot();
  assert.equal(runtime.snapshot().mode, "leader");
  await w.run(runtime, 20 * 60);
  const { state, world: cosmos } = runtime.snapshot();
  assert.ok(state!.totals.completed > 40, `finished ${state!.totals.completed}`);
  assert.ok(cosmos!.regions.length >= 1 && cosmos!.totals.built >= 5);
  // Every agent went through the lifecycle and can still be reached.
  for (const a of Object.values(state!.agents)) {
    assert.ok(a.cycle > 0, `${a.identity.name} never woke`);
    assert.ok(LIFECYCLE.includes(a.stage));
    assert.equal(a.heartbeatAt, w.clock.now);
  }
  // Every objective says why, for whom, and how it will be known to be done.
  for (const item of Object.values(state!.work)) {
    assert.ok(item.origin.detail && item.purpose && item.expectedOutcome && item.completion.length && item.verification.length, item.title);
    if (item.status === "done") assert.ok(item.evidence.some((e) => e.label === "Verified"), `${item.title} was not verified`);
  }
  assert.ok(verifyChain(w.events(storage) as never, { seq: 0, hash: GENESIS_HASH }).ok);
});

test("B. a killed process loses nothing and repeats nothing", async (t) => {
  const w = world(t);
  const first = w.boot();
  // Stop in the middle of a multi-step build, with a step marked running and the process gone.
  const midBuild = await w.run(first.runtime, 1200, () => Object.values(first.runtime.snapshot().state!.work).some((x) => x.tool === "cosmos.build" && x.steps.some((s) => s.status === "done") && x.steps.some((s) => s.status === "running")));
  assert.ok(midBuild, "a build was interrupted");
  const before = structuredClone(first.runtime.snapshot().state!);
  const cut = Object.values(before.work).find((x) => x.tool === "cosmos.build" && x.status === "active")!;
  const skills = Object.fromEntries(Object.entries(before.agents).map(([k, a]) => [k, a.completed]));
  forgetInstanceForTests(first.instance);
  w.clock.now += 60_000;

  const second = w.boot();
  assert.equal(second.runtime.snapshot().mode, "leader");
  const after = second.runtime.snapshot().state!;
  assert.equal(after.boots, 2);
  assert.equal(after.recoveries.at(-1)!.clean, false);
  assert.ok(after.recoveries.at(-1)!.resumedWork.includes(cut.id));
  for (const [key, a] of Object.entries(after.agents)) {
    assert.equal(a.completed, skills[key]);
    assert.deepEqual(a.identity, before.agents[key].identity);
  }
  assert.equal(after.work[cut.id].assignedTo, cut.assignedTo);
  assert.equal(after.work[cut.id].lease!.instance, second.instance);
  await w.run(second.runtime, 300, () => second.runtime.snapshot().state!.work[cut.id]?.status === "done");
  const finished = second.runtime.snapshot().state!.work[cut.id];
  assert.equal(finished.status, "done");
  // Each planned structure exists exactly once.
  const region = second.runtime.snapshot().world!.regions.find((r) => r.id === cut.input.regionId)!;
  for (const step of finished.steps) assert.equal(region.structures.filter((s) => s.opId === `${cut.id}:${step.id}:0`).length, 1, step.title);
  const all = w.events(second.storage);
  assert.ok(verifyChain(all as never, { seq: 0, hash: GENESIS_HASH }).ok, "the ledger is one unbroken chain across the crash");
  assert.equal(all.filter((e) => e.type === "work.completed" && e.workId === cut.id).length, 1);
});

test("B2. a step whose effect was saved just before the crash is not applied twice", async (t) => {
  const w = world(t);
  const first = w.boot();
  const running = () => Object.values(first.runtime.snapshot().state!.work).find((x) => x.tool === "cosmos.build" && x.status === "active" && x.steps.some((s) => s.status === "running"));
  assert.ok(await w.run(first.runtime, 1200, () => !!running()));
  const item = running()!;
  const statePath = path.join(w.dir, "state.json");
  const saved = readFileSync(statePath);
  // The step runs and the world is saved; the state and ledger writes that should follow never happen.
  await w.run(first.runtime, 2);
  const built = first.runtime.snapshot().world!.totals.built;
  writeFileSync(statePath, saved);
  forgetInstanceForTests(first.instance);
  const second = w.boot();
  assert.equal(second.runtime.snapshot().world!.totals.built, built);
  await w.run(second.runtime, 2, () => second.runtime.snapshot().state!.work[item.id].steps.some((s) => s.status === "done"));
  assert.equal(second.runtime.snapshot().world!.totals.built, built, "the structure was not built a second time");
  assert.ok(second.runtime.snapshot().state!.totals.duplicatesPrevented > 0);
});

test("B3. a torn ledger line is repaired from the outbox; an edited one is found by the audit", async (t) => {
  const w = world(t);
  const first = w.boot();
  await w.run(first.runtime, 120);
  first.runtime.stop();
  const file = path.join(w.dir, "ledger", readdirSync(path.join(w.dir, "ledger"))[0]);
  appendFileSync(file, '{"seq":99999,"at":1');
  const second = w.boot();
  await w.run(second.runtime, 60);
  assert.ok(verifyChain(w.events(second.storage) as never, { seq: 0, hash: GENESIS_HASH }).ok);
  second.runtime.stop();
  // Now somebody rewrites history.
  writeFileSync(file, readFileSync(file, "utf8").replace("joined the society", "left the society"));
  assert.equal(verifyChain(w.events(second.storage) as never, { seq: 0, hash: GENESIS_HASH }).ok, false);
});

test("C. one observation becomes a chain of different agents and comes back to who saw it", async (t) => {
  const w = world(t);
  const { runtime } = w.boot();
  const survey = () => Object.values(runtime.snapshot().state!.work).find((x) => x.tool === "survey.region" && x.status === "done");
  assert.ok(await w.run(runtime, 1800, () => !!survey()), "a region was developed end to end");
  const root = survey()!;
  const { state } = runtime.snapshot();
  const chain = Object.values(state!.work).filter((x) => x.chainId === root.chainId);
  const who = (tool: string) => chain.find((x) => x.tool === tool && x.status === "done")?.assignedTo;
  assert.equal(root.assignedTo, "researcher");
  assert.equal(who("cosmos.design"), "designer");
  assert.equal(who("cosmos.build"), "builder");
  assert.equal(who("review.inspect"), "renderer");
  assert.equal(who("govern.chain"), "maat");
  // Which executive reviews depends on who is free; that one is accountable for it.
  const reviewer = who("review.region")!;
  assert.notEqual(state!.agents[reviewer].identity.rank, "agent");
  // Routed by SHAMAN, for a stated reason.
  for (const x of chain.filter((c) => c.parentId)) assert.ok(x.routeReason, x.title);
  // In order: nobody started before what they depended on was finished.
  for (const x of chain) for (const d of x.dependsOn) assert.ok(x.steps[0].startedAt! >= state!.work[d].finishedAt!, `${x.title} started early`);
  const back = state!.messages.filter((m) => m.to === "researcher" && chain.some((c) => c.id === m.workId));
  assert.ok(back.length >= 4, "the results came back to the originator");
  assert.ok(state!.decisions.some((d) => d.by === reviewer && d.ref === root.chainId));
  assert.match(root.outcome!, /asked for/);
});

test("D. executives and governance do their own work, not only when asked", async (t) => {
  const w = world(t);
  const { runtime } = w.boot();
  await w.run(runtime, 40 * 60);
  const { state } = runtime.snapshot();
  const own = (key: string) => Object.values(state!.work).filter((x) => x.assignedTo === key && x.createdBy === key && x.status === "done").length + state!.agents[key].completed;
  for (const key of ["lelu", "shaman", "maat", "architect", "engineering", "forge", "caretaker"]) assert.ok(own(key) >= 2, `${key} did ${own(key)}`);
  assert.ok(state!.audit.ok && state!.audit.throughSeq > 100);
});

test("E and F. a newly forged agent is enrolled whole, mentored, working and on the map", async (t) => {
  const w = world(t);
  const { runtime } = w.boot();
  await w.run(runtime, 15 * 60);
  const fresh = cleanAgent({ id: "11111111-2222-4333-8444-555555555555", name: "Tidekeeper", role: "Ocean steward", description: "Looks after water worlds.", tools: ["sketch", "chat"], capabilities: ["oceans"] })!;
  w.directory.change([...w.directory.agents, fresh]);
  await w.run(runtime, 2);
  const inherited = runtime.snapshot().state!.agents[fresh.id];
  assert.ok(inherited, "enrolled on the next pass");
  assert.equal(inherited.identity.office, "forge");
  assert.equal(inherited.identity.memoryNamespace, `society/${fresh.id}`);
  assert.ok(grantsFor(inherited.identity).has("cosmos.modify"));
  assert.ok(runtime.snapshot().duties(fresh.id).length > 0);
  await w.run(runtime, 25 * 60, () => runtime.snapshot().state!.agents[fresh.id].completed >= 1 && !!Object.values(runtime.snapshot().state!.relationships).find((r) => (r.a === fresh.id || r.b === fresh.id) && r.counts.mentorship));
  const { state } = runtime.snapshot();
  assert.ok(state!.agents[fresh.id].completed >= 1, "it finished work of its own");
  const mentored = Object.values(state!.relationships).find((r) => (r.a === fresh.id || r.b === fresh.id) && r.counts.mentorship);
  assert.ok(mentored, "the Agent Forge gave it a mentor");
  assert.ok(relationshipDetail(runtime, mentored.id)!.interactions.some((i) => i.kind === "mentorship" && i.workId));
  // Mentored once: the welcome finishes and the lesson is not repeated.
  await w.run(runtime, 10 * 60);
  const welcome = Object.values(runtime.snapshot().state!.work).filter((x) => x.tool === "forge.onboard" || x.tool === "mentor.teach").filter((x) => x.input.agent === fresh.id);
  assert.ok(welcome.length === 2 && welcome.every((x) => x.status === "done" && x.attempts === 0), welcome.map((x) => `${x.title}: ${x.status} ${x.error ?? ""}`).join("; "));
  assert.equal(runtime.snapshot().state!.relationships[mentored.id].counts.mentorship, 1);
  // The lesson waits in its inbox until it next wakes.
  await w.run(runtime, 15 * 60, () => agentProfile(runtime, fresh.id)!.memories.some((m) => m.learnedFrom));
  const profile = agentProfile(runtime, fresh.id)!;
  assert.ok(profile.memories.some((m) => m.learnedFrom), "it remembers what it was taught, and by whom");
  assert.ok(societyView(runtime, w.clock.now)!.agents.some((a) => a.key === fresh.id && a.available));
});

test("G. the Cosmos changes through agents, keeps the evidence and is the same after a restart", async (t) => {
  const w = world(t);
  const first = w.boot();
  await w.run(first.runtime, 30 * 60);
  const before = first.runtime.snapshot().world!;
  const region = before.regions[0];
  assert.ok(region.structures.length >= 3);
  const built = region.structures[0];
  const item = workDetail(first.runtime, built.opId.split(":")[0]);
  if (item) assert.equal(item.item.assignedTo, built.builtBy);
  const labels = region.snapshots.map((s) => s.label);
  assert.ok(labels.includes("before building") && labels.includes("after building"));
  // As JSON, because that is what is saved (it has no negative zero).
  const copy = JSON.parse(JSON.stringify(before));
  first.runtime.stop();
  const second = w.boot();
  assert.deepEqual(second.runtime.snapshot().world, copy);
});

test("the simulation is deterministic, and storms do damage somebody then repairs", async (t) => {
  const make = () => {
    const c = createWorld(3);
    foundRegion(c, { name: "Vela", concept: "test", hue: 10, accent: 180 }, { opId: "x", by: "t", at: 1 });
    c.regions[0].structures.push({ id: "s1", kind: "beacon", name: "B", planetId: null, position: [2, 1, 0], scale: 1, hue: 1, integrity: 1, resilience: 0, builtBy: "t", opId: "b", builtTick: 0, repairs: 0 });
    return c;
  };
  const [a, b] = [make(), make()];
  let defects = 0;
  for (let i = 0; i < 1500; i += 1) {
    defects += stepCosmos(a, 1).filter((h) => h.type === "cosmos.defect").length;
    stepCosmos(b, 1);
  }
  assert.deepEqual(a, b);
  assert.equal(defects, 1);

  const w = world(t);
  const { runtime } = w.boot();
  await w.run(runtime, 600);
  const target = runtime.snapshot().world!.regions[0].structures[0];
  target.integrity = 0.56;
  target.resilience = 0;
  await w.run(runtime, 40 * 60, () => target.repairs > 0);
  assert.ok(target.repairs > 0, "the damage was repaired without being asked for");
  const taught = () => agentProfile(runtime, "designer")!.memories.filter((m) => m.topic === "design:resilience");
  await w.run(runtime, 30 * 60, () => taught().length > 0);
  const lessons = taught();
  assert.ok(lessons.length > 0 && lessons[0].learnedFrom, "and the designer was told to plan stronger");
});

test("H. a simulated day: no duplicates, limits respected, bounded state, and it rests", async (t) => {
  const w = world(t);
  const { runtime, storage, saves } = w.boot(true);
  let most = 0;
  let idle = 0;
  let passes = 0;
  for (let i = 0; i < 24 * 60; i += 1) {
    // The clock moves in ten-second passes here: a day in seconds.
    for (let k = 0; k < 6; k += 1) {
      w.clock.now += 10_000;
      await runtime.tick();
    }
    const s = runtime.snapshot().state!;
    most = Math.max(most, Object.values(s.work).filter((x) => x.status === "active").length);
  }
  // Rest is measured at the real pace; long passes stretch every piece of work.
  await w.run(runtime, 2 * 3600, () => {
    passes += 1;
    if (!Object.values(runtime.snapshot().state!.agents).some((a) => a.currentWorkId)) idle += 1;
    return false;
  });
  const { state, world: cosmos, limits } = runtime.snapshot();
  assert.ok(most <= limits.concurrentAgents, `${most} at once`);
  assert.ok(state!.budget.cosmosWrites <= limits.cosmosWritesPerDay);
  assert.ok(idle > passes * 0.5, `it rested in ${idle} of ${passes} looks`);
  const ops = cosmos!.regions.flatMap((r) => r.structures.map((s) => s.opId));
  assert.equal(new Set(ops).size, ops.length, "no structure was built twice");
  const all = w.events(storage);
  assert.ok(verifyChain(all as never, { seq: 0, hash: GENESIS_HASH }).ok);
  const done = all.filter((e) => e.type === "work.completed").map((e) => e.workId);
  assert.equal(new Set(done).size, done.length, "no work finished twice");
  assert.ok(Object.keys(state!.work).length < 300 && state!.messages.length <= 400);
  assert.ok(JSON.stringify(state).length < 2_000_000);
  assert.ok(saves() > 100);
});

test("I. everything shown can be traced to the ledger and the saved state", async (t) => {
  const w = world(t);
  const { runtime, storage } = w.boot();
  await w.run(runtime, 20 * 60);
  const view = societyView(runtime, w.clock.now)!;
  const all = w.events(storage);
  const count = (type: string) => all.filter((e) => e.type === type).length;
  assert.equal(view.totals.completed, count("work.completed"));
  assert.equal(view.totals.failed, count("work.failed"));
  assert.equal(view.agents.reduce((n, a) => n + a.completed, 0), count("work.completed"));
  assert.equal(view.cosmos.totals.founded, count("cosmos.founded"));
  assert.equal(view.cosmos.totals.built, count("cosmos.structure-built"));
  assert.equal(view.seq, all.at(-1)!.seq);
  // A relationship is never drawn without an interaction behind it.
  for (const r of view.relationships) {
    const full = relationshipDetail(runtime, r.id)!;
    assert.ok(full.interactions.length > 0);
    assert.equal(full.total, Object.values(full.counts).reduce((n, c) => n + (c ?? 0), 0));
  }
  // Working means there is work.
  for (const a of view.agents.filter((x) => x.activity === "Executing")) assert.ok(a.current);
  // A fault in the code must not hide behind a retry.
  const crashed = w.events(storage).filter((e) => /TypeError|is not a function|is not an object|is not iterable|Cannot read|is not defined/.test(e.text));
  assert.deepEqual(crashed.map((e) => e.text), []);
});

test("J. engineering: a real finding becomes a checked patch that only the owner can apply", async (t) => {
  const finding: RepoFinding = { id: "no-useless-escape:src/a.ts:1:1", rule: "no-useless-escape", file: "src/a.ts", line: 1, message: "Unnecessary escape character '/'", repairable: true };
  const repaired: string[] = [];
  const engineering: EngineeringPort = {
    available: () => ({ ok: true, reason: "" }),
    scan: async () => [finding],
    repair: async (f) => {
      repaired.push(f.id);
      return { ok: true, summary: "Removed 1 unneeded escape", patch: "--- a/src/a.ts\n+++ b/src/a.ts\n-x\n+y\n", files: ["src/a.ts"], checks: [{ name: "Typecheck", ok: true, detail: "", ms: 1 }], before: 1, after: 0 };
    },
  };
  const w = world(t, { engineering });
  const { runtime, storage } = w.boot();
  const waiting = () => runtime.snapshot().state!.approvals[0];
  assert.ok(await w.run(runtime, 30 * 60, () => !!waiting()));
  assert.equal(waiting().permission, "engineering.apply");
  assert.equal(repaired.length, 1);
  assert.match(storage.readPatch(waiting().ref!.slice(6))!, /src\/a\.ts/);
  assert.equal(runtime.control({ kind: "approve", id: waiting().id }).ok, true);
  assert.equal(runtime.control({ kind: "reject", id: waiting().id }).ok, false, "a decision is made once");
  await w.run(runtime, 7 * 3600, undefined, 30);
  assert.equal(repaired.length, 1, "the same finding is not repaired again");
});

test("J2. a patch that touches governance is refused before the owner sees it", async (t) => {
  const file = "src/core/society/governance.ts";
  const finding: RepoFinding = { id: "x", rule: "no-useless-escape", file, line: 1, message: "m", repairable: true };
  const w = world(t, { engineering: { available: () => ({ ok: true, reason: "" }), scan: async () => [finding], repair: async () => ({ ok: true, summary: "s", patch: "-a\n+b\n", files: [file], checks: [{ name: "c", ok: true, detail: "", ms: 1 }], before: 1, after: 0 }) } });
  const { runtime, storage } = w.boot();
  assert.ok(await w.run(runtime, 40 * 60, () => w.events(storage).some((e) => e.type === "work.failed" && /belongs to governance/.test(e.text))));
  assert.equal(runtime.snapshot().state!.approvals.length, 0);
});

test("removing an escape is only accepted when the expression still means the same", async () => {
  assert.equal((await sameBehaviour("const a = /[\\/x]+/;", "const a = /[/x]+/;", "a.ts")).ok, true);
  assert.equal((await sameBehaviour("const a = /a\\.b/;", "const a = /a.b/;", "a.ts")).ok, false);
  assert.equal((await sameBehaviour('const a = "x\\n";', 'const a = "xn";', "a.ts")).ok, false);
});

test("no agent holds an owner's permission, and none can give itself more", (t) => {
  const w = world(t);
  for (const identity of w.directory.list()) {
    for (const p of OWNER_ONLY) assert.equal(authorize(identity, p).allowed, false, `${identity.name}: ${p}`);
  }
  // Whatever a forged agent's record claims, it gets reversible work at most.
  const greedy = cleanAgent({ id: "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee", name: "Greedy", tools: ["engineering", "sandbox", "render", "deploy.production", "governance.modify"], permissions: { canUseTools: true }, capabilityScope: ["everything"] })!;
  const grants = grantsFor(identityOf(greedy, greedy.id));
  for (const p of [...OWNER_ONLY, "engineering.isolated", "governance.audit", "agent.quarantine", "work.assign"] as const) assert.equal(grants.has(p), false, p);
  assert.equal(cleanAgent({ id: "../../etc", name: "x" }), null);
});

test("the owner can pause one agent, stop everything, and the stop survives a restart", async (t) => {
  const w = world(t);
  const first = w.boot();
  await w.run(first.runtime, 300);
  assert.equal(first.runtime.control({ kind: "suspend", agent: "builder", reason: "test" }).ok, true);
  assert.equal(first.runtime.snapshot().state!.agents.builder.activity, "Suspended");
  await w.run(first.runtime, 600);
  assert.equal(Object.values(first.runtime.snapshot().state!.work).some((x) => x.assignedTo === "builder" && x.status === "active"), false);
  assert.equal(first.runtime.control({ kind: "emergency-stop", reason: "test" }).ok, true);
  const seq = first.runtime.snapshot().state!.head.seq;
  await w.run(first.runtime, 600);
  assert.equal(first.runtime.snapshot().state!.head.seq, seq, "nothing happened while stopped");
  forgetInstanceForTests(first.instance);
  const second = w.boot();
  const tick = second.runtime.snapshot().world!.tick;
  await w.run(second.runtime, 600);
  assert.ok(second.runtime.snapshot().state!.emergency);
  assert.equal(second.runtime.snapshot().world!.tick, tick);
  second.runtime.control({ kind: "resume-all" });
  await w.run(second.runtime, 600);
  assert.ok(second.runtime.snapshot().world!.tick > tick);
});

test("one supervisor: a second process waits, takes over a silent one, and the old one cannot write", async (t) => {
  const w = world(t);
  const first = w.boot();
  await w.run(first.runtime, 60);
  const second = w.boot();
  assert.equal(second.runtime.snapshot().mode, "standby");
  assert.equal(second.runtime.control({ kind: "pause-all" }).ok, false);
  assert.ok(Object.keys(second.runtime.snapshot().state!.agents).length > 0, "standby shows what the leader saved");
  // The first one hangs. Its heartbeat goes stale.
  w.clock.now += 30_000;
  await second.runtime.tick();
  assert.equal(second.runtime.snapshot().mode, "leader");
  assert.throws(() => first.storage.writeState({}), /another process/);
  await first.runtime.tick();
  assert.equal(first.runtime.snapshot().mode, "standby");
});

test("when it cannot save, it does not act", async (t) => {
  const w = world(t);
  const { runtime, storage } = w.boot();
  await w.run(runtime, 120);
  const real = storage.writeState;
  storage.writeState = () => {
    throw new Error("disk full");
  };
  await w.run(runtime, 60);
  assert.match(runtime.snapshot().degraded!, /disk full/);
  const built = runtime.snapshot().world!.tick;
  await w.run(runtime, 300);
  assert.equal(runtime.snapshot().world!.tick, built);
  storage.writeState = real;
  await w.run(runtime, 120);
  assert.equal(runtime.snapshot().degraded, null);
  assert.ok(verifyChain(w.events(storage) as never, { seq: 0, hash: GENESIS_HASH }).ok);
});

test("a useless or missing model changes nothing about whether work gets done", async (t) => {
  let asked = 0;
  const w = world(t, { think: async () => ((asked += 1) % 2 ? { text: "sorry, no JSON", by: "x" } : Promise.reject(new Error("provider down"))) }, { modelCallsPerDay: 3 });
  const { runtime } = w.boot();
  await w.run(runtime, 40 * 60);
  const s = runtime.snapshot();
  assert.ok(asked >= 1 && asked <= 3, `asked ${asked}`);
  assert.ok(s.world!.regions.length >= 1);
  assert.ok(Object.values(s.state!.work).every((x) => x.cognition === "rules"), "nothing is credited to a model that gave no answer");
});

test("the V3 map draws the society it is given, once per agent, and nothing else", async (t) => {
  const w = world(t);
  const { runtime } = w.boot();
  await w.run(runtime, 15 * 60);
  // A new agent, forged while the society runs.
  const fresh: LeluAgent = { ...agentFromTemplate(AGENT_TEMPLATES[0]!), id: "forged-orchid", name: "Orchid Keeper" };
  delete (fresh as { templateId?: string }).templateId;
  w.directory.change([...w.directory.agents, fresh]);
  await w.run(runtime, 10 * 60);

  const view = societyView(runtime);
  const board = EXECUTIVES;
  const graph = v3Graph(board, w.directory.agents, { society: view });

  const live = graph.nodes.filter((n) => n.live);
  assert.equal(live.length, view.agents.length, "every member is on the map exactly once");
  assert.equal(new Set(graph.nodes.map((n) => n.id)).size, graph.nodes.length);
  const node = graph.nodes.find((n) => n.label === "Orchid Keeper");
  assert.ok(node?.live, "the new agent appeared with its live state");
  const member = view.agents.find((a) => a.name === "Orchid Keeper")!;
  assert.equal(node.live.activity, member.activity);
  assert.equal(node.live.feeling, member.affect.label);

  // Working relationships: the ones on record, no more and no fewer.
  const drawn = graph.edges.filter((e) => e.ref);
  assert.equal(drawn.length, view.relationships.length);
  assert.ok(drawn.length > 0);
  // With no society there is no live state to show, and the map says so.
  const alone = v3Graph(board, w.directory.agents);
  assert.equal(alone.nodes.filter((n) => n.live).length, 0);
  assert.ok(alone.gaps.some((g) => /not reachable/.test(g)));
});

test("a region her agents founded is a place in the Cosmos you can go to", async (t) => {
  const w = world(t);
  const { runtime } = w.boot();
  await w.run(runtime, 10 * 60);
  const regions = societyView(runtime).cosmos.regions;
  assert.ok(regions.length >= 1);
  const at = buildCosmosDestinations({ galaxies: [], projects: [], views: [], includeShaman: false, regions });
  for (const r of regions) {
    const d = at.find((x) => x.id === `map-region-${r.id}`);
    assert.equal(d?.label, r.name);
    assert.deepEqual(d?.position, r.position);
    assert.equal(d?.opens?.module, "observatory");
  }
});
