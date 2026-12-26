import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { test } from "node:test";

const DOC = "docs/cosmos/architecture.md";
const text = existsSync(DOC) ? readFileSync(DOC, "utf8") : "";
const sections = new Map(text.split(/^## /m).slice(1).map((s) => [s.split("\n")[0].trim().toLowerCase(), s]));
const TOPICS = ["rendering", "coordinates", "camera", "regions", "simulation", "solar system", "core", "motion"];
const section = (t: string) => [...sections].find(([h]) => h.includes(t))?.[1] ?? "";
const CITE = /`([\w./-]+\.tsx?)#([\w$]+)`/g;

test("every topic has its section, with at least two citations and real content", () => {
  const thin = TOPICS.filter((t) => section(t).length < 500 || [...section(t).matchAll(CITE)].length < 2);
  assert.deepEqual(thin, [], "sections that are missing, shorter than 500 characters, or cite fewer than two sources");
});
test("every citation names something that is really defined or used in that file", () => {
  const wrong = [...text.matchAll(CITE)].filter(([, f, n]) => !existsSync(f) || !new RegExp(`(?<![\\w$])${n.replace(/\$/g, "\\$")}(?![\\w$])`).test(readFileSync(f, "utf8"))).map((m) => m[0]);
  assert.deepEqual([...new Set(wrong)], [], "citations that do not resolve");
});
test("it covers the source broadly", () => {
  const files = new Set([...text.matchAll(CITE)].map((m) => m[1]));
  assert.ok(files.size >= 10, `only ${files.size} different files are cited; at least 10 are needed`);
  const must = ["CosmosLayer.tsx", "SolarSystem.tsx", "CosmosVisuals.tsx", "LivingRegions.tsx", "livingCosmos.ts"].filter((m) => ![...files].some((f) => f.endsWith(m)));
  assert.deepEqual(must, [], "files that must be cited and are not");
});
test("the dependency lines are true", () => {
  const lines = [...section("dependencies").matchAll(/`([\w./-]+\.tsx?)`\s*->\s*`([\w./-]+\.tsx?)`/g)].map((m) => [m[1], m[2]]);
  assert.ok(lines.length >= 8, `${lines.length} dependency lines; at least 8 are needed`);
  const wrong = lines.filter(([a, b]) => !existsSync(a) || !statSync(a).isFile() || !existsSync(b) || !new RegExp(`(?:from|import)\\s*\\(?["'][^"']*/${b.split("/").at(-1)!.replace(/\.tsx?$/, "")}(?:\\.tsx?)?["']`).test(readFileSync(a, "utf8"))).map((l) => l.join(" -> "));
  assert.deepEqual(wrong, [], "lines where the first file does not import the second (use full paths from src/)");
  assert.ok(section("risks").length > 200, "the Risks section says too little");
});
