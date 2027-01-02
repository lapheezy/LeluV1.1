import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SmartScroll } from "../../../../core/interface/SmartScroll";
import { useSmartScroll, type ScrollState } from "../useSmartScroll";

interface ReadingViewProps {
  url: string;
  title?: string;
  /** Shown when the page does not mark its own paragraphs. */
  lines?: string[];
  error?: string;
}

interface Words { title?: string; parts: Array<{ heading: boolean; text: string }>; error?: string }

const subscribe = (listener: () => void) => SmartScroll.getInstance().subscribe(listener);
const isOff = () => SmartScroll.getInstance().isOff();

/** The words of a page, moving down by themselves until Heru touches the screen or speaks. */
export default function ReadingView({ url, title, lines, error }: ReadingViewProps) {
  const view = useRef<HTMLDivElement | null>(null);
  const [read, setRead] = useState<Words | null>(null);
  const [state, setState] = useState<ScrollState>("end");
  const off = useSyncExternalStore(subscribe, isOff, isOff);
  useSmartScroll(view, { mode: "read", subject: url, onState: setState });

  useEffect(() => {
    setRead(null);
    const stop = new AbortController();
    // render=0: the free read only. This opens with every tap.
    void fetch(`/api/browse?url=${encodeURIComponent(url)}&paragraphs=1&render=0`, { signal: stop.signal })
      .then((response) => response.json() as Promise<{ ok?: boolean; title?: string; text?: string; error?: string; paragraphs?: Words["parts"] }>)
      .then((page) => {
        const parts = page.paragraphs?.length ? page.paragraphs : (page.text ?? "").split(/(?<=[.!?])\s+/).filter((line) => line.length > 30).slice(0, 160).map((text) => ({ heading: false, text }));
        setRead({ title: page.title, parts, error: parts.length ? undefined : page.error ?? "the page has no text" });
      })
      .catch((reason: unknown) => { if (!stop.signal.aborted) setRead({ parts: [], error: reason instanceof Error ? reason.message : String(reason) }); });
    return () => stop.abort();
  }, [url]);

  // What the card already read stands in when the page cannot be read again.
  const shown: Words | null = read?.error && lines?.length ? { title, parts: lines.map((text) => ({ heading: false, text })) } : read;
  const trouble = shown?.error ? `The words of this page could not be read: ${error ?? shown.error}` : undefined;
  return (
    <div className="wg-reading" data-browser-view={shown ? "reader" : "loading"} data-browser-url={url}>
      <div className="wg-reader" ref={view} data-reading-text>
        {!shown ? <p>Reading the page…</p> : (
          <>
            <h3>{(shown.title ?? title)?.replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code))).replace(/&amp;/g, "&")}</h3>
            {trouble ? <p className="wg-error">{trouble}</p> : shown.parts.map((part, at) => part.heading ? <h4 key={at}>{part.text}</h4> : <p key={at}>{part.text}</p>)}
          </>
        )}
      </div>
      <div className="wg-reading-bar">
        <span>{!shown ? "Opening" : off ? "Scrolling is off" : state === "soon" ? "LÉLU scrolls in a moment" : state === "moving" ? "LÉLU is scrolling" : state === "held" ? "Stopped while you are busy" : "End of the page"}</span>
        <button type="button" data-smart-scroll-toggle data-state={off ? "off" : state} aria-pressed={!off} onClick={() => SmartScroll.getInstance().setOff(!off)}>{off ? "Scroll for me" : "Stop"}</button>
      </div>
    </div>
  );
}
