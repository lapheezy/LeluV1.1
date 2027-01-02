/**
 * One real browser, one tab per order (plugins/nekoLanes.ts), against a fake
 * DevTools endpoint that speaks the real protocol over a real socket.
 *
 *   · two orders each keep their own tab and work at the same time
 *   · closing one order's tab leaves the other's alone, and never the last tab
 *   · a page that asks for a human check is reported, not read
 *   · a private address is refused before and after opening
 *   · a fifth order is told the tabs are taken
 */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import http from "node:http";
import type { AddressInfo, Socket } from "node:net";
import test from "node:test";

import { MAX_LANES, NekoLanes, looksBlocked, unwrapResultUrl } from "../plugins/nekoLanes";

interface Page { title: string; text: string; lands?: string }
interface Tab { id: string; url: string; typed: string; top?: number }

const LONG = "A mid-drive motor keeps its torque on a steep hill because it uses the gears. ".repeat(6);

function frame(text: string): Buffer {
  const body = Buffer.from(text);
  const head = body.length < 126 ? Buffer.from([0x81, body.length]) : Buffer.from([0x81, 126, body.length >> 8, body.length & 255]);
  return Buffer.concat([head, body]);
}

/** Whole client frames in the buffer; what is left over waits for more. */
function unframe(data: Buffer): { texts: string[]; rest: Buffer } {
  const texts: string[] = [];
  for (;;) {
    if (data.length < 6) break;
    let size = data[1] & 127;
    let at = 2;
    if (size === 126) { size = data.readUInt16BE(2); at = 4; }
    if (data.length < at + 4 + size) break;
    const mask = data.subarray(at, at + 4);
    const body = Buffer.from(data.subarray(at + 4, at + 4 + size).map((byte, i) => byte ^ mask[i % 4]));
    if ((data[0] & 15) === 1) texts.push(body.toString());
    data = data.subarray(at + 4 + size);
  }
  return { texts, rest: data };
}

