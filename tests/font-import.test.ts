/** Importing a font file (Mission 47.1): read from real files, refused when it should be, carried by the environment. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { BUILTIN_ENVIRONMENTS } from "../src/core/environment/worlds";
import { fontFaceCss, validateCustomFont } from "../src/core/interface/FontLibrary";
import { readFontFile } from "../src/core/interface/fontFile";
import ImportedFonts from "../src/core/interface/ImportedFonts";
import InterfaceOrchestrator from "../src/core/interface/InterfaceOrchestrator";

const K = "node_modules/katex/dist/fonts/";
const file = (p: string) => new Uint8Array(readFileSync(p));

test("TTF and WOFF give the same family, weight and style; WOFF2 says it only knows the file name", async () => {
  const ttf = await readFontFile(file(`${K}KaTeX_Main-BoldItalic.ttf`), "a.ttf"), woff = await readFontFile(file(`${K}KaTeX_Main-BoldItalic.woff`), "a.woff");
  assert.equal(ttf.family, "KaTeX_Main");
  assert.deepEqual([ttf.weight, ttf.style, ttf.format, ttf.complete], [700, "italic", "ttf", true]);
  assert.deepEqual([woff.family, woff.weight, woff.style, woff.format], ["KaTeX_Main", 700, "italic", "woff"]);
  const w2 = await readFontFile(file(`${K}KaTeX_Main-BoldItalic.woff2`), "KaTeX_Main-BoldItalic.woff2");
  assert.deepEqual([w2.weight, w2.style, w2.complete], [700, "italic", false]);
  await assert.rejects(readFontFile(new TextEncoder().encode("<html>not a font</html>".repeat(9)), "x.ttf"), /not a WOFF2/);
});

test("a licence is required, a local file is allowed, any other address is not", () => {
  assert.ok(validateCustomFont({ family: "Mine", url: "img:made-abc123", licence: "user-owned" }).font);
  assert.match(validateCustomFont({ family: "Mine", url: "img:made-abc123", licence: "" }).error!, /licence/);
  assert.ok(validateCustomFont({ family: "Mine", url: "http://x.test/a.ttf", licence: "MIT" }).error);
  assert.ok(validateCustomFont({ family: "Mine", url: "javascript:1", licence: "MIT" }).error);
});

test("weights of one family are kept together, a missing file draws the fallback, and the environment brings its font", () => {
  ImportedFonts.add({ family: "Harbour", url: "img:made-reg1", licence: "OFL-1.1", weight: "400" });
  const f = ImportedFonts.add({ family: "Harbour", url: "img:made-bold", licence: "OFL-1.1", weight: "700" }).font!;
  assert.equal(ImportedFonts.list().length, 1);
  assert.equal(f.faces?.length, 1);
  assert.equal(fontFaceCss(f), "", "without a resolved file nothing is declared");
  assert.equal(fontFaceCss(f, (u) => `blob:${u}`).split("@font-face").length, 3);
  const o = InterfaceOrchestrator.getInstance(), ocean = structuredClone(BUILTIN_ENVIRONMENTS[0]);
  ocean.typography.heading = f.id;
  assert.ok(o.applyDirect({ description: "Use my font", definition: ocean }).ok);
  const live = o.view().live;
  assert.equal(live.tokens.typography.headingFont, f.id);
  assert.equal(live.customFonts[0].family, "Harbour");
});
