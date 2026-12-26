/** The live presence core: absence, turns, interruption, taking an arrangement back. */
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

const memory = new Map<string, string>();
Object.defineProperty(globalThis, "localStorage", {
  configurable: true,
  value: {
    getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, String(v)),
    removeItem: (k: string) => void memory.delete(k), clear: () => memory.clear(), key: (i: number) => [...memory.keys()][i] ?? null,
    get length() { return memory.size; },
  },
});

const { default: PresenceCore } = await import("../src/core/presence/PresenceCore");
const { default: DraftStore } = await import("../src/core/presence/DraftStore");
const { default: UIActionBus } = await import("../src/core/cognition/UIActionBus");
const H = 3_600_000;
const settle = () => new Promise((r) => setTimeout(r, 30));

type Core = ReturnType<typeof PresenceCore.getInstance>;
function conversation(now: number, over: Record<string, unknown> = {}) {
  return {
    id: "c1", title: "Cosmos motion", updatedAt: now - 5 * H, pinned: false, projectId: null, processing: false, unread: 0, userMessageCount: 3, messageCount: 5,
    recent: [{ id: "m1", role: "user", text: "How should the stars react?", at: now - 5 * H }],
    ...over,
  };
}
let stop: (() => void) | null = null;
function begin(conversations: unknown[], awayMs = 5 * H): Core {
  memory.set("lelu.presence.visit.v1", JSON.stringify({ lastActiveAt: Date.now() - awayMs }));
  PresenceCore.reset();
  const core = PresenceCore.getInstance();
  core.connect("test", () => ({ conversations, activeConversationId: null }) as never);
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
  assert.match(memory.get("lelu.presence.drafts.v1") ?? "", /half a thought/);
  DraftStore.set("c1", "");
  assert.equal(DraftStore.get("c1"), "");
});
