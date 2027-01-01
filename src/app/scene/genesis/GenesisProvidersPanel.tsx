/**
 * API Status — the panel Settings → "API Status" opens.
 *
 * Settings listed "providers" but no renderer was ever registered for it, so
 * the tap did nothing and no request was made. This panel makes the two real
 * server calls: GET /api/env-check (which provider keys the server holds,
 * names only) and GET /api/provider-health (live probe of each provider), and
 * says plainly when a key is missing or the server did not answer.
 */
import { useCallback, useEffect, useState } from "react";
import GenesisWindowFrame from "./GenesisWindowFrame";

interface CredReport {
  state?: "configured" | "missing" | "invalid";
  source?: string;
  canonical?: string;
  count?: number;
  policyGated?: boolean;
}
interface EnvCheck { runtime?: string; providers?: Record<string, CredReport> }
type Probe = { ok?: boolean; status?: number | string; error?: string; response?: string };
type Health = Record<string, Probe | undefined>;
type Load<T> = { state: "loading" } | { state: "ok"; data: T } | { state: "fail"; why: string };

async function getJson<T>(url: string, timeoutMs: number): Promise<Load<T>> {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
    const text = await res.text();
    if (!res.ok) return { state: "fail", why: `${url} answered HTTP ${res.status}.` };
    try {
      return { state: "ok", data: JSON.parse(text) as T };
    } catch {
      return { state: "fail", why: `${url} did not return JSON — this server has no API route for it (it answered a web page instead).` };
    }
  } catch (error) {
    return { state: "fail", why: `${url} could not be reached: ${error instanceof Error ? error.message : String(error)}.` };
  }
}

export default function GenesisProvidersPanel({ onClose }: { onClose: () => void }) {
  const [env, setEnv] = useState<Load<EnvCheck>>({ state: "loading" });
  const [health, setHealth] = useState<Load<Health>>({ state: "loading" });

  const run = useCallback(() => {
    setEnv({ state: "loading" });
    setHealth({ state: "loading" });
    void getJson<EnvCheck>("/api/env-check", 10000).then(setEnv);
    void getJson<Health>("/api/provider-health", 30000).then(setHealth);
  }, []);
  useEffect(run, [run]);

  const providers = env.state === "ok" ? Object.entries(env.data.providers ?? {}) : [];
  const missing = providers.filter(([, r]) => r.state !== "configured" && !r.policyGated);
  const probe = (id: string): Probe | undefined => (health.state === "ok" ? health.data[id] : undefined);

  return (
    <GenesisWindowFrame
      title="API status"
      onClose={onClose}
      width="min(92vw, 520px)"
      extraActions={<button type="button" onClick={run} style={{ minHeight: 32, padding: "0 12px", borderRadius: 999 }}>Recheck</button>}
    >
      <div data-lelu-api-status style={{ display: "grid", gap: 8, fontSize: 12 }}>
        {env.state === "fail" ? <p style={{ color: "#fca5a5", margin: 0 }}>{env.why}</p> : null}
        {env.state === "ok" && missing.length > 0 ? (
          <p style={{ color: "#fcd34d", margin: 0 }}>
            No key on this server for: {missing.map(([id]) => id).join(", ")}. Set them on the cloud run (e.g.{" "}
            {missing.map(([, r]) => r.canonical).filter(Boolean).slice(0, 3).join(", ")}); until then those providers cannot answer.
          </p>
        ) : null}
        {env.state === "ok" && providers.length > 0 && missing.length === 0 ? (
          <p style={{ color: "#86efac", margin: 0 }}>Every provider has a key on this server ({env.data.runtime ?? "unknown runtime"}).</p>
        ) : null}
        {env.state === "loading" ? <p style={{ margin: 0, opacity: 0.7 }}>Asking the server…</p> : null}
        {providers.map(([id, r]) => {
          const p = probe(id);
          const keyText = r.state === "configured" ? `key from ${r.source ?? "env"}` : r.state === "invalid" ? "key present but invalid" : `no key — set ${r.canonical ?? "its API key"}`;
          const live = health.state === "loading" ? "checking…" : health.state === "fail" ? "not probed" : p ? (p.ok ? "live ✓" : `failing (${p.status ?? "?"})`) : r.policyGated ? "policy-gated" : "not probed";
          return (
            <div key={id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 10px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)" }}>
              <strong style={{ textTransform: "capitalize" }}>{id}</strong>
              <span style={{ textAlign: "right", opacity: 0.85 }}>{keyText} · {live}</span>
            </div>
          );
        })}
        {health.state === "fail" ? <p style={{ color: "#fca5a5", margin: 0 }}>{health.why}</p> : null}
      </div>
    </GenesisWindowFrame>
  );
}
