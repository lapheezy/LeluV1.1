import type { Session, SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "../env/publicEnv";
import AgentEventBus, { type AgentEvent } from "../agent/AgentEvents";
import AgentStore from "../agents/AgentStore";
import type { LeluAgent } from "../agents/AgentTypes";
import UIStateStore, { type UIStateSnapshot } from "../cognition/UIStateStore";
import KnowledgeLibrary, { type KnowledgeEntry } from "../cognition/KnowledgeLibrary";
import MultiChatStore, { type ChatConversation, type ChatMessage } from "../multichat/MultiChatStore";
import ProjectStore, { type LeluProject } from "../projects/ProjectStore";
import type { ProactiveQuestion } from "../proactive/ProactiveCore";
import { parseLifecycle } from "../proactive/QuestionLifecycle";
import ImprovementQueue, { type ImprovementProposal } from "../selfdev/ImprovementQueue";
import type Brain from "../../brain/Brain";
import type ResponsePattern from "../../brain/ResponsePattern";
import { normalizeMemoryType } from "../../brain/ResponsePattern";
import type UserManager from "../user/UserManager";
import type UserProfile from "../user/UserProfile";
import { resolveSupabaseConfig, checkSupabaseProject } from "../config/supabaseEnv";
import LeluIdentity, { type LeluIdentityState } from "../identity/LeluIdentity";
import DailyRecord, { type DailyStore } from "../identity/DailyRecord";
import CuriosityLedger, { type LedgerSnapshot } from "../curiosity/CuriosityLedger";
import { backgroundTimeout, type BackgroundTimer } from "../runtime/BackgroundTimer";
import DeletionLedger, { MAX_REMOTE_ATTEMPTS } from "../memory/DeletionLedger";
import DeletionGuard from "../memory/DeletionGuard";
import { explainEmailAuthError, requestEmailLink, verifyEmailCode } from "./emailAuth";

/**
 * LÉLU's development records, synced as per-user documents in the EXISTING
 * user_preferences store (unique on user_id + preference_key) — the same
 * table the user profile already uses. No new table, no second store.
 */
export const DEVELOPMENT_SYNC_KEYS = {
  identity: "lelu_identity",
  daily: "lelu_daily",
  curiosity: "lelu_curiosity",
} as const;
/** Development records change in bursts during a cycle; one write per burst is enough. */
const DEVELOPMENT_SYNC_THROTTLE_MS = 5_000;

export type SupabasePersistenceStatus = "disabled" | "connecting" | "connected" | "signed_out" | "degraded";

/**
 * What the project itself said about this deployment's key, probed once per
 * connect (never inferred from configuration):
 *   valid       — the project accepted it
 *   rejected    — 401/403: every request will fail until the key is corrected
 *   unreachable — no answer (offline, DNS, timeout): nothing is claimed
 *   unverified  — not probed (not configured, or no fetch in this runtime)
 */
export type SupabaseKeyVerdict = "unverified" | "valid" | "rejected" | "unreachable";

export interface SupabaseAuthState {
  status: SupabasePersistenceStatus;
  session: Session | null;
  email: string | null;
  displayName: string | null;
  /**
   * A problem with the DEPLOYMENT's configuration, not with the user — the
   * URL and key naming different projects, for instance. It travels with
   * the auth state because the sign-in form is where it becomes visible,
   * and showing it there is the difference between "wrong password" and
   * "this deployment cannot sign anyone in".
   */
  configError: string | null;
}

type RemoteRow = Record<string, any>;

/**
 * Upper bound on a persisted message body. Chosen above the longest message
 * in the existing store so hydrate → persist is lossless; exceeding it is
 * recorded as metadata.originalLength rather than dropped quietly. The
 * continuity transport imports this same limit.
 */
export const MESSAGE_TEXT_LIMIT = 48_000;

/**
 * Optional cloud persistence under the existing local-first runtime.
 * Local stores remain authoritative for immediate UI/cognition work. Supabase
 * is a durable mirror and recovery source; all failures are contained.
 */
/**
 * Rows per hydration request.
 *
 * Comfortably under PostgREST's 1000-row default cap — a page larger than
 * the cap would come back short and be mistaken for the end of the table —
 * and small enough that one page cannot exhaust the 8s statement timeout.
 */
const HYDRATE_PAGE_SIZE = 500;

/** Ceiling on pages per table, so a pathological loop cannot run forever. */
const MAX_HYDRATE_PAGES = 200;

/**
 * The column each table is paged on.
 *
 * Declared per table in ONE place rather than passed in by callers: the
 * first version of this took the key as a call-site argument, and two call
 * sites (readOne and the realtime refresh) were missed, which turned every
 * realtime ui_state refresh into `column ui_state.id does not exist`.
 *
 * The key must be unique within a user's rows, or paging can repeat or skip
 * a row. Tables not listed here are keyed on `id`.
 */
const PAGE_KEY: Record<string, string> = {
  // One row per user — no `id` column at all.
  ui_state: "user_id",
  news_preferences: "user_id",
  // Keyed (user_id, preference_key); RLS already scopes to one user.
  user_preferences: "preference_key",
  // Keyed (user_id, provider).
  api_health: "provider",
  // M22.7: keyed (user_id, memory_id) — again no `id` column, and the whole
  // point of reading it is that ids are unique for this user.
  memory_tombstones: "memory_id",
};

/** The stable sort key for a table. */
function pageKeyFor(table: string): string {
  return PAGE_KEY[table] ?? "id";
}

/**
 * Per-table bound for the small stores.
 *
 * Per TABLE, not for the whole hydration: the old single bound let the
 * slowest table discard every other table's rows.
 */
const CORE_HYDRATE_TIMEOUT_MS = 15_000;

export default class SupabasePersistence {
  private static instance: SupabasePersistence | null = null;
  private client: SupabaseClient | null = null;
  private userId: string | null = null;
  private status: SupabasePersistenceStatus = "disabled";
  private attached = false;
  private readonly developmentTimers = new Map<string, BackgroundTimer>();
  private hydrated = false;
  /**
   * When the core stores (memories, knowledge, projects, agents, questions,
   * preferences, ui state) last FINISHED loading from the project without a
   * degraded read. `hydrated` above is set when hydration STARTS (a re-entry
   * guard), so it cannot tell cloud data from the local cache.
   */
  private coreHydratedAt: number | null = null;
  /** False until a read proves this deployment has the M22.7 tombstone table. */
  private tombstonesAvailable = false;
  /** True only once conversations AND every message page have been collected. */
  private historyHydrated = false;
  private historyProgress: { loaded: number; total: number } = { loaded: 0, total: 0 };
  private runtimeBrain: Brain | null = null;
  private runtimeUser: UserManager | null = null;
  private authSession: Session | null = null;
  /** Set when the deployment's own configuration is wrong. See SupabaseAuthState. */
  private configError: string | null = null;
  private keyVerdict: SupabaseKeyVerdict = "unverified";
  /** The configuration the client was built from; verifyKey() asks about exactly this pair. */
  private probeTarget: { url: string; key: string } | null = null;
  private keyCheckedAt: number | null = null;
  private authSubscription: { unsubscribe: () => void } | null = null;
  private readonly authListeners = new Set<(state: SupabaseAuthState) => void>();
  private readonly runtimeUnsubscribers: Array<() => void> = [];
  private realtimeRefreshInFlight = new Set<string>();
  private realtimeChannel: ReturnType<SupabaseClient["channel"]> | null = null;

  private constructor() {}

  public static getInstance(): SupabasePersistence {
    if (!SupabasePersistence.instance) SupabasePersistence.instance = new SupabasePersistence();
    return SupabasePersistence.instance;
  }

  public getStatus(): SupabasePersistenceStatus { return this.status; }

  /** Whether this session's data came from the project, and how much of it. */
  public getHydration(): { core: boolean; coreAt: number | null; history: boolean; historyProgress: { loaded: number; total: number } } {
    return {
      core: this.coreHydratedAt !== null,
      coreAt: this.coreHydratedAt,
      history: this.historyHydrated,
      historyProgress: { ...this.historyProgress },
    };
  }

  /** The project's own verdict on this deployment's key, and when it was given. */
  public getKeyVerdict(): { verdict: SupabaseKeyVerdict; at: number | null } {
    return { verdict: this.keyVerdict, at: this.keyCheckedAt };
  }

  /**
   * Ask the project whether it accepts this key. `auth/v1/settings` needs only
   * the publishable key, reads no user data and answers 401 for a key the
   * project does not accept — the same verdict every REST call would get.
   *
   * MEASURED (Mission 3, production logs): every request from the deployed
   * app — server and browsers — was answered `401 Invalid API key`, while the
   * app reported `signed_out`, because `auth.getSession()` reads local
   * storage and never asks the project anything. "Sign in" was the advice;
   * the truth was that nothing could persist for anyone.
   */
  private async probeKey(url: string, key: string): Promise<SupabaseKeyVerdict> {
    if (typeof fetch !== "function") return "unverified";
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 4000) : undefined;
    try {
      const response = await fetch(`${url.replace(/\/+$/, "")}/auth/v1/settings`, {
        headers: { apikey: key },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (response.status === 401 || response.status === 403) return "rejected";
      return response.ok ? "valid" : "unreachable";
    } catch {
      return "unreachable";
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  /**
   * Ask the project whether it accepts this deployment's key, and apply the
   * answer. Called after initialize() at boot and by self.operational before
   * it reports, so a claim about persistence is always backed by a fresh
   * answer. Not configured → "unverified", and no request is made.
   */
  public async verifyKey(): Promise<SupabaseKeyVerdict> {
    if (!this.probeTarget || this.status === "disabled") return this.keyVerdict;
    this.applyKeyVerdict(await this.probeKey(this.probeTarget.url, this.probeTarget.key));
    return this.keyVerdict;
  }

  /** Apply the probe's verdict; a rejected key overrides any local session state. */
  private applyKeyVerdict(verdict: SupabaseKeyVerdict): void {
    this.keyVerdict = verdict;
    this.keyCheckedAt = Date.now();
    if (verdict !== "rejected") return;
    this.configError = this.explainAuthError("Invalid API key");
    this.status = "degraded";
    this.emitAuthState();
    console.error("[Lélu] Supabase rejected this deployment's key — nothing will persist until it is corrected.");
  }

  public getAuthState(): SupabaseAuthState {
    const user = this.authSession?.user;
    return {
      status: this.status,
      session: this.authSession,
      email: user?.email ?? null,
      displayName: (user?.user_metadata?.full_name ?? user?.user_metadata?.name ?? null) as string | null,
      configError: this.configError,
    };
  }

  public subscribeAuth(listener: (state: SupabaseAuthState) => void): () => void {
    this.authListeners.add(listener);
    listener(this.getAuthState());
    return () => this.authListeners.delete(listener);
  }

  public isConnected(): boolean {
    return (this.status === "connected" || this.status === "degraded") && this.client !== null && this.userId !== null;
  }

  /**
   * The signed-in client and user for usage accounting (UsageSync), or null
   * when signed out. Every query made with it is scoped by RLS to this user.
   *
   * Deliberately NOT gated on isConnected(): that waits for data hydration,
   * which can time out while the session is perfectly valid — and during that
   * window budgets must still apply (found live: a call went out on a freshly
   * signed-in device whose hydration had timed out).
   */
  public usageChannel(): { client: SupabaseClient; userId: string } | null {
    return this.client && this.userId ? { client: this.client, userId: this.userId } : null;
  }

  /**
   * The connected client for conditional continuity writes. Unlike the
   * usage channel, this waits for a successful session so a continuity
   * upload cannot race hydration with an unverified identity.
   */
  public continuitySession(): { client: SupabaseClient; userId: string } | null {
    return this.isConnected() && this.client && this.userId
      ? { client: this.client, userId: this.userId }
      : null;
  }

  /**
   * Turn a Supabase auth error into something an operator can act on.
   *
   * "Invalid API key" is not a user's problem and must not be shown as one:
   * it means the configured publishable key does not belong to the project
   * the configured URL points at. That was true in a real deployment — the
   * key in the environment was issued for a different project — and the user
   * saw only a failed sign-in with no way to tell that from a wrong password.
   *
   * The key itself is never read, echoed, logged or measured here; only the
   * upstream's verdict on it is.
   */
  private explainAuthError(message: string | undefined): string | null {
    if (!message) return null;
    if (/invalid api key/i.test(message)) {
      return (
        "This deployment's Supabase key is not valid for the configured project. " +
        "Check that SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY come from the SAME project."
      );
    }
    if (/failed to fetch|network/i.test(message)) {
      return "Could not reach Supabase. Check the network and that SUPABASE_URL is correct.";
    }
    return message;
  }

  /**
   * Passwordless email sign-in. Supabase sends a normal sign-in link (and,
   * where the project's template includes one, a one-time code). This is the
   * browser-facing path; no password is collected, stored or transmitted.
   */
  public async requestEmailSignIn(email: string): Promise<{ error: string | null }> {
    if (!this.client) await this.initialize(this.runtimeBrain ?? undefined, this.runtimeUser ?? undefined);
    if (!this.client) return { error: "Supabase is not configured." };
    const redirectTo = typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : undefined;
    return requestEmailLink(this.client.auth, email, redirectTo);
  }

  /** Verify an emailed one-time code when one is present in the email. */
  public async verifyEmailCode(email: string, token: string): Promise<{ error: string | null }> {
    if (!this.client) await this.initialize(this.runtimeBrain ?? undefined, this.runtimeUser ?? undefined);
    if (!this.client) return { error: "Supabase is not configured." };
    return verifyEmailCode(this.client.auth, email, token);
  }

  public async signInWithEmail(email: string, password: string): Promise<{ error: string | null }> {
    if (!this.client) await this.initialize(this.runtimeBrain ?? undefined, this.runtimeUser ?? undefined);
    if (!this.client) return { error: "Supabase is not configured." };

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) return { error: "Enter your email and password." };
    const { error } = await this.client.auth.signInWithPassword({ email: normalizedEmail, password });
    // The shared mapping: useful, never echoes the address or a token.
    return { error: /invalid api key/i.test(error?.message ?? "") ? this.explainAuthError(error?.message) : explainEmailAuthError(error?.message, normalizedEmail) };
  }

  public async signUpWithEmail(email: string, password: string): Promise<{ error: string | null; requiresConfirmation: boolean }> {
    if (!this.client) await this.initialize(this.runtimeBrain ?? undefined, this.runtimeUser ?? undefined);
    if (!this.client) return { error: "Supabase is not configured.", requiresConfirmation: false };

    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) return { error: "Enter your email and password.", requiresConfirmation: false };
    if (password.length < 6) return { error: "Use a password with at least 6 characters.", requiresConfirmation: false };
    const { data, error } = await this.client.auth.signUp({ email: normalizedEmail, password });
    const explained = this.explainAuthError(error?.message);
    return {
      error: explained,
      requiresConfirmation: !error && !data.session,
    };
  }

  public async signOut(): Promise<{ error: string | null }> {
    if (!this.client) return { error: null };
    const { error } = await this.client.auth.signOut();
    if (error) return { error: error.message };
    return { error: null };
  }

  public async initialize(brain?: Brain, user?: UserManager): Promise<SupabasePersistenceStatus> {
    if (brain) this.runtimeBrain = brain;
    if (user) this.runtimeUser = user;
    if (this.client && (this.status === "connected" || this.status === "signed_out")) {
      if (this.authSession && brain && !this.hydrated) await this.hydrateRuntime(brain, user);
      return this.status;
    }

    // The names themselves live in core/config/supabaseEnv so that this
    // path, the OG client and the server middleware cannot disagree about
    // what "configured" means — they used to, and an operator setting one
    // documented alias could configure one of them and leave the others
    // blind, which is why cloud identity never worked.
    //
    // publicEnv() is passed in rather than read there: it carries
    // `import.meta.env.VITE_*`, which only a module Vite compiles can read
    // statically (see resolveEnv's note on why it must not be read
    // dynamically).
    const env = publicEnv();
    const config = resolveSupabaseConfig({
      url: [env.VITE_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL],
      key: [env.VITE_SUPABASE_PUBLISHABLE_KEY, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY],
      usePublicDefault: env.VITE_SUPABASE_USE_PUBLIC_DEFAULT,
    });
    if (!config) {
      this.status = "disabled";
      this.emitAuthState();
      return this.status;
    }
    const { url, publishableKey } = config;

    // Say so BEFORE the first request when the two halves name different
    // projects. Otherwise the only symptom is "Invalid API key" at sign-in,
    // which reads as the user's bad password.
    const pairing = checkSupabaseProject(config);
    if (pairing.verdict === "mismatch") {
      console.error(`[Lélu] ${pairing.message}`);
      this.configError = pairing.message;
    } else {
      this.configError = null;
    }

    this.status = "connecting";
    this.emitAuthState();
    // initialize() itself stays network-free (local-only-operation pins it);
    // the project is asked about the key by verifyKey(), right after boot and
    // before every self-report.
    this.probeTarget = { url, key: publishableKey };
    try {
      // Load the Supabase client only when a project is configured and a
      // connection is actually attempted, so it stays out of the first load.
      const { createClient } = await import("@supabase/supabase-js");
      this.client = createClient(url, publishableKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      this.authSubscription = this.client.auth.onAuthStateChange((_event, session) => {
        // Supabase holds an internal auth lock during this callback. Queue
        // hydration/realtime work after the callback returns.
        setTimeout(() => void this.applySession(session), 0);
      }).data.subscription;
      // Bounded network: an unreachable/slow Supabase must NEVER stall LÉLU's
      // boot or a chat turn — the app falls back to local mode (status
      // "degraded") exactly as the catch below describes, just on a timer
      // instead of waiting forever.
      const existing = await this.withTimeout(
        this.client.auth.getSession(),
        6000,
        "Supabase session check",
      );
      const session = existing.data.session;
      // Older builds created anonymous Supabase users automatically. Do not
      // continue that identity now that Google is the explicit cloud account.
      if (session?.user?.is_anonymous) {
        await this.withTimeout(this.client.auth.signOut(), 4000, "Supabase sign-out");
        await this.applySession(null);
      } else {
        await this.applySession(session);
      }
      return this.status;
    } catch (error) {
      this.status = "degraded";
      this.emitAuthState();
      console.warn("[Lélu] Supabase persistence unavailable; local mode remains active", error);
      return this.status;
    }
  }

  private async withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
    });
    return Promise.race([promise, timeout]).finally(() => {
      if (timer !== undefined) clearTimeout(timer);
    });
  }

  private emitAuthState(): void {
    const state = this.getAuthState();
    for (const listener of this.authListeners) {
      try { listener(state); } catch { /* auth observers are isolated */ }
    }
  }

  private detachRuntime(): void {
    while (this.runtimeUnsubscribers.length > 0) {
      this.runtimeUnsubscribers.pop()?.();
    }
    this.attached = false;
    this.hydrated = false;
    // A different (or no) user: the previous session's cloud load no longer describes this one.
    this.coreHydratedAt = null;
    if (this.realtimeChannel) {
      void this.realtimeChannel.unsubscribe();
      this.realtimeChannel = null;
    }
  }

  /**
   * Test seam: return the optional adapter to its unconfigured state.
   * Never called by production code, and it performs no network request.
   */
  public resetForTests(): void {
    this.detachRuntime();
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
    for (const timer of this.developmentTimers.values()) timer.stop();
    this.developmentTimers.clear();
    this.client = null;
    this.userId = null;
    this.status = "disabled";
    this.authSession = null;
    this.configError = null;
    this.keyVerdict = "unverified";
    this.keyCheckedAt = null;
    this.probeTarget = null;
    this.hydrated = false;
    this.coreHydratedAt = null;
    this.historyHydrated = false;
    this.historyProgress = { loaded: 0, total: 0 };
    this.authListeners.clear();
  }

  private async applySession(session: Session | null): Promise<void> {
    const nextUserId = session?.user?.id ?? null;
    const changedUser = nextUserId !== this.userId;
    if (changedUser) this.detachRuntime();

    this.authSession = session;
    this.userId = nextUserId;
    if (!session || !nextUserId) {
      this.status = "signed_out";
      this.emitAuthState();
      return;
    }

    this.status = "connected";
    this.emitAuthState();
    this.startRealtime();
    if (this.runtimeBrain && !this.hydrated) {
      // Bounded hydration: a slow table read must not stall the turn.
      await this.withTimeout(
        this.hydrateRuntime(this.runtimeBrain, this.runtimeUser ?? undefined),
        8000,
        "Supabase hydration",
      );
    }
    this.attachRuntime();
    // Continuity is separate from hydration: it must see every local write
    // and only upload after a real session exists. Dynamic imports keep the
    // sync adapters out of the local-only boot path.
    void import("../sync/ContinuityEngine")
      .then(async ({ default: Engine }) => {
        const { default: Transport } = await import("../sync/SupabaseContinuityTransport");
        const engine = Engine.getInstance();
        engine.start({ transport: new Transport(), autoProcess: false });
        await engine.synchronize();
      })
      .catch((error) => {
        console.warn("[Lélu] Continuity synchronization deferred", error);
      });
  }

  /**
   * Hydrate the existing stores; never clears local state.
   *
   * Two phases, because the tables are not alike.
   *
   * Everything used to be read in ONE `Promise.all` under one 10s bound. On
   * the live project that meant the slowest table decided the fate of all
   * eleven: a single timeout threw, the catch marked the status degraded,
   * and NOTHING hydrated — memories included, even though memories are
   * small and had already arrived. Conversations and messages are the heavy
   * ones (235 and 1043 rows and growing); the rest are tens of rows.
   *
   * So the small stores hydrate first, under their own bound, and the heavy
   * conversation history continues in the background afterwards. The UI is
   * not kept waiting on chat history, and a slow history can no longer cost
   * the user their memories.
   */
  public async hydrateRuntime(brain: Brain, user?: UserManager): Promise<void> {
    if (!this.isConnected() || this.hydrated || !this.client) return;
    this.hydrated = true;

    await this.hydrateCoreStores(brain, user);
    if (this.status !== "degraded") this.coreHydratedAt = Date.now();

    // Deletions that could not reach the cloud before this device went offline
    // are retried now, once, and not awaited: sign-in must not wait on them.
    void this.flushDeletionOutbox();

    // Deliberately not awaited: conversation history is large and the
    // interface is usable without it. It merges in as it arrives.
    void this.hydrateConversationHistory();
  }

  /**
   * The small stores — memories, projects, agents, questions, settings.
   *
   * Each read is settled independently so one failure cannot discard the
   * others. That is the difference between "chat history was slow" and
   * "LÉLU lost her memory this session".
   */
  private async hydrateCoreStores(brain: Brain, user?: UserManager): Promise<void> {
    const read = async (table: string): Promise<RemoteRow[]> => {
      try {
        return await this.withTimeout(this.read(table), CORE_HYDRATE_TIMEOUT_MS, `Supabase ${table} hydrate`);
      } catch (error) {
        this.status = "degraded";
        console.warn(`[Lélu] Supabase hydrate for ${table} degraded`, error);
        return [];
      }
    };

    // Deletions made elsewhere (another device, an earlier session) arrive as
    // ids before any memory row is merged (M22.7, WP03). Adopting them first is
    // what makes a fresh browser refuse the deleted statement instead of
    // learning it from the mirror for the first time.
    //
    // Read CONCURRENTLY with the stores: awaiting it first would add a whole
    // round trip to sign-in, and the ids are only needed at merge time, which
    // happens after every read has landed.
    const remoteDeletionRead = this.readRemoteDeletions();

    const [
      memoryRows, projectRows, agentRows, questionRows,
      knowledgeRows, improvementRows, uiRows, newsRows, preferenceRows,
    ] = await Promise.all([
      read("memory_items"),
      read("projects"),
      read("agents"),
      read("proactive_questions"),
      read("knowledge_items"),
      read("improvement_items"),
      read("ui_state"),
      read("news_preferences"),
      read("user_preferences"),
    ]);

    const remoteDeletions = await remoteDeletionRead;
    const adopted = DeletionLedger.getInstance().adoptRemote(remoteDeletions);
    if (adopted > 0) {
      console.info(`[Lélu] adopted ${adopted} deletion(s) recorded on the server`);
    }
    const deletedIds = new Set([
      ...remoteDeletions,
      ...DeletionLedger.getInstance().entries().map((entry) => entry.id),
    ]);

    try {
      // The server refuses a tombstoned id; a row that survived an older
      // schema, or arrived in the same read that taught us the tombstone, is
      // dropped here rather than merged (defence in depth, not the only gate).
      const memories = memoryRows
        .filter((row) => !deletedIds.has(String(row.id)))
        .map((row) => this.toMemory(row))
        .filter((item): item is ResponsePattern => Boolean(item));
      await brain.mergeMemories(memories);
      ProjectStore.getInstance().mergeRemote(projectRows.map((row) => this.toProject(row)).filter((item): item is LeluProject => Boolean(item)));
      AgentStore.getInstance().mergeRemote(agentRows.map((row) => this.toAgent(row)).filter((item): item is LeluAgent => Boolean(item)));
      const { default: ProactiveCore } = await import("../proactive/ProactiveCore");
      const proactiveCore = ProactiveCore.getInstance();
      proactiveCore.mergeRemote(questionRows.map((row) => this.toQuestion(row)).filter((item): item is ProactiveQuestion => Boolean(item)));
      KnowledgeLibrary.getInstance().mergeRemote(knowledgeRows.map((row) => this.toKnowledge(row)).filter((item): item is KnowledgeEntry => Boolean(item)));
      ImprovementQueue.getInstance().mergeRemote(improvementRows.map((row) => this.toImprovement(row)).filter((item): item is ImprovementProposal => Boolean(item)));
      const uiRow = uiRows[0];
      if (uiRow?.state && typeof uiRow.state === "object") UIStateStore.getInstance().update(uiRow.state as Partial<UIStateSnapshot>);
      const newsRow = newsRows[0];
      if (Array.isArray(newsRow?.topics)) proactiveCore.mergeNewsPreferences(newsRow.topics);
      const profileRow = preferenceRows.find((row) => row.preference_key === "profile");
      if (user && profileRow?.value && typeof profileRow.value === "object") await user.mergeRemote(profileRow.value as UserProfile);
      this.mergeDevelopmentRecords(preferenceRows);
    } catch (error) {
      this.status = "degraded";
      console.warn("[Lélu] Supabase hydration degraded; local state remains active", error);
    }
  }

  /**
   * Conversations and their messages, merged progressively.
   *
   * Conversations arrive first so the chat list is populated, then messages
   * page in and are merged as each page lands. A partial result is never
   * mistaken for a complete one: `read` throws rather than return short, and
   * `historyHydrated` is only set once both tables are fully collected, so a
   * caller can tell "still loading" from "done".
   */
  private async hydrateConversationHistory(): Promise<void> {
    try {
      const conversationRows = await this.read("conversations");

      // Messages are collected across pages FIRST, then merged once.
      //
      // Merging per page looks appealing but cannot work through
      // MultiChatStore.mergeRemote, which only accepts a conversation whose
      // `updatedAt` is strictly newer than the stored one. A conversation's
      // row does not change between message pages, so the first merge wins
      // and every later page is silently rejected — measured in a real
      // browser: conversations loaded, messages stayed at 0.
      //
      // Forcing it through by inflating `updatedAt` would reorder the user's
      // chat list, which is sorted on exactly that field. Collecting first
      // keeps both the ordering and the message set honest.
      //
      // The read itself is still paged and still incremental: progress is
      // reported per page, and nothing blocks the UI while it runs.
      const messageRows = await this.read("messages", {
        onPage: (_rows, loaded, total) => {
          this.historyProgress = { loaded, total };
        },
      });

      this.mergeConversations(conversationRows, messageRows);
      this.historyHydrated = true;
    } catch (error) {
      // History stays incomplete and says so, rather than the store being
      // left looking authoritative while rows are missing.
      this.status = "degraded";
      this.historyHydrated = false;
      console.warn("[Lélu] Supabase conversation history hydration incomplete", error);
    }
  }

  /**
   * Merge remote conversations without dropping messages that have not
   * arrived yet.
   *
   * MultiChatStore.mergeRemote REPLACES a conversation whole when the remote
   * copy is newer. During a paged hydration the remote copy is newer and its
   * `messages` array is still partial — so a naive merge would overwrite a
   * fully-loaded local conversation with an empty or half-filled one, which
   * is the silent record loss this work exists to end.
   *
   * So a conversation keeps whichever message set is larger: the incoming
   * page-so-far, or what the store already holds. Messages are only ever
   * added by hydration, never removed.
   */
  private mergeConversations(conversationRows: RemoteRow[], messageRows: RemoteRow[]): void {
    const store = MultiChatStore.getInstance();
    const existing = new Map(store.listAll().map((conversation) => [conversation.id, conversation]));
    const incoming = this.toConversations(conversationRows, messageRows).map((conversation) => {
      const local = existing.get(conversation.id);
      if (!local || conversation.messages.length >= local.messages.length) return conversation;
      return { ...conversation, messages: local.messages };
    });
    store.mergeRemote(incoming);
  }

  /** Has the full conversation history finished loading? */
  public isHistoryHydrated(): boolean {
    return this.historyHydrated;
  }

  /** How far the background history load has got, for status surfaces. */
  public getHistoryProgress(): { loaded: number; total: number } {
    return { ...this.historyProgress };
  }

  /** Attach canonical stores and meaningful event streams once after boot. */
  public attachRuntime(): void {
    if (this.attached || !this.isConnected()) return;
    this.attached = true;
    const agents = AgentStore.getInstance();
    const ui = UIStateStore.getInstance();
    const improvements = ImprovementQueue.getInstance();
    const events = AgentEventBus.getInstance();

    // Projects, conversations and the knowledge library are now written by
    // ContinuityEngine with conditional revisions. Their old subscriptions
    // were blind `upsert` calls and are deliberately not attached here.
    this.runtimeUnsubscribers.push(
      agents.subscribe((value) => void this.persistAgents(value)),
      ui.subscribe((value) => void this.persistUiState(value)),
      improvements.subscribe((value) => void this.persistImprovements(value)),
      events.subscribe((event) => void this.persistCognitiveEvent(event)),
      LeluIdentity.getInstance().subscribe(() => this.scheduleDevelopmentSync(DEVELOPMENT_SYNC_KEYS.identity)),
      DailyRecord.getInstance().subscribe(() => this.scheduleDevelopmentSync(DEVELOPMENT_SYNC_KEYS.daily)),
      CuriosityLedger.getInstance().subscribe(() => this.scheduleDevelopmentSync(DEVELOPMENT_SYNC_KEYS.curiosity)),
    );
    for (const key of Object.values(DEVELOPMENT_SYNC_KEYS)) this.scheduleDevelopmentSync(key, 0);

    void this.persistAgents(agents.list());
    // ProactiveCore lives in the AI brain: wire its persistence only when the
    // brain module loads (it is not in the boot/interface static graph).
    void import("../proactive/ProactiveCore")
      .then(({ default: ProactiveCore }) => {
        if (!this.attached) return;
        const proactive = ProactiveCore.getInstance();
        this.runtimeUnsubscribers.push(
          proactive.subscribeQuestions((value) => void this.persistQuestion(value)),
          proactive.subscribeQuestionChanges((value) => void this.persistQuestion(value)),
        );
        void this.persistQuestion(proactive.getActiveQuestion());
      })
      .catch(() => {});
    void this.persistUiState(ui.get());
    void this.persistImprovements(improvements.list());
    if (this.runtimeUser) {
      this.runtimeUnsubscribers.push(this.runtimeUser.subscribe((profile) => void this.persistUserProfile(profile)));
    }
    if (this.runtimeBrain) {
      void this.runtimeBrain.recallAll().then((memories) => this.persistMemories(memories));
    }
  }

  /** Merge another device's development records (identity, journal, curiosity ledger). */
  public mergeDevelopmentRecords(preferenceRows: RemoteRow[]): void {
    const value = (key: string) => {
      const row = preferenceRows.find((item) => item.preference_key === key);
      return row?.value && typeof row.value === "object" ? row.value : null;
    };
    const identity = value(DEVELOPMENT_SYNC_KEYS.identity);
    if (identity) LeluIdentity.getInstance().mergeRemote(identity as LeluIdentityState);
    const daily = value(DEVELOPMENT_SYNC_KEYS.daily);
    if (daily) DailyRecord.getInstance().mergeRemote(daily as DailyStore);
    const ledger = value(DEVELOPMENT_SYNC_KEYS.curiosity);
    if (ledger) CuriosityLedger.getInstance().mergeRemote(ledger as Partial<LedgerSnapshot>);
  }

  private scheduleDevelopmentSync(key: string, delayMs = DEVELOPMENT_SYNC_THROTTLE_MS): void {
    if (this.developmentTimers.get(key)?.active) return;
    this.developmentTimers.set(key, backgroundTimeout(() => void this.persistDevelopmentRecord(key), delayMs));
  }

  public async persistDevelopmentRecord(key: string): Promise<void> {
    if (!this.isConnected() || !this.client) return;
    // Read-merge-write. The row is replaced whole, and another device may
    // have written since this one hydrated — so its copy is merged in first.
    // If it cannot be read, nothing is written: an upload made blind could
    // replace real development with this device's partial view.
    try {
      const { data, error } = await this.withTimeout(
        Promise.resolve(this.client.from("user_preferences").select("preference_key, value").eq("user_id", this.userId).eq("preference_key", key)),
        CORE_HYDRATE_TIMEOUT_MS,
        `Supabase ${key} read-before-write`,
      );
      if (error) throw error;
      this.mergeDevelopmentRecords(Array.isArray(data) ? (data as RemoteRow[]) : []);
    } catch (error) {
      this.status = "degraded";
      console.warn(`[Lélu] Supabase ${key} sync skipped; the remote copy could not be read`, error);
      return;
    }
    const value =
      key === DEVELOPMENT_SYNC_KEYS.identity
        ? LeluIdentity.getInstance().getState()
        : key === DEVELOPMENT_SYNC_KEYS.daily
          ? DailyRecord.getInstance().snapshot()
          : CuriosityLedger.getInstance().snapshot();
    // These records are conclusions drawn from memory, so a deleted statement
    // can survive inside them and be uploaded again on every sync (M22.7,
    // WP05/WP06). Scrubbed at the outbound seam, not rewritten in the store: the
    // local copy stays the user's own record and is filtered on read.
    const scrubbed = DeletionGuard.getInstance().scrubDeep(value);
    await this.write("user_preferences", [{ user_id: this.userId, preference_key: key, value: scrubbed, updated_at: new Date().toISOString() }], "user_preferences");
  }

  /* ------------------------------------------------------------------ *
   * Remote memory deletion (M22.6 introduced it, M22.7 made it durable)
   * ------------------------------------------------------------------ */

  /**
   * Remove one deleted memory's cloud copy AND leave server-side evidence.
   *
   * `memory_items` is a mirror of the local store: hydration merges it back in
   * on another device, so a row left behind keeps the statement alive. M22.6
   * deleted the row, which was not enough — with no tombstone the same id could
   * be uploaded again by any client that had not seen the deletion.
   *
   * `erase_memory` does both in one transaction, scoped to auth.uid() by the
   * database. Returns what the caller needs to be honest about:
   *   ok         the server answered and the tombstone is in place
   *   tombstoned false when only an older schema (no function) was available,
   *              so the row is gone but a stale upload could still return
   *   reason     short upstream code for the outbox and the status surface
   */
  public async forgetMemory(
    id: string,
    fingerprint = "",
  ): Promise<{ ok: boolean; removed: number; tombstoned: boolean; reason: string | null }> {
    if (!this.isConnected() || !this.client) {
      return { ok: false, removed: 0, tombstoned: false, reason: "signed_out" };
    }
    try {
      const { data, error } = await this.withTimeout(
        Promise.resolve(this.client.rpc("erase_memory", { p_id: id, p_fingerprint: fingerprint })),
        CORE_HYDRATE_TIMEOUT_MS,
        "Supabase memory erase",
      );
      if (error) throw error;
      const removed = typeof data === "number" ? data : 0;
      return { ok: true, removed, tombstoned: true, reason: null };
    } catch (error) {
      const reason = this.describeRemoteError(error);
      // The function does not exist yet on this deployment. Deleting the row is
      // still better than leaving it, but the caller must not be told the
      // deletion is protected server-side.
      if (/PGRST202|does not exist|function .*erase_memory/i.test(reason)) {
        const fallback = await this.deleteMemoryRow(id);
        return { ok: fallback.ok, removed: fallback.removed, tombstoned: false, reason: fallback.ok ? "no_tombstone_function" : fallback.reason };
      }
      this.status = "degraded";
      console.warn("[Lélu] Supabase memory erasure failed (contained)", reason);
      return { ok: false, removed: 0, tombstoned: false, reason };
    }
  }

  /** The pre-tombstone path, kept only as the fallback above. */
  private async deleteMemoryRow(id: string): Promise<{ ok: boolean; removed: number; reason: string | null }> {
    if (!this.client) return { ok: false, removed: 0, reason: "signed_out" };
    try {
      const { error } = await this.withTimeout(
        Promise.resolve(this.client.from("memory_items").delete().eq("id", id).eq("user_id", this.userId)),
        CORE_HYDRATE_TIMEOUT_MS,
        "Supabase memory deletion",
      );
      if (error) throw error;
      return { ok: true, removed: 1, reason: null };
    } catch (error) {
      return { ok: false, removed: 0, reason: this.describeRemoteError(error) };
    }
  }

  /** A short, text-free code for an upstream failure (never the statement). */
  private describeRemoteError(error: unknown): string {
    const candidate = error as { code?: string; message?: string; status?: number } | null;
    if (candidate?.code) return String(candidate.code);
    if (candidate?.status) return `http_${candidate.status}`;
    const message = String(candidate?.message ?? error ?? "unknown");
    return message.slice(0, 80);
  }

  /**
   * Retry deletions the cloud has not confirmed.
   *
   * Bounded twice over: at most MAX_REMOTE_ATTEMPTS per id, and one attempt per
   * id per flush, so an offline device cannot spin. Called after sign-in and
   * after hydration — not on a timer.
   */
  public async flushDeletionOutbox(): Promise<{ attempted: number; cleared: number; remaining: number }> {
    const ledger = DeletionLedger.getInstance();
    const queue = ledger.remoteQueue().filter((entry) => entry.attempts < MAX_REMOTE_ATTEMPTS);
    if (!this.isConnected() || queue.length === 0) {
      return { attempted: 0, cleared: 0, remaining: ledger.remoteQueue().length };
    }
    let cleared = 0;
    for (const entry of queue) {
      const result = await this.forgetMemory(entry.id, entry.fingerprint);
      if (result.ok) {
        ledger.dropRemote(entry.id);
        cleared += 1;
      } else {
        ledger.noteRemoteAttempt(entry.id, result.reason);
      }
    }
    if (cleared > 0) console.info(`[Lélu] ${cleared} unconfirmed deletion(s) are now removed from the cloud`);
    return { attempted: queue.length, cleared, remaining: ledger.remoteQueue().length };
  }

  /**
   * Ids the server says were deleted for this user.
   *
   * A missing table is not an error the user should see: it means the tombstone
   * migration is not applied on this deployment yet, which is reported in the
   * integrity status as `tombstones: false` rather than degrading hydration.
   */
  private async readRemoteDeletions(): Promise<string[]> {
    if (!this.isConnected() || !this.client) return [];
    try {
      const rows = await this.withTimeout(
        this.read("memory_tombstones"),
        CORE_HYDRATE_TIMEOUT_MS,
        "Supabase memory_tombstones hydrate",
      );
      this.tombstonesAvailable = true;
      return rows.map((row) => String(row.memory_id ?? "")).filter(Boolean);
    } catch (error) {
      this.tombstonesAvailable = false;
      console.warn("[Lélu] server-side deletions could not be read (contained)", this.describeRemoteError(error));
      return [];
    }
  }

  /** Whether this deployment's schema carries the M22.7 tombstone table. */
  public hasServerTombstones(): boolean {
    return this.tombstonesAvailable;
  }

  /** Cloud side of the memory integrity picture, for the status surface. */
  public memoryCloudStatus(): { connected: boolean; tombstones: boolean; pendingDeletions: number } {
    return {
      connected: this.isConnected(),
      tombstones: this.tombstonesAvailable,
      pendingDeletions: DeletionLedger.getInstance().remoteSummary().pending,
    };
  }

  public async persistMemories(memories: ResponsePattern[]): Promise<void> {
    if (!this.isConnected() || memories.length === 0) return;
    // An upload must never re-create a deleted memory. The database refuses a
    // tombstoned id (M22.7 migration); this keeps the request from carrying it
    // at all, so a batch is not failed by one deleted record.
    const ledger = DeletionLedger.getInstance();
    const allowed = memories.filter((memory) => !ledger.has(memory.id));
    if (allowed.length !== memories.length) {
      console.info(`[Lélu] ${memories.length - allowed.length} deleted memory(ies) withheld from upload`);
    }
    if (allowed.length === 0) return;
    await this.write("memory_items", allowed.map((memory) => ({
      id: memory.id, user_id: this.userId, category: memory.category,
      memory_type: memory.memoryType ?? "user", prompt: memory.prompt.slice(0, 2000),
      response: memory.response.slice(0, 6000), keywords: memory.keywords.slice(0, 40),
      context: memory.context, importance: memory.importance, confidence: memory.confidence,
      successful_uses: memory.successfulUses, failed_uses: memory.failedUses,
      created_at: new Date(memory.createdAt).toISOString(), updated_at: new Date(memory.updatedAt).toISOString(),
    })), "memory_items");
  }

  public async persistUserProfile(profile: UserProfile): Promise<void> {
    if (!this.isConnected()) return;
    await this.write("user_preferences", [{ user_id: this.userId, preference_key: "profile", value: profile, updated_at: new Date(profile.updatedAt).toISOString() }], "user_preferences");
  }

  public async persistNewsPreferences(topics: string[]): Promise<void> {
    if (!this.isConnected()) return;
    await this.write("news_preferences", [{ user_id: this.userId, topics: topics.slice(-40), metadata: {}, updated_at: new Date().toISOString() }], "news_preferences");
  }

  public async persistKnowledge(entries: KnowledgeEntry[]): Promise<void> {
    if (!this.isConnected() || entries.length === 0) return;
    const guard = DeletionGuard.getInstance();
    await this.write("knowledge_items", entries.map((entry) => ({
      id: entry.id, user_id: this.userId, title: guard.scrubDeep(entry.title), domain: entry.domain,
      detail: guard.scrubDeep(entry.detail.slice(0, 4000)), source: entry.source ?? null,
      metadata: { status: entry.status }, updated_at: new Date(entry.updatedAt).toISOString(),
      created_at: new Date(entry.updatedAt).toISOString(),
    })), "knowledge_items");
  }

  public async persistApiHealth(records: Array<Record<string, unknown>>): Promise<void> {
    if (!this.isConnected() || records.length === 0) return;
    await this.write("api_health", records.map((record) => ({
      provider: String(record.provider ?? record.name ?? "unknown"), user_id: this.userId,
      status: String((record.health as Record<string, unknown> | undefined)?.status ?? record.status ?? "unknown"), latency_ms: typeof (record.health as Record<string, unknown> | undefined)?.latency === "number" ? (record.health as Record<string, unknown>).latency as number : typeof record.latency === "number" ? record.latency : null,
      details: record, checked_at: new Date().toISOString(),
    })), "api_health");
  }

  private async persistAgents(agents: LeluAgent[]): Promise<void> {
    if (!this.isConnected()) return;
    await this.write("agents", agents.map((agent) => ({
      id: agent.id, user_id: this.userId, name: agent.name, role: agent.role, status: agent.status,
      enabled: agent.enabled, project_id: agent.projectId, state: agent,
      updated_at: new Date(agent.updatedAt).toISOString(),
    })), "agents");
  }

  private async persistQuestion(question: ProactiveQuestion | null): Promise<void> {
    if (!question || !this.isConnected()) return;
    await this.write("proactive_questions", [{
      id: question.id, user_id: this.userId, question: question.question, question_key: question.key,
      category: question.category, reason: question.reason, priority: question.priority,
      related_project_id: question.relatedProjectId ?? null, related_task: question.relatedTask ?? null,
      blocks_execution: question.blocksExecution, remember_answer: question.rememberAnswer, status: question.status,
      user_response: question.userResponse ?? null, asked_at: new Date(question.askedAt).toISOString(),
      // The lifecycle is what makes a dismissal survive a sync. Without it
      // a reconnect would hydrate a question whose coarse status still read
      // "pending" and surface it again — the resurfacing bug, restored by
      // the database.
      lifecycle: question.lifecycle ?? {},
      resolved_at: question.resolvedAt ? new Date(question.resolvedAt).toISOString() : null,
      created_at: new Date(question.createdAt).toISOString(), updated_at: new Date(question.updatedAt).toISOString(),
    }], "proactive_questions");
  }

  private async persistUiState(state: UIStateSnapshot): Promise<void> {
    if (!this.isConnected()) return;
    await this.write("ui_state", [{ user_id: this.userId, state, updated_at: new Date().toISOString() }], "ui_state");
  }

  private async persistImprovements(proposals: ImprovementProposal[]): Promise<void> {
    if (!this.isConnected() || proposals.length === 0) return;
    // Self-improvement proposals are conclusions drawn from worked material,
    // so a deleted statement can be embedded in one (WP06: background agent
    // outputs). Scrubbed at the outbound seam like the other derived stores.
    const guard = DeletionGuard.getInstance();
    await this.write("improvement_items", proposals.map((proposal) => ({
      id: proposal.id, user_id: this.userId,
      state: guard.scrubDeep(proposal), updated_at: new Date(proposal.updated).toISOString(),
    })), "improvement_items");
  }

  private async persistCognitiveEvent(event: AgentEvent): Promise<void> {
    if (!this.isConnected()) return;
    // Event payloads carry task text, which can quote a deleted memory. The
    // stream is operational (bounded at 500 rows per user, trimmed by trigger),
    // so the content is removed at the seam rather than the event being dropped.
    await this.append("cognitive_events", [{
      user_id: this.userId,
      event_type: event.type,
      task_id: event.taskId,
      payload: DeletionGuard.getInstance().scrubDeep(event),
      created_at: new Date().toISOString(),
    }], "cognitive_events");
  }

  public async reconnect(brain?: Brain, user?: UserManager): Promise<SupabasePersistenceStatus> {
    this.detachRuntime();
    this.authSubscription?.unsubscribe();
    this.authSubscription = null;
    this.status = "disabled";
    this.client = null;
    this.userId = null;
    this.authSession = null;
    this.emitAuthState();
    return this.initialize(brain, user);
  }

  /**
   * Read a whole table, in pages, without ever silently losing rows.
   *
   * `select("*")` with no range is capped by PostgREST's `db-max-rows`
   * (1000 on Supabase by default). With 1043 messages in the live project
   * that returned 1000 rows and NO error — 43 messages vanished, and
   * hydration reported success. A truncated read is indistinguishable from
   * a complete one unless you ask how many rows there really are, so this
   * asks: the first page requests an exact count, and paging continues
   * until that many rows have been collected.
   *
   * Pages are also small enough to stay inside the 8s `statement_timeout`
   * that Supabase sets on the `authenticated` role, which a single
   * unbounded scan of a large table can exceed.
   *
   * `onPage` makes the read incremental: a caller can merge each page as it
   * lands instead of waiting for the whole table.
   */
  private async read(
    table: string,
    options: {
      onPage?: (rows: RemoteRow[], loaded: number, total: number) => void;
      /** Override the table's declared sort key. Rarely needed. */
      orderBy?: string;
    } = {},
  ): Promise<RemoteRow[]> {
    if (!this.client) return [];

    const collected: RemoteRow[] = [];
    let total = 0;
    let pagesRead = 0;

    for (let page = 0; page < MAX_HYDRATE_PAGES; page += 1) {
      pagesRead = page + 1;
      const from = page * HYDRATE_PAGE_SIZE;
      const to = from + HYDRATE_PAGE_SIZE - 1;
      // The exact count is requested on every page rather than only the
      // first: rows can be inserted while a long hydration is running, and
      // a stale total would stop paging early.
      // ORDER BY is not optional here. Postgres guarantees no row order
      // without one, so two unordered range requests may return overlapping
      // or disjoint slices — pages would silently duplicate some rows and
      // skip others, which looks exactly like the truncation this paging
      // replaced. Every hydrated table is ordered by a stable unique key.
      const { data, error, count } = await this.client
        .from(table)
        .select("*", { count: "exact" })
        .order(options.orderBy ?? pageKeyFor(table), { ascending: true })
        .range(from, to);
      if (error) throw error;

      const rows = Array.isArray(data) ? (data as RemoteRow[]) : [];
      if (typeof count === "number") total = count;
      collected.push(...rows);
      options.onPage?.(rows, collected.length, total || collected.length);

      // A short page means the server had nothing more to give.
      if (rows.length < HYDRATE_PAGE_SIZE) break;
      if (total > 0 && collected.length >= total) break;
    }

    // Reaching the page ceiling with rows still outstanding is a real
    // shortfall. Returning quietly here is the exact failure this method
    // exists to prevent, so it is raised instead.
    if (total > 0 && collected.length < total) {
      throw new Error(
        `Hydration incomplete for ${table}: ${collected.length} of ${total} rows after ${pagesRead} page(s).`,
      );
    }
    return collected;
  }

  private async readOne(table: string): Promise<RemoteRow | null> {
    const rows = await this.read(table);
    return rows[0] ?? null;
  }

  // Append-only tables (event logs) carry a server-generated id and no
  // (id,user_id) unique index, so they must be inserted, never upserted.
  private async append(table: string, rows: RemoteRow[], label: string): Promise<boolean> {
    if (!this.client || !this.userId || rows.length === 0) return false;
    const { error } = await this.client.from(table).insert(rows);
    if (error) {
      this.status = "degraded";
      console.warn(`[Lélu] Supabase ${label} sync degraded`, error.message);
      return false;
    }
    return true;
  }

  private async write(table: string, rows: RemoteRow[], label: string): Promise<void> {
    if (!this.client || !this.userId || rows.length === 0) return;
    const { error } = await this.client.from(table).upsert(rows, { onConflict: this.conflictKey(table) });
    if (error) {
      this.status = "degraded";
      console.warn(`[Lélu] Supabase ${label} sync degraded`, error.message);
    }
  }

  // Upsert conflict targets must name an actual unique index on the table or
  // Postgres rejects the statement outright (42P10 / 42703). Verified against
  // the live schema: ui_state(user_id), news_preferences(user_id),
  // api_health(user_id,provider), user_preferences(user_id,preference_key),
  // proactive_questions(user_id,question_key); everything else is (id,user_id).
  private conflictKey(table: string): string {
    if (table === "api_health") return "user_id,provider";
    if (table === "ui_state" || table === "news_preferences") return "user_id";
    if (table === "user_preferences") return "user_id,preference_key";
    if (table === "proactive_questions") return "user_id,question_key";
    return "id,user_id";
  }

  private toMemory(row: RemoteRow): ResponsePattern | null {
    if (!row.id || !row.response) return null;
    return {
      id: String(row.id), category: row.category ?? "general", prompt: row.prompt ?? "",
      response: row.response, intent: "general", keywords: Array.isArray(row.keywords) ? row.keywords : [],
      context: row.context ?? {}, memoryType: normalizeMemoryType(row.memory_type, row.category), importance: Number(row.importance ?? 0.5),
      confidence: Number(row.confidence ?? 0.5), successfulUses: Number(row.successful_uses ?? 0),
      failedUses: Number(row.failed_uses ?? 0), createdAt: Date.parse(row.created_at) || Date.now(), updatedAt: Date.parse(row.updated_at) || Date.now(),
    };
  }

  private toProject(row: RemoteRow): LeluProject | null {
    if (!row.id || !row.name) return null;
    const metadata = row.metadata && typeof row.metadata === "object" ? row.metadata : {};
    return {
      id: String(row.id), name: row.name, description: row.description ?? "", status: row.status ?? "active",
      agentIds: Array.isArray(row.agent_ids) ? row.agent_ids : [], items: Array.isArray(row.items) ? row.items : [],
      queries: Array.isArray(row.queries) ? row.queries : [], schedule: row.schedule ?? undefined,
      originalRequest: typeof metadata.originalRequest === "string" ? metadata.originalRequest : undefined,
      objective: typeof metadata.objective === "string" ? metadata.objective : undefined,
      context: typeof metadata.context === "string" ? metadata.context : undefined,
      actionableTasks: Array.isArray(metadata.actionableTasks) ? metadata.actionableTasks : undefined,
      priority: typeof metadata.priority === "string" ? metadata.priority : undefined,
      location: typeof metadata.location === "string" ? metadata.location : undefined,
      executionPlan: Array.isArray(metadata.executionPlan) ? metadata.executionPlan : undefined,
      createdAt: Date.parse(row.created_at) || Date.now(), updatedAt: Date.parse(row.updated_at) || Date.now(),
    };
  }

  private toAgent(row: RemoteRow): LeluAgent | null {
    const state = row.state && typeof row.state === "object" ? row.state as LeluAgent : null;
    if (!row.id || !state?.name) return null;
    return { ...state, id: String(row.id), status: row.status ?? state.status, enabled: row.enabled ?? state.enabled, projectId: row.project_id ?? state.projectId, updatedAt: Date.parse(row.updated_at) || state.updatedAt };
  }

  private toQuestion(row: RemoteRow): ProactiveQuestion | null {
    if (!row.id || !row.question) return null;
    // Validated, not cast: this comes from a jsonb column and from other
    // devices, so a malformed value must read as "none recorded".
    const lifecycle = parseLifecycle(row.lifecycle);
    return { id: String(row.id), key: row.question_key, question: row.question, category: row.category, reason: row.reason ?? "", priority: row.priority, relatedProjectId: row.related_project_id ?? undefined, relatedTask: row.related_task ?? undefined, blocksExecution: Boolean(row.blocks_execution), rememberAnswer: row.remember_answer !== false, askedAt: Date.parse(row.asked_at) || Date.now(), userResponse: row.user_response ?? undefined, resolvedAt: row.resolved_at ? Date.parse(row.resolved_at) : undefined, status: row.status, createdAt: Date.parse(row.created_at) || Date.now(), updatedAt: Date.parse(row.updated_at) || Date.now(),
      // An empty jsonb is a row written before the lifecycle existed.
      // Leaving it undefined lets ProactiveCore derive one from `status`,
      // rather than inventing a "never shown" history for a question the
      // user already closed.
      ...(lifecycle ? { lifecycle } : {}) };
  }

  private toConversations(rows: RemoteRow[], messageRows: RemoteRow[]): ChatConversation[] {
    const messagesByConversation = new Map<string, ChatMessage[]>();
    for (const row of messageRows) {
      const list = messagesByConversation.get(String(row.conversation_id)) ?? [];
      list.push({ id: String(row.id), role: row.role, text: row.text ?? "", timestamp: Date.parse(row.created_at) || Date.now(), source: row.provider ? "ai" : "local", provider: row.provider ?? undefined, confidence: row.confidence ?? undefined, reasoning: row.metadata?.reasoning, plan: row.metadata?.plan });
      messagesByConversation.set(String(row.conversation_id), list);
    }
    return rows.filter((row) => row.id).map((row) => {
      const metadata = row.metadata ?? {};
      return { id: String(row.id), title: row.title ?? "New chat", messages: messagesByConversation.get(String(row.id)) ?? [], createdAt: Date.parse(row.created_at) || Date.now(), updatedAt: Date.parse(row.updated_at) || Date.now(), pinned: Boolean(metadata.pinned), archived: Boolean(metadata.archived), linkedIds: Array.isArray(metadata.linkedIds) ? metadata.linkedIds : [], projectId: row.project_id ?? null, tags: Array.isArray(metadata.tags) ? metadata.tags : [], topic: metadata.topic ?? "", unread: Number(metadata.unread ?? 0), processing: Boolean(metadata.processing) };
    });
  }

  private toKnowledge(row: RemoteRow): KnowledgeEntry | null {
    if (!row.id || !row.title) return null;
    return { id: String(row.id), title: row.title, domain: row.domain, detail: row.detail ?? "", status: row.metadata?.status ?? "learned", source: row.source ?? undefined, updatedAt: Date.parse(row.updated_at) || Date.now() };
  }

  private toImprovement(row: RemoteRow): ImprovementProposal | null {
    if (!row.id || !row.state || typeof row.state !== "object") return null;
    return { ...row.state, id: String(row.id), updated: Number(row.state.updated ?? Date.parse(row.updated_at) ?? Date.now()) } as ImprovementProposal;
  }

  private startRealtime(): void {
    if (!this.client || !this.userId || this.realtimeChannel) return;
    // Projects are reconciled by ContinuityEngine, which compares the
    // last synchronized revision before applying anything. Keeping the old
    // realtime snapshot merge here would reintroduce an unconditional
    // newer-timestamp overwrite beside the conditional path.
    const tables = ["agents", "proactive_questions", "ui_state"];
    let channel = this.client.channel("lelu-runtime-state");
    for (const table of tables) {
      channel = channel.on("postgres_changes", { event: "*", schema: "public", table, filter: `user_id=eq.${this.userId}` }, (payload) => {
        void this.applyRealtimeTable(table);
        AgentEventBus.getInstance().emit({ type: "cognitive_sync", taskId: `realtime-${Date.now()}`, source: `supabase.${table}`, detail: payload.eventType });
      });
    }
    this.realtimeChannel = channel;
    void channel.subscribe((channelStatus) => {
      if (channelStatus === "CHANNEL_ERROR" || channelStatus === "TIMED_OUT") this.status = "degraded";
    });
  }

  /** Pull the changed table once and merge it through the canonical store. */
  private async applyRealtimeTable(table: string): Promise<void> {
    if (!this.isConnected() || this.realtimeRefreshInFlight.has(table)) return;
    this.realtimeRefreshInFlight.add(table);
    try {
      if (table === "projects") {
        const rows = await this.read("projects");
        ProjectStore.getInstance().mergeRemote(rows.map((row) => this.toProject(row)).filter((item): item is LeluProject => Boolean(item)));
      } else if (table === "agents") {
        const rows = await this.read("agents");
        AgentStore.getInstance().mergeRemote(rows.map((row) => this.toAgent(row)).filter((item): item is LeluAgent => Boolean(item)));
      } else if (table === "proactive_questions") {
        const rows = await this.read("proactive_questions");
        const { default: ProactiveCore } = await import("../proactive/ProactiveCore");
        ProactiveCore.getInstance().mergeRemote(rows.map((row) => this.toQuestion(row)).filter((item): item is ProactiveQuestion => Boolean(item)));
      } else if (table === "ui_state") {
        const row = await this.readOne("ui_state");
        if (row?.state && typeof row.state === "object") UIStateStore.getInstance().update(row.state as Partial<UIStateSnapshot>);
      }
    } catch (error) {
      this.status = "degraded";
      console.warn(`[Lélu] Supabase realtime refresh for ${table} degraded`, error);
    } finally {
      this.realtimeRefreshInFlight.delete(table);
    }
  }

  public async persistEngineeringEvent(
    eventType: string,
    taskId: string,
    payload: Record<string, unknown>,
  ): Promise<boolean> {
    if (!this.isConnected() || !this.userId) return false;
    try {
      return await this.append("cognitive_events", [{
        user_id: this.userId,
        event_type: `engineering.${eventType}`,
        task_id: taskId,
        payload,
      }], "engineering event");
    } catch (error) {
      console.warn(
        "[Lélu] Supabase engineering event failed (contained)",
        error instanceof Error ? error.message : String(error),
      );
      return false;
    }
  }

}
