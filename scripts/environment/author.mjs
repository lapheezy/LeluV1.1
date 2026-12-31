/**
 * Demonstration D: ask LÉLU, in the chat, for a new universe. No model key exists here, so this proves her own
 * tools: concept → variants → isolated preview → revision → saved version → a proposal the person decides.
 *   node scripts/environment/author.mjs [prefix] [approve|refuse] ["the request"]
 */
import { choose, closeControls, launch, open, settled, shot, state } from "./lib.mjs";
const [prefix = "d", decision = "approve", request = "Design a new universe: a mushroom forest at midnight"] = process.argv.slice(2);
let failed = 0;
const check = (name, ok, detail = "") => { console.log(`${ok ? "PASS" : "FAIL"} ${name} ${detail}`); if (!ok) failed++; };
const b = await launch();
try {
  const { page, errors } = await open(b);
  const author = () => page.evaluate(async () => (await import("/src/core/environment/VisualAuthor.ts")).default.studies());
  const live = () => page.evaluate(async () => { const v = (await import("/src/core/interface/InterfaceOrchestrator.ts")).default.getInstance().view(); return { id: v.live.environment?.id ?? null, version: v.live.version }; });
  await choose(page, "ocean");
  await closeControls(page);
  await settled(page, "ocean");
  const before = await live();
  await page.evaluate(() => { window.__frames = []; new MutationObserver((l) => { for (const m of l) for (const n of m.addedNodes) if (n.dataset?.isolatedPreview) window.__frames.push(n.dataset.isolatedPreview); }).observe(document.body, { childList: true }); });
  const box = await page.waitForSelector(".ccx textarea, .ccx [contenteditable=true], .ccx input[type=text]");
  await box.click({ force: true });
  await page.keyboard.type(request);
  await page.keyboard.press("Enter");
  const t0 = Date.now();
  for (; Date.now() - t0 < 70000; await page.waitForTimeout(500)) if ((await author()).some((s) => s.outcome !== "saved")) break;
  const s = (await author())[0];
  if (!s) throw new Error("she did not design anything");
  console.log(JSON.stringify({ name: s.name, concept: s.concept, because: s.because, variants: s.variants, revisions: s.revisions, checks: s.checks.map((c) => `${c.ok ? "ok" : "NO"} ${c.from} ${c.id}: ${c.detail}`), lessons: s.lessons, seconds: Math.round((Date.now() - t0) / 1000) }, null, 1));
  check("she built several variants in an isolated preview", s.variants.length >= 3 && s.trialRan && (await page.evaluate(() => window.__frames.length)) >= 3, `${await page.evaluate(() => window.__frames.length)} previews built`);
  check("the preview left nothing behind", (await page.evaluate(() => document.querySelectorAll("[data-isolated-preview]").length)) === 0);
  check("she presented it", s.outcome === "presented", s.outcome);
  const waiting = await live();
  check("the approved environment is untouched while it waits", waiting.id === before.id && waiting.version === before.version, JSON.stringify(waiting));
  await page.waitForTimeout(2500);
  await shot(page, `${prefix}-1-answer`);
  // Out of the conversation, to see what is proposed on the whole app.
  await page.evaluate(() => document.querySelector('[data-chat-home], button[aria-label="Back to the Cosmos"], button[aria-label="Home"], button[aria-label*="Cosmos"]')?.click());
  await settled(page, s.environment.id);
  await page.waitForTimeout(800);
  await shot(page, `${prefix}-2-proposed`);
  const said = await page.evaluate((d) => { const bar = document.querySelector("[data-interface-bar]"), x = [...(bar?.querySelectorAll("button") ?? [])].find((e) => (d === "approve" ? /approve|keep/i : /reject|refuse|no thanks/i).test(e.innerText)); x?.click(); return x?.innerText ?? null; }, decision);
  check("the person decides in the approval bar", !!said, String(said));
  await page.waitForTimeout(1200);
  const after = await live(), studied = (await author())[0];
  if (decision === "approve") check("approved: it is the live environment now", after.id === s.environment.id, JSON.stringify(after));
  else { check("refused: the Ocean is still the live environment", after.id === "ocean", JSON.stringify(after)); await settled(page, "ocean"); }
  check("she remembers the decision", studied.outcome === (decision === "approve" ? "approved" : "rejected"), studied.outcome);
  const learned = await page.evaluate(async () => { const M = (await import("/src/core/selfdev/EngineeringMemory.ts")).default, J = (await import("/src/core/selfdev/DevelopmentJournal.ts")).default; return { memory: M.getInstance().list().filter((m) => m.topic.startsWith("visual-")).map((m) => `${m.outcome}: ${m.summary}`), journal: J.getInstance().latest(10).filter((e) => /^Designed/.test(e.title)).map((e) => e.title) }; });
  console.log(JSON.stringify(learned, null, 1));
  check("what she learned is in her memory and journal", learned.memory.length > 0 && learned.journal.length > 0);
  await page.waitForSelector('[data-interface-bar="applied"]', { state: "detached", timeout: 12000 }).catch(() => {});
  await shot(page, `${prefix}-3-${decision === "approve" ? "kept" : "refused"}`);
  console.log(JSON.stringify(await state(page)));
  check("no page errors", !errors.length, errors.join());
} catch (e) { failed++; console.log("FAIL", String(e).slice(0, 500)); } finally { await b.close(); }
process.exit(failed ? 1 : 0);
