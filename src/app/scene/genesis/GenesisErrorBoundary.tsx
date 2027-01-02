import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from "react";
import { thrownMessage } from "./thrownMessage";
import { emitUiEvent } from "../../../core/UiEventLog";
import Sentinel from "../../../core/sentinel/Sentinel";

/**
 * A part that threw is put back, not left dead.
 *
 * Before 2027-01-02 this showed a black "GENESIS CRASH" page with no way on:
 * on an iPhone the only exit was closing the app. Now the part is mounted
 * again by itself (twice in a minute at most, so a part that always throws
 * cannot loop), and if that does not hold, the person gets two plain buttons.
 */

interface Props {
  children: ReactNode;
}

interface State {
  /**
   * Whether something below threw. Kept apart from the error itself: a
   * thrown `undefined` left `error` falsy, so the boundary rendered its
   * children again, which threw again.
   */
  failed: boolean;
  error: unknown;
  /** True once the automatic retries are used up. */
  stuck: boolean;
}

const RETRY_WINDOW_MS = 60_000;
const MAX_RETRIES = 2;
const RETRY_AFTER_MS = 400;
const RELOADED = "lelu.reloaded-for-new-build";

/** After a new build the old page asks for files that are gone; only a reload gets the new ones. */
const isMissingChunk = (error: unknown): boolean =>
  /dynamically imported module|importing a module script failed|error loading dynamically|chunkloaderror/i.test(thrownMessage(error));

export default class GenesisErrorBoundary extends Component<Props, State> {
  state: State = { failed: false, error: null, stuck: false };
  private retries: number[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failed: true, error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("GENESIS CRASH", error, info);
    const at = (info.componentStack || "").split("\n").map((line) => line.trim()).find(Boolean) || "Genesis";
    emitUiEvent({
      type: "mount_error",
      component: at.slice(0, 80),
      error: (error instanceof Error ? error.message : thrownMessage(error)).slice(0, 200),
      route: `${location.pathname}${location.search}${location.hash}`,
    });
    Sentinel.getInstance().error("runtime_error", `A part of the screen failed: ${thrownMessage(error)}`, at.slice(0, 80));

    if (isMissingChunk(error)) {
      try {
        if (!sessionStorage.getItem(RELOADED)) {
          sessionStorage.setItem(RELOADED, "1");
          location.reload();
          return;
        }
      } catch {
        /* no session storage: fall through to the buttons */
      }
    }
    const now = Date.now();
    this.retries = this.retries.filter((t) => now - t < RETRY_WINDOW_MS);
    if (this.retries.length >= MAX_RETRIES) {
      this.setState({ stuck: true });
      return;
    }
    this.retries.push(now);
    this.timer = setTimeout(this.again, RETRY_AFTER_MS);
  }

  componentWillUnmount() {
    if (this.timer) clearTimeout(this.timer);
  }

  private again = () => this.setState({ failed: false, error: null, stuck: false });

  private retryByHand = () => {
    this.retries = [];
    this.again();
  };

  render() {
    if (this.state.failed) {
      return this.recovery();
    }
    return this.props.children;
  }

  private recovery() {
    // The automatic retry is a moment away; an error page would only flash.
    if (!this.state.stuck) return null;
    const button = { minHeight: 44, padding: "0 18px", borderRadius: 999, border: "1px solid rgba(236,200,255,0.4)", background: "rgba(255,255,255,0.08)", color: "#f5f3ff", fontSize: 16 } as const;
    return (
      <div
        role="alert"
        data-lelu-recovery
        style={{ position: "relative", zIndex: 1, color: "#f5f3ff", background: "#0b0716", padding: "24px 20px", fontSize: 16, lineHeight: 1.45 }}
      >
        <p style={{ margin: 0, fontSize: 18 }}>This part of me stopped. I tried twice to bring it back.</p>
        <p style={{ margin: "8px 0 16px", opacity: 0.75, overflowWrap: "anywhere" }}>{thrownMessage(this.state.error)}</p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" style={button} onClick={this.retryByHand}>Try again</button>
          <button type="button" style={button} onClick={() => location.reload()}>Restart LÉLU</button>
        </div>
      </div>
    );
  }
}
