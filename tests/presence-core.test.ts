/** The live presence core: absence, turns, interruption, taking an arrangement back. */
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

const memory = new Map<string, string>();
const storage = {
  getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, String(v)),
  removeItem: (k: string) => void memory.delete(k), key: (i: number) => [...memory.keys()][i] ?? null,
  get length() { return memory.size; },
};
// The store writes through window.localStorage.
const page = new EventTarget() as EventTarget & Record<string, unknown>;
page.localStorage = storage;
page.setTimeout = setTimeout;
page.clearTimeout = clearTimeout;
Object.assign(globalThis, { window: page });

const { default: PresenceCore } = await import("../src/core/presence/PresenceCore");
const { default: DraftStore } = await import("../src/core/presence/DraftStore");
const { default: KvStore } = await import("../src/core/storage/KvStore");
const { default: UIActionBus } = await import("../src/core/cognition/UIActionBus");
const H = 3_600_000;
const settle = () => new Promise((r) => setTimeout(r, 30));

type Core = ReturnType<typeof PresenceCore.getInstance>;
function conversation(now: number, over: Record<string, unknown> = {}) {
  return {
    id: "c1", title: "Cosmos motion", updatedAt: now - 5 * H, pinned: false, projectId: null, processing: false, unread: 0, userMessageCount: 3,
    messages: [{ id: "m1", role: "user", text: "How should the stars react?", timestamp: now - 5 * H }],
    ...over,
  };
}
let stop: (() => void) | null = null;
function begin(conversations: unknown[], awayMs = 5 * H): Core {
  memory.set("lelu.presence.visit.v1", JSON.stringify({ lastActiveAt: Date.now() - awayMs }));
  PresenceCore.reset();
  const core = PresenceCore.getInstance();
  core.connect("test", { read: () => ({ conversations: conversations as never, activeConversationId: null }), subscribe: () => () => {} });
  stop = core.start();
  return core;
}
beforeEach(() => memory.clear());
afterEach(() => { stop?.(); stop = null; });

test("a return names the open question once, and a restart does not repeat it", async () => {
  const chats = [conversation(Date.now())];
  let core = begin(chats);
  await settle();
  const said = core.get().utterance;
  assert.match(said?.text ?? "", /stars react/);
  assert.equal(core.get().activity, "OFFERING");
  core.noteShown(said!.id);
  stop?.();
  core = begin(chats, 60_000);
  await settle();
  assert.equal(core.get().utterance, null);
});

test("with nothing open she stays quiet", async () => {
  const core = begin([]);
  await settle();
  assert.equal(core.get().utterance, null);
});

test("a turn is told as what it is, and ends", async () => {
  const core = begin([]);
  core.noteTurn("c1", "reasoning");
  await settle();
  assert.equal(core.get().activity, "THINKING");
  assert.equal(core.get().turns.c1.phase, "reasoning");
  core.noteTurn("c1", "responding");
  await settle();
  assert.equal(core.get().activity, "SPEAKING");
  core.noteTurn("c1", null, true);
  await settle();
  assert.equal(core.get().activity, "ERROR");
  assert.deepEqual(core.get().turns, {});
});

test("typing silences her", async () => {
  const core = begin([conversation(Date.now())]);
  await settle();
  assert.ok(core.get().utterance);
  core.noteInput("typing");
  await settle();
  assert.equal(core.get().utterance, null);
  assert.equal(core.get().activity, "LISTENING");
});

test("accepting arranges through the bus and can be taken back", async () => {
  const core = begin([conversation(Date.now())]);
  await settle();
  const bus = UIActionBus.getInstance();
  let restored = 0;
  const seen: unknown[] = [];
  const dispatch = bus.dispatch.bind(bus), capture = bus.captureWorkspace.bind(bus);
  bus.dispatch = ((action: unknown) => { seen.push(action); return { ok: true, detail: "" }; }) as never;
  bus.captureWorkspace = (() => () => { restored += 1; }) as never;
  try {
    assert.equal(core.accept(core.get().priorities[0].key).ok, true);
    assert.deepEqual((seen[0] as { modules: string[] }).modules, ["chat:c1"]);
    assert.ok(core.arrangementNote());
    assert.equal(core.undoArrangement(), true);
    assert.equal(restored, 1);
    assert.equal(core.arrangementNote(), null);
  } finally {
    bus.dispatch = dispatch; bus.captureWorkspace = capture;
  }
});

test("a draft belongs to its conversation and is written to disk", () => {
  DraftStore.set("c1", "half a thought");
  DraftStore.flush();
  assert.equal(DraftStore.get("c1"), "half a thought");
  assert.equal(DraftStore.get("c2"), "");
  assert.deepEqual(KvStore.getInstance().get("presence.drafts.v1"), { c1: "half a thought" });
  DraftStore.set("c1", "");
  assert.equal(DraftStore.get("c1"), "");
});

test("one old conversation is offered, once: waving it off keeps the others quiet through a restart", async () => {
  const now = Date.now();
  const chats = [conversation(now), conversation(now, { id: "c2", title: "Vest", messages: [{ id: "m2", role: "user", text: "How wide is the hem?", timestamp: now - 6 * H }] })];
  let core = begin(chats);
  await settle();
  const said = core.get().utterance;
  assert.ok(said?.action);
  const key = said.action.subjectKey;
  core.noteShown(said.id);
  core.settle(key, "dismissed");
  await settle();
  assert.equal(core.get().utterance, null, "the second conversation is not raised in its place");
  stop?.();
  core = begin(chats);
  await settle();
  assert.equal(core.get().utterance, null, "nor on the next visit the same day");
  const kept = core.get().priorities.find((s) => s.key === key);
  assert.equal(kept?.waved, true, "it is kept, marked as set aside");
  core.bringBack(key);
  await settle();
  assert.equal(core.get().priorities.find((s) => s.key === key)?.waved, false);
});
