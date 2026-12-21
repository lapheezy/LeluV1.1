/**
 * ==========================================================
 * LÉLU — VOICE MIC CONTROL
 *
 * The ONE microphone control used by every chat surface. It calls the
 * existing VoiceEngine.toggle() — the same pipeline LiveKit, Whisper and
 * browser recognition already use — and it says what is actually
 * happening: listening, transcribing, speaking, permission denied, or a
 * device/service failure.
 *
 * It is a circular control like everything else: tap starts/stops
 * capture, hold opens voice actions. There is deliberately no second
 * decorative microphone anywhere.
 * ==========================================================
 */

import { useEffect, useState } from "react";
import { Mic, MicOff, Square, VolumeX } from "lucide-react";

import { CircularControl, type RadialMenuDefinition } from "../interaction";
import { useVoice } from "./useVoice";
import "./voiceMic.css";

export interface VoiceMicButtonProps {
  /** Show the state/error line beside the control. On by default. */
  showStatus?: boolean;
  size?: number;
  className?: string;
  /** Where the control lives, for the accessible label and tests. */
  context?: string;
}

function statusOf(state: ReturnType<typeof useVoice>["state"]): {
  text: string;
  tone: "idle" | "listening" | "working" | "speaking" | "error";
} {
  if (state.error) return { text: state.error, tone: "error" };
  if (state.permission === "denied") {
    return { text: "Microphone blocked — allow it in your browser settings.", tone: "error" };
  }
  if (state.active && state.phase === "listening") {
    return { text: "Listening — speak, then pause.", tone: "listening" };
  }
  if (state.active && state.phase === "processing") {
    return { text: "Transcribing your voice…", tone: "working" };
  }
  if (state.active && state.phase === "responding") {
    return { text: "LÉLU is answering…", tone: "working" };
  }
  if (state.phase === "speaking") return { text: "LÉLU is speaking.", tone: "speaking" };
  return { text: "", tone: "idle" };
}

export default function VoiceMicButton({
  showStatus = true,
  size = 44,
  className = "",
  context = "chat",
}: VoiceMicButtonProps) {
  const voice = useVoice();
  const [busy, setBusy] = useState(false);
  const [level, setLevel] = useState(0);
  const { state } = voice;
  useEffect(() => {
    if (!state.active || state.captureSuspended) { setLevel(0); return undefined; }
    let ctx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let timer = 0;
    let cancelled = false;
    const attach = () => {
      if (cancelled || ctx) return;
      const stream = voice.engine.getMicStream();
      if (!stream) { setLevel(0); return; }
      ctx = new AudioContext();
      void ctx.resume().catch(() => undefined);
      source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const data = new Float32Array(analyser.fftSize);
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i += 1) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length);
        setLevel(Math.min(1, rms * 4));
      }, 100);
    };
    attach();
    const retry = window.setInterval(() => { if (ctx) window.clearInterval(retry); else attach(); }, 150);
    return () => { cancelled = true; window.clearInterval(retry); window.clearInterval(timer); source?.disconnect(); void ctx?.close().catch(() => undefined); };
  }, [state.active, state.captureSuspended, voice.engine, voice.diagnostics.micStreamActive]);
  const status = statusOf(state);
  const active = state.active;
  const speaking = state.phase === "speaking";

  const startStop = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await voice.engine.toggle();
    } finally {
      setBusy(false);
    }
  };

  const label = active
    ? `Stop listening (${context})`
    : state.error || state.permission === "denied"
      ? `Retry microphone (${context})`
      : `Talk to LÉLU (${context})`;

  const menu: RadialMenuDefinition = {
    id: `voice-menu:${context}`,
    label: "Voice",
    items: [
      {
        id: "toggle",
        label: active ? "Stop listening" : "Start listening",
        icon: active ? <Square size={16} fill="currentColor" /> : <Mic size={19} />,
        active,
        tone: active ? "accent" : "default",
        onSelect: () => void startStop(),
      },
      {
        id: "stop-speaking",
        label: "Stop LÉLU speaking",
        icon: <VolumeX size={18} />,
        disabled: !speaking,
        onSelect: () => voice.engine.cancelSpeech(),
      },
      {
        id: "dismiss-error",
        label: "Dismiss voice error",
        icon: <MicOff size={18} />,
        disabled: !state.error,
        onSelect: () => voice.engine.dismissError(),
      },
    ],
  };

  const icon = busy ? (
    <span className="lelu-voice-spinner" />
  ) : active ? (
    <span className="lelu-voice-live">
      <Mic size={18} />
    </span>
  ) : state.error || state.permission === "denied" ? (
    <MicOff size={18} />
  ) : (
    <Mic size={19} />
  );

  return (
    <span
      className={`lelu-voice-mic ${className}`.trim()}
      data-state={status.tone}
      data-active={active ? "true" : "false"}
      data-context={context}
      data-lelu-voice-toggle=""
    >
      {active ? (
        <span className="lcu-mic-level" data-lelu-mic-level={Math.round(level * 100)} title={`Input level ${Math.round(level * 100)}%`} aria-label={`Microphone input level ${Math.round(level * 100)}%`}>
          <i style={{ height: `${Math.max(6, Math.min(100, Math.round(level * 140)))}%` }} />
        </span>
      ) : null}
      <CircularControl
        label={label}
        icon={icon}
        size={size}
        active={active}
        tone={state.error ? "danger" : active ? "accent" : "default"}
        disabled={busy}
        menu={menu}
        onPress={() => void startStop()}
        testId="lelu-voice-mic"
        className="lelu-voice-mic-control"
      />
      {showStatus && (status.text || busy) ? (
        <span
          className="lelu-voice-status"
          role={status.tone === "error" ? "alert" : "status"}
          aria-live="polite"
          data-testid="lelu-voice-status"
          data-tone={status.text ? status.tone : "working"}
        >
          {status.text || "Asking for microphone permission…"}
          {status.tone === "error" ? (
            <button type="button" className="lcu-voice-retry" data-lelu-voice-retry onClick={() => { voice.engine.dismissError(); void startStop(); }}>Try again</button>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}
