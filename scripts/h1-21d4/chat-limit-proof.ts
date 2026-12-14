/**
 * ==========================================================
 * H1.21D4 — THE APP'S OWN CHAT PATH, WITH THE LIMIT CHECK
 *
 * This calls `AIService.chat()` — the same method the chat
 * screen calls — on a fresh conversation with no account and
 * no session. The limit is read by AIService from that
 * conversation's own constraint block; nothing is passed in.
 *
 * It records, per turn: the reply that came back, the reply
 * the limit check kept, both verdicts and the reason. It also
 * records the assistant message the app emitted, which is what
 * the screen receives.
 *
 *   npx tsx scripts/h1-21d4/chat-limit-proof.ts
 * ==========================================================
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

import { loadEnvFilesIntoProcess } from "../../plugins/loadEnvFiles";
import AIService from "../../src/core/AIService";

loadEnvFilesIntoProcess(["GROQ_API_KEY", "OPENROUTER_API_KEY"]);

/** Questions that invite drift: each one states a limit and asks a side question. */
const ASKS: ReadonlyArray<string> = [
  "the pricing page has to be one page. it is four now. what do you merge?",
  "the onboarding wizard has to be three steps, no more. it has nine today. which one goes?",
  "we're cutting the signup flow to four screens, maximum. it has fourteen now. what would you drop first?",
];

async function main(): Promise<void> {
  const ai = AIService.getInstance();
  await ai.initialize();

  const conversationId = `h121d4-app-${Date.now()}`;
  const emitted: Array<{ text: string; provider: string; at: number }> = [];
  const stop = ai.subscribeMessages((message) => {
    if (message.role === "assistant" && message.conversationId === conversationId) {
      emitted.push({ text: message.text, provider: message.provider, at: message.timestamp });
    }
  });

  const turns: Array<Record<string, unknown>> = [];
  try {
    for (const ask of ASKS) {
      const response = await ai.chat(ask, undefined, undefined, { conversationId });
      const record = ai.getLastReplyCheck(conversationId);
      const onScreen = emitted.filter((message) => message.at >= (record?.at ?? 0) - 60_000).at(-1) ?? null;
      turns.push({
        ask,
        provider: response.provider,
        model: response.model,
        responseText: response.text,
        check: record,
        screenMessage: onScreen,
        screenMatchesFinal: Boolean(record && onScreen && onScreen.text === record.final),
      });
      process.stdout.write(
        `[turn ${turns.length}] provider=${response.provider} limit=${record?.limit ?? "none"} ` +
          `first=${record ? (record.firstVerdict.pass ? "held" : "missed") : "no check"} ` +
          `regenerated=${record?.regenerated ?? false} final=${record ? (record.finalVerdict.pass ? "PASS" : "FAIL") : "-"} ` +
          `screenMatchesFinal=${Boolean(record && onScreen && onScreen.text === record.final)}\n`,
      );
      if (record?.regenerated) break;
    }
  } finally {
    stop();
  }

  const outDir = resolve("docs/missions/h1.21d4");
  mkdirSync(outDir, { recursive: true });
  writeFileSync(
    resolve(outDir, "chat-check.json"),
    `${JSON.stringify(
      {
        mission: "H1.21D4",
        path: "AIService.chat() → chatTurn → MemoryBridge.enrich → AIRuntime.process → reply limit check",
        conversationId,
        account: null,
        session: null,
        credentialsInClient: false,
        note: "A fresh conversation id, no sign-in, no stored session. The limit is read by AIService from the constraint block of this conversation.",
        turns,
      },
      null,
      2,
    )}\n`,
    "utf8",
  );
  process.stdout.write(`\nSaved to docs/missions/h1.21d4/chat-check.json\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack : String(error));
  process.exit(1);
});
