import { chromium } from "playwright";
const browser = await chromium.launch({ args: ["--no-sandbox","--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader"] });
const ctx = await browser.newContext({ viewport:{width:1024,height:659} });
await ctx.addInitScript(() => { try { localStorage.setItem("lelu.lelu.auth.skipped.v1","true"); } catch {} });
const page = await ctx.newPage();
await page.goto("http://127.0.0.1:4173/", { waitUntil:"domcontentloaded" });
await page.waitForTimeout(8000);
console.log(JSON.stringify(await page.evaluate(() => {
  const els=[...document.querySelectorAll("*")].filter(e=>{const s=getComputedStyle(e);return s.backdropFilter&&s.backdropFilter!=="none";}).slice(0,5);
  return { weight: document.documentElement.dataset.leluWeight, els: els.map(e=>({tag:e.tagName, cls:String(e.className).slice(0,50), inline:e.getAttribute("style")?.slice(0,180), computed:getComputedStyle(e).backdropFilter, wcomputed:getComputedStyle(e).webkitBackdropFilter, parent:e.parentElement?.tagName+"."+String(e.parentElement?.className).slice(0,30)})) };
}),null,1));
await browser.close();
