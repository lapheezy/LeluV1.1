/**
 * H1.21D5 — real chat turns, her voice, and a conversation she starts herself.
 *
 * Runs in the real app with no account: three ordinary topics in one thread,
 * then waits for the existing PersistentRuntime tick to start a new thread from
 * the recent chat memory after the quiet window. Every reply, screenshot,
 * voice composition and record is written to LELU_PROOF_OUT (default
 * docs/missions/h1.21d5/; Part 18 used docs/missions/h1.21d5-part18/).
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { isOfflineNotice, retryDecision, MAX_PROOF_ATTEMPTS } from "./proof-retry.mjs";

const OUT = process.env.LELU_PROOF_OUT ?? "docs/missions/h1.21d5";
const URL = "http://127.0.0.1:5173/";

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Adopted spoken moves that really appear, with word boundaries. */
function movesIn(text, adoptedMoves) {
  const clean = (text ?? "").toLowerCase();
  return adoptedMoves.filter((move) => {
    if (move.split(/\s+/).length > 4) return false;
    const core = move.toLowerCase().replace(/[.!?]+$/, "").trim();
    if (!core) return false;
    return new RegExp(`(^|[^a-z])${escapeRegExp(core)}([^a-z]|$)`).test(clean);
  });
}

const PROOF_PART = process.env.LELU_PROOF_PART ?? "19";
const PART23_TOPICS = [
  {
    id: "casual-slang",
    label: "a relaxed message answered with natural slang",
    prompt: "just got back from the beach, feet in the sand and a cold drink in my hand. how's your evening going?",
    shot: "a-casual-slang.png",
  },
  {
    id: "technical-urgent",
    label: "an urgent technical message answered cleanly",
    prompt: "URGENT: our checkout page just went down. the browser shows 502 from /api/pay and every request times out. what is happening first?",
    shot: "b-technical-urgent.png",
  },
  {
    id: "serious-sad",
    label: "a sad message answered with warmth and proper words",
    prompt: "my dog passed away this morning. i keep looking for him by the door.",
    shot: "c-serious-sad.png",
  },
  {
    id: "other-language",
    label: "another language used naturally, then a return to English",
    prompt: "mi abuela cumple 90 años. escríbele una línea en español y luego dime en inglés cómo suena.",
    shot: "d-spanish-english.png",
  },
  {
    id: "short-story",
    label: "a short story she read or heard, in her voice",
    prompt: "tell me a short story you read or heard, not from your own life. something that stuck with you.",
    shot: "f-short-story.png",
  },
  {
    id: "playful-joke",
    label: "a playful message answered with a joke or light tease",
    prompt: "my cat just walked across my keyboard and sent 'hhhhhhhhhh' to my boss. i'm either fired or promoted lol. thoughts?",
    shot: "e-playful-joke.png",
  },
];

