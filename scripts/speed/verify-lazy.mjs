import { chromium } from "playwright";
const b = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const p = await ctx.newPage();
const errs = [];
const reqs = [];
p.on("pageerror", (e) => errs.push(String(e.message).slice(0, 200)));
p.on("request", (r) => reqs.push(r.url()));
// The sandbox's headless Chromium cannot render canvas text (fontconfig), so
// serve a tiny stub for html2canvas-pro that proves the on-demand fetch ran.
await p.route("**/html2canvas-pro*", (route) => route.fulfill({ contentType: "text/javascript", body: 'window.html2canvas=function(){return Promise.resolve({toDataURL:function(){return "data:image/jpeg;base64,STUB"}})};' }));
await p.goto("http://localhost:3000/");
await p.waitForTimeout(8000);
const snap = () => p.evaluate(() => ({
  universeOpen: document.documentElement.dataset.leluUniverse ?? null,
  canvases: document.querySelectorAll("canvas").length,
  chatUniverseDom: document.querySelectorAll('[class*="lcu-"], [data-chat-universe]').length,
}));
const count = (re) => reqs.filter((u) => re.test(u)).length;
console.log("at rest:", JSON.stringify(await snap()), "chatUniverseReqs:", count(/ChatUniverse/), "html2canvasReqs:", count(/html2canvas/));
const accepted = await p.evaluate(() => {
  const ev = new CustomEvent("lelu-universe-send", { detail: { text: "ping" }, cancelable: true });
  window.dispatchEvent(ev);
  return ev.defaultPrevented;
});
console.log("send accepted by engine:", accepted);
await p.evaluate(() => window.dispatchEvent(new CustomEvent("lelu-open-universe")));
await p.waitForTimeout(4000);
console.log("after open event:", JSON.stringify(await snap()), "chatUniverseReqs:", count(/ChatUniverse/));
const shot = await p.evaluate(() => new Promise((resolve) => {
  const onMsg = (e) => {
    const t = e.data && e.data.type;
    if (t === "vly-screenshot-response" || t === "vly-screenshot-error") {
      window.removeEventListener("message", onMsg);
      resolve({ type: t, error: e.data.error ?? null, dataUrl: e.data.dataUrl ?? null });
    }
  };
  window.addEventListener("message", onMsg);
  window.postMessage({ type: "vly-screenshot-request", requestId: "verify-1", format: "jpeg", quality: 0.5 }, "*");
  setTimeout(() => resolve({ timeout: true }), 20000);
}));
console.log("screenshot:", JSON.stringify(shot), "html2canvasReqs:", count(/html2canvas/));
console.log("pageerrors:", errs.length, errs.slice(0, 3));
await b.close();
