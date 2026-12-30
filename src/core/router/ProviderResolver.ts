/**
 * ==========================================================
 * LÉLU
 * PROVIDER RESOLVER
 * ==========================================================
 *
 * Priority-ordered provider fallback. A provider failure is
 * recorded and quarantined briefly by the registry; the next
 * configured provider is attempted immediately.
 */

import { continuationContext, isMissionResume, missionResumeContext } from "./continuationContext";
import { finalRoundGuard, flattenToolHistory } from "./finalRound";
import { resolveFirst } from "../resolveEnv";
import { classifyChainFailure } from "../voice/turnFailure";
import { classifyProviderFailure, isAuthRejection } from "../AIProviderRegistry";
import { contradictedCaptureClaims, contradictionNote, claimEvidenceCounts, freshnessCorrection, groundingNote, ungroundedClaims, type EarlierToolRun } from "../tools/ClaimGrounding";
import { memoryProvenanceNote, readMemory } from "../memory/MemoryProvenance";
import StandingInstructions from "../governance/StandingInstructions";
import {
  formatTurnMetrics,
  newTurnMeasurement,
  noteFallback,
  noteFirstText,
  noteProviderAttempt,
  noteProviderFailure,
  summarizeTurn,
} from "./TurnMetrics";
import { EmptyCompletionError } from "../../providers/openaiTools";
import { DEFAULT_OUTPUT_TOKENS } from "../../providers/AIProvider";
import type AIProvider from "../../providers/AIProvider";
import type { AIMessage, AIRequest, AIResponse, ToolLifecycleEvent } from "../../providers/AIProvider";
import { DEFAULT_VISION_MODEL } from "../../providers/OpenRouterProvider";
import type RouterContext from "./RouterContext";
import type { ProviderResult } from "./RouterResults";
import CognitiveTrace from "../cognition/CognitiveTrace";
import AgentEventBus from "../agent/AgentEvents";
import ModelRouter from "../model/ModelRouter";
import { dispatchToolCall, latestCaptureMeasurements, registryIdForToolName, toolScopePermitted } from "../tools/ToolDispatcher";
import ApprovalGate from "../agentic/ApprovalGate";
import { reducedToolSchemas, toolSchemasForRequest } from "../tools/ToolSchemas";
import { fitRequestBudget, type SchemaTier } from "./RequestBudget";
import { contextMessages } from "../../providers/contextMessages";
import { LELU_SYSTEM_PROMPT } from "../../providers/LeluSystemPrompt";
import { labelOtherChats } from "../multichat/ContextProvenance";
import { BudgetExhaustedError, budgetNotice, gatedGenerate } from "../observability/UsageBudgetGate";
import { missingKeyNotice } from "../model/BrokerTransport";
import { stripChatbotisms } from "../identity/voice/ChatbotismFilter";
import { checkReply } from "../identity/voice/VoiceDriftGuard";
import LanguageProfile from "../identity/voice/LinguisticProfile";
import VoicePerformance from "../identity/voice/VoicePerformance";


import { inspectRequest } from "../observability/RequestIntegrity";
import { assessTurn, checkCall, inLoopNote, qualityNotice, type QualityCall } from "./qualityCheckpoint";
import { partialWorkReply, publicToolRun, summarizeToolResult, toolEvidence, type ToolRunRecord } from "./partialWork";
/**
 * TERMINATION, not a round quota.
 *
 * A fixed count is the wrong shape for this. Four was too few for a
 * real engineering chain (copy, list, read, write, validate, read the
 * failure, repair, validate, diff) and the model stopped mid-task
 * having done work it could not report; but raising the number just
 * moves the cliff, and a model stuck in a loop still burns every round
 * it is given.
 *
 * So the loop ends for a REASON, and says which:
 *   • the wall-clock budget is spent — the honest bound on a turn,
 *     independent of how many small steps it took;
 *   • a hard backstop count, high enough that legitimate work never
 *     reaches it, low enough that nothing runs away;
 *   • no progress — the same tool called with the same arguments
 *     several times running is a stuck model, not a working one, and
 *     is stopped immediately rather than left to exhaust the budget.
 *
 * Whichever fires, the final generation withholds tools so the model
 * must answer from what it actually has.
 */
const TOOL_LOOP_BUDGET_MS = 8 * 60 * 1000;

/**
 * P8: default budgets for a supervised agent turn with tool schemas required.
 * The 12 s rung / 20 s chain defaults are sized for a quick chat turn; a real
 * multi-round agent task needs time for decide -> tool -> summarise. Operator
 * env overrides still take precedence.
 */
const SUPERVISED_RUNG_BUDGET_MS = 120_000;
const SUPERVISED_CHAIN_BUDGET_MS = 240_000;
const TOOL_LOOP_MAX_ROUNDS = 40;
const NO_PROGRESS_REPEATS = 3;

/**
 * A turn that is only LOOKING THINGS UP — searching, reading pages,
 * recalling memory — is answering someone who is waiting in the chat.
 * The engineering budget above let a research question run its full
 * eight minutes (measured: a model kept re-searching because most news
 * links cannot be read). Until the turn uses any other tool it gets
 * this shorter bound, and is then told to answer from what it found.
 */
const RESEARCH_LOOP_BUDGET_MS = 3 * 60 * 1000;

/**
 * How many tokens a TOOL turn may reserve for its reply.
 *
 * Providers that meter prompt and `max_tokens` together refuse the whole
 * request when their sum crosses a per-minute ceiling: measured on Groq's
 * free tier, a 19.5k-token tool payload against an 8k TPM limit was refused
 * outright. A 2048-token reply budget on top of an already-narrowed tool set
 * leaves no room for a second round, so the loop dies after one tool call.
 * This is a reservation, not a cap on what she can say in the final answer —
 * only rounds that carry tools are trimmed, and the plain reply keeps its own
 * budget.
 */
const RESEARCH_LOOP_MAX_ROUNDS = 16;
const RESEARCH_TOOL = /^(research|browser|memory)[._]/;

/**
 * ONE provider attempt, bounded.
 *
 * Measured live (2026-11-06): an ordinary chat turn spent 20.1 s inside
 * the chain and then answered with the offline notice, while the provider
 * that answers in under a second had only the tail of that time left. The
 * wait was spent on a slow rung, not on an answer — and a rung whose
 * credential is out of quota for the day was re-paid for on every turn.
 *
 * So each attempt gets its own deadline, comfortably below the chain's
 * total, and the next provider is tried while time is still on the clock.
 * A deadline is NOT a user Stop: the turn's own signal is untouched, so
 * the chain falls through instead of settling the turn as cancelled.
 */
/**
 * Measured on the free OpenRouter model in the real app (Part 19): normal
 * replies took 35–84 s and one took longer than the 90 s rung, so the old
 * 12 s rung / 20 s chain cut every answer off before it arrived. 150 s per
 * rung and 300 s for the chain let the free model answer with no environment
 * overrides while still bounding a dead provider.
 */
const PROVIDER_RUNG_BUDGET_MS = 150_000;

/** The whole fallback chain. No new rung starts once this is spent. */
const CHAIN_BUDGET_MS = 300_000;

/** A positive millisecond setting from the environment, or undefined. */
function configuredMs(name: string): number | undefined {
  const value = Number(resolveFirst(name));
  return Number.isFinite(value) && value >= 1000 && value <= 600_000 ? value : undefined;
}

/** Too little left to be worth starting another provider. */
const MIN_RUNG_SLICE_MS = 1_500;

/**
 * A round whose OUTPUT budget ran out is re-asked once, in this much room.
 * A reasoning model can spend a whole 2048-token reply budget thinking and
 * return nothing. One retry per turn, never a ladder.
 */
const MIN_REPLY_TOKENS = 1_024;
const MAX_REPLY_TOKENS = 4_096;

/** How much of the fallback chain a recovered narration may use. */
const MAX_NARRATION_PROVIDERS = 2;

const utf8Bytes = (value: string): number => new TextEncoder().encode(value).length;

/**
 * Bytes every provider adds around the request it is handed: the shared LÉLU
 * identity prompt and the envelope contextMessages() puts around `context`.
 *
 * The budget used to measure only request.messages and the raw context. The
 * provider then prepended ~1.5 KB of identity text and a context wrapper, so
 * the request that actually left the process was larger than the one the
 * fitter had approved. Count it before choosing what to keep.
 */
function providerOverheadBytes(contextText?: string): number {
  const envelope = contextText
    ? contextMessages({ context: contextText } as AIRequest).reduce(
        (total, message) => total + utf8Bytes(message.content),
        0,
      )
    : 0;
  return utf8Bytes(LELU_SYSTEM_PROMPT) + envelope;
}

/** Is the person's exact prompt already one of the history turns? */
function promptAlreadyInHistory(messages: AIMessage[], prompt: string | undefined): boolean {
  if (!prompt) return false;
  return messages.some((message) => message.role === "user" && message.content === prompt);
}

export default class ProviderResolver {
  private readonly rungBudgetMs: number;
  private readonly chainBudgetMs: number;
  private readonly rungBudgetExplicit: boolean;
  private readonly chainBudgetExplicit: boolean;
  /** Operator ceiling for one request body, in UTF-8 bytes. */
  private readonly requestCeilingBytes?: number;

  /**
   * Budgets are injectable so a test can prove the cut-off in
   * milliseconds instead of waiting out the production numbers.
   */
  /** Short waits before retrying a rate-limited or cooled-down chain. Injectable for tests. */
  private readonly retryDelaysMs: number[];

  constructor(budget: { rungBudgetMs?: number; chainBudgetMs?: number; requestCeilingBytes?: number; retryDelaysMs?: number[] } = {}) {
    this.retryDelaysMs = budget.retryDelaysMs ?? [700, 1_800];
    // Operator overrides (defaults unchanged). A rung covers a whole tool
    // loop, so slow providers doing research can need more than 12 s.
    const configuredRung = configuredMs("LELU_PROVIDER_RUNG_BUDGET_MS");
    const configuredChain = configuredMs("LELU_CHAIN_BUDGET_MS");
    this.rungBudgetExplicit = budget.rungBudgetMs !== undefined || configuredRung !== undefined;
    this.chainBudgetExplicit = budget.chainBudgetMs !== undefined || configuredChain !== undefined;
    this.rungBudgetMs = budget.rungBudgetMs ?? configuredRung ?? PROVIDER_RUNG_BUDGET_MS;
    this.chainBudgetMs = budget.chainBudgetMs ?? configuredChain ?? CHAIN_BUDGET_MS;
    this.requestCeilingBytes = budget.requestCeilingBytes ?? configuredMs("LELU_REQUEST_CEILING_BYTES") ?? undefined;
  }

