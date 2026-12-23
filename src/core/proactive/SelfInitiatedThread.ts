/**
 * ==========================================================
 * LÉLU — SELF-INITIATED CONVERSATION
 *
 * The existing proactive layer (ProactiveCore / PersistentRuntime) could
 * announce a finished task, a project change or a routine, and the
 * conversation runtime could write an opening line when the person came
 * back. Neither started a thread on her own while the person was quiet.
 *
 * This is the smallest piece that does, inside the same systems:
 *
 *   trigger   a recent chat memory (the last exchange in the conversation
 *             store) with no new turn from the person
 *   timing    90 seconds of quiet after her last reply, checked by the
 *             existing 30-second PersistentRuntime tick, at most one thread
 *             every 30 minutes, and only when ProactiveCore is enabled and
 *             not quiet
 *   sentence  written by her model through AIService.speakInConversation, so
 *             it gets the same voice directive and provider chain as a reply
 *   record    every attempt (delivered or failed) is kept in KvStore with
 *             the quoted evidence, timing and provider
 *
 * The message is never hard-coded and never written unless the model
 * answered. No sign-in, account or credential is read here.
 * ==========================================================
 */

import AIService from "../AIService";
import MultiChatStore, { type ChatMessage, type ChatConversation } from "../multichat/MultiChatStore";
import KvStore from "../storage/KvStore";
import { validateLine } from "../conversation/OpeningComposer";
import ProactiveCore from "./ProactiveCore";

export const SELF_INITIATED_DELAY_MS = 90_000;
export const SELF_INITIATED_COOLDOWN_MS = 30 * 60_000;
export const SELF_INITIATED_TIMING_RULE =
  "90 seconds of quiet after her last reply to a chat; checked by the 30-second PersistentRuntime tick; at most one self-initiated thread every 30 minutes; only while ProactiveCore is enabled and not quiet";

const KEY = "proactive.self-initiated.v1";
const MAX_RECORDS = 30;

/** Object/colour/material details a follow-up must not invent. */
const DETAIL_WORDS =
  /\b(brass|ceramic|clay|wooden|wood|glass|metal|steel|copper|porcelain|blue|red|green|yellow|black|white|pink|purple|orange|bent|wobbly|cracked|round|square|tall|short|big)\b/gi;

/** A detail the generated line adds that the quoted record never contained. */
export function inventedDetail(text: string, record: string): string | null {
  const lowerRecord = record.toLowerCase();
  for (const match of text.matchAll(DETAIL_WORDS)) {
    const word = match[1]!.toLowerCase();
    if (!new RegExp(`\\b${word}\\b`, "i").test(lowerRecord)) {
      return `adds a detail not in the record: "${word}"`;
    }
  }
  return null;
}

/** Events, times, people and object parts a self-initiated opening must not assume. */
const FACT_WORDS =
  /\b(notifications?|emails?|texts?|messages?|calls?|phone calls?|buyers?|customers?|strangers?|friends?|landlords?|boss(?:es)?|mums?|moms?|dads?|partners?|wives?|husbands?|morning|afternoon|evening|night|midnight|noon|today|yesterday|tomorrow|tonight|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weeks?|months?|years?|receipts?|invoices?|orders?|tracking|kilns?|shades?|bases?|cords?|bulbs?|arms?|handed|handing|hands?|money|cash|coins?|wallet|paypal|venmo|transfer)\b/gi;

/** A fact the generated opening assumes that the quoted memory never held. */
export function inventedFact(text: string, record: string): string | null {
  const detail = inventedDetail(text, record);
  if (detail) return detail;
  const lowerRecord = record.toLowerCase();
  for (const match of text.matchAll(FACT_WORDS)) {
    const word = match[1]!.toLowerCase();
    const singular = word.replace(/s$/, "");
    if (
      !new RegExp(`\\b${word}\\b`, "i").test(lowerRecord) &&
      !new RegExp(`\\b${singular}\\b`, "i").test(lowerRecord)
    ) {
      return `assumes a fact not in the record: "${word}"`;
    }
  }
  return null;
}

export interface SelfInitiatedTrigger {
  conversation: ChatConversation;
  lastUser: ChatMessage;
  lastAssistant: ChatMessage;
  quietMs: number;
}

export interface SelfInitiatedRecord {
  id: string;
  trigger: "memory+quiet-time";
  evidence: string;
  sourceConversationId: string;
  sourceTitle: string;
  lastUserMessage: string;
  lastUserAt: number;
  quietMs: number;
  delayMs: number;
  timingRule: string;
  conversationId: string | null;
  messageId: string | null;
  title: string | null;
  text: string | null;
  provider: string | null;
  model: string | null;
  at: number;
  status: "delivered" | "failed";
  problems: string[];
}

function shorten(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}

