/**
 * LÉLU moves the chat and the page she reads down by herself, stops at once
 * when the person says something, and goes on from there when they are done.
 */
import assert from "node:assert/strict";
import test, { beforeEach } from "node:test";

import { attachSmartScroll } from "../src/app/scene/genesis/chat/smartScroll";
import { priorTurnsFor } from "../src/core/AIService";
import MultiChatStore from "../src/core/multichat/MultiChatStore";
import { emptyActivity, reduceActivity } from "../src/core/multichat/TurnActivity";
import { readFileSync } from "node:fs";
import { FLOOR_RELEASE_MS, notePersonTalking, personHasFloor, whenPersonDone } from "../src/core/voice/personFloor";
import { THINKING_LINES, thinkingLineFor } from "../src/core/voice/thinkingLine";
import type { LanePage, LiveBrowser } from "../src/core/work/liveBrowser";
import { researchTopic, SCREENS_READ } from "../src/core/work/liveResearch";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const done = async () => { notePersonTalking(false); await wait(FLOOR_RELEASE_MS + 20); };

/** Only what the scroller uses of a browser: 16 ms frames, and "something changed". */
let changed: Array<() => void> = [];
beforeEach(() => {
  changed = [];
  const g = globalThis as Record<string, unknown>;
  g.requestAnimationFrame = (run: (now: number) => void) => setTimeout(() => run(performance.now()), 16);
  g.cancelAnimationFrame = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
  g.MutationObserver = class { constructor(run: () => void) { changed.push(run); } observe() {} disconnect() {} };
});

function view(scrollHeight = 1000, clientHeight = 300) {
  const on = new Map<string, Array<(event: unknown) => void>>();
  let top = 0;
  const el = {
    className: "thread", children: [], scrollHeight, clientHeight,
    get scrollTop() { return top; },
    set scrollTop(next: number) { top = Math.max(0, Math.min(el.scrollHeight - el.clientHeight, next)); },
    addEventListener: (name: string, run: (event: unknown) => void) => { on.set(name, [...(on.get(name) ?? []), run]); },
    removeEventListener: () => undefined,
  };
  return { el, fire: (name: string, event: unknown = {}) => on.get(name)?.forEach((run) => run(event)), grow: (by: number) => { el.scrollHeight += by; changed.forEach((run) => run()); } };
}

test("new words glide into view by themselves, without a jump", async () => {
  const v = view();
  const scroll = attachSmartScroll(v.el as never);
  assert.equal(v.el.scrollTop, 700, "an opened chat shows its newest line");
  v.grow(400);
  await wait(60);
  assert.ok(v.el.scrollTop > 700 && v.el.scrollTop < 1100, `a glide, not a jump: ${v.el.scrollTop}`);
  await wait(1200);
  assert.equal(v.el.scrollTop, 1100);
  scroll.detach();
});

test("she stops at once when the person talks, and carries on when they are done", async () => {
  const v = view();
  const scroll = attachSmartScroll(v.el as never);
  v.grow(600);
  await wait(60);
  notePersonTalking(true);
  const stopped = v.el.scrollTop;
  assert.ok(stopped > 700 && stopped < 1300);
  v.grow(200);
  await wait(200);
  assert.equal(v.el.scrollTop, stopped, "the view moved while the person was talking");
  // A breath between two halves of a sentence is not the end of it.
  notePersonTalking(false);
  await wait(FLOOR_RELEASE_MS / 2);
  notePersonTalking(true);
  await wait(FLOOR_RELEASE_MS);
  assert.equal(v.el.scrollTop, stopped);
  await done();
  await wait(1300);
  assert.equal(v.el.scrollTop, 1500, "she did not go on to the newest line");
  scroll.detach();
});

test("scrolled up by hand means leave it, until the person comes back or says something new", async () => {
  const v = view();
  const seen: string[] = [];
  const scroll = attachSmartScroll(v.el as never, { onFollowing: (on) => seen.push(on ? "follow" : "away"), onUnseen: () => seen.push("new") });
  v.fire("wheel");
  v.el.scrollTop = 200;
  v.fire("scroll");
  v.grow(300);
  await wait(80);
  assert.equal(v.el.scrollTop, 200);
  assert.deepEqual(seen, ["away", "new"]);
  scroll.toLatest();
  await wait(1300);
  assert.equal(v.el.scrollTop, 1000);
  scroll.detach();
});

test("whoever waits for the person to finish can also be stopped", async () => {
  await whenPersonDone();
  notePersonTalking(true);
  assert.equal(personHasFloor(), true);
  const stop = new AbortController();
  const waiting = whenPersonDone(stop.signal);
  stop.abort(new Error("order stopped"));
  await assert.rejects(waiting, /order stopped/);
  await done();
});