  /** P8: supervised tool-required turns use longer default budgets; env/constructor overrides win. */
  private budgetsFor(request: AIRequest): { rungBudgetMs: number; chainBudgetMs: number } {
    if (request.toolSchemasRequired !== true) return { rungBudgetMs: this.rungBudgetMs, chainBudgetMs: this.chainBudgetMs };
    return {
      rungBudgetMs: this.rungBudgetExplicit ? this.rungBudgetMs : SUPERVISED_RUNG_BUDGET_MS,
      chainBudgetMs: this.chainBudgetExplicit ? this.chainBudgetMs : SUPERVISED_CHAIN_BUDGET_MS,
    };
  }

  /**
   * Apply the request ceiling BEFORE the request is handed to a provider.
   *
   * The degradation in `executeRung` reacts to a 413 that has already
   * happened, and it resends the same history; a turn whose HISTORY is the
   * problem is refused twice and then answers with no work done. This is the
   * same decision made first: tool schemas first (from the end), then the
   * oldest history, then the oldest text — never the prompt, never the most
   * recent twelve messages. When nothing changes, the request is untouched.
   */
  private fitFor(
    provider: AIProvider,
    context: RouterContext,
    messages: AIMessage[],
    tools: Array<{ name: string; description?: string; parameters?: unknown }>,
    tier: SchemaTier,
    contextText?: string,
    /** The reply budget of this attempt, when it differs from the turn's. */
    maxTokensOverride?: number,
  ) {
    const replyBudget = maxTokensOverride ?? context.request.maxTokens;
    const fitted = fitRequestBudget({
      messages,
      prompt: context.request.prompt,
      promptIncluded: promptAlreadyInHistory(messages, context.request.prompt),
      tools,
      tier,
      provider: provider.name,
      model: context.request.model,
      ...(contextText ? { context: contextText } : {}),
      providerOverheadBytes: providerOverheadBytes(contextText),
      ...(replyBudget ? { maxTokens: replyBudget } : {}),
      ...(this.requestCeilingBytes ? { limitBytes: this.requestCeilingBytes } : {}),
      ...(context.request.toolSchemasRequired === true ? { toolSchemasRequired: true } : {}),
      protectedTail: 12,
    });
    // DID THE PERSON'S REQUEST SURVIVE? The fitter is allowed to drop tool
    // schemas and old history, never the prompt. Comparing the payload with
    // the prompt is the check that would have caught a subject-less request
    // before it reached a provider.
    const promptText = context.request.prompt ?? "";
    if (promptText) {
      const rawHadPrompt = (context.request.messages ?? []).some(
        (message) => typeof message.content === "string" && message.content.includes(promptText),
      );
      const integrity = inspectRequest({
        originalUserInput: promptText,
        fitted,
        payloadText: JSON.stringify(fitted.messages),
        tier: fitted.tier,
      });
      if (rawHadPrompt && !integrity.providerPayload.promptPresent) {
        context.logger.error("ProviderResolver", "The user's request is no longer in the payload", {
          original: integrity.originalUserInput,
          fitted: integrity.fittedRequest,
          payload: integrity.providerPayload,
          semantic: integrity.semanticPreservation,
        });
      } else if (!integrity.semanticPreservation.ok) {
        context.logger.info("ProviderResolver", "Request kept; some references were shortened", {
          missing: integrity.semanticPreservation.missing,
          ceiling: integrity.fittedRequest.ceilingSource,
        });
      }
    }

    if (fitted.changed) {
      context.logger.info("ProviderResolver", "Request budget enforced before send", {
        provider: provider.name,
        ceilingBytes: fitted.ceiling.bytes,
        ceilingSource: fitted.ceiling.source,
        tier: fitted.tier,
        totalBytes: fitted.budget.totalBytes,
        toolCount: fitted.budget.toolCount,
        droppedTools: fitted.droppedTools,
        droppedMessages: fitted.droppedMessages,
        trimmedMessages: fitted.trimmedMessages,
        notes: fitted.notes,
      });
    }
    return fitted;
  }

