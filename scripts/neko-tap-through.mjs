// Drive Neko's own Chromium over its DevTools page socket and save frames.
// No headless browser needed: Neko is the test browser.
import fs from "node:fs";
import path from "node:path";

const CDP = "http://127.0.0.1:9222";
const LINK = (process.env.APP_URL || fs.readFileSync("/tmp/lelu-public-link.txt", "utf8")).trim();
const OUT = "docs/missions/h1-59/evidence/phone-ui-neko-2026-12-21/neko-taps";
fs.mkdirSync(OUT, { recursive: true });
const rows = [];
const save = () => fs.writeFileSync(path.join(OUT, "taps.json"), JSON.stringify({ appUrl: LINK, done: false, rows }, null, 2));
const log = (...a) => console.log(new Date().toISOString(), ...a);

let targets = await (await fetch(`${CDP}/json/list`)).json();
let target = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl) || targets.find((t) => t.webSocketDebuggerUrl);
if (!target) { console.log("no page target in Neko"); process.exit(1); }
const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  try {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(m.error.message)) : res(m.result); }
  } catch {}
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); setTimeout(() => { if (pending.has(id)) { pending.delete(id); rej(new Error("timeout " + method)); } }, 15000).unref?.(); });
const evalJs = async (expression) => {
  const r = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) return undefined;
  return r.result?.value;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await send("Page.enable").catch(() => {});
await send("Runtime.enable").catch(() => {});
await send("Network.enable").catch(() => {});
await send("Network.setExtraHTTPHeaders", { headers: { "X-Pinggy-No-Screen": "1" } }).catch(() => {});
await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

async function shot(name) {
  try {
    const src = "(()=>{const css='*{animation:none!important;transition:none!important;scroll-behavior:auto!important}';let s=document.getElementById('neko-no-motion');if(!s){s=document.createElement('style');s.id='neko-no-motion';s.textContent=css;(document.head||document.documentElement).appendChild(s)}return true})()";
    await evalJs(src).catch(() => {});
    const r = await send("Page.captureScreenshot", { format: "png", fromSurface: true });
    fs.writeFileSync(path.join(OUT, name), Buffer.from(r.data, "base64"));
    return `neko-taps/${name}`;
  } catch (e) { log("shot fail", name, String(e).slice(0, 80)); return null; }
}
async function frame(name) {
  try { const b = await (await fetch("http://127.0.0.1:3002/neko/frame.jpg", { signal: AbortSignal.timeout(5000) })).arrayBuffer(); fs.writeFileSync(path.join(OUT, name), Buffer.from(b)); } catch {}
}
async function tapPoint(x, y) {
  await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y, radiusX: 4, radiusY: 4, force: 1 }] });
  await sleep(60);
  await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
