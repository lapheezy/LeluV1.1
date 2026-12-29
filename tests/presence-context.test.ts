import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY, HOUR, MINUTE, arrangementFor, describeForReply, lastQuestion, resolveContext, resumeIntent, setAsidePhrase,
  type ConversationEvidence, type MessageEvidence, type PresenceEvidence, type WorkEvidence,
} from "../src/core/presence/InteractionContext";

const NOW = new Date(2026, 11, 26, 18, 0).getTime();
const msg = (id: string, role: MessageEvidence["role"], text: string, ago: number): MessageEvidence => ({ id, role, text, timestamp: NOW - ago });
const conv = (id: string, title: string, messages: MessageEvidence[], extra: Partial<ConversationEvidence> = {}): ConversationEvidence => ({
  id, title, messages, userMessageCount: messages.filter((m) => m.role === "user").length,
  updatedAt: messages[messages.length - 1]?.timestamp ?? NOW, pinned: false, projectId: null, processing: false, unread: 0, ...extra,
});
const cosmos = conv("cosmos", "Make the Cosmos feel alive", [
  msg("a1", "user", "I want the Cosmos to feel alive, not static.", 6 * HOUR),
  msg("a2", "assistant", "Then motion should follow what is happening.", 5.5 * HOUR),
  msg("a3", "user", "How should the stars react when I open a workspace?", 5 * HOUR),
]);
const pasta = conv("pasta", "Pasta recipe", [msg("b1", "user", "Quick pasta recipe?", 2.1 * HOUR), msg("b2", "assistant", "Garlic, olive oil, chilli. Ten minutes.", 2 * HOUR)]);
const evidence = (patch: Partial<PresenceEvidence> = {}): PresenceEvidence => ({
  now: NOW,
  visit: { arrivedAt: NOW - 1000, previousActiveAt: NOW - 2 * HOUR, lastInputAt: NOW - 1000, visible: true, engaged: false },
  activeConversationId: "pasta", conversations: [cosmos, pasta], drafts: {}, work: [], questions: [], turns: [], beat: null, backgroundTool: false,
  ui: { windows: [], focusId: null, compact: false, typing: false, speaking: false, thinking: false, listening: false },
  said: {}, settings: { enabled: true, quiet: false, muted: [] }, resume: null, ...patch,
});
const engaged = (e: PresenceEvidence) => ({ ...e, visit: { ...e.visit, engaged: true } });
const work = (patch: Partial<WorkEvidence>): WorkEvidence => ({ id: "w", kind: "task", goal: "Compare the two easings", state: "completed", requestedByUser: true, at: NOW - HOUR, ...patch });

test("the unanswered subject leads, not the most recent chat", () => {
  const ctx = resolveContext(evidence());
  assert.equal(ctx.user.phase, "returning");
  assert.equal(ctx.priorities[0].conversationId, "cosmos");
  assert.equal(ctx.priorities.some((s) => s.conversationId === "pasta"), false, "a finished exchange is not unfinished business");
  assert.match(ctx.utterance!.text, /How should the stars react when I open a workspace\?/);
  assert.match(ctx.utterance!.text, /still owe you an answer/);
});

test("with nothing real to say she says nothing", () => {
  assert.equal(resolveContext(evidence({ conversations: [pasta] })).utterance, null);
  assert.equal(resolveContext(evidence({ conversations: [], visit: { arrivedAt: NOW, previousActiveAt: null, lastInputAt: NOW, visible: true, engaged: false } })).utterance, null);
  assert.equal(resolveContext(evidence({ conversations: [conv("x", "Bye", [msg("1", "assistant", "Done.", HOUR), msg("2", "user", "thanks, that's all", HOUR)])] })).utterance, null);
});

test("a short pause is not a return", () => {
  const e = evidence();
  e.visit.previousActiveAt = NOW - 4 * MINUTE;
  assert.equal(resolveContext(e).user.phase, "active");
  assert.equal(resolveContext(e).utterance, null);
});

