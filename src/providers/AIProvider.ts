/**
 * ==========================================================
 * LÉLU
 * AI PROVIDER CONTRACT
 * ==========================================================
 */

import type { AIIntent } from "../core/router/AIIntent.ts";
import type { CapabilityFamily } from "../core/tools/CapabilityFamilies.ts";

/**
 * The output budget a conversational request asks for when nothing named one.
 *
 * Leaving `max_tokens` unset is not neutral: OpenRouter assumes the model's
 * whole 16,384-token ceiling and refuses the request when the account cannot
 * afford it — measured in Mission 6.1.4 after the tool payload had already
 * been cut from ~21,756 to 531 tokens: `402 … You requested up to 16384
 * tokens, but can only afford 14696`. 2,048 leaves room for a real answer, a
 * streamed reply and a tool call, at a fraction of the tokens the unset
 * request reserves.
 */
export const DEFAULT_OUTPUT_TOKENS = 2_048;

export interface AIMessage {

  role:
    "system"
    | "user"
    | "assistant"
    /**
     * A turn carrying the OUTCOME of tool execution. LÉLU's router
     * dispatches the tool; this turn hands the real result back to the
     * model so the next generation is grounded in what actually ran.
     */
    | "tool";


  content:
    string;


  /**
   * Tools the model asked to run on an assistant turn. Present only when
   * the model emitted a native tool call; the text of such a turn is
   * usually empty or a short preamble.
   */
  toolCalls?:
    ToolCall[];


  /**
   * On a "tool" turn, which call this result answers. Providers need it
   * to correlate the result with the invocation — Anthropic matches on
   * tool_use_id, OpenAI on tool_call_id, and Gemini on the function name.
   */
  toolCallId?:
    string;


  /**
   * On a "tool" turn, the name of the tool that produced the result.
   */
  toolName?:
    string;


  /**
   * On a "tool" turn, whether execution failed. A failed tool must be
   * reported to the model AS a failure rather than dropped, or the model
   * silently invents what the tool would have said.
   */
  toolError?:
    boolean;


  /**
   * On an assistant turn, the provider's own content blocks exactly as it
   * returned them (see AIResponse.providerBlocks). Only the provider named
   * here reads them; every other provider replays `content`/`toolCalls`.
   */
  providerBlocks?:
    ProviderBlocks;

}



/**
 * A provider's raw response content, kept so a tool loop can hand the
 * turn back VERBATIM. Current Claude models return thinking blocks next to
 * tool_use blocks; rebuilding the turn from text + toolCalls drops them,
 * which loses the model's reasoning between tool rounds.
 */
export interface ProviderBlocks {

  provider:
    string;

  blocks:
    Array<
      Record<
        string,
        unknown
      >
    >;

}



/**
 * A tool offered to the model, in provider-neutral form.
 *
 * Built from the real ToolRegistry — never hand-written — so the set a
 * model is offered is the set LÉLU can actually execute. Advertising a
 * tool with no executor is how a model is induced to claim an action
 * that never happened.
 */
export interface ToolSchema {

  name:
    string;


  description:
    string;


  /** JSON Schema for the tool's arguments. */
  parameters:
    Record<
      string,
      unknown
    >;

}



/**
 * A model's request to run one tool.
 */
export interface ToolCall {

  /**
   * Provider-issued correlation id. Echoed back on the matching tool
   * result turn.
   */
  id:
    string;


  name:
    string;


  arguments:
    Record<
      string,
      unknown
    >;

}



/**
 * A visual attachment (image, or a captured frame from a video)
 * supplied through the chat interface. Data URLs keep the payload
 * self-contained: providers that support multimodal content can
 * pass them straight to their vision models, and providers that
 * do not simply ignore the field — the text prompt still flows
 * through the unchanged pipeline.
 */
export interface MediaAttachment {

  kind:
    "image"
    | "video";

  /**
   * Downscaled JPEG/PNG data URL (images) or the captured frame
   * data URL (videos).
   */
  dataUrl:
    string;

  /**
   * Short human label, e.g. "image.png" or "clip.mp4".
   */
  label?:
    string;

}



/**
 * P7: tool lifecycle events for a supervised run (AgentRunner -> AIService.delegate ->
 * ProviderResolver). Observation only — the observer cannot change execution.
 */
