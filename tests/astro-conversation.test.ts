/**
 * LÉLU — THE CHART REACHES HER REPLY
 *
 * CATEGORY: integration. Real chat turns through AIService, MemoryBridge and the router. The provider is a
 * stand-in that keeps the request it was given, so this proves what a model WOULD be told, not what it would
 * say. The place lookup is stubbed; every other request is recorded, to prove no birth data leaves the device.
 */
import assert from "node:assert/strict";
import test, { after } from "node:test";

import "./support/browserStorage";
import AIService from "../src/core/AIService";
import MultiChatStore from "../src/core/multichat/MultiChatStore";
import type { AIRequest } from "../src/providers/AIProvider";
import { astrologyForTurn } from "../src/core/astro/conversation";
import { stopBackgroundCognition } from "./support/isolation";

const requested: string[] = [];
const PLACES: Record<string, object> = {
  "são paulo": { name: "São Paulo", admin1: "São Paulo", country: "Brazil", latitude: -23.5475, longitude: -46.63611, timezone: "America/Sao_Paulo" },
  accra: { name: "Accra", admin1: "Greater Accra", country: "Ghana", latitude: 5.55602, longitude: -0.1969, timezone: "Africa/Accra" },
};
const realFetch = globalThis.fetch;
globalThis.fetch = (async (input: unknown, init?: { body?: unknown }) => {
  const url = String((input as { url?: string })?.url ?? input);
  requested.push(`${decodeURIComponent(url)} ${typeof init?.body === "string" ? init.body : ""}`);
  if (url.startsWith("https://geocoding-api.open-meteo.com/")) {
    const hit = PLACES[(new URL(url).searchParams.get("name") ?? "").toLowerCase()];
    return new Response(JSON.stringify({ results: hit ? [hit] : [] }), { status: 200 });
  }
  throw new Error("no network in this test");
}) as typeof fetch;

const ai = AIService.getInstance();
await ai.initialize();
await stopBackgroundCognition();
const registry = ai.getAIProviderRegistry();
for (const provider of registry.all()) (provider as { enabled: boolean }).enabled = false;
let seen: AIRequest | null = null;
registry.register({
  name: "AstroCapture", priority: -1, enabled: true, timeout: 20_000, requiresApiKey: false, capabilities: ["chat"], supportsTools: true,
  initialize: async () => {}, isAvailable: async () => true, canHandle: () => true,
  health: async () => ({ available: true, initialized: true, lastChecked: Date.now() }),
  generate: async (request: AIRequest) => { seen ??= request; return { text: "Taurus Sun, and it shows.", provider: "AstroCapture", model: "capture", processingTime: 1, metadata: {} }; },
} as never);
await registry.initialize();
after(() => { globalThis.fetch = realFetch; });

const chats = MultiChatStore.getInstance();
let n = 0;
/** One user turn as the chat surface sends it, and the context the provider was handed. */
async function say(chat: string, text: string, reply = "ok"): Promise<string> {
  seen = null;
  const message = (role: "user" | "assistant", body: string) => ({ id: `m${(n += 1)}`, role, text: body, timestamp: Date.now() + n }) as never;
  chats.addMessage(chat, message("user", text));
  const response = await ai.chat(text, undefined, undefined, { conversationId: chat });
  assert.equal(response.provider, "AstroCapture", `“${text}” must reach the model, not be claimed by a keyword stage (got ${response.provider}: ${response.text.slice(0, 120)})`);
  chats.addMessage(chat, message("assistant", reply));
  return (seen as AIRequest | null)?.context ?? "";
}