test("several unfinished conversations rank on commitment, effort, dependency and news, not recency alone", () => {
  const casual = conv("casual", "Bird", [msg("c1", "user", "what bird is this", 20 * MINUTE), msg("c2", "assistant", "It looks like a robin. Where did you see it?", 19 * MINUTE)]);
  const promised = conv("trip", "Trip", [msg("d1", "assistant", "Three routes would work.", 3 * DAY), msg("d2", "user", "Let's pick the northern route up tomorrow", 3 * DAY)], { userMessageCount: 6 });
  const blocked = conv("site", "Site", [msg("e1", "user", "Which host should we use?", 2 * DAY)], { userMessageCount: 5, projectId: "p1" });
  const e = evidence({ conversations: [casual, promised, blocked, cosmos], work: [work({ id: "o", kind: "objective", state: "waiting", projectId: "p1" })] });
  const order = resolveContext(e).priorities.map((s) => s.conversationId);
  assert.equal(order[order.length - 1], "casual", "the most recent one is the least important");
  assert.equal(order[0], "site", "work waits on it");
  const why = resolveContext(e).priorities.find((s) => s.conversationId === "site")!;
  assert.ok(why.reasons.includes("other work waits on it"));
});

test("news she was asked for is told with what is still open; her own studies are not", () => {
  const ctx = resolveContext(evidence({ work: [work({ detail: "Spring settles later" }), work({ id: "s", goal: "Self-study: attention", requestedByUser: false })] }));
  assert.match(ctx.utterance!.text, /^I finished .*Compare the two easings.* Spring settles later\. You also asked me/);
  assert.doesNotMatch(ctx.utterance!.text, /Self-study/);
  assert.equal(ctx.utterance!.subjects.length, 2);
});

test("a failure is told as a failure", () => {
  const ctx = resolveContext(evidence({ conversations: [], work: [work({ state: "failed", detail: "the page refused" })] }));
  assert.match(ctx.utterance!.text, /stopped before it was finished: the page refused\./);
  assert.doesNotMatch(ctx.utterance!.text, /I finished/);
});

test("nothing is said twice, waved off things stay away, and new evidence reopens them", () => {
  const key = "conversation:cosmos";
  const said = (at: number, outcome: "said" | "dismissed", ev = "msg:a3", times = 1) => ({ [key]: { at, outcome, evidence: ev, times } });
  assert.equal(resolveContext(evidence({ said: said(NOW, "said") })).utterance, null, "already said this visit");
  assert.equal(resolveContext(evidence({ said: said(NOW - 3 * DAY, "dismissed") })).utterance, null);
  assert.ok(resolveContext(evidence({ said: said(NOW - 3 * DAY, "dismissed", "msg:older") })).utterance);
  assert.ok(resolveContext(evidence({ said: said(NOW - DAY, "said") })).priorities[0].score < resolveContext(evidence()).priorities[0].score);
  assert.equal(resolveContext(evidence({ said: said(NOW - DAY, "said", "msg:a3", 2) })).utterance, null, "twice is enough");
});

test("attention: a blocking decision interrupts, an unfinished chat does not, typing is never interrupted", () => {
  const question = { id: "q", question: "May I publish the page?", blocksExecution: true, priority: "P1", at: NOW };
  assert.equal(resolveContext(engaged(evidence())).utterance, null, "unfinished chats wait for a return");
  const ctx = resolveContext(engaged(evidence({ questions: [question] })));
  assert.equal(ctx.utterance!.tier, "important");
  const typing = engaged(evidence({ questions: [question] }));
  assert.equal(resolveContext({ ...typing, ui: { ...typing.ui, typing: true } }).utterance, null);
  assert.equal(resolveContext(engaged(evidence({ questions: [{ ...question, blocksExecution: false }] }))).utterance, null, "a side question stays in Notifications");
  assert.equal(resolveContext(evidence({ settings: { enabled: true, quiet: true, muted: [] } })).utterance, null);
  assert.equal(resolveContext(evidence({ settings: { enabled: true, quiet: false, muted: ["cosmos"] } })).utterance, null);
});