const FRESH_CONTEXTS = PROOF_PART === "23" || PROOF_PART === "24" || PROOF_PART === "25" || PROOF_PART === "26" || PROOF_PART === "27";
const TOPICS = FRESH_CONTEXTS ? PART23_TOPICS : [
  {
    id: "project-question",
    label: "plain question about a project",
    prompt:
      "quick question about my portfolio site — the contact page sends nothing when someone submits the form. what should I look at first?",
    shot: "chat-1-project.png",
  },
  {
    id: "bad-day",
    label: "a bad day",
    prompt: "today was rough. my landlord raised the rent and I'm completely wiped out.",
    shot: "chat-2-bad-day.png",
  },
  {
    id: "small-win",
    label: "a small win",
    prompt: "guess what — I sold my first piece today! someone actually bought the little lamp I made.",
    shot: "chat-3-small-win.png",
  },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** The optional sign-in card is not used in this run; hide it for clean proof shots. */
async function hideSignInGate() {
  await page.evaluate(() => {
    document.querySelectorAll("[data-lelu-signin-gate]").forEach((element) => element.remove());
  });
}

/**
 * The Cosmos atmosphere is a chosen 91-second visual cycle, not a rendering
 * fault. For proof captures only, hold the sky at plain deep-space and hide
 * the static/rainbow/hurricane overlay layers so the text stays crisp.
 */
async function holdPlainAtmosphere() {
  await page.evaluate(() => {
    if (document.getElementById("lelu-proof-plain-atmosphere")) return;
    const style = document.createElement("style");
    style.id = "lelu-proof-plain-atmosphere";
    style.textContent = `
      [data-cosmos-sky] { background: #080a1e !important; }
      [data-cosmos-sky] > * { opacity: 0 !important; visibility: hidden !important; animation: none !important; }
    `;
    document.head.appendChild(style);
  });
}

async function shot(path) {
  await hideSignInGate();
  await holdPlainAtmosphere();
  await sleep(300);
  await page.screenshot({ path });
}

const browser = await chromium.launch();
let context = null;
let page = null;
function attachConsole(target) {
  target.on("console", (message) => {
    if (/error/i.test(message.type())) console.log("[console]", message.text().slice(0, 220));
  });
}
async function openApp(storageState = undefined) {
  context = await browser.newContext({ viewport: { width: 1440, height: 900 }, ...(storageState ? { storageState } : {}) });
  page = await context.newPage();
  attachConsole(page);
  await page.goto(URL, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await sleep(FRESH_CONTEXTS ? 9000 : 20_000);
  await page.keyboard.press("Escape");
  await sleep(700);
  await hideSignInGate();
  const input = page.getByPlaceholder(/Talk to L[ÉE]LU/i).first();
  await input.waitFor({ state: "visible", timeout: 60_000 });
}

await openApp();

async function activeSnapshot() {
  return page.evaluate(async () => {
    const mod = await import("/src/core/multichat/MultiChatStore.ts");
    const store = mod.default.getInstance();
    const active = store.getActive();
    const shape = (message) => ({
      id: message.id,
      role: message.role,
      text: message.text,
      timestamp: message.timestamp,
      provider: message.provider ?? null,
    });
    return {
      activeId: store.getActiveId(),
      activeTitle: active?.title ?? null,
      conversations: store.list().map((conversation) => ({
        id: conversation.id,
        title: conversation.title,
        tags: conversation.tags,
        updatedAt: conversation.updatedAt,
        messages: conversation.messages.map(shape),
      })),
    };
  });
}

async function voiceFor(prompt) {
  return page.evaluate(async (text) => {
    const voiceMod = await import("/src/core/identity/voice/VoiceComposer.ts");
    const stanceMod = await import("/src/core/identity/voice/ConversationStance.ts");
    const profileMod = await import("/src/core/identity/voice/LinguisticProfile.ts");
    const profile = profileMod.default.getInstance();
    const state = profile.getState();
    const composition = voiceMod.composeVoice({ prompt: text });
    return {
      stance: composition.stance,
      rules: stanceMod.stanceRules(composition.stance),
      directive: composition.text,
      adoptedMoves: state.expressions
        .filter((expression) => expression.adopted && expression.status !== "retired")
        .map((expression) => expression.text),
      bannedPhrases: state.bannedPhrases,
      dials: Object.fromEntries(
        Object.entries(state.dials).map(([dial, value]) => [dial, value.value]),
      ),
    };
  }, prompt);
}

async function sendAndWait(text) {
  const before = await activeSnapshot();
  const beforeConv = before.conversations.find((conversation) => conversation.id === before.activeId);
  const beforeAssistant = beforeConv?.messages.filter((message) => message.role === "assistant").length ?? 0;
  const sentAt = Date.now();

  const input = page.getByPlaceholder(/Talk to L[ÉE]LU/i).first();
  await input.waitFor({ state: "visible", timeout: 60_000 });
  await input.click();
  await input.fill(text);
  await sleep(400);
  const send = page.getByRole("button", { name: /^send$/i }).first();
  if (await send.count()) await send.click();
  else await input.press("Enter");
  console.log(`sent at ${new Date(sentAt).toISOString()}: ${text.slice(0, 70)}`);

  const deadline = Date.now() + 330_000;
  let lastKey = "";
  let stableSince = 0;
  while (Date.now() < deadline) {
    await sleep(2500);
    const snap = await activeSnapshot();
    const conv = snap.conversations.find((conversation) => conversation.id === before.activeId);
    const assistants = conv?.messages.filter(
      (message) => message.role === "assistant" && message.timestamp >= sentAt - 1500 && message.text.trim(),
    ) ?? [];
    if (assistants.length > 0 && (conv?.messages.filter((m) => m.role === "assistant").length ?? 0) > beforeAssistant) {
      const latest = assistants[assistants.length - 1];
      // The voice check regenerates once in place. Wait until the provider is
      // present and the text has not changed for six seconds, so the record
      // keeps the final reply and not the interim one.
      if (latest.provider) {
        const key = `${latest.provider}|${latest.text}`;
        if (key === lastKey) {
          if (Date.now() - stableSince >= 6000) return { sentAt, snap };
        } else {
          lastKey = key;
          stableSince = Date.now();
        }
      }
    }
  }
  throw new Error(`no reply arrived for: ${text.slice(0, 60)}`);
}

console.log("chat input visible; starting real turns");

async function probeOpenRouter() {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return { reachable: false, status: null, reason: "no OpenRouter key in the environment" };
  try {
    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "nvidia/nemotron-3-ultra-550b-a55b:free",
        messages: [{ role: "user", content: "say ok" }],
        max_tokens: 5,
      }),
      signal: AbortSignal.timeout(20000),
    });
    const body = (await response.text()).replace(/\s+/g, " ").slice(0, 120);
    return { reachable: response.ok, status: response.status, reason: response.ok ? "inference probe ok" : `HTTP ${response.status} ${body}` };
  } catch (error) {
    return { reachable: false, status: null, reason: String(error).slice(0, 120) };
  }
}

