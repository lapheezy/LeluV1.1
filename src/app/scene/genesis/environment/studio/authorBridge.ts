/** Connects LÉLU's author (core, no browser) to what only the app has: the isolated preview and the picture reader. */
import EnvironmentRegistry from "../../../../../core/environment/EnvironmentRegistry";
import VisualAuthor, { setVisualTester } from "../../../../../core/environment/VisualAuthor";
import { studyReport } from "../../../../../core/environment/VisualTools";
import type { ToolExecutionResult } from "../../../../../core/tools/ToolDispatcher";

/** Mounted once for the session. The preview itself loads only when she first designs something. */
export function connectAuthor(): () => void {
  setVisualTester(async (d, o) => (await import("./isolatedPreview")).tryInIsolation(d, o));
  const stop = VisualAuthor.watchDecisions();
  return () => { stop(); setVisualTester(null); };
}

export async function designFromPicture(from: { reference?: string; url?: string; src?: string; blob?: Blob }, name: string): Promise<ToolExecutionResult> {
  const { pictureToEnvironment } = await import("./pictureToEnvironment");
  let blob = from.blob;
  if (from.reference) {
    const { getReference } = await import("../../../worlds/referenceLibrary"), e = await getReference(from.reference);
    if (!e || e.status !== "usable") return { ok: false, content: "That reference has no usable picture on this machine." };
    blob = await (await fetch(e.url)).blob();
  } else if (from.url) {
    const r = await fetch(from.url).catch(() => null);
    if (!r?.ok) return { ok: false, content: "That picture could not be read from here; its site may not allow it. Save it and import the file instead." };
    blob = await r.blob();
  }
  const made = await pictureToEnvironment({ blob, src: from.src, name: name.slice(0, 40), id: EnvironmentRegistry.freeId(name) }, () => {});
  const r = await VisualAuthor.design({ concept: `built from the picture "${name}"`, name: name.slice(0, 40), from: { ...made.definition, origin: "image" } });
  return { ok: r.ok, content: `${studyReport(r.study)}\nFrom the picture: ${made.decisions.join("; ")}.`, data: { study: r.study.id, environment: r.study.environment, proposalId: r.study.proposalId } };
}
