/**
 * LÉLU — the lowered chat: her latest replies, running across the top of the message box.
 *
 * One line, newest first. While she is working it says so instead. What she would say
 * unasked is shown here too, so lowering the chat never hides that something needs an
 * answer; it only stops it from taking the screen. Tap or swipe up to raise the chat.
 *
 * It scrolls only when the words do not fit, and stands still for people who asked
 * their device for less motion.
 */

import { useLayoutEffect, useRef, useState } from "react";
import type { ChatConversation } from "../../../../core/multichat/MultiChatStore";
import { usePresence } from "../presence/usePresence";
import type { useSwipe } from "../surfaces/SurfaceSheet";

const REPLIES = 3;
const LONGEST = 320;
/** Reading speed for a moving line, in pixels a second. */
const SPEED = 46;

/** Markdown is for the page, not for one moving line. */
export function plainLine(text: string): string {
  const flat = text
    .replace(/```[\s\S]*?```/g, " (code) ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " (image) ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/[*_`~]+/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return flat.length > LONGEST ? `${flat.slice(0, LONGEST).trimEnd()}…` : flat;
}

export default function ReplyTicker({ conversation, onRaise, swipe }: { conversation: ChatConversation | null; onRaise: () => void; swipe: ReturnType<typeof useSwipe> }) {
  const status = usePresence((c) => c.status);
  const utterance = usePresence((c) => c.utterance);
  const lane = useRef<HTMLSpanElement>(null);
  const run = useRef<HTMLSpanElement>(null);
  const [seconds, setSeconds] = useState(0);

  const working = conversation?.processing === true;
  const replies = (conversation?.messages ?? []).filter((m) => m.role === "assistant" && m.text.trim()).slice(-REPLIES).reverse().map((m) => plainLine(m.text));
  const lines = working ? [`${status}…`] : utterance ? [utterance.text, ...replies] : replies;
  const text = lines.length > 0 ? lines.join("   ✦   ") : "Her replies run here.";

  useLayoutEffect(() => {
    const measure = () => {
      if (!lane.current || !run.current) return;
      const width = run.current.getBoundingClientRect().width;
      setSeconds(width > lane.current.clientWidth ? Math.round(width / SPEED) : 0);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [text]);

  return (
    <button type="button" className="ccx-ticker" data-testid="chat-ticker" data-moving={seconds > 0 ? "" : undefined} data-tier={utterance?.tier} aria-label={`Raise the chat. LÉLU: ${lines[0] ?? "no replies yet"}`} onClick={onRaise} {...swipe}>
      <b>LÉLU</b>
      <span className="ccx-ticker-lane" ref={lane} aria-hidden>
        {/* The second copy makes the loop seamless: the line moves by exactly one copy. */}
        <span className="ccx-ticker-run" key={text} style={{ animationDuration: `${seconds}s` }}>
          <span ref={run}>{text}{seconds > 0 ? "   ✦   " : ""}</span>
          {seconds > 0 ? <span>{text}   ✦   </span> : null}
        </span>
      </span>
      <i aria-hidden />
    </button>
  );
}