const run = {
  mission: "H1.21D5",
  url: URL,
  startedAt: Date.now(),
  signedIn: false,
  keySelection: process.env.LELU_PROOF_KEY_LABEL ?? null,
  providerPreference: process.env.VITE_DEFAULT_PROVIDER ?? null,
  budgetOverrides:
    process.env.VITE_LELU_PROVIDER_RUNG_BUDGET_MS || process.env.VITE_LELU_CHAIN_BUDGET_MS
      ? {
          providerRungMs: process.env.VITE_LELU_PROVIDER_RUNG_BUDGET_MS ?? null,
          chainMs: process.env.VITE_LELU_CHAIN_BUDGET_MS ?? null,
        }
      : null,
  atmosphere: "plain deep-space held for captures; the app's 91s atmosphere cycle is a chosen visual, not a fault",
  topics: [],
  selfInitiation: null,
  selfInitiationReply: null,
  fullThreadScreenshot: null,
  failures: [],
  healthChecks: [],
};

if (PROOF_PART === "26" || PROOF_PART === "27") {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    const health = await probeOpenRouter();
    run.healthChecks.push({ phase: "preflight", attempt, ...health });
    console.log(`health preflight (OpenRouter): ${health.reachable ? "REACHABLE" : "UNREACHABLE"} status=${health.status ?? "-"} — ${health.reason}`);
    if (health.reachable) break;
    if (attempt < 4) await sleep(10000);
  }
}

let threadId = (await activeSnapshot()).activeId;
const threeTurnStart = Date.now();

