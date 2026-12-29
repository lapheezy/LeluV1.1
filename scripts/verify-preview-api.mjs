/**
 * LÉLU — the browser preview, as a person on a phone meets it.
 *
 *   node scripts/verify-preview-api.mjs http://127.0.0.1:4173 [folder for pictures] [message]
 *
 * Opens a RUNNING server in a real Chromium at 390x844, records every /api
 * call the app makes on its own, sends one chat message and waits for what the
 * person then sees. It fails when the first screen does not render, when an
 * API call answers with a page instead of data, when the page throws, or when
 * the message ends in silence. With no provider key it expects the app to SAY
 * so; it never supplies a stand-in reply.
 */
import { mkdirSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const base = (process.argv[2] ?? "http://127.0.0.1:4173").replace(/\/$/, "");
const shots = process.argv[3] ?? "artifacts/api-preview";
const question = process.argv[4] ?? "Hello LÉLU, are you there?";
mkdirSync(shots, { recursive: true });

const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const calls = [];
const errors = [];
const problems = [];
page.on("response", (response) => {
  const url = new URL(response.url());
  if (url.origin !== new URL(base).origin || !url.pathname.startsWith("/api")) return;
  const type = (response.headers()["content-type"] ?? "").split(";")[0];
  calls.push(`${response.request().method()} ${url.pathname} -> ${response.status()} ${type}`);
  if (type === "text/html") problems.push(`${url.pathname} answered with a page, not data`);
});
page.on("pageerror", (error) => errors.push(String(error).slice(0, 300)));

const count = (list) => Object.entries(list.reduce((all, item) => ({ ...all, [item]: (all[item] ?? 0) + 1 }), {})).map(([item, n]) => `${n}x ${item}`);
try {
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.waitForSelector("[data-workspace]", { state: "attached", timeout: 30_000 });
  await page.waitForTimeout(8_000);
  await page.screenshot({ path: path.join(shots, "01-first-screen.png") });

  const status = await page.evaluate(async () => (await fetch("/api/model/status")).json());
  const ready = Object.entries(status.providers).filter(([, on]) => on).map(([id]) => id);
  console.log(`providers the server can use: ${ready.join(", ") || "none"}`);

  const box = page.locator("textarea:visible, input[type=text]:visible, [contenteditable=true]:visible").first();
  if (!(await box.count())) {
    const open = page.getByRole("button", { name: /chat/i }).first();
    if (await open.count()) await open.click({ timeout: 5_000 });
    await box.waitFor({ timeout: 10_000 });
  }
  const before = await page.evaluate(() => document.body.innerText);
  const callsBefore = calls.length;
  await box.fill(question);
  await box.press("Enter");
  await page.waitForTimeout(20_000);
  await page.screenshot({ path: path.join(shots, "02-after-message.png") });
  const after = await page.evaluate(() => document.body.innerText);
  const fresh = after.split("\n").map((line) => line.trim()).filter((line) => line && !before.includes(line));
  console.log("new on screen after the message:\n  " + fresh.slice(0, 25).join("\n  "));
  console.log("calls after the message:\n  " + count(calls.slice(callsBefore)).join("\n  "));
  const said = fresh.filter((line) => line !== question).join(" ");
  if (!said) problems.push("the message ended in silence");
  // The exact cause, not a guess: "a provider outage" would be untrue here.
  const keyless = Object.values(status.states).every((entry) => entry.state === "UNCONFIGURED");
  if (keyless && !/No AI model key is set on this server/.test(said)) problems.push("no key is set and the app did not say so");
  if (keyless && /outage|retrying after failures/i.test(said)) problems.push("no key is set and the app blamed an outage");
} catch (error) {
  problems.push(String(error).slice(0, 400));
  await page.screenshot({ path: path.join(shots, "failure.png") }).catch(() => {});
}
if (errors.length) problems.push("the page threw an error");
console.log("all API calls:\n  " + count(calls).join("\n  "));
console.log("page errors:\n  " + (count(errors).join("\n  ") || "none"));
console.log(problems.length ? "FAILED:\n  " + [...new Set(problems)].join("\n  ") : "PASSED");
await browser.close();
process.exit(problems.length ? 1 : 0);