  public async execute(context: RouterContext): Promise<ProviderResult> {
    /**
     * Tools that really executed, across every provider attempt.
     *
     * The per-attempt list lives inside generateWithTools and dies with
     * it when that provider throws — so a provider that ran a tool and
     * then failed left no trace, and the cognition cycle recorded "no
     * action taken" about a workflow it had genuinely created. This
     * outlives the attempt and is attached to whatever answer is
     * finally returned, including the offline one.
     */
    const toolsReallyRun: Array<ToolRunRecord> = [];
    /** Why each provider in the chain failed — so the final notice can say timeout vs network vs unavailable. */
    const chainErrors: string[] = [];
    /** Counts and timings of this turn, noted by the code that saw each event. */
    const measurement = newTurnMeasurement(context.started || Date.now());
    const userOnDelta = context.request.onDelta;
    if (userOnDelta) {
      context.request.onDelta = (text: string) => {
        noteFirstText(measurement);
        userOnDelta(text);
      };
    }
    let brokenOff = { text: "", provider: "" };

    // The last point before any provider sees the context: whatever her
    // cognition put in it that quotes ANOTHER chat is labelled with that
    // chat (multichat/ContextProvenance), so she can tell where it came
    // from instead of presenting it as said here.
    if (context.request.conversationId && context.request.context) {
      try {
        context.request.context = labelOtherChats(context.request.context, context.request.conversationId).context;
      } catch {
        // labelling must never cost the turn
      }
    }

    const budgets = this.budgetsFor(context.request);
    const chainStarted = Date.now();
    const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
    const elapsedInChain = () => Date.now() - chainStarted;

    // When every provider is only resting in a cooldown (rate limit, 503,
    // timeout — not a refused key or a declared daily reset), wait a short
    // time and retry the same chain inside the turn budget before giving up.
    let providers = await context.aiProviders.available();
    let preChainRetry = 0;
    while (providers.length === 0 && preChainRetry < this.retryDelaysMs.length) {
      const delay = this.retryDelaysMs[preChainRetry];
      if (budgets.chainBudgetMs - elapsedInChain() < delay + MIN_RUNG_SLICE_MS) break;
      const cooled = context.aiProviders.enabled().filter((provider) => {
        const failure = context.aiProviders.failure(provider.name);
        return failure ? providerFailureRetryable(failure.reason, failure.kind, failure.retryAfterAt) : false;
      });
      if (cooled.length === 0) break;
      context.logger.info(
        "ProviderResolver",
        `All providers are cooling down after rate limits or errors; waiting ${delay} ms and retrying the chain.`,
        { retry: preChainRetry + 1, providers: cooled.map((provider) => provider.name) },
      );
      await sleep(delay);
      throwIfStopped(context);
      for (const provider of cooled) context.aiProviders.clearFailure(provider.name);
      providers = await context.aiProviders.available();
      preChainRetry += 1;
    }

    if (providers.length === 0) {
      const diagnostic = summarizeProviderDiagnostics(
        context.aiProviders.names(),
        [],
        (name) => context.aiProviders.failure(name),
      );
      context.logger.error(
        "ProviderResolver",
        "No AI providers are available.",
        {
          reason: "missing-credentials-or-provider-cooldown",
          registeredProviders: context.aiProviders.names(),
          providerDiagnostics: diagnostic,
        },
      );
      context.logger.error("ProviderResolver", `Provider diagnostics: ${formatProviderDiagnostics(diagnostic)}`, {
        providerDiagnostics: diagnostic,
      });

      return {
        handled: true,
        response: this.withRealTools(this.offline(context, false, [], diagnostic), toolsReallyRun),
      };
    }

    // The model router decides *how* to route: modality (vision/text),
    // hardware tier, and explicit offline mode. Remote providers are
    // optional fallbacks — in offline mode they are skipped even when
    // a key happens to be configured, so LÉLU stays local-first.
    const router = ModelRouter.getInstance();
    const decision = router.route(context.request, context.intent);
    // Mark coding turns on the request itself so a provider with a
    // dedicated coding model (Fireworks → Kimi) selects it. Not `model`:
    // that would pin a Fireworks id onto every provider in the chain.
    if (decision.workload === "coding") {
      context.request.workload = "coding";
    }

    context.logger.info(
      "ProviderResolver",
      "Model routing decision",
      {
        modality: decision.modality,
        workload: decision.workload ?? "general",
        hardwareTier: decision.hardware.tier,
        offlineEnabled: decision.offlineEnabled,
        preferredProviders: decision.preferredProviders,
        recommendedModel: decision.model,
      },
    );

    const eligible = providers.filter(
      (provider) => !decision.offlineEnabled || !provider.requiresApiKey,
    );

    if (eligible.length === 0) {
      context.logger.error(
        "ProviderResolver",
        "Offline mode is active and no local providers are installed.",
        {
          reason: "offline-mode-no-local-provider",
          skippedRemoteProviders: providers.map((p) => p.name),
        },
      );

      return {
        handled: true,
        response: this.withRealTools(this.offline(context, true), toolsReallyRun),
      };
    }

    // Agent delegation can request a preferred provider (and a fallback
    // provider) per task. The router's modality/hardware ordering is
    // tried first, in the requested order; after it is exhausted the
    // normal priority chain continues, so a preferred provider failure
    // still falls through to every other configured provider instead of
    // breaking the agent.
    const ordered = this.orderByPreference(eligible, decision.preferredProviders);
    const taskId = String(context.request.taskIdOverride ?? context.request.timestamp ?? Date.now());
    interface LaneAttempt {
      provider: string;
      model?: string;
      status: "trying" | "succeeded" | "failed" | "skipped" | "unavailable";
      error?: string;
      refusal?: string;
      detail?: string;
      latencyMs?: number;
      usage?: unknown;
      at?: number;
    }
    const laneAttempts: LaneAttempt[] = [];
    const availableNames = providers.map((provider) => provider.name);
    const unavailable = context.aiProviders
      .all()
      .filter((provider) => !providers.includes(provider))
      .map((provider) => ({ provider: provider.name, status: "unavailable", detail: "not available in this runtime" }));
    const lane = (answer?: AIResponse): Record<string, unknown> => ({
      ...(context.request.preferredProviders?.length ? { requested: context.request.preferredProviders } : {}),
      ordered: ordered.map((provider) => provider.name),
      available: availableNames,
      attempts: laneAttempts,
      ...(unavailable.length ? { unavailable } : {}),
      ...(answer ? { answeredBy: answer.provider, model: answer.model } : {}),
    });

    // The three provider stages of the turn's evidence chain. The context
    // length is recorded on each, to show a failover did not lose it.
    const trace = CognitiveTrace.getInstance();
    const requestContextLength = context.request.context?.length ?? 0;
    trace.record("PROVIDER_ATTEMPT", `chain: ${ordered.map((provider) => provider.name).join(" → ")}`, {
      chain: ordered.map((provider) => ({ name: provider.name, priority: provider.priority })),
      requestContextLength,
    });

    let chainRetry = 0;
    chainLoop: while (true) {
    providerLoop: for (const provider of ordered) {
      // The user pressed Stop: do not start another provider.
      throwIfStopped(context);
      if (!provider.canHandle(context.request.prompt)) {
        laneAttempts.push({ provider: provider.name, status: "skipped", detail: "provider cannot handle request", at: Date.now() });
        context.logger.info(
          "ProviderResolver",
          `${provider.name} cannot handle request.`,
          { provider: provider.name },
        );
        continue;
      }

      /**
       * P7 lane: groq gpt-oss-120b -> openrouter nemotron-3-ultra:free ->
       * gemma-4-31b-it:free -> local. The configured OpenRouter default is
       * nemotron; if it fails before any tool ran, the same provider is tried
       * once with the free gemma vision/text fallback model. Every refusal is
       * kept word for word in `providerLane.attempts`.
       */
      const modelAttempts: Array<string | undefined> =
        provider.name === "OpenRouter" && !context.request.model?.trim()
          ? [undefined, DEFAULT_VISION_MODEL]
          : [undefined];

      for (let modelIndex = 0; modelIndex < modelAttempts.length; modelIndex += 1) {
        const modelOverride = modelAttempts[modelIndex];
        const attemptContext = modelOverride
          ? { ...context, request: { ...context.request, model: modelOverride } }
          : context;
        const attemptModel = modelOverride ?? context.request.model;
        /** Tools that ran on THIS attempt — a fallback would repeat them. */
        const toolsBeforeRung = toolsReallyRun.length;
        const attemptStartedAt = Date.now();
        noteProviderAttempt(measurement);
        try {
          context.logger.info(
            "ProviderResolver",
            `Trying ${provider.name}`,
            {
              provider: provider.name,
              priority: provider.priority,
              promptLength: context.request.prompt.length,
              requestedModel: attemptModel,
            },
          );

          const events = AgentEventBus.getInstance();
          events.emit({
            type: "provider_selected",
            taskId,
            provider: provider.name,
            priority: provider.priority,
          });

          // Start a rung only while the chain has time to hear its answer.
          const remaining = budgets.chainBudgetMs - (Date.now() - chainStarted);
          if (remaining < MIN_RUNG_SLICE_MS) {
            laneAttempts.push({
              provider: provider.name,
              ...(attemptModel ? { model: attemptModel } : {}),
              status: "skipped",
              detail: "fallback chain budget spent before this rung",
              at: Date.now(),
            });
            context.logger.info(
              "ProviderResolver",
              `Not trying ${provider.name}: the fallback chain's ${Math.round(budgets.chainBudgetMs / 1000)}s budget is spent.`,
              { provider: provider.name, chainElapsedMs: Date.now() - chainStarted },
            );
            break providerLoop;
          }

          const response = await this.executeRung(
            provider,
            attemptContext,
            toolsReallyRun,
            Math.min(budgets.rungBudgetMs, remaining),
          );
          events.emit({
            type: "provider_status",
            taskId,
            provider: provider.name,
            status: "operational",
          });
          context.aiProviders.markSuccess(
            provider.name,
            response.metadata?.usage,
          );
          laneAttempts.push({
            provider: provider.name,
            ...(attemptModel ? { model: attemptModel } : {}),
            status: "succeeded",
            model: response.model,
            latencyMs: response.processingTime,
            ...(response.metadata?.usage ? { usage: response.metadata.usage } : {}),
            at: Date.now(),
          });

          context.logger.info(
            "ProviderResolver",
            `${provider.name} generated response`,
            {
              provider: response.provider,
              model: response.model,
              latencyMs: response.processingTime,
              responseLength: response.text.length,
              usage: response.metadata?.usage,
              finishReason: response.metadata?.finishReason,
              activeProvider: response.provider,
            },
          );

          trace.record("RESULT", `${response.provider} answered (${response.model})`, {
            provider: response.provider,
            model: response.model,
            responseLength: response.text.length,
            requestContextLength,
          });
          const summary = summarizeTurn(measurement, toolsReallyRun.length);
          context.logger.info("ProviderResolver", formatTurnMetrics(summary), { turnMetrics: summary });
          return {
            handled: true,
            response: {
              ...response,
              metadata: { ...(response.metadata ?? {}), turnMetrics: summary, providerLane: lane(response) },
            },
          };
        } catch (error) {
          // A user Stop is not a provider failure. Marking it one put a
          // healthy provider into failure cooldown, and falling through ran
          // every other provider and then answered with the offline notice
          // — "all providers are unreachable" — to a turn the user ended.
          //
          // It is also not an exception the UI should have to catch: a stop
          // is settled HERE, as a cancelled answer that says what already
          // ran, so the caller gets one ordinary result and every other
          // provider is left alone.
          if (stopped(context, error)) {
            const ran = (toolsReallyRun ?? []).map((tool) => tool.tool);
            // Nothing ran: there is nothing to report, so the AbortError goes
            // back to the caller exactly as a pre-flight stop always has.
            if (ran.length === 0) throwIfStopped(context, error);
            return {
              handled: true,
              response: {
                text: ran.length ? `Stopped. Already ran: ${ran.join(", ")}.` : "Stopped before anything ran.",
                provider: "cancelled",
                model: "stopped",
                processingTime: Date.now() - context.started,
                metadata: { success: false, toolLoopStopped: "user", providerLane: lane() },
              },
            };
          }
          // A spent budget is not a provider failure, and it must not fall
          // through to the next provider: that could be a paid one the user
          // never chose. Stop here and say why, inside the chat.
          if (error instanceof BudgetExhaustedError) {
            context.logger.info("ProviderResolver", "Budget refused the call before dispatch.", {
              provider: provider.name,
              scope: error.scope,
              reason: error.message,
            });
            AgentEventBus.getInstance().emit({
              type: "provider_status",
              taskId,
              provider: provider.name,
              status: "budget reached — not sent",
            });
            return {
              handled: true,
              response: {
                text: budgetNotice(error),
                provider: "budget",
                model: "none",
                processingTime: Date.now() - context.started,
                metadata: { success: false, budgetExhausted: { source: error.source, scope: error.scope, reason: error.message }, providerLane: lane() },
              },
            };
          }
          const message = redactSecrets(error instanceof Error ? error.message : String(error));
          laneAttempts.push({
            provider: provider.name,
            ...(attemptModel ? { model: attemptModel } : {}),
            status: "failed",
            error: message,
            refusal: message,
            latencyMs: Date.now() - attemptStartedAt,
            at: Date.now(),
          });
          // Did this attempt already do real work before it failed?
          //
          // Falling through now would hand the next provider the SAME messages
          // and the SAME tools, so every edit already made would be made
          // again — and the user's reply would be replaced by the offline
          // notice. That is the measured product-creation stall: tools ran,
          // then the turn "stuck" with nothing to show. The turn ends here,
          // naming what ran, and nothing is repeated.
          const ranThisRung = toolsReallyRun.slice(toolsBeforeRung);
          if (ranThisRung.length > 0) {
            const names = [...new Set(ranThisRung.map((tool) => tool.tool))];
            context.aiProviders.markFailure(provider.name, message);
            AgentEventBus.getInstance().emit({
              type: "provider_status",
              taskId,
              provider: provider.name,
              status: "failed after running tools — not falling back",
            });
            context.logger.error(
              "ProviderResolver",
              `${provider.name} failed after running tools; not repeating them on another provider.`,
              { provider: provider.name, ran: names, fallbackReason: message.slice(0, 200) },
            );
            noteProviderFailure(measurement);
            // The results survive the provider: one bounded, TOOL-FREE attempt
            // on the next provider writes the answer from what really ran.
            // A supervised engineering turn resumes from its own checkpoint
            // instead, so it gets the exact stop it knows how to continue.
            const narrated = context.request.toolSchemasRequired === true
              ? null
              : await this.narrateFromResults(
                  context,
                  ranThisRung,
                  provider.name,
                  message,
                  ordered.slice(ordered.indexOf(provider) + 1),
                  budgets.chainBudgetMs - (Date.now() - chainStarted),
                );
            if (narrated) {
              return {
                handled: true,
                response: { ...narrated, metadata: { ...narrated.metadata, providerLane: lane(narrated) } },
              };
            }
            return {
              handled: true,
              response: {
                text: partialWorkReply(ranThisRung, provider.name, message),
                provider: provider.name,
                model: attemptModel ?? "unknown",
                processingTime: Date.now() - context.started,
                metadata: {
                  success: false,
                  partial: true,
                  toolsExecuted: ranThisRung.map(publicToolRun),
                  // The same contract the fallback path keeps: work that
                  // happened before the answer is marked as such, so nothing
                  // reads it as the answering provider's own doing.
                  toolsRanBeforeFallback: true,
                  toolLoopStopped: "provider-failed-after-tools",
                  providerLane: lane(),
                },
              },
            };
          }
          // Words already streamed were read by the person. Keep the longest,
          // so a chain that fails completely does not take them away.
          const streamed = (error as { partialText?: unknown } | null)?.partialText;
          if (typeof streamed === "string" && streamed.trim().length > brokenOff.text.length) {
            brokenOff = { text: streamed.trim(), provider: provider.name };
          }
          noteProviderFailure(measurement);
          noteFallback(measurement);
          context.aiProviders.markFailure(provider.name, message);
          chainErrors.push(message);
          AgentEventBus.getInstance().emit({
            type: "provider_status",
            taskId,
            provider: provider.name,
            status: "failed — falling back",
          });

          trace.record("PROVIDER_FALLBACK", `${provider.name} failed (${message}); trying what comes next`, {
            failedProvider: provider.name,
            ...(attemptModel ? { model: attemptModel } : {}),
            priority: provider.priority,
            reason: message,
            requestContextLength,
          });
          context.logger.error(
            "ProviderResolver",
            `${provider.name} failed; falling back to the next provider.`,
            {
              provider: provider.name,
              priority: provider.priority,
              fallbackReason: message,
              latencyMs: Date.now() - context.started,
            },
          );
          if (modelIndex < modelAttempts.length - 1) {
            const nextModel = modelAttempts[modelIndex + 1];
            context.logger.info(
              "ProviderResolver",
              `${provider.name} failed on its configured model; trying the next model in the lane.`,
              { provider: provider.name, attemptedModel: attemptModel ?? "configured default", nextModel },
            );
            continue;
          }
        }
      }
    }

    // Every provider in this round failed. If the failures were rate limits
    // or transient cooldowns (not a refused key, spent daily quota, or a
    // declared reset time), wait a short time and try the same chain again
    // inside the turn budget before saying no provider answered.
    const lastFailureFor = (name: string) => {
      const last = [...laneAttempts].reverse().find((item) => item.provider === name && item.status === "failed");
      const record = context.aiProviders.failure(name);
      return { reason: last?.error ?? record?.reason, kind: record?.kind, retryAfterAt: record?.retryAfterAt };
    };
    const retryable = ordered.filter((provider) => {
      const failure = lastFailureFor(provider.name);
      return providerFailureRetryable(failure.reason, failure.kind, failure.retryAfterAt);
    });
    const hasAuthFailure = ordered.some((provider) => isAuthRejection(lastFailureFor(provider.name).reason ?? ""));
    if (
      !hasAuthFailure &&
      ordered.length > 0 &&
      retryable.length === ordered.length &&
      chainRetry < this.retryDelaysMs.length
    ) {
      const delay = this.retryDelaysMs[chainRetry];
      if (budgets.chainBudgetMs - elapsedInChain() >= delay + MIN_RUNG_SLICE_MS) {
        context.logger.info(
          "ProviderResolver",
          `All providers were rate limited or cooling down; waiting ${delay} ms and retrying the chain.`,
          { retry: chainRetry + 1, providers: ordered.map((provider) => provider.name) },
        );
        await sleep(delay);
        throwIfStopped(context);
        for (const provider of retryable) context.aiProviders.clearFailure(provider.name);
        chainRetry += 1;
        continue chainLoop;
      }
    }
    break chainLoop;
    }

    throwIfStopped(context);
    const diagnostic = summarizeProviderDiagnostics(
      ordered.map((provider) => provider.name),
      laneAttempts.filter((item) => item.status === "failed").map((item) => ({ provider: item.provider, error: item.error })),
      (name) => context.aiProviders.failure(name),
    );
    context.logger.error(
      "ProviderResolver",
      "All available AI providers failed.",
      {
        attemptedProviders: ordered.map((provider) => provider.name),
        fallbackReason: "provider-exhaustion",
        providerDiagnostics: diagnostic,
      },
    );
    context.logger.error("ProviderResolver", `Provider diagnostics: ${formatProviderDiagnostics(diagnostic)}`, {
      providerDiagnostics: diagnostic,
    });

    const offline = this.offline(context, false, chainErrors, diagnostic);
    const offlineResponse = this.withRealTools(
      brokenOff.text
        ? {
            ...offline,
            text:
              `${brokenOff.text}\n\n⚠️ The connection to ${brokenOff.provider} broke while this answer was arriving, so it stops here. ` +
              "The other providers could not continue it. Nothing that already ran was repeated.",
            provider: brokenOff.provider,
            model: "stream-cut",
            metadata: { ...offline.metadata, offline: false, partial: true, streamInterrupted: true },
          }
        : offline,
      toolsReallyRun,
    );
    return {
      handled: true,
      response: {
        ...offlineResponse,
        metadata: { ...(offlineResponse.metadata ?? {}), providerLane: lane(), providerDiagnostics: diagnostic },
      },
    };
  }

