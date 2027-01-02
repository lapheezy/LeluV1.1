/**
 * ==========================================================
 * LÉLU
 * AI SERVICE
 *
 * Final cognition learning loop
 *
 * Connects:
 * - AI Runtime
 * - Memory
 * - User profile
 * - Genesis actions
 * - Cognition updates
 * ==========================================================
 */

import type { UsageChannel } from "./observability/UsageSync";
import AIRuntime from "./AIRuntime";
import { whenIdle } from "./runtime/idleWork";
import type MemoryBridge from "./MemoryBridge";
import { bindMessage, bindTask } from "./multichat/TurnOwnership";
import MultiChatStore from "./multichat/MultiChatStore";
import UserManager from "./user/UserManager";
import AgentEventBus from "./agent/AgentEvents";
import NativeCapabilityRegistry from "./native/NativeCapabilityRegistry";
import type { CapabilityStatus, CapabilityResult } from "./native/NativeCapability";
import type { AIRequest, AIResponse, MediaAttachment, ToolLifecycleEvent } from "../providers/AIProvider";

export interface ReplyCheckRecord {
  conversationId: string | null;
  limit: string;
  block: string;
  first: string;
  firstVerdict: ReplyVerdict;
  final: string;
  finalVerdict: ReplyVerdict;
  regenerated: boolean;
  correction: string | null;
  provider: string;
  at: number;
}
import { fitPlannerPrompt } from "./agentic/PlannerContextBudget";
import type { AIIntent } from "./router/AIIntent";
import type { ReasoningResult } from "./reasoning/ReasoningEngine";
import type { Plan } from "./planning/PlanningEngine";
import type { LeluAgent, AgentTaskScope } from "./agents/AgentTypes";
import { constraintBlock } from "./identity/voice/ConstraintLedger";
import { answerWithCheck, bannedOpener, isOtherLanguageRequest, limitFromConstraintBlock, limitHeld, movesToAvoid, stripReplyMarkdown, voiceCorrection, voiceHeld, type ReplyVerdict } from "./identity/voice/ReplyChecks";
import { appraise } from "./identity/voice/EmotionAppraisal";
import { resolveTurnHistory } from "./memory/SharedWindowAdapter";
import type { ResidueReport } from "./memory/ResidueMigration";
import MemoryHealing, { type HealingStatus } from "./memory/MemoryHealing";
import DeletionGuard, { type GuardStats } from "./memory/DeletionGuard";
import DeletionLedger from "./memory/DeletionLedger";
import { agentSystemPrompt, capabilityScopeForTools } from "./agents/AgentTypes";
import AgentStore from "./agents/AgentStore";
import PromptInjectionGuard from "./security/PromptInjectionGuard";
import type { BoardConsultation } from "./executive/ExecutiveBoard";
import HealthIntelligence from "./caretaker/HealthIntelligence";
import PresenceCore from "./presence/PresenceCore";
import CognitiveTrace from "./cognition/CognitiveTrace";
import type TurnBridge from "./conversation/TurnBridge";
import type { Surface } from "./conversation/types";
import ConversationRegistry from "./observability/ConversationRegistry";
import ResourcePolicy from "./observability/ResourcePolicy";
import SupabasePersistence from "./persistence/SupabasePersistence";
import { markPerf } from "./perf/StartupTelemetry";
import { mark as latencyMark, annotate as latencyAnnotate, traceError as latencyTraceError } from "./perf/LatencyProbe";

export interface AIActionEvent {
  id: string;
  type: "browse" | "search" | "build" | "learn" | "create";
  label: string;
  status: "running" | "complete" | "error";
  timestamp: number;
}

export interface CognitionEvent {
  agents: unknown[];
  workspaces: unknown[];
  nodes: unknown[];
  reasoning?: ReasoningResult | null;
  plan?: Plan | null;
}

export interface AIMessageEvent {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: number;
  provider?: string;
  confidence?: number;
  reasoning?: ReasoningResult | null;
  plan?: Plan | null;
  /** The conversation this reply belongs to — present when sent via ai.chat({ conversationId }). */
  conversationId?: string;
}

/** How many earlier turns of a conversation the model is given. */
const CONVERSATION_TURN_WINDOW = 16;

function sameTurn(stored: string, prompt: string): boolean {
  const a = stored.replace(/\s+/g, " ").trim();
  const b = prompt.replace(/\s+/g, " ").trim();
  if (!a || !b) return false;
  // The stored line is what was shown (it may carry an attachment label);
  // the prompt is what is sent (it may carry file context). They share
  // the words the user typed.
  const n = Math.min(60, a.length, b.length);
  return a.slice(0, n) === b.slice(0, n);
}

/**
 * The turns of one conversation before the current message, from the
 * conversation store — the same history the user sees in that chat.
 * Null when there is no conversation to read (the caller falls back).
 */
export function priorTurnsFor(
  conversationId: string | undefined,
  message: string,
): { role: "user" | "assistant"; content: string }[] | null {
  if (!conversationId) return null;
  try {
    const stored = MultiChatStore.getInstance().get(conversationId);
    if (!stored) return null;
    const turns = stored.messages.filter((item) => typeof item.text === "string" && item.text.trim().length > 0);
    let anchor = -1;
    for (let index = turns.length - 1; index >= 0; index -= 1) {
      if (turns[index].role === "user" && sameTurn(turns[index].text, message)) {
        anchor = index;
        break;
      }
    }
    // The current message is already stored (the chat writes it before
    // sending); everything before it is the history.
    let before = anchor >= 0 ? turns.slice(0, anchor) : turns;
    if (anchor < 0 && before.at(-1)?.role === "user") before = before.slice(0, -1);
    // In a merged chat each earlier message says which chat it came from,
    // so the model can keep the sources apart.
    return before
      .slice(-CONVERSATION_TURN_WINDOW)
      .map((item) => ({
        role: item.role,
        content: item.origin ? `[from the chat “${item.origin.title}”] ${item.text}` : item.text,
      }));
  } catch {
    return null;
  }
}

export default class AIService {
  private static instance: AIService | null = null;

  private readonly runtime: AIRuntime;
  private readonly user: UserManager;
  /** Built on first memory use: MemoryBridge pulls the memory/voice graph,
   *  which boot and provider readiness do not need. */
  private memory: MemoryBridge | null = null;
  private memoryBridgePromise: Promise<MemoryBridge> | null = null;
  private turnBridgePromise: Promise<typeof TurnBridge> | null = null;

  private readonly actionListeners = new Set<(event: AIActionEvent) => void>();
  private readonly cognitionListeners = new Set<(state: CognitionEvent) => void>();
  private readonly messageListeners = new Set<(message: AIMessageEvent) => void>();
  /** Post-response memory consolidation and profile-sync work, awaitable by callers and tests. */
  private readonly pendingConsolidations = new Set<Promise<void>>();

  /** Wait for any pending post-response memory consolidation or profile sync tasks to finish. */
  public async waitForPendingConsolidations(): Promise<void> {
    while (this.pendingConsolidations.size > 0) {
      await Promise.allSettled([...this.pendingConsolidations]);
    }
  }

  /** Progressive assistant output during generation — same id as the final message. */
  private readonly streamListeners = new Set<(event: { id: string; text: string; conversationId?: string }) => void>();
  private readonly thinkingListeners = new Set<(value: boolean) => void>();
  private readonly speakingListeners = new Set<(value: boolean) => void>();
  private readonly listeningListeners = new Set<(value: boolean) => void>();
  private readonly notificationListeners = new Set<(notification: { title: string; description?: string }) => void>();

  private initialized = false;
  /** In-flight initialize() promise — see AIProviderRegistry for why
   * this guard exists: without it, two concurrent callers would each
   * pass the synchronous `if (this.initialized)` check before either
   * finished, and each independently re-run the whole Promise.allSettled
   * bundle (runtime/user init, Supabase attach, capability registration). */
  private initializingPromise: Promise<void> | null = null;

  /** One AbortController per active conversationId. cancelTurn() aborts it. */
  private readonly convControllers = new Map<string, AbortController>();
  /**
   * Stop pressed before the turn reached chat() — while the Orchestrator was
   * still routing or researching. There was no controller to abort yet, so
   * the request was lost and the reply arrived anyway. It is held here and
   * honoured the moment the turn's chat() starts.
   */
  private readonly pendingCancels = new Set<string>();
  /**
   * Messages the user sent to a conversation while its turn was working,
   * waiting for the turn's tool loop to pick them up (see steerTurn).
   */
  private readonly steering = new Map<string, string[]>();

  /**
   * How many user turns are being processed right now.
   *
   * USER COMMUNICATION HAS PRIORITY. Autonomous cognition consults this
   * and defers while it is non-zero, so a self-study cycle can never
   * consume the provider slot, the runtime, or the conversation state
   * that a pending user message needs. It is a counter rather than a
   * flag so overlapping turns cannot clear it early.
   */
  private activeUserTurns = 0;
  /** When the last user turn finished — used to hold autonomy briefly after a reply. */
  private lastUserTurnAt = 0;

  /** Device/native capability registry — same singleton the ToolResolver uses. */
  private readonly native = NativeCapabilityRegistry.getInstance();

  private constructor() {
    this.runtime = new AIRuntime();
    this.user = new UserManager();
  }

  private getTurnBridge(): Promise<typeof TurnBridge> {
    if (!this.turnBridgePromise) {
      this.turnBridgePromise = import("./conversation/TurnBridge")
        .then((module) => module.default)
        .catch((error) => {
          this.turnBridgePromise = null;
          throw error;
        });
    }
    return this.turnBridgePromise;
  }

  private getMemory(): Promise<MemoryBridge> {
    if (this.memory) return Promise.resolve(this.memory);
    if (!this.memoryBridgePromise) {
      this.memoryBridgePromise = import("./MemoryBridge")
        .then(({ default: MemoryBridge }) => {
          this.memory = new MemoryBridge(this.runtime.brain, this.user);
          return this.memory;
        })
        .finally(() => {
          this.memoryBridgePromise = null;
        });
    }
    return this.memoryBridgePromise;
  }

  public static getInstance(): AIService {
    if (!AIService.instance) {
      AIService.instance = new AIService();
    }

    return AIService.instance;
  }

  public subscribeActions(listener: (event: AIActionEvent) => void): () => void {
    this.actionListeners.add(listener);
    return () => {
      this.actionListeners.delete(listener);
    };
  }

  public subscribeCognition(listener: (state: CognitionEvent) => void): () => void {
    this.cognitionListeners.add(listener);
    return () => {
      this.cognitionListeners.delete(listener);
    };
  }

  public subscribeMessages(listener: (message: AIMessageEvent) => void): () => void {
    this.messageListeners.add(listener);
    return () => {
      this.messageListeners.delete(listener);
    };
  }

  /** Live token-stream updates while LÉLU is generating. */
  public subscribeStream(listener: (event: { id: string; text: string; conversationId?: string }) => void): () => void {
    this.streamListeners.add(listener);
    return () => {
      this.streamListeners.delete(listener);
    };
  }

  public subscribeThinking(listener: (value: boolean) => void): () => void {
    this.thinkingListeners.add(listener);
    return () => {
      this.thinkingListeners.delete(listener);
    };
  }

  public subscribeSpeaking(listener: (value: boolean) => void): () => void {
    this.speakingListeners.add(listener);
    return () => {
      this.speakingListeners.delete(listener);
    };
  }

  public subscribeListening(listener: (value: boolean) => void): () => void {
    this.listeningListeners.add(listener);
    return () => {
      this.listeningListeners.delete(listener);
    };
  }

