/**
 * Working on several orders while talking: the rules, and the desk that keeps them.
 *
 * The live browser is a stand-in HERE so that timing can be controlled to the
 * step; the real one is exercised by scripts/verify-work-while-talking.cjs.
 */
import assert from "node:assert/strict";
import test from "node:test";

import UIActionBus, { type UIAction } from "../src/core/cognition/UIActionBus";
import MultiChatStore from "../src/core/multichat/MultiChatStore";
import ProjectStore from "../src/core/projects/ProjectStore";
import WorkDesk, { type WorkNews } from "../src/core/work/WorkDesk";
import { keyPoints } from "../src/core/work/liveResearch";
import type { LanePage, LiveBrowser } from "../src/core/work/liveBrowser";
import { readOrders, type OrderRef } from "../src/core/work/orderLanguage";
import { SpokenNews } from "../src/core/work/spokenNews";

const kept = new Map<string, string>();
(globalThis as Record<string, unknown>).localStorage ??= {
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => void kept.set(key, value),
  removeItem: (key: string) => void kept.delete(key),
};
(globalThis as Record<string, unknown>).window ??= globalThis;

const BIKES: OrderRef = { id: "bikes", title: "Best electric bikes for steep hills", topics: ["the best electric bikes for steep hills"], state: "working", folded: false };
const SOLAR: OrderRef = { id: "solar", title: "Home solar panels cost", topics: ["what home solar panels cost"], state: "working", folded: false };
const KEYS: OrderRef = { id: "keys", title: "Quiet mechanical keyboards", topics: ["quiet mechanical keyboards"], project: "Home office", state: "working", folded: false };
const ALL = [BIKES, SOLAR, KEYS];
const one = (text: string, orders: OrderRef[] = [], focused: string | null = null) => {
  const read = readOrders(text, orders, focused);
  assert.equal(read.length, 1, JSON.stringify(read));
  return read[0];
};

/* ------------------------------ what was said ------------------------------ */

test("an order, two orders in one breath, and a later order are each their own", () => {
  const first = one("Research the best electric bikes for steep hills.");
  assert.deepEqual([first.kind, first.kind === "new" && first.topic], ["new", "the best electric bikes for steep hills"]);
  const two = readOrders("Research the best electric bikes for steep hills, and also look up what home solar panels cost.");
  assert.deepEqual(two.map((intent) => intent.kind === "new" && intent.title), ["Best electric bikes for steep hills", "Home solar panels cost"]);
  assert.equal(one("Okay, can you also look up what home solar panels cost?", [BIKES]).kind, "new");
  // One subject with "and" inside it is not two orders.
  assert.equal(readOrders("Look up train times and hotels in Lisbon").length, 1);
});

test("an order for another project carries that project", () => {
  const office = one("For my home office project, find quiet mechanical keyboards.", [BIKES]);
  assert.ok(office.kind === "new" && office.project === "Home office" && office.topic === "quiet mechanical keyboards");
  const shed = one("Start a new project called garden shed, and research how to build a shed base.", ALL);
  assert.ok(shed.kind === "new" && shed.project === "Garden shed" && /shed base/.test(shed.topic));
});

test("more about a running order goes to that order, unless a separate one was asked for", () => {
  const range = one("For the electric bikes, also check the battery range.", ALL);
  assert.ok(range.kind === "add" && range.orderId === "bikes" && /battery range/.test(range.topic));
  const those = one("Also check the battery range of those.", [BIKES, SOLAR], "bikes");
  assert.ok(those.kind === "add" && those.orderId === "bikes");
  assert.equal(one("Separately, look up electric bikes laws", ALL).kind, "new");
});

test("window words act on the order they name, and ask when they name none", () => {
  const ids = (text: string, focused: string | null = null) => {
    const intent = one(text, ALL, focused);
    return "orderIds" in intent ? [intent.kind, ...intent.orderIds] : [intent.kind];
  };
  assert.deepEqual(ids("Minimize the solar one."), ["minimize", "solar"]);
  assert.deepEqual(ids("Minimized the Solar One."), ["minimize", "solar"], "as Whisper wrote it");
  assert.deepEqual(ids("Minimise the electric bikes and keep going."), ["minimize", "bikes"]);
  assert.deepEqual(ids("Hide everything except the solar panels."), ["minimize", "bikes", "keys"]);
  assert.deepEqual(ids("Put away the others.", "keys"), ["minimize", "bikes", "solar"]);
  // Whisper wrote this for the same words in the live phone and desktop runs.
  assert.deepEqual(ids("HUT AWAYING the others!", "solar"), ["minimize", "bikes", "keys"]);
  assert.deepEqual(ids("Bring back the first one."), ["show", "bikes"]);
  // A recogniser near-miss for "bring" still reopens the folded chat it names.
  assert.deepEqual(ids("Ring back the keyboards."), ["show", "keys"]);
  assert.deepEqual(ids("What did you find about the electric bikes?"), ["report", "bikes"]);
  assert.deepEqual(ids("Stop the keyboard research."), ["stop", "keys"]);
  assert.deepEqual(ids("Don't stop the solar one"), ["talk"]);
  assert.deepEqual(ids("Minimize that window"), ["unclear"]);
});