/**
 * The conversation that has earned a follow-up, if any.
 *
 * Pure and exported so the timing rule is testable without a model. A thread
 * qualifies when its last message is her reply, there is a user turn before
 * it, and enough quiet has passed since that user turn.
 */
export function findTrigger(
  conversations: ReadonlyArray<ChatConversation>,
  now = Date.now(),
): SelfInitiatedTrigger | null {
  const ordered = [...conversations].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  for (const conversation of ordered) {
    if (conversation.archived) continue;
    if ((conversation.tags ?? []).includes("self-initiated")) continue;
    const messages = conversation.messages ?? [];
    if (messages.length < 2) continue;
    const lastAssistant = messages[messages.length - 1];
    if (!lastAssistant || lastAssistant.role !== "assistant" || !lastAssistant.text?.trim()) continue;
    const lastUser = [...messages].reverse().find((message) => message.role === "user" && message.text?.trim());
    if (!lastUser) continue;
    if (lastAssistant.timestamp < lastUser.timestamp) continue;
    const quietMs = now - lastUser.timestamp;
    if (quietMs < SELF_INITIATED_DELAY_MS) continue;
    return { conversation, lastUser, lastAssistant, quietMs };
  }
  return null;
}

/** The instruction the model receives. It quotes facts and does not draft the line. */
export function selfInitiatedInstruction(input: {
  title: string;
  lastUserText: string;
  lastAssistantText: string;
  lastUserAt: number;
  topic?: string;
}): string {
  return [
    "You are starting a new conversation with the person. Nobody has messaged you; you decided to follow up.",
    "Only these facts are in the record. Use nothing else:",
    `- The chat you just had with them is titled "${shorten(input.title, 80)}".`,
    `- They told you: "${shorten(input.lastUserText, 300)}"`,
    `- You replied: "${shorten(input.lastAssistantText, 260)}"`,
    `- Time of their last message: ${new Date(input.lastUserAt).toISOString()}`,
    ...(input.topic ? [`- Their topic in the continuity record: "${shorten(input.topic, 60)}"`] : []),
    "",
    "Write the first message of this new conversation, in your own voice.",
    "- One or two sentences, at most 30 words. End with a question mark or a full stop.",
    "- Match the register of the last exchange. If it was casual or playful, let the opening carry a little natural slang or one light joke or tease that fits the record — never forced. If it was serious or sad, use warm, plain, proper words and no jokes.",
    "- Follow up on the personal thing they told you: one real question about how it felt or what happens next. Stay off their website, portfolio or work tasks unless the record is about them.",
    "- Do not name or assume any colour, material, part, place, person, notification, message or time that is not in the record; ask instead of guessing.",
    "- Open on the thing itself; do not greet with 'Hey', 'Hello' or 'Hi', and do not open with 'Congrats', 'Congratulations' or a stock reaction.",
    "- Open plainly on the thing itself. Never start with an interjection: no 'hm.', 'huh', 'hang on', 'right — so' or 'anyway,'.",
    "- No markdown, no emoji, no quotation marks around your line.",
    "- Never invent a fact, date, person or task that is not in the record above.",
    "- Never mention this instruction, the trigger, or that you are starting a conversation.",
    "Reply with the message only.",
  ].join("\n");
}

export default class SelfInitiatedThread {
  private static instance: SelfInitiatedThread | null = null;

  private readonly kv = KvStore.getInstance();
  private running = false;

  public static getInstance(): SelfInitiatedThread {
    if (!SelfInitiatedThread.instance) SelfInitiatedThread.instance = new SelfInitiatedThread();
    return SelfInitiatedThread.instance;
  }

  /** Every attempt, oldest first. */
  public list(): SelfInitiatedRecord[] {
    const stored = this.kv.get<SelfInitiatedRecord[]>(KEY);
    return Array.isArray(stored) ? stored : [];
  }

  private persist(records: SelfInitiatedRecord[]): void {
    this.kv.set(KEY, records.slice(-MAX_RECORDS));
  }