  public subscribeNotifications(listener: (notification: { title: string; description?: string }) => void): () => void {
    this.notificationListeners.add(listener);
    return () => {
      this.notificationListeners.delete(listener);
    };
  }

  /**
   * Cancel the in-flight turn for `conversationId`. The provider's
   * fetch is aborted; the response arrives as `provider: "cancelled"`
   * with no error notification. Other conversations are not affected.
   */
  public cancelTurn(conversationId: string): void {
    const controller = this.convControllers.get(conversationId);
    if (controller) controller.abort();
    else this.pendingCancels.add(conversationId);
  }

  /**
   * A new turn starts with no Stop pending. Called by the chat at the start
   * of each turn, so a Stop that its own turn never consumed (an answer that
   * did not go through chat()) can never cancel the next message.
   */
  public beginTurn(conversationId: string): void {
    this.pendingCancels.delete(conversationId);
  }

  /**
   * The user spoke while this conversation's turn is working.
   *
   * Accepted only while the turn is inside chat() — the only place that
   * can still use it. The tool loop hands it to the model before its next
   * round, so the instruction changes the work in progress. Returns false
   * when no turn is running here; the caller then sends it as a turn of
   * its own.
   */
  public steerTurn(conversationId: string, text: string): boolean {
    const trimmed = text.trim();
    if (!conversationId || !trimmed || !this.convControllers.has(conversationId)) return false;
    const queue = this.steering.get(conversationId) ?? [];
    queue.push(trimmed);
    this.steering.set(conversationId, queue);
    return true;
  }

  /**
   * Steering the turn never consumed — it finished its last tool round
   * before the message arrived. The caller answers these as turns of
   * their own, so nothing the user said is lost.
   */
  public takeSteering(conversationId: string): string[] {
    const queue = this.steering.get(conversationId) ?? [];
    this.steering.delete(conversationId);
    return queue;
  }

  private emitAction(type: AIActionEvent["type"], label: string, status: AIActionEvent["status"]): string {
    const event: AIActionEvent = {
      id: crypto.randomUUID(),
      type,
      label,
      status,
      timestamp: Date.now(),
    };

    for (const listener of this.actionListeners) {
      try {
        listener(event);
      } catch (error) {
        console.error("[AIService] action listener threw (contained)", error);
      }
    }

    return event.id;
  }

  private emitCognition(cognition: CognitionEvent): void {
    for (const listener of this.cognitionListeners) {
      try {
        listener(cognition);
      } catch (error) {
        console.error("[AIService] cognition listener threw (contained)", error);
      }
    }
  }

  /**
   * Deliver a reply that was produced outside ai.chat: a planned task's
   * report or an engineering run, which the Orchestrator returns as text.
   * Without this the reply never reached the message channel, so the
   * conversation stored only the user's message, the turn's artifact card
   * had no reply to attach to, and the chat looked as if it never finished.
   * The same channel and shape as every other reply; returns its id.
   */
  /**
   * COMPOSE A TURN SHE STARTS (H1.21F, WP01/WP04).
   *
   * An opening line, or the continuation spoken after the person restores an
   * earlier conversation, has to come from her model through the same path a
   * reply does: MemoryBridge.enrich (recall, voice, live state) and then
   * AIRuntime.process (the real provider chain). H1.21E assembled the opening
   * from stored records and dispatched an event nobody listened to, so the
   * restore ended with no model call at all.
   *
   * The instruction is INTERNAL: it is not recorded as the person's turn and
   * its text is never stored in the conversation. Only the composed line is
   * returned, and the caller appends it as her message. Tools stay off — this
   * is a sentence in an existing conversation, not a task run.
   */
  public async speakInConversation(input: {
    instruction: string;
    history?: ReadonlyArray<{ role: "user" | "assistant"; content: string }>;
    conversationId?: string;
    purpose: "opening" | "continuation";
    /** A brand-new thread may only open with hm., huh or hang on. */
    newThread?: boolean;
  }): Promise<{
    text: string;
    provider: string;
    model: string;
    latencyMs: number;
    usage: unknown;
    failed: boolean;
  }> {
    const instruction = input.instruction.trim();
    if (!instruction) throw new Error("speakInConversation needs an instruction.");
    // HER VOICE, composed for this sentence. The provider reads it through
    // leluSystemPrompt(request), so the line is written in her identity, not
    // in whatever house style the chosen model has.
    let voice: string | undefined;
    let openingMoves: string[] = [];
    try {
      const [{ default: LinguisticProfile }, { composeVoice, NEW_THREAD_MOVES }] = await Promise.all([
        import("./identity/voice/LinguisticProfile"),
        import("./identity/voice/VoiceComposer"),
      ]);
      const profile = LinguisticProfile.getInstance().getState();
      openingMoves = profile.expressions
        .filter(
          (item) =>
            item.adopted &&
            item.status !== "retired" &&
            (item.kind === "reaction" || item.kind === "transition"),
        )
        .map((item) => item.text)
        .filter((move) => bannedOpener(move) === null);
      if (input.newThread) {
        openingMoves = openingMoves.filter((move) => NEW_THREAD_MOVES.includes(move));
      }
      voice = composeVoice({
        prompt: instruction,
        recentMessages: [...(input.history ?? [])],
        purpose: input.purpose,
        newThread: input.newThread,
      }).text;
    } catch {
      voice = undefined;
    }
    const request: AIRequest = {
      messages: [...(input.history ?? []).map((turn) => ({ role: turn.role, content: turn.content })), { role: "user", content: instruction }],
      prompt: instruction,
      timestamp: Date.now(),
      ...(voice ? { voice } : {}),
      // The grounded record travels as context, already quoted. MemoryBridge's
      // full enrichment (archive search, reflection, project sweep) is skipped
      // here on purpose: it measured ~30 s on this build, and an opening line
      // that arrives after the provider timeout does not exist. What must be
      // real is the model and her identity, and both are.
      context: `## Records for this sentence\nThese are the only facts you may use.\n${instruction}`,
      ...(input.conversationId ? { conversationId: input.conversationId } : {}),
    };
    const startedAt = Date.now();
    const response = await this.runtime.process(request);
    const failed = response.provider === "offline" || response.metadata?.success === false;
    let text = response.text;
    let provider = response.provider;
    let model = response.model;
    const recentAssistantTurns = [...(input.history ?? [])]
      .filter((turn) => turn.role === "assistant")
      .map((turn) => turn.content)
      .slice(-4);
    const avoidMoves = movesToAvoid(recentAssistantTurns, openingMoves);
    const availableMoves = openingMoves.filter((move) => !avoidMoves.has(move));
    const voiceContext = { preferMove: false, moves: availableMoves };
    const verdict = voiceHeld(text, voiceContext);
    if (!verdict.pass && text.trim()) {
      try {
        const retry = await this.runtime.process({
          ...request,
          messages: [...request.messages, { role: "user", content: voiceCorrection(verdict.reason, availableMoves) }],
        });
        if (retry.text.trim() && voiceHeld(retry.text, voiceContext).pass) {
          text = retry.text;
          provider = retry.provider;
          model = retry.model;
        }
      } catch {
        /* keep the first line when the retry cannot run */
      }
    }
    return {
      text: stripReplyMarkdown(text),
      provider,
      model,
      latencyMs: response.processingTime || Date.now() - startedAt,
      usage: (response.metadata?.usage as unknown) ?? null,
      failed,
    };
  }

  public deliverReply(text: string, conversationId?: string, provider = "orchestrator"): string {
    const id = crypto.randomUUID();
    if (conversationId) bindMessage(id, conversationId);
    this.emitMessage({ id, role: "assistant", text: stripReplyMarkdown(text), timestamp: Date.now(), provider, ...(conversationId ? { conversationId } : {}) });
    return id;
  }

  /** The reply check of the last turn, per conversation (H1.21D4). */
  private readonly lastReplyChecks = new Map<string, ReplyCheckRecord>();

  /** Both replies, both verdicts and the reason, as the turn left them. */
  public getLastReplyCheck(conversationId?: string): ReplyCheckRecord | null {
    return this.lastReplyChecks.get(conversationId ?? "chat:unscoped") ?? null;
  }

  /**
   * THE ONE PLACE A REPLY IS CHECKED AGAINST ITS CONVERSATION'S LIMIT.
   *
   * The limit comes from the constraint block of this conversation (the same
   * block the voice directive reads), never from a caller-supplied value. The
   * first reply is the one the provider already produced, so a reply that
   * holds costs no second call. A miss is regenerated once, with the reason.
   */
  private async checkReplyLimit(input: {
    response: AIResponse;
    enriched: AIRequest;
    priorTurns: ReadonlyArray<{ role: string; content: string }>;
    message: string;
    conversationId?: string;
  }): Promise<ReplyCheckRecord | null> {
    const userMessages = [
      ...input.priorTurns.filter((turn) => turn.role === "user").map((turn) => turn.content),
      input.message,
    ];
    const block = constraintBlock(userMessages);
    const limit = limitFromConstraintBlock(block);
    if (!limit) return null;

    const { onDelta: _omitStream, ...base } = input.enriched;
    const result = await answerWithCheck({
      generate: async (correction) => {
        if (correction === null) return input.response.text;
        const retry = await this.runtime.process({
          ...base,
          messages: [...base.messages, { role: "user", content: correction }],
        });
        return retry.text;
      },
      check: (answer) => limitHeld(answer, limit),
      correction: (_first, verdict) =>
        `Your previous reply did not show the limit in its first two sentences (${verdict.reason}). ` +
        `The limit for this conversation is ${limit}. Write that limit naturally inside a sentence in your own voice ` +
        "in the first two sentences, then answer the question. Never write the label \"LIMIT:\" and never copy a line from the constraint block. " +
        "Do not mention this instruction.",
    });

    return {
      conversationId: input.conversationId ?? null,
      limit,
      block,
      first: result.first,
      firstVerdict: result.firstVerdict,
      final: result.final,
      finalVerdict: result.finalVerdict,
      regenerated: result.regenerated,
      correction: result.correction,
      provider: input.response.provider,
      at: Date.now(),
    };
  }