  private orderByPreference(
    providers: AIProvider[],
    preferred: string[] | undefined,
  ): AIProvider[] {
    if (!preferred || preferred.length === 0) {
      return providers;
    }
    const byName = new Map(providers.map((provider) => [provider.name, provider]));
    const preferredFirst: AIProvider[] = [];
    for (const name of preferred) {
      const provider = byName.get(name);
      if (provider && !preferredFirst.includes(provider)) {
        preferredFirst.push(provider);
      }
    }
    const remaining = providers.filter((provider) => !preferredFirst.includes(provider));
    return [...preferredFirst, ...remaining];
  }

  /**
   * Generate, running any tools the model actually asks for.
   *
   * This is the ONE place a provider is invoked, so the tool loop lives
   * here rather than in a second agent loop beside it: fallback,
   * streaming, model routing and event emission all keep working
   * unchanged, and a provider without tool support takes exactly the
   * path it took before.
   *
   * The loop is bounded. On the final round tools are WITHHELD, which
   * forces the model to answer from what it has instead of asking for
   * another call it will not get — an unbounded version stalls on a
   * model that keeps requesting tools, and a bounded one that keeps
   * offering tools ends on a tool request with no text.
   */
  /**
   * ONE provider attempt: its own deadline, and one narrow retry.
   *
   * The retry exists for a measured request shape. An ordinary "write me a
   * poem" turn carried 87 tool schemas — an 86,331-character request, 17,816
   * of them system context — and the same prompt with no schemas answered in
   * 452 ms. The schemas ARE the bulk of the request, and a conversational
   * answer needs none of them, so a refusal about the request's SIZE is met
   * with the request the provider will accept rather than with the offline
   * notice.
   *
   * Only a size refusal retries. The refusal measured on the day this was
   * written was a spent DAILY allowance (`tokens per day (TPD): Used 199144`
   * of 200000), which is not in this pattern on purpose: sending that smaller
   * still exceeds what is left, so it is parked by the registry instead.
   */
  private async executeRung(
    provider: AIProvider,
    context: RouterContext,
    toolsReallyRun: Array<ToolRunRecord> | undefined,
    budgetMs: number,
  ): Promise<AIResponse> {
    const rung = new AbortController();
    let expired = false;
    /**
     * The rung deadline is a STALL watchdog, not a total.
     *
     * Measured live (2026-11-06): a product-creation turn ran several tool
     * rounds inside one rung, each round a real edit. The fixed 12 s
     * deadline fired mid-round, the abort surfaced as a provider failure,
     * and the chain fell through carrying the ORIGINAL messages and tools —
     * so the work was repeated on the next provider, and the reply the user
     * was waiting for became the offline notice. That is the reported "stuck
     * conversation after successful multi-tool execution".
     *
     * So every round that returns and every tool that finishes re-arms it. A
     * silent provider is still cut off at the same budget; a turn visibly
     * making progress is bounded by the tool loop's own budget instead.
     */
    let timer: ReturnType<typeof setTimeout> | undefined;
    /**
     * The deadline as an unfulfillable PROMISE, not only as an abort.
     *
     * Aborting the rung's signal is how a well-behaved provider is stopped,
     * but it is a request, not a guarantee: an adapter whose fetch never wires
     * the signal, or a generation that resolves long after it, left `await`
     * waiting with no deadline at all — the measured "stalled response", where
     * the turn sat on one silent provider while a healthy one was ready. The
     * chain now advances when the budget elapses whether or not the provider
     * honours the abort.
     */
    let deadlineFired: ((error: Error) => void) | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      deadlineFired = reject;
    });
    const timeoutError = () =>
      new Error(`${provider.name} timed out after its ${(budgetMs / 1000).toFixed(1)}s budget.`);
    const arm = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        expired = true;
        rung.abort();
        deadlineFired?.(timeoutError());
      }, budgetMs);
    };
    arm();
    const onProgress = () => {
      if (!expired) arm();
    };
    /** One provider attempt (or one degraded retry), bounded by the deadline. */
    const attempt = (tier: "full" | "reduced" | "none") =>
      Promise.race([
        this.executeProvider(provider, context, toolsReallyRun, rung.signal, tier, onProgress),
        deadline,
      ]);

    try {
      try {
        return await attempt("full");
      } catch (error) {
        // A user Stop outranks the deadline: the turn ended, it did not time
        // out, and settling it as a timeout would hide the Stop.
        if (context.request.signal?.aborted) throwIfStopped(context, error);
        // The deadline fired: report it as the provider's, not as a Stop.
        if (expired) throw timeoutError();

        const reason = error instanceof Error ? error.message : String(error);
        const offeredTools =
          provider.supportsTools === true && context.request.allowTools === true;
        if (!offeredTools || !requestTooLarge(reason)) throw error;

        // Degrade in TWO steps, not one. Dropping every tool on the first
        // refusal is what turned a size error into a model that described
        // work it could not do; a smaller set still lets it act.
        context.logger.info(
          "ProviderResolver",
          `${provider.name} refused the request as too large; retrying with a reduced tool set.`,
          { provider: provider.name, fallbackReason: reason.slice(0, 200) },
        );

        try {
          return await attempt("reduced");
        } catch (again) {
          if (context.request.signal?.aborted) throwIfStopped(context, again);
          if (expired) throw timeoutError();
          const secondReason = again instanceof Error ? again.message : String(again);
          if (!requestTooLarge(secondReason)) throw again;

          context.logger.info(
            "ProviderResolver",
            `${provider.name} refused the reduced set too; retrying without tools.`,
            { provider: provider.name, fallbackReason: secondReason.slice(0, 200) },
          );
          return await attempt("none");
        }
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /** The request as this attempt sends it: the user's signal, plus the rung's. */
  /**
   * Write the answer from results that already exist.
   *
   * A provider can stop between "the tools ran" and "say what they mean".
   * The evidence is still real, so the reply should be an answer about it —
   * not a list of steps, and never the offline notice. This asks the NEXT
   * provider for prose only:
   *
   *   • no tool schemas are offered, so no step can be executed twice, and
   *     no second side effect is possible;
   *   • the tool results travel as text, in the same request, so the answer
   *     is grounded in what was measured rather than in what the model
   *     believes;
   *   • the model is told to name what the results do NOT cover, so a partial
   *     answer is labelled partial instead of being padded;
   *   • the attempt is bounded by the rung budget and capped at two providers.
   *
   * Null means no provider could write it — the caller then reports the step
   * list it already has.
   */
  private async narrateFromResults(
    context: RouterContext,
    ran: ToolRunRecord[],
    failedProvider: string,
    reason: string,
    candidates: AIProvider[],
    remainingMs: number,
  ): Promise<AIResponse | null> {
    if (candidates.length === 0 || remainingMs < MIN_RUNG_SLICE_MS * 2) return null;

    const evidence = ran
      .slice(0, 8)
      .map((record, index) => {
        const body = record.content ?? record.summary ?? "(the tool returned no text)";
        return `${index + 1}. ${record.tool} — ${record.ok ? "succeeded" : "failed"}\n${body}`;
      })
      .join("\n\n");

    const instruction = [
      `[system] ${failedProvider} stopped before writing the answer (${reason.slice(0, 160)}).`,
      "The steps below have ALREADY RUN and their results are real. Nothing will be repeated.",
      "You have no tools on this turn — do not ask for one. Answer the person's question using ONLY",
      "these results, and say plainly which part of the question they do not cover. Do not invent a",
      "result, a number or a source that is not below.",
      "",
      `The question was: ${context.request.prompt}`,
      "",
      "Results already obtained:",
      evidence,
    ].join("\n");

    const narratedContext: RouterContext = {
      ...context,
      request: {
        ...context.request,
        // No history and no tool results as messages: a bare question keeps the
        // narration request small, and an orphaned `tool` message would be
        // rejected outright by the OpenAI-shaped providers.
        messages: [{ role: "user", content: instruction }],
        maxTokens: Math.max(context.request.maxTokens ?? 0, MIN_REPLY_TOKENS),
      },
    };

    let budgetLeft = remainingMs;
    for (const provider of candidates.slice(0, MAX_NARRATION_PROVIDERS)) {
      if (budgetLeft < MIN_RUNG_SLICE_MS * 2) break;
      if (!provider.canHandle(context.request.prompt)) continue;
      const started = Date.now();
      const slice = Math.min(this.rungBudgetMs, budgetLeft);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), slice);
      try {
        const response = await this.executeProvider(
          provider,
          narratedContext,
          // Deliberately not recorded again: these are the same steps, and the
          // caller attaches them once.
          undefined,
          controller.signal,
          "none",
        );
        context.logger.info(
          "ProviderResolver",
          `${provider.name} wrote the answer from ${ran.length} completed step(s) after ${failedProvider} stopped`,
          {
            provider: provider.name,
            failedProvider,
            steps: ran.map((record) => record.tool),
            latencyMs: Date.now() - started,
          },
        );
        return {
          ...response,
          text:
            `${response.text}\n\nProvenance: this answer was written from the ${ran.length} step(s) that ran ` +
            `before ${failedProvider} stopped (${reason.slice(0, 120)}). No step was run again.`,
          metadata: {
            ...response.metadata,
            success: true,
            narratedAfterFailure: {
              failedProvider,
              narratedBy: response.provider,
              steps: ran.map((record) => record.tool),
            },
            toolsExecuted: ran.map(publicToolRun),
            toolsRanBeforeFallback: true,
            toolLoopStopped: "narration-recovered",
          },
        };
      } catch (error) {
        // A Stop outranks the recovery: the person ended the turn.
        if (stopped(context, error)) throwIfStopped(context, error);
        const message = error instanceof Error ? error.message : String(error);
        context.aiProviders.markFailure(provider.name, message);
        context.logger.info(
          "ProviderResolver",
          `${provider.name} could not write the answer from completed step(s); the step list will be reported instead.`,
          { provider: provider.name, fallbackReason: message.slice(0, 200) },
        );
      } finally {
        clearTimeout(timer);
      }
      budgetLeft -= Date.now() - started;
    }
    return null;
  }

  private withRungSignal(request: AIRequest, rung?: AbortSignal, onProgress?: () => void): AIRequest {
    if (!rung) return request;
    const onDelta = request.onDelta;
    return {
      ...request,
      // Text arriving is the strongest sign of life there is, so it re-arms the
      // stall deadline. A long answer used to be cut off mid-sentence by it.
      ...(onProgress && onDelta ? { onDelta: (text: string) => { onProgress(); onDelta(text); } } : {}),
      signal: request.signal ? AbortSignal.any([request.signal, rung]) : rung,
    };
  }

  private async generateWithTools(
    provider: AIProvider,
    context: RouterContext,
    toolsReallyRun?: Array<ToolRunRecord>,
    rungSignal?: AbortSignal,
    toolMode: "full" | "reduced" | "none" = "full",
    onProgress?: () => void,
  ): Promise<AIResponse> {
    // Tools are offered only on a conversational turn. Internal
    // structured-output calls (see AIRequest.allowTools) must reach the
    // provider exactly as they did before, or their parsers break.
    const offeredTools =
      toolMode !== "none" && provider.supportsTools === true && context.request.allowTools === true
        ? toolMode === "reduced"
          ? reducedToolSchemas(context.request.prompt, context.intent, context.request.capabilityScope)
          : toolSchemasForRequest(context.request.prompt, context.intent, context.request.capabilityScope)
        : [];
    const requestedTier: SchemaTier =
      toolMode === "reduced" ? "REDUCED" : toolMode === "none" ? "NONE" : "FULL";

    // A resume turn is answered from the ledger, not from the self-description
    // block the provider appends as a second system message. Keeping that
    // block off the request is the difference between two small mission
    // records fitting Groq's minute and a 23 KB request that cannot.
    const resumeTurn = isMissionResume(context.request.prompt);
    const requestContext = resumeTurn ? missionResumeContext(context.request.context) : context.request.context;

    /**
     * THE CEILING, APPLIED HERE — the last point before a provider sees it.
     * Everything below sends `fitted`, not the raw context, so a request that
     * can only be refused is made acceptable first. The provider-appended
     * context is counted too; it used to arrive after the fitter and blow the
     * ceiling it had just measured.
     */
    const fitted = this.fitFor(provider, context, context.request.messages ?? [], offeredTools, requestedTier, requestContext);
    const tools = fitted.tools;
    const taskId = String(context.request.taskIdOverride ?? context.request.timestamp ?? Date.now());
    /** P7: observation hook; a throwing observer must never break a turn. */
    const notify = (event: ToolLifecycleEvent): void => {
      try {
        context.request.onToolEvent?.(event);
      } catch {
        /* observation only */
      }
    };
    notify({
      type: "tools_offered",
      taskId,
      toolMode,
      offered: offeredTools.map((schema) => String(schema.name)),
      sent: tools.map((schema) => String(schema.name)),
      ...(context.request.capabilityScope ? { capabilityScope: [...context.request.capabilityScope] } : {}),
    });

    // The request as it will actually be sent, measured at the boundary where
    // it is assembled. Lengths and counts only: never content, never a key.
    context.logger.info(
      "ProviderResolver",
      "Request budget",
      fitted.budget as unknown as Record<string, unknown>,
    );

    /**
     * Send one round, with the only retry that cannot repeat work.
     *
     * A round cut off by its output budget is asked again ONCE per turn, with
     * more room and no tool schemas to pay for. Nothing ran in that round, so
     * nothing is replayed. A caller's own explicit reply limit is respected,
     * and a supervised turn keeps its tools, so neither is re-asked. If the
     * second try is no better, the real partial answer is kept.
     */
    let mayRaise = context.request.maxTokens === undefined && context.request.toolSchemasRequired !== true;
    const sendRound = async (
      request: Omit<AIRequest, "tools"> & { tools?: Array<{ name: string; description?: string; parameters?: unknown }> },
      withoutTools: AIMessage[],
      contextText: string | undefined = requestContext,
      continuation = false,
    ): Promise<AIResponse> => {
      const dispatch = (round: typeof request) => {
        const next = round as AIRequest;
        return continuation
          ? gatedGenerate(provider, next, context.request.operation, { continuation: true })
          : gatedGenerate(provider, next, context.request.operation);
      };
      const again = (silent: boolean): Promise<AIResponse> => {
        mayRaise = false;
        const maxTokens = Math.min(MAX_REPLY_TOKENS, Math.max(DEFAULT_OUTPUT_TOKENS, MIN_REPLY_TOKENS) * 2);
        const fittedAgain = this.fitFor(provider, context, withoutTools, [], "NONE", contextText, maxTokens);
        context.logger.info("ProviderResolver", `${provider.name}'s output budget ran out; asking once more with more room and no tools`, {
          provider: provider.name,
          toTokens: maxTokens,
        });
        onProgress?.();
        return dispatch({
          ...request,
          messages: fittedAgain.messages,
          tools: undefined,
          maxTokens,
          // The half answer is already on screen; streaming the whole one after
          // it would show the opening twice. The final text replaces it.
          ...(silent && request.onDelta ? { onDelta: () => onProgress?.() } : {}),
        });
      };
      try {
        const first = await dispatch(request);
        const cutOff = first.metadata?.truncated === true && (first.toolCalls?.length ?? 0) === 0;
        if (!cutOff || !mayRaise) return first;
        try {
          return await again(true);
        } catch (error) {
          if (stopped(context, error)) throw error;
          return first;
        }
      } catch (error) {
        if (!mayRaise || !(error instanceof EmptyCompletionError) || !error.truncated) throw error;
        return again(false);
      }
    };

    // No native tool support, or nothing currently executable to offer:
    // the original single call, untouched. This is the fallback path —
    // ToolCallInterceptor still salvages tool markup from these.
    if (tools.length === 0) {
      return sendRound({
        ...this.withRungSignal(context.request, rungSignal, onProgress),
        messages: fitted.messages,
        ...(resumeTurn ? { context: requestContext ?? "" } : {}),
      }, fitted.messages);
    }

    const messages: AIMessage[] = [...fitted.messages];
    const executed: Array<ToolRunRecord> = [];
    const approvalRequests: Array<Record<string, unknown>> = [];
    const toolsAwaitingApproval: string[] = [];
    // What the tools produced, for the quality checkpoint (arguments only — no model).
    const qualityCalls: QualityCall[] = [];
    // What the model ASKED for, separately from what really ran.
    //
    // These are the same list on this path, by construction — every
    // accepted call is dispatched below. Recording both anyway is what
    // lets a reader downstream tell "the model wanted three tools and
    // got three" from "the model wanted three and one never reached the
    // dispatcher", without having to assume the loop is intact. A
    // completion claim is checked against executions, and a request
    // that produced no execution is exactly the gap that check exists
    // to catch.
    const requested: string[] = [];

    let response = await sendRound({
      ...this.withRungSignal(context.request, rungSignal, onProgress),
      messages,
      tools,
      ...(resumeTurn ? { context: requestContext ?? "" } : {}),
    }, messages);
    // A round that came back is proof the rung is alive.
    onProgress?.();
    let promptMaterialized = false;

    const loopStarted = Date.now();
    const recentSignatures: string[] = [];
    let stopReason = "";

    for (let round = 1; round <= TOOL_LOOP_MAX_ROUNDS; round += 1) {
      const calls = response.toolCalls ?? [];
      if (calls.length === 0) break;
      if (context.request.signal?.aborted) throw new Error("cancelled");

      // A stuck model repeats itself exactly. Detect that on the calls
      // it is ASKING for, before running them again.
      const signature = calls
        .map((call) => `${call.name}:${JSON.stringify(call.arguments ?? {})}`)
        .join("|");
      recentSignatures.push(signature);
      if (
        recentSignatures.length >= NO_PROGRESS_REPEATS &&
        recentSignatures.slice(-NO_PROGRESS_REPEATS).every((entry) => entry === signature)
      ) {
        stopReason = `the same tool call repeated ${NO_PROGRESS_REPEATS} times without progress`;
      }
      // Research-only so far, including the calls being asked for now?
      const researchOnly = [...requested, ...calls.map((call) => call.name)].every((name) => RESEARCH_TOOL.test(name));
      const budgetMs = researchOnly ? RESEARCH_LOOP_BUDGET_MS : TOOL_LOOP_BUDGET_MS;
      const maxRounds = researchOnly ? RESEARCH_LOOP_MAX_ROUNDS : TOOL_LOOP_MAX_ROUNDS;
      if (!stopReason && Date.now() - loopStarted > budgetMs) {
        stopReason = `the ${Math.round(budgetMs / 60000)}-minute ${researchOnly ? "research" : "tool"} budget was spent`;
      }
      if (!stopReason && round >= maxRounds) {
        stopReason = `the ${maxRounds}-round ${researchOnly ? "research " : ""}limit was reached`;
      }

      // Put the user's actual question INTO the conversation before any
      // tool turns follow it.
      //
      // Providers append request.prompt themselves as the trailing turn,
      // and they stop doing so once the tail is a tool result — otherwise
      // the question is asked again after it has been answered. That
      // leaves the prompt nowhere at all on round two unless it is
      // materialized here, so the model was being handed a tool result
      // with no question attached, and the exchange also opened on an
      // assistant turn, which the Messages API rejects outright.
      if (!promptMaterialized) {
        messages.push({ role: "user", content: context.request.prompt });
        promptMaterialized = true;
      }

      // What she said she was doing alongside the request ("I'm checking
      // current sources") is a status line for the activity — the reply
      // itself is the final answer, not this.
      if (response.text?.trim()) {
        AgentEventBus.getInstance().emit({ type: "tool_narration", taskId, text: response.text.trim().slice(0, 400) });
      }

      // Record the request turn before its results, so the pairing the
      // providers replay stays intact.
      messages.push({
        role: "assistant",
        content: response.text ?? "",
        toolCalls: calls,
        // Replayed verbatim by the provider that produced it (Anthropic's
        // thinking blocks must survive the round trip); ignored by others.
        ...(response.providerBlocks ? { providerBlocks: response.providerBlocks } : {}),
      });

      // A model that asks for the same call twice in one round must not run
      // it twice: a side-effecting tool would apply its change again. The
      // repeat reuses the first result and says so.
      const seenThisRound = new Map<string, { ok: boolean; content: string }>();

      let callIndex = 0;
      for (const call of calls) {
        // Never start a tool after the user pressed stop.
        throwIfStopped(context);
        requested.push(call.name);
        callIndex += 1;
        const callId = call.id || `${call.name}-${round}-${callIndex}`;
        const registryId = registryIdForToolName(call.name);
        const callArgs = (call.arguments ?? {}) as Record<string, unknown>;
        const toolStartedAt = Date.now();
        const callKey = `${call.name}:${JSON.stringify(callArgs)}`;
        notify({ type: "tool_requested", taskId, callId, name: call.name, registryId, args: callArgs, round });
        const already = seenThisRound.get(callKey);
        if (already) {
          executed.push({ tool: call.name, ok: already.ok });
          // A suppressed repeat is evidence of its own: it was NOT executed a
          // second time, and the record must never read as another success.
          AgentEventBus.getInstance().emit({
            type: "execution_evidence",
            taskId,
            record: {
              executionId: `chat-suppressed-${Date.now().toString(36)}-${call.id}`,
              taskId,
              path: "chat",
              tool: call.name,
              approval: "not-required",
              stage: "suppressed",
              outcome: "suppressed",
              reason: `Repeated ${call.name} with identical arguments in the same round; the first result was reused instead of running it again.`,
            },
          });
          context.logger.info(
            "ProviderResolver",
            `Tool ${call.name} was requested twice in one round; the repeat reused the first result`,
            { tool: call.name, round },
          );
          const suppressedContent = `Not run again: ${call.name} was already executed with these exact arguments in this round. Its result was:\n\n${already.content}`;
          notify({ type: "tool_finished", taskId, callId, name: call.name, registryId, ok: already.ok, status: "suppressed", content: suppressedContent, durationMs: 0 });
          messages.push({
            role: "tool",
            content: suppressedContent,
            toolCallId: call.id,
            toolName: call.name,
            toolError: !already.ok,
          });
          continue;
        }

        /**
         * P7: restricted tools go through the existing human ApprovalGate in
         * the normal provider path too. A pending request returns a refusal
         * to the model and dispatches nothing; an approved, unused request
         * for exactly this tool + arguments + taskId is spent once here; a
         * rejected request never runs. Capability scope is still checked
         * first by the dispatcher, so approval can never widen an agent's
         * scope.
         */
        const gate = ApprovalGate.getInstance();
        const policy = gate.requiresApproval(registryId);
        let approvalId: string | undefined;
        let approvalMeta: { id?: string; status?: string; reason?: string } | undefined;
        if (policy.required && toolScopePermitted(registryId, context.request.capabilityScope)) {
          const latest = gate.latestFor(taskId, registryId, callArgs);
          if (latest?.status === "rejected") {
            const content = `Refused: the approval request ${latest.id} for "${registryId}" was declined by the user. Nothing was executed.`;
            approvalRequests.push({ id: latest.id, tool: registryId, callId, status: "rejected", reason: policy.reason });
            notify({ type: "tool_approval", taskId, callId, name: call.name, registryId, approvalId: latest.id, status: "rejected", reason: policy.reason, detail: content });
            notify({ type: "tool_finished", taskId, callId, name: call.name, registryId, ok: false, status: "rejected", content, durationMs: Date.now() - toolStartedAt, approval: { id: latest.id, status: "rejected", reason: policy.reason } });
            seenThisRound.set(callKey, { ok: false, content });
            messages.push({ role: "tool", content, toolCallId: call.id, toolName: call.name, toolError: true });
            onProgress?.();
            continue;
          }
          if (latest?.status === "approved" && !latest.usedAt) {
            approvalId = latest.id;
            approvalMeta = { id: latest.id, status: "approved", reason: policy.reason };
            approvalRequests.push({ id: latest.id, tool: registryId, callId, status: "approved", reason: policy.reason });
            notify({ type: "tool_approval", taskId, callId, name: call.name, registryId, approvalId: latest.id, status: "approved", reason: policy.reason, detail: "Human approval is on record and unused; the call is dispatched with it and the approval is consumed once." });
          } else {
            const request = gate.request({
              taskId,
              tool: registryId,
              args: callArgs,
              title: `Approve "${registryId}"?`,
              detail: `LÉLU wants to run ${registryId} (${policy.reason}). Arguments: ${JSON.stringify(callArgs).slice(0, 600)}`,
              systemsAffected: [registryId],
            });
            const content = `Approval required (${request.id}): "${registryId}" needs a human decision before it runs (${policy.reason}). Nothing was executed. A person must approve this request in the approval surface; the same call can then run once.`;
            approvalRequests.push({ id: request.id, tool: registryId, callId, status: "pending", reason: policy.reason });
            toolsAwaitingApproval.push(call.name);
            notify({ type: "tool_approval", taskId, callId, name: call.name, registryId, approvalId: request.id, status: "requested", reason: policy.reason, detail: content });
            notify({ type: "tool_finished", taskId, callId, name: call.name, registryId, ok: false, status: "waiting_approval", content, durationMs: Date.now() - toolStartedAt, approval: { id: request.id, status: "pending", reason: policy.reason } });
            seenThisRound.set(callKey, { ok: false, content });
            messages.push({ role: "tool", content, toolCallId: call.id, toolName: call.name, toolError: true });
            onProgress?.();
            continue;
          }
        }

        const result = await dispatchToolCall(call, taskId, context, {
          path: "chat",
          turnSignature: context.request.prompt,
          ...(approvalId ? { approvalId } : {}),
        });
        seenThisRound.set(callKey, { ok: result.ok, content: result.content });
        // A tool that finished running is progress, however long it took.
        onProgress?.();
        executed.push({ tool: call.name, ok: result.ok });
        // ALSO record it where a later provider failure cannot erase it.
        // A tool that ran, ran: if this provider throws on the next
        // round the chain falls through, and without this the cycle
        // would report "no action taken" about a workflow it really
        // created.
        toolsReallyRun?.push({ tool: call.name, ok: result.ok, summary: summarizeToolResult(result.content), content: toolEvidence(result.content) });
        notify({
          type: "tool_finished",
          taskId,
          callId,
          name: call.name,
          registryId,
          ok: result.ok,
          status: result.ok ? "succeeded" : "failed",
          content: result.content,
          data: result.data,
          durationMs: Date.now() - toolStartedAt,
          ...(approvalMeta ? { approval: approvalMeta } : {}),
        });
        context.logger.info("ProviderResolver", `Tool ${call.name} -> ${result.ok ? "ok" : "failed"}`, {
          tool: call.name,
          ok: result.ok,
          round,
        });
        const qualityCall: QualityCall = { name: call.name, args: callArgs, ok: result.ok };
        qualityCalls.push(qualityCall);
        const deficiency = checkCall(context.request.prompt ?? "", qualityCall);
        messages.push({
          role: "tool",
          content: deficiency ? `${result.content}${inLoopNote(deficiency)}` : result.content,
          toolCallId: call.id,
          toolName: call.name,
          toolError: !result.ok,
        });
      }

      // The user spoke while the tools ran. Hand it to the model now, so
      // a new instruction changes the work in progress rather than
      // waiting behind it.
      for (const text of context.request.drainSteering?.() ?? []) {
        context.request.steered = [...(context.request.steered ?? []), text];
        AgentEventBus.getInstance().emit({ type: "user_steering", taskId, text: text.slice(0, 400) });
        messages.push({
          role: "user",
          content:
            `[The user sent this while you were working. Take it into account from now on, ` +
            `adjust what you are doing if it changes the task, and acknowledge it briefly in your reply.]\n${text}`,
        });
      }

      // Tell the model WHY it is being cut off, so its final answer
      // reports where the work actually stopped instead of trailing off
      // mid-plan as though it had finished.
      if (stopReason) {
        messages.push({
          role: "user",
          content:
            `[system] The tool loop is ending because ${stopReason}. Do not request more ` +
            `tools. Report exactly what you completed, what you verified, and what remains.`,
        });
      }

      // The history grew while the tools ran: fit it again before the next
      // round, so a long tool loop cannot walk into the same 413 the first
      // request was trimmed to avoid. The most recent twelve messages are
      // protected — that is this round's question and its results.
      const refitted = this.fitFor(
        provider,
        context,
        messages,
        stopReason ? [] : tools,
        stopReason ? "NONE" : tools.length === offeredTools.length ? requestedTier : "REDUCED",
        requestContext,
      );
      const finalContext = continuationContext(requestContext);
      // With no tools offered, the tool-call protocol has no channel left.
      // Keeping `assistant.tool_calls` / `role:"tool"` in history makes some
      // providers answer 400 tool_use_failed instead of a final reply; the
      // same results become an untrusted, nonce-delimited evidence block.
      const noTools = refitted.tools.length === 0;
      const flattened = noTools ? flattenToolHistory(refitted.messages) : refitted.messages;
      // A tool result is untrusted data, and the last turn must be a trusted
      // runtime instruction, not whatever a page or file ended with. The
      // guard is part of the measured payload and the protected tail.
      const guarded = noTools ? [...flattened, finalRoundGuard()] : flattened;
      // The conversion changes the payload (it removes the tool envelope and
      // adds the untrusted-data boundary). Measure AGAIN after it, with the
      // exact context this call will carry, instead of trusting the size of
      // the pre-conversion history.
      const finalFit = noTools
        ? this.fitFor(provider, context, guarded, [], "NONE", finalContext)
        : refitted;
      response = await sendRound({
        ...this.withRungSignal(context.request, rungSignal, onProgress),
        // A continuation round re-reads tool results; LÉLU's full self-state
        // was given on round 0 and is not re-sent (see continuationContext).
        context: finalContext,
        messages: finalFit.messages,
        // The materialized question is already in the flattened history. A
        // plain user tail would otherwise make the provider append it again.
        ...(noTools && promptAlreadyInHistory(finalFit.messages, context.request.prompt)
          ? { promptAlreadyInHistory: true }
          : {}),
        ...(finalFit.tools.length ? { tools: finalFit.tools } : {}),
      }, noTools ? guarded : [...flattenToolHistory(refitted.messages), finalRoundGuard()], finalContext, true);
      onProgress?.();

      if (stopReason) break;
    }

    // Provenance: what actually ran, on the response itself. MemoryBridge
    // reads execution events for the same purpose, and the timeline reads
    // the events the dispatcher emitted — this is the record on the reply.
    //
    // `nativeTools` is set even when the model chose to call nothing. It
    // marks the response as having come from a provider that HAD its
    // chance to invoke tools for real, which is what tells
    // ToolCallInterceptor to stand down: tool-shaped text from such a
    // provider is prose about tools, not an unexecuted request, and
    // re-running it would execute a second time and throw away the
    // grounded answer.
    // A result she reports must have a tool behind it (ClaimGrounding):
    // claims about tools that did not run successfully this turn are
    // marked "not verified" in the reply itself.
    // An earlier turn's result is history, not a fresh check and not an invention.
    const earlierRuns: EarlierToolRun[] = (context.request.messages ?? [])
      .filter((message) => message.role === "tool" && Boolean(message.toolName))
      .map((message) => ({ tool: String(message.toolName) }));
    const ungrounded = ungroundedClaims(response.text ?? "", executed, earlierRuns);
    if (ungrounded.length > 0) {
      context.logger.info("ProviderResolver", "Reply claims tool results with no tool behind them", {
        claims: ungrounded.map((claim) => claim.label),
        evidence: claimEvidenceCounts(ungrounded),
      });
    }
    // ...and the numbers she reports must be the ones measured.
    const contradicted = contradictedCaptureClaims(response.text ?? "", latestCaptureMeasurements());
    if (contradicted.length > 0) {
      context.logger.info("ProviderResolver", "Reply contradicts measured capture results", {
        claims: contradicted.map((claim) => `${claim.target}: ${claim.claimed}`),
      });
    }
    // A claim that comes from MEMORY has evidence too — but it is memory, not
    // a measurement (Mission 44.8, WP02). When the reply itself attributes
    // something to memory, the records recalled for this turn are read for
    // provenance: when each was recorded, where it came from, and whether it
    // is contradicted. That note is what stops "I remember…" from sounding
    // like "I have just checked…".
    const memoryClaims = ungrounded.filter((claim) => claim.family === "memory");
    const memoryReading =
      memoryClaims.length > 0 && (context.recalledMemories?.length ?? 0) > 0
        ? readMemory(context.recalledMemories!)
        : null;
    const memoryNote = memoryReading ? memoryProvenanceNote(memoryReading, { limit: 2 }) : "";
    // A repeated correction must not be answered with another acknowledgement.
    // Measured in the browser: the context block said an investigation was
    // open, and the reply still opened "Acknowledged. The instruction stands".
    // So the investigation leads the reply, and the model's text follows it.
    const recurrence = context.request.prompt
      ? StandingInstructions.getInstance().recurrenceFor(context.request.prompt)
      : "";
    // Quality checkpoint: what is still below the bar is said, not hidden.
    const deficiencies = assessTurn(context.request.prompt ?? "", qualityCalls);
    // Anti-generic transformation, BEFORE the grounding notes are appended:
    // a stock closer at the end of the reply is exactly what this removes,
    // and the notes are system-authored text that must survive intact.
    const revoiced = stripChatbotisms(response.text ?? "");
    return {
      ...response,
      text: `${freshnessCorrection(ungrounded, { earlierRuns })}${recurrence ? `${recurrence}\n\n` : ""}${revoiced.text}${groundingNote(ungrounded)}${memoryNote ? `\n\n${memoryNote}` : ""}${contradictionNote(contradicted)}${qualityNotice(deficiencies)}`,
      metadata: {
        ...response.metadata,
        ...(revoiced.removed.length ? { chatbotismsRemoved: revoiced.removed } : {}),
        ...(deficiencies.length ? { qualityDeficiencies: deficiencies } : {}),
        ...(ungrounded.length ? { ungroundedClaims: ungrounded.map((claim) => claim.label) } : {}),
        ...(ungrounded.length ? { claimEvidence: claimEvidenceCounts(ungrounded) } : {}),
        ...(memoryReading ? { memoryProvenance: memoryReading.counts } : {}),
        ...(recurrence ? { recurringInstruction: true } : {}),
        ...(contradicted.length ? { contradictedClaims: contradicted.map((claim) => `${claim.target}: ${claim.claimed}`) } : {}),
        nativeTools: true,
        ...(executed.length
          ? { toolsExecuted: executed, toolRounds: executed.length }
          : {}),
        ...(requested.length ? { toolsRequested: requested } : {}),
        ...(stopReason ? { toolLoopStopped: stopReason } : {}),
        ...(offeredTools.length ? { schemasOffered: offeredTools.map((schema) => String(schema.name)) } : {}),
        ...(tools.length ? { toolsOffered: tools.map((schema) => String(schema.name)) } : {}),
        ...(approvalRequests.length ? { approvals: approvalRequests } : {}),
        ...(toolsAwaitingApproval.length ? { toolsAwaitingApproval } : {}),
      },
    };
  }

  private async executeProvider(
    provider: AIProvider,
    context: RouterContext,
    toolsReallyRun?: Array<ToolRunRecord>,
    rungSignal?: AbortSignal,
    toolMode: "full" | "reduced" | "none" = "full",
    onProgress?: () => void,
  ): Promise<AIResponse> {
    const started = Date.now();
    const response = await this.generateWithTools(
      provider,
      context,
      toolsReallyRun,
      rungSignal,
      toolMode,
      onProgress,
    );

    if (!response || typeof response.text !== "string") {
      throw new Error(`${provider.name} returned an invalid response.`);
    }

    // The single boundary every provider's text passes through, tools or
    // no tools. Idempotent, code-fence aware, and auditable through
    // metadata.chatbotismsRemoved — the same filter on every engine.
    const revoiced = stripChatbotisms(response.text);
    const text = (revoiced.text.trim() || response.text.trim());

    if (!text) {
      throw new Error(`${provider.name} returned empty response text.`);
    }

    // PERSONALITY DRIFT, measured on the finished reply. The guard never
    // edits the text: a silent rewrite would hide the failure it exists
    // to report. Findings travel with the response as evidence.
    const recentReplies = (context.request.messages ?? [])
      .filter((message) => message.role === "assistant" && typeof message.content === "string" && message.content.trim().length > 0)
      .slice(-4)
      .map((message) => message.content);
    const drift = VoicePerformance.getInstance().measure("drift-check", () =>
      checkReply({ reply: text, recentReplies, provider: provider.name }),
    );
    // Which of her established moves really appeared — frequency, not intent.
    let expressionsUsed: string[] = [];
    try {
      expressionsUsed = LanguageProfile.getInstance().noteAdoptedUse(text);
    } catch {
      expressionsUsed = [];
    }

    return {
      ...response,
      text,
      provider: response.provider || provider.name,
      model: response.model || context.request.model || "unknown",
      processingTime:
        response.processingTime > 0
          ? response.processingTime
          : Date.now() - started,
      metadata: {
        ...response.metadata,
        ...(revoiced.removed.length ? { chatbotismsRemoved: revoiced.removed } : {}),
        ...(drift.length ? { voiceDrift: drift } : {}),
        ...(expressionsUsed.length ? { voiceExpressionsUsed: expressionsUsed } : {}),
        voiceProvider: provider.name,
        providerPriority: provider.priority,
      },
    };
  }

  /**
   * Carry the actions that really happened onto an answer that did not
   * come from the provider that performed them.
   *
   * Silence here is the dangerous direction: an unrecorded action is one
   * the runtime believes never occurred.
   */
  private withRealTools(
    response: AIResponse,
    toolsReallyRun: Array<ToolRunRecord>,
  ): AIResponse {
    if (toolsReallyRun.length === 0) return response;
    return {
      ...response,
      metadata: {
        ...response.metadata,
        toolsExecuted: toolsReallyRun.map(publicToolRun),
        toolsRanBeforeFallback: true,
      },
    };
  }

  private offline(
    context: RouterContext,
    offlineMode = false,
    chainErrors: string[] = [],
    providerDiagnostics: ProviderDiagnostic[] = [],
  ): AIResponse {
    const started = context.started;

    // If knowledge tools already retrieved real data for this
    // request, surface it instead of the generic offline notice —
    // "no provider" must never hide retrieved information.
    if (context.researchResults && context.researchResults.length > 0) {
      const digest = context.researchResults
        .slice(0, 6)
        .map((result, index) => {
          const content = (result.content ?? "").replace(/\s+/g, " ").trim();
          const excerpt = content.length > 180 ? `${content.slice(0, 179)}…` : content;
          return `${index + 1}. ${result.title}${excerpt ? ` — ${excerpt}` : ""}${result.source ? ` (source: ${result.source})` : ""}${result.url ? `\n   ${result.url}` : ""}`;
        })
        .join("\n\n");

      return {
        text: `Here's what I found:\n\n${digest}`,
        provider: "research",
        model: "knowledge",
        processingTime: Date.now() - started,
        metadata: {
          count: context.researchResults.length,
          offline: true,
          research: true,
        },
      };
    }

    // Say what really happened. "Unreachable or unconfigured" was read out
    // for every failure — including a provider that was reached and simply
    // ran out of time (Mission 10.3, 18 of 20 turns).
    // Only the explicit offline toggle may say "offline mode". A provider
    // failure is a model failure, not an offline app: say what really
    // happened, name the providers and their codes, and never claim the
    // network is down unless every error really was a network error.
    const failureKind = offlineMode ? "provider-unavailable" : classifyChainFailure(chainErrors);
    const named = providerDiagnostics
      .slice(0, 3)
      .map((item) => `${item.provider} (${item.code})`)
      .join(", ");
    const withNamed = named ? ` — ${named}` : "";

    if (offlineMode) {
      return {
        text: "I'm in local / offline mode right now — remote AI providers are disabled, and no local model runtime is installed yet, so I can't generate new answers. My local memory, your profile and our shared history are still here and I'm still recording this conversation locally. Turn offline mode off in Settings → Local-first model engine, or ask \"who are you\" / \"who am I\".",
        provider: "offline",
        model: "offline",
        processingTime: Date.now() - started,
        metadata: {
          success: false,
          reason: "all-ai-providers-failed",
          failureKind,
          offline: true,
          offlineMode: true,
          identity: true,
          memory: true,
          providerDiagnostics,
        },
      };
    }

    let text: string;
    if (chainErrors.length === 0) {
      text = missingKeyNotice() ?? `No model provider is ready right now${withNamed} — none is configured, or the providers are resting after errors such as a daily quota, a rate limit, or a refused key. The app is still online, and my memory, tools and history still work. Ask me again in a moment.`;
    } else if (failureKind === "provider-timeout") {
      text = `The model providers did not answer in time${withNamed} — they are slow or out of quota right now. The app is still online, and my memory, tools and history still work. Nothing was lost; ask me again in a moment.`;
    } else if (failureKind === "network-failure") {
      text = `I couldn't reach any model provider${withNamed} — the connection to them failed. The app is still online, and my memory, tools and history still work. Nothing was lost; ask me again once the providers are reachable.`;
    } else {
      text = `No model provider answered just now${withNamed} — they are out of quota, rate limited, or unreachable. The app is still online, and my memory, tools and history still work. Ask me again in a moment.`;
    }
    return {
      text,
      provider: "offline",
      model: "offline",
      processingTime: Date.now() - started,
      metadata: {
        success: false,
        reason: "all-ai-providers-failed",
        failureKind,
        offline: true,
        identity: true,
        memory: true,
        providerDiagnostics,
      },
    };
  }
}


