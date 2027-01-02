#!/usr/bin/env node
/*
 * LÉLU — microphone, loudspeaker and ears, through real audio devices.
 *
 * verify-work-while-talking.cjs hands the clips to the page inside the page.
 * Here nothing in the page is replaced: the browser opens the system's
 * microphone with its own getUserMedia and plays to the system's loudspeaker.
 * The two devices are PulseAudio ones, so the same sound path runs as on a
 * device with hardware, up to (not including) the microphone capsule and the
 * loudspeaker cone. What came out of the loudspeaker is recorded and given to
 * speech-to-text: that is what a person would have heard.
 *
 * It is not a phone. Safari on an iPhone has its own audio rules, and only the
 * phone can show those.
 *
 *   PULSE=<dir with pactl and pacat> PULSE_SERVER=unix:/tmp/pulseaudio.socket \
 *   node scripts/verify-audio-devices.cjs --clips <dir> --out <dir> [--say a1,a4]
 */
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync, spawn } = require("node:child_process");
const { chromium, devices } = require("playwright");

const arg = process.argv.slice(2);
const opt = (name, fallback) => (arg.includes(`--${name}`) ? arg[arg.indexOf(`--${name}`) + 1] : fallback);
const BASE = process.env.LELU_BASE_URL ?? "http://127.0.0.1:4173";
const clips = path.resolve(opt("clips", "clips"));
const out = path.resolve(opt("out", "audio-devices"));
const lines = JSON.parse(fs.readFileSync(path.join(clips, "scenario.json"), "utf8"));
const say = opt("say", "a1,a2,a15").split(",").map((id) => lines.find((line) => line.id === id));
const libs = process.env.PW_LIBS ?? "";
const tools = process.env.PULSE ?? "";
const env = { ...process.env, LD_LIBRARY_PATH: [process.env.PULSE_LIBS, libs].filter(Boolean).join(":") };
fs.mkdirSync(out, { recursive: true });

const pactl = (...words) => execFileSync(path.join(tools, "pactl"), words, { env }).toString().trim();
const RATE = 48000;
const pcmOf = (file) => {
  const wav = fs.readFileSync(file);
  const at = wav.indexOf("data") + 8;
  return { pcm: wav.subarray(at), rate: wav.readUInt32LE(24) };
};
const wavOf = (pcm, rate) => {
  const head = Buffer.alloc(44);
  head.write("RIFF", 0); head.writeUInt32LE(36 + pcm.length, 4); head.write("WAVEfmt ", 8); head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22); head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34); head.write("data", 36); head.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([head, pcm]);
};
/** Loud stretches in a recording: [from, to] in seconds. */
const stretches = (pcm) => {
  const found = [];
  const step = RATE / 20;
  for (let i = 0; i + step <= pcm.length / 2; i += step) {
    let sum = 0;
    for (let j = 0; j < step; j += 1) sum += pcm.readInt16LE((i + j) * 2) ** 2;
    if (Math.sqrt(sum / step) < 150) continue;
    const at = i / RATE;
    const last = found.at(-1);
    if (last && at - last[1] < 0.5) last[1] = at + 0.05; else found.push([at, at + 0.05]);
  }
  return found;
};
const hear = async (wav, type = "audio/wav") => {
  const began = Date.now();
  const answer = await fetch(`${BASE}/api/voice/stt?lang=en`, { method: "POST", headers: { "Content-Type": type, Origin: BASE }, body: wav });
  return { status: answer.status, seconds: +((Date.now() - began) / 1000).toFixed(2), text: (await answer.json()).text ?? null };
};

