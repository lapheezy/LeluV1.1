/**
 * ==========================================================
 * LÉLU — SIGN-IN CARD (optional, dismissible, never a wall)
 *
 * The first thing a session may ask, and only once — as a one-line
 * card with two buttons. Nothing about the product waits for the
 * answer: no backdrop, no `inset: 0`, no pointer-events over the
 * workspace, and no form on screen until the person asks for one.
 *
 * History, because it explains the shape:
 *   · it was a full-screen dialog whose backdrop swallowed every
 *     press meant for the workspace (docs/acceptance/autonomy-closure);
 *   · it became a positioned card, but with the FORM always open and
 *     no way to close it — a permanent block of the screen bottom;
 *   · "Continue without an account" existed once, persisted under
 *     `lelu.auth.skipped.v1`, and was lost in a rewrite, so the
 *     question came back every session.
 *
 * Now: a compact line, two controls, a real close, and a remembered
 * answer (AccountIntent). The form appears only after "Sign in".
 *
 * Email + password through the ONE existing client
 * (`SupabasePersistence.signInWithEmail` → `signInWithPassword`).
 * No second client, no second auth path, no bypassed policy: if the
 * deployment cannot authenticate, the card says so instead of
 * pretending.
 * ==========================================================
 */

import { useCallback, useEffect, useState, type FormEvent } from "react";
import SupabasePersistence, {
  type SupabaseAuthState,
} from "../../../core/persistence/SupabasePersistence";
import { authCallbackError } from "../../../core/persistence/emailAuth";
import { layer } from "../../../core/ui/Layers";
import AccountIntent, {
  FIRST_RUN_REASON,
  type AccountIntentState,
} from "./authIntent";
import { useWorkspace } from "./useWorkspace";

const persistence = SupabasePersistence.getInstance();
const account = AccountIntent.getInstance();

export default function LeluSignInGate() {
  const workspace = useWorkspace();
  const [authState, setAuthState] = useState<SupabaseAuthState>(() =>
    persistence.getAuthState(),
  );
  const [intent, setIntent] = useState<AccountIntentState>(() => account.get());
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The form is opened by the person, never by a timer or a failed action. */
  const [formOpen, setFormOpen] = useState(false);

  useEffect(() => persistence.subscribeAuth(setAuthState), []);
  useEffect(() => account.subscribe(setIntent), []);

  /**
   * Make persistence work out its own state before the card judges it.
   *
   * Nothing initialized Supabase until the first chat turn, so at the moment
   * this card renders the status was still its initial "disabled" — and the
   * card reported "cloud sign-in unavailable" on a perfectly well configured
   * deployment. Asking first is the difference between "not configured" and
   * "not asked yet". `initialize()` is idempotent, so StrictMode is safe.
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
    // A cancelled or expired link comes back as an error in the URL fragment.
    // Read only that error; never retain or display the fragment.
    const message = authCallbackError(window.location.hash);
    if (message) {
      setError(message);
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}`);
    }
  }, []);

  /** A request from Settings, the cloud badge or an account-dependent action. */
  useEffect(() => {
    if (intent.requested) setFormOpen(true);
  }, [intent.requested]);

  /** Email + password, through the existing client's signInWithPassword. */
  const submit = useCallback(
    async (event: FormEvent) => {
      event.preventDefault();
      setBusy(true);
      setError(null);
      try {
        const result = await persistence.signInWithEmail(email, password);
        if (result.error) setError(result.error);
        else {
          setPassword("");
          setFormOpen(false);
        }
      } finally {
        setBusy(false);
      }
    },
    [email, password],
  );

  const dismiss = useCallback(() => {
    setFormOpen(false);
    setError(null);
    // The answer is remembered: this card does not come back on its own.
    account.dismiss();
  }, []);

  const openForm = useCallback(() => {
    setFormOpen(true);
    account.open();
  }, []);

  // Already signed in, still working it out, or no backend to sign in to.
  if (authState.session) return null;
  if (!probed || authState.status === "connecting") return null;
  if (authState.status === "disabled") return null;

  const signedOutLine = intent.reason ?? FIRST_RUN_REASON;
  const quiet = intent.dismissed && !intent.reason && !formOpen;
  // A remembered "not now" is honoured: nothing renders at all.
  if (quiet) return null;

  return (
    /**
     * NOT A MODAL — a positioned card that covers only itself.
     * The wrapper passes presses straight through; the card alone
     * receives them, so the workspace, the field and the chat stay
     * usable with the card on screen.
     */
    <div
      data-lelu-signin-gate
      data-lelu-signin-mode={formOpen ? "form" : "prompt"}
      role="region"
      aria-label="Sign in to LÉLU (optional)"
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
        style={{
          width: workspace.compact ? "100%" : "min(92vw, 440px)",
          maxWidth: 440,
          maxHeight: "min(58dvh, 460px)",
          overflowY: "auto",
          pointerEvents: "auto",
          borderRadius: 18,
          border: "1px solid rgba(103, 232, 249, 0.22)",
          background: "rgba(8, 16, 38, 0.96)",
          color: "rgba(226, 232, 240, 0.92)",
          padding: formOpen ? 20 : 14,
          fontSize: 13,
          lineHeight: 1.5,
          boxShadow: "0 24px 64px rgba(2, 6, 23, 0.6)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            marginBottom: formOpen ? 10 : 6,
          }}
        >
          <div
            style={{
              fontSize: 10.5,
              textTransform: "uppercase",
              letterSpacing: "0.22em",
              opacity: 0.6,
            }}
          >
            LÉLU · cloud identity · optional
          </div>
          <button
            type="button"
            data-lelu-auth-close
            onClick={dismiss}
            aria-label="Close the sign-in card"
            title="Close"
            style={linkButtonStyle}
          >
            ✕
          </button>
        </div>

        {formOpen ? (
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
                style={{
                  position: "absolute",
                  right: 4,
                  top: "50%",
                  transform: "translateY(-50%)",
                  border: 0,
                  background: "transparent",
                  color: "rgba(103, 232, 249, 0.95)",
                  fontSize: 13,
                  padding: "8px 10px",
                  cursor: "pointer",
                  fontFamily: "inherit",
                }}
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
              <button type="button" onClick={dismiss} style={linkButtonStyle}>
                Continue without an account
              </button>
            </div>
          </form>
        ) : (
          <>
            <p data-lelu-auth-reason style={{ margin: "0 0 10px" }}>
              {signedOutLine}
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <button type="button" data-lelu-auth-open onClick={openForm} style={primaryStyle}>
                Sign in
              </button>
              <button type="button" data-lelu-auth-continue onClick={dismiss} style={linkButtonStyle}>
                Continue without an account
              </button>
            </div>
          </>
        )}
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

const linkButtonStyle = {
  border: 0,
  background: "transparent",
  color: "rgba(148, 163, 184, 0.95)",
  padding: "9px 6px",
  fontSize: 12.5,
  cursor: "pointer",
  fontFamily: "inherit",
  textDecoration: "underline",
  textUnderlineOffset: 3,
} as const;
