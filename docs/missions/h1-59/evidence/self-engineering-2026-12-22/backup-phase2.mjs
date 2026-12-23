/**
 * Backup round trip, phase 2: change state on the same device profile,
 * restore the phase-1 backup through Settings, compare records, then try
 * four bad files and check that nothing is written.
 */
import { chromium } from "playwright";
import { writeFileSync, readFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const OUT = "docs/missions/h1-59/evidence/self-engineering-2026-12-22";
const PROFILE = "/tmp/lelu-backup-profile";
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const out = { steps: [], errors: [] };
const LAUNCH = {
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  acceptDownloads: true,
  args: ["--no-sandbox", "--enable-unsafe-swiftshader", "--use-gl=angle", "--use-angle=swiftshader", "--enable-precise-memory-info"],
  userAgent:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
};
let ctx = await chromium.launchPersistentContext(PROFILE, LAUNCH);
let page = ctx.pages()[0] ?? (await ctx.newPage());
function attach(p) {
  page = p;
  page.on("pageerror", (e) => out.errors.push(String(e)));
}
await attach(page);
await page.goto(BASE, { waitUntil: "domcontentloaded" });
await page.waitForTimeout(6500);
async function openFresh() {
  await ctx.close().catch(() => {});
  ctx = await chromium.launchPersistentContext(PROFILE, LAUNCH);
  const fresh = ctx.pages()[0] ?? (await ctx.newPage());
  attach(fresh);
  await fresh.goto(BASE, { waitUntil: "domcontentloaded" });
  await fresh.waitForTimeout(6500);
}

async function closeAll() {
  for (let i = 0; i < 4; i += 1) {
    const c = page.locator('button[aria-label^="Close "]:visible').first();
    if (await c.count()) { await c.click({ force: true }).catch(() => {}); await page.waitForTimeout(700); } else break;
  }
  await page.waitForTimeout(700);
}

const readState = () =>
  page.evaluate(async () => {
    const local = {};
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith("lelu.")) local[k] = localStorage.getItem(k);
    }
    const memories = await new Promise((resolve) => {
      const req = indexedDB.open("lelu-memory", 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains("memories")) req.result.createObjectStore("memories", { keyPath: "id" });
      };
      req.onerror = () => resolve({ error: String(req.error) });
      req.onsuccess = () => {
        const db = req.result;
        try {
          const tx = db.transaction("memories", "readonly");
          const all = tx.objectStore("memories").getAll();
          all.onsuccess = () => { resolve(all.result ?? []); db.close(); };
          all.onerror = () => { resolve({ error: String(all.error) }); db.close(); };
        } catch (e) { resolve({ error: String(e) }); db.close(); }
      };
    });
    return { local, memories };
  });

async function radial(top, child) {
  let orb = null;
  for (let i = 0; i < 6; i += 1) {
    const close = page.locator('button[aria-label^="Close "]:visible').first();
    if (await close.count()) { await close.click({ force: true }).catch(() => {}); await page.waitForTimeout(700); continue; }
    const enh = page.locator('button[aria-label^="Environments"]:visible').first();
    if (await enh.count()) { orb = enh; break; }
    const core = page.locator('button[data-testid="lsn-orb"]:visible').first();
    if (await core.count()) { orb = core; break; }
    const min = page.locator('button[aria-label="Minimize Genesis"]:visible').first();
    if (await min.count()) { await min.click({ force: true }).catch(() => {}); await page.waitForTimeout(550); continue; }
    const back = page.locator('button[aria-label="Return to the core"]:visible').first();
    if (await back.count()) { await back.click({ force: true }).catch(() => {}); await page.waitForTimeout(1500); continue; }
    break;
  }
  if (!orb) return { ok: false, why: "no orb", labels: await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.getAttribute("aria-label")).filter(Boolean).slice(0, 25)) };
  await orb.click({ force: true });
  await page.waitForTimeout(900);
  let item = page.locator(`[data-lelu-radial-menu] button[aria-label="${top}"]:visible`).first();
  if (!(await item.count())) item = page.locator(`[data-lelu-radial-menu] button[aria-label^="${top}"]:visible`).first();
  if (!(await item.count())) return { ok: false, why: `no radial ${top}` };
  await item.click({ force: true });
  await page.waitForTimeout(900);
  if (child) {
    let sub = page.locator(`[data-lelu-radial-menu] button[aria-label="${child}"]:visible`).first();
    if (!(await sub.count())) sub = page.locator(`[data-lelu-radial-menu] button[aria-label^="${child}"]:visible`).first();
    for (let i = 0; i < 10 && !(await sub.count()); i += 1) {
      await page.waitForTimeout(300);
      sub = page.locator(`[data-lelu-radial-menu] button[aria-label="${child}"]:visible`).first();
      if (!(await sub.count())) sub = page.locator(`[data-lelu-radial-menu] button[aria-label^="${child}"]:visible`).first();
    }
    if (!(await sub.count())) return { ok: false, why: `no radial child ${child}` };
    await sub.click({ force: true });
    await page.waitForTimeout(1700);
  }
  return { ok: true };
}
async function openSettings() {
  const did = await radial("Settings", "Settings");
  const found = (await page.locator("[data-settings-section]").count()) > 0;
  if (found) {
    const dataNav = page.getByRole("button", { name: /^\s*Data\s*$/i }).first();
    if (await dataNav.isVisible().catch(() => false)) { await dataNav.click({ force: true }); await page.waitForTimeout(600); }
  }
  return { did, found };
}

