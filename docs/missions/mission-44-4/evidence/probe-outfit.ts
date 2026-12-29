/**
 * Mission 44.4 — diagnostic probe for tests/outfit-switching.test.ts
 * "she changes on her own by occasion, and keeps a look a person chose".
 *
 * Reproduces the fixture exactly and prints the values the failing assertion
 * compares, so the root cause is a measurement rather than a guess.
 *
 * Run: npx tsx docs/missions/mission-44-4/evidence/probe-outfit.ts
 */
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ForgeStore } from "../../../../plugins/forgeStore.ts";
import { MeshyForge } from "../../../../plugins/meshyForge.ts";
import OutfitDirector, { chooseLook } from "../../../../src/core/avatar/OutfitDirector.ts";

const C = "lelu_character";
const root = mkdtempSync(path.join(tmpdir(), "lelu-wardrobe-probe-"));
for (const dir of ["manifests", "generation_logs"]) {
  cpSync(path.join(process.cwd(), "leluverse/assets/characters", C, dir), path.join(root, "characters", C, dir), { recursive: true });
}
const forge = new MeshyForge({ store: new ForgeStore(root), readEnv: () => undefined } as never);
const client = {
  wardrobe: async (c: string) => forge.wardrobeView(c),
  dress: async (c: string, input: { look?: string | null }) => forge.dressOutfit(c, input) as never,
};

let t = Date.UTC(2026, 10, 19, 12);
const director = new OutfitDirector(client, C, () => t);
const view = await client.wardrobe(C);
console.log("currentLook:", view.currentLook);
console.log("looks:", view.looks.map((l: { id: string; file: string | null }) => `${l.id}:${l.file ? "file" : "no-file"}`).join(", "));
const looks = (await director.available()).looks;
console.log("available:", looks.join(", "));
console.log("chooseLook({hour:23}):", JSON.stringify(chooseLook({ hour: 23 }, looks)));
const night = await director.tick({ hour: 23 });
console.log("tick:", JSON.stringify(night));
const after = await client.wardrobe(C);
console.log("currentLook after:", after.currentLook);
rmSync(root, { recursive: true, force: true });
