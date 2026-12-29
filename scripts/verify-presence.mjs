/**
 * PRESENCE — one reading of the moment, checked in the real app.
 *
 * Drives the running app and checks what the person sees: what she says on
 * return, which subject she picks, how windows arrive and give way, what her
 * status says during a turn, and that drafts, windows and the reply survive.
 *
 * The app, its stores and its request path are real. Only the model provider
 * is a local stand-in that streams slowly, so phases can be seen and nothing
 * is spent; every request sent to it is kept and inspected. Phones are
 * Playwright device profiles, not physical phones.
 *
 * Run (dev server up):  npx tsx scripts/verify-presence.mjs   [ONLY=desk,talk,attention,whole,wholephone,phone,studio,browsers,stopped,perf]
 * Output: OUT (default artifacts/presence): *.png and report.json
 */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";

const { chromium, devices } = createRequire(import.meta.url)("playwright");
const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:5173/";
const OUT = process.env.OUT ?? "artifacts/presence";
const ONLY = process.env.ONLY?.split(",");
mkdirSync(OUT, { recursive: true });

const results = [];
const check = (test, name, ok, note = "") => {
  results.push({ test, name, ok: Boolean(ok), note: String(note) });
  console.log(`  ${ok ? "PASS" : "FAIL"}  [${test}] ${name}${note ? `  — ${note}` : ""}`);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------------------------- stand-in model -------------------------- */
const asked = [];
const REPLY = "The stars nearest the window lean toward it, then settle back once it is open. ".repeat(6);
const model = createServer((req, res) => {
  let body = "";
  req.on("data", (d) => (body += d));
  req.on("end", async () => {
    if (!/chat\/completions/.test(req.url)) { asked.push({ url: req.url }); res.writeHead(404).end("{}"); return; }
    const json = JSON.parse(body || "{}");
    asked.push({ url: req.url, text: JSON.stringify(json.messages ?? "") });
    const id = "stand-in";
    if (!json.stream) {
      await sleep(300);
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id, choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: "DONE: nothing further." } }] }));
      return;
    }
    await sleep(2000);
    res.writeHead(200, { "content-type": "text/event-stream" });
    for (const word of REPLY.split(/(?<= )/)) {
      res.write(`data: ${JSON.stringify({ id, choices: [{ index: 0, delta: { content: word } }] })}\n\n`);
      await sleep(90);
    }
    res.write(`data: ${JSON.stringify({ id, choices: [{ index: 0, delta: {}, finish_reason: "stop" }] })}\n\ndata: [DONE]\n\n`);
    res.end();
  });
});
await new Promise((r) => model.listen(0, "127.0.0.1", r));
const MODEL = `http://127.0.0.1:${model.address().port}`;

/* -------------------------------- seed -------------------------------- */
const H = 3600e3, DAY = 24 * H;
function seed({ awayH = 5, few = false, objective = null, noWork = false } = {}) {
  const now = Date.now();
  const m = (id, role, text, ago) => ({ id, role, text, timestamp: now - ago, source: "local" });
  const c = (id, title, messages, extra = {}) => ({ id, title, messages, createdAt: now - 30 * DAY, updatedAt: messages.at(-1).timestamp, pinned: false, archived: false, linkedIds: [], projectId: null, tags: [], topic: title, unread: 0, processing: false, ...extra });
  const cosmos = c("c-cosmos", "Make the Cosmos feel alive", [
    m("a1", "user", "I want the Cosmos to feel alive, not static.", 26 * H), m("a2", "assistant", "Then motion should follow what is happening, not loop.", 25.9 * H),
    m("a3", "user", "Good. Keep it subtle.", 25.8 * H), m("a4", "assistant", "Subtle it is.", 25.7 * H),
    m("a5", "user", "How should the stars react when I open a workspace?", 25.5 * H),
  ]);
  const pasta = c("c-pasta", "Pasta recipe", [m("b1", "user", "Quick pasta recipe?", awayH * H + 9e5), m("b2", "assistant", "Garlic, olive oil, chilli, parsley. Ten minutes.", awayH * H + 6e5)]);
  const bird = c("c-bird", "Bird", [m("d1", "user", "what bird is this", awayH * H + 3e5), m("d2", "assistant", "It looks like a robin. Where did you see it?", awayH * H + 2e5)]);
  const trip = c("c-trip", "Weekend away", [m("e1", "user", "Any ideas for a weekend away?", 6 * DAY), m("e2", "assistant", "Lisbon, Ghent or Bergen.", 6 * DAY - 6e4), m("e3", "user", "Let's pick the Bergen idea up later", 5.9 * DAY)]);
  return {
    "multichat.workspace.v1": { conversations: few ? [pasta, cosmos] : [bird, pasta, cosmos, trip], activeId: "c-pasta" },
    "presence.visit.v1": { lastActiveAt: now - awayH * H },
    ...(noWork ? {} : { "lelu.tasks.v1": [{ id: "t1", goal: "Compare spring and ease-out for the window glide", description: "", status: "completed", priority: "normal", steps: [], currentStepIndex: 0, requiredTools: [], permissions: [], dependencies: [], origin: "chat", report: "Ease-out lands sooner and does not overshoot. Spring needs a longer window.", createdAt: now - 6 * H, updatedAt: now - 3 * H, completedAt: now - 3 * H }] }),
    ...(objective ? { "lelu.agent.objectives.v1": [{ id: "o1", agentId: "lelu", objective: "Publish the workspace notes", state: "awaiting-approval", source: "user", basePriority: 60, priority: 60, createdAt: now - 4 * H, updatedAt: now - 3 * H, cyclesRun: 1, maxCycles: 6, actionsTaken: 1, maxActions: 8, deadline: now + DAY, consecutiveFailures: 0, actionHistory: [], approval: { request: "Publish the workspace notes to your site", requestedAt: now - 3 * H } }] } : {}),
  };
}