test("talk stays talk, and a plain stop means her voice", () => {
  for (const text of ["Hi, how are you today?", "What is the capital of France?", "Tell me a joke about solar panels", "Find my memory about Paris", "Look at me", "What's the weather in Oslo?", "Look up the weather in Oslo"]) {
    assert.equal(one(text, ALL).kind, "talk", text);
  }
  for (const text of ["Stop.", "Wait, stop.", "Hold on a second.", "Okay, stop talking please"]) assert.equal(one(text, ALL).kind, "hush", text);
});

/* ------------------------------- the desk ------------------------------- */

const PAGE = (topic: string, n: number) =>
  `Accept all cookies to continue.\nThis is page ${n} and it covers ${topic} in some detail for readers. In our measurements ${topic} came to $${n}00 on average, which is better than most. Subscribe to our newsletter for more about ${topic} today.`;

/** A browser whose every step waits to be let through. */
function steppedBrowser() {
  const waiting: Array<{ lane: string; what: string; go: () => void }> = [];
  const closed: string[] = [];
  const topics = new Map<string, string>();
  const hold = (lane: string, what: string, page: LanePage, signal: AbortSignal) =>
    new Promise<LanePage>((resolve, reject) => {
      const entry = { lane, what, go: () => resolve(page) };
      waiting.push(entry);
      signal.addEventListener("abort", () => reject(new DOMException("stopped", "AbortError")), { once: true });
    });
  const browser: LiveBrowser = {
    ready: async () => true,
    search: (lane, query, _front, signal) => {
      topics.set(lane, query);
      const slug = query.replace(/\W+/g, "-");
      const links = [1, 2, 3].map((n) => ({ title: `${query} ${n}`, url: `https://site${n}-${slug}.example/page`, snippet: "" }));
      return hold(lane, "search", { ok: true, status: "read", url: "https://search.example/", title: "Results", text: "", links, engine: "Stand-in" }, signal);
    },
    open: (lane, url, _front, signal) => {
      const n = Number(/site(\d)/.exec(url)![1]);
      const page: LanePage = n === 2
        ? { ok: false, status: "blocked", url, title: "", text: "", links: [], error: "the site asked for a human check" }
        : { ok: true, status: "read", url, title: `About ${topics.get(lane)} ${n}`, text: PAGE(topics.get(lane)!, n), links: [], image: `/shot-${n}` };
      return hold(lane, `open ${n}`, page, signal);
    },
    scroll: (lane, _front, signal) => hold(lane, "scroll", { ok: true, status: "read", url: "", title: "", text: "", links: [] }, signal),
    hold: async () => undefined,
    close: async (lane) => { closed.push(lane); },
  };
  const tick = () => new Promise((resolve) => setTimeout(resolve, 2));
  const step = async (lane?: string) => {
    await tick();
    const at = waiting.findIndex((entry) => !lane || entry.lane === lane);
    if (at < 0) return null;
    const [entry] = waiting.splice(at, 1);
    entry.go();
    await tick();
    return entry.what;
  };
  const finish = async (lane?: string) => { for (let i = 0; i < 60 && (await step(lane)); i += 1); };
  return { browser, waiting, closed, step, finish, tick };
}