// ---------- 0. The backup and the state before it ----------
const backupRaw = readFileSync(`${OUT}/backup-export.json`, "utf8");
const backup = JSON.parse(backupRaw);
const s1 = JSON.parse(readFileSync(`${OUT}/backup-state-before.json`, "utf8"));
out.backup = { counts: backup.counts, checksum: backup.checksum, createdAt: backup.createdAt };
out.steps.push({ step: "loaded", hasBaseChat: (await readState()).local["lelu.persistence.multichat.workspace.v1"]?.includes("BACKUP-BASE-CHAT-4471") });
for (let i = 0; i < 4; i += 1) {
  const c = page.locator('button[aria-label^="Close "]:visible').first();
  if (await c.count()) { await c.click({ force: true }).catch(() => {}); await page.waitForTimeout(700); } else break;
}
await page.waitForTimeout(800);

// ---------- 1. Change state: creative object (add a pendant beside the chair) ----------
if (!(await page.locator('button[aria-label="Chat controls"]:visible').count())) {
  await radial("Cosmos", null);
  await page.waitForTimeout(1800);
}
if (!(await page.locator('button[aria-label="Chat controls"]:visible').count())) {
  await openFresh();
  for (let i = 0; i < 4; i += 1) {
    const c = page.locator('button[aria-label^="Close "]:visible').first();
    if (await c.count()) { await c.click({ force: true }).catch(() => {}); await page.waitForTimeout(700); } else break;
  }
}
await page.locator('button[aria-label="Chat controls"]:visible').first().click({ force: true });
await page.waitForTimeout(900);
await page.locator('button[data-open="creative"]:visible').first().click({ force: true });
await page.waitForTimeout(2500);
await page.evaluate(() => document.querySelectorAll('[data-lelu-action="build-pendant"]').forEach((b) => b.click()));
await page.waitForTimeout(4500);
const creativeAfter = await page.evaluate(() => {
  const parsed = JSON.parse(localStorage.getItem("lelu.creative.objects.v1") || "null");
  return (parsed?.objects ?? []).map((o) => ({ id: o.id, name: o.name, parts: o.parts?.length }));
});
out.steps.push({ step: "creative-after", objects: creativeAfter });
log("creative-after", JSON.stringify(creativeAfter).slice(0, 200));
await page.screenshot({ path: `${OUT}/backup-5-creative-after.png`, timeout: 7000 }).catch(() => {});

// ---------- 2. Change state: project ----------
await openFresh();
const rWork = await radial("Work", "Workspace");
await page.waitForTimeout(2500);
let projectAfter = { radial: rWork, found: false };
if (await page.getByText(/Create project/i).first().count()) {
  const inp = page.locator('input[placeholder="Project name"], input[type=text]:visible').first();
  await inp.fill("AFTER-BACKUP-PROJ-22").catch(() => {});
  await page.waitForTimeout(400);
  await page.getByText(/Create project/i).first().click({ force: true });
  await page.waitForTimeout(2800);
  projectAfter.found = (await page.evaluate(() => localStorage.getItem("lelu.projects.v1") || "")).includes("AFTER-BACKUP-PROJ-22");
  projectAfter.projects = await page.evaluate(() => JSON.parse(localStorage.getItem("lelu.projects.v1") || "[]").map((p) => p.name));
}
out.steps.push({ step: "project-after", ...projectAfter });
log("project-after", JSON.stringify(projectAfter).slice(0, 240));
await page.screenshot({ path: `${OUT}/backup-5-project-after.png`, timeout: 7000 }).catch(() => {});

