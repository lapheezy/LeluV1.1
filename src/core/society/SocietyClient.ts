/**
 * LÉLU SOCIETY — THE BROWSER'S WINDOW ONTO IT
 *
 * The society runs in the server. This store asks for its state while
 * somebody is looking, and tells it about agents this device made, so a
 * new agent is taken in without anything being pressed. Closing the page
 * stops the asking and nothing else.
 *
 * When the server cannot be reached the last state is kept and marked
 * with its age. It is never replaced by something invented.
 */

import AgentStore from "../agents/AgentStore";
import { sessionAuthHeader } from "../persistence/sessionAuth";
import type { SocietyView } from "./view";

export interface SocietyClientState {
  view: SocietyView | null;
  status: "connecting" | "live" | "off" | "unreachable";
  reason: string;
  /** When `view` was received. */
  at: number;
  /** Whether this device's own agents reached the server. */
  roster: "unsent" | "sent" | "sign-in-needed" | "failed";
}

const EVERY_MS = 4000;

export default class SocietyClient {
  private static instance: SocietyClient | null = null;
  private state: SocietyClientState = { view: null, status: "connecting", reason: "", at: 0, roster: "unsent" };
  private listeners = new Set<(s: SocietyClientState) => void>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private asking = false;
  private sentRoster = "";
  private offStore: (() => void) | null = null;

  static getInstance(): SocietyClient {
    return (SocietyClient.instance ??= new SocietyClient());
  }

  getState(): SocietyClientState {
    return this.state;
  }

  subscribe(listener: (s: SocietyClientState) => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1) this.start();
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0) this.stop();
    };
  }

  private set(patch: Partial<SocietyClientState>): void {
    this.state = { ...this.state, ...patch };
    for (const l of this.listeners) l(this.state);
  }

  private start(): void {
    if (typeof window === "undefined") return;
    document.addEventListener("visibilitychange", this.onVisible);
    this.offStore = AgentStore.getInstance().subscribe(() => void this.sendRoster());
    void this.refresh();
  }

  private stop(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.offStore?.();
    this.offStore = null;
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", this.onVisible);
  }

  private onVisible = (): void => {
    if (!document.hidden) void this.refresh();
  };

  async refresh(): Promise<void> {
    if (this.asking) return;
    this.asking = true;
    if (this.timer) clearTimeout(this.timer);
    try {
      const response = await fetch("/api/society/state", { headers: { accept: "application/json" }, signal: AbortSignal.timeout(10_000) });
      const body = (await response.json()) as SocietyView | { available: false; reason: string };
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (body.available) {
        this.set({ view: body, status: "live", reason: "", at: Date.now() });
        void this.sendRoster();
      } else this.set({ view: null, status: "off", reason: body.reason });
    } catch (error) {
      this.set({ status: "unreachable", reason: error instanceof Error ? error.message : "The server did not answer." });
    } finally {
      this.asking = false;
      if (this.listeners.size && !document.hidden) this.timer = setTimeout(() => void this.refresh(), this.state.status === "live" ? EVERY_MS : EVERY_MS * 4);
    }
  }

  /** Agents made on this device join the society. Sent only when the list changed. */
  private async sendRoster(): Promise<void> {
    if (this.state.status !== "live") return;
    const agents = AgentStore.getInstance().list();
    const print = agents.map((a) => `${a.id}:${a.updatedAt}`).join("|");
    if (!agents.length || print === this.sentRoster) return;
    this.sentRoster = print;
    try {
      // Only who they are. Their conversations and tasks stay on the device.
      const body = JSON.stringify({ agents: agents.map(({ tasks: _tasks, executions: _executions, ...agent }) => agent) });
      const response = await fetch("/api/society/agents", { method: "POST", headers: { "content-type": "application/json", ...sessionAuthHeader() }, body, signal: AbortSignal.timeout(15_000) });
      this.set({ roster: response.ok ? "sent" : [401, 403, 503].includes(response.status) ? "sign-in-needed" : "failed" });
    } catch {
      this.sentRoster = "";
      this.set({ roster: "failed" });
    }
  }

  /** One record in full: agent, relationship, work, region or patch. */
  async detail<T>(kind: "agent" | "relationship" | "work" | "region" | "patch" | "challenge", id: string): Promise<T> {
    const response = await fetch(`/api/society/${kind}/${encodeURIComponent(id)}`, { headers: sessionAuthHeader(), signal: AbortSignal.timeout(10_000) });
    const body = (await response.json()) as T & { error?: string; message?: string };
    if (!response.ok) throw new Error(body.error ?? body.message ?? `The server answered ${response.status}.`);
    return body;
  }

  async events<T>(limit = 120): Promise<T> {
    const response = await fetch(`/api/society/events?limit=${limit}`, { signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw new Error(`The server answered ${response.status}.`);
    return (await response.json()) as T;
  }

  /** The owner's controls. The server decides whether this person may. */
  async control(action: { kind: string; agent?: string; id?: string; region?: string; reason?: string }): Promise<{ ok: boolean; reason: string }> {
    try {
      const response = await fetch("/api/society/control", { method: "POST", headers: { "content-type": "application/json", ...sessionAuthHeader() }, body: JSON.stringify(action), signal: AbortSignal.timeout(10_000) });
      const body = (await response.json()) as { ok?: boolean; reason?: string; error?: string; message?: string };
      void this.refresh();
      return { ok: response.ok && !!body.ok, reason: body.reason ?? body.error ?? body.message ?? `The server answered ${response.status}.` };
    } catch (error) {
      return { ok: false, reason: error instanceof Error ? error.message : "The server did not answer." };
    }
  }
}