/**
 * Remove key-shaped tokens from an error text before it goes into metadata,
 * logs, the registry or the chat notice. Provider errors can echo a header.
 */
export function redactSecrets(text: string): string {
  return String(text ?? "")
    .replace(/\b(?:sk|pk|rk|gsk|hf|xai|sh)[-_][A-Za-z0-9_-]{6,}\b/gi, "[redacted]")
    .replace(/\bAIza[0-9A-Za-z_-]{10,}\b/g, "[redacted]")
    .replace(/\b(Bearer|Token)\s+[A-Za-z0-9._-]{8,}/gi, "$1 [redacted]")
    .replace(/\b(key|api[_-]?key|token|secret|password)\s*[:=]\s*\S+/gi, "$1=[redacted]")
    .replace(/\bfor key\s+\S+/gi, "for key [redacted]");
}

/** What the diagnostics and logs show per provider. Never holds a key or raw body. */
export interface ProviderDiagnostic {
  provider: string;
  code: string;
  kind: string;
}

/** Read a short error code (HTTP status, quota, timeout, network) from a reason. */
export function errorCodeOf(text: string | undefined, kind?: string): string {
  const value = String(text ?? "");
  const status = /\b(401|402|403|404|408|413|422|429|500|502|503|504|529)\b/.exec(value);
  if (status) return status[1];
  if (/free-models?-per-day|daily (?:free )?(?:limit|quota)|quota (?:exceeded|exhausted)|tokens per day|\btpd\b/i.test(value)) return "quota";
  if (/out of credit|payment required|insufficient|billing|suspended/i.test(value)) return "billing";
  if (/too many requests|rate limit/i.test(value)) return "429";
  if (/wrong api key|invalid api key|invalid_api_key|incorrect api key|unauthorized|authentication failed|invalid credentials/i.test(value)) return "401";
  if (/timed? ?out|timeout|deadline exceeded|aborted|abort error/i.test(value)) return "timeout";
  if (/econnreset|econnrefused|enotfound|eai_again|network|fetch failed|socket hang up|dns/i.test(value)) return "network";
  return kind && kind !== "unknown" ? kind : "unknown";
}