async function waitFor(fn, timeout = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < timeout) {
    const v = await evalJs(`(()=>{try{return (${fn})()}catch(e){return false}})()`).catch(() => false);
    if (v) return { ok: true, ms: Date.now() - t0 };
    await sleep(300);
  }
  return { ok: false, ms: Date.now() - t0 };
}
async function locateByText(texts, exact = false) {
  return await evalJs(`(()=>{
    const list=${JSON.stringify(texts)}; const exact=${exact};
    const vis=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>2&&r.height>2&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&s.visibility!=='hidden'&&s.display!=='none'&&s.opacity!=='0'};
    const els=[...document.querySelectorAll('button,[role="tab"],[role="option"],[role="button"],a,[data-thread-id],[data-conversation-id],[class*="thread-row"],[class*="threadRow"],li')];
    for(const raw of list){const w=raw.trim().toLowerCase();
      const c=els.filter(e=>{if(!vis(e))return false;const t=(e.textContent||'').trim().replace(/\\s+/g,' ').toLowerCase();if(!t)return false;return exact?t===w:(t===w||t.startsWith(w)||t.includes(w))});
      c.sort((a,b)=>(a.textContent||'').length-(b.textContent||'').length);
      for(const e of c){e.scrollIntoView({block:'center',inline:'center'});const r=e.getBoundingClientRect();if(r.width>2&&r.height>2&&r.top>=0&&r.bottom<=innerHeight)return{x:r.x+r.width/2,y:r.y+r.height/2,text:(e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40),tag:e.tagName};}
    } return null;
  })()`);
}
async function tapText(texts, exact = false) {
  const t = await locateByText(texts, exact);
  if (!t) return { ok: false, selector: `text:${[].concat(texts).join("|")}` };
  await tapPoint(t.x, t.y);
  return { ok: true, selector: `text:${t.text} (${t.tag}) @${Math.round(t.x)},${Math.round(t.y)}` };
}
async function hitTable() {
  return await evalJs(`(()=>{
    const vis=e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>4&&r.height>4&&r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth&&s.visibility!=='hidden'&&s.display!=='none'};
    const els=[...document.querySelectorAll('[role="tab"],[data-variant-tab],[data-thread-id],[data-conversation-id],[class*="thread-row"],[class*="threadRow"],[class*="tab"],[class*="row"]')].filter(e=>vis(e)&&!e.closest('.ccx-controls')&&!e.closest('#lelu-boot')).filter(e=>{const tag=e.tagName;if(tag!=='BUTTON'&&tag!=='A'&&e.getAttribute('role')!=='tab'&&!e.hasAttribute('data-variant-tab')&&!e.hasAttribute('data-thread-id')&&!e.hasAttribute('data-conversation-id'))return false;const t=(e.textContent||'').trim();return t.length>0&&t.length<80});
    const seen=new Set(); const out=[];
    for(const e of els){const t=(e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40);if(seen.has(t))continue;seen.add(t);const r=e.getBoundingClientRect();
      const pts=[[.5,.5],[.25,.25],[.75,.25],[.25,.75],[.75,.75],[.5,.25],[.75,.5],[.25,.5],[.5,.75]]; let hits=0; const results=[];
      for(const [fx,fy] of pts){const x=r.x+r.width*fx,y=r.y+r.height*fy;const h=document.elementFromPoint(x,y);const hit=!!(h&&(h===e||e.contains(h)||h.contains(e)));if(hit)hits++;results.push({x:Math.round(x),y:Math.round(y),hit,got:h?h.tagName+'.'+String(h.className||'').split(' ')[0]:'null'});}
      out.push({label:t,box:[Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)],hits,total:9,pass:hits===9,results});
    }
    return out;
  })()`).catch(() => []);
}
async function goHome() {
  await send("Page.navigate", { url: LINK + "/" }).catch(() => {});
  await waitFor(`!!document.querySelector('.ccx-plus') && !document.getElementById('lelu-boot')`, 25000);
  await sleep(500);
}
async function step(name, fn) {
  const row = { step: name, pass: false, tapped: null, waitMs: 0, before: null, after: null, note: null, hits: [] };
  rows.push(row); save();
  log("START", name);
  try {
    row.before = await shot(`${String(rows.length).padStart(2, "0")}-${name}-before.png`);
    const t0 = Date.now();
    await fn(row);
    row.totalMs = Date.now() - t0;
    row.after = await shot(`${String(rows.length).padStart(2, "0")}-${name}-after.png`);
    await frame(`${String(rows.length).padStart(2, "0")}-${name}-neko-frame.jpg`);
  } catch (e) { row.note = "error: " + String(e && e.message ? e.message : e).slice(0, 160); }
  save();
  log("END", name, row.pass ? "PASS" : "FAIL", "wait", row.waitMs, row.note || "", row.tapped || "");
  return row;
}

// 00 home
await step("home", async (row) => {
  await goHome();
  row.tapped = "navigate " + LINK;
  const ok = await waitFor(`!!document.querySelector('.ccx-plus')`, 5000);
  row.waitMs = ok.ms;
  row.pass = ok.ok;
  row.hits = await hitTable();
});

