/**
 * Pictures of the environments on the real app at phone size, chosen with the real control.
 *   node scripts/environment/worlds.mjs [prefix] [ids…]            DESKTOP=1 for 1280 x 800
 */
import { choose, closeControls, launch, open, settled, shot } from "./lib.mjs";
const [prefix = "world", ...only] = process.argv.slice(2);
const ids = only.length ? only : ["ocean", "forest", "flower", "crystal", "circuit", "doodle", "volcano", "matrix", "graffiti", "peacock", "chromium", "boondocks", "mirror"];
const browser = await launch();
const { page, errors } = await open(browser, { desktop: !!process.env.DESKTOP });
for (const id of ids) {
  await choose(page, id);
  await closeControls(page);
  console.log(JSON.stringify(await settled(page, id)));
  // The "Applied" notice closes by itself after nine seconds; the pictures show the world without it.
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 15000 }).catch(() => {});
  await shot(page, `${prefix}-${id}`);
}
console.log(errors.length ? `page errors: ${errors.join(" | ")}` : "no page errors");
await browser.close();
process.exitCode = errors.length ? 1 : 0;