for (const [topicIndex, topic] of TOPICS.entries()) {
  if (FRESH_CONTEXTS && topicIndex > 0) {
    // One fresh browser context per moment keeps the prompt small enough for
    // the provider's single-request limit; the last context stays open for the
    // quiet self-initiated follow-up.
    await context.close();
    await openApp();
    threadId = (await activeSnapshot()).activeId;
  }
  const voice = await voiceFor(topic.prompt);
  let sentAt = 0;
  let snap = null;
  let conversation = null;
  let userMessage = null;
  let reply = null;
  let text = "";
  let attempts = 0;
  while (attempts < MAX_PROOF_ATTEMPTS) {
    attempts += 1;
    const sent = await sendAndWait(topic.prompt);
    sentAt = sent.sentAt;
    snap = sent.snap;
    conversation = snap.conversations.find((item) => item.id === threadId) ?? snap.conversations.find((item) => item.id === snap.activeId);
    userMessage = [...conversation.messages].reverse().find((m) => m.role === "user" && m.timestamp >= sentAt - 1500);
    reply = [...conversation.messages].reverse().find((m) => m.role === "assistant" && m.timestamp >= sentAt - 1500);
    text = reply?.text ?? "";
    const decision = retryDecision({ reply, text, attempts, proofPart: PROOF_PART });
    if (!decision.retry) break;
    const health = await probeOpenRouter();
    run.healthChecks.push({
      phase: "during",
      topic: topic.id,
      attempt: attempts,
      provider: reply?.provider ?? null,
      ...health,
      action: "recorded the offline notice, waited, and retried this moment in a fresh context",
    });
    console.log(`health during ${topic.id}: offline notice; OpenRouter reachable=${health.reachable} — waiting ${decision.waitMs / 1000}s and retrying (attempt ${decision.nextAttempt})`);
    await sleep(decision.waitMs);
    await context.close();
    await openApp();
    threadId = (await activeSnapshot()).activeId;
  }
  if ((PROOF_PART === "26" || PROOF_PART === "27") && isOfflineNotice(reply, text)) {
    run.failures.push({ kind: "provider-offline", topic: topic.id, attempts, provider: reply?.provider ?? null, text: text.slice(0, 140) });
  }
  const movesUsed = movesIn(text, voice.adoptedMoves);
  await shot(`${OUT}/${topic.shot}`);
  const entry = {
    id: topic.id,
    label: topic.label,
    prompt: topic.prompt,
    sentAt,
    conversationId: conversation.id,
    conversationTitle: conversation.title,
    userMessage,
    reply,
    replyText: text,
    provider: reply?.provider ?? null,
    attempts,
    voice: {
      register: voice.stance.register,
      length: voice.stance.length,
      humor: voice.stance.humor,
      challenge: voice.stance.challenge,
      followUp: voice.stance.followUp,
      emotion: voice.stance.emotion,
      confidence: voice.stance.confidence,
      emotionalSupport: voice.stance.emotionalSupport,
      frustrationDetected: voice.stance.frustrationDetected,
      reasons: voice.stance.reasons,
      rules: voice.rules,
      adoptedMoves: voice.adoptedMoves,
      movesUsedInReply: movesUsed,
      bannedPhrases: voice.bannedPhrases,
      dials: voice.dials,
      directiveChars: voice.directive.length,
    },
    screenshot: `${OUT}/${topic.shot}`,
  };
  run.topics.push(entry);
  console.log(`reply ${topic.id}: [${reply?.provider ?? "?"}] ${text.slice(0, 220).replace(/\n/g, " ")}`);
  console.log(`  register=${voice.stance.register} humor=${voice.stance.humor} emotion=${voice.stance.emotion} moves=${movesUsed.join(",") || "none"}`);
}

