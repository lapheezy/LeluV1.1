import { useCallback, useEffect, useState } from "react";
import SocietyClient, { type SocietyClientState } from "../../../../core/society/SocietyClient";

/** The running society, for as long as the component is on screen. */
export function useSociety(): SocietyClientState {
  const [state, setState] = useState(() => SocietyClient.getInstance().getState());
  useEffect(() => SocietyClient.getInstance().subscribe(setState), []);
  return state;
}

/** One record in full, read again whenever `stamp` changes. */
export function useSocietyDetail<T>(kind: Parameters<SocietyClient["detail"]>[0], id: string | null, stamp?: unknown): { data: T | null; error: string } {
  const [result, setResult] = useState<{ id: string | null; data: T | null; error: string }>({ id: null, data: null, error: "" });
  const load = useCallback(async () => {
    if (!id) return;
    try {
      setResult({ id, data: await SocietyClient.getInstance().detail<T>(kind, id), error: "" });
    } catch (error) {
      setResult((r) => ({ id, data: r.id === id ? r.data : null, error: error instanceof Error ? error.message : "It could not be read." }));
    }
  }, [kind, id]);
  useEffect(() => void load(), [load, stamp]);
  return result.id === id ? result : { data: null, error: "" };
}

export function ago(at: number | null | undefined, now = Date.now()): string {
  if (!at) return "never";
  const s = Math.round((now - at) / 1000);
  const f = (n: number, unit: string) => (s < 0 ? `in ${n} ${unit}` : `${n} ${unit} ago`);
  const a = Math.abs(s);
  if (a < 5) return "now";
  return a < 60 ? f(a, "s") : a < 3600 ? f(Math.round(a / 60), "min") : a < 86_400 ? f(Math.round(a / 3600), "h") : f(Math.round(a / 86_400), "d");
}

export const ACTIVITY_COLOUR: Record<string, string> = {
  Active: "#7dd3fc",
  Thinking: "#c4b5fd",
  Observing: "#67e8f9",
  Planning: "#a5b4fc",
  Executing: "#34d399",
  Verifying: "#a3e635",
  Communicating: "#f0abfc",
  Waiting: "#fcd34d",
  Idle: "#64748b",
  Recovering: "#fb923c",
  Blocked: "#f87171",
  Failed: "#ef4444",
  Suspended: "#94a3b8",
};