/** A page of `screens` screens whose scroll takes `ms` and can be held half way. */
function pageBrowser(screens: number, ms: number) {
  const calls: string[] = [];
  let held = false;
  let at = 0;
  const reply = (extra: Partial<LanePage>): LanePage => ({ ok: true, status: "read", url: "https://a.example/p", title: "Hills", text: "", links: [], image: `/shot-${at}`, ...extra });
  const browser: LiveBrowser = {
    ready: async () => true,
    search: async () => reply({ links: [{ title: "Hills", url: "https://a.example/p", snippet: "" }] }),
    open: async () => { at = 0; return reply({ text: "The best electric bikes for steep hills cost $2000 on average, which is more than most other bikes." }); },
    scroll: async () => {
      calls.push("scroll");
      held = false;
      for (let t = 0; t < ms; t += 5) { await wait(5); if (held) return reply({ held: true, at: { top: at * 800 + 100, height: screens * 800, end: false } }); }
      at += 1;
      return reply({ at: { top: at * 800, height: screens * 800, end: at >= screens } });
    },
    hold: async () => { calls.push("hold"); held = true; },
    close: async () => undefined,
  };
  return { browser, calls };
}
const quiet = { searching() {}, searched() {}, opening() {}, read() {}, finding() {} };

test("a page is read down to its end, and a page without an end is left after a few screens", async () => {
  for (const [screens, expected] of [[3, 3], [500, SCREENS_READ]] as const) {
    const { browser, calls } = pageBrowser(screens, 5);
    const pictures: Array<string | undefined> = [];
    const result = await researchTopic(browser, "a", "best electric bikes for steep hills", new Set(), () => true, { ...quiet, scrolled: (page) => pictures.push(page.image) }, new AbortController().signal);
    assert.equal(result.findings.length, 1);
    assert.equal(calls.filter((call) => call === "scroll").length, expected);
    assert.equal(pictures.at(-1), "/shot-0", "the finished page is shown from its top again");
  }
});

test("reading stops in the middle of a screen when the person talks, and goes on after", async () => {
  const { browser, calls } = pageBrowser(3, 60);
  const seen: LanePage[] = [];
  const reading = researchTopic(browser, "a", "best electric bikes for steep hills", new Set(), () => true, { ...quiet, scrolled: (page) => seen.push(page) }, new AbortController().signal);
  await wait(30);
  notePersonTalking(true);
  await wait(30);
  assert.deepEqual(calls, ["scroll", "hold"]);
  assert.equal(seen.at(-1)?.held, true);
  await wait(150);
  assert.deepEqual(calls, ["scroll", "hold"], "she read on while the person was talking");
  await done();
  await reading;
  assert.equal(calls.filter((call) => call === "scroll").length, 4, "the held screen is finished, then the rest");
});

test("the card in the chat shows the part of the page she is on", () => {
  let activity = reduceActivity(emptyActivity(), { type: "browser_result", taskId: "t", url: "https://a.example/p", title: "Hills", status: "read", excerpt: "words", image: "/shot-0" });
  activity = reduceActivity(activity, { type: "browser_scrolled", taskId: "t", url: "https://a.example/p", image: "/shot-2" });
  assert.equal(activity.pages[0].image, "/shot-2");
  assert.equal(activity.pages[0].excerpt, "words");
  assert.equal(activity.pages.length, 1);
});

test("what she says while she thinks fits what was said, and is ready in her voice", () => {
  assert.equal(thinkingLineFor("Why is the sky blue?"), "Let me think about that.");
  assert.equal(thinkingLineFor("Hi, Lélu. Can you hear me?"), "I hear you.");
  assert.equal(thinkingLineFor("Thank you, that is everything for now."), "Of course.");
  assert.equal(thinkingLineFor("I had a long day at the workshop."), "One moment.");
  const prepared = readFileSync(new URL("../services/voxcpm/phrases.txt", import.meta.url), "utf8").split("\n");
  for (const line of THINKING_LINES) assert.ok(prepared.includes(line), `${line} is not prepared`);
});

test("orders and the desk's short answers are not what a question is answered from", () => {
  MultiChatStore.resetForTests();
  const store = MultiChatStore.getInstance();
  const id = store.create("Talking").id;
  const say = (role: "user" | "assistant", text: string, desk = false) => store.addMessage(id, { id: crypto.randomUUID(), role, text, timestamp: Date.now(), source: "local", ...(desk ? { provider: "lelu-work" } : {}) });
  say("user", "I like the sea.");
  say("assistant", "So do I.");
  say("user", "For the electric bikes, also check the battery range.");
  say("assistant", "On it. Adding that to the same chat.", true);
  say("user", "Why is the sky blue?");
  assert.deepEqual(priorTurnsFor(id, "Why is the sky blue?")?.map((turn) => turn.content), ["I like the sea.", "So do I."]);
});