// Wait for the app's own PersistentRuntime tick to start a thread from the
// recent chat memory after the quiet window.
const selfStart = Date.now();
console.log("waiting for the app to start a conversation on its own...");
let selfRecord = null;
let selfSnap = null;
let selfAttempts = 0;
let selfAttemptStart = selfStart;
const selfDeadline = Date.now() + 420_000;
while (Date.now() < selfDeadline) {
  await sleep(4000);
  const records = await page.evaluate(async () => {
    const mod = await import("/src/core/proactive/SelfInitiatedThread.ts");
    return mod.default.getInstance().list();
  });
  const delivered = [...records].reverse().find((record) => record.at >= selfAttemptStart && record.status === "delivered");
  const failed = [...records].reverse().find((record) => record.at >= selfAttemptStart && record.status === "failed");
  if (failed && !delivered) {
    selfAttempts += 1;
    const decision = retryDecision({ reply: failed, text: failed.text ?? "", attempts: selfAttempts, proofPart: PROOF_PART });
    if (decision.retry) {
      const health = await probeOpenRouter();
      run.healthChecks.push({
        phase: "during",
        topic: "self-initiated",
        attempt: selfAttempts,
        provider: failed.provider ?? null,
        ...health,
        action: `recorded the offline notice, waited ${decision.waitMs}ms, and retried this self-started turn in a fresh context`,
      });
      console.log(`health during self-initiated: offline notice; OpenRouter reachable=${health.reachable} — waiting ${decision.waitMs / 1000}s and retrying (attempt ${decision.nextAttempt})`);
      await sleep(decision.waitMs);
      const state = await context.storageState();
      await context.close();
      await openApp(state);
      selfAttemptStart = Date.now();
      continue;
    }
    if (decision.offline) {
      run.failures.push({ kind: "provider-offline", topic: "self-initiated", attempts: selfAttempts, record: failed });
    } else {
      run.failures.push({ kind: "self-initiation", record: failed });
    }
    selfRecord = failed;
    break;
  }
  if (delivered) {
    selfAttempts += 1;
    selfRecord = delivered;
    await sleep(3000);
    selfSnap = await activeSnapshot();
    break;
  }
}
const selfDelivered = selfRecord?.status === "delivered" && !isOfflineNotice(selfRecord, selfRecord.text);

  const selfShot = FRESH_CONTEXTS ? "g-self-initiated.png" : "self-initiated.png";
  if (selfRecord) {
    await shot(`${OUT}/${selfShot}`);
    const selfMoves = await page.evaluate(async () => {
      const mod = await import("/src/core/identity/voice/LinguisticProfile.ts");
      return mod.default.getInstance().getState().expressions
        .filter((e) => e.adopted && e.status !== "retired")
        .map((e) => e.text);
    });
    run.selfInitiation = {
      record: selfRecord,
      attempts: selfAttempts,
      movesUsedInOpening: movesIn(selfRecord.text, selfMoves),
    activeAtAppearance: selfSnap
      ? {
          activeId: selfSnap.activeId,
          activeTitle: selfSnap.activeTitle,
          activeMessages: selfSnap.conversations.find((c) => c.id === selfSnap.activeId)?.messages ?? [],
          conversations: selfSnap.conversations.map((c) => ({
            id: c.id,
            title: c.title,
            messageCount: c.messages.length,
            tags: c.tags,
          })),
        }
      : null,
    screenshot: `${OUT}/${selfShot}`,
  };
  console.log(`self-initiated record: status=${selfRecord.status} conv=${selfRecord.conversationId}`);
  console.log(`self-initiated text: ${selfRecord.text}`);
  console.log(`self-initiated active: ${selfSnap?.activeTitle} messages=${selfSnap?.conversations.find((c) => c.id === selfSnap.activeId)?.messages.length}`);

  if (selfRecord.status === "delivered" && !FRESH_CONTEXTS) {
    // A reply from the user must continue the new thread normally.
    const beforeReply = await activeSnapshot();
    const selfConv = beforeReply.conversations.find((c) => c.id === beforeReply.activeId);
    const selfConvId = selfConv?.id ?? selfRecord.conversationId;
    const { sentAt, snap } = await sendAndWait(
      "it's a tiny ceramic lamp with a wobbly shade, and someone in another city bought it.",
    );
    const conv = snap.conversations.find((c) => c.id === selfConvId) ?? snap.conversations.find((c) => c.id === snap.activeId);
    await shot(`${OUT}/self-initiated-reply.png`);
    const selfReply = [...(conv?.messages ?? [])].reverse().find((m) => m.role === "assistant" && m.timestamp >= sentAt - 1500) ?? null;
    run.selfInitiationReply = {
      conversationId: conv?.id ?? null,
      conversationTitle: conv?.title ?? null,
      userMessage: [...(conv?.messages ?? [])].reverse().find((m) => m.role === "user" && m.timestamp >= sentAt - 1500) ?? null,
      reply: selfReply,
      movesUsedInReply: movesIn(selfReply?.text, selfMoves),
      messages: conv?.messages ?? [],
      screenshot: `${OUT}/self-initiated-reply.png`,
    };
    console.log(`self-initiated reply: [${run.selfInitiationReply.reply?.provider ?? "?"}] ${(run.selfInitiationReply.reply?.text ?? "").slice(0, 220).replace(/\n/g, " ")}`);
  }
} else {
  run.failures.push({ kind: "self-initiation", reason: "no delivered record within 420s" });
  await shot(`${OUT}/${selfShot.replace(".png", "-missing.png")}`);
  console.log("no self-initiated thread arrived in 420s");
}

// Part 23/24: the same deterministic opener-collision check the app uses.
if (FRESH_CONTEXTS) {
  try {
    const openerLines = [
      ...run.topics.map((topic) => ({ id: topic.id, text: topic.replyText })),
      ...(selfDelivered && selfRecord?.text ? [{ id: "self-initiated", text: selfRecord.text }] : []),
    ];
    const openerCheck = await page.evaluate(async (lines) => {
      const mod = await import("/src/core/identity/voice/ReplyChecks.ts");
      return {
        verdict: mod.openerCollisionVerdict(lines),
        openers: lines.map((line) => ({ id: line.id, opener: mod.lineOpener(line.text) })),
      };
    }, openerLines);
    run.openerCheck = openerCheck;
    console.log(`opener check: ${openerCheck.verdict.pass ? "PASS" : "FAIL"} — ${openerCheck.verdict.reason}`);
    console.log(`openers: ${openerCheck.openers.map((item) => `${item.id}=${item.opener}`).join(" | ")}`);
    if (!openerCheck.verdict.pass) {
      run.failures.push({ kind: "opener-collision", verdict: openerCheck.verdict, openers: openerCheck.openers });
    }
  } catch (error) {
    run.failures.push({ kind: "opener-collision", reason: String(error) });
  }
}