function setup() {
  MultiChatStore.resetForTests();
  const main = MultiChatStore.getInstance().create("Talking with Heru").id;
  const actions: UIAction[] = [];
  const noop = () => undefined;
  const unregister = UIActionBus.getInstance().registerHandlers({
    supportedPanels: [], openPanel: noop, openModule: noop, closeModule: noop, getActivePanel: () => null,
    minimizeModule: (id) => { actions.push({ type: "minimize_module", target: id, reason: "", initiatedBy: "lelu" }); },
    arrangeWorkspace: (mode, modules) => { actions.push({ type: "arrange_workspace", target: mode, modules, reason: "", initiatedBy: "lelu" }); return { ok: true, detail: "" }; },
  });
  const live = steppedBrowser();
  const desk = new WorkDesk(live.browser, async () => undefined);
  const news: WorkNews[] = [];
  desk.onNews((item) => news.push(item));
  const chat = (id: string) => MultiChatStore.getInstance().get(id)!;
  const words = (id: string) => chat(id).messages.map((message) => message.text).join("\n");
  return { main, actions, live, desk, news, chat, words, unregister };
}

test("findings are shown while she reviews, and older ones fold to a line", async () => {
  const t = setup();
  const answer = await t.desk.consider("Research the best electric bikes for steep hills.", t.main);
  assert.match(answer!.reply, /in its own chat/);
  const order = t.desk.orders()[0];
  await t.live.step(); // the search
  await t.live.step(); // page 1
  assert.equal(order.state, "working");
  assert.equal(order.findings.length, 1);
  assert.match(t.words(order.conversationId), /Newest: \[About the best electric bikes/);
  assert.match(t.words(order.conversationId), /\$100 on average/);
  assert.doesNotMatch(t.words(order.conversationId), /cookies|newsletter/i);
  assert.equal(order.activity.pages[0].image, "/shot-1");
  await t.live.step(); // scroll
  await t.live.step(); // page 2 refuses
  await t.live.step(); // page 3
  const progress = t.words(order.conversationId);
  assert.match(progress, /Newest: \[About the best electric bikes for steep hills 3\]/);
  assert.match(progress, /Earlier, folded: \[site1/);
  assert.equal((progress.match(/\$100 on average/g) ?? []).length, 0, "the old finding is folded, not repeated in full");
  await t.live.finish();
  const report = t.words(order.conversationId);
  assert.equal(order.state, "done");
  assert.match(report, /2 results for best electric bikes/);
  assert.match(report, /\$100 on average[\s\S]*\$300 on average/);
  assert.match(report, /Not used: site2[^ ]* \(the site asked for a human check\)/);
  assert.equal(chatStates(t, order.conversationId), 1, "one report, updated in place");
  assert.deepEqual(t.news.map((item) => item.kind), ["finding", "finding", "done"]);
  t.unregister();
});
const chatStates = (t: ReturnType<typeof setup>, id: string) => t.chat(id).messages.filter((message) => message.role === "assistant").length;

test("being told to stop talking does not stop the work", async () => {
  const t = setup();
  await t.desk.consider("Research the best electric bikes for steep hills.", t.main);
  await t.live.step();
  await t.live.step();
  const answer = await t.desk.consider("Wait, stop.", t.main);
  assert.deepEqual([answer!.reply, answer!.intents[0].kind], ["", "hush"]);
  assert.equal(t.chat(t.main).messages.at(-1)!.role, "assistant", "her silence reads as a question left unanswered");
  assert.equal(t.desk.orders()[0].state, "working");
  // Plain talk is left to the conversation, and the work is not touched by it either.
  assert.equal(await t.desk.consider("How was your day?", t.main), null);
  await t.live.finish();
  assert.equal(t.desk.orders()[0].state, "done");
  assert.equal(t.desk.orders()[0].findings.length, 2);
  t.unregister();
});

test("a second, a third and another project's order keep to their own chats", async () => {
  const t = setup();
  await t.desk.consider("Research the best electric bikes for steep hills.", t.main);
  await t.live.step();
  await t.live.step();
  const second = await t.desk.consider("Okay, can you also look up what home solar panels cost?", t.main);
  assert.match(second!.reply, /keeping the other one going/);
  await t.desk.consider("For my home office project, find quiet mechanical keyboards.", t.main);
  const fourth = await t.desk.consider("Look into how to grow tomatoes indoors", t.main);
  assert.match(fourth!.reply, /as soon as one finishes/);
  const [bikes, solar, keys, tomatoes] = t.desk.orders();
  assert.deepEqual([bikes, solar, keys, tomatoes].map((order) => order.state), ["working", "working", "working", "waiting"]);
  assert.equal(new Set(t.desk.orders().map((order) => order.conversationId)).size, 4);

  // The newest can finish first; nobody waits for anybody.
  await t.live.finish(`order-${solar.id}`);
  assert.deepEqual([solar.state, bikes.state], ["done", "working"]);
  await t.live.finish();
  assert.deepEqual(t.desk.orders().map((order) => order.state), ["done", "done", "done", "done"]);

  // Every chat holds its own results and nobody else's.
  assert.match(t.words(bikes.conversationId), /electric bikes/);
  assert.doesNotMatch(t.words(bikes.conversationId), /solar|keyboards|tomatoes/);
  assert.match(t.words(solar.conversationId), /2 results for home solar panels/);
  assert.doesNotMatch(t.words(solar.conversationId), /bikes|keyboards/);
  for (const order of t.desk.orders()) {
    assert.ok(order.activity.pages.every((page) => page.url.includes(order.topics[0].replace(/\W+/g, "-"))), "activity belongs to its order");
  }
  const project = ProjectStore.getInstance().get(t.chat(keys.conversationId).projectId!);
  assert.equal(project?.name, "Home office");
  assert.equal(t.chat(solar.conversationId).projectId, null);
  // What was said, and her short answers, are all in the chat it was said in.
  assert.match(t.words(t.main), /solar panels cost\?[\s\S]*home office project/);
  assert.equal(MultiChatStore.getInstance().getActiveId(), t.main, "the chat being talked in stays the one being talked in");
  assert.equal(t.live.closed.length, 4, "each tab was closed when its order ended");
  t.unregister();
});

test("the newest two are side by side; the named one folds and keeps running", async () => {
  const t = setup();
  await t.desk.consider("Research the best electric bikes for steep hills.", t.main);
  await t.desk.consider("Also look up what home solar panels cost.", t.main);
  const [bikes, solar] = t.desk.orders();
  const arranged = () => [...t.actions].reverse().find((action) => action.type === "arrange_workspace")!;
  assert.deepEqual([arranged().target, arranged().modules], ["split", [`chat:${solar.id}`, `chat:${bikes.id}`]]);

  await t.desk.consider("For my home office project, find quiet mechanical keyboards.", t.main);
  const keys = t.desk.orders()[2];
  assert.deepEqual(arranged().modules, [`chat:${keys.id}`, `chat:${solar.id}`]);
  assert.equal(bikes.folded, true, "the oldest one stepped aside by itself");

  const answer = await t.desk.consider("Minimize the solar one.", t.main);
  assert.match(answer!.reply, /^Folded away\. It's still running\.$/);
  assert.equal(t.actions[t.actions.length - 1].target, `chat:${solar.id}`);
  assert.deepEqual([solar.folded, solar.state, keys.folded], [true, "working", false]);

  await t.live.finish();
  assert.deepEqual([bikes, solar, keys].map((order) => [order.state, order.findings.length]), [["done", 2], ["done", 2], ["done", 2]]);
  await t.desk.consider("Show me the solar results", t.main);
  assert.equal(solar.folded, false);
  const said = await t.desk.consider("What did you find about the electric bikes?", t.main);
  assert.match(said!.reply, /2 results[\s\S]*says:/);
  t.unregister();
});

test("a near-miss word reopens the folded chat it names, with a short spoken confirmation", async () => {
  const t = setup();
  await t.desk.consider("For my home office project, find quiet mechanical keyboards.", t.main);
  const keys = t.desk.orders()[0];
  await t.desk.consider("Put away the keyboards.", t.main);
  assert.equal(keys.folded, true);
  const answer = await t.desk.consider("Ring back the keyboards.", t.main);
  assert.equal(keys.folded, false, "the folded chat came back");
  assert.equal(answer!.reply, "Here it is.");
  assert.deepEqual(answer!.intents, [{ kind: "show", orderIds: [keys.id] }]);
  const arranged = [...t.actions].reverse().find((action) => action.type === "arrange_workspace")!;
  assert.ok(arranged.modules?.includes(`chat:${keys.id}`));
  await t.live.finish();
  t.unregister();
});

test("stopping one order stops that one, keeps what it found, and it can go on", async () => {
  const t = setup();
  await t.desk.consider("Research the best electric bikes for steep hills, and also look up what home solar panels cost.", t.main);
  const [bikes, solar] = t.desk.orders();
  assert.equal(t.chat(bikes.conversationId).messages[0].text, "The best electric bikes for steep hills", "each chat opens with its own order");
  await t.live.step(`order-${bikes.id}`);
  await t.live.step(`order-${bikes.id}`);
  await t.desk.consider("Stop the bikes research", t.main);
  await t.live.tick();
  assert.deepEqual([bikes.state, solar.state], ["stopped", "working"]);
  assert.match(t.words(bikes.conversationId), /1 result for best electric bikes[^\n]*stopped before the end/);
  await t.desk.consider("For the electric bikes, also check the battery range.", t.main);
  await t.live.finish();
  assert.deepEqual([bikes.state, solar.state], ["done", "done"]);
  assert.ok(bikes.findings.length >= 3);
  assert.equal(t.desk.orders().length, 2);
  t.unregister();
});

test("without a live browser an order is an ordinary turn in its own chat", async () => {
  const t = setup();
  const asked: string[] = [];
  const desk = new WorkDesk({ ...t.live.browser, ready: async () => false }, async (conversationId, topic) => {
    asked.push(topic);
    MultiChatStore.getInstance().addMessage(conversationId, { id: "r", role: "assistant", text: "Panels cost about $3 a watt. More follows.", timestamp: 1, source: "ai" });
  });
  const news: WorkNews[] = [];
  desk.onNews((item) => news.push(item));
  await desk.consider("Look up what home solar panels cost", t.main);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(asked, ["what home solar panels cost"]);
  assert.equal(desk.orders()[0].state, "done");
  assert.match(news[0].say, /about \$3 a watt/);
  t.unregister();
});

test("a page closed mid-order does not leave a chat that says it is still working", async () => {
  const t = setup();
  await t.desk.consider("Research the best electric bikes for steep hills.", t.main);
  await t.live.step();
  await t.live.step();
  const { conversationId } = t.desk.orders()[0];
  WorkDesk.settleInterrupted();
  assert.match(t.words(conversationId), /The page was closed before this finished/);
  assert.equal(t.chat(conversationId).processing, false);
  t.unregister();
});

/* --------------------------- what is kept and said --------------------------- */

test("key points are the page's own sentences about the question", () => {
  const text = "Menu Home About\nWe use cookies to improve solar panels pages for everyone here.\nA typical home needs 20 solar panels, which cost $2.80 per watt before incentives.\nWhat do solar panels cost for a home like yours today?\nThe cat sat on the mat in the sun for most of the day.";
  assert.deepEqual(keyPoints(text, "what home solar panels cost"), ["A typical home needs 20 solar panels, which cost $2.80 per watt before incentives."]);
});

test("news waits its turn: finished orders first, old findings are not said", () => {
  const queue = new SpokenNews();
  const item = (orderId: string, kind: "finding" | "done", at: number): WorkNews => ({ orderId, kind, at, say: `${orderId}-${kind}-${at}` });
  queue.add(item("a", "finding", 0));
  queue.add(item("a", "finding", 1000));
  queue.add(item("b", "done", 1500));
  assert.equal(queue.next(2000)!.say, "b-done-1500");
  queue.said(queue.next(2000)!);
  assert.equal(queue.next(2000)!.say, "a-finding-1000");
  assert.equal(queue.next(60_000), null);
});

test("a customer's story never outranks the answer", () => {
  const text = "When Vicki had trouble with the breaker for her solar panels at home, she turned to the company.\nTry our solar panel cost calculator for an instant estimate of home solar costs.\nMost home solar panels cost $20,000 to $27,000 before incentives.";
  assert.equal(keyPoints(text, "what home solar panels cost")[0], "Most home solar panels cost $20,000 to $27,000 before incentives.");
});

test("with a voice slower than speech she says the short point; the chat keeps all of it", async () => {
  const { elevenLabsReady, forgetElevenLabsStatus } = await import("../src/core/voice/elevenLabsTts");
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => new Response(JSON.stringify({ configured: true, workerRtf: 9.8 }), { headers: { "Content-Type": "application/json" } })) as typeof fetch;
  forgetElevenLabsStatus();
  try {
    assert.equal(await elevenLabsReady(), true);
    const t = setup();
    await t.desk.consider("Research the best electric bikes for steep hills.", t.main);
    await t.live.step();
    await t.live.step();
    const order = t.desk.orders()[0];
    const said = t.news[0].say;
    assert.match(said, /^I found something\. site1/);
    const point = said.split(" says: ")[1];
    assert.ok(point.length <= 90, `${point.length} characters to say`);
    assert.match(t.words(order.conversationId), /which is better than most\./);
    await t.live.finish();
    t.unregister();
  } finally {
    globalThis.fetch = realFetch;
    forgetElevenLabsStatus();
  }
});