// 01 + sheet at bottom
await step("sheet-bottom", async (row) => {
  const t = await evalJs(`(()=>{const e=document.querySelector('.ccx-plus');if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (!t) { row.note = "no + button"; return; }
  await tapPoint(t.x, t.y); row.tapped = `+ @${Math.round(t.x)},${Math.round(t.y)}`;
  const w = await waitFor(`(()=>{const c=document.querySelector('.ccx-controls');return c&&c.getBoundingClientRect().height>20})()`, 12000);
  row.waitMs = w.ms;
  await evalJs(`(()=>{const c=document.querySelector('.ccx-controls');if(c)c.scrollTop=c.scrollHeight;return true})()`);
  await sleep(250);
  row.pass = w.ok;
  row.hits = await hitTable();
});

// 02 Chat workspace
await step("chat-workspace", async (row) => {
  const t = await tapText(["Chat workspace"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const ws=[...document.querySelectorAll("[data-lelu-module-window],.hc,[class*='workspace'],[class*='window']")].filter(e=>{const r=e.getBoundingClientRect();return r.width>100&&r.height>100&&getComputedStyle(e).display!=='none'});return ws.length>0})()`, 20000);
  row.waitMs = w.ms;
  await sleep(400);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
  row.visibleText = await evalJs(`(document.body.innerText||'').replace(/\\s+/g,' ').slice(0,300)`);
});

// 03 thread list
await step("thread-list", async (row) => {
  const t = await tapText(["Threads", "Thread", "All chats", "Chats"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const els=[...document.querySelectorAll("[data-thread-id],[data-conversation-id],[class*='thread-row'],[class*='threadRow'],[class*='thread-item'],[class*='conversation']")];return els.some(e=>{const r=e.getBoundingClientRect();return r.width>60&&r.height>20})})()`, 20000);
  row.waitMs = w.ms; await sleep(300);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
});

// 04 one thread opened
await step("thread-opened", async (row) => {
  const p = await evalJs(`(()=>{const c=[...document.querySelectorAll("[data-thread-id],[data-conversation-id],[class*='thread-row'],[class*='threadRow'],[class*='thread-item'],[class*='conversation']")].filter(e=>{const r=e.getBoundingClientRect();return r.width>60&&r.height>20&&r.top>0&&r.bottom<innerHeight});const e=c[0];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,text:(e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,30)}})()`);
  if (!p) { row.note = "no visible thread row"; return; }
  await tapPoint(p.x, p.y); row.tapped = `thread-row:${p.text}`;
  const w = await waitFor(`(()=>{const s=document.querySelector('[data-thread-stage],[data-thread-chat],[data-thread-header]');if(s){const r=s.getBoundingClientRect();return r.width>1&&r.height>1}return document.querySelectorAll('[class*="bubble"],[class*="message"],[data-message-id]').length>2})()`, 20000);
  row.waitMs = w.ms; await sleep(400);
  row.pass = w.ok;
  row.hits = await hitTable();
});

// helper: go home, open sheet, tap module button
async function openFromSheet(texts) {
  await goHome();
  const plus = await evalJs(`(()=>{const e=document.querySelector('.ccx-plus');if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (plus) { await tapPoint(plus.x, plus.y); await waitFor(`(()=>{const c=document.querySelector('.ccx-controls');return c&&c.getBoundingClientRect().height>20})()`, 10000); }
  return await tapText(texts);
}

// 05 Chat Universe
await step("chat-universe", async (row) => {
  const t = await openFromSheet(["Chat Universe"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const el=document.querySelector(".lcu,[data-chat-universe],[class*='universe'],[data-thread-id],[data-conversation-id]");return !!el&&el.getBoundingClientRect().width>40})()`, 20000);
  row.waitMs = w.ms; await sleep(500);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
});

// 06 chat variant with thread list
await step("chat-variant-thread-list", async (row) => {
  const t = await openFromSheet(["Raindrop", "Ribbon thread", "Live workspace"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const s=document.querySelector('[data-thread-stage],[data-variant-tab],[data-base]');const r=[...document.querySelectorAll("[data-thread-id],[data-conversation-id],[class*='thread-row'],[class*='thread-item']")].filter(e=>e.getBoundingClientRect().width>40);return (s&&s.getBoundingClientRect().width>1)||r.length>0})()`, 20000);
  row.waitMs = w.ms; await sleep(500);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
});

// 07 Cosmos
await step("cosmos", async (row) => {
  await goHome();
  let t = await tapText(["Cosmos", "Cosmos workspace"]);
  if (!t.ok) t = await openFromSheet(["Cosmos", "Cosmos workspace"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const el=document.querySelector(".cw,[class*='cosmos'],[data-format]");return !!el&&el.getBoundingClientRect().width>80})()`, 20000);
  row.waitMs = w.ms; await sleep(500);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
  if (!w.ok) row.note = "too slow or not found";
});

// 08 workspace
await step("workspace", async (row) => {
  const t = await tapText(["Workspace", "Live workspace", "Liquid workspace", "Studio"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const el=document.querySelector(".cw,.hs,[data-lelu-module-window],[class*='workspace']");return !!el&&el.getBoundingClientRect().width>80})()`, 20000);
  row.waitMs = w.ms; await sleep(400);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
});

