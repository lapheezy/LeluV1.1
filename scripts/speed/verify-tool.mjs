/**
 * Round 3 tool proof (dev server, same source after the round-3 edits):
 * runs a real harmless tool through the real ToolDispatcher with the
 * registry's own tool name, and checks the result.
 * Start a dev server on 5199 first: npx vite --port 5199 --host 127.0.0.1
 */
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const url = process.argv[2] ?? "http://127.0.0.1:5199/";
const outfile = process.argv[3] ?? "";
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e.message).slice(0, 160)));
await page.goto(url, { waitUntil: "load", timeout: 180000 });
await page.waitForTimeout(8000);
const ran = await page.evaluate(async () => {
  const { dispatchToolCall, toolNameForModel } = await import("/src/core/tools/ToolDispatcher.ts");
  const registry = (await import("/src/core/tools/ToolRegistry.ts")).default.getInstance();
  registry.updateAvailability("project.manage", true);
  const name = toolNameForModel("project.manage");
  const result = await dispatchToolCall({ id: "speed-r3-tool", name, arguments: { action: "list" } }, "speed-round-3");
  return { tool: name, ok: result.ok, content: String(result.content ?? "").slice(0, 300), error: result.error ? String(result.error).slice(0, 300) : null };
});
const result = { toolRun: ran, pageErrors: errors };
console.log(JSON.stringify(result, null, 1));
if (outfile) writeFileSync(outfile, JSON.stringify(result, null, 1));
await browser.close();
