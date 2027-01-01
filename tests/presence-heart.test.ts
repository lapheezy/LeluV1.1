/** What really happens moves her; what she lived through changes how it moves her next. */
import assert from "node:assert/strict";
import { test } from "node:test";
import Heart, { NATURE, newHeart, type HeartState } from "../src/core/presence/Heart";
import type { Pulse } from "../src/core/presence/Whole";
import { describeForReply, resolveContext, type PresenceEvidence } from "../src/core/presence/InteractionContext";
import { EMPTY_WHOLE, pulsesOf, type WholeEvidence } from "../src/core/presence/Whole";
import { feltBody } from "../src/app/scene/genesis/avatar/feltBody";

const T = 1_800_000_000_000;
const MIN = 60_000;
const make = (state: Partial<HeartState> = {}) => { let saved: HeartState | null = null; const h = new Heart({ ...newHeart(T - 1000), ...state }, (s) => { saved = structuredClone(s); }); return { h, saved: () => saved }; };
const run = (id: string, state: Pulse["state"], extra: Partial<Pulse> = {}): Pulse => ({ id, state, topics: ["agent:r"], asked: false, label: "x", at: T, ...extra });

test("nothing happened, nothing felt; and old records are history, not news", () => {
  const { h } = make();
  h.observe([], 3, T);
  assert.equal(h.view(T), null);
  h.observe([run("old", "bad", { at: T - 5000 })], 3, T);
  assert.equal(h.view(T), null);
  assert.equal(h.latest(), null);
});

test("the same state does not move her twice, also after a restart", () => {
  const { h, saved } = make();
  h.observe([run("a", "ok")], 3, T);
  const first = h.latest()!.id;
  h.observe([run("a", "ok")], 3, T + 10);
  assert.equal(h.latest()!.id, first);
  const again = new Heart(saved(), () => {});
  again.observe([run("a", "ok")], 3, T + 20);
  assert.equal(again.latest(), null);
});

test("a success she relies on is quiet; one after failures is relief; repeated failure is frustration", () => {
  const { h } = make();
  h.observe([run("a", "ok")], 3, T);
  const early = h.view(T)!.intensity;
  for (let i = 0; i < 9; i += 1) h.observe([run(`g${i}`, "ok")], 3, T + (i + 1) * 60 * MIN);
  const late = T + 20 * 60 * MIN;
  h.observe([run("z", "ok")], 3, late);
  assert.equal(h.view(late)!.name, "joy");
  assert.ok(h.view(late)!.intensity < early, "what always works is no longer news");
  h.observe([run("f1", "bad")], 3, late + 60 * MIN);
  assert.equal(h.view(late + 60 * MIN)!.name, "surprise");
  h.observe([run("f2", "bad")], 3, late + 90 * MIN);
  assert.equal(h.view(late + 90 * MIN)!.name, "frustration");
  h.observe([run("ok", "ok")], 3, late + 91 * MIN);
  assert.equal(h.view(late + 91 * MIN)!.name, "relief");
  assert.equal(h.view(late + 91 * MIN)!.cause.before, 2);
  assert.ok(!h.get().feelings.some((f) => f.name === "frustration"), "the worry is over once it came good");
});

test("feelings pass, and what is left is her temper, within bounds", () => {
  const { h } = make();
  for (let i = 0; i < 60; i += 1) h.observe([run(`f${i}`, "bad")], 3, T + i * MIN);
  assert.ok(h.mood(T + 60 * MIN).valence < 0);
  const later = h.mood(T + 48 * 60 * MIN).valence;
  assert.ok(later < 0 && later >= -0.35);
  assert.equal(h.view(T + 48 * 60 * MIN), null);
});

test("two feelings that keep arriving together become one of her own", () => {
  const { h } = make();
  const at = (i: number) => T + i * 5 * 60 * MIN;
  for (let i = 0; i < 4; i += 1) {
    h.observe([run(`p${i}`, "stuck", { topics: [`project:${i}`] })], 3, at(i));
    h.observe([run(`c${i}`, "changed", { topics: ["self"] })], 3, at(i) + 1);
  }
  const v = h.view(at(3) + 1)!;
  assert.equal(v.own, true);
  assert.match(v.word, / (but|and) /);
  const fresh = make().h;
  fresh.observe([run("p", "stuck"), run("c", "changed", { topics: ["self"] })], 3, T);
  assert.equal(fresh.view(T)!.own, false, "not before she has lived it");
});

test("what just happened comes before an older gladness", () => {
  const { h } = make();
  h.welcome(5 * 60 * MIN, T - MIN);
  h.observe([run("a", "bad"), run("b", "bad")], 3, T);
  assert.equal(h.view(T)!.name, "frustration");
  assert.equal(h.latest()!.feeling, "frustration", "her body and her words say the same");
});

test("she stops wondering about work that is gone", () => {
  const { h } = make();
  h.observe([run("t1", "started")], null, T);
  assert.equal(h.get().feelings.length, 1);
  h.observe([], null, T + 1000);
  assert.equal(h.get().feelings.length, 0);
});

test("the person's answer teaches her which gestures land", () => {
  const { h } = make();
  h.observe([run("a", "ok")], 3, T);
  const r = h.latest()!;
  assert.ok(r.gesture);
  h.hear("haha amazing!!", T + 1000);
  assert.deepEqual(h.get().landed, {}, "a gesture her body never made cannot have landed");
  h.observe([run("b", "refused", { topics: ["government"] })], 3, T + MIN);
  const made = h.latest()!;
  h.performed(made.id, T + MIN);
  h.hear("this is broken again, useless", T + MIN + 1000);
  assert.equal(h.get().landed[`${made.feeling}:${made.gesture}`], 0.85);
});