const browser = await chromium.launch({ executablePath: process.env.CHROMIUM ?? "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--enable-precise-memory-info"] });
const errors = [];
const READY = "[data-core-chat], [data-lelu-home], [data-lelu-window]";
async function open(name, device, data, { fullBody = false, ...options } = {}) {
  const context = await browser.newContext({ ...device, ...options });
  // Phones, slow machines and software rendering get her light 2D body, which has no gestures. To check the
  // 3D body on this machine, only that one choice is answered "no" for this page; everything else is the app.
  if (fullBody) await context.route(/avatar\/LeluCharacter\.tsx/, async (route) => { const r = await route.fetch(); await route.fulfill({ response: r, body: (await r.text()).replace(/const phone = usePhoneBudget\(\)/, "const phone = usePhoneBudget() && false") }); });
  await context.route("**/api/model/**", (route) => {
    const url = route.request().url();
    if (/api\/model\/status/.test(url)) return route.continue();
    return route.continue({ url: MODEL + new URL(url).pathname });
  });
  await context.addInitScript((d) => { if (!localStorage.getItem("seeded")) { localStorage.setItem("seeded", "1"); for (const [k, v] of Object.entries(d)) localStorage.setItem(`lelu.${k}`, JSON.stringify(v)); } }, data);
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(`${name}: ${e.message}`));
  await page.goto(BASE, { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(READY).first().waitFor({ timeout: 60000 });
  return page;
}
/** The app opens on the Cosmos; the card Home is its other face, switched by the same store the person's toggle uses. */
const home = async (page) => { if (await page.locator("[data-lelu-home]").count()) return; await page.evaluate(async () => (await import("/src/app/scene/genesis/home/homeStore.ts")).default.setImmersive(false)); await page.locator("[data-lelu-home]").waitFor({ timeout: 90000 }); await sleep(1500); };
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.png` });
const voice = (page, timeout = 12000) => page.locator("[data-lelu-voice]").first().waitFor({ timeout }).then(() => page.locator("[data-lelu-voice] .lpv-text").first().innerText()).catch(() => null);
const windows = (page) => page.evaluate(() => [...document.querySelectorAll("[data-lelu-module-window]")].filter((e) => e.offsetParent !== null || getComputedStyle(e).display !== "none").map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.leluWindow, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; }));
const ids = (list) => list.map((w) => w.id).sort().join(" ");
const activity = (page) => page.locator('[data-testid="lelu-companion"]').first().getAttribute("data-activity").catch(() => null);
const arrange = (page, mode, modules) => page.evaluate(async ([mode, modules]) => (await import("/src/core/cognition/UIActionBus.ts")).default.getInstance().dispatch({ type: "arrange_workspace", target: mode, modules, reason: "test setup", initiatedBy: "user" }), [mode, modules]);
const composer = (page, id) => page.locator(`[data-lelu-window="chat:${id}"] textarea`);
/** Watch a window from its very first frame: what the eye gets. */
const watchWindow = (page, id) => page.evaluate((id) => {
  const w = (window.__frames = []); const t0 = performance.now();
  const step = () => { const e = document.querySelector(`[data-lelu-module-window="${id}"]`); if (e) { const s = getComputedStyle(e); w.push({ t: Math.round(performance.now() - t0), o: Number(s.opacity), m: s.transform, r: e.getBoundingClientRect().x }); } if (performance.now() - t0 < 6000) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}, id);

/** The one context, plus what her drawn body is really playing. */
const moment = (page) => page.evaluate(async () => {
  const c = (await import("/src/core/presence/PresenceCore.ts")).default.getInstance().get();
  return { status: c.status, activity: c.activity, line: c.whole.line, working: c.whole.working, stuck: c.whole.stuck.map((p) => p.name), feeling: c.feeling, mood: c.mood, reaction: c.reaction, playing: document.querySelector('[data-testid="lelu-companion-character"]')?.dataset.playing ?? "" };
});
/** Did her drawn body really play this clip, within a few seconds? */
const seen = (page, clip) => page.waitForFunction((clip) => document.querySelector('[data-testid="lelu-companion-character"]')?.dataset.playing === clip, clip, { timeout: 15000, polling: 60 }).then(() => true, () => false);
const heart = (page) => page.evaluate(() => JSON.parse(localStorage["lelu.presence.heart.v1"]));
/** Back to the Cosmos, where her whole body stands. */
const cosmos = async (page) => { await page.evaluate(async () => (await import("/src/app/scene/genesis/home/homeStore.ts")).default.setImmersive(true)); await page.locator('[data-testid="lelu-companion-character"]').waitFor({ timeout: 20000 }).catch(() => {}); await sleep(1500); };
const engage = (page) => page.evaluate(async () => { const c = (await import("/src/core/presence/PresenceCore.ts")).default.getInstance(); c.dismiss(); });
/** Real changes, through the stores that own them. */
const life = (page, step) => page.evaluate(async (step) => {
  const get = async (path) => (await import(path)).default.getInstance();
  const agents = await get("/src/core/agents/AgentStore.ts");
  const engineer = () => agents.list().find((a) => a.templateId === "engineer");
  const wait = () => new Promise((r) => setTimeout(r, 200));
  if (step === "begin") {
    const projects = await get("/src/core/projects/ProjectStore.ts");
    const p = projects.create({ name: "Cosmos navigation", description: "Smooth travel" });
    projects.checkpoint(p.id, { status: "blocked", summary: "Route planner written", completed: ["Route planner"], pending: ["Easing"], blockers: ["The easing curve has no approved reference"], nextAction: "Choose the reference" });
    agents.recordTask(agents.list().find((a) => a.templateId === "researcher").id, { label: "Compare camera easing references", status: "running", delegatedBy: "architect", projectId: p.id });
    agents.recordTask(engineer().id, { label: "Check the route planner", status: "running", delegatedBy: "lelu" });
  } else if (step === "govern") {
    const queue = await get("/src/core/selfdev/ImprovementQueue.ts");
    const p = queue.add({ title: "Retry a failed provider once", kind: "Limitation", problem: "One dropped request ends the turn", observation: "", evidence: "", proposedSolution: "", expectedBenefit: "", dependencies: [], risk: "low", requiredTools: [], requiredAgents: [], complexity: "low", version: "1", testPlan: "", status: "Proposed" });
    await wait(); queue.setStatus(p.id, "Approved");
  } else {
    const a = engineer();
    const open = a.tasks.find((t) => t.status === "running") ?? agents.recordTask(a.id, { label: "Check the route planner", status: "running", delegatedBy: "lelu" });
    await wait();
    agents.updateTask(a.id, open.id, step === "fail" ? { status: "failed", error: "two tests fail", completedAt: Date.now() } : { status: "complete", completedAt: Date.now() });
  }
  await wait();
}, step);

/** A Studio project and her requests, through the same tool and server she uses. */
const studioProject = (page) => page.evaluate(async () => {
  const made = await (await import("/src/core/studio/StudioRuntime.ts")).default.getInstance().scaffold({ kind: "website", name: `Presence check ${Math.random().toString(36).slice(2, 7)}` });
  if (!made.ok) throw new Error(made.error);
  return made.slug;
});
const studioAsk = (page, project, action, reason) => page.evaluate(async (args) => {
  const { studioToolExecutors } = await import("/src/core/studio/StudioToolExecutors.ts");
  const out = await studioToolExecutors.find((t) => t.id === "studio.approval").run(args);
  if (!out.ok) throw new Error(out.content);
}, { project, action, reason });
/** Requests an interrupted run of this check left open. Only this check's own projects are touched. */
const studioTidy = (page) => {
  let held = [];
  try { held = JSON.parse(readFileSync(".lelu-studio/.approvals.json", "utf8")); } catch { /* none yet */ }
  const left = held.filter((a) => a.status === "pending" && a.slug.startsWith("presence-check-")).map((a) => a.id);
  return page.evaluate(async (left) => { const s = (await import("/src/core/studio/StudioRuntime.ts")).default.getInstance(); for (const approvalId of left) await s.decideApproval({ approvalId, decision: "denied", decidedBy: "presence check tidying up" }); }, left);
};
const studioState = (page, slug) => page.evaluate(async (slug) => (await import("/src/core/studio/StudioRuntime.ts")).default.getInstance().approvals(slug), slug);
const studioMay = (page, slug, action) => page.evaluate(async ([slug, action]) => { const a = (await import("/src/core/studio/StudioApprovals.ts")).default.getInstance(); const p = (await import("/src/core/studio/StudioLibrary.ts")).default.getInstance().get(slug)?.id ?? slug; return Boolean(a.authorizationFor(p, action) ?? a.authorizationFor(slug, action)); }, [slug, action]);

const desktop = { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 };

/* ------------------------------ scenarios ----------------------------- */
const scenarios = {
  async desk() {
    const page = await open("desk", desktop, seed());
    const said = await voice(page);
    await sleep(1500);
    await shot(page, "A-return-desktop");
    check("A", "she recognises the return and what is open", said && /stars react/.test(said), said);
    check("B", "the greeting uses what really finished", /Compare spring and ease-out/.test(said ?? "") && /Ease-out lands sooner/.test(said ?? ""));
    const order = await page.evaluate(async () => (await import("/src/core/presence/PresenceCore.ts")).default.getInstance().get().priorities.map((s) => ({ c: s.conversationId ?? s.key, s: s.score, why: s.reasons, tier: s.tier })));
    const pos = (id) => order.findIndex((o) => o.c === id);
    check("C", "work you put in outranks the newest passing chat", pos("c-cosmos") >= 0 && pos("c-cosmos") < pos("c-bird"), order.map((o) => `${o.c} ${o.s} (${o.why.join(", ")})`).join(" | "));
    check("C", "a finished chat is not listed as unfinished", pos("c-pasta") === -1);
    check("H", "her body shows she is offering something", (await activity(page)) === "OFFERING");
    const writes = await page.evaluate(() => JSON.parse(localStorage["lelu.multichat.workspace.v1"]).conversations.filter((c) => c.id.startsWith("c-")).reduce((n, c) => n + c.messages.length, 0));
    check("M", "nothing was written into any of your conversations", writes === 12, `${writes} messages`);

    // Take her up on the unfinished chat.
    await arrange(page, "auto", ["browser"]);
    await sleep(1800);
    const floating = await voice(page, 5000);
    check("F", "with a window in front she speaks over the workspace, not behind it", (await page.locator("[data-lelu-voice]").count()) === 1 && (await page.locator("[data-lelu-voice]").getAttribute("data-lelu-voice")) === "floating", floating ? "" : "nothing shown");
    await shot(page, "F-1-before-arrangement");
    const before = await windows(page);
    await watchWindow(page, "chat:c-cosmos");
    await page.evaluate(async () => { const core = (await import("/src/core/presence/PresenceCore.ts")).default.getInstance(); return core.accept(core.get().priorities.find((s) => s.conversationId === "c-cosmos").key); });
    await sleep(2500);
    const after = await windows(page);
    check("F", "the chat came forward and the browser stayed open", after.some((w) => w.id === "chat:c-cosmos") && after.some((w) => w.id === "browser"), JSON.stringify(after));
    check("F", "the browser gave way instead of being covered", before[0] && after.find((w) => w.id === "browser") && JSON.stringify(before[0]) !== JSON.stringify(after.find((w) => w.id === "browser")));
    check("M", "what is on screen is no longer announced", !(await page.locator("[data-lelu-voice]").allInnerTexts()).join().includes("stars react"));
    await shot(page, "F-2-arranged");
    await page.locator('[data-lelu-window="chat:c-cosmos"] [data-lelu-arranged] button').click({ timeout: 6000 }).catch(() => {});
    await sleep(1200);
    const back = await windows(page);
    check("F", "one tap puts the room back", ids(back) === ids(before) && back[0]?.w === before[0]?.w, `${JSON.stringify(before)} → ${JSON.stringify(back)}`);
    await shot(page, "F-3-put-back");

    // Arrival, held part-way so a slow software renderer cannot hide it.
    await page.evaluate(() => {
      window.__hold = null;
      const step = () => { const e = document.querySelector('[data-lelu-module-window="chat:c-bird"]'); const a = e?.getAnimations().find((x) => x.effect.getTiming().duration === 340); if (a) { a.pause(); a.currentTime = 70; const s = getComputedStyle(e); window.__hold = { o: Number(s.opacity), m: s.transform, input: s.pointerEvents }; window.__resume = () => a.play(); } else requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
    await arrange(page, "split", ["chat:c-bird", "browser"]);
    await page.waitForFunction(() => window.__hold, null, { timeout: 8000 }).catch(() => {});
    await sleep(600);
    await shot(page, "E-window-arriving");
    const hold = await page.evaluate(() => { window.__resume?.(); return window.__hold; });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-lelu-module-window="chat:c-bird"]')).opacity === "1", null, { timeout: 8000 }).catch(() => {});
    await sleep(400);
    const settled = await page.evaluate(() => { const s = getComputedStyle(document.querySelector('[data-lelu-module-window="chat:c-bird"]')); return { o: Number(s.opacity), m: s.transform }; });
    check("E", "the window fades, rises and grows in together; it does not pop", hold && hold.o > 0.05 && hold.o < 0.95 && hold.m !== "none" && settled.o === 1 && settled.m === "none", `at 70 ms opacity ${hold?.o?.toFixed(2)}, ${hold?.m}; settled ${settled.o}, ${settled.m}`);
    check("E", "it takes input while arriving", hold?.input !== "none");
    const cover = await page.evaluate(() => { const b = document.querySelector('[data-testid="lelu-companion"]').getBoundingClientRect(); return [...document.querySelectorAll("[data-lelu-window] .lcu-msg, [data-lelu-window] [data-role]")].filter((m) => { const r = m.getBoundingClientRect(); return r.width && b.left < r.right && b.right > r.left + 0 && b.top < r.bottom && b.bottom > r.top; }).length; });
    check("F", "she stands clear of what you are reading", cover === 0, `${cover} messages covered`);

    // The same facts after a reload are not repeated.
    await page.reload(); await page.locator(READY).first().waitFor(); await sleep(6000);
    check("M", "a reload does not greet again", (await page.locator("[data-lelu-voice]").count()) === 0);
    await page.locator('[data-lelu-module-window="browser"]').waitFor({ timeout: 15000 }).catch(() => {});
    const again = ids(await windows(page));
    check("K", "both open windows came back after the restart", again === "browser chat:c-bird", again);
    await shot(page, "K-restart-desktop");
  },

  async talk() {
    const page = await open("talk", desktop, seed({ few: true, noWork: true }));
    await sleep(2500);
    await arrange(page, "split", ["chat:c-pasta", "browser"]);
    await composer(page, "c-pasta").waitFor();
    await sleep(1000);
    await page.evaluate(async () => {
      const core = (await import("/src/core/presence/PresenceCore.ts")).default.getInstance();
      const log = (window.__status = []);
      const seen = (window.__phases = []);
      new MutationObserver(() => { const t = document.querySelector('[data-lelu-window="chat:c-pasta"] .lpv-phase')?.innerText.trim(); if (t && seen.at(-1) !== t) seen.push(t); }).observe(document.body, { childList: true, subtree: true, characterData: true });
      core.subscribe((c) => { if (log.at(-1)?.split("/")[0] !== c.status) log.push(`${c.status}/${c.activity}`); });
    });
    await composer(page, "c-pasta").fill("Let's get back to how the stars react in the cosmos");
    await sleep(200);
    check("H", "while you type she is listening", (await activity(page)) === "LISTENING", await activity(page));
    asked.length = 0;
    await composer(page, "c-pasta").press("Enter");
    await page.locator('[data-lelu-module-window="chat:c-cosmos"]').waitFor({ timeout: 8000 }).catch(() => {});
    await sleep(900);
    const list = await windows(page);
    check("ONE", "windows: the conversation you named is beside this one", list.some((w) => w.id === "chat:c-cosmos") && list.some((w) => w.id === "chat:c-pasta"), JSON.stringify(list));
    await shot(page, "ONE-context-change");
    // The user's own words elsewhere while she answers.
    await composer(page, "c-cosmos").fill("Maybe they could lean toward the window");
    const hidden = await page.evaluate(async () => {
      const bus = (await import("/src/core/cognition/UIActionBus.ts")).default.getInstance();
      const store = (await import("/src/core/multichat/MultiChatStore.ts")).default.getInstance();
      const words = () => store.get("c-pasta").messages.at(-1);
      const until = performance.now() + 15000;
      while (performance.now() < until && !(words().role === "assistant" && /^The/.test(words().text))) await new Promise((r) => setTimeout(r, 40));
      bus.dispatch({ type: "minimize_module", target: "chat:c-pasta", reason: "test", initiatedBy: "user" });
      await new Promise((r) => setTimeout(r, 500));
      const n1 = words().text.length; await new Promise((r) => setTimeout(r, 1500));
      const e = document.querySelector('[data-lelu-module-window="chat:c-pasta"]');
      return { n1, n2: words().text.length, off: !e || getComputedStyle(e).display === "none" };
    });
    const request = asked.find((a) => /THIS MOMENT/.test(a.text ?? ""));
    check("ONE", "words: the reply was given that conversation's last messages", /asked to go back to the conversation/.test(request?.text ?? "") && /How should the stars react/.test(request?.text ?? ""));
    check("D", "the reply keeps arriving while its window is hidden", hidden.off && hidden.n2 > hidden.n1, `${hidden.n1} → ${hidden.n2} characters`);
    await shot(page, "D-reply-continues-hidden");
    await arrange(page, "split", ["chat:c-pasta", "chat:c-cosmos"]);
    await sleep(800);
    check("I", "the draft typed in the other chat is untouched", (await composer(page, "c-cosmos").inputValue()) === "Maybe they could lean toward the window");
    await page.waitForFunction(async () => !(await import("/src/core/presence/PresenceCore.ts")).default.getInstance().get().turns["c-pasta"], null, { timeout: 30000 }).catch(() => {});
    const thread = await page.evaluate(async () => (await import("/src/core/multichat/MultiChatStore.ts")).default.getInstance().get("c-pasta").messages.map((m) => `${m.role}:${m.text.length}`));
    check("I", "one question, one whole reply, no restart", thread.length === 4 && asked.filter((a) => /get back to how the stars/.test(a.text ?? "") && /THIS MOMENT/.test(a.text ?? "")).length <= 2, thread.join(" "));
    await sleep(5500);
    const status = await page.evaluate(() => window.__status);
    const phases = await page.evaluate(() => window.__phases);
    check("H", "the chat said it was waiting on a model, not thinking", phases.includes("Waiting on a model"), phases.join(" → "));
    check("H", "her body thought, waited, then answered, in that order", /THINKING.*WAITING.*SPEAKING.*COMPLETED/.test(status.join(" ")));
    check("H", "after answering she is not still thinking", !["THINKING", "WAITING", "SPEAKING", "WORKING"].includes(await activity(page)), status.join(" → "));
    await shot(page, "I-conversation-kept");
    await page.reload(); await page.locator("[data-lelu-window]").first().waitFor({ timeout: 30000 }).catch(() => {}); await sleep(4500);
    const w = ids(await windows(page));
    check("K", "after a restart both chats are open again", w.includes("chat:c-cosmos") && w.includes("chat:c-pasta"), w);
    check("K", "and the unsent words are still there", (await composer(page, "c-cosmos").inputValue().catch(() => null)) === "Maybe they could lean toward the window");
    await shot(page, "K-restart-chats");
  },

  async attention() {
    const page = await open("attention", desktop, seed({ few: true, noWork: true, objective: true, awayH: 0.02 }));
    await sleep(1500);
    await arrange(page, "focus", ["chat:c-pasta"]);
    await composer(page, "c-pasta").waitFor();
    await composer(page, "c-pasta").pressSequentially("Is basil better", { delay: 60 });
    check("G", "she does not interrupt while you type", (await page.locator("[data-lelu-voice]").count()) === 0);
    const said = await voice(page, 9000);
    await sleep(700);
    check("G", "important: at the pause she asks for the decision only you can make", /Publish the workspace notes/.test(said ?? ""), said);
    check("G", "in the chat you are in, with a yes and a no", (await page.locator('[data-lelu-voice="chat"] button').allInnerTexts()).join("/") === "Yes, go on/No");
    await shot(page, "G-important-decision");
    // Background: her own study finishing makes no sound.
    await page.evaluate(async () => {
      (await import("/src/core/proactive/BriefingStore.ts")).default.getInstance().create({ title: "Finished: Self-study: attention heads", summary: "Read two notes.", category: "work-completed", priority: "P2" });
      (await import("/src/core/notifications/NotificationProvider.ts")).default.getInstance().notify({ title: "Project update: General", body: "was updated", type: "proactive" });
    });
    await sleep(1200);
    const toasts = await page.locator("[data-lelu-notifications]").innerText().catch(() => "");
    check("G", "background: her own study and bookkeeping do not pop up", !/Self-study|Project update/.test(toasts), toasts || "no toast");
    check("G", "but they are recorded where they belong", await page.evaluate(() => /Project update: General/.test(JSON.stringify(localStorage)) && /Self-study: attention/.test(localStorage["lelu.lelu.briefings.v1"] ?? "")));
    await page.locator('[data-lelu-voice] button:has-text("Yes")').click();
    await sleep(1200);
    check("G", "your yes reaches the waiting work and she stops asking", (await page.locator("[data-lelu-voice]").count()) === 0 && (await page.evaluate(() => JSON.parse(localStorage["lelu.persistence.lelu.agent.objectives.v1"]).find((o) => o.id === "o1").approval.granted)));
    check("I", "the half-typed message is still there", (await composer(page, "c-pasta").inputValue()) === "Is basil better");
    await shot(page, "G-after-decision");
  },

  /** Agents, projects and government, changed through their own stores, and what that does to her. */
  async whole() {
    const page = await open("whole", desktop, seed({ few: true, noWork: true }), { fullBody: true });
    await sleep(5000);
    const base = await moment(page);
    // She may already have started a study of her own; then she is curious about that, by name.
    check("W", "nothing has moved her but the return, or work she really started", base.feeling?.because === "You came back." || /started on “.+”/.test(base.feeling?.because ?? ""), JSON.stringify(base.feeling));
    await engage(page);
    await life(page, "begin");
    await sleep(2500);
    let c = await moment(page);
    check("W", "she knows which agents work, for whom, and what is stuck", c.working.length === 2 && c.working.every((a) => a.executive) && c.stuck.join() === "Cosmos navigation", `${c.line} | ${c.working.map((a) => `${a.agent} for ${a.executive}`).join(", ")}`);
    await home(page);
    check("W", "her status names who she is following", /Following 2 agents/.test(await page.locator(".lch-lelu-name, .lch-now-title").allInnerTexts().then((t) => t.join(" "))), c.status);
    await shot(page, "W1-agents-and-project");
    await cosmos(page);
    await life(page, "fail");
    await sleep(700);
    const gesture = seen(page, "shrug");
    await life(page, "fail");
    for (let i = 0; i < 10 && (c = await moment(page)).feeling?.name !== "frustration"; i++) await sleep(300);
    const played = await gesture;
    check("W", "failure twice in a row frustrates her, with the reason", c.feeling?.name === "frustration" && /2 times in a row/.test(c.feeling.because), c.feeling?.because);
    check("W", "her body made that gesture", c.reaction?.gesture === "shrug" && played, `${c.reaction?.gesture}, drawn: ${played}, body: ${await page.locator('[data-testid="lelu-companion-character"]').getAttribute("data-renderer", { timeout: 2000 }).catch(() => "none")}`);
    const low = c.mood.valence;
    await shot(page, "W2-frustration");
    await sleep(1500);
    await life(page, "succeed");
    await sleep(1500);
    c = await moment(page);
    check("W", "the same agent succeeding after that is relief", c.feeling?.name === "relief" && /after 2 failed tries/.test(c.feeling.because), c.feeling?.because);
    check("W", "how she carries herself lifts with it", c.mood.valence > low + 0.3, `${low.toFixed(2)} → ${c.mood.valence.toFixed(2)}`);
    await home(page);
    check("W", "the person can read what she feels and why", /Relieved\. .+after 2 failed tries/.test(await page.locator("[data-lelu-felt]").innerText().catch(() => "")));
    await shot(page, "W3-relief");
    await life(page, "govern");
    await sleep(1500);
    c = await moment(page);
    check("W", "the owner approving her proposal is trust", c.reaction?.feeling === "trust", JSON.stringify(c.reaction));
    await shot(page, "W4-government");
    // What she built survives a reload; nothing is felt twice.
    const before = await heart(page);
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator(READY).first().waitFor({ timeout: 60000 });
    await sleep(5000);
    const after = await heart(page);
    const agent = Object.keys(before.bonds).find((k) => k.startsWith("agent:"));
    check("W", "what she learned about the agent survives a reload", after.bonds[agent]?.n === before.bonds[agent].n && before.bonds[agent].n === 3, JSON.stringify(after.bonds[agent]));
    check("W", "she keeps ids and numbers, no words", !/route planner|Cosmos navigation|provider/.test(JSON.stringify(after)));
    // The reply knows. A reload ends the agents' runs, so work begins again.
    await page.evaluate(async () => { const a = (await import("/src/core/agents/AgentStore.ts")).default.getInstance(); a.recordTask(a.list().find((x) => x.templateId === "researcher").id, { label: "Compare camera easing references", status: "running", delegatedBy: "architect" }); });
    await arrange(page, "focus", ["chat:c-pasta"]);
    await sleep(1200);
    await shot(page, "W5-looking-at-the-chat");
    const n = asked.length;
    await composer(page, "c-pasta").fill("How are you feeling, and what are your agents doing?");
    await composer(page, "c-pasta").press("Enter");
    for (let i = 0; i < 120 && !asked.slice(n).some((a) => /Your state from what really happened/.test(a.text ?? "")); i++) await sleep(500);
    const told = asked.slice(n).map((a) => a.text ?? "").find((t) => /Your state from what really happened/.test(t)) ?? "";
    check("W", "the reply is given her state and its cause", /Your state from what really happened: [a-z]/.test(told), /Your state from what really happened: [^\\]{0,120}/.exec(told)?.[0]);
    check("W", "the reply is given the agents, the stuck project and the government", /Agents at work now: \d/.test(told) && /Cosmos navigation/.test(told) && /YOUR GOVERNMENT/.test(told));
    await sleep(5000);
    await shot(page, "W6-reply");
  },

  async wholephone() {
    await Promise.all([["android-standard", "Pixel 7"], ["android-narrow", "Galaxy S9+"], ["iphone", "iPhone 15"]].map(async ([slug, name]) => {
      const page = await open(`whole-${slug}`, devices[name], seed({ few: true, noWork: true }));
      await sleep(6000);
      await engage(page);
      await home(page);
      await life(page, "begin"); await life(page, "fail"); await life(page, "fail"); await sleep(1000); await life(page, "succeed");
      await page.locator("[data-lelu-felt]").first().waitFor({ timeout: 8000 }).catch(() => {});
      await sleep(1200);
      const c = await moment(page);
      check("WP", `${name}: relief after failure, and nothing overflows`, c.feeling?.name === "relief" && (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), `${devices[name].viewport.width}×${devices[name].viewport.height} ${c.status}`);
      check("WP", `${name}: every line on her card is whole`, await page.evaluate(() => { const card = document.querySelector("[data-lelu-felt]")?.parentElement; if (!card) return false; const p = card.getBoundingClientRect(); return [...card.children].filter((x) => getComputedStyle(x).display !== "none").every((x) => { const r = x.getBoundingClientRect(); return r.height >= parseFloat(getComputedStyle(x).fontSize) && r.bottom <= p.bottom + 1 && (getComputedStyle(x).webkitLineClamp !== "none" || x.scrollHeight <= x.clientHeight + 3) && x.scrollWidth <= x.clientWidth + 1; }); }));
      await shot(page, `W-${slug}`);
      await page.context().close();
    }));
  },

  async phone() {
    for (const [slug, name] of [["android-standard", "Pixel 7"], ["android-narrow", "Galaxy S9+"], ["iphone", "iPhone 15"]]) {
      const page = await open(slug, devices[name], seed({ few: true }));
      const said = await voice(page);
      await sleep(1200);
      check("J", `${name}: she speaks and nothing overflows`, said && (await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), `${devices[name].viewport.width}×${devices[name].viewport.height}`);
      const small = await page.evaluate(() => [...document.querySelectorAll("[data-lelu-voice] button")].filter((b) => b.getBoundingClientRect().height < 43.5).length);
      check("J", `${name}: buttons are thumb size`, small === 0);
      await shot(page, `J-${slug}-1-return`);
      await page.locator("[data-lelu-voice] .lpv-go").tap();
      await sleep(1800);
      const list = await windows(page);
      check("J", `${name}: accepting fills the screen with one window`, list.length === 1 && list[0].w === devices[name].viewport.width, JSON.stringify(list));
      const seen = await page.evaluate(() => { const t = document.querySelector("[data-lelu-universe-thread]").getBoundingClientRect(); const m = [...document.querySelectorAll("[data-lelu-universe-thread] .lcu-msg")].at(-1).getBoundingClientRect(); return m.bottom <= t.bottom + 2 && m.top >= t.top - 2; });
      check("J", `${name}: the latest message is in view`, seen);
      await shot(page, `J-${slug}-2-opened`);
      await page.context().close();
    }
  },

  /** She asks with her real tool, the server holds it, a person decides in the window she opens. */
  async studio() {
    const page = await open("studio", desktop, seed({ few: true, noWork: true }));
    await sleep(3000);
    await engage(page);
    await studioTidy(page);
    const slug = await studioProject(page);
    await studioAsk(page, slug, "secret-management", "Rotate the preview key, because the old one was shared.");
    let said = await voice(page, 15000);
    // The greeting she was asked to put away may still be fading out.
    for (let i = 0; i < 20 && !/secret/i.test(said ?? ""); i++) { await sleep(500); said = await voice(page, 1000); }
    await sleep(700);
    check("S", "she brings the request to you", /secret/i.test(said ?? ""), said);
    await shot(page, "S1-she-asks");
    await page.locator("[data-lelu-voice] .lpv-go").click();
    const card = page.locator("[data-studio-waiting] [data-studio-approval]");
    await card.first().waitFor({ timeout: 15000 }).catch(() => {});
    await sleep(1000);
    check("S", "the window that decides opens, with the request first", (await card.count()) === 1 && /Rotate the preview key/.test(await card.first().innerText()));
    await shot(page, "S2-studio-window");
    await card.getByRole("button", { name: "Approve" }).click();
    await card.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
    const yes = await studioState(page, slug);
    check("S", "your yes reaches the server, for that action only", yes.at(-1)?.status === "approved" && yes.at(-1)?.action === "secret-management" && !(await studioMay(page, slug, "production-deploy")) && (await studioMay(page, slug, "secret-management")), JSON.stringify(yes.map((a) => [a.action, a.status])));
    await studioAsk(page, slug, "paid-service", "Turn on the paid search service for this project.");
    await card.first().waitFor({ timeout: 20000 }).catch(() => {});
    await card.getByRole("button", { name: "Deny" }).click();
    await card.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
    const no = await studioState(page, slug);
    check("S", "your no is kept as a no", no.at(-1)?.status === "denied" && !(await studioMay(page, slug, "paid-service")), JSON.stringify(no.map((a) => [a.action, a.status])));
    await sleep(800);
    check("S", "she stops asking once it is settled", !/secret|paid/i.test((await page.locator("[data-lelu-voice]").allInnerTexts()).join()));
    await shot(page, "S3-settled");
  },

  async studiophone() {
    for (const [slug, name] of [["android-standard", "Pixel 7"], ["android-narrow", "Galaxy S9+"], ["iphone", "iPhone 15"]]) {
      const page = await open(`studio-${slug}`, devices[name], seed({ few: true, noWork: true }));
      await sleep(3000);
      await engage(page);
      const project = await studioProject(page);
      await studioAsk(page, project, "auth-security", "Require a second step at sign-in for this project.");
      // Her greeting may still be up; wait for the request itself.
      await page.locator("[data-lelu-voice]", { hasText: "authentication or security" }).waitFor({ timeout: 20000 });
      await page.locator("[data-lelu-voice] .lpv-go").tap();
      const card = page.locator("[data-studio-waiting] [data-studio-approval]").first();
      await card.waitFor({ timeout: 15000 }).catch(() => {});
      await sleep(1200);
      const fit = await card.evaluate((e) => ({ small: [...e.querySelectorAll("button")].filter((b) => b.getBoundingClientRect().height < 43.5).length, seen: [...e.querySelectorAll("button")].every((b) => { const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.right <= innerWidth && r.bottom <= innerHeight && (top === b || b.contains(top)); }), wide: document.documentElement.scrollWidth > innerWidth })).catch(() => null);
      check("SP", `${name}: both buttons are visible, thumb size and not covered`, fit && !fit.small && fit.seen && !fit.wide, JSON.stringify(fit));
      await shot(page, `S-${slug}`);
      await card.getByRole("button", { name: "Approve" }).tap();
      await card.waitFor({ state: "detached", timeout: 10000 }).catch(() => {});
      check("SP", `${name}: a tap decides it`, (await studioState(page, project)).at(-1)?.status === "approved");
      await page.context().close();
    }
  },

  /** Two Browser windows are two sessions, and both come back. */
  async browsers() {
    const page = await open("browsers", desktop, seed({ few: true, noWork: true }));
    await sleep(3000);
    await engage(page);
    await arrange(page, "focus", ["browser"]);
    await page.locator('[data-lelu-module-window="browser"] [aria-label="New Browser window"]').click({ timeout: 15000 });
    await sleep(2000);
    const two = (await windows(page)).filter((w) => w.id.startsWith("browser"));
    check("B", "a second Browser opens beside the first", two.length === 2 && /Browser 2/i.test(await page.locator("body").innerText()), ids(two));
    const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => /browser/i.test(k)));
    await shot(page, "B1-two-browsers");
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.locator("[data-lelu-module-window]").first().waitFor({ timeout: 30000 }).catch(() => {});
    await sleep(4000);
    const back = (await windows(page)).filter((w) => w.id.startsWith("browser"));
    check("B", "both come back after a reload", ids(back) === ids(two), `${ids(two)} → ${ids(back)} (${keys.join(", ")})`);
    await shot(page, "B2-after-reload");
  },

  /** A reload in the middle of an answer is admitted, and one tap asks again without a copy. */
  async stopped() {
    for (const [slug, device] of [["desktop", desktop], ["android-narrow", devices["Galaxy S9+"]]]) {
      const page = await open(`stopped-${slug}`, device, seed({ few: true, noWork: true }));
      await sleep(3000);
      await arrange(page, "focus", ["chat:c-pasta"]);
      await composer(page, "c-pasta").fill("Which chilli should I use?");
      await composer(page, "c-pasta").press("Enter");
      await page.waitForFunction(() => /Which chilli/.test(JSON.stringify(localStorage)), null, { timeout: 10000 });
      await sleep(600);
      await page.reload({ waitUntil: "domcontentloaded" });
      const notice = page.locator('[data-lelu-window="chat:c-pasta"] [data-lelu-interrupted]');
      await notice.waitFor({ timeout: 20000 }).catch(() => {});
      await sleep(1000);
      check("T", `${slug}: she says the turn stopped, and offers it again`, /stopped before it answered/.test(await notice.innerText().catch(() => "")));
      const box = await composer(page, "c-pasta").evaluate((e) => ({ w: Math.round(e.getBoundingClientRect().width), of: Math.round(e.closest("form").getBoundingClientRect().width), out: Math.round(e.closest("form").querySelector("[data-lelu-interrupted]").getBoundingClientRect().right - e.closest("form").getBoundingClientRect().right) }));
      check("T", `${slug}: the typing box keeps its room`, box.w > box.of * 0.35 && box.out <= 0, JSON.stringify(box));
      await shot(page, `T1-${slug}-stopped`);
      await notice.getByRole("button", { name: "Try again" }).click({ timeout: 5000 }).catch(() => {});
      const thread = () => page.evaluate(async () => (await import("/src/core/multichat/MultiChatStore.ts")).default.getInstance().get("c-pasta").messages.map((m) => `${m.role}:${m.text.slice(0, 14)}`));
      for (let i = 0; i < 60 && !/assistant:The stars/.test((await thread()).at(-1)); i++) await sleep(500);
      const after = await thread();
      check("T", `${slug}: the answer comes, and the question is there once`, after.filter((m) => /Which chilli/.test(m)).length === 1 && /assistant:The stars/.test(after.at(-1)), after.join(" | "));
      check("T", `${slug}: the notice is gone`, (await notice.count()) === 0);
      await shot(page, `T2-${slug}-answered`);
      await page.context().close();
    }
  },

  async perf() {
    const page = await open("perf", { ...desktop, deviceScaleFactor: 1 }, seed({ few: true, noWork: true }));
    await sleep(4000);
    await arrange(page, "split", ["chat:c-pasta", "chat:c-cosmos"]);
    await sleep(1500);
    const m = await page.evaluate(async () => {
      const bus = (await import("/src/core/cognition/UIActionBus.ts")).default.getInstance();
      const core = (await import("/src/core/presence/PresenceCore.ts")).default.getInstance();
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      const frames = async (ms) => { const t = []; let last = performance.now(); const end = last + ms; while (last < end) { await new Promise(requestAnimationFrame); const n = performance.now(); t.push(n - last); last = n; } t.sort((a, b) => a - b); return { n: t.length, p50: t[t.length >> 1], p95: t[Math.floor(t.length * 0.95)] }; };
      const idle = await frames(1500);
      const moving = [];
      for (const mode of ["focus", "split", "stack", "split"]) { bus.dispatch({ type: "arrange_workspace", target: mode, modules: ["chat:c-pasta", "chat:c-cosmos"], reason: "perf", initiatedBy: "user" }); moving.push(await frames(450)); }
      // What one decision costs, with every source re-read.
      const t0 = performance.now(); for (let i = 0; i < 200; i++) core.describeFor("c-pasta"); const decide = (performance.now() - t0) / 200;
      let published = 0; const off = core.subscribe(() => published++); await wait(4000); off();
      return { idle, moving, decide, published };
    });
    const box = composer(page, "c-pasta");
    await box.click();
    const lat = await page.evaluate(async () => {
      const el = document.activeElement; const out = [];
      const set = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      for (let i = 0; i < 20; i++) { const t = performance.now(); set.call(el, el.value + "a"); el.dispatchEvent(new InputEvent("input", { bubbles: true })); out.push(performance.now() - t); await new Promise((r) => setTimeout(r, 60)); }
      return out.sort((a, b) => a - b);
    });
    const cdp = await page.context().newCDPSession(page);
    const heap = async () => { await cdp.send("HeapProfiler.collectGarbage"); return (await cdp.send("Runtime.getHeapUsage")).usedSize / 1048576; };
    const h0 = await heap();
    await page.evaluate(async () => { const bus = (await import("/src/core/cognition/UIActionBus.ts")).default.getInstance(); for (let i = 0; i < 20; i++) { bus.dispatch({ type: "minimize_module", target: "chat:c-cosmos", reason: "perf", initiatedBy: "user" }); await new Promise((r) => setTimeout(r, 120)); bus.dispatch({ type: "arrange_workspace", target: "split", modules: ["chat:c-pasta", "chat:c-cosmos"], reason: "perf", initiatedBy: "user" }); await new Promise((r) => setTimeout(r, 120)); } });
    await sleep(1500);
    const h1 = await heap();
    const left = await page.locator("[data-lelu-window-leaving]").count();
    const worst = Math.max(...m.moving.map((f) => f.p50));
    writeFileSync(`${OUT}/perf.json`, JSON.stringify({ ...m, typing: lat, heapMb: [h0, h1] }, null, 1));
    check("L", "one decision costs under 2 ms", m.decide < 2, `${m.decide.toFixed(2)} ms`);
    // The tail is this machine: the version before this work has the same one.
    check("L", "a typical keystroke is handled within a frame", lat[10] < 16.7, `p50 ${lat[10].toFixed(1)} ms, p95 ${lat[18].toFixed(1)} ms`);
    check("L", "moving windows does not slow frames much beyond idle", worst <= m.idle.p50 * 1.6 + 4, `idle p50 ${m.idle.p50.toFixed(0)} ms, moving p50 up to ${worst.toFixed(0)} ms (software rendering)`);
    check("L", "nothing is published while nothing changes", m.published <= 2, `${m.published} in 4 s`);
    check("L", "20 open/close rounds leave no residue", h1 - h0 < 12 && left === 0, `${h0.toFixed(0)} → ${h1.toFixed(0)} MB, ${left} leftover layers`);

    const calm = await open("calm", desktop, seed(), { reducedMotion: "reduce" });
    await voice(calm);
    await watchWindow(calm, "chat:c-cosmos");
    await arrange(calm, "focus", ["chat:c-cosmos"]);
    await sleep(1200);
    const f = await calm.evaluate(() => window.__frames);
    check("L", "reduced motion: nothing slides or scales", f.length > 0 && f.every((x) => x.m === "none"), `${f.length} frames`);
  },
};

const run = Object.entries(scenarios).filter(([k]) => !ONLY || ONLY.includes(k));
const guard = async ([name, fn]) => { try { await fn(); } catch (e) { check(name, "ran to the end", false, e.message.split("\n")[0]); } };
// Timing is measured alone, and the Studio checks share one server's requests; the rest share the machine.
const alone = ["studio", "studiophone", "perf"];
await Promise.all(run.filter(([k]) => !alone.includes(k)).map(guard));
for (const s of run.filter(([k]) => alone.includes(k))) await guard(s);
const other = asked.filter((a) => /anthropic/.test(a.url));
check("SAFE", "no request went to Anthropic", other.length === 0);
check("SAFE", "no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
const failed = results.filter((r) => !r.ok).length;
writeFileSync(`${OUT}/report.json`, JSON.stringify({ at: new Date().toISOString(), phones: "emulated profiles", model: "local stand-in", passed: results.length - failed, failed, results }, null, 1));
console.log(`\n${results.length - failed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
