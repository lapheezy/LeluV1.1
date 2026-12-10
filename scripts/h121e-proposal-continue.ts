/**
 * Continue LÉLU's H1.21E proposal where the token limit stopped it.
 *
 * The first call already inspected every module. Resending the whole digest
 * to ask her to finish exceeds the provider's per-minute input limit, so this
 * sends only her own last words plus the request to complete sections 4–7.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { LELU_SYSTEM_PROMPT } from "../src/providers/LeluSystemPrompt";
import { composeVoice } from "../src/core/identity/voice/VoiceComposer";
import { makeGroqChat } from "./h121d-provider";

const MODEL = process.env.H121E_MODEL ?? "qwen/qwen3.8-27b";
const PATH = resolve("docs/missions/evidence/h1.21e-lelu-proposal.json");

interface Record {
  proposal: string;
  continuationRounds?: number;
  latencyMs: number;
  usage: { promptTokens: number; completionTokens: number; totalTokens: number } | null;
  finishReason: string | null;
  [key: string]: unknown;
}

async function main(): Promise<void> {
  const record = JSON.parse(readFileSync(PATH, "utf8")) as Record;
  if (record.finishReason !== "length") {
    process.stdout.write("Nothing to continue: the stored answer is complete.\n");
    return;
  }

  const tail = record.proposal.slice(-1400);
  const voice = composeVoice({
    prompt: "Continue your architectural assessment.",
    recentMessages: [],
  });

  const { chat } = makeGroqChat({ model: MODEL, budget: 2, temperature: 0.4, reasoningEffort: "medium" });
  const reply = await chat(
    [
      { role: "system", content: `${LELU_SYSTEM_PROMPT}\n\n${voice.text}` },
      {
        role: "user",
        content:
          "You were writing your own H1.21E architectural assessment and the answer was cut off. " +
          "Here is the end of what you wrote. Continue from the exact point it stopped, do not repeat anything, " +
          "and finish: the rest of section 4 (root causes), section 5 (your implementation proposal), " +
          "section 6 (experiments and falsification), section 7 (what you need from Freebuff).\n\n" +
          "--- END OF YOUR ANSWER SO FAR ---\n" +
          tail,
      },
    ],
    2400,
  );

  record.proposal = `${record.proposal}\n${reply.text}`;
  record.continuationRounds = (record.continuationRounds ?? 0) + 1;
  record.latencyMs += reply.latencyMs;
  record.finishReason = reply.finishReason;
  record.usage = {
    promptTokens: (record.usage?.promptTokens ?? 0) + (reply.usage?.promptTokens ?? 0),
    completionTokens: (record.usage?.completionTokens ?? 0) + (reply.usage?.completionTokens ?? 0),
    totalTokens: (record.usage?.totalTokens ?? 0) + (reply.usage?.totalTokens ?? 0),
  };
  writeFileSync(PATH, `${JSON.stringify(record, null, 2)}\n`, "utf8");
  process.stdout.write(`Continued. Total ${record.proposal.length} chars.\n\n${reply.text}\n`);
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