/**
 * One row per attempted provider with its last error code. Built only from
 * status codes and failure kinds — never from raw error text — so no key or
 * provider body can leak into metadata, logs or the chat notice.
 */
export function summarizeProviderDiagnostics(
  names: string[],
  attempts: Array<{ provider: string; error?: string }>,
  failure?: (name: string) => { reason?: string; kind?: string } | undefined,
): ProviderDiagnostic[] {
  const seen = new Set<string>();
  const result: ProviderDiagnostic[] = [];
  for (const name of names) {
    if (seen.has(name)) continue;
    seen.add(name);
    const last = [...attempts].reverse().find((item) => item.provider === name && item.error);
    const record = failure?.(name);
    const reason = last?.error ?? record?.reason;
    if (!reason && !record) continue;
    result.push({
      provider: name,
      code: errorCodeOf(reason, record?.kind),
      kind: record?.kind ?? classifyProviderFailure(reason ?? ""),
    });
  }
  return result;
}

export function formatProviderDiagnostics(items: ProviderDiagnostic[]): string {
  return items.length > 0 ? items.map((item) => `${item.provider}=${item.code}`).join(", ") : "none";
}

/**
 * May this failure be retried after a short wait inside the same turn?
 * A refused key, spent daily quota, billing block, wrong model, bad request,
 * or a provider-declared reset time in the future is not retried.
 */
