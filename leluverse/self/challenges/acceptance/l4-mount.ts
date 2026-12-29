import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const D = "src/app/scene/genesis/";
const read = (f: string) => readFileSync(D + f, "utf8");
test("the module is known, drawn and can be opened", () => {
  assert.match(read("GenesisCore.tsx"), /\|\s*"observatory"[\s\S]{0,400}\|\s*"motion"|\|\s*"motion"[\s\S]{0,400}\|\s*"observatory"/, 'the union in GenesisCore.tsx has "motion"');
  const host = read("GenesisInterface.tsx"); assert.match(host, /const MotionPanel = lazy\(\(\) => import\("\.\/cosmos\/MotionPanel"\)\)/, "the lazy import");
  const table = host.slice(host.indexOf("const MODULE_RENDERERS"), host.indexOf("};", host.indexOf("const MODULE_RENDERERS"))); assert.match(table, /\bmotion: \(\{ onClose \}\) => <MotionPanel onClose=\{onClose\} \/>/, "motion in MODULE_RENDERERS");
  const line = read("GenesisCommandPalette.tsx").split("\n").find((l) => l.includes('id: "open-motion"')) ?? ""; assert.match(line, /label: "Move the Cosmos[^"]*"/, "the command open-motion"); assert.match(line, /openPanel\("motion"\)/);
  assert.match(read("GenesisSettingsPanel.tsx"), /\{ id: "motion", label: "Motion controls", description: "[^"]{10,}" \}/, "the entry in GenesisSettingsPanel.tsx");
  assert.match(read("../../../core/interface/CosmosLanguages.ts"), /^ {2}motion: \{ role: "tools", implementation: "shared" \},$/m, "motion in WINDOW_MATRIX");
});
test("nothing else changed", () => {
  for (const f of ["GenesisCore.tsx", "GenesisInterface.tsx", "GenesisCommandPalette.tsx", "GenesisSettingsPanel.tsx", "../../../core/interface/CosmosLanguages.ts"]) {
    const was = execFileSync("git", ["show", `HEAD:./${D}${f}`], { encoding: "utf8" }).split("\n"), now = read(f).split("\n"); let i = 0; for (const l of now) if (i < was.length && l === was[i]) i += 1;
    assert.equal(i, was.length, `${f}: line ${i + 1} was changed or removed: ${was[i]?.slice(0, 80)}`); assert.ok(now.length - was.length <= 4, `${f} grew by ${now.length - was.length} lines`);
  }
});
