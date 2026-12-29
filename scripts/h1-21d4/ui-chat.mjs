/**
 * H1.21D4 — a real chat turn in the running app, with no account.
 *
 * Turn 1 states a limit. Turn 2 changes the subject, which is where the
 * directive's limit was dropped 3 of 6 in the fresh run. The reply check is
 * expected to regenerate turn 2. The screen, the record and the emitted
 * message are all captured.
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const PROMPTS = [
  "we're cutting the signup flow to four screens, maximum. it has fourteen now.",
  "different question — my standup runs forty-five minutes. how do i make it shorter?",
];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("console", (message) => {
  if (/error/i.test(message.type())) console.log("[console]", message.text().slice(0, 160));
});

await page.goto("http://127.0.0.1:5173/", { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForTimeout(20_000);
await page.keyboard.press("Escape");
await page.waitForTimeout(1000);

const input = page.getByPlaceholder(/Talk to L[ÉE]LU/i).first();
await input.waitFor({ state: "visible", timeout: 60_000 });

for (const [index, prompt] of PROMPTS.entries()) {
  await input.click();
  await input.fill(prompt);
  await page.waitForTimeout(400);
  const send = page.getByRole("button", { name: /^send$/i }).first();
  if (await send.count()) await send.click();
  else await input.press("Enter");
  console.log(`sent ${index + 1} at`, new Date().toISOString());
  await page.waitForTimeout(100_000);
  await page.screenshot({ path: `/tmp/ui-turn-${index + 1}.png` });
  console.log(`turn ${index + 1} body tail:`, (await page.locator("body").innerText()).replace(/\n{2,}/g, "\n").slice(-600));
}

const record = await page.evaluate(async () => {
  const module = await import("/src/core/AIService.ts");
  const ai = module.default.getInstance();
  const map = ai.lastReplyChecks;
  if (!map) return null;
  return Object.fromEntries(map.entries());
});
writeFileSync("/tmp/ui-record.json", JSON.stringify(record, null, 2));
console.log("record keys:", record ? Object.keys(record) : null);
console.log("record:", JSON.stringify(record)?.slice(0, 1200) ?? "none");

await browser.close();
