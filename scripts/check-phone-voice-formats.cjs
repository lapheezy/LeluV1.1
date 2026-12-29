#!/usr/bin/env node
/**
 * LÉLU — what a phone browser records, and does the app accept it?
 *
 *   node scripts/check-phone-voice-formats.cjs --out <dir> --mic <wav>
 *
 * Opens the real built app at a phone viewport (390x844) with the Chrome
 * engine in two user-agent profiles (Android Chrome and iPhone Safari) and:
 *   1. asks MediaRecorder.isTypeSupported for every candidate the app tries;
 *   2. records 4 s from getUserMedia in the app's own page with the first
 *      supported candidate (with echoCancellation/noiseSuppression/autoGainControl,
 *      the constraints the app asks for) and reports blob type, bytes, and the
 *      decoded sample rate / channels / duration via Web Audio;
 *   3. posts that blob to /api/voice/stt with Content-Type = blob.type and
 *      prints the server's answer (the local Whisper worker).
 *
 * LIMIT, stated in the output: this is Chromium with a phone user agent and
 * viewport, NOT Safari/WebKit and NOT a physical phone. The WebKit engine is
 * not installed in this container.
 */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const argv = process.argv.slice(2);
const opt = (name, fallback = null) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : fallback;
};
const BASE = process.env.LELU_BASE ?? "http://127.0.0.1:4173/";
const out = path.resolve(opt("out", "phone-formats"));
const mic = opt("mic") ? path.resolve(opt("mic")) : null;
fs.mkdirSync(out, { recursive: true });

const CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mp4;codecs=mp4a.40.2",
  "audio/mp4",
];

const PROFILES = {
  "android-chrome": {
    userAgent:
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  },
  "iphone-safari-ua": {
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.6 Mobile/15E148 Safari/604.1",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 1,
  },
};

(async () => {
  const args = ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu", "--disable-software-rasterizer", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream"];
  if (mic) args.push(`--use-file-for-fake-audio-capture=${mic}%noloop`);
  const executablePath =
    process.env.PW_CHROMIUM ??
    (fs.existsSync(`${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell`)
      ? `${process.env.HOME}/.cache/ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-linux64/chrome-headless-shell`
      : undefined);
  const browser = await chromium.launch({ args, ...(executablePath ? { executablePath } : {}) });
  const results = [];
  for (const [name, profile] of Object.entries(PROFILES)) {
    const context = await browser.newContext({ ...profile, permissions: ["microphone"] });
    const page = await context.newPage();
    await page.goto(BASE, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(1500);
    const probe = await page.evaluate(async ([candidates, forced]) => {
      const supported = Object.fromEntries(candidates.map((m) => [m, MediaRecorder.isTypeSupported(m)]));
      const chosen = forced && MediaRecorder.isTypeSupported(forced) ? forced : candidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? "";
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      const track = stream.getAudioTracks()[0];
      const settings = track?.getSettings?.() ?? {};
      const chunks = [];
      const recorder = new MediaRecorder(stream, chosen ? { mimeType: chosen } : {});
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      const stopped = new Promise((resolve) => (recorder.onstop = resolve));
      recorder.start(250);
      await new Promise((r) => setTimeout(r, 4000));
      recorder.stop();
      await stopped;
      const blob = new Blob(chunks, { type: recorder.mimeType || chosen || "audio/mp4" });
      let decoded = null;
      try {
        const ctx = new AudioContext();
        const buffer = await ctx.decodeAudioData(await blob.arrayBuffer());
        decoded = { sampleRate: buffer.sampleRate, channels: buffer.numberOfChannels, seconds: +buffer.duration.toFixed(2) };
        await ctx.close();
      } catch (error) {
        decoded = { error: String(error) };
      }
      const posted = await fetch("/api/voice/stt", {
        method: "POST",
        headers: { "Content-Type": blob.type || "audio/webm" },
        body: blob,
      });
      const answer = await posted.json().catch(() => ({}));
      for (const t of stream.getTracks()) t.stop();
      return {
        supported,
        chosen,
        trackLabel: track?.label ?? null,
        trackSettings: settings,
        blobType: blob.type,
        blobBytes: blob.size,
        decoded,
        sttStatus: posted.status,
        sttAnswer: answer,
      };
    }, [CANDIDATES, opt("mime")]);
    await page.screenshot({ path: path.join(out, `${name}-390x844.jpg`), type: "jpeg", quality: 80 }).catch(() => {});
    results.push({ profile: name, note: "Chromium (Chrome engine) with this user agent and viewport; not a real phone, not WebKit", ...probe });
    console.log(JSON.stringify(results.at(-1)));
    await context.close();
  }
  await browser.close();
  const label = opt("label", "formats");
  fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify({ base: BASE, mic: mic ? path.basename(mic) : null, forcedMime: opt("mime"), results }, null, 1));
})().catch((error) => {
  console.error(error);
  process.exit(1);
});
