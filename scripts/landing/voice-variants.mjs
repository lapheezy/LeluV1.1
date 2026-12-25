/**
 * Voice → thread styles, layouts and themes, through the page's REAL voice pipeline (emulated iPhone 390×844).
 * Chromium's fake microphone plays a recorded test speaker (VoxCPM2 conditioned on the public Piper "amy"
 * sample: synthetic, not a person, not LÉLU). The page's own mic button is tapped once; then the script only
 * watches: what she heard, what changed on screen, and every /api/voice/tts reply (bytes + the provider the
 * server reports). Not a physical phone; playback is proven by audio bytes and media events, not by an ear.
 *   MIC=<wav> OUT=<dir> LABEL=<name> node scripts/landing/voice-variants.mjs
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
const MIC = path.resolve(process.env.MIC);
const OUT = path.resolve(process.env.OUT ?? "docs/missions/wp21_4/voice/run");
const LABEL = process.env.LABEL ?? "run";
const timeline = JSON.parse(fs.readFileSync(`${MIC}.json`, "utf8"));
fs.mkdirSync(path.join(OUT, "audio"), { recursive: true });
const b = await chromium.launch({ executablePath: "/opt/pw-browsers/chromium", args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${MIC}%noloop`, "--autoplay-policy=no-user-gesture-required"] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["microphone"] });
const p = await ctx.newPage();
const t0 = { v: 0 };
const now = () => +((Date.now() - t0.v) / 1000).toFixed(1);
const events = [];
const log = (type, data) => { const e = { t: t0.v ? now() : null, type, ...data }; events.push(e); console.log(JSON.stringify(e)); };
p.on("pageerror", (e) => log("pageerror", { error: String(e).slice(0, 200) }));
let n = 0;
// Her replies stream; to keep the audio as evidence each one is fetched whole here and then handed to the
// page (so in this run playback starts when the clip is complete, not at its first chunk).
await p.route(/\/api\/voice\/tts/, async (route) => {
  const started = Date.now();
  let res, body;
  try { res = await route.fetch({ timeout: 300000 }); body = await res.body(); } // CPU synthesis takes ~30-60 s
  catch (e) { log("tts-capture-failed", { error: String(e).slice(0, 160) }); return route.continue().catch(() => {}); }
  const h = res.headers();
  let file = null;
  if (body.length > 0) { n += 1; file = `audio/${LABEL}-reply-${n}.${(h["content-type"] ?? "").includes("mpeg") ? "mp3" : "wav"}`; fs.writeFileSync(path.join(OUT, file), body); }
  let said = null; try { said = JSON.parse(route.request().postData() ?? "{}").text ?? null; } catch {}
  log("tts", { status: res.status(), provider: h["x-lelu-voice-provider"] ?? null, voice: h["x-lelu-voice"] ?? null, engine: h["x-lelu-engine"] ?? null, wholeMs: Date.now() - started, bytes: body.length, contentType: h["content-type"], file, said: said?.slice(0, 200) });
  await route.fulfill({ response: res, body });
});
p.on("response", async (r) => {
  const u = r.url();
  if (!/\/api\/voice\/(stt|transcri)/.test(u)) return;
  {
    let text = null; try { const j = await r.json(); text = j.text ?? j.transcript ?? null; } catch {}
    log("stt", { status: r.status(), text });
  }
});
await p.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded", timeout: 180000 });
for (let i = 0; i < 120; i++) { if (await p.locator("[data-lelu-signin-gate]").count()) await p.evaluate(() => { const b = [...document.querySelectorAll("[data-lelu-signin-gate] button")]; (b.find((e) => /continue/i.test(e.textContent || "")) ?? b.at(-1))?.click(); }); if (await p.locator("[data-core-chat]").count()) break; await p.waitForTimeout(500); }
await p.waitForTimeout(2000);
const title = `Voice styles ${Date.now() % 1e5}`;
const cid = await p.evaluate(async (title) => {
  const MC = (await import("/src/core/multichat/MultiChatStore.ts")).default.getInstance();
  const T = await import("/src/core/thread/ThreadObjects.ts");
  const c = MC.create(title);
  MC.addMessage(c.id, { id: `m0-${Date.now()}`, role: "user", text: "Show me the V2 map and the neural network video.", timestamp: Date.now() - 60000, source: "local" });
  MC.addMessage(c.id, { id: `m1-${Date.now()}`, role: "assistant", text: "Here they are.", timestamp: Date.now() - 55000, source: "local" });
  T.summon({ conversationId: c.id, by: "lelu", kind: "neural-map", title: "V2 · Cognitive architecture", map: { aspect: "v2", view: "force-directed", dim: "2d", highlight: [], selected: null } });
  T.summon({ conversationId: c.id, by: "lelu", kind: "youtube", title: "But what is a neural network?", video: { id: "aircAruvnKk", title: "But what is a neural network?", channel: "3Blue1Brown" } });
  T.setVariant(c.id, "workspace");
  MC.switchActive(c.id);
  return c.id;
}, title);
await p.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
await p.waitForSelector(`button[aria-label="Open ${title}"]`, { state: "attached", timeout: 60000 });
await p.evaluate((t) => document.querySelector(`button[aria-label="Open ${t}"]`)?.dispatchEvent(new MouseEvent("click", { bubbles: true })), title);
await p.waitForTimeout(1500);
for (let i = 0; i < 20 && !(await p.locator("[data-thread-stage]").count()); i++) { await p.evaluate(() => document.querySelector('[data-lelu-universe-window] [data-lelu-stage="thread"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }))); await p.waitForTimeout(1200); }
await p.evaluate(async () => { const { setTheme } = await import("/src/core/worlds/cosmosTheme.ts"); setTheme("primary-cosmos"); });
await p.screenshot({ path: path.join(OUT, `${LABEL}-00-before.png`) });
const state = () => p.evaluate(async (cid) => {
  const T = await import("/src/core/thread/ThreadObjects.ts");
  const S = (await import("/src/core/interface/WorkspaceStewardStore.ts")).default.get();
  const MC = (await import("/src/core/multichat/MultiChatStore.ts")).default.getInstance();
  const ws = MC.restoreWorkspace(); const msgs = ws.activeId === cid ? ws.messages : [];
  return { variant: T.variantFor(cid), shownTab: document.querySelector('[data-variant-tab][data-on="true"]')?.getAttribute("data-variant-tab") ?? null, theme: document.documentElement.dataset.leluCosmosTheme ?? null, layout: S.mode, windows: [...document.querySelectorAll("[data-lelu-module-window]")].filter((e) => e.getBoundingClientRect().height > 0).length, last: msgs.slice(-2).map((m) => `${m.role}: ${m.text.slice(0, 140)}`) };
}, cid);
log("start", { cid, state: await state() });
// CONSENT="<the owner's words>": typed into the thread's composer first, exactly as the owner worded it,
// because her spend policy only accepts authorization from the composer or the voice input.
if (process.env.CONSENT) {
  const box = p.locator(`textarea[aria-label="Message ${title}"]`).first();
  await box.fill(process.env.CONSENT);
  await box.press("Enter");
  const consent = await p.waitForResponse((r) => r.url().includes("/api/spend/consent"), { timeout: 30000 }).then(async (r) => ({ status: r.status(), body: await r.json().catch(() => null) })).catch((e) => ({ error: String(e).slice(0, 120) }));
  log("consent", { typed: process.env.CONSENT, ...consent });
  await p.waitForTimeout(8000);
  log("after-consent", await state());
}
// The thread window's own microphone (VoiceMicButton, the same one the composer shows).
const toggle = p.locator(`.lelu-voice-mic[data-context="chat:${cid}"] button`).first();
await toggle.waitFor({ timeout: 30000 });
t0.v = Date.now();
await toggle.click();
log("mic-tapped", { note: "the only tap on the microphone" });
await p.waitForTimeout(1500);
log("mic-state", await p.evaluate((cid) => { const m = document.querySelector(`.lelu-voice-mic[data-context="chat:${cid}"]`); return { active: m?.getAttribute("data-active"), tone: m?.getAttribute("data-state"), status: document.querySelector('[data-testid="lelu-voice-status"]')?.textContent?.slice(0, 120) ?? null }; }, cid));
const clips = timeline.timeline.filter((x) => /^v\d/.test(x.item));
const shots = clips.map((c, i) => [Math.round(c.at + c.seconds + 38), `${LABEL}-${String(i + 1).padStart(2, "0")}-after-${c.item}`, c.item]);
let last = "";
const end = timeline.totalSeconds + 15;
while (now() < end) {
  await p.waitForTimeout(1000);
  const s = await state();
  const sig = JSON.stringify([s.variant, s.shownTab, s.theme, s.layout, s.windows, s.last]);
  if (sig !== last) { log("state", s); last = sig; }
  const due = shots.find(([at]) => now() >= at);
  if (due) { shots.splice(shots.indexOf(due), 1); await p.screenshot({ path: path.join(OUT, `${due[1]}.png`) }); log("shot", { file: `${due[1]}.png`, after: due[2] }); }
}
fs.writeFileSync(path.join(OUT, `${LABEL}-events.json`), JSON.stringify({ label: LABEL, cid, speaker: "VoxCPM2 + Piper 'amy' reference (synthetic test speaker)", said: clips.map((c) => ({ id: c.item, at: c.at })), events }, null, 1));
await b.close();