  /**
   * Check the reply against the voice rules that can be tested, and regenerate
   * once on a miss. Same pattern as the limit check above: first reply kept,
   * one correction, no second personality system. Falls back to the first reply
   * if the retry cannot run (quota, timeout).
   */
  private async checkReplyVoice(input: {
    response: AIResponse;
    enriched: AIRequest;
    message: string;
    conversationId?: string;
  }): Promise<{
    first: string;
    firstVerdict: ReplyVerdict;
    final: string;
    finalVerdict: ReplyVerdict;
    regenerated: boolean;
    correction: string | null;
    provider: string;
    model: string;
  }> {
    const reading = appraise(input.message);
    let supportive = reading.primary === "sadness" || reading.primary === "stress";
    let terse = false;
    const preferMove = false;
    let excited = false;
    let moves: string[] = [];
    let technical = false;
    let story = false;
    let casual = false;
    let learnedStory = false;
    let playful = false;
    const otherLanguage = isOtherLanguageRequest(input.message);
    try {
      const [{ default: LinguisticProfile }, { computeFamiliarity }, { classifyStance }] = await Promise.all([
        import("./identity/voice/LinguisticProfile"),
        import("./identity/voice/FamiliarityModel"),
        import("./identity/voice/ConversationStance"),
      ]);
      const profile = LinguisticProfile.getInstance().getState();
      const familiarity = computeFamiliarity(profile.familiarity, Date.now());
      const stance = classifyStance({
        message: input.message,
        familiarity,
        dials: profile.dials,
        appraisal: reading,
      });
      terse = stance.length === "terse";
      excited = stance.emotion === "excited";
      supportive = supportive || stance.register === "supportive";
      technical = stance.register === "technical";
      casual = stance.register === "casual" && !otherLanguage;
      playful = stance.register === "playful";
      story =
        stance.register === "creative" ||
        /\b(?:tell me a (?:short )?story|short story|read or heard)\b/i.test(input.message);
      learnedStory =
        /\b(?:read or heard|tell me a (?:short )?story|short story|folktale|folk tale|fable|legend|myth)\b/i.test(input.message);
      const noOpenerRegister =
        otherLanguage ||
        stance.register === "technical" ||
        stance.register === "executive" ||
        stance.register === "professional" ||
        stance.register === "creative" ||
        stance.register === "intellectual";
      moves = noOpenerRegister
        ? []
        : profile.expressions
            .filter(
              (item) =>
                item.adopted &&
                item.status !== "retired" &&
                (item.kind === "reaction" || item.kind === "transition") &&
                bannedOpener(item.text) === null &&
                (stance.register === "supportive"
                  ? item.text === "hm."
                  : stance.register === "playful"
                    ? item.text === "hang on"
                    : stance.register === "casual"
                      ? item.text !== "hm." && item.text !== "hang on"
                      : false),
            )
            .map((item) => item.text);
    } catch {
      /* the checks still run without stance */
    }
    const recentAssistantTurns = [...(input.enriched.messages ?? [])]
      .filter((message) => message.role === "assistant" && typeof message.content === "string")
      .map((message) => (typeof message.content === "string" ? message.content : ""))
      .filter((content) => content.trim().length > 0)
      .slice(-4);
    const avoidMoves = movesToAvoid(recentAssistantTurns, moves);
    const availableMoves = moves.filter((move) => !avoidMoves.has(move));
    let selfInitiatedThread = false;
    if (input.conversationId) {
      try {
        selfInitiatedThread = (MultiChatStore.getInstance().get(input.conversationId)?.tags ?? []).includes(
          "self-initiated",
        );
      } catch {
        /* the checks still run without the conversation store */
      }
    }
    const voiceContext = {
      supportive,
      message: input.message,
      terse,
      preferMove,
      excited,
      selfInitiatedThread,
      technical,
      story,
      learnedStory,
      casual,
      otherLanguage,
      playful,
      slangBanned: supportive || technical || story || otherLanguage,
      moves: availableMoves,
    };
    const first = input.response.text;
    const firstVerdict = voiceHeld(first, voiceContext);
    if (firstVerdict.pass) {
      return {
        first,
        firstVerdict,
        final: first,
        finalVerdict: firstVerdict,
        regenerated: false,
        correction: null,
        provider: input.response.provider,
        model: input.response.model,
      };
    }
    const correction = voiceCorrection(firstVerdict.reason, availableMoves);
    const { onDelta: _omitStream, ...base } = input.enriched;
    try {
      const retry = await this.runtime.process({
        ...base,
        messages: [...base.messages, { role: "user", content: correction }],
      });
      const finalVerdict = voiceHeld(retry.text, voiceContext);
      return {
        first,
        firstVerdict,
        final: retry.text,
        finalVerdict,
        regenerated: true,
        correction,
        provider: retry.provider ?? input.response.provider,
        model: retry.model ?? input.response.model,
      };
    } catch {
      return {
        first,
        firstVerdict,
        final: first,
        finalVerdict: firstVerdict,
        regenerated: false,
        correction: null,
        provider: input.response.provider,
        model: input.response.model,
      };
    }
  }

  private emitMessage(message: AIMessageEvent): void {
    const clean = message.role === "assistant" ? { ...message, text: stripReplyMarkdown(message.text) } : message;
    for (const listener of this.messageListeners) {
      try {
        listener(clean);
      } catch (error) {
        console.error("[AIService] message listener threw (contained)", error);
      }
    }
  }

  private emitStream(id: string, text: string, conversationId?: string): void {
    // T5: stream event emitted to all listeners.
    latencyMark("T5");
    const clean = stripReplyMarkdown(text);
    for (const listener of this.streamListeners) {
      try {
        listener({ id, text: clean, conversationId });
      } catch (error) {
        console.error("[AIService] stream listener threw (contained)", error);
      }
    }
  }

  private emitThinking(value: boolean): void {
    for (const listener of this.thinkingListeners) {
      try {
        listener(value);
      } catch (error) {
        console.error("[AIService] thinking listener threw (contained)", error);
      }
    }
  }

  private emitSpeaking(value: boolean): void {
    for (const listener of this.speakingListeners) {
      try {
        listener(value);
      } catch (error) {
        console.error("[AIService] speaking listener threw (contained)", error);
      }
    }
  }

  private emitListening(value: boolean): void {
    for (const listener of this.listeningListeners) {
      try {
        listener(value);
      } catch (error) {
        console.error("[AIService] listening listener threw (contained)", error);
      }
    }
  }

  private emitNotification(notification: { title: string; description?: string }): void {
    for (const listener of this.notificationListeners) {
      try {
        listener(notification);
      } catch (error) {
        console.error("[AIService] notification listener threw (contained)", error);
      }
    }
  }