(async () => {
  const modules = [
    pactl("load-module", "module-null-sink", "sink_name=check_room", "rate=48000", "channels=1"),
    pactl("load-module", "module-remap-source", "master=check_room.monitor", "source_name=check_microphone"),
    pactl("load-module", "module-null-sink", "sink_name=check_loudspeaker", "rate=48000", "channels=1"),
  ];
  let browser = null;
  let recorder = null;
  const report = { at: new Date().toISOString(), path: "PulseAudio source → getUserMedia → LÉLU → AudioContext → PulseAudio sink (recorded)", turns: [] };
  try {
    browser = await chromium.launch({
      channel: "chromium",
      ignoreDefaultArgs: ["--mute-audio"],
      args: ["--autoplay-policy=no-user-gesture-required"],
      env: { ...env, PULSE_SOURCE: "check_microphone", PULSE_SINK: "check_loudspeaker" },
    });
    const { defaultBrowserType: _ignored, ...phone } = devices["iPhone 16e"] ?? devices["iPhone 14"];
    const context = await browser.newContext({ ...phone, viewport: { width: 390, height: 844 }, permissions: ["microphone"] });
    const page = await context.newPage();
    // Only watched: what was asked of her voice, and how it ended.
    report.requests = [];
    const began = Date.now();
    page.on("request", (request) => {
      if (!/\/api\/voice\/(tts|hush)/.test(request.url())) return;
      const entry = { t: +((Date.now() - began) / 1000).toFixed(2), what: request.url().split("/").pop(), text: (() => { try { return JSON.parse(request.postData() ?? "{}").text?.slice(0, 60); } catch { return undefined; } })() };
      report.requests.push(entry);
      request.response().then((answer) => { entry.status = answer?.status() ?? "no answer"; entry.seconds = +((Date.now() - began) / 1000 - entry.t).toFixed(2); }).catch(() => { entry.status = "no answer"; });
    });
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => Boolean(window.__leluWork), null, { timeout: 40_000 });
    // Asked again until it is there: the event is lost when it comes before the page listens for it.
    for (let tries = 0; tries < 15; tries += 1) {
      await page.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
      if (await page.waitForSelector(".lcu-composer", { timeout: 3000 }).catch(() => null)) break;
    }
    await page.waitForSelector(".lcu-composer", { timeout: 3000 });
    report.pageTouched = false;

    const heard = [];
    recorder = spawn(path.join(tools, "pacat"), ["--record", "--raw", "-d", "check_loudspeaker.monitor", "--format=s16le", "--channels=1", `--rate=${RATE}`, "--latency-msec=40"], { env });
    let zero = null;
    recorder.stdout.on("data", (data) => { zero ??= Date.now(); heard.push(data); });
    await page.locator("[data-lelu-voice-toggle]:visible").first().click();
    await page.waitForFunction(() => window.__leluVoice?.active && window.__leluVoice?.phase === "listening", null, { timeout: 15_000 }).catch(async () => {
      const state = await page.evaluate(async () => ({ voice: { ...window.__leluVoice, heard: undefined }, microphone: await navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => stream.getAudioTracks()[0].label, (error) => `${error.name}: ${error.message}`), devices: (await navigator.mediaDevices.enumerateDevices()).map((device) => `${device.kind}: ${device.label}`) }));
      throw new Error(`She is not listening: ${JSON.stringify(state).slice(0, 1500)}`);
    });
    report.microphone = await page.evaluate(async () => (await navigator.mediaDevices.enumerateDevices()).filter((device) => device.kind !== "videoinput").map((device) => `${device.kind}: ${device.label}`));
    await page.waitForTimeout(1200);

    for (const line of say) {
      const { pcm, rate } = pcmOf(path.join(clips, `${line.id}.wav`));
      const before = await page.evaluate(() => (window.__leluVoice?.heard ?? []).length);
      const from = Date.now();
      const player = spawn(path.join(tools, "pacat"), ["--playback", "--raw", "-d", "check_room", "--format=s16le", "--channels=1", `--rate=${rate}`, "--latency-msec=40"], { env });
      player.stdin.end(pcm);
      const to = from + (pcm.length / 2 / rate) * 1000;
      await page.waitForFunction((count) => (window.__leluVoice?.heard ?? []).length > count, before, { timeout: 20_000 }).catch(() => {});
      const transcriptSeconds = +((Date.now() - to) / 1000).toFixed(2);
      const words = await page.evaluate((count) => (window.__leluVoice?.heard ?? []).slice(count).map((entry) => entry.text ?? entry), before);
      await page.waitForTimeout(Math.max(0, 7000 - (Date.now() - to)));
      report.turns.push({ id: line.id, said: line.text, heard: words.join(" ") || null, transcriptSeconds, from, to });
    }
    report.voice = await page.evaluate(() => (window.__leluVoice?.turns ?? []).map((turn) => ({ said: turn.text, outcome: turn.outcome, superseded: turn.supersededBy })));
    report.audio = await page.evaluate(() => { const d = window.__leluVoice?.diagnostics ?? {}; return { audioContext: d.audioContextState, loudspeakers: d.speakerDevices, outcomes: d.speechOutcome?.byOutcome, last: d.speechOutcome?.last, interruption: d.lastInterruption, bargeIns: d.bargeIns, lastHold: d.lastHold }; });
    await page.screenshot({ path: path.join(out, "audio-devices.jpg"), type: "jpeg", quality: 82, scale: "css" });
    recorder.kill();
    const sound = Buffer.concat(heard);
    fs.writeFileSync(path.join(out, "loudspeaker.wav"), wavOf(sound, RATE));
    const parts = stretches(sound);
    for (const turn of report.turns) {
      const next = report.turns[report.turns.indexOf(turn) + 1]?.from ?? Infinity;
      const mine = parts.filter(([a]) => zero + a * 1000 >= turn.to && zero + a * 1000 < next);
      turn.firstSoundSeconds = mine.length ? +((zero + mine[0][0] * 1000 - turn.to) / 1000).toFixed(2) : null;
      if (mine.length) {
        const slice = sound.subarray(Math.round(mine[0][0] * RATE) * 2, Math.round((mine.at(-1)[1] + 0.2) * RATE) * 2);
        turn.cameOutOfTheLoudspeaker = (await hear(wavOf(slice, RATE))).text;
      }
      delete turn.from; delete turn.to;
    }
    /* What an iPhone records is AAC in MP4, not WAV. */
    if (process.env.FFMPEG) {
      const m4a = path.join(out, "iphone-style.m4a");
      execFileSync(process.env.FFMPEG, ["-y", "-loglevel", "error", "-i", path.join(clips, "a15.wav"), "-c:a", "aac", "-b:a", "64k", "-ar", "48000", m4a]);
      report.iphoneFormat = { format: "AAC in MP4, 48 kHz", said: lines.find((line) => line.id === "a15").text, ...(await hear(fs.readFileSync(m4a), "audio/mp4")) };
      fs.unlinkSync(m4a);
    }
  } finally {
    recorder?.kill();
    await browser?.close();
    for (const id of modules.reverse()) try { pactl("unload-module", id); } catch { /* gone with the server */ }
  }
  fs.writeFileSync(path.join(out, "audio-devices.json"), `${JSON.stringify(report, null, 2)}\n`);
  console.log(JSON.stringify(report, null, 2));
})().catch((error) => { console.error(error); process.exitCode = 1; });