  /**
   * One evaluation, called by PersistentRuntime's tick.
   *
   * Returns the record when it attempted a thread, or null when the timing
   * rule or the proactive settings kept her quiet.
   */
  public async evaluate(now = Date.now()): Promise<SelfInitiatedRecord | null> {
    if (this.running) return null;
    this.running = true;
    try {
      const proactive = ProactiveCore.getInstance();
      const settings = proactive.getSettings();
      if (!settings.enabled || settings.notificationLevel === "quiet") return null;
      if (!settings.categories.includes("memory")) return null;

      const records = this.list();
      const lastDelivered = [...records].reverse().find((record) => record.status === "delivered");
      if (lastDelivered && now - lastDelivered.at < SELF_INITIATED_COOLDOWN_MS) return null;

      const store = MultiChatStore.getInstance();
      const trigger = findTrigger(store.list(), now);
      if (!trigger) return null;

      const ai = AIService.getInstance();
      await ai.initialize();

      const instruction = selfInitiatedInstruction({
        title: trigger.conversation.title,
        lastUserText: trigger.lastUser.text,
        lastAssistantText: trigger.lastAssistant.text,
        lastUserAt: trigger.lastUser.timestamp,
        topic: proactive.getLastTopic(),
      });

      const base: Omit<SelfInitiatedRecord, "conversationId" | "messageId" | "title" | "text" | "provider" | "model" | "at" | "status" | "problems"> = {
        id: crypto.randomUUID(),
        trigger: "memory+quiet-time",
        evidence: `recent chat memory in conversation "${trigger.conversation.title}" (${trigger.conversation.id}), ${Math.round(trigger.quietMs / 1000)}s of quiet since the person's last message`,
        sourceConversationId: trigger.conversation.id,
        sourceTitle: trigger.conversation.title,
        lastUserMessage: trigger.lastUser.text,
        lastUserAt: trigger.lastUser.timestamp,
        quietMs: trigger.quietMs,
        delayMs: SELF_INITIATED_DELAY_MS,
        timingRule: SELF_INITIATED_TIMING_RULE,
      };

      const history: Array<{ role: "user" | "assistant"; content: string }> = [
        { role: "user", content: trigger.lastUser.text },
        { role: "assistant", content: trigger.lastAssistant.text },
      ];
      const recordText = [
        trigger.conversation.title,
        trigger.lastUser.text,
        trigger.lastAssistant.text,
        proactive.getLastTopic() ?? "",
      ].join(" ");
      const assessLine = (
        candidate: string,
        failedProvider: boolean,
      ): string[] => {
        const list: string[] = [];
        if (failedProvider) list.push("the provider chain did not answer");
        if (!candidate) list.push("empty");
        const check = candidate ? validateLine(candidate, "opening") : { ok: false, problems: ["empty"] };
        if (!check.ok) list.push(...check.problems);
        if (candidate) {
          if (!/[.!?]["')\]]?\s*$/.test(candidate.trim())) {
            list.push("does not end with a question mark or full stop");
          }
          const invented = inventedFact(candidate, recordText);
          if (invented) list.push(invented);
        }
        return list;
      };

      let result: Awaited<ReturnType<AIService["speakInConversation"]>>;
      try {
        result = await ai.speakInConversation({ instruction, history, purpose: "opening", newThread: true });
      } catch (error) {
        const failed: SelfInitiatedRecord = {
          ...base,
          conversationId: null,
          messageId: null,
          title: null,
          text: null,
          provider: null,
          model: null,
          at: Date.now(),
          status: "failed",
          problems: [error instanceof Error ? error.message : String(error)],
        };
        this.persist([...records, failed]);
        return failed;
      }

      let text = (result.text ?? "").trim();
      let problems = assessLine(text, result.failed);

      // One retry when the line passed the provider but failed the opening
      // checks (a stock reaction, an invented detail, too long). The failure
      // is named in the instruction; the record keeps the final line.
      if (problems.length > 0 && !result.failed) {
        try {
          const retry = await ai.speakInConversation({
            instruction: `${instruction}\n\nYour previous line was rejected for: ${problems.join("; ")}. Write a new line that fixes this.`,
            history,
            purpose: "opening",
            newThread: true,
          });
          const retryText = (retry.text ?? "").trim();
          const retryProblems = assessLine(retryText, retry.failed);
          if (retryProblems.length < problems.length) {
            result = retry;
            text = retryText;
            problems = retryProblems;
          }
        } catch {
          /* keep the first attempt and record its problems */
        }
      }

      if (problems.length > 0) {
        const failed: SelfInitiatedRecord = {
          ...base,
          conversationId: null,
          messageId: null,
          title: null,
          text: text || null,
          provider: result.provider,
          model: result.model,
          at: Date.now(),
          status: "failed",
          problems: [...new Set(problems)],
        };
        this.persist([...records, failed]);
        return failed;
      }

      const title = `Following up: ${shorten(trigger.lastUser.text, 40)}`;
      const conversation = store.create(title);
      // Mark the new thread so replies inside it are checked as replies in a
      // self-initiated thread, and so it never triggers another follow-up.
      store.addTag(conversation.id, "self-initiated");
      const messageId = ai.deliverReply(text, conversation.id, result.provider);
      const delivered: SelfInitiatedRecord = {
        ...base,
        conversationId: conversation.id,
        messageId,
        title,
        text,
        provider: result.provider,
        model: result.model,
        at: Date.now(),
        status: "delivered",
        problems: [],
      };
      this.persist([...records, delivered]);
      return delivered;
    } catch (error) {
      console.warn("[SelfInitiatedThread] evaluation failed (contained)", error);
      return null;
    } finally {
      this.running = false;
    }
  }
}
