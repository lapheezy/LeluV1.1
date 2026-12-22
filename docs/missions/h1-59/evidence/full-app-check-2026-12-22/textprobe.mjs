import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox","--enable-unsafe-swiftshader"] });
const c = await b.newContext({ viewport:{width:390,height:844}, isMobile:true, hasTouch:true, deviceScaleFactor:1 });
const p = await c.newPage();
await p.goto("http://127.0.0.1:4173/",{waitUntil:"domcontentloaded"});
await p.waitForTimeout(8000);
console.log(await p.evaluate(() => {
  const btn = [...document.querySelectorAll("button")].find(x=>x.getAttribute("aria-label")?.startsWith("Environments"));
  const cs = btn?getComputedStyle(btn):null;
  const fonts=[...document.fonts].map(f=>f.family+":"+f.status);
  const texts=[...document.querySelectorAll("*")].filter(e=>e.children.length===0 && e.textContent.trim()).slice(0,10).map(e=>({t:e.textContent.trim().slice(0,30), tag:e.tagName, vis:getComputedStyle(e).visibility, disp:getComputedStyle(e).display, op:getComputedStyle(e).opacity, fs:getComputedStyle(e).fontSize, col:getComputedStyle(e).color}));
  return JSON.stringify({fonts:fonts.slice(0,8), texts, body:document.body.innerText.slice(0,100), html:document.documentElement.outerHTML.length}, null, 1);
}));
await b.close();