// Part 25/26/27: deterministic checks for casual slang, markdown, the learned-story source, the Spanish-English meaning and the playful guard.
if (PROOF_PART === "25" || PROOF_PART === "26" || PROOF_PART === "27") {
  try {
    const lines = [
      ...run.topics.map((topic) => ({ id: topic.id, text: topic.replyText })),
      ...(selfDelivered && selfRecord?.text ? [{ id: "self-initiated", text: selfRecord.text }] : []),
    ];
    const casualText = run.topics.find((topic) => topic.id === "casual-slang")?.replyText ?? "";
    const storyText = run.topics.find((topic) => topic.id === "short-story")?.replyText ?? "";
    const playfulText = run.topics.find((topic) => topic.id === "playful-joke")?.replyText ?? "";
    const otherLanguageText = run.topics.find((topic) => topic.id === "other-language")?.replyText ?? "";
    const part25Checks = await page.evaluate(async ({ lines, casualText, storyText, playfulText, otherLanguageText }) => {
      const mod = await import("/src/core/identity/voice/ReplyChecks.ts");
      const markdown = lines
        .map((line) => ({ id: line.id, problem: mod.markdownProblem(line.text) }))
        .filter((item) => item.problem !== null);
      const slang = mod.casualSlangProblem(casualText);
      const closer = mod.storyCloserProblem(storyText);
      const length = mod.storyLengthProblem(storyText);
      const interpretation = mod.storyInterpretationProblem(storyText);
      const source = mod.learnedStorySourceProblem(storyText);
      const english = mod.otherLanguageEnglishProblem(otherLanguageText);
      const playful = mod.playfulAdviceProblem(playfulText);
      return {
        markdown: { pass: markdown.length === 0, hits: markdown },
        casualSlang: { pass: slang === null, reason: slang ?? "clear casual slang present" },
        storySource: { pass: source === null, reason: source ?? "named source present" },
        storyLength: { pass: length === null, reason: length ?? "four sentences at most" },
        storyCloser: { pass: closer === null, reason: closer ?? "story stops cleanly" },
        storyInterpretation: { pass: interpretation === null, reason: interpretation ?? "last sentence tells the story's own detail" },
        otherLanguageEnglish: { pass: english === null, reason: english ?? "English meaning present" },
        playfulGuard: { pass: playful === null, reason: playful ?? "no advice, draft offer or closing menu" },
      };
    }, { lines, casualText, storyText, playfulText, otherLanguageText });
    run.part25Checks = part25Checks;
    for (const [kind, verdict] of Object.entries(part25Checks)) {
      console.log(`part25 ${kind}: ${verdict.pass ? "PASS" : "FAIL"} — ${verdict.reason ?? `${verdict.hits?.length ?? 0} hit(s)`}`);
      if (!verdict.pass) run.failures.push({ kind: `part25-${kind}`, verdict });
    }
  } catch (error) {
    run.failures.push({ kind: "part25-checks", reason: String(error) });
  }
}

// Full-thread capture from the app's own "Open the whole conversation" view.
if (!FRESH_CONTEXTS) try {
  await page.evaluate(async (id) => {
    const mod = await import("/src/core/multichat/MultiChatStore.ts");
    mod.default.getInstance().switchActive(id);
  }, threadId);
  await sleep(1800);
  await hideSignInGate();
  const openWhole = page.getByRole("button", { name: /Open the whole conversation/i }).first();
  if (await openWhole.count()) {
    await openWhole.click();
    await sleep(2500);
    await shot(`${OUT}/full-thread.png`);
    run.fullThreadScreenshot = `${OUT}/full-thread.png`;
    console.log("captured full-thread view from 'Open the whole conversation'");
  } else {
    run.failures.push({ kind: "full-thread-shot", reason: "'Open the whole conversation' button not found" });
  }
} catch (error) {
  run.failures.push({ kind: "full-thread-shot", reason: String(error) });
}

const finalSnap = await activeSnapshot();
run.finalConversations = finalSnap.conversations.map((conversation) => ({
  id: conversation.id,
  title: conversation.title,
  tags: conversation.tags,
  messages: conversation.messages,
}));
run.finishedAt = Date.now();
writeFileSync(`${OUT}/app-run.json`, JSON.stringify(run, null, 2));
console.log("wrote app-run.json; conversations:", run.finalConversations.map((c) => `${c.title}(${c.messages.length})`).join(" | "));

await browser.close();
