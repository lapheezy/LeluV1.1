/**
 * H1.21G repair — WP03 live visual check at a true 1440x900.
 *
 * Seeds one conversation with open work, switches to another, reloads, and
 * waits for the real PreviousWorkRestore panel. Measures it, clicks
 * "Yes, Restore", and re-runs the continuation to prove the repeat adds
 * nothing. Every step is saved as a screenshot plus a JSON measurement.
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const HERE = "docs/missions/h1.21g/repair";
const url = process.argv[2] ?? "http://127.0.0.1:3000/";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on("pageerror", (error) => errors.push(String(error)));
page.on("console", (message) => {
  if (message.type() === "error") errors.push(message.text());
});

const report = { url, steps: [], errors };
const shot = async (name) => {
  await page.screenshot({ path: `${HERE}/${name}.png`, fullPage: false });
  report.steps.push({ name, at: new Date().toISOString() });
};
const measure = () =>
  page.evaluate(() => {
    const rect = (element) => {
      if (!element) return null;
      const r = element.getBoundingClientRect();
      return { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) };
    };
    const panel = document.querySelector('[data-testid="previous-work-restore"]');
    return {
      viewport: { width: window.innerWidth, height: window.innerHeight },
      title: document.title,
      panelText: panel ? (panel.textContent ?? "").slice(0, 700) : null,
      panel: rect(panel),
      panelFits:
        panel === null ? null : (() => {
          const r = panel.getBoundingClientRect();
          return r.left >= 0 && r.top >= 0 && r.right <= window.innerWidth && r.bottom <= window.innerHeight;
        })(),
      buttons: panel
        ? [...panel.querySelectorAll("button")].map((button) => ({
            label: (button.textContent ?? "").trim(),
            rect: rect(button),
            clipped: button.scrollWidth > button.clientWidth + 1 || button.scrollHeight > button.clientHeight + 1,
            visible: button.getBoundingClientRect().width > 0 && button.getBoundingClientRect().height > 0,
          }))
        : [],
      horizontalOverflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });

await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
await page.waitForTimeout(8_000);
await shot("wp03-00-baseline-1440x900");

const seeded = await page.evaluate(async () => {
  const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
  const { default: ContinuityLedger } = await import("/src/core/conversation/ContinuityLedger.ts");
  const store = MultiChatStore.getInstance();
  const ledger = ContinuityLedger.getInstance();
  const work = store.create("Greenhouse calibration");
  const text = "We still need to recalibrate the greenhouse humidity sensor; it reads twelve percent too high.";
  store.addMessage(work.id, { id: `u-${Date.now()}`, role: "user", text, timestamp: Date.now(), source: "local" });
  ledger.observeUserTurn({ prompt: text, conversationId: work.id });
  const other = store.create("Bakery logo proof");
  return { workId: work.id, otherId: other.id, active: store.getActiveId(), open: ledger.open(work.id).map((item) => item.text) };
});
report.seeded = seeded;

await page.reload({ waitUntil: "domcontentloaded" });
let panelAppeared = false;
try {
  await page.waitForSelector('[data-testid="previous-work-restore"]', { timeout: 75_000 });
  panelAppeared = true;
} catch {
  panelAppeared = false;
}
report.panelAppeared = panelAppeared;
await page.waitForTimeout(2_000);

// Before the restore: the panel, at the real viewport.
report.beforeRestore = await measure();
await shot("wp03-01-panel-1440x900");

if (panelAppeared) {
  const restore = page.getByRole("button", { name: /yes, restore/i });
  await restore.click();
  await page.waitForTimeout(1_500);
  await shot("wp03-02-after-first-restore-1440x900");
  report.afterFirstClick = await measure();
  report.afterFirstCounts = await page.evaluate(async (workId) => {
    const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
    const store = MultiChatStore.getInstance();
    return {
      active: store.getActiveId(),
      messages: (store.get(workId)?.messages ?? []).map((message) => ({ id: message.id, role: message.role, provider: message.provider ?? null, text: message.text })),
    };
  }, seeded.workId);
}

// The repeat is the repair under test: it must add nothing.
report.repeat = await page.evaluate(async (workId) => {
  const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
  const { default: ContinuationRuntime } = await import("/src/app/scene/genesis/conversation/ContinuationRuntime.ts");
  const store = MultiChatStore.getInstance();
  const runtime = ContinuationRuntime.getInstance();
  const count = () => store.get(workId)?.messages.length ?? 0;
  const before = count();
  const first = await runtime.continueAfterRestore(workId);
  const afterFirst = count();
  const second = await runtime.continueAfterRestore(workId);
  const afterSecond = count();
  return {
    counts: { before, afterFirst, afterSecond },
    first: { ok: first.ok, alreadyPresent: first.alreadyPresent, messageId: first.messageId, provider: first.provider, text: first.text, problems: first.problems },
    second: { ok: second.ok, alreadyPresent: second.alreadyPresent, messageId: second.messageId, provider: second.provider, text: second.text, problems: second.problems },
    continuationIds: (store.get(workId)?.messages ?? []).filter((message) => message.id.startsWith("h121f-cont-")).map((message) => message.id),
    messages: (store.get(workId)?.messages ?? []).map((message) => ({ id: message.id, role: message.role, provider: message.provider ?? null, text: message.text })),
  };
}, seeded.workId);
await page.waitForTimeout(1_000);
await shot("wp03-03-after-repeat-1440x900");

report.final = await measure();
report.errors = errors.slice(0, 30);
writeFileSync(`${HERE}/wp03-1440x900.json`, JSON.stringify(report, null, 2));
console.log(
  JSON.stringify(
    {
      panelAppeared,
      viewport: report.beforeRestore.viewport,
      panel: report.beforeRestore.panel,
      panelFits: report.beforeRestore.panelFits,
      buttons: report.beforeRestore.buttons,
      horizontalOverflow: report.beforeRestore.horizontalOverflow,
      repeat: { counts: report.repeat.counts, second: report.repeat.second, ids: report.repeat.continuationIds },
    },
    null,
    2,
  ),
);
await browser.close();