export type ToolLifecycleEvent =
  | {
      type: "tools_offered";
      taskId: string;
      toolMode: "full" | "reduced" | "none";
      offered: string[];
      sent: string[];
      capabilityScope?: string[];
    }
  | {
      type: "tool_requested";
      taskId: string;
      callId: string;
      name: string;
      registryId: string;
      args: Record<string, unknown>;
      round: number;
    }
  | {
      type: "tool_approval";
      taskId: string;
      callId: string;
      name: string;
      registryId: string;
      approvalId: string;
      status: "requested" | "approved" | "rejected";
      reason: string;
      detail: string;
    }
  | {
      type: "tool_finished";
      taskId: string;
      callId: string;
      name: string;
      registryId: string;
      ok: boolean;
      status: "succeeded" | "failed" | "waiting_approval" | "rejected" | "suppressed";
      content: string;
      data?: unknown;
      durationMs?: number;
      approval?: { id?: string; status?: string; reason?: string };
    };

export interface AIRequest {


  /**
   * Complete conversation context.
   */
  messages:
    AIMessage[];



  /**
   * Latest user message.
   */
  prompt:
    string;

  /**
   * The prompt is already present verbatim in `messages`.
   *
   * Mid-tool-loop the providers avoid appending it again when the tail is a
   * tool result. A final no-tool round converts those results into a plain
   * user turn, so the tail is no longer a tool result and the provider would
   * append the same question twice. This flag says the question is already
   * there and must not be repeated. Default false, so every existing caller
   * keeps its behaviour.
   */
  promptAlreadyInHistory?:
    boolean;



  /**
   * Optional visual attachments accompanying the prompt.
   */
  media?:
    MediaAttachment[];



  /**
   * Optional memory/context injected
   * before generation.
   */
  context?:
    string;


  /**
   * LÉLU's voice for THIS turn — the rendered linguistic and
   * personality directive from VoiceComposer.
   *
   * Set by MemoryBridge.enrich (the canonical enrichment point) and
   * read by every provider through leluSystemPrompt(request), so her
   * identity reaches whichever model answers. Absent on internal
   * non-conversational calls, which then get the base voice contract
   * only. Never sent to a provider as a raw field.
   */
  voice?:
    string;



  /**
   * Timestamp of request.
   */
  timestamp?:
    number;



  /**
   * Optional progressive-output callback. When provided, providers that
   * support streaming deliver the ACCUMULATED text after each chunk so
   * the UI can render the response live instead of waiting for the
   * full completion. Providers without streaming support simply ignore
   * it — fallback behavior is unchanged.
   */
  onDelta?:
    (accumulatedText: string) => void;



  /**
   * Optional cancellation signal. When provided it is combined with the
   * provider's own timeout signal so whichever fires first terminates the
   * request — user-initiated cancellation wins without disabling the
   * safety timeout.
   */
  signal?:
    AbortSignal;

  /**
   * Messages the user sent while this turn was working. The tool loop
   * drains it between rounds and hands them to the model, so a new
   * instruction ("focus on video models") reaches the work in progress
   * instead of waiting for it to finish. Never sent to a provider.
   */
  drainSteering?:
    () => string[];

  /**
   * The conversation this turn belongs to. Tools that act on chats
   * (chats.read / link / merge) need to know which one is "this chat".
   * Never sent to a provider.
   */
  conversationId?:
    string;

  /**
   * The agent making this request, when an agent is (WP19 attribution and
   * per-agent limits). Never sent to a provider.
   */
  agentId?:
    string;

  /**
   * Capability families this request's agent may use. Absent means the
   * unrestricted main LÉLU runtime; an explicit list narrows schema
   * selection and dispatch to tools whose families intersect it.
   * Never sent to a provider.
   */
  capabilityScope?:
    CapabilityFamily[];

  /**
   * The ConversationRegistry record usage is attributed to when it differs
   * from `conversationId` (an agent run inside a chat). Never sent to a provider.
   */
  usageConversationId?:
    string;

  /**
   * What the user said DURING this turn (drained steering), oldest first.
   * Part of the user's words for this turn — consent checks read it.
   * Never sent to a provider.
   */
  steered?:
    string[];



  /**
   * Optional model override.
   */
  model?:
    string;



  /**
   * What this request is for, recorded on the usage ledger so spend can be
   * attributed (e.g. "self-study" vs an ordinary conversation turn).
   * Defaults to "generate".
   */
  operation?:
    string;



  /**
   * Optional provider preference (agent delegation). The resolver
   * tries these providers first, in order, before falling back to
   * the normal priority chain — so an agent's preferred provider
   * and fallback provider are honored without breaking the global
   * failure fallback.
   */
  preferredProviders?:
    string[];



  /**
   * Tools the model may invoke on this request. Providers that support
   * native tool calling translate these into their own schema; providers
   * that do not simply ignore the field, so the fallback chain is
   * unchanged and a non-tool provider still answers normally.
   */
  tools?:
    ToolSchema[];


