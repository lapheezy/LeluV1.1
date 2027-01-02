#!/usr/bin/env node
/**
 * LÉLU — a live spoken conversation while she works in real browsers.
 *
 *   node scripts/verify-work-while-talking.cjs --clips <dir> --out <dir> [--phone] [--scenario scenario.json] [--label run]
 *
 * Real: the built app served by server.ts, its VoiceEngine (voice detection,
 * recorder, transcription, barge-in), local Whisper, VoxCPM2 in her voice, the
 * page's own player, the work desk, and Neko's Chromium on the live web.
 *
 * Not real, and said so in the evidence: the person. Clips of a synthetic
 * speaker (not LÉLU's voice) are played into the page's microphone stream. They
 * are played WHEN something is true on the page ("she is speaking", "a page is
 * being read"), because a fixed recording cannot interrupt anybody. No physical
 * microphone, loudspeaker or phone takes part.
 *
 * The script only watches, apart from one tap on the microphone button. Every
 * number in the result is measured from the page's own events.
 *
 * --phone is Playwright's iPhone 16e profile with the whole 390x844 screen: its
 * size, pixel density, touch and Safari user agent, drawn by Chromium. It is
 * not an iPhone and not WebKit.
 *
 * "First sound" is her first audible sound after the person stopped, which may
 * be "Let me think about that."; "answer" is the first sound of the answer itself.
 *
 * Scenario: [{ "id": "a1", "text": "…", "when": "free|speaking|reading|now", "shot": "name", "after": 2 }]
 */
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { chromium, devices } = require("playwright");

const argv = process.argv.slice(2);
const opt = (name, fallback = null) => (argv.includes(`--${name}`) ? argv[argv.indexOf(`--${name}`) + 1] : fallback);
const phone = argv.includes("--phone");
const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:4173/";
const label = opt("label", phone ? "phone" : "desktop");
const out = path.resolve(opt("out", "work-while-talking"));
const clips = path.resolve(opt("clips", "clips"));
const scenario = JSON.parse(fs.readFileSync(opt("scenario", path.join(clips, "scenario.json")), "utf8"));
const atLeast = Number(opt("min-seconds", "0"));
fs.mkdirSync(out, { recursive: true });

/* Runs in the page before the app: a microphone the clips are played into, and
   a record of every piece of sound the page plays. Nothing else is touched. */
