/**
 * ==========================================================
 * LÉLU — SIGN-IN GATE
 *
 * The first thing a session asks, and only once.
 *
 * Cloud identity was reachable only by opening Settings and finding the
 * Supabase block, so most sessions simply ran signed out — and a signed-out
 * session silently keeps everything on one device. The Profile panel made it
 * worse by offering only "Sign out" while showing an empty identity, which
 * reads as "signed in, broken" rather than "not signed in".
 *
 * Email + password, through the existing client's signInWithPassword
 * (restored, Mission 3.7.3: a passwordless code/link flow had replaced it).
 * Normally the server's sign-in page has already signed the app in; this card
 * only appears if the app's session is missing.
 *
 * It uses the existing SupabasePersistence client. No second client, no
 * second auth path.
 * ==========================================================
 */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import SupabasePersistence, {
  type SupabaseAuthState,
} from "../../../core/persistence/SupabasePersistence";
import { authCallbackError } from "../../../core/persistence/emailAuth";
import { layer } from "../../../core/ui/Layers";
import { useWorkspace } from "./useWorkspace";

const persistence = SupabasePersistence.getInstance();

export default function LeluSignInGate() {
  const workspace = useWorkspace();
  const [authState, setAuthState] = useState<SupabaseAuthState>(() =>
    persistence.getAuthState(),
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /**
   * The card is optional, so it must be closable.
   *
   * It is positioned over the bottom of the workspace, which is where every
   * chat composer lives: measured in H1.22 with `elementFromPoint`, the point
   * in the middle of the chat's own composer resolved to this card, so the
   * draft could not be read or reached. A question that cannot be answered
   * without blocking the product has to be answerable by closing it.
   */
  const [dismissed, setDismissed] = useState(false);
  /**
   * H1.37: on a phone the card covered the workspace.
   *
   * Measured at 390 × 844 with the development panel open: the card sat over
   * the project list and over the new design surface, which is the same
   * defect H1.22 measured for the chat composer. The question is optional, so
   * on a narrow viewport it becomes a 40 px pill and expands only when the
   * person asks to sign in. Nothing about the offer changes.
   */
  const [narrow, setNarrow] = useState(false);
  const [opened, setOpened] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const query = window.matchMedia("(max-width: 720px)");
    const apply = () => setNarrow(query.matches);
    apply();
    query.addEventListener?.("change", apply);
    return () => query.removeEventListener?.("change", apply);
  }, []);

  useEffect(() => persistence.subscribeAuth(setAuthState), []);

  /**
   * Make persistence work out its own state before the gate judges it.
   *
   * Nothing initialized Supabase until the first chat turn, so at the moment
   * this gate renders the status was still its initial "disabled" — and the
   * gate reported "cloud sign-in unavailable" on a perfectly well configured
   * deployment. Asking first is the difference between "not configured" and
   * "not asked yet".
   *
   * `initialize()` is idempotent and returns early once connected, so this is
   * safe under StrictMode's double mount.
   */
  const [probed, setProbed] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void persistence
      .initialize()
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setProbed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // A cancelled or expired magic link comes back as an error in the URL
    // fragment. Read only that error; never retain or display the fragment.
    const message = authCallbackError(window.location.hash);
    if (message) {
      setError(message);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }, []);

  /** Email + password, through the existing client's signInWithPassword. */
  const submit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      try {
        const result = await persistence.signInWithEmail(email, password);
        if (result.error) setError(result.error);
        else setPassword("");
      } finally {
        setBusy(false);
      }
    },
    [email, password],
  );

  // Already signed in, answered, closed by the person, or still working it
  // out — say nothing.
  if (authState.session || dismissed) return null;
  // LÉLU has no sign-in: never show a SIGN IN bar or card.
  return null;
  // Say nothing until persistence has actually answered. Showing the
  // unconfigured message while still connecting is how a working deployment
  // got told it had none.
  if (!probed || authState.status === "connecting") return null;

  /**
   * Supabase cannot be reached: there is no account to sign in to, so there is
   * no choice to make — and a choice that cannot be answered must not be a
   * full-screen dialog.
   *
   * This used to render a "Continue" dialog here. It was the only thing a fresh
   * guest could press, and its backdrop (`position: fixed`, `inset: 0`,
   * `z-index: 600`, `pointer-events: auto`) sat between the person and the
   * workspace: measured in docs/acceptance/autonomy-closure, every press on a
   * surface landed on that backdrop instead of the surface. Saying nothing is
   * the same answer the gate gives when someone is already signed in.
   *
   * Nothing is persisted on this path, on purpose: when the deployment later
   * gains SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY, the gate must appear
   * again, because then there really is something to sign in to.
   */
  if (authState.status === "disabled") return null;

  /*
   * Narrow viewport, not yet opened: a pill in the corner, out of the way of
   * the workspace, the composer and every panel that scrolls.
   */
  if (!opened) {
    return (
      <div
        data-lelu-signin-gate
        data-lelu-signin-compact
        role="region"
        aria-label="Sign in to LÉLU"
        style={{
          position: "fixed",
          right: 12,
          bottom: "calc(env(safe-area-inset-bottom, 0px) + 12px)",
          zIndex: layer("modal"),
          display: "flex",
          alignItems: "center",
          gap: 4,
          padding: 4,
          borderRadius: 999,
          border: "1px solid rgba(103, 232, 249, 0.22)",
          background: "rgba(8, 16, 38, 0.9)",
        }}
      >
        <button
          type="button"
          data-lelu-signin-open
          onClick={() => setOpened(true)}
          style={{
            border: 0,
            background: "transparent",
            color: "rgba(226, 232, 240, 0.92)",
            fontFamily: "inherit",
            fontSize: 11,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            padding: "6px 10px",
            cursor: "pointer",
          }}
        >
          Sign in
        </button>
        <button
          type="button"
          data-lelu-signin-dismiss
          onClick={() => setDismissed(true)}
          aria-label="Dismiss sign-in"
          style={{ border: 0, background: "transparent", color: "inherit", fontFamily: "inherit", fontSize: 13, padding: "4px 8px", cursor: "pointer", opacity: 0.7 }}
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    /**
     * NOT A MODAL.
     *
     * This was `inset: 0` with a full-screen dim and `pointer-events: auto`,
     * which made a first-run question the only thing a session could interact
     * with: every press on the workspace, the field and the chat landed on the
     * gate's backdrop instead of the thing under the finger (measured in
     * docs/acceptance/autonomy-closure/press-center.json — `elementFromPoint`
     * returned the gate for a point in the middle of a surface).
     *
     * Asking for an account is worth doing. Blocking the product until the
     * question is answered is not: the answer is optional, so the question
     * must be. It is now a positioned card that covers only itself.
     */
    <div
      data-lelu-signin-gate
      role="region"
      aria-label="Sign in to LÉLU"
      style={{
        position: "fixed",
        left: 12,
        right: 12,
        bottom: "calc(env(safe-area-inset-bottom, 0px) + 96px)",
        zIndex: layer("modal"),
        pointerEvents: "none",
        display: "flex",
        justifyContent: "center",
      }}
    >
      <div
        data-lelu-signin
        style={{
          width: narrow || workspace.compact ? "100%" : "min(92vw, 420px)",
          maxWidth: 420,
          maxHeight: "min(58dvh, 420px)",
          overflowY: "auto",
          // The wrapper passes presses through; the card itself receives them.
          pointerEvents: "auto",
          borderRadius: 18,
          border: "1px solid rgba(103, 232, 249, 0.22)",
          background: "rgba(8, 16, 38, 0.96)",
          color: "rgba(226, 232, 240, 0.92)",
          padding: 20,
          fontSize: 13,
          lineHeight: 1.5,
          boxShadow: "0 24px 64px rgba(2, 6, 23, 0.6)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 8,
            fontSize: 10.5,
            textTransform: "uppercase",
            letterSpacing: "0.22em",
            opacity: 0.6,
            marginBottom: 10,
          }}
        >
          <span style={{ flex: 1 }}>LÉLU · cloud identity</span>
          <button
            type="button"
            data-lelu-signin-dismiss
            onClick={() => setDismissed(true)}
            aria-label="Dismiss sign-in"
            title="Not now — keep using LÉLU on this device"
            style={{
              border: 0,
              background: "transparent",
              color: "inherit",
              fontSize: 15,
              lineHeight: 1,
              padding: "2px 6px",
              cursor: "pointer",
              fontFamily: "inherit",
              opacity: 0.85,
            }}
          >
            ✕
          </button>
        </div>

        <>

            <form
              data-lelu-auth-form
              onSubmit={(event) => void submit(event)}
              style={{ display: "flex", flexDirection: "column", gap: 8 }}
            >
              <input
                data-lelu-auth-email
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email"
                autoComplete="username"
                inputMode="email"
                autoCapitalize="none"
                required
                disabled={busy}
                style={inputStyle}
              />
              <div style={{ position: "relative" }}>
                <input
                  data-lelu-auth-password
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Password"
                  autoComplete="current-password"
                  required
                  disabled={busy}
                  style={{ ...inputStyle, width: "100%", boxSizing: "border-box", paddingRight: 64 }}
                />
                <button
                  type="button"
                  data-lelu-auth-toggle
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  style={{ position: "absolute", right: 4, top: "50%", transform: "translateY(-50%)", border: 0, background: "transparent", color: "rgba(103, 232, 249, 0.95)", fontSize: 13, padding: "8px 10px", cursor: "pointer", fontFamily: "inherit" }}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
              {/*
                A problem with the DEPLOYMENT shows before the form is even
                used, and says so. Without this the only symptom of a key
                issued for the wrong project was "Invalid API key" after a
                submit, which a person reasonably reads as their own wrong
                password — and no amount of retyping it would ever work.
              */}
              {authState.configError ? (
                <div
                  role="alert"
                  data-lelu-config-error
                  style={{ color: "rgba(252, 211, 77, 0.95)", fontSize: 12, lineHeight: 1.45 }}
                >
                  {authState.configError}
                </div>
              ) : null}
              {error ? (
                <div role="alert" style={{ color: "rgba(252, 165, 165, 0.95)", fontSize: 12 }}>
                  {error}
                </div>
              ) : null}
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                <button data-lelu-auth-submit type="submit" disabled={busy} style={primaryStyle}>
                  {busy ? "Signing in…" : "Sign In"}
                </button>
              </div>
            </form>

        </>

      </div>
    </div>
  );
}

const inputStyle = {
  border: "1px solid rgba(255,255,255,0.14)",
  borderRadius: 8,
  background: "rgba(0,0,0,0.26)",
  color: "white",
  padding: "10px 11px",
  fontSize: 16, // 16 px: iOS Safari does not zoom the page on focus
  fontFamily: "inherit",
} as const;

const primaryStyle = {
  border: "1px solid rgba(103, 232, 249, 0.5)",
  borderRadius: 8,
  background: "rgba(103, 232, 249, 0.14)",
  color: "white",
  padding: "9px 14px",
  fontSize: 12.5,
  cursor: "pointer",
  fontFamily: "inherit",
} as const;