test("what she shows is what is happening: her thinking, a provider's wait, a tool, the answer, and then nothing", () => {
  const at = (phase: "reasoning" | "waiting-provider" | "tool" | "responding", tool: "SEARCHING" | null = null) =>
    resolveContext(engaged(evidence({ turns: [{ conversationId: "pasta", phase, tool }], ui: { ...evidence().ui, speaking: true, thinking: true, listening: true } })));
  assert.deepEqual([at("reasoning").activity, at("reasoning").status], ["THINKING", "Thinking it through"]);
  assert.deepEqual([at("waiting-provider").activity, at("waiting-provider").status], ["WAITING", "Waiting on a model"]);
  assert.deepEqual([at("tool", "SEARCHING").activity, at("tool", "SEARCHING").status], ["SEARCHING", "Researching"]);
  assert.equal(at("responding").activity, "SPEAKING");
  // The flags the app leaves on are not believed once no turn is running.
  assert.notEqual(resolveContext(engaged(evidence({ ui: { ...evidence().ui, thinking: true } }))).activity, "THINKING");
  assert.equal(resolveContext(engaged(evidence({ work: [work({ state: "running" })] }))).activity, "BACKGROUND");
});

test("going back is recognised by subject, not by exact title, and not by a loose phrase", () => {
  const all = [cosmos, pasta];
  const top = resolveContext(evidence()).priorities;
  assert.deepEqual(resumeIntent("let's get back to the stars reacting in the cosmos", "pasta", all, top), { conversationId: "cosmos", how: "named" });
  assert.deepEqual(resumeIntent("where did we leave off?", "pasta", all, top), { conversationId: "cosmos", how: "generic" });
  assert.equal(resumeIntent("how do I get back to my hotel", "pasta", all, top), null);
  assert.equal(resumeIntent("the cosmos is big", "pasta", all, top), null);
  assert.equal(resumeIntent("back to the cosmos", "cosmos", all, top), null);
});

test("one change moves words, windows, avatar and attention together", () => {
  const before = resolveContext(evidence());
  const subject = before.priorities[0];
  assert.equal(before.activity, "OFFERING");
  assert.deepEqual(arrangementFor(subject, before, "pasta"), { windows: ["chat:cosmos", "chat:pasta"], mode: "split", reason: subject.reasons[0] });
  assert.equal(arrangementFor(subject, { ...before, ui: { ...before.ui, compact: true } }, "pasta")!.mode, "focus");

  const e = engaged(evidence({ resume: { conversationId: "cosmos", at: NOW }, ui: { ...evidence().ui, windows: [{ id: "chat:cosmos", presentation: "inline" }], focusId: "chat:cosmos" } }));
  const after = resolveContext(e);
  assert.equal(after.utterance, null, "it is on screen now, so it is no longer announced");
  assert.notEqual(after.activity, "OFFERING");
  assert.match(describeForReply(after, e, "pasta", null), /asked to go back to the conversation "Make the Cosmos feel alive"[\s\S]*How should the stars react/);
});

test("another conversation's words never reach a reply that did not ask for them", () => {
  const e = engaged(evidence());
  const text = describeForReply(resolveContext(e), e, "pasta", null);
  assert.match(text, /1 other conversation is unfinished/);
  assert.doesNotMatch(text, /stars|Cosmos/);
});

test("reading: questions and set-aside phrases come from the person's own words", () => {
  assert.equal(lastQuestion("Two ways work. Which one do you want?"), "Which one do you want?");
  assert.equal(lastQuestion("All done."), null);
  assert.equal(setAsidePhrase("Good. Let's pick up the workspace transitions tomorrow."), "the workspace transitions");
  assert.equal(setAsidePhrase("let's come back to this later"), null);
});

test("a reply short of room keeps what is happening now, and lets older context go first", async () => {
  const { fitContext } = await import("../src/core/memory/CognitiveBudget");
  const now = `## THIS MOMENT\n${"Agents at work now: 2. ".repeat(30)}\nYour state from what really happened: relieved (0.6 of 1).`;
  const older = Array.from({ length: 40 }, (_, i) => `## OLDER ${i}\nNote${i} ${`word${i} `.repeat(120)}`);
  const compressed = fitContext([now, ...older].join("\n\n"), 24_000);
  assert.ok(compressed.applied.includes("compress") && compressed.context.startsWith(now));
  const reduced = fitContext([now, ...older].join("\n\n"), 6_000);
  assert.ok(reduced.applied.includes("reduce") && reduced.context.length <= 6_000 && reduced.context.startsWith(now));
  assert.ok(!reduced.context.includes("## OLDER 0\n") && reduced.context.includes("## OLDER 39\n"));
});