async function fakeBrowser(pages: Record<string, Page>, slowMs = 0) {
  const tabs = new Map<string, Tab>([["person", { id: "person", url: "https://person.example/", typed: "" }]]);
  const sockets = new Set<Socket>();
  const open: number[] = [];
  let inside = 0;
  let seq = 0;
  let base = "";
  const describe = (tab: Tab) => ({ id: tab.id, type: "page", url: tab.url, webSocketDebuggerUrl: `${base.replace("http", "ws")}/tab/${tab.id}` });
  const answer = (tab: Tab, method: string, params: Record<string, unknown>): unknown => {
    if (method === "Page.navigate") {
      const url = String(params.url);
      tab.url = pages[url]?.lands ?? url;
      return {};
    }
    if (method === "Input.insertText") { tab.typed = String(params.text); return {}; }
    if (method === "Input.dispatchKeyEvent") {
      if (params.type === "keyDown") tab.url = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(tab.typed)}`;
      return {};
    }
    if (method === "Page.captureScreenshot") return { data: Buffer.from(`picture of ${tab.url}`).toString("base64") };
    if (method === "Runtime.evaluate") {
      const code = String(params.expression);
      if (code === "JSON.stringify(location.href)") return { result: { value: JSON.stringify(tab.url) } };
      if (code.includes("i.focus()")) return { result: { value: "true" } };
      if (code.includes("scrollBy")) {
        tab.top = Math.min(1400, (tab.top ?? 0) + 60); // a page of 2000 in a window of 600
        return { result: { value: JSON.stringify({ top: tab.top, height: 2000, end: tab.top >= 1400 }) } };
      }
      const results = tab.url.includes("?q=");
      const page = pages[tab.url] ?? Object.values(pages).find((item) => item.lands === tab.url) ?? { title: "Results", text: LONG };
      const links = results ? [{ url: `https://duckduckgo.com/l/?uddg=${encodeURIComponent(`https://site.example/${tab.typed}`)}`, title: tab.typed, snippet: "" }] : [];
      return { result: { value: JSON.stringify({ url: tab.url, title: page.title, text: page.text, ready: "complete", links }) } };
    }
    return {};
  };
  const server = http.createServer((req, res) => {
    const [, , verb, id] = (req.url ?? "").split(/[/?]/);
    let body: unknown = {};
    if (verb === "list") body = [...tabs.values()].map(describe);
    if (verb === "new") {
      seq += 1;
      const tab = { id: `t${seq}`, url: "about:blank", typed: "" };
      tabs.set(tab.id, tab);
      body = describe(tab);
    }
    if (verb === "close") tabs.delete(id);
    res.end(JSON.stringify(body));
  });
  server.on("upgrade", (req, socket: Socket) => {
    const tab = tabs.get((req.url ?? "").split("/").pop()!)!;
    sockets.add(socket);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash("sha1").update(`${req.headers["sec-websocket-key"]}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest("base64")}\r\n\r\n`);
    let rest: Buffer = Buffer.alloc(0);
    socket.on("error", () => undefined);
    socket.on("data", (chunk: Buffer) => {
      const read = unframe(Buffer.concat([rest, chunk]));
      rest = read.rest;
      for (const text of read.texts) {
        const { id, method, params } = JSON.parse(text);
        const slow = method === "Page.navigate" ? slowMs : 0;
        if (slow) { inside += 1; open.push(inside); }
        setTimeout(() => {
          if (slow) inside -= 1;
          if (!socket.destroyed) socket.write(frame(JSON.stringify({ id, result: answer(tab, method, params ?? {}) })));
        }, slow);
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    tabs, base: () => base, mostAtOnce: () => Math.max(0, ...open),
    close: () => { for (const socket of sockets) socket.destroy(); server.closeAllConnections(); return new Promise<void>((resolve) => server.close(() => resolve())); },
  };
}

const anyUrl = async () => undefined;

test("two orders each keep their own tab, and work at the same time", async () => {
  const browser = await fakeBrowser({ "https://bikes.example/": { title: "Bikes", text: LONG }, "https://solar.example/": { title: "Solar", text: LONG } }, 120);
  try {
    const lanes = new NekoLanes(browser.base, anyUrl);
    const [bikes, solar] = await Promise.all([lanes.run("bikes", "open", { url: "https://bikes.example/" }), lanes.run("solar", "open", { url: "https://solar.example/" })]);
    assert.equal(bikes.title, "Bikes");
    assert.equal(solar.title, "Solar");
    assert.equal(browser.mostAtOnce(), 2, "one order waited for the other");
    assert.equal(lanes.targets().size, 2);
    assert.equal(browser.tabs.get("person")!.url, "https://person.example/", "the person's own tab was used");
    assert.match(lanes.shot(bikes.shot!)!.toString(), /bikes\.example/, "the picture is of another page");

    await lanes.run("bikes", "close", {});
    assert.deepEqual(lanes.list(), ["solar"]);
    assert.ok([...browser.tabs.values()].some((tab) => tab.url === "https://solar.example/"), "closing one order closed the other's page");
  } finally { await browser.close(); }
});

test("a search is typed into the page and its results are the sites themselves", async () => {
  const browser = await fakeBrowser({});
  try {
    const reply = await new NekoLanes(browser.base, anyUrl).run("a", "search", { query: "quiet keyboards" });
    assert.equal(reply.ok, true);
    assert.equal(reply.engine, "DuckDuckGo");
    assert.deepEqual(reply.links?.map((link) => link.url), ["https://site.example/quiet keyboards"]);
  } finally { await browser.close(); }
});

test("a page that asks for a human check is reported, and its text is not used", async () => {
  const browser = await fakeBrowser({ "https://wall.example/": { title: "Just a moment...", text: "Verify you are human by completing the action below. ".repeat(3) } });
  try {
    const reply = await new NekoLanes(browser.base, anyUrl).run("a", "open", { url: "https://wall.example/" });
    assert.equal(reply.ok, false);
    assert.equal(reply.status, "blocked");
    assert.equal(reply.text, "");
    assert.match(reply.error!, /human check/);
  } finally { await browser.close(); }
});

test("private addresses are refused, also when a public page leads there", async () => {
  const browser = await fakeBrowser({ "https://public.example/": { title: "Router", text: LONG, lands: "http://192.168.1.1/" } });
  try {
    const real = new NekoLanes(browser.base);
    assert.equal((await real.run("a", "open", { url: "http://127.0.0.1:4173/" })).ok, false);
    assert.equal(browser.tabs.size, 1, "a tab was opened for a private address");
    const lanes = new NekoLanes(browser.base, async (url) => { if (url.includes("192.168.")) throw new Error("private address"); });
    const reply = await lanes.run("a", "open", { url: "https://public.example/" });
    assert.equal(reply.ok, false);
    assert.equal(reply.text, undefined);
  } finally { await browser.close(); }
});

test("one order more than there are tabs is told so, and the last tab is never closed", async () => {
  const browser = await fakeBrowser({});
  try {
    const lanes = new NekoLanes(browser.base, anyUrl);
    for (let i = 0; i < MAX_LANES; i += 1) assert.equal((await lanes.run(`o${i}`, "open", { url: `https://${i}.example/` })).ok, true);
    assert.match((await lanes.run("more", "open", { url: "https://more.example/" })).error!, /in use/);
    browser.tabs.delete("person");
    for (let i = 0; i < MAX_LANES; i += 1) await lanes.run(`o${i}`, "close", {});
    assert.equal(browser.tabs.size, 1, "Chromium quits with its last tab");
  } finally { await browser.close(); }
});

test("she moves down a page in small steps, stands still when told, and goes on from there", async () => {
  const browser = await fakeBrowser({ "https://bikes.example/": { title: "Bikes", text: LONG } });
  try {
    const lanes = new NekoLanes(browser.base, anyUrl);
    await lanes.run("bikes", "open", { url: "https://bikes.example/" });
    const first = await lanes.run("bikes", "scroll", {});
    assert.deepEqual([first.at, first.held], [{ top: 720, height: 2000, end: false }, undefined]);

    const moving = lanes.run("bikes", "scroll", {});
    await new Promise((resolve) => setTimeout(resolve, 250));
    const told = Date.now();
    await lanes.run("bikes", "hold", {});
    const held = await moving;
    assert.equal(held.held, true);
    assert.ok(Date.now() - told < 200, `it took ${Date.now() - told} ms to stop`);
    assert.ok(held.at!.top > 720 && held.at!.top < 1400, `stopped on the way, at ${held.at!.top}`);

    const rest = await lanes.run("bikes", "scroll", {});
    assert.deepEqual([rest.at!.end, rest.held], [true, undefined]);
  } finally { await browser.close(); }
});

test("result links lose the search page's wrapping; refusals are recognised", () => {
  assert.equal(unwrapResultUrl("https://www.bing.com/ck/a?u=a1aHR0cHM6Ly9hLmV4YW1wbGUv"), "https://a.example/");
  assert.equal(unwrapResultUrl("javascript:alert(1)"), null);
  assert.ok(looksBlocked("Access Denied", "You have been blocked."));
  assert.equal(looksBlocked("Best bikes", LONG), null);
});