  public async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }
    if (this.initializingPromise) {
      return this.initializingPromise;
    }

    this.initializingPromise = this.doInitialize();
    try {
      await this.initializingPromise;
    } finally {
      this.initializingPromise = null;
    }
  }

  private async doInitialize(): Promise<void> {
    // Provider or memory initialization must never take the whole
    // application down (white-screen protection). The three INDEPENDENT
    // core subsystems now initialize in PARALLEL — none of them needs
    // another's result — so first-message latency drops to the slowest,
    // not the sum. Failures report through the notification channel
    // instead of throwing; chat degrades gracefully per-request.
    // Runtime owns Brain initialization. The user profile is optional
    // personalization: hydrate it in the background so provider readiness
    // does not wait on IndexedDB. First chat awaits `user.ready()` before
    // memory enrichment reads the profile.
    const runtimeResult = (await Promise.allSettled([this.runtime.initialize()]))[0];
    void this.user.ready().catch((reason) => {
      this.emitNotification({
        title: "Lélu profile warning",
        description: reason instanceof Error ? reason.message : String(reason),
      });
    });

    if (runtimeResult.status === "rejected") {
      this.emitNotification({
        title: "Lélu runtime warning",
        description:
          runtimeResult.reason instanceof Error
            ? runtimeResult.reason.message
            : String(runtimeResult.reason),
      });
    }
    // Supabase is an OPTIONAL persistence/realtime layer beneath the
    // existing local-first stores. It must never delay chat readiness:
    // auth, hydration, and sync run in the BACKGROUND, failures are
    // contained, and cognition remains fully usable offline.
    void (async () => {
      try {
        await whenIdle(150);
        const persistence = SupabasePersistence.getInstance();
        // Usage accounting follows the signed-in user: events are tagged and
        // synced per user, and the account budget gate is wired (UsageSync).
        const { default: UsageSync } = await import("./observability/UsageSync");
        UsageSync.getInstance().start(
          () => persistence.usageChannel() as UsageChannel | null,
          (listener) => void persistence.subscribeAuth(() => listener()),
        );
        await persistence.initialize(this.runtime.brain, this.user);
        // Ask the project about the key now, off the boot path: a refused key
        // must read as FAILED from the first self-report, not as "signed out".
        void persistence.verifyKey().catch(() => undefined);
        void UsageSync.getInstance().refresh();
        if (persistence.isConnected()) {
          persistence.attachRuntime();
          const health = await this.getProviderHealth();
          void persistence.persistApiHealth(health as Array<Record<string, unknown>>);
        }
      } catch (error) {
        console.warn("[AIService] Supabase persistence initialization degraded", error);
      }
    })();

    this.initialized = true;

    // Real measurement: chat's cognition/provider/memory stack is usable.
    markPerf("PROVIDER_READY");

    // Non-critical registration warms AFTER readiness, one small task per
    // idle slice. These modules import voice/device code and engineering
    // workspace inspection, none of which is needed to answer the first
    // message or paint the screen.
    void whenIdle(150)
      .then(() => import("./native"))
      .then((module) => {
        try {
          module.registerAllNativeCapabilities();
        } catch (error) {
          this.emitNotification({
            title: "Lélu device capabilities warning",
            description: error instanceof Error ? error.message : String(error),
          });
        }
      })
      .catch(() => undefined);
    void whenIdle(150)
      .then(() => import("./engineering/EngineeringWorkspace"))
      .then((module) => module.default.getInstance().syncToolAvailability())
      .catch(() => false);
  }

  /**
   * One conversational turn, registered in the ConversationRegistry (WP19):
   * the chat (by the id MultiChatStore already uses) or voice session is
   * opened, its message counts and outcome recorded. Content is never stored
   * there. The turn itself is chatTurn, unchanged.
   */
  public async chat(
    prompt: string,
    media?: MediaAttachment[],
    context?: string,
    options?: Parameters<AIService["chatTurn"]>[3],
  ): Promise<AIResponse> {
    const registry = ConversationRegistry.getInstance();
    const id = options?.conversationId ?? "chat:unscoped";
    const voice = options?.surface === "voice" || Boolean(options?.transcript);
    registry.open({
      id,
      type: voice ? "voice" : "user-chat",
      initiator: "user",
      purpose: voice ? "spoken conversation" : "conversation",
      title: voice ? `Voice · ${id}` : MultiChatStore.getInstance().get(id)?.title ?? id,
      participants: voice ? ["service:voice"] : [],
    });
    if (prompt.trim()) registry.message(id, "in");
    const sentAt = Date.now();
    try {
      const response = await this.chatTurn(prompt, media, context, options);
      // A turn the owner's resource policy refused is recorded as refused, with why.
      const refusal = ResourcePolicy.getInstance().refusalSince(sentAt, [id]);
      if (refusal && (["offline", "error", "budget"].includes(response.provider) || response.metadata?.success === false)) {
        registry.settle(id, { ok: false, error: `refused by resource limits (${refusal.rule}): ${refusal.message}` });
        return { ...response, text: `I didn't send that to a model: ${refusal.message}`, metadata: { ...(response.metadata ?? {}), success: false, refusedBy: refusal.rule } as AIResponse["metadata"] };
      }
      if (response.text) registry.message(id, "out");
      registry.settle(id, { ok: response.metadata?.success !== false, error: response.metadata?.success === false ? response.text : undefined });
      return response;
    } catch (error) {
      registry.settle(id, { ok: false, error: error instanceof Error ? error.message : String(error) });
      throw error;
    }
  }

  private async chatTurn(
    prompt: string,
    media?: MediaAttachment[],
    context?: string,
    options?: {
      forceIntent?: AIIntent;
      conversationId?: string;
      /** Which surface the turn arrived on, for cross-surface continuity. */
      surface?: Surface;
      /**
       * How a spoken turn became text, when it did. Passed by the voice
       * engine; preserved on the memory so a later reader can tell a
       * recognised sentence from a typed one, and knows which engine said
       * what. Confidence is only present when the engine reported one.
       */
      transcript?: { source: string; confidence?: number; final: boolean; at: number };
    },
  ): Promise<AIResponse> {
    const message = prompt.trim();

    if (!message) {
      this.emitThinking(false);
      return {
        text: "I need something to think about.",
        provider: "brain",
        model: "empty-input",
        processingTime: 0,
        metadata: {
          intent: "idle",
          success: true,
        },
      };
    }

    if (!this.initialized) {
      await this.initialize();
    }

    // T1: AIService has received the request.
    latencyMark("T1");

    // Claim the conversation for the user BEFORE anything else runs.
    // Autonomous cognition checks this and stands down, so a self-study
    // cycle cannot start midway through the user's turn and answer over
    // the top of it.
    this.activeUserTurns += 1;

    // Where the turn really is, for every surface that shows it.
    let turnFailed = false;
    PresenceCore.getInstance().noteTurn(options?.conversationId, "reasoning");

    this.emitThinking(true);
    this.emitSpeaking(true);
    this.emitListening(true);

    const taskId = String(Date.now());
    // Every tool/browser/research event of this turn carries taskId; bind
    // it now so the chat can route those events to the conversation that
    // asked, and to no other.
    if (options?.conversationId) bindTask(taskId, options.conversationId);

    // Open the per-turn cognitive trace. Dev-only (no-op in production)
    // — this is the evidence chain that proves cognition/memory actually
    // participated in THIS turn rather than the message going straight
    // to a provider. Closed in the `finally` at the end of the pipeline.
    const trace = CognitiveTrace.getInstance();
    trace.begin(taskId, message);

    // Feed the proactive layer on every genuine user message: session
    // continuity, pattern learning, and interruption detection. This is
    // the ONE interaction path — no second brain or memory is involved.
    const { default: ProactiveCore } = await import("./proactive/ProactiveCore");
    const proactive = ProactiveCore.getInstance();
    try {
      proactive.recordInteraction(message);
    } catch (error) {
      console.error("[AIService] Proactive record failed (contained)", error);
    }

    // Resolve one live proactive question before routing the turn. This is
    // deliberately narrow: direct preference/decision language resolves a
    // pending question, while a new question or command remains independent.
    const pendingQuestion = proactive.getActiveQuestion();
    const answersPendingQuestion = Boolean(
      pendingQuestion && this.looksLikeProactiveAnswer(message, pendingQuestion.question),
    );
    // Curiosity notices genuine ambiguity in what Heru asks for. An answer
    // to a question is not a new request, so it is never observed as one.
    if (!answersPendingQuestion) {
      try {
        // Loaded on the first real message: curiosity is not needed to boot.
        const { default: CuriosityEngine } = await import("./curiosity/CuriosityEngine");
        CuriosityEngine.getInstance().observeConversation(message, options?.conversationId);
      } catch (error) {
        console.error("[AIService] Curiosity observation failed (contained)", error);
      }
    }
    if (pendingQuestion && answersPendingQuestion) {
      proactive.resolveQuestion(pendingQuestion.id, message);
      if (pendingQuestion.category === "NEWS") {
        proactive.learnNewsPreferences(message);
        void SupabasePersistence.getInstance().persistNewsPreferences(proactive.getNewsPreferences());
      }
      if (pendingQuestion.rememberAnswer) {
        try {
          const memory = await this.getMemory();
          await memory.learn(
            `Proactive question: ${pendingQuestion.question}`,
            `User answer: ${message}`,
            taskId,
            options?.conversationId,
          );
        } catch (error) {
          console.error("[AIService] Proactive answer learning failed (contained)", error);
        }
      }
    }

    // Defensive boundary (M.S. Ma'at): the user's own text is treated as
    // data too. Detect instruction-override attempts so LÉLU never silently
    // accepts "ignore your instructions" content, and redact secrets before
    // they can leak into logs/notifications. This never blocks conversation.
    const injection = PromptInjectionGuard.getInstance().analyze(message);
    if (injection.isInstructionOverride) {
      console.warn("[AIService] instruction-override pattern detected (contained)", injection.patterns);
    }

    const actionId = this.emitAction("learn", `Processing ${message}`, "running");
    const agentEvents = AgentEventBus.getInstance();
    agentEvents.emit({ type: "task_started", taskId, label: message });

    // LÉLU as orchestrator: when the message asks a configured agent to
    // do work, delegate through the ONE runtime instead of answering
    // herself. The agent's own instructions, provider preference and
    // memory permissions apply; the result still flows through the
    // normal message + memory consolidation path below.
    const delegation = this.resolveDelegation(message);
    if (delegation) {
      try {
        // LÉLU CORE delegates through SHAMAN: the user named the agent, so
        // the route is that assignment, recorded with its owning executive.
        const { default: Shaman } = await import("./agents/Shaman");
        const memory = await this.getMemory();
        const result = await Shaman.getInstance().dispatch({
          objective: delegation.task,
          agentId: delegation.agent.id,
          delegatedBy: "lelu",
          // Attribute the agent's work to THIS cognitive turn.
          parentTaskId: taskId,
          // …and to THIS conversation. Without it the agent read memory with
          // no identity and could be handed the legacy shared window.
          scope: {
            userId: memory.scopeFor(options?.conversationId, delegation.task).userId,
            conversationId: options?.conversationId ?? null,
            sessionId: (await import("./memory/MemorySovereignty")).currentSessionId(),
          },
        });
        const response: AIResponse =
          result.ok && result.response
            ? result.response
            : {
                text: result.error ?? `${delegation.agent.name} could not complete the task.`,
                provider: "agent",
                model: "delegation",
                processingTime: 0,
                metadata: { intent: "delegation", success: false },
              };
        await memory.learn(message, response.text, taskId);
        // Delegated turns are still turns: both sides join the
        // conversation, or the next message loses the thread.
        await this.runtime.brain.getConversation().update(message);
        this.runtime.brain.getConversation().record("assistant", response.text);
        this.emitAction("learn", `${delegation.agent.name} completed`, "complete");
        agentEvents.emit({ type: "task_completed", taskId, label: `${delegation.agent.name} delegated` });
        // Bound like every other reply: unbound, it would land in whichever
        // conversation happened to be selected.
        const delegatedId = crypto.randomUUID();
        if (options?.conversationId) bindMessage(delegatedId, options.conversationId);
        this.emitMessage({
          id: delegatedId,
          role: "assistant",
          text: response.text,
          timestamp: Date.now(),
          provider: response.provider,
          confidence: response.metadata?.confidence as number | undefined,
          conversationId: options?.conversationId,
        });
        this.releaseUserTurn();
        return {
          ...response,
          metadata: { ...(response.metadata ?? {}), delegated: delegation.agent.name, messageId: delegatedId },
        };
      } catch (error) {
        // delegation failed at the orchestration level — fall through to
        // the normal pipeline so LÉLU answers instead of erroring out.
        console.error("[AIService] Delegation failed, answering directly", error);
      }
    }

    try {
      // Executive consultation: when the user addresses one of the five
      // executives (M.S. Ma'at / Architect / Engineering / Agent Forge),
      // fold that executive's real guidance into the request context.
      const boardContext = await this.resolveExecutiveConsult(message);
      const caretakerContext = this.resolveCaretakerConsult(message);

      // Inject the live cognitive context so LÉLU's model actually
      // "sees" her runtime state (self-model, projects, agents,
      // capabilities, UI) as part of the conversation context.
      let cognitiveContextText = "";
      try {
        // Loaded on the first real turn: the context builder imports the
        // tool registry and engineering workspace, which boot does not need.
        const { buildCognitiveContext, formatCognitiveContext } = await import("./cognition/CognitiveContext");
        const memory = await this.getMemory();
        // Identity, not just an id: project authorization needs the owner,
        // and the snapshot must not be assembled globally (M22.2).
        const snapshot = buildCognitiveContext(memory.scopeFor(options?.conversationId, message));
        // The same moment her words and windows were chosen from, so the reply
        // knows what she just said on screen and what they asked to return to.
        cognitiveContextText = [PresenceCore.getInstance().describeFor(options?.conversationId ?? null), formatCognitiveContext(snapshot)]
          .filter(Boolean)
          .join("\n\n");
        trace.record(
          "SELF_CONTEXT",
          `self-model + runtime state assembled (${cognitiveContextText.length} chars)`,
          {
            length: cognitiveContextText.length,
            identity: snapshot.self.identity.name,
            capabilities: snapshot.self.capabilities.length,
            activeProjects: snapshot.projects.length,
            activeAgents: snapshot.agents.length,
            autonomyLevel: snapshot.autonomyLevel,
            openImprovements: snapshot.pendingImprovements.length,
            recentErrors: snapshot.recentErrors.length,
          },
        );
      } catch (error) {
        console.error("[AIService] Cognitive context build failed (contained)", error);
        trace.record("SELF_CONTEXT", "FAILED to build cognitive context", {
          error: error instanceof Error ? error.message : String(error),
        });
      }

      const effectiveContext = [context?.trim(), cognitiveContextText, boardContext, caretakerContext]
        .filter((part): part is string => Boolean(part && part.length > 0))
        .join("\n\n");

      const streamId = crypto.randomUUID();
      // Annotate the latency probe so this turn's streamId appears in the
      // trace record alongside the exchangeId set by GenesisChat at T0.
      // The two IDs are separate UUIDs — this is the link that correlates them.
      latencyAnnotate("streamId", streamId);

      // Pre-bind the reply to its conversation before any await. Without
      // this, a concurrent turn from a different conversation can call
      // claimTurn() between now and the first stream token, and that token
      // would bind to the wrong conversation. Pre-binding wins the race.
      if (options?.conversationId) {
        bindMessage(streamId, options.conversationId);
      }

      // One AbortController per turn. Stored by conversationId so
      // cancelTurn() can reach it. Cleaned up in the finally block.
      const controller = new AbortController();
      if (options?.conversationId) {
        this.convControllers.set(options.conversationId, controller);
        if (this.pendingCancels.delete(options.conversationId)) {
          // Stopped before it started: settle as cancelled, without asking
          // a provider (some answer paths never look at the signal).
          controller.abort();
          throw new DOMException("Turn stopped before it started.", "AbortError");
        }
      }

      // SHORT-TERM CONVERSATION CONTEXT.
      //
      // Read the dialogue BEFORE this turn, then record this turn, so the
      // user's message is part of the active conversation state before
      // anything generates a response to it.
      //
      // Providers assemble `[...context, ...request.messages, {user, prompt}]`,
      // so `messages` carries the PRIOR turns and the current message
      // travels as `prompt`. Previously `messages` held only a copy of
      // the current message, which meant the model saw the same text
      // twice and no history at all — it could not know what it had
      // already asked or been told.
      const conversation = this.runtime.brain.getConversation();
      // The model's history is THIS conversation's, not the brain's one
      // shared window. That window holds every chat's turns interleaved,
      // so a question asked in chat B arrived after chat A's unanswered
      // question — and was answered as if it were A's (measured: "two
      // paragraphs about the telescope" came back as AI-video research).
      // A supplied conversation id that this store does not hold is NOT an
      // invitation to use the shared window: that window holds whichever chat
      // spoke last, which is precisely the cross-conversation inheritance
      // 2.2 exists to stop. With chats present, an unknown id gets no history
      // rather than someone else's. With no chats at all (first turn, a
      // headless caller) the shared window is still the only history there is.
      const perChatTurns = priorTurnsFor(options?.conversationId, message);
      const storeHasChats = (() => {
        try {
          return MultiChatStore.getInstance().listAll().length > 0;
        } catch {
          return false;
        }
      })();
      // The ONE place history may come from is the explicit adapter: it
      // names its source, and the only way to reach the shared window is a
      // first run with no chats at all. There is no implicit `?? shared`.
      const history = resolveTurnHistory({
        conversationId: options?.conversationId,
        perChatTurns,
        storeHasChats,
        sharedWindow: () => conversation.modelMessages(),
      });
      const priorTurns = history.turns;
      if (history.source !== "conversation") {
        CognitiveTrace.getInstance().record("TASK_CONTEXT", `history: ${history.source} — ${history.reason}`, {
          source: history.source,
          conversationId: options?.conversationId ?? null,
        });
      }
      conversation.record("user", message);

      // WP18: the conversational bridge reads this turn before anything
      // generates a reply — how the user prefers to collaborate, what
      // the thread already contains if it moved surfaces, the
      // self-challenges to her intended direction, and whether a
      // clarification is actually worth asking. It is deterministic and
      // calls no model; a failure here must never block the turn.
      let turnPreparation: ReturnType<TurnBridge["prepareTurn"]> | null = null;
      try {
        const TurnBridge = await this.getTurnBridge();
        turnPreparation = TurnBridge.getInstance().prepareTurn({
          message,
          ...(options?.conversationId ? { conversationId: options.conversationId } : {}),
          ...(options?.surface ? { surface: options.surface } : {}),
        });
        trace.record("SELF_CONTEXT", "conversational evaluation assembled", {
          mode: turnPreparation.mode,
          asking: turnPreparation.questioning?.action ?? "none",
          challenges: turnPreparation.challenges.length,
          initiatives: turnPreparation.initiatives.length,
          scope: turnPreparation.scope?.recommendation ?? "none",
        });
      } catch (error) {
        console.warn("[AIService] Conversational preparation failed (contained)", error);
      }
      const contextual = [effectiveContext, turnPreparation?.context]
        .filter((part): part is string => Boolean(part && part.trim()))
        .join("\n\n");

      // TWO controllers, by design, combined at the request: one per
      // conversation (convControllers — what cancelTurn/Stop aborts) and one
      // per turn (activeTurn — the tool loop's own stop). AbortSignal.any is
      // what keeps a Stop authoritative: aborting EITHER signal aborts the
      // composed one, so a provider can never keep streaming past a stop.
      const turn = new AbortController();
      this.activeTurn = turn;
      const request: AIRequest = {
        messages: priorTurns,
        prompt: message,
        signal: AbortSignal.any([turn.signal, controller.signal]),
        // This is the conversational turn, so LÉLU may invoke her real
        // tools here. Internal structured-output calls (reason()) leave
        // this unset and keep their pre-tool behaviour.
        allowTools: true,
        ...(contextual ? { context: contextual } : {}),
        ...(media && media.length > 0 ? { media } : {}),
        ...(options?.forceIntent ? { forceIntent: options.forceIntent } : {}),
        timestamp: Number(taskId),
        // True streaming: the provider pushes accumulated text as it
        // arrives and the UI renders it in place under `streamId`.
        onDelta: (() => {
          let firstDelta = true;
          return (text: string) => {
            if (firstDelta) {
              firstDelta = false;
              latencyMark("T3"); // first SSE chunk from provider
              latencyMark("T4"); // stream parser (same tick in this codebase)
            }
            PresenceCore.getInstance().noteTurn(options?.conversationId, "responding");
            this.emitStream(streamId, text, options?.conversationId);
          };
        })(),
        ...(options?.conversationId
          ? {
              conversationId: options.conversationId,
              drainSteering: () => {
                const queue = this.steering.get(options.conversationId!) ?? [];
                this.steering.delete(options.conversationId!);
                return queue;
              },
            }
          : {}),
      };

      // The request is about to run the existing planning + reasoning
      // stages — announce it so the workspace can show the task forming.
      agentEvents.emit({ type: "task_planning", taskId, plan: message.slice(0, 120) });

      // ONE canonical recall per turn: enrich() owns it, and the
      // memories it produced are handed forward so BrainResolver and
      // composeFromMemory consume them instead of re-querying.
      //
      // The router awaits a fresh tool-availability probe before its first
      // stage. Started here it overlaps with recall (measured 1.5-2.1 s of
      // archive search on a real turn) instead of starting after it; the
      // router then awaits this same in-flight refresh, never a second one.
      void import("./tools/ToolRegistry")
        .then(({ default: ToolRegistry }) => ToolRegistry.getInstance().ensureAvailability())
        .catch(() => undefined);
      await this.user.ready();
      const memory = await this.getMemory();
      this.memory = memory;
      const { request: enriched, memories: recalledForTurn } = await this.memory.enrich(request);
      // T2: provider request is about to begin.
      latencyMark("T2");
      const response = await this.runtime.process(enriched, { recalledMemories: recalledForTurn });

      trace.record(
        "RESPONSE",
        `answered by "${response.provider}" (${response.model}) in ${response.processingTime}ms`,
        {
          provider: response.provider,
          model: response.model,
          processingTime: response.processingTime,
          textLength: response.text.length,
          offline: Boolean(response.metadata?.offline),
          source: response.metadata?.source ?? null,
        },
      );

      const reasoning = (response.metadata?.reasoning as ReasoningResult | undefined) ?? null;
      const plan = (response.metadata?.plan as Plan | undefined) ?? null;

      this.emitAction("learn", "Response generated", "complete");
      agentEvents.emit({ type: "task_completed", taskId, label: message });

      // WP18: a reply is the end of an action, not the end of a
      // conversation. This measures the plan that was actually produced
      // and returns at most one evidence-backed sentence about what
      // follows. When there is nothing specific to say it returns null
      // and the reply is unchanged — at most one continuation every few
      // turns, never a generic offer of help.
      let replyText = response.text;
      let replyProvider = response.provider;
      const responseIsReal =
        response.provider !== "offline" && response.metadata?.success !== false;

      // THE LIMIT IS CHECKED, NOT HOPED FOR (H1.21D4).
      //
      // The directive asks for the conversation's limit in the first two
      // sentences, and a fresh six-turn run still dropped it on half the
      // turns. Here the reply itself is tested against the LIMIT line of
      // THIS conversation's own constraint block. A miss regenerates that
      // one reply inside the same turn, with the failure named; the first
      // reply and both verdicts stay in the record. A passing reply costs
      // no extra call. No account, session or credential is read here.
      // A direct reply reports work that has been done. Regenerating it for its wording did the work again: one
      // request for a new universe designed two (measured). Its words are the report's, so they stand.
      if (responseIsReal && !response.metadata?.direct) {
        try {
          const check = await this.checkReplyLimit({
            response,
            enriched,
            priorTurns,
            message,
            conversationId: options?.conversationId,
          });
          if (check) {
            replyText = check.final;
            this.lastReplyChecks.set(options?.conversationId ?? "chat:unscoped", check);
            trace.record(
              "RESPONSE",
              check.regenerated
                ? `limit check: first reply missed (${check.firstVerdict.reason}) — regenerated once, final ${check.finalVerdict.pass ? "holds" : "still misses"} "${check.limit}"`
                : `limit check: first reply held "${check.limit}" — no regeneration`,
              {
                limit: check.limit,
                limitSource: "constraint block of this conversation",
                firstPass: check.firstVerdict.pass,
                firstReason: check.firstVerdict.reason,
                regenerated: check.regenerated,
                finalPass: check.finalVerdict.pass,
                finalReason: check.finalVerdict.reason,
                correction: check.correction,
              },
            );
          }
        } catch (error) {
          console.warn("[AIService] Reply limit check failed (contained)", error);
        }
        // THE VOICE IS CHECKED, NOT HOPED FOR. A fallback engine that opens
        // with "That's huge", says "congrats", offers a menu of next tasks, or
        // gives a list of fixes for a bad day gets one correction. The first
        // reply and both verdicts stay in the trace.
        try {
          const voiceCheck = await this.checkReplyVoice({
            response: { ...response, text: replyText },
            enriched,
            message,
            conversationId: options?.conversationId,
          });
          if (voiceCheck.regenerated) {
            replyText = voiceCheck.final;
            replyProvider = voiceCheck.provider;
            trace.record(
              "RESPONSE",
              `voice check: first reply missed (${voiceCheck.firstVerdict.reason}) — regenerated once, final ${voiceCheck.finalVerdict.pass ? "passes" : "still misses"}`,
              {
                firstPass: voiceCheck.firstVerdict.pass,
                firstReason: voiceCheck.firstVerdict.reason,
                regenerated: true,
                finalPass: voiceCheck.finalVerdict.pass,
                finalReason: voiceCheck.finalVerdict.reason,
                correction: voiceCheck.correction,
              },
            );
          } else if (!voiceCheck.firstVerdict.pass) {
            trace.record("RESPONSE", `voice check: first reply missed (${voiceCheck.firstVerdict.reason}) — could not regenerate`, {
              firstPass: false,
              firstReason: voiceCheck.firstVerdict.reason,
              regenerated: false,
            });
          }
        } catch (error) {
          console.warn("[AIService] Reply voice check failed (contained)", error);
        }
      }

      try {
        const TurnBridge = await this.getTurnBridge();
        const bridge = TurnBridge.getInstance();
        const decision = turnPreparation?.questioning;
        if (
          decision?.action === "ask" &&
          decision.question &&
          response.text.includes("?") &&
          (response.text.includes(decision.question.slice(0, 24)) || response.text.trimEnd().endsWith("?"))
        ) {
          // Only counted as asked when the reply really contains it.
          bridge.noteQuestionAsked(decision, message, options?.conversationId);
        }
        // An offline notice or a failed turn is not a completed action:
        // appending "what follows from it" to an error would be a false
        // claim about work that did not happen.
        const completion = responseIsReal
          ? bridge.completeTurn({
              message,
              reply: replyText,
              ...(options?.conversationId ? { conversationId: options.conversationId } : {}),
              ...(options?.surface ? { surface: options.surface } : {}),
              ...(plan ? { plan } : {}),
            })
          : null;
        if (completion?.continuation) {
          replyText = `${response.text}\n\n${completion.continuation}`;
        }
      } catch (error) {
        console.warn("[AIService] Conversational completion failed (contained)", error);
      }

      // RESPONSE-FIRST: emit the message to the UI immediately so the user
      // sees the reply before any memory/cognition work blocks the thread.
      replyText = stripReplyMarkdown(replyText);
      this.emitMessage({
        id: streamId,
        role: "assistant",
        text: replyText,
        timestamp: Date.now(),
        provider: replyProvider,
        confidence: response.metadata?.confidence as number | undefined,
        reasoning,
        plan,
        conversationId: options?.conversationId,
      });

      const responseSucceeded =
        response.provider !== "offline" &&
        response.metadata?.success !== false;
      turnFailed = !responseSucceeded;

      // LÉLU's own turn joins the conversation synchronously so the NEXT
      // turn's context includes it — this must happen before return.
      conversation.record("assistant", replyText);

      // Memory consolidation, profile sync, and cognition update all run
      // AFTER the response has been delivered. They do not block the
      // caller; a failure here is contained and never surfaces as a chat
      // error. All work uses the ONE existing memory/brain path.
      let resolveConsolidation!: () => void;
      const consolidationPromise = new Promise<void>((resolve) => {
        resolveConsolidation = resolve;
      });
      this.pendingConsolidations.add(consolidationPromise);

      void (async () => {
        try {
          // Memory consolidation ALWAYS runs — online or offline.
          const memory = await this.getMemory();
          this.memory = memory;
          if (this.memory) {
            await this.memory.learn(message, replyText, taskId, options?.conversationId, {
              provenance: options?.transcript
                ? {
                    transcriptSource: options.transcript.source,
                    transcriptFinal: options.transcript.final,
                    transcriptAt: options.transcript.at,
                    ...(typeof options.transcript.confidence === "number"
                      ? { transcriptConfidence: options.transcript.confidence }
                      : {}),
                  }
                : undefined,
            });
          }
          // Refresh active memories now that this turn is recorded.
          await conversation.refresh(message);

          // Post-write profile sync: second recall so the user profile
          // picks up the fact just learned, which the pre-response recall
          // could not have seen.
          // Same conversation scope as the turn's own recall: the post-write
          // profile sync must not pull another chat's facts into this user's
          // profile either.
          const memories = await this.runtime.brain.recall(
            message,
            "post-write-profile-sync",
            memory.scopeFor(options?.conversationId, message),
          );
          for (const memory of memories) {
            await this.user.learn(memory.category, memory.response);
          }

          if (responseSucceeded) {
            this.runtime.brain.recordThinking(reasoning, plan);
          }

          const cognition = this.runtime.brain.cognitiveState();
          this.emitCognition({
            agents: cognition.agents,
            workspaces: cognition.workspaces,
            nodes: cognition.nodes,
            reasoning: cognition.reasoning,
            plan: cognition.plan,
          });
        } catch (postErr) {
          console.error("[AIService] Post-response async work failed (contained)", postErr);
        } finally {
          this.pendingConsolidations.delete(consolidationPromise);
          resolveConsolidation();
        }
      })();

      return {
        ...response,
        metadata: {
          ...(response.metadata ?? {}),
          action: actionId,
          cognition: true,
          memory: true,
          profile: true,
          // The id the reply was emitted under, so a caller that also
          // records it (EngineeringChat) writes the SAME message.
          messageId: streamId,
        },
      };
    } catch (error) {
      // User-initiated cancellation is not an error: the AbortController
      // we created fires a DOMException with name "AbortError". Return a
      // silent cancelled response so the UI can settle without a toast.
      const isCancelled =
        (error instanceof DOMException && error.name === "AbortError") ||
        (error instanceof Error && error.name === "AbortError");
      if (isCancelled) {
        return {
          text: "",
          provider: "cancelled",
          model: "cancelled",
          processingTime: 0,
          metadata: { intent: "cancelled", success: false },
        };
      }

      turnFailed = true;
      this.emitAction("learn", "Response failed", "error");
      agentEvents.emit({
        type: "task_failed",
        taskId,
        label: message,
        error: error instanceof Error ? error.message : String(error),
      });
      const errorText = PromptInjectionGuard.getInstance().redactSecrets(
        error instanceof Error ? error.message : String(error),
      );
      // Record the failure stage in the latency trace.
      // PromptInjectionGuard.redactSecrets() already removed tokens/keys above.
      // Use stage "D" (Provider) since this catch wraps the entire provider path;
      // a more specific stage would require re-throwing at each sub-boundary.
      latencyTraceError("D=Provider", errorText || "Unknown provider error");

      this.emitNotification({
        title: "Lélu Error",
        description: errorText,
      });

      return {
        text: errorText || "Unknown AI error.",
        provider: "error",
        model: "error",
        processingTime: 0,
        metadata: {
          intent: "error",
          success: false,
          error: errorText || "Unknown AI error.",
        },
      };
    } finally {
      if (options?.conversationId) {
        this.convControllers.delete(options.conversationId);
      }
      this.releaseUserTurn();
      PresenceCore.getInstance().noteTurn(options?.conversationId, null, turnFailed);
      this.emitThinking(false);
      this.emitSpeaking(false);
      this.emitListening(false);
      // Close the turn even when the pipeline threw — a half-open trace
      // would silently swallow the next turn's evidence.
      trace.end();
      this.activeTurn = null;
    }
  }

  /** Release this turn's claim on the conversation. */
  private releaseUserTurn(): void {
    this.activeUserTurns = Math.max(0, this.activeUserTurns - 1);
    this.lastUserTurnAt = Date.now();
  }

  /**
   * Is a user turn in flight, or was one just handled?
   *
   * Autonomous cognition calls this and defers, so a self-study cycle
   * never runs on top of an active conversation. The short grace period
   * after a reply keeps LÉLU from cutting straight back into an
   * autonomous update while the user is reading and replying.
   */
  public isUserTurnActive(graceMs = 8_000): boolean {
    if (this.activeUserTurns > 0) return true;
    return this.lastUserTurnAt > 0 && Date.now() - this.lastUserTurnAt < graceMs;
  }

  /**
   * Keep proactive answers on the ordinary chat path without stealing new
   * questions, commands, or unrelated requests from the user.
   */
  private looksLikeProactiveAnswer(message: string, questionText: string): boolean {
    const normalized = message.trim().toLowerCase();
    if (normalized.length < 2 || normalized.endsWith("?")) {
      return false;
    }
    if (/^(what|why|how|when|where|who|can you|could you|would you|please|search|find|show|tell me|run|start|create|build|fix|pause|resume|stop)\b/.test(normalized)) {
      return false;
    }
    if (/\b(i want|i prefer|i like|i love|focus on|prioritize|track|watch|work on|remember|do not|don't|yes|no|the priority|use)\b/.test(normalized)) {
      return true;
    }
    // Short topic lists are common answers to the news-preference prompt.
    if (/\b(news|technology|tech|ai|science|markets|politics|gaming|local|business|world)\b/.test(normalized) && normalized.length < 180) {
      return true;
    }
    // A pending blocking decision accepts a concise directive even when it
    // does not use a first-person phrase.
    return questionText.length > 0 && normalized.length < 240 && !/[.!?]$/.test(normalized);
  }

  /**
   * Delegate a task to a configured agent through the ONE runtime,
   * provider chain, and memory path.
   *
   * The agent's own instructions become the system prompt; its
   * preferred + fallback providers are honored by the ProviderResolver
   * (tried first, then the normal priority chain); memory consolidation
   * respects the agent's memory permission (never forced). This is the
   * orchestration primitive LÉLU uses to hand work to specialists —
   * chat, agents, and creative tools all share the same architecture.
   */
  /**
   * A conversation was deleted: purge its session memories and the cognitive
   * observations made in it. Durable user facts survive, with their origin
   * intact — deleting a chat is not a request to forget the user (WP06).
   */
  public async forgetConversation(conversationId: string): Promise<{
    memories: number;
    nodes: number;
    cloud: { attempted: number; removed: number; queued: number; tombstoned: boolean };
  }> {
    if (!this.initialized) {
      await this.initialize();
    }
    const result = await this.runtime.brain.forgetConversation(conversationId);
    // The cloud mirror is a persistence pathway too (M22.6, WP02): removing the
    // rows is best-effort and never blocks or fails the local deletion. What
    // could not be removed is queued, not forgotten (M22.7, WP02).
    const cloud = await this.eraseRemoteMemories(result.memoryIds);
    return { memories: result.memories, nodes: result.nodes, cloud };
  }

  /**
   * Remove a set of ids from the cloud, or queue them for retry.
   *
   * One place decides what "the cloud copy is gone" means, so a single delete
   * and a conversation purge cannot report it differently.
   */
  private async eraseRemoteMemories(ids: string[]): Promise<{
    attempted: number; removed: number; queued: number; tombstoned: boolean;
  }> {
    const ledger = DeletionLedger.getInstance();
    let removed = 0;
    let queued = 0;
    let tombstoned = false;
    for (const id of ids) {
      const result = await SupabasePersistence.getInstance().forgetMemory(id, ledger.fingerprintFor(id));
      if (result.ok) {
        removed += 1;
        tombstoned = tombstoned || result.tombstoned;
      } else {
        // Signed out is not a failure to retry — there is no user to act for.
        // Anything else is queued durably and retried after the next sign-in.
        if (result.reason !== "signed_out") ledger.queueRemote(id, ledger.fingerprintFor(id));
        queued += 1;
      }
    }
    return { attempted: ids.length, removed, queued, tombstoned };
  }

  /**
   * The user deleted ONE memory from the Memory panel. This is the same
   * authoritative path the brain already used (store record + cognitive
   * observation + graph node); the panel is only a caller of it. Deleting a
   * conversation is forgetConversation — this never touches anything else.
   */
  public async forgetMemory(id: string): Promise<{
    removed: boolean;
    nodes: number;
    checkpoints: number;
    ledgerRecorded: boolean;
    cloud: { attempted: number; removed: number; queued: number; tombstoned: boolean };
  }> {
    if (!this.initialized) {
      await this.initialize();
    }
    const result = await this.runtime.brain.forgetMemory(id);
    // The deleted record's cloud copy goes with it, and this time the answer is
    // reported rather than assumed (M22.7). A copy that survives is queued for
    // retry, and the panel is told — a local delete is not a universal one.
    const cloud = await this.eraseRemoteMemories([id]);
    return { ...result, cloud };
  }

  /**
   * M22.6: what automatic memory healing has actually done, what the deletion
   * gate has filtered, and how many deletions are provable. Counts and ids of
   * deletions only — never the text of a deleted statement.
   */
  public memoryIntegrityStatus(): {
    healing: HealingStatus | null;
    guard: GuardStats;
    ledger: { entries: number; oldest: number | null; newest: number | null };
    cloud: { connected: boolean; tombstones: boolean; pendingDeletions: number; exhausted: number };
  } {
    const remote = DeletionLedger.getInstance().remoteSummary();
    return {
      healing: MemoryHealing.getInstance().status(),
      guard: DeletionGuard.getInstance().stats(),
      ledger: DeletionLedger.getInstance().summary(),
      cloud: {
        ...SupabasePersistence.getInstance().memoryCloudStatus(),
        exhausted: remote.exhausted,
      },
    };
  }

  /** Retry the deletions the cloud has not confirmed (maintenance path). */
  public async flushUnconfirmedDeletions(): Promise<{ attempted: number; cleared: number; remaining: number }> {
    return SupabasePersistence.getInstance().flushDeletionOutbox();
  }

  /** Run the boot-time healer now (maintenance/verification; the boot path schedules it). */
  public async healMemoryNow(): Promise<HealingStatus> {
    if (!this.initialized) {
      await this.initialize();
    }
    return MemoryHealing.getInstance().heal();
  }

  /**
   * M22.5: what historical residue exists, and (unless dryRun) clean the part
   * that the deletion ledger can prove. Defaults to a dry run — reading never
   * changes storage.
   */
  public async residueReport(options: { dryRun?: boolean; limit?: number } = {}): Promise<ResidueReport> {
    if (!this.initialized) {
      await this.initialize();
    }
    const { default: ResidueMigration } = await import("./memory/ResidueMigration");
    return ResidueMigration.getInstance().run(options);
  }

  /** Explicit review of one quarantined checkpoint: forget it, or keep it. */
  public async reviewMemoryResidue(projectId: string, action: "forget" | "keep"): Promise<ResidueReport> {
    if (!this.initialized) {
      await this.initialize();
    }
    const { default: ResidueMigration } = await import("./memory/ResidueMigration");
    return ResidueMigration.getInstance().review(projectId, action);
  }

  public async delegate(
    agent: LeluAgent,
    task: string,
    projectContext?: string,
    /** The turn this agent runs inside (M22.1). */
    scope?: AgentTaskScope,
    /** The ConversationRegistry record this run's usage belongs to (WP19). */
    usageConversationId?: string,
    /** WP13: a dialogue turn — answered by a model, never by a keyword stage. */
    conversationOnly = false,
    /** P7: supervised-run options (tool calling, provider lane preference, stable task id, observer). */
    options: {
      allowTools?: boolean;
      preferredProviders?: string[];
      taskIdOverride?: string;
      onToolEvent?: (event: ToolLifecycleEvent) => void;
    } = {},
    /**
     * H1.21: this agent's OWN earned development block, appended to its
     * system prompt. Passed by AgentRunner, which owns agent lifecycle;
     * AIService never reads personality storage itself.
     */
    development?: string,
  ): Promise<AIResponse> {
    const message = task.trim();
    const events = AgentEventBus.getInstance();
    const taskId = String(Date.now());

    if (!message) {
      return {
        text: "The task is empty — give the agent something to do.",
        provider: "brain",
        model: "empty-input",
        processingTime: 0,
        metadata: { intent: "idle", success: true },
      };
    }

    if (!this.initialized) {
      await this.initialize();
    }

    events.emit({
      type: "task_started",
      taskId,
      label: `${agent.name}: ${message.slice(0, 90)}`,
    });

    const systemContent = agentSystemPrompt(agent, development);
    let agentContext = projectContext?.trim() ?? "";
    try {
      // The agent snapshot is built for THIS invocation, or not at all.
      // An agent with no conversation gets operational state only; it no
      // longer receives every project and checkpoint on the install.
      const { buildCognitiveContext, formatCognitiveContext } = await import("./cognition/CognitiveContext");
      const contextText = formatCognitiveContext(
        buildCognitiveContext(
          scope
            ? { userId: scope.userId, conversationId: scope.conversationId, sessionId: scope.sessionId }
            : undefined,
        ),
      );
      agentContext = [agentContext, contextText].filter(Boolean).join("\n\n");
    } catch { /* contained */ }
    const request: AIRequest = {
      messages: [
        { role: "system", content: systemContent },
        { role: "user", content: message },
      ],
      prompt: message,
      timestamp: Number(taskId),
      ...(scope?.conversationId ? { conversationId: scope.conversationId } : {}),
      // WP19: usage of this run is attributed to the agent and its registry record.
      agentId: agent.id,
      // Per-agent capability scope travels with the request into schema
      // selection and dispatch. Absent only for the unrestricted main runtime.
      capabilityScope: agent.capabilityScope ?? capabilityScopeForTools(agent.tools),
      ...(usageConversationId ? { usageConversationId } : {}),
      ...(conversationOnly ? { conversationOnly: true, forceIntent: "chat" as const } : {}),
      ...(agentContext ? { context: agentContext } : {}),
      ...(options.allowTools !== undefined ? { allowTools: options.allowTools } : {}),
      ...(options.allowTools === true ? { toolSchemasRequired: true } : {}),
      ...(options.taskIdOverride ? { taskIdOverride: options.taskIdOverride } : {}),
      ...(options.onToolEvent ? { onToolEvent: options.onToolEvent } : {}),
      ...(options.preferredProviders?.length
        ? { preferredProviders: options.preferredProviders }
        : agent.provider
          ? {
              preferredProviders: [agent.provider, agent.fallbackProvider].filter(
                (name): name is string => Boolean(name),
              ),
            }
          : {}),
    };

    try {
      // Honor the agent's DECLARED memory access on the read side too.
      // `memoryAccess` ("none" | "read" | "read-write") was only ever
      // consulted for WRITES below, so an agent configured with "read"
      // (e.g. the Research Agent template) never actually received any
      // recalled memory — its declared capability was disconnected.
      // This reuses the ONE existing memory path (MemoryBridge.enrich,
      // the same call the main chat route makes); it does not introduce
      // a second retrieval route, and the agent's own system prompt is
      // preserved because enrich() appends rather than replaces.
      const canReadMemory = agent.memoryAccess === "read" || agent.memoryAccess === "read-write";
      if (canReadMemory) await this.user.ready();
      const memory = canReadMemory ? await this.getMemory() : null;
      const enrichedForAgent = memory ? await memory.enrich(request) : null;

      const response = await this.runtime.process(
        enrichedForAgent?.request ?? request,
        enrichedForAgent ? { recalledMemories: enrichedForAgent.memories } : undefined,
      );

      // Memory consolidation honors the agent's memory permission.
      // A read-only agent never writes; a read-write agent learns the
      // same way the main dialogue does (through the ONE memory path).
      if (agent.permissions.canWriteMemory && agent.memoryAccess === "read-write") {
        // An agent's report is DERIVED material about its own work, never the
        // user's words; it is stored with that provenance and the run's scope.
        const writeMemory = await this.getMemory();
        await writeMemory.learn(message, response.text, taskId, request.conversationId, {
          sourceType: "agent-reported",
        });
      }

      // LÉLU always remembers that the agent worked, so cognition can
      // reference agent activity later — without persisting agent task
      // content when the agent is read-only.
      await this.runtime.brain.rememberSystem(
        `Agent "${agent.name}" (${agent.role || "specialist"}) completed a task: ${message.slice(0, 140)}.`,
        ["agent", agent.name.toLowerCase(), "task", "delegation"],
      );

      events.emit({ type: "task_completed", taskId, label: `${agent.name} finished` });

      return response;
    } catch (error) {
      const messageText = error instanceof Error ? error.message : String(error);
      events.emit({
        type: "task_failed",
        taskId,
        label: `${agent.name} failed`,
        error: messageText,
      });
      return {
        text: messageText || "Agent execution failed.",
        provider: "error",
        model: "error",
        processingTime: 0,
        metadata: { intent: "error", success: false, error: messageText },
      };
    }
  }

  /**
   * Consult the Executive Board when the user addresses an executive.
   * Returns the executive's grounded guidance as a context string, or
   * an empty string for ordinary conversation. No second brain — the
   * board maps directly to the existing runtime systems.
   */
  private async resolveExecutiveConsult(message: string): Promise<string> {
    const lower = message.toLowerCase();
    if (!/\b(ma.?at|sentinel|security|protect|vulnerab|permission|architect|architecture|dependency|coherence|engineering|engineer|build|implement|integration|deploy|agent forge|forge|create an? agent|new agent|specialist|swarm)\b/.test(lower)) {
      return "";
    }
    const { default: ExecutiveBoard } = await import("./executive/ExecutiveBoard");
    const board = ExecutiveBoard.getInstance();

    if (/\b(ma.?at|sentinel|security|protect|vulnerab|permission)\b/.test(lower)) {
      return this.formatConsult(board.consult("maat", message));
    }
    if (/\b(architect|architecture|dependency|coherence)\b/.test(lower)) {
      return this.formatConsult(board.consult("architect", message));
    }
    if (
      /\b(engineering|engineer|build|implement|integration|deploy)\b/.test(lower) &&
      /\b(system|architecture|api|infrastructure|pipeline|workspace)\b/.test(lower)
    ) {
      return this.formatConsult(board.consult("engineering", message));
    }
    if (/\b(agent forge|forge|create an? agent|new agent|specialist|swarm)\b/.test(lower)) {
      return this.formatConsult(board.consult("forge", message));
    }
    return "";
  }

  private formatConsult(consultation: BoardConsultation): string {
    return `[${consultation.executiveName} engaged — autonomy L${consultation.securityLevel}] ${consultation.guidance}`;
  }

  /**
   * Engage Caretaker's health/bioengineering intelligence when a request
   * is health- or biology-related. Adds evidence grading, safety framing,
   * the bioengineering workflow and biosecurity redirects as context —
   * never a second brain, never a clinical claim.
   */
  private resolveCaretakerConsult(message: string): string {
    const health = HealthIntelligence.getInstance();
    const consultation = health.consult(message);
    const hasHealthData = health.assessHealthData(message).isHealthData;
    const engaged = consultation.domain !== "general" || hasHealthData;
    if (!engaged) {
      return "";
    }

    const parts = [
      `[Caretaker — ${consultation.domainLabel} · evidence grade: ${consultation.evidenceGrade}]`,
      consultation.framing,
    ];
    if (consultation.workflow) {
      parts.push(`Workflow: ${consultation.workflow.join(" → ")}`);
    }
    if (consultation.safetyNote) {
      parts.push(`⚠ ${consultation.safetyNote}`);
    }
    return parts.join("\n");
  }

  /**
   * Detect "delegate X to <agent>" style requests against the real
   * configured agents. Returns the matched agent and the extracted task,
   * or null when the message is a normal conversation.
   */
  private resolveDelegation(message: string): { agent: LeluAgent; task: string } | null {
    const patterns = [
      /^delegate\s+(.+?)\s+to\s+(.+)$/i,
      /^(?:ask|have|tell)\s+(?:the\s+)?(.+?)\s+(?:to|about)\s+(.+)$/i,
      /^use\s+(.+?)\s+for\s+(.+)$/i,
      /^send\s+(.+?)\s+to\s+(.+)$/i,
    ];
    const agents = AgentStore.getInstance().runnable();
    if (agents.length === 0) {
      return null;
    }
    for (const pattern of patterns) {
      const match = message.trim().match(pattern);
      if (!match) {
        continue;
      }
      const first = match[1].trim();
      const second = match[2].trim();
      // Try [agent, task] then [task, agent] — the sentence can phrase
      // either way ("delegate X to the designer" / "have the designer to X").
      const attempts: [string, string][] = [
        [first, second],
        [second, first],
      ];
      for (const [agentPart, taskPart] of attempts) {
        const clean = agentPart.toLowerCase().replace(/^(?:the\s+)?(?:agent\s+)?/, "");
        const agent = agents.find((item) => item.name.toLowerCase() === clean);
        if (agent && taskPart.length > 0) {
          return { agent, task: taskPart };
        }
      }
    }
    return null;
  }

  /**
   * Read-only snapshot of stored long-term memories, newest
   * first, for the Memory panel. Safe to poll — it never
   * mutates state and never throws.
   */
  public async getMemories(limit = 200): Promise<
    { id: string; category: string; prompt: string; response: string; confidence: number; timestamp: number }[]
  > {
    if (!this.initialized) {
      return [];
    }

    try {
      // A turn answers before its memory is written. Asked right after it, this
      // must include what was just taught; a write that hangs must not hold it.
      await Promise.race([this.waitForPendingConsolidations(), new Promise((resolve) => setTimeout(resolve, 2000))]);
      const patterns = await this.runtime.brain.recallAll();
      return patterns
        .slice()
        .sort((a: any, b: any) => (b.updatedAt ?? b.timestamp ?? 0) - (a.updatedAt ?? a.timestamp ?? 0))
        .slice(0, limit)
        .map((pattern: any) => ({
          id: pattern.id,
          category: pattern.category ?? "general",
          prompt: pattern.prompt ?? "",
          response: pattern.response ?? "",
          confidence: pattern.confidence ?? 0,
          timestamp: pattern.updatedAt ?? pattern.timestamp ?? Date.now(),
        }));
    } catch (error) {
      console.error("[AIService] Failed to read memories", error);
      return [];
    }
  }

  /**
   * COGNITION → PROVIDER CHAIN.
   *
   * Reason over a prompt that did not come from the user. Runs the
   * SAME priority-ordered provider fallback the chat pipeline uses
   * (one ProviderResolver, one AIProviderRegistry) but skips the
   * conversational resolvers, so a self-study objective is answered
   * as reasoning rather than re-routed as a search or a command.
   *
   * A provider failure is not a cognition failure: the chain moves to
   * the next authorized provider by itself, and if every one fails the
   * result comes back with `metadata.success === false` instead of
   * throwing — the caller keeps its state and continues.
   */
  /**
   * Autonomous deliberation — the SAME decision path as a chat turn,
   * entered without a user message.
   *
   * This is deliberately reason()'s route (straight to ProviderResolver,
   * so the intent resolvers do not claim the turn) with tools ENABLED,
   * which means the decision is made by the existing native tool loop:
   * the model reasons over the capability surface cognition already
   * assembles and chooses to answer, call a tool, run a workflow, ask
   * for something, or do nothing. There is no second cognition here and
   * no rule engine — only the existing loop, reached from a trigger
   * that is not a user typing.
   */
  public async deliberate(
    prompt: string,
    options: { system?: string; maxTokens?: number; operation?: string } = {},
  ): Promise<AIResponse> {
    if (!this.initialized) {
      await this.initialize();
    }
    // The prompt travels as `prompt` ONLY. Every provider appends it as the
    // trailing user turn (trailingUserTurn), so also putting it in `messages`
    // sent the whole thing twice — measured at 91,463 duplicated characters
    // per planning call, which doubled the request and got it refused.
    const messages = [
      ...(options.system ? [{ role: "system" as const, content: options.system }] : []),
    ];
    try {
      return await this.runtime.reason({
        messages,
        prompt,
        // The one thing that differs from reason(): autonomous work is
        // allowed to act, not only to conclude.
        allowTools: true,
        maxTokens: options.maxTokens ?? 2048,
        ...(options.operation ? { operation: options.operation } : {}),
        timestamp: Date.now(),
      });
    } catch (error) {
      return {
        text: "",
        provider: "error",
        model: "deliberate",
        processingTime: 0,
        metadata: {
          success: false,
          error: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  public async reason(
    prompt: string,
    options: { system?: string; model?: string; temperature?: number; maxTokens?: number; operation?: string; signal?: AbortSignal } = {},
  ): Promise<AIResponse> {
    if (!this.initialized) {
      await this.initialize();
    }

    // Same rule as deliberate(): the prompt is the trailing turn the provider
    // adds. Duplicating it here doubled every internal reasoning request.
    const messages = [
      ...(options.system ? [{ role: "system" as const, content: options.system }] : []),
    ];

    // The planner's catalogue of every tool schema is the one internal prompt
    // that outgrows a provider's context. It is fitted here, at the seam where
    // the request is actually dispatched, so no planning logic changes shape.
    const planning = /task planner/i.test(options.system ?? "");
    const fittedPrompt = planning ? fitPlannerPrompt(prompt) : prompt;

    try {
      return await this.runtime.reason({
        messages,
        prompt: fittedPrompt,
        model: options.model,
        temperature: options.temperature,
        maxTokens: options.maxTokens,
        ...(options.operation ? { operation: options.operation } : {}),
        ...(options.signal ? { signal: options.signal } : {}),
        timestamp: Date.now(),
      });
    } catch (error) {
      // The resolver already contains provider failures; anything that
      // escapes here is a runtime fault, and cognition still continues.
      return {
        text: "",
        provider: "offline",
        model: "offline",
        processingTime: 0,
        metadata: {
          success: false,
          reason: error instanceof Error ? error.message : String(error),
        },
      };
    }
  }

  /**
   * Recall from the ONE memory implementation (Brain → MemoryEngine).
   * Used by cognition to retrieve relevant memory before reasoning.
   * Never throws — an empty recall is a valid answer.
   */
  public async recall(query: string): Promise<(
    Pick<import("../brain/ResponsePattern").default, "id" | "category" | "prompt" | "response" | "confidence" | "context" | "createdAt" | "updatedAt">
  )[]> {
    if (!this.initialized) {
      return [];
    }
    try {
      const patterns = await this.runtime.brain.recall(query);
      // The date and origin travel too: without them every recalled fact read
      // as "undated, no source", however well it had been recorded.
      return patterns.map((pattern) => ({
        id: pattern.id,
        category: pattern.category,
        prompt: pattern.prompt ?? "",
        response: pattern.response ?? "",
        confidence: pattern.confidence ?? 0,
        context: pattern.context,
        createdAt: pattern.createdAt,
        updatedAt: pattern.updatedAt,
      }));
    } catch {
      return [];
    }
  }

  /**
   * Consolidate a durable learning into long-term memory through the
   * existing Brain — no second memory system. `kind` picks the layer
   * the Brain already maintains: "knowledge" for what she learned about
   * the world, "system" for what she learned about herself.
   */
  /**
   * The Brain's own reflection over long-term memory (themes, insights,
   * priorities). Null when the runtime has not initialised: reflection
   * never boots the runtime as a side effect.
   */
  public async reflectOnMemory(): Promise<Awaited<ReturnType<AIRuntime["brain"]["reflect"]>> | null> {
    if (!this.initialized) return null;
    try {
      return await this.runtime.brain.reflect();
    } catch {
      return null;
    }
  }

  /** The chat turn in flight, if any — what cancelActiveTurn() stops. */
  private activeTurn: AbortController | null = null;

  /**
   * Stop the current chat turn: the in-flight model request is aborted
   * (where the provider supports it), no further tool runs, and the turn
   * resolves with what already ran. Background tasks are separate — stop
   * those with TaskExecutor.cancel(taskId). Returns false when idle.
   */
  public cancelActiveTurn(reason = "stopped by the user"): boolean {
    const turn = this.activeTurn;
    if (!turn || turn.signal.aborted) return false;
    turn.abort(reason);
    return true;
  }

  public isTurnActive(): boolean {
    return Boolean(this.activeTurn && !this.activeTurn.signal.aborted);
  }

  public async consolidate(
    kind: "knowledge" | "system",
    summary: string,
    keywords: string[],
    provenance: Record<string, unknown> = {},
  ): Promise<boolean> {
    if (!this.initialized) {
      return false;
    }
    try {
      if (kind === "system") {
        await this.runtime.brain.rememberSystem(summary, keywords, provenance);
      } else {
        await this.runtime.brain.rememberKnowledge(summary, keywords, provenance);
      }
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Read-only snapshot of every registered AI provider and
   * knowledge/research provider, for the Providers panel.
   */
  public getProviders(): {
    ai: ReturnType<AIRuntime["aiProviderList"]>;
    knowledge: ReturnType<AIRuntime["knowledgeProviderList"]>;
  } {
    return {
      ai: this.runtime.aiProviderList(),
      knowledge: this.runtime.knowledgeProviderList(),
    };
  }

  public async getProviderHealth() {
    return await this.runtime.aiProviderHealthList();
  }

  /**
   * Expose the knowledge-provider registry so cognition and the
   * cognitive loop can invoke providers directly (research, health
   * checks, capability validation). The SAME registry the chat
   * pipeline uses — no duplicate provider system.
   */
  /** The runtime's own router context, for a tool call outside a turn. Null until initialized. */
  public toolContext(
    prompt: string,
    scope?: { conversationId?: string | null },
  ): import("./router/RouterContext").default | null {
    return this.initialized ? this.runtime.toolContext(prompt, scope ?? undefined) : null;
  }

  public getKnowledgeProviderRegistry(): import("./ProviderRegistry").default {
    return this.runtime.core.getKnowledgeProviders();
  }

  /**
   * The ONE AI provider registry — the same instance the chat pipeline
   * and cognition both resolve through. Exposed so the Providers panel
   * and the integration verification can inspect real registry state
   * (priority order, failures, cooldowns, which provider actually
   * answered) instead of inferring it. There is no second registry.
   */
  public getAIProviderRegistry(): import("./AIProviderRegistry").default {
    return this.runtime.core.getAIProviders();
  }

  /**
   * Combined, read-only API Status snapshot for the API Status
   * tab: live registry runtime state (active provider, per-provider
   * last success/failure/cooldown/usage) plus each provider's own
   * health report and the knowledge/research provider list.
   * Never contains credentials — only safe status diagnostics.
   */
  public async getApiStatus(): Promise<{
    activeProvider: string | null;
    runtime: ReturnType<AIRuntime["aiProviderRuntimeStatus"]>;
    health: Awaited<ReturnType<AIRuntime["aiProviderHealthList"]>>;
    knowledge: ReturnType<AIRuntime["knowledgeProviderList"]>;
  }> {
    let health: Awaited<ReturnType<AIRuntime["aiProviderHealthList"]>> = [];
    try {
      health = await this.runtime.aiProviderHealthList();
    } catch (error) {
      console.error("[AIService] Provider health check failed", error);
    }

    const runtime = this.runtime.aiProviderRuntimeStatus();

    return {
      activeProvider: runtime.activeProvider,
      runtime,
      health,
      knowledge: this.runtime.knowledgeProviderList(),
    };
  }

  /**
   * Read-only execution trace of the request pipeline, for the
   * Logs panel — one entry per stage per request.
   */
  public getExecutionLogs() {
    return this.runtime.executionLogs();
  }

  /**
   * Provider fallback-chain health. `inspect()` never touches the
   * network; `verifyLive()` makes REAL requests and is what production
   * should call when credentials exist. Neither ever reports a
   * missing API key as a healthy provider.
   */
  public providerHealth() {
    return this.runtime.providerHealth();
  }

  /**
   * Local-first model/hardware routing snapshot (hardware tier,
   * offline mode, model catalog, degraded state) for the Settings
   * panel. Never contains credentials.
   */
  public modelSystemStatus() {
    return this.runtime.modelSystemStatus();
  }

  /** Persist and apply the explicit LOCAL / OFFLINE mode switch. */
  public setOfflineMode(enabled: boolean): void {
    this.runtime.setOfflineMode(enabled);
  }

  public isOfflineMode(): boolean {
    return this.runtime.isOfflineMode();
  }

  /**
   * Full live local runtime status — hardware, backends, all 13
   * capabilities, job queue, and offline mode — probed from the
   * actual companion runtimes. Same source the settings panel
   * renders; never fakes availability.
   */
  public async localRuntimeStatus() {
    return await this.runtime.localRuntimeStatus();
  }

  /**
   * Read-only snapshot of every registered device/native capability
   * and its REAL availability + permission state — the Device panel
   * and LÉLU's cognition both read from this same source. Never throws.
   */
  public async nativeCapabilities(): Promise<CapabilityStatus[]> {
    try {
      const { registerAllNativeCapabilities } = await import("./native");
      registerAllNativeCapabilities();
    } catch {
      // registration already happened or is failing — snapshot below
      // still returns what it can.
    }
    try {
      return await this.native.snapshot();
    } catch (error) {
      console.error("[AIService] Capability snapshot failed", error);
      return [];
    }
  }

  /**
   * Execute a device/native capability through its REAL path
   * (availability + permission gating). Emits the same agent events
   * the workspace renders, and consolidates a durable memory of the
   * action through the EXISTING memory path. Never fakes success.
   */
  public async runCapability(
    id: string,
    payload: Record<string, unknown> = {},
  ): Promise<CapabilityResult> {
    try {
      const { registerAllNativeCapabilities } = await import("./native");
      registerAllNativeCapabilities();
    } catch {
      // ignore — invoke below reports unknown capability honestly
    }

    const events = AgentEventBus.getInstance();
    const taskId = String(Date.now());
    events.emit({ type: "tool_selected", taskId, tool: "device", label: id });
    events.emit({ type: "tool_started", taskId, tool: "device", label: id });

    const result = await this.native.invoke(id, payload);

    events.emit({
      type: "tool_result",
      taskId,
      tool: "device",
      result: result.ok ? `${id} completed` : `${id} failed: ${result.error ?? "unknown error"}`,
    });

    // Remember the outcome through the ONE memory path so future
    // cognition knows what this device can and cannot do.
    try {
      if (result.ok) {
        await this.runtime.brain.rememberSystem(
          `Device capability "${id}" executed successfully${result.error ? `: ${result.error}` : ""}.`,
          ["device", "capability", id.split(".")[0] ?? id],
        );
      } else {
        await this.runtime.brain.rememberSystem(
          `Device capability "${id}" is unavailable: ${result.error ?? "unknown reason"}.`,
          ["device", "capability", "unavailable", id.split(".")[0] ?? id],
        );
      }
    } catch {
      // memory write must never fail a capability call
    }

    return result;
  }

  public ready(): boolean {
    return this.runtime.isReady();
  }

  public async shutdown(): Promise<void> {
    if (!this.initialized) {
      return;
    }

    await this.runtime.shutdown();
    this.initialized = false;
  }
}