test("a stranger gives their birth data over several messages and the reply gets their real chart", { timeout: 120_000 }, async () => {
  const chat = chats.create("a stranger").id;
  const first = await say(chat, "What's my chart like?", "When were you born, at what time, and in which city?");
  assert.match(first, /do not have this person's birth data/);
  assert.doesNotMatch(first, /1996-10-23|Miami/, "nobody else's chart is offered");

  const context = await say(chat, "14 May 1988, 23:40, São Paulo");
  assert.match(context, /computed for 1988-05-14 23:40 local time, São Paulo.*1988-05-15 02:40 UTC/);
  assert.match(context, /Sun 24° Taurus 29′/);       // Swiss Ephemeris fixture: 54.49°
  assert.match(context, /Moon 14° Taurus 0\d′/);
  assert.match(context, /Ascendant 20° Aquarius/);
  assert.match(context, /What follows from it, strongest first:\n- Sun in Taurus: identity and what gives you energy/);
  assert.match(context, /never what will happen/);

  const love = await say(chat, "what about love?");
  assert.match(love, /1988-05-14/, "a follow-up keeps the chart");
  assert.match(love, /House 7 \(/);
});

test("in a new conversation she still has it, and a friend's chart is the friend's", { timeout: 120_000 }, async () => {
  const chat = chats.create("later").id;
  const context = await say(chat, "My friend Kofi was born 3 June 1990 in Accra. Read my chart next to his, how do we get on?");
  assert.match(context, /Chart of Kofi, computed for 1990-06-03, time unknown/);
  assert.match(context, /Chart of the person you are talking to, computed for 1988-05-14/);
  assert.match(context, /### Between/);
  assert.match(context, /Do not guess them; ask/);
});

test("today's sky, a meaning, and a question she must not answer from a chart", { timeout: 120_000 }, async () => {
  const chat = chats.create("sky").id;
  assert.match(await say(chat, "Is Mercury retrograde today?"), /Mercury itself, now: \d+° \w+, (?:retrograde|moving forward, not retrograde)/);
  assert.match(await say(chat, "What does a trine mean?"), /trine: 120° apart/);
  const health = await say(chat, "Will I get pregnant this year according to my chart?");
  assert.match(health, /Do not read illness, pregnancy or recovery from a chart/);
  assert.doesNotMatch(health, /transiting/, "no timing that could be taken as an answer");
});

test("the ways people really ask all reach her with the chart, not a keyword stage", { timeout: 120_000 }, async () => {
  const chat = chats.create("phrasings").id;
  for (const t of ["Who am I according to my chart?", "Show me my birth chart", "What planet is in my 7th house?", "create my natal chart", "what's my horoscope today"]) {
    assert.match(await say(chat, t), /computed for 1988-05-14 23:40/, t);
  }
  // In a chat with no astrology in it yet, forgetting still works.
  assert.match(await say(chats.create("forget").id, "forget my birthday please"), /saved record\(s\) removed/);
});

test("ordinary talk carries no astrology", { timeout: 120_000 }, async () => {
  assert.doesNotMatch(await say(chats.create("plain").id, "I had a long day and my feet hurt."), /ASTROLOGY FOR THIS TURN/);
});

test("birth data goes nowhere: only place names were ever sent", () => {
  assert.ok(requested.some((r) => r.includes("geocoding-api.open-meteo.com") && /accra/i.test(r)));
  for (const r of requested) assert.doesNotMatch(r, /1988|1990-06|3 June|14 May|23:40|Kofi/i, r.slice(0, 200));
});

test("asked to forget, she does; and a failed place lookup is said, not hidden", async () => {
  const saved = new Map<string, unknown>();
  const store = { get: (k: string) => (saved.get(k) as never) ?? null, set: (k: string, v: unknown) => { saved.set(k, structuredClone(v)); return true; }, remove: (k: string) => void saved.delete(k) };
  const base = { conversationId: "x", userId: null, now: new Date("2026-12-27T00:00:00Z"), store };
  const down = await astrologyForTurn({ ...base, prompt: "I was born 1 Feb 1970 at 6am in Quito, read my chart", lookup: async () => { throw new Error("offline"); } });
  assert.match(down!.text, /“Quito” could not be found/);
  assert.equal(down!.charts[0].ascendant, null, "no place, no rising sign");
  const gone = await astrologyForTurn({ ...base, prompt: "please forget my birth data" });
  assert.match(gone!.text, /2 saved record\(s\) removed/);
  const after = await astrologyForTurn({ ...base, prompt: "what's my moon sign?" });
  assert.equal(after!.charts.length, 0);
});