// ---------- 3. Change state: chat message (and the memories the turn learns) ----------
await openFresh();
await closeAll();
let chatAfter = { found: false };
if (!(await page.locator('textarea[aria-label="Message LÉLU"]:visible').count())) {
  await radial("Cosmos", null);
  await page.waitForTimeout(2000);
}
let ta = page.locator('textarea[aria-label="Message LÉLU"]:visible').first();
chatAfter.composer = await ta.count();
if (await ta.count()) {
  await ta.click({ force: true });
  await ta.fill("AFTER-BACKUP-CHAT-8820");
  await page.locator('button[aria-label="Send to LÉLU"]:visible').first().click({ force: true });
  await page.waitForFunction(() => (document.body.innerText || "").includes("AFTER-BACKUP-CHAT-8820"), { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(5000);
  chatAfter.found = (await page.locator("body").innerText()).includes("AFTER-BACKUP-CHAT-8820");
}
out.steps.push({ step: "chat-after", ...chatAfter });
log("chat-after", chatAfter);
await page.screenshot({ path: `${OUT}/backup-5-chat-after.png`, timeout: 7000 }).catch(() => {});

// ---------- 4. Change state: delete one memory through the Memory panel ----------
await openFresh();
await closeAll();
let memoryDelete = { panelOpened: false, deleted: false };
const pal = await radial("Search", "Search everything");
if (pal.ok) {
  await page.waitForTimeout(900);
  const input = page.locator('[role=dialog] input:visible, input[placeholder*="Search" i]:visible, input[aria-label*="search" i]:visible').first();
  if (await input.count()) {
    await input.fill("memory");
    await page.waitForTimeout(800);
    await page.getByText("Open memory", { exact: false }).first().click({ force: true });
    await page.waitForTimeout(2200);
    memoryDelete.panelOpened = (await page.locator("[data-settings-section]").count()) === 0 && (await page.locator('button[aria-label^="Delete memory:"]:visible').count()) > 0;
    const del = page.locator('button[aria-label^="Delete memory:"]:visible').first();
    memoryDelete.deletedMemoryLabel = await del.getAttribute("aria-label").catch(() => null);
    if (await del.count()) {
      await del.click({ force: true });
      await page.waitForTimeout(700);
      const confirm = page.getByRole("button", { name: /Confirm delete/i }).first();
      if (await confirm.count()) { await confirm.click({ force: true }); await page.waitForTimeout(3000); }
      memoryDelete.deleted = (await page.locator("body").innerText()).includes("Memory deleted");
    }
  }
}
await page.screenshot({ path: `${OUT}/backup-5-memory-panel.png`, timeout: 7000 }).catch(() => {});
out.steps.push({ step: "memory-delete", ...memoryDelete });
log("memory-delete", JSON.stringify(memoryDelete).slice(0, 220));

// ---------- 5. State after the changes ----------
const s2 = await readState();
const backupBaseIds = s1.memories.filter((m) => m.id.startsWith("lelu-")).map((m) => m.id);
out.afterChanges = {
  keys: Object.keys(s2.local).length,
  memoriesNow: s2.memories.length,
  memoriesAtBackup: s1.memories.length,
  chatHasAfter: (s2.local["lelu.persistence.multichat.workspace.v1"] ?? "").includes("AFTER-BACKUP-CHAT-8820"),
  chatChanged: s2.local["lelu.persistence.multichat.workspace.v1"] !== s1.local["lelu.persistence.multichat.workspace.v1"],
  projectHasAfter: (s2.local["lelu.projects.v1"] ?? "").includes("AFTER-BACKUP-PROJ-22"),
  projectsChanged: s2.local["lelu.projects.v1"] !== s1.local["lelu.projects.v1"],
  creativeChanged: s2.local["lelu.creative.objects.v1"] !== s1.local["lelu.creative.objects.v1"],
  memoryIdsRemoved: s1.memories.filter((m) => !s2.memories.some((x) => x.id === m.id)).length,
  memoryIdsAdded: s2.memories.filter((m) => !s1.memories.some((x) => x.id === m.id)).length,
};
log("afterChanges", JSON.stringify(out.afterChanges));
writeFileSync(`${OUT}/backup-state-after-changes.json`, JSON.stringify({ local: s2.local, memories: s2.memories }, null, 1));

// ---------- 6. Restore the phase-1 backup through Settings ----------
await openFresh();
await closeAll();
const set1 = await openSettings();
out.restoreSettingsOpen = set1;
await page.screenshot({ path: `${OUT}/backup-6-settings-restore.png`, timeout: 7000 }).catch(() => {});
const input = page.locator("input[data-lelu-restore-input]").first();
out.restoreInputCount = await input.count();
if (out.restoreInputCount) {
  await input.setInputFiles(`${OUT}/backup-export.json`);
  await page.waitForTimeout(450);
  out.restoreStatus = await page.locator("[data-lelu-backup-status]").innerText().catch(() => null);
  await page.screenshot({ path: `${OUT}/backup-7-restored-status.png`, timeout: 7000 }).catch(() => {});
  log("restore status:", out.restoreStatus);
  // the app reloads itself about 700 ms after a good restore
  await page.waitForTimeout(7000);
}
const s3 = await readState();
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
out.afterRestore = {
  keys: Object.keys(s3.local).length,
  chatRestored: same(s3.local["lelu.persistence.multichat.workspace.v1"], s1.local["lelu.persistence.multichat.workspace.v1"]),
  chatAfterMarkGone: !(s3.local["lelu.persistence.multichat.workspace.v1"] ?? "").includes("AFTER-BACKUP-CHAT-8820"),
  projectsRestored: same(s3.local["lelu.projects.v1"], s1.local["lelu.projects.v1"]),
  projectAfterGone: !(s3.local["lelu.projects.v1"] ?? "").includes("AFTER-BACKUP-PROJ-22"),
  creativeRestored: same(s3.local["lelu.creative.objects.v1"], s1.local["lelu.creative.objects.v1"]),
  memoriesNow: s3.memories.length,
  backupMemoriesPresent: s1.memories.every((m) => s3.memories.some((x) => x.id === m.id && JSON.stringify(x) === JSON.stringify(m))),
  backupMemoryCount: s1.memories.length,
  baseMemoryIdsBack: backupBaseIds.every((id) => s3.memories.some((x) => x.id === id)),
  afterChangeMemoryStillHere: s2.memories.filter((m) => !s1.memories.some((x) => x.id === m.id)).some((m) => s3.memories.some((x) => x.id === m.id && JSON.stringify(x) === JSON.stringify(m))),
};
log("afterRestore", JSON.stringify(out.afterRestore));
await page.screenshot({ path: `${OUT}/backup-8-after-restore.png`, timeout: 7000 }).catch(() => {});

// ---------- 7. Bad files: clear error, no partial write ----------
const rawText = readFileSync(`${OUT}/backup-export.json`, "utf8");
writeFileSync(`${OUT}/backup-bad-truncated.json`, rawText.slice(0, Math.floor(rawText.length / 2)));
const edited = JSON.parse(rawText);
edited.local["lelu.projects.v1"] = edited.local["lelu.projects.v1"].replace("BACKUP-PROJ-BASE-11", "EVIL-PROJECT-99");
writeFileSync(`${OUT}/backup-bad-edited.json`, JSON.stringify(edited));
writeFileSync(`${OUT}/backup-bad-empty.json`, "");
writeFileSync(`${OUT}/backup-bad-foreign.json`, JSON.stringify({ hello: "world" }));
out.badFiles = [];
await page.waitForTimeout(1000);
for (const [f, label] of [
  ["backup-bad-truncated.json", "truncated"],
  ["backup-bad-edited.json", "edited-value"],
  ["backup-bad-empty.json", "empty"],
  ["backup-bad-foreign.json", "foreign-json"],
]) {
  if (!(await page.locator("input[data-lelu-restore-input]").count())) {
    await openFresh();
    await closeAll();
    await openSettings();
  }
  const before = await readState();
  const inp = page.locator("input[data-lelu-restore-input]").first();
  await inp.setInputFiles(`${OUT}/${f}`);
  await page.waitForTimeout(1800);
  const status = await page.locator("[data-lelu-backup-status]").innerText().catch(() => null);
  const kind = await page.locator("[data-lelu-backup-status]").getAttribute("data-lelu-backup-status").catch(() => null);
  const after = await readState();
  const rec = {
    label,
    kind,
    status,
    chatUnchanged: same(before.local["lelu.persistence.multichat.workspace.v1"], after.local["lelu.persistence.multichat.workspace.v1"]),
    projectsUnchanged: same(before.local["lelu.projects.v1"], after.local["lelu.projects.v1"]),
    creativeUnchanged: same(before.local["lelu.creative.objects.v1"], after.local["lelu.creative.objects.v1"]),
    backupMemoriesUnchanged: s1.memories.every((m) => after.memories.some((x) => x.id === m.id && JSON.stringify(x) === JSON.stringify(m))),
    keyCountBefore: Object.keys(before.local).length,
    keyCountAfter: Object.keys(after.local).length,
  };
  out.badFiles.push(rec);
  log("bad file", label, "->", kind, JSON.stringify(status).slice(0, 150), "chat=", rec.chatUnchanged, "proj=", rec.projectsUnchanged, "creative=", rec.creativeUnchanged, "memories=", rec.backupMemoriesUnchanged);
  await page.screenshot({ path: `${OUT}/backup-9-bad-${label}.png`, timeout: 7000 }).catch(() => {});
}
out.errors = [...new Set(out.errors)].slice(0, 10);
writeFileSync(`${OUT}/backup-roundtrip.json`, JSON.stringify(out, null, 2));
log("PHASE2 DONE");
await ctx.close();