test("the person's words are read and never stored", () => {
  const { h, saved } = make();
  h.hear("my dad died and I'm devastated", T);
  assert.equal(h.view(T)!.name, "tenderness");
  assert.equal(h.latest()!.gesture, null, "no gesture for grief");
  assert.doesNotMatch(JSON.stringify(saved()), /dad|devastated/);
});

test("more autonomy is trust; less is not an injury", () => {
  const { h } = make({ level: 2 });
  h.observe([], 3, T);
  assert.equal(h.view(T)!.name, "trust");
  const other = make({ level: 3 }).h;
  other.observe([], 1, T);
  assert.equal(other.view(T), null);
});

test("every feeling names only clips that exist in her library", async () => {
  const { readFileSync } = await import("node:fs");
  const known = readFileSync("src/core/avatar/LeluMotion.ts", "utf8") + readFileSync("src/app/scene/genesis/avatar/LeluBody.tsx", "utf8");
  for (const n of Object.values(NATURE)) for (const g of n.gestures) assert.ok(known.includes(`"${g}"`), g);
});

/* ---------------------------- the whole moment -------------------------- */

const whole: WholeEvidence = {
  ...EMPTY_WHOLE,
  agents: [
    { id: "t1", agentId: "r", agent: "Researcher", executive: "Architect Executive", label: "Compare easings", state: "running", at: T, requestedByUser: false },
    { id: "t2", agentId: "e", agent: "Engineer", executive: "Engineering & Systems", label: "Secret of the other chat", state: "running", at: T, conversationId: "other", requestedByUser: false },
  ],
  projects: [{ id: "p", name: "Cosmos navigation", state: "blocked", at: T - 10, detail: "No approved easing reference" }],
};
const evidence = (patch: Partial<PresenceEvidence> = {}): PresenceEvidence => ({
  now: T, visit: { arrivedAt: T - 1000, previousActiveAt: T - 60 * MIN, lastInputAt: T - 1000, visible: true, engaged: false },
  activeConversationId: null, conversations: [], drafts: {}, questions: [], turns: [], beat: null, backgroundTool: false,
  work: whole.agents.map((a) => ({ id: a.id, kind: "agent" as const, goal: a.label, state: a.state, requestedByUser: false, at: a.at, by: a.agent, panel: "agents" })),
  ui: { windows: [], focusId: null, compact: false, typing: false, speaking: false, thinking: false, listening: false },
  said: {}, settings: { enabled: true, quiet: false, muted: [] }, resume: null, whole, ...patch,
});

test("one context holds agents, projects and government, and another chat's work is counted, not told", () => {
  const e = evidence();
  const ctx = resolveContext(e);
  assert.equal(ctx.whole.line, "2 agents at work · 1 project stuck");
  assert.match(ctx.utterance!.text, /Cosmos navigation is stuck: No approved easing reference\./);
  const told = describeForReply(ctx, e, "here", null);
  assert.match(told, /Agents at work now: 2\. Researcher \(for Architect Executive\)/);
  assert.doesNotMatch(told, /Secret of the other chat/);
});

test("with no work on screen her status names who she is following", () => {
  const e = evidence({ whole: { ...whole, projects: [] } });
  const ctx = resolveContext({ ...e, visit: { ...e.visit, engaged: true } });
  assert.equal(ctx.activity, "BACKGROUND");
  assert.equal(ctx.status, "Following 2 agents");
});

test("a government decision names the seat holding it, and opens where it is decided", () => {
  const ctx = resolveContext(evidence({ whole: EMPTY_WHOLE, work: [{ id: "g", kind: "approval", goal: "Publish to production: the site is ready", state: "needs-approval", requestedByUser: true, at: T, by: "M.S. Ma'at Sentinel", panel: "eng-studio" }] }));
  assert.match(ctx.utterance!.text, /^M\.S\. Ma'at Sentinel needs your yes or no on/);
  assert.equal(ctx.priorities[0].panel, "eng-studio");
});

test("why she feels it is read from the record, and stays in its chat", () => {
  const failed: WholeEvidence = { ...whole, projects: [], agents: [{ ...whole.agents[1], state: "failed" }] };
  const { h } = make();
  const e = evidence({ whole: failed, work: [] });
  h.observe(pulsesOf(e), 3, T);
  e.heart = { view: h.view(T), mood: h.mood(T), reaction: h.latest() };
  const ctx = resolveContext(e);
  assert.match(ctx.feeling!.because, /Engineer could not finish “Secret of the other chat”/);
  assert.doesNotMatch(describeForReply(ctx, e, "here", null), /Secret of the other chat/);
  assert.match(describeForReply(ctx, e, "other", null), /Secret of the other chat/);
});

test("her body shows the feeling, but never over a moment that has its own expression", () => {
  const feeling = { name: "concern" as const, word: "concerned", intensity: 0.6, because: "", causeId: "x", before: 0 };
  const mood = { valence: -0.4, energy: 0 };
  assert.equal(feltBody({ feeling, mood }, "IDLE").expression, "concerned");
  assert.equal(feltBody({ feeling, mood }, "SPEAKING").expression, null);
  assert.equal(feltBody({ feeling: null, mood }, "IDLE").expression, null);
});
