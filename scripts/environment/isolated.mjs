/** The isolated preview judges the six approved worlds: the ruler LELU measures her own designs with has to fit them. */
import { launch, open } from "./lib.mjs";
const ids = process.argv.slice(2).length ? process.argv.slice(2) : ["ocean", "forest", "flower", "crystal", "circuit", "doodle"], b = await launch();
let failed = 0;
try {
  const { page, errors } = await open(b);
  for (const id of ids) {
    const r = await page.evaluate(async (id) => {
      const { tryInIsolation } = await import("/src/app/scene/genesis/environment/studio/isolatedPreview.tsx"), { evaluateEnvironment } = await import("/src/core/environment/evaluate.ts");
      const d = (await import("/src/core/environment/EnvironmentRegistry.ts")).default.get(id), t = await tryInIsolation(d), e = evaluateEnvironment(d, [], t);
      return { trial: t, passed: e.passed, failed: e.checks.filter((c) => !c.ok).map((c) => `${c.id}: ${c.detail}`), score: e.score };
    }, id);
    if (!r.passed) failed++;
    console.log(`${r.passed ? "PASS" : "FAIL"} ${id} ${r.score} ${r.failed.join("; ")} ${JSON.stringify(r.trial)}`);
  }
  if (errors.length) { failed++; console.log("FAIL page errors", errors.join()); }
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 300)); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
