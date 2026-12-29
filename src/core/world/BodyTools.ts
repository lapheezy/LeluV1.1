/**
 * ==========================================================
 * LÉLUVERSE — BODY TOOL (ONE BODY: CORE / EARTH / MERGED)
 *
 * LÉLU's hand on her own body's look. The body is ONE mesh
 * in the Genesis scene; this tool asks the scene store to
 * morph it:
 *
 *   body.mode  risk 0  "core" | "earth" | "merged", or the
 *                      person's own words ("show me the Earth",
 *                      "back to the core", "merge them",
 *                      "Earth and core together")
 *
 * The executor cannot import the scene, so it dispatches the
 * `lelu-set-body-mode` window event that `bodyState.ts` answers.
 * That is the same store the Eagle Eye panel buttons and the
 * chat command parser call, so every path moves one body.
 * ==========================================================
 */

import ToolRegistry, { type ToolDefinition } from "../tools/ToolRegistry";
import type { ToolExecutionResult } from "../tools/ToolDispatcher";
import {
  BODY_MODE_EARTH_MIX,
  BODY_MODE_LABEL,
  BODY_MODES,
  isBodyMode,
  parseBodyModeCommand,
  type BodyMode,
} from "./bodyMode";

interface BodyExecutor {
  id: string;
  parameters: Record<string, unknown>;
  run: (args: Record<string, unknown>) => Promise<ToolExecutionResult>;
}

const str = (args: Record<string, unknown>, key: string) =>
  typeof args[key] === "string" ? (args[key] as string).trim() : "";

const OBJECT = (properties: Record<string, unknown>, required: string[] = []) => ({
  type: "object",
  properties,
  required,
});

export const BODY_TOOLS: ToolDefinition[] = [
  {
    id: "body.mode",
    name: "Core / Earth / Merge Body",
    description:
      "Choose the look of LÉLU's ONE body (her core and the Earth are the same object). \"core\" = her transforming core as always; \"earth\" = the same body as the Earth, with Eagle Eye activity markers on the surface and planes and ships moving round it; \"merged\" = both at once, the Earth surface over and inside the glowing core. Use this for \"show me the Earth\", \"back to the core\", \"merge them\", \"Earth and core together\". Spends nothing.",
    category: "LÉLUVERSE",
    permissions: ["WRITE"],
    riskLevel: 0,
    available: true,
    inputSchema: {
      mode: "core|earth|merged",
      request: "string (the person's own words, if no mode is given)",
    },
    executionRoute: "/api/forge/world",
  } as ToolDefinition,
];

export const BODY_EXECUTORS: BodyExecutor[] = [
  {
    id: "body.mode",
    parameters: OBJECT({
      mode: { type: "string", enum: [...BODY_MODES], description: "core, earth or merged." },
      request: {
        type: "string",
        description: "Or the person's own words (\"show me the Earth\", \"back to the core\", \"merge them\").",
      },
    }),
    run: async (args) => {
      const asked = str(args, "mode").toLowerCase();
      const request = str(args, "request");
      const mode: BodyMode | null = isBodyMode(asked)
        ? asked
        : (parseBodyModeCommand(request) ?? parseBodyModeCommand(asked) ?? parseBodyModeCommand(str(args, "text")));
      if (!mode) {
        return {
          ok: false,
          content: `Which look for the body? Choose one of: ${BODY_MODES.join(", ")} (or say "show me the Earth", "back to the core" or "merge them").`,
        };
      }
      if (typeof window === "undefined") {
        return {
          ok: false,
          content: `The scene is not open in this window, so the body cannot switch to ${BODY_MODE_LABEL[mode]} yet.`,
          data: { mode, earthMix: BODY_MODE_EARTH_MIX[mode] },
        };
      }
      window.dispatchEvent(new CustomEvent("lelu-set-body-mode", { detail: { mode, source: "tool" } }));
      const readout = (window as unknown as { __leluBody?: { mode?: string; earthMix?: number } }).__leluBody;
      const label =
        mode === "earth"
          ? "The body is now the Earth: same object, continents and oceans, with Eagle Eye markers, planes and ships round it."
          : mode === "merged"
            ? "The body is merged: the Earth surface and the glowing LÉLU core together, one turning body."
            : "The body is back to the LÉLU core.";
      return {
        ok: true,
        content: label,
        data: {
          mode,
          earthMix: BODY_MODE_EARTH_MIX[mode],
          storeMode: readout?.mode ?? null,
        },
      };
    },
  },
];

export function registerBodyTools(): void {
  const registry = ToolRegistry.getInstance();
  for (const t of BODY_TOOLS) registry.register(t);
}