// 09 Browser panel with Neko live
await step("browser-panel-neko", async (row) => {
  let t = await tapText(["Browser", "Chat + browser", "Chat + Browser"]);
  if (!t.ok) t = await openFromSheet(["Chat + browser", "Browser"]);
  row.tapped = t.selector;
  const w = await waitFor(`(()=>{const imgs=[...document.querySelectorAll('img')].filter(e=>/neko\\/frame|neko/i.test(e.src||e.getAttribute('src')||''));const ifr=[...document.querySelectorAll('iframe')].filter(e=>/neko/i.test(e.src||''));return imgs.some(e=>e.getBoundingClientRect().width>80)||ifr.length>0})()`, 20000);
  row.waitMs = w.ms; await sleep(400);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
});

// 10 back to chat
await step("back-to-chat", async (row) => {
  const t = await tapText(["Chat", "Back to chat", "Close"]);
  row.tapped = t.selector;
  const w = await waitFor(`!!document.querySelector("textarea,[contenteditable='true'],input[type='text']")`, 20000);
  row.waitMs = w.ms; await sleep(300);
  row.pass = t.ok && w.ok;
  row.hits = await hitTable();
});

// 11 chat run: type "open freebuff in neko"
await step("chat-open-freebuff-in-neko", async (row) => {
  const comp = await evalJs(`(()=>{const c=[...document.querySelectorAll("textarea,[contenteditable='true'],input[type='text']")].filter(e=>{const r=e.getBoundingClientRect();const s=getComputedStyle(e);return r.width>80&&r.height>16&&r.top>0&&r.bottom<innerHeight&&s.visibility!=='hidden'&&s.display!=='none'});c.sort((a,b)=>(a.getAttribute('placeholder')||'').length-(b.getAttribute('placeholder')||'').length);const e=c[c.length-1]||c[0];if(!e)return null;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2,tag:e.tagName,ph:e.getAttribute('placeholder')||''}})()`);
  if (!comp) { row.note = "no composer"; return; }
  await tapPoint(comp.x, comp.y); await sleep(250);
  await send("Input.insertText", { text: "open freebuff in neko" });
  row.tapped = `composer(${comp.tag}:${comp.ph}) type "open freebuff in neko"`;
  const sb = await evalJs(`(()=>{const e=document.querySelector('.ccx-send');if(!e)return null;const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})()`);
  if (sb) { await tapPoint(sb.x, sb.y); row.tapped += " -> .ccx-send"; } else { await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); row.tapped += " -> Enter"; }
  const w = await waitFor(`/Opened\\b[^\\n]{0,120}neko|opened in neko/i.test(document.body.innerText||'')`, 25000);
  row.waitMs = w.ms;
  row.replyText = await evalJs(`(()=>{const b=document.body.innerText||'';const i=b.search(/Opened\\b[^\\n]{0,120}neko|opened in neko/i);return i>=0?b.slice(Math.max(0,i-60),i+200).replace(/\\s+/g,' '):b.slice(-260).replace(/\\s+/g,' ')})()`);
  row.pass = w.ok;
  row.hits = await hitTable();
});

// final: read app's /api/neko/inspect after run
let inspect = null;
try { inspect = await (await fetch("http://127.0.0.1:3002/api/neko/inspect", { signal: AbortSignal.timeout(10000) })).text(); } catch (e) { inspect = String(e); }
fs.writeFileSync(path.join(OUT, "taps.json"), JSON.stringify({ appUrl: LINK, done: true, rows, inspectAfter: inspect }, null, 2));
log("DONE", rows.filter((r) => r.pass).length + "/" + rows.length, "passed; inspect:", inspect?.slice(0, 140));
ws.close();
process.exit(0);
