/** One real Neko tab per widget view: opened, kept, fronted, closed and capped in the one Chromium. */
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { createNekoTabs } from "../plugins/nekoTabs.ts";
import { readHeadings } from "../plugins/pageHeadings.ts";

/** Chromium's target list as its DevTools endpoint serves it. */
function chromium() {
  let made = 0;
  const pages: Array<{ id: string; type: string; url: string; title: string }> = [{ id: "shared", type: "page", url: "https://shared.example/", title: "Shared" }];
  const activated: string[] = [];
  const broken = new Set<string>();
  const fetchImpl = (async (input: string) => {
    const url = String(input);
    const action = /\/json\/(new|activate|close|list)[/?]?(.*)$/.exec(url)!;
    if (action[1] === "new") {
      const page = { id: `t${(made += 1)}`, type: "page", url: broken.has(action[2]) ? "chrome-error://chromewebdata/" : action[2], title: `Page &amp; ${new URL(action[2]).hostname}` };
      pages.unshift(page);
      return Response.json(page);
    }
    if (action[1] === "activate") activated.push(action[2]);
    if (action[1] === "close") pages.splice(pages.findIndex((page) => page.id === action[2]), 1);
    return action[1] === "list" ? Response.json(pages) : new Response("ok");
  }) as unknown as typeof fetch;
  return { pages, activated, broken, fetchImpl };
}

function setup(maxTabs = 12) {
  const browser = chromium();
  const frameFile = path.join(mkdtempSync(path.join(tmpdir(), "neko-frame-")), "frame.jpg");
  let clock = 0;
  const tabs = createNekoTabs({ fetchImpl: browser.fetchImpl, wait: async (ms) => { clock += ms; }, now: () => (clock += 1), maxTabs });
  const show = (picture: string) => writeFileSync(frameFile, picture);
  const open = (key: string, url: string, extra: { front?: boolean; reload?: boolean } = {}) => tabs.open("http://cdp", { key, url, front: extra.front ?? true, reload: extra.reload ?? false, frameFile });
  show("first");
  return { ...browser, tabs, open, show, frameFile };
}

test("two widgets browse two pages in the same Neko without replacing each other", async () => {
  const { open, pages, tabs } = setup();
  const a = await open("news:1", "https://a.example/");
  const b = await open("browser:1", "https://b.example/");
  assert.equal(a.ok && b.ok, true);
  assert.equal(a.title, "Page & a.example", "the title is text, not HTML");
  assert.deepEqual(pages.map((page) => page.url).sort(), ["https://a.example/", "https://b.example/", "https://shared.example/"]);
  assert.equal(tabs.owns("t1") && tabs.owns("t2"), true);
  assert.equal(tabs.owns("shared"), false, "the Browser window's own page is not a widget's");
});

test("coming back to a tab brings the open page to the front instead of loading it again", async () => {
  const { open, pages, activated } = setup();
  await open("w:1", "https://a.example/");
  await open("w:2", "https://b.example/");
  const back = await open("w:1", "https://a.example/");
  assert.equal(back.reused, true);
  assert.equal(activated.at(-1), "t1");
  assert.equal(pages.length, 3);
});

test("a timer refresh does not take the screen from the tab in use", async () => {
  const { open, activated } = setup();
  await open("w:1", "https://a.example/");
  const before = activated.length;
  const quiet = await open("w:1", "https://a.example/", { front: false });
  assert.equal(quiet.ok, true);
  assert.equal(activated.length, before, "an open tab is only read");
  const other = await open("w:2", "https://b.example/", { front: false });
  assert.equal(other.front, false);
  assert.equal(activated.at(-1), "t1", "the person's tab is back on screen");
});

test("only the tab on Neko's screen is live; the other keeps its own last picture", async () => {
  const { open, show, tabs, frameFile } = setup();
  show("picture of a");
  await open("w:1", "https://a.example/");
  show("picture of a, scrolled");
  const second = open("w:2", "https://b.example/");
  await second;
  show("picture of b");
  const a = tabs.frame("w:1", frameFile)!;
  const b = tabs.frame("w:2", frameFile)!;
  assert.deepEqual([a.live, String(a.jpeg)], [false, "picture of a, scrolled"]);
  assert.deepEqual([b.live, String(b.jpeg)], [true, "picture of b"]);
  tabs.sharedPageIsInFront();
  assert.equal(tabs.frame("w:2", frameFile)!.live, false, "the Browser window owns the screen now");
});

test("a page that does not load is reported and leaves no tab behind", async () => {
  const { open, broken, pages, tabs } = setup();
  broken.add("https://down.example/");
  const result = await open("w:1", "https://down.example/");
  assert.equal(result.ok, false);
  assert.match(result.detail, /error page/);
  assert.equal(pages.length, 1);
  assert.equal(tabs.targetOf("w:1"), undefined);
});

test("browsing has no end: past the cap the oldest tab closes and opens again when wanted", async () => {
  const { open, tabs, pages } = setup(3);
  for (let n = 1; n <= 8; n += 1) assert.equal((await open(`w:${n}`, `https://site${n}.example/`)).ok, true);
  assert.equal(tabs.list().length, 3);
  assert.equal(pages.length, 4, "three widget tabs and the shared page");
  const again = await open("w:1", "https://site1.example/");
  assert.deepEqual([again.ok, again.reused], [true, false]);
});

test("closing a widget's tab closes the page, and never Chromium's last one", async () => {
  const { open, tabs, pages } = setup();
  await open("w:1", "https://a.example/");
  pages.splice(pages.findIndex((page) => page.id === "shared"), 1);
  assert.equal(await tabs.close("http://cdp", "w:1").catch(() => "blank page refused"), true);
  assert.equal(pages.length, 1);
  assert.equal(await tabs.close("http://cdp", "w:1"), false);
});

test("headlines come from the page's own headings, with their links and printed times", () => {
  const html = `<h2>World</h2>
    <a href="/news/1"><div><h2>Leaders meet in the capital &amp; agree a plan</h2><p>Summary</p><span>2 hrs ago</span></div></a>
    <h3><a href="https://other.example/2">A second story with enough words to be one</a></h3>
    <script>"<h2>Not a headline because it is only script text</h2>"</script>
    <h2>Leaders meet in the capital &amp; agree a plan</h2>`;
  assert.deepEqual(readHeadings(html, "https://news.example/front"), [
    { title: "Leaders meet in the capital & agree a plan", url: "https://news.example/news/1", time: "2 hrs ago" },
    { title: "A second story with enough words to be one", url: "https://other.example/2", time: undefined },
  ]);
});
