/** Demonstration A: a real picture becomes the whole app's environment, is approved, and is there after a reload. */
import { closeControls, launch, open, openWindow, settled, shot, state, enter } from "./lib.mjs";
const [file = "docs/missions/mission-47-1/fixtures/cliffs.jpg", tag = "a-cliffs"] = process.argv.slice(2);
const b = await launch(), t0 = Date.now(), at = (s) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, s);
try {
  const { page, errors } = await open(b);
  if (tag === "a-cliffs") await shot(page, `${tag}-1-before`);
  await openWindow(page, "environments");
  await page.waitForSelector("[data-environment-file]", { state: "attached", timeout: 20000 });
  at("studio open");
  await page.setInputFiles("[data-environment-file]", file);
  await page.waitForSelector("[data-mini]", { timeout: 40000 });
  await page.waitForTimeout(1200);
  console.log("features", await page.evaluate(() => [...document.querySelectorAll(".es-list li, .es-say")].map((e) => e.textContent)));
  console.log("still unchanged while drafting:", JSON.stringify(await state(page)));
  await page.evaluate(() => document.querySelector(".es-draft")?.scrollIntoView({ block: "start" }));
  await page.waitForTimeout(300);
  await shot(page, `${tag}-2-draft`);
  await page.evaluate(() => document.querySelector("[data-environment-try]").click());
  const id = await page.evaluate(() => JSON.parse(JSON.stringify(document.querySelector(".es-name input")?.value ?? null)));
  at(`trying ${id}`);
  let s;
  for (const end = Date.now() + 45000; Date.now() < end; await page.waitForTimeout(200)) { s = await state(page); if (s.shown && !s.running) break; }
  await page.waitForTimeout(1500);
  await shot(page, `${tag}-3-preview`);
  console.log("previewing", JSON.stringify(s));
  await page.evaluate(() => [...document.querySelectorAll("[data-interface-bar] button")].find((x) => /approve/i.test(x.textContent))?.click());
  await page.waitForTimeout(700);
  s = await state(page);
  console.log("approved", JSON.stringify(s));
  await closeControls(page);
  await page.reload({ waitUntil: "domcontentloaded" });
  await enter(page);
  const after = await settled(page, s.shown.split("@")[0]);
  await page.waitForTimeout(2500);
  console.log("after reload", JSON.stringify(after));
  await shot(page, `${tag}-4-after-reload`);
  await openWindow(page, "browser");
  await page.waitForTimeout(2500);
  await shot(page, `${tag}-5-browser`);
  at(`errors ${JSON.stringify(errors)}`);
} finally { await b.close(); }
