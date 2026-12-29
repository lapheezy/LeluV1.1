/** H1.21G — close-up of the restore panel at 1440x900, with computed styles. */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
await page.goto("http://127.0.0.1:3000/", { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6000);
await page.evaluate(async () => {
  const { default: MultiChatStore } = await import("/src/core/multichat/MultiChatStore.ts");
  const { default: ContinuityLedger } = await import("/src/core/conversation/ContinuityLedger.ts");
  const store = MultiChatStore.getInstance();
  const ledger = ContinuityLedger.getInstance();
  const work = store.create("Greenhouse calibration");
  const text = "We still need to recalibrate the greenhouse humidity sensor; it reads twelve percent too high.";
  store.addMessage(work.id, { id: `u-${Date.now()}`, role: "user", text, timestamp: Date.now(), source: "local" });
  ledger.observeUserTurn({ prompt: text, conversationId: work.id });
  store.create("Bakery logo proof");
});
await page.reload({ waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-testid="previous-work-restore"]', { timeout: 75_000 });
await page.waitForTimeout(1500);

const styles = await page.evaluate(() => {
  const panel = document.querySelector('[data-testid="previous-work-restore"]');
  if (!panel) return null;
  const pick = (element) => {
    const c = getComputedStyle(element);
    const r = element.getBoundingClientRect();
    return {
      tag: element.tagName,
      text: (element.textContent ?? "").slice(0, 60),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      fontSize: c.fontSize,
      lineHeight: c.lineHeight,
      transform: c.transform,
      zoom: c.zoom,
      opacity: c.opacity,
      display: c.display,
      flexShrink: c.flexShrink,
      padding: c.padding,
      overflow: c.overflow,
      color: c.color,
      background: c.backgroundColor,
      filter: c.filter,
    };
  };
  const ancestors = [];
  for (let node = panel.parentElement; node && ancestors.length < 6; node = node.parentElement) {
    const c = getComputedStyle(node);
    ancestors.push({ tag: node.tagName, id: node.id, cls: String(node.className).slice(0, 60), transform: c.transform, zoom: c.zoom, opacity: c.opacity, filter: c.filter });
  }
  return {
    dpr: window.devicePixelRatio,
    bodyFontSize: getComputedStyle(document.body).fontSize,
    htmlFontSize: getComputedStyle(document.documentElement).fontSize,
    panel: pick(panel),
    children: [...panel.querySelectorAll("*")].slice(0, 20).map(pick),
    ancestors,
  };
});
await page.locator('[data-testid="previous-work-restore"]').screenshot({ path: "docs/missions/h1.21g/repair/wp03-04-panel-closeup.png" });
writeFileSync("docs/missions/h1.21g/repair/wp03-panel-probe.json", JSON.stringify(styles, null, 2));
console.log(JSON.stringify(styles && { dpr: styles.dpr, bodyFontSize: styles.bodyFontSize, panel: styles.panel, ancestors: styles.ancestors }, null, 2));
await browser.close();