function observe() {
  const acc = (window.__acc = { sound: [], said: [], moves: [] });
  // Every move of a view that follows by itself, and whether the person had the floor.
  const was = new Map();
  setInterval(() => {
    for (const view of window.__leluScroll ?? []) {
      const before = was.get(view.id);
      if (before && before.at === view.at && before.held === view.held && before.target === view.target) continue;
      was.set(view.id, view);
      if (acc.moves.length < 20000) acc.moves.push({ t: Date.now(), ...view, view: `${view.view.split(" ")[0]}#${view.id}` });
    }
  }, 50);
  let mic = null;
  const openMic = () => {
    if (mic) return mic;
    const ctx = new AudioContext({ sampleRate: 48000 });
    ctx.__speaker = true;
    const room = ctx.createMediaStreamDestination();
    // A quiet room, not digital silence.
    const noise = ctx.createBuffer(1, 48000 * 4, 48000);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * 0.0012;
    const loop = ctx.createBufferSource();
    loop.buffer = noise;
    loop.loop = true;
    loop.connect(room);
    loop.start();
    return (mic = { ctx, room });
  };
  navigator.mediaDevices.getUserMedia = async (wanted) => {
    if (!wanted?.audio) throw new DOMException("no camera in this check", "NotFoundError");
    const { ctx, room } = openMic();
    await ctx.resume();
    return room.stream.clone();
  };
  window.__speak = async (id, base64) => {
    const { ctx, room } = openMic();
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const source = ctx.createBufferSource();
    source.buffer = await ctx.decodeAudioData(bytes.buffer);
    source.connect(room);
    const entry = { id, from: Date.now(), to: Date.now() + source.buffer.duration * 1000 };
    acc.said.push(entry);
    await new Promise((done) => { source.onended = done; source.start(); });
    entry.to = Date.now();
    return entry;
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (when, ...rest) {
    if (!this.context.__speaker && this.buffer && this.buffer.duration > 0.01) {
      const due = Date.now() + Math.max(0, ((when || this.context.currentTime) - this.context.currentTime) * 1000);
      const piece = { from: due, to: due + this.buffer.duration * 1000, node: this };
      let peak = 0;
      const data = this.buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 7) peak = Math.max(peak, Math.abs(data[i]));
      piece.peak = +peak.toFixed(3);
      acc.sound.push(piece);
    }
    return start.call(this, when, ...rest);
  };
  const stop = AudioBufferSourceNode.prototype.stop;
  AudioBufferSourceNode.prototype.stop = function (...args) {
    const piece = acc.sound.find((item) => item.node === this);
    if (piece) { const now = Date.now(); piece.cut = now; piece.to = Math.min(piece.to, Math.max(piece.from, now)); }
    return stop.apply(this, args);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function (...args) {
    if (!this.__seen) {
      this.__seen = true;
      let piece = null;
      const begin = () => { if (!this.muted && this.volume > 0) acc.sound.push((piece = { from: Date.now(), to: Date.now() + Math.max(0, (this.duration - this.currentTime) * 1000 || 0), peak: 1, element: true })); };
      const end = () => { if (piece) piece.to = Date.now(); };
      this.addEventListener("playing", begin);
      for (const name of ["pause", "ended", "error"]) this.addEventListener(name, end);
    }
    return play.apply(this, args);
  };
}

(async () => {
  // Without a GPU, forcing page compositing through an emulated one froze the
  // page and its microphone for 27 s per picture (measured); the default takes 0.2 s.
  const browser = await chromium.launch({
    args: ["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--enable-unsafe-swiftshader"],
    ...(process.env.PW_LIBS ? { env: { ...process.env, LD_LIBRARY_PATH: process.env.PW_LIBS } } : {}),
  });
  const context = await browser.newContext({
    permissions: ["microphone"],
    ...(phone
      ? { ...devices["iPhone 16e"], defaultBrowserType: undefined, viewport: { width: 390, height: 844 } }
      : { viewport: { width: 1440, height: 900 } }),
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error).slice(0, 300)));
  // Who made each sound, and how long it took: her voice has to be VoxCPM2 every time.
  const voice = [];
  page.on("request", (request) => {
    if (!request.url().endsWith("/api/voice/tts")) return;
    const entry = { at: Date.now(), text: String(request.postDataJSON()?.text ?? "") };
    voice.push(entry);
    void request.response().then(async (response) => {
      if (!response) return;
      entry.status = response.status();
      entry.firstByteMs = Date.now() - entry.at;
      const head = response.headers();
      Object.assign(entry, { engine: head["x-lelu-engine"] ?? null, worker: head["x-lelu-worker"] ?? null, prepared: head["x-lelu-cached"] === "1" });
      await response.finished();
      entry.doneMs = Date.now() - entry.at;
    }).catch(() => { entry.stopped = true; });
    request.frame().page().on("requestfailed", (failed) => { if (failed === request) { entry.stopped = true; entry.stoppedMs = Date.now() - entry.at; } });
  });
  await page.addInitScript(observe);
  const opening = Date.now();
  await page.goto(BASE, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => Boolean(window.__leluWork), null, { timeout: 90_000 });
  const opened = { usableSeconds: +((Date.now() - opening) / 1000).toFixed(2), ...(await page.evaluate(() => ({ firstPaintSeconds: +((performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0) / 1000).toFixed(2) }))) };
  // Asked again until it is there: the event is lost when it comes before the page listens for it.
  for (let tries = 0; tries < 15; tries += 1) {
    await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
    if (await page.waitForSelector(".lcu-composer", { timeout: 3000 }).catch(() => null)) break;
  }
  await page.waitForSelector(".lcu-composer", { timeout: 3000 });
  await page.waitForTimeout(1500);

  const now = () => Date.now();
  const look = () =>
    page.evaluate(() => {
      const voice = window.__leluVoice;
      const at = Date.now();
      return {
        at, phase: voice?.phase, active: voice?.active, heard: voice?.heard ?? [], userSpeaking: voice?.diagnostics?.userSpeaking ?? false,
        sounding: window.__acc.sound.some((piece) => piece.from <= at && piece.to > at),
        soundFrom: window.__acc.sound.filter((piece) => piece.from <= at && piece.to > at).map((piece) => piece.from)[0] ?? null,
        pending: window.__acc.sound.some((piece) => piece.to > at),
        orders: (window.__leluWork?.orders ?? []).map((order) => ({ title: order.title, state: order.state, folded: order.folded, now: order.now, reading: order.reading ?? null, findings: order.findings.length, pages: order.activity.pages.length })),
        focused: window.__leluWork?.focused ?? null,
      };
    });
  const samples = [];
  const began = now();
  const t = (at) => +((at - began) / 1000).toFixed(2);
  let last = null;
  let sampling = true;
  const sampler = (async () => {
    while (sampling) {
      last = await look().catch(() => last);
      if (last) samples.push({ t: t(last.at), phase: last.phase ?? null, sounding: last.sounding, orders: last.orders.map((order) => [order.title, order.state, order.folded ? "folded" : "open", order.findings, order.now, order.reading ? [order.reading.top, order.reading.height, order.reading.held ? "held" : "moving"] : null]) });
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  })();
  const shots = [];
  /* Every box, microphone and Send a person can see must be the thing under their finger. */
  const reach = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".lcu-composer, .lcu-win-composer")].filter((node) => node.offsetParent !== null).map((bar) => {
        const controls = [...bar.querySelectorAll("textarea, button")].filter((node) => node.offsetParent !== null);
        const blocked = controls.filter((node) => {
          const r = node.getBoundingClientRect();
          const top = r.width && r.height ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) : null;
          return !(top && (top === node || node.contains(top) || top.contains(node)));
        }).map((node) => {
          const r = node.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return { control: node.getAttribute("aria-label") || node.tagName, at: [Math.round(r.x), Math.round(r.y)], under: top ? `${top.tagName}.${String(top.className?.baseVal ?? top.className).slice(0, 60)}` : "outside the screen" };
        });
        return { bar: bar.className, chat: bar.closest("[data-conversation-id]")?.dataset.conversationId ?? null, controls: controls.length, blocked };
      }));
  const shot = async (name) => {
    const file = `${label}-${name}.jpg`;
    await page.screenshot({ type: "jpeg", quality: 82, timeout: 60_000, ...(phone ? { scale: "css" } : {}) }).then(async (picture) => {
      // The same picture twice proves nothing the first did not: recorded, not kept.
      const digest = createHash("sha256").update(picture).digest("hex");
      const same = shots.find((other) => other.digest === digest);
      if (!same) fs.writeFileSync(path.join(out, file), picture);
      shots.push({ file: same ? null : file, name, digest, ...(same ? { sameAs: same.file } : {}), t: t(now()), composers: await reach() });
    }, (error) => errors.push(`screenshot ${name}: ${String(error).slice(0, 80)}`));
  };
  const until = async (what, limit) => {
    const end = now() + limit * 1000;
    let freeSince = 0;
    while (now() < end) {
      const s = last;
      if (s) {
        if (what === "now") return true;
        if (what === "speaking" && s.sounding && s.at - s.soundFrom > 500) return true;
        if (what === "reading" && s.orders.some((order) => order.state === "working" && /^(Opening|Reading)/.test(order.now))) return true;
        const free = s.phase === "listening" && !s.sounding && !s.pending;
        freeSince = free ? freeSince || now() : 0;
        if (what === "free" && freeSince && now() - freeSince > 900) return true;
        if (what === "reading-free" && freeSince && s.orders.some((order) => order.state === "working" && order.findings > 0)) return true;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
  };

  await page.locator("[data-lelu-voice-toggle]:visible").first().click();
  await page.waitForFunction(() => window.__leluVoice?.active, null, { timeout: 30_000 });
  const sessionFrom = now();
  await new Promise((resolve) => setTimeout(resolve, 2500));

  const turns = [];
  const heardId = new Map();
  for (const line of scenario) {
    const met = await until(line.when ?? "free", line.wait ?? 75);
    if (line.after) await new Promise((resolve) => setTimeout(resolve, line.after * 1000));
    const before = last;
    const known = before.heard.length;
    const spoke = await page.evaluate(([id, data]) => window.__speak(id, data), [line.id, fs.readFileSync(path.join(clips, `${line.id}.wav`)).toString("base64")]);
    const limit = now() + 60_000;
    while (now() < limit && (last?.heard.length ?? 0) <= known) await new Promise((resolve) => setTimeout(resolve, 100));
    const heard = last?.heard[known] ?? null;
    if (heard) heardId.set(line.id, heard.id);
    const turn = { id: line.id, said: line.text, when: line.when ?? "free", conditionMet: met, saidFrom: t(spoke.from), saidTo: t(spoke.to), heard: heard?.text ?? null, heardAt: heard ? t(heard.at) : null, workBefore: before.orders };
    turns.push(turn);
    console.log(`[${turn.saidTo}s] ${line.text}\n        heard: ${turn.heard}`);
    if (line.shot) {
      await new Promise((resolve) => setTimeout(resolve, (line.shotAfter ?? 1.5) * 1000));
      await shot(line.shot);
    }
  }
  // Let the last answer and the running work end, and the session reach its length.
  const closing = now() + Number(opt("tail-seconds", "120")) * 1000;
  while (now() < closing) {
    const s = last;
    const working = s.orders.some((order) => order.state === "working" || order.state === "waiting");
    if (!working && !s.sounding && !s.pending && s.phase === "listening" && (now() - sessionFrom) / 1000 >= atLeast) break;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  await shot("end");
  const sessionTo = now();
  sampling = false;
  await sampler;

  const raw = await page.evaluate(() => ({
    sound: window.__acc.sound.map(({ node, ...piece }) => piece),
    turns: window.__leluVoice?.turns ?? [],
    diagnostics: window.__leluVoice?.diagnostics ?? null,
    work: window.__leluWork,
    moves: window.__acc.moves,
    layout: (() => {
      const box = (node) => { const r = node.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
      return { composers: [...document.querySelectorAll("[data-lelu-composer], .lcu-composer")].filter((node) => node.offsetParent !== null).map(box) };
    })(),
    build: null,
  }));
  const chats = await page.evaluate(() => {
    const found = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (!/conversation|multichat|chat/i.test(key)) continue;
      try { const value = JSON.parse(localStorage.getItem(key)); const list = value?.conversations ?? value?.data?.conversations; if (Array.isArray(list)) found.push(...list); } catch { /* not a chat store */ }
    }
    return found.filter((chat) => chat.messages?.length).map((chat) => ({ id: chat.id, title: chat.title, tags: chat.tags, projectId: chat.projectId, messages: chat.messages.map((message) => ({ role: message.role, text: message.text, at: message.timestamp })) }));
  });
  await browser.close();

  /* ---------------------------- what it adds up to ---------------------------- */
  const pieces = raw.sound.filter((piece) => piece.to > piece.from).sort((a, b) => a.from - b.from);
  // Pieces that touch are one stretch of speech; a hole inside a sentence is a dropout.
  const stretches = [];
  const holes = [];
  for (const piece of pieces) {
    const open = stretches[stretches.length - 1];
    const gap = open ? piece.from - open.to : Infinity;
    if (gap <= 60) open.to = Math.max(open.to, piece.to);
    else {
      if (gap < 400 && !open.cut) holes.push({ t: t(open.to), ms: Math.round(gap) });
      stretches.push({ from: piece.from, to: piece.to });
    }
    if (piece.cut) stretches[stretches.length - 1].cut = true;
  }
  for (const turn of turns) {
    const end = turns[turns.indexOf(turn) + 1]?.saidFrom ?? Infinity;
    const reply = stretches.find((stretch) => t(stretch.from) > turn.saidTo && t(stretch.from) < end);
    turn.transcriptSeconds = turn.heardAt === null ? null : +(turn.heardAt - turn.saidTo).toFixed(2);
    turn.firstSoundSeconds = reply ? +(t(reply.from) - turn.saidTo).toFixed(2) : null;
    // Her own words for it: everything but the line that only says she heard.
    const line = /^(?:Let me think about that|I hear you|Of course|One moment)\.$/;
    const answer = voice.find((entry) => entry.status === 200 && !line.test(entry.text) && t(entry.at) > (turn.heardAt ?? Infinity) - 0.5 && t(entry.at) < end);
    const sounded = answer && stretches.concat(pieces).map((piece) => t(piece.from)).filter((from) => from >= t(answer.at) && from < end).sort((a, b) => a - b)[0];
    turn.answerSeconds = sounded ? +(sounded - turn.saidTo).toFixed(2) : null;
    turn.answerText = answer?.text.slice(0, 120) ?? null;
    const was = stretches.find((stretch) => t(stretch.from) < turn.saidFrom && t(stretch.to) > turn.saidFrom);
    if (was) turn.herVoiceStoppedSeconds = +(t(was.to) - turn.saidFrom).toFixed(2);
    turn.outcome = raw.turns.find((entry) => entry.turnId === heardId.get(turn.id) || entry.text === turn.heard)?.outcome ?? null;
  }
  const orders = (raw.work?.orders ?? []).map((order) => ({
    title: order.title, project: order.project, topics: order.topics, state: order.state, folded: order.folded, conversationId: order.conversationId,
    startedAt: t(order.createdAt), finishedAt: order.finishedAt ? t(order.finishedAt) : null,
    findings: order.findings.map((finding) => ({ t: t(finding.at), host: finding.host, url: finding.url, title: finding.title, points: finding.points })), refused: order.refused,
  }));
  // While the person had the floor: how far did any view move by itself, and how soon did it stop?
  const floor = [];
  for (const view of new Set(raw.moves.map((move) => move.view))) {
    const mine = raw.moves.filter((move) => move.view === view);
    for (let i = 0; i < mine.length; i += 1) {
      if (!mine[i].held || mine[i - 1]?.held) continue;
      let j = i;
      while (mine[j + 1]?.held) j += 1;
      const after = mine[j + 1];
      const later = mine.slice(j + 1).find((move) => move.at > mine[j].at);
      floor.push({ view, from: t(mine[i].t), to: after ? t(after.t) : null, wasGliding: Boolean(mine[i - 1]?.gliding), movedPx: mine[j].at - mine[i].at, waitingPx: mine[j].target - mine[j].at, wentOnAfterSeconds: after && later && mine[j].target - mine[j].at > 1 ? +((later.t - after.t) / 1000).toFixed(2) : null });
    }
  }
  const scrolled = raw.moves.filter((move, i) => !move.held && raw.moves.slice(0, i).reverse().find((other) => other.view === move.view)?.at < move.at).length;
  const inside = (at, list) => list.some((range) => range.from <= at && range.to >= at);
  const speech = stretches.map((stretch) => ({ from: t(stretch.from), to: t(stretch.to) }));
  const talking = turns.map((turn) => ({ from: turn.saidFrom, to: turn.saidTo }));
  const all = orders.flatMap((order) => order.findings);
  const middle = (list) => { const sorted = list.filter((value) => value !== null && value !== undefined).sort((a, b) => a - b); return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null; };
  const firsts = turns.map((turn) => turn.firstSoundSeconds);
  const summary = {
    sessionSeconds: +((sessionTo - sessionFrom) / 1000).toFixed(1),
    spokenByPerson: turns.length,
    heard: turns.filter((turn) => turn.heard).length,
    answeredAloud: firsts.filter((value) => value !== null).length,
    saidOnHerOwn: raw.work?.said.length ?? 0,
    firstSoundMedianSeconds: middle(firsts),
    firstSoundWorstSeconds: Math.max(...firsts.filter((value) => value !== null), 0),
    answerMedianSeconds: middle(turns.map((turn) => turn.answerSeconds)),
    answerWorstSeconds: Math.max(...turns.map((turn) => turn.answerSeconds).filter((value) => value !== null), 0),
    openedSeconds: opened.usableSeconds,
    transcriptMedianSeconds: middle(turns.map((turn) => turn.transcriptSeconds)),
    herSpeechSeconds: +speech.reduce((sum, range) => sum + range.to - range.from, 0).toFixed(1),
    dropoutsInsideSpeech: holes.length,
    orders: orders.length,
    pagesRead: all.length,
    findingsWhileSheSpoke: all.filter((finding) => inside(finding.t, speech)).length,
    findingsWhileThePersonSpoke: all.filter((finding) => inside(finding.t, talking)).length,
    viewsMovedBySelf: scrolled,
    timesPersonHeldTheView: floor.length,
    pxMovedWhilePersonSpoke: floor.reduce((sum, item) => sum + Math.abs(item.movedPx), 0),
    pageReadingStops: samples.filter((sample, i) => sample.orders.some((order, k) => order[5]?.[2] === "held" && samples[i - 1]?.orders[k]?.[5]?.[2] !== "held")).length,
    coveredControls: shots.reduce((sum, item) => sum + item.composers.reduce((n, bar) => n + bar.blocked.length, 0), 0),
    picturesKept: shots.filter((item) => item.file).length,
    bargeIns: raw.diagnostics?.bargeIns ?? null,
    pageErrors: errors.length,
  };
  const result = {
    label, viewport: phone ? "390x844" : "1440x900", profile: phone ? "iPhone 16e (Playwright), drawn by Chromium" : "desktop", opened, startedAt: new Date(began).toISOString(),
    speaker: "synthetic clips (Piper, en_US ryan) played into the page's microphone stream; no physical microphone, loudspeaker or phone",
    summary, turns, orders, said: (raw.work?.said ?? []).map((item) => ({ t: t(item.saidAt), kind: item.kind, say: item.say })),
    speech, holes, floor, voice: voice.map((entry) => ({ ...entry, at: t(entry.at) })), layout: raw.layout, shots, errors, chats, diagnostics: raw.diagnostics, samples,
  };
  fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(result, null, 1));
  console.log(JSON.stringify(summary, null, 1));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