export function providerFailureRetryable(
  reason: string | undefined,
  kind?: string,
  retryAfterAt?: number,
): boolean {
  // An output budget already raised once is not a rate limit: waiting will not make it bigger.
  if (/finish_reason=length|hit the token limit before producing/i.test(reason ?? "")) return false;
  if (!reason && !kind) return false;
  if (isAuthRejection(reason ?? "")) return false;
  const resolved = kind ?? classifyProviderFailure(reason ?? "");
  if (
    resolved === "credential-refused" ||
    resolved === "quota-exhausted" ||
    resolved === "billing" ||
    resolved === "model-not-found" ||
    resolved === "bad-request"
  ) {
    return false;
  }
  if (retryAfterAt && retryAfterAt > Date.now()) return false;
  return true;
}

/**
 * Did the provider refuse the REQUEST for its size, rather than fail?
 *
 * Deliberately only the size ceilings — 413, a token/context ceiling, or a
 * tokens-per-minute limit — because those are the refusals the SAME provider
 * answers when the request is smaller. A daily quota and a refused credential
 * are not here: sending those smaller changes nothing, and the registry gives
 * them their own cooldown instead of a retry.
 */
function requestTooLarge(reason: string): boolean {
  return /\b413\b|too large|tokens per minute|\btpm\b|maximum context|context length|request entity/i.test(
    reason,
  );
}

/**
 * Rethrow as an AbortError when the turn's own signal has been aborted
 * (the user pressed Stop), so AIService settles it as cancelled.
 */
function throwIfStopped(context: RouterContext, cause?: unknown): void {
  const signal = (context.request as { signal?: AbortSignal }).signal;
  if (!signal?.aborted) return;
  if (cause instanceof Error && cause.name === "AbortError") throw cause;
  throw new DOMException("Turn stopped by the user.", "AbortError");
}

/**
 * Has the TURN been stopped? Only when the turn's own signal is aborted.
 *
 * An AbortError from below with the turn's signal intact is a provider
 * aborting its own request — e.g. OpenRouter's internal 30 s
 * AbortSignal.timeout, which surfaces in Chrome as "BodyStreamBuffer was
 * aborted" (AbortError). Treating that as a Stop settled live voice turns as
 * "Stopped before anything ran." instead of falling through to the next
 * provider (found live, 2026-11-07). A Stop always aborts the turn signal
 * (AIService composes it from the turn and conversation controllers), so
 * nothing a user does is missed by this.
 */
function stopped(context: RouterContext, _cause?: unknown): boolean {
  const signal = (context.request as { signal?: AbortSignal }).signal;
  return Boolean(signal?.aborted);
}