  /**
   * Whether this request is a CONVERSATIONAL turn that may use tools.
   *
   * Only the chat path sets it. LÉLU also calls providers internally for
   * structured output — ProjectInterpreter asks for a JSON decision,
   * SelfStudyEngine asks for an evaluation — and those callers parse the
   * reply against a fixed shape. Offering tools on such a call makes the
   * model answer with a tool_use instead of the JSON, the parse fails,
   * and the caller falls back to its regex path while reporting "no
   * provider was reachable" about a provider that answered perfectly.
   *
   * Absent or false means the request behaves exactly as it did before
   * native tool calling existed.
   */
  allowTools?:
    boolean;

  /**
   * P8: a supervised agent request whose scoped tool schemas must reach the
   * provider. Uses the default (non-conversational) request ceiling instead of
   * the Groq TPM share, unless an explicit operator ceiling is configured.
   */
  toolSchemasRequired?:
    boolean;





  /**
   * Maximum tokens.
   */
  maxTokens?:
    number;



  /**
   * Sampling temperature.
   */
  temperature?:
    number;



  /**
   * Stop sequences.
   */
  stop?:
    string[];



  /**
   * Explicit intent override for internal/programmatic callers that
   * already KNOW the correct routing intent (e.g. the Engineering
   * Chat, which must never depend on keyword-guessing to route into
   * EngineeringResolver). When absent, AIRuntime falls back to the
   * normal IntentDetector heuristic — ordinary chat is unaffected.
   */
  forceIntent?:
    AIIntent;

  /**
   * WP13: an agent conversation turn. The router skips its deterministic
   * keyword stages (direct tools, time, presence) so a model answers.
   */
  conversationOnly?:
    boolean;



  /**
   * What KIND of work this turn is, set by the router (never by a user).
   * "coding" = an engineering-intent turn: the coding provider leads and
   * a provider with a dedicated coding model (Fireworks → Kimi) uses it.
   * Unlike `model`, it does not pin one model id onto every provider in
   * the fallback chain. Providers without a coding model ignore it.
   */
  workload?:
    "coding";

  /**
   * P7: stable task id for approvals/events across a supervised run or a
   * re-run after a human approval decision. Never sent to a provider.
   */
  taskIdOverride?:
    string;

  /**
   * P7: optional observer for tool lifecycle events (offered schemas, requests,
   * approvals, finished calls). Never changes execution; never sent to a provider.
   */
  onToolEvent?:
    (event: ToolLifecycleEvent) => void;

}



export interface AIResponse {


  text:
    string;



  provider:
    string;



  model:
    string;



  processingTime:
    number;



  cached?:
    boolean;



  /**
   * Tools the model asked to run. A non-empty value means the turn is
   * NOT an answer: the router must execute these and generate again.
   */
  toolCalls?:
    ToolCall[];



  /**
   * Why generation stopped. "tool_use" is normalized across providers
   * (Anthropic "tool_use", OpenAI "tool_calls", Gemini a functionCall
   * part) so the loop has one condition to test rather than three.
   */
  stopReason?:
    string;



  /**
   * The provider's raw content for this turn, when it needs it replayed
   * unchanged on the next tool round. The router copies it onto the
   * assistant turn it records; it is never shown or persisted.
   */
  providerBlocks?:
    ProviderBlocks;



  metadata?:
    Record<
      string,
      unknown
    >;

}



export interface AIProviderHealth {


  available:
    boolean;



  initialized:
    boolean;



  lastChecked:
    number;



  responseTime?:
    number;



  lastError?:
    string;

}



export default interface AIProvider {


  readonly name:
    string;



  readonly priority:
    number;



  readonly enabled:
    boolean;



  readonly timeout:
    number;



  readonly requiresApiKey:
    boolean;



  readonly capabilities:
    readonly string[];



  /**
   * Whether this provider implements NATIVE tool calling — that is, it
   * translates AIRequest.tools, returns AIResponse.toolCalls, and can
   * accept "tool" turns back.
   *
   * The router reads this rather than inferring from a capabilities
   * string, and offers tools only to providers that answer true. A
   * provider that merely mentions tools in prose does not qualify: the
   * text-salvage path in ToolCallInterceptor exists precisely because
   * that guess used to be made.
   */
  readonly supportsTools?:
    boolean;



  initialize():
    Promise<void>;



  shutdown?():
    Promise<void>;



  isAvailable():
    Promise<boolean>;



  health():
    Promise<AIProviderHealth>;



  canHandle(
    input:
      string,
  ):
    boolean;



  generate(
    request:
      AIRequest,
  ):
    Promise<AIResponse>;

}