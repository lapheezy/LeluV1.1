#!/usr/bin/env python3
"""LÉLU — local speech-to-text worker (faster-whisper, CPU, no paid API, no sign-in).

GET  /health            → { state, ready, model, loadSeconds, selftest, ... }
POST /api/voice/stt     → body = raw audio bytes (WAV or WebM/Opus, 16 kHz mono is fine)
  (also POST /v1/audio/transcriptions)
  Returns JSON { text, language, ms, model, durationSeconds }.

Local model only: faster-whisper (CTranslate2) downloaded once from Hugging Face
(anonymous). No API key. One request at a time; bounded queue.
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import numpy as np

_FFMPEG = None


def ffmpeg_exe() -> str:
    global _FFMPEG
    if _FFMPEG is None:
        try:
            import imageio_ffmpeg
            _FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
        except Exception:  # noqa: BLE001
            _FFMPEG = "ffmpeg"
    return _FFMPEG


def sniff_suffix(body: bytes, claimed: str) -> str:
    """Container from the bytes themselves, not from the label a browser sent.

    Safari records audio/mp4 but a Blob built without the recorder's own mimeType
    is labelled audio/webm. ffmpeg would often still probe it; naming the real
    container (.mp4 vs .webm) makes decode independent of that label.
    """
    if len(body) >= 12 and body[4:8] == b"ftyp":
        return ".mp4"
    if body[:4] == b"\x1aE\xdf\xa3":
        return ".webm"
    if body[:4] == b"RIFF" and body[8:12] == b"WAVE":
        return ".wav"
    if body[:4] == b"OggS":
        return ".ogg"
    if body[:3] == b"ID3" or body[:2] in (b"\xff\xfb", b"\xff\xf3", b"\xff\xf2"):
        return ".mp3"
    return claimed


def decode_16k(body: bytes, suffix: str) -> np.ndarray:
    """Decode WAV/WebM/MP3 bytes to 16 kHz mono float32 with ffmpeg (no PyAV needed)."""
    fd, path = tempfile.mkstemp(prefix="lelu-stt-", suffix=suffix)
    try:
        with os.fdopen(fd, "wb") as fh:
            fh.write(body)
        proc = subprocess.run(
            [ffmpeg_exe(), "-v", "error", "-nostdin", "-i", path, "-f", "f32le", "-ac", "1", "-ar", "16000", "pipe:1"],
            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=60, check=False,
        )
        if proc.returncode != 0 or len(proc.stdout) < 3200:
            raise ValueError(f"audio decode failed: {proc.stderr.decode('utf-8', 'replace')[-200:]}")
        return np.frombuffer(proc.stdout, dtype=np.float32).copy()
    finally:
        try:
            os.unlink(path)
        except OSError:
            pass

HOST = os.environ.get("STT_HOST", "127.0.0.1")
PORT = int(os.environ.get("STT_PORT", "8790"))
MODEL_ID = os.environ.get("STT_MODEL") or os.environ.get("STT_MODEL_ID") or "small.en"
THREADS = int(os.environ.get("STT_THREADS", "2"))
MAX_BYTES = int(os.environ.get("STT_MAX_BYTES", str(25 * 1024 * 1024)))
MAX_SECONDS = int(os.environ.get("STT_MAX_SECONDS", "60"))
ALLOWED = {
    "audio/wav": ".wav", "audio/x-wav": ".wav", "audio/wave": ".wav",
    "audio/webm": ".webm", "video/webm": ".webm",
    "audio/mpeg": ".mp3", "audio/mp4": ".mp4", "audio/m4a": ".m4a",
    "audio/ogg": ".ogg", "application/octet-stream": ".bin",
    "audio/aac": ".aac", "audio/3gpp": ".3gp",
}


class Engine:
    def __init__(self) -> None:
        self.state = "LOADING"
        self.error: str | None = None
        self.ready = False
        self.load_seconds = 0.0
        self.model = None
        self.selftest: dict | None = None
        self.last: dict | None = None
        self.lock = threading.Lock()
        self.count = 0

    def load(self) -> None:
        t0 = time.perf_counter()
        try:
            from faster_whisper import WhisperModel
            self.state = "INITIALIZING"
            self.model = WhisperModel(MODEL_ID, device="cpu", compute_type="int8", cpu_threads=THREADS)
            self.load_seconds = round(time.perf_counter() - t0, 2)
            # Warm-up: force the encoder/decoder graph once on a short silent clip.
            import numpy as np
            silence = np.zeros(16000, dtype=np.float32)
            ts = time.perf_counter()
            segs, info = self.model.transcribe(silence, language="en", beam_size=1, vad_filter=False)
            list(segs)
            self.selftest = {"ms": int((time.perf_counter() - ts) * 1000), "language": info.language}
            self.state = "READY"
            self.ready = True
        except Exception as exc:  # noqa: BLE001
            self.state = "FAILED"
            self.error = f"{type(exc).__name__}: {exc}"
            print(json.dumps({"event": "state", "state": "FAILED", "error": self.error}), flush=True)

    def health(self) -> dict:
        return {
            "ok": self.ready,
            "state": self.state,
            "ready": self.ready,
            "error": self.error,
            "engine": "faster-whisper",
            "model": MODEL_ID,
            "modelEnv": "STT_MODEL",
            "available": ["small.en", "base.en", "distil-small.en"],
            "device": "cpu",
            "computeType": "int8",
            "threads": THREADS,
            "loadSeconds": self.load_seconds,
            "selftest": self.selftest,
            "last": self.last,
            "generated": self.count,
            "maxSeconds": MAX_SECONDS,
            "maxBytes": MAX_BYTES,
        }

    def transcribe(self, body: bytes, suffix: str, language: str | None) -> dict:
        t0 = time.perf_counter()
        audio = decode_16k(body, sniff_suffix(body, suffix))
        with self.lock:
            segs, info = self.model.transcribe(
                audio,
                language=language or None,
                beam_size=1,
                best_of=1,
                vad_filter=True,
                condition_on_previous_text=False,
                # One try. Whisper's own retries decode an unsure clip up to six
                # times: 10 s for a 2 s sentence, and the words were no better.
                temperature=0.0,
                # Her name, so it is not heard as "well" or "Willu". Only the
                # name: a longer list was repeated back instead of the sentence.
                hotwords="LÉLU",
            )
            # A phrase going round in circles is the model, not the person.
            text = " ".join(s.text.strip() for s in segs if s.compression_ratio <= 2.4).strip()
            ms = int((time.perf_counter() - t0) * 1000)
            self.count += 1
            out = {
                "ok": True,
                "text": text,
                "language": info.language,
                "ms": ms,
                "model": MODEL_ID,
                "durationSeconds": round(len(audio) / 16000.0, 2),
            }
            self.last = dict(out, at=time.time())
            return out


ENGINE = Engine()


class Handler(BaseHTTPRequestHandler):
    server_version = "lelu-stt/1.0"

    def log_message(self, fmt: str, *args) -> None:  # quieter logs, one JSON line per request
        pass

    def _json(self, code: int, obj: dict) -> None:
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path == "/health":
            self._json(200, ENGINE.health())
        elif path == "/":
            self._json(200, {"service": "lélu local stt", "routes": ["GET /health", "POST /api/voice/stt"]})
        else:
            self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path not in ("/api/voice/stt", "/v1/audio/transcriptions"):
            self._json(404, {"ok": False, "error": "not found"})
            return
        if not ENGINE.ready:
            self._json(503, {"ok": False, "error": "STT model is not ready", "state": ENGINE.state})
            return
        ctype = (self.headers.get("Content-Type") or "application/octet-stream").split(";")[0].strip().lower()
        if ctype not in ALLOWED:
            self._json(415, {"ok": False, "error": f"unsupported Content-Type {ctype!r}; send audio/wav or audio/webm"})
            return
        try:
            length = int(self.headers.get("Content-Length") or "0")
        except ValueError:
            length = 0
        if length <= 0:
            self._json(411, {"ok": False, "error": "Content-Length required"})
            return
        if length > MAX_BYTES:
            self._json(413, {"ok": False, "error": f"audio exceeds {MAX_BYTES} bytes"})
            return
        body = self.rfile.read(length)
        if len(body) < 200:
            self._json(400, {"ok": False, "error": "No audio to transcribe."})
            return
        lang = ""
        if "?" in self.path:
            for kv in self.path.split("?", 1)[1].split("&"):
                if kv.startswith("lang="):
                    lang = kv[5:] or None  # type: ignore[assignment]
        try:
            out = ENGINE.transcribe(body, ALLOWED[ctype], lang or None)
        except Exception as exc:  # noqa: BLE001
            self._json(500, {"ok": False, "error": f"transcription failed: {type(exc).__name__}: {exc}"})
            return
        print(json.dumps({"event": "stt", "ms": out["ms"], "chars": len(out["text"]), "language": out["language"]}), flush=True)
        self._json(200, out)


def main() -> None:
    warm = "--warmup" in sys.argv
    srv = ThreadingHTTPServer((HOST, PORT), Handler)
    print(json.dumps({"event": "listening", "host": HOST, "port": PORT, "model": MODEL_ID, "pid": os.getpid()}), flush=True)
    if warm:
        threading.Thread(target=ENGINE.load, daemon=True).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
