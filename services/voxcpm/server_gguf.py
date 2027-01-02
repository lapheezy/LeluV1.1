#!/usr/bin/env python3
"""
LÉLU — VoxCPM2 through llama.cpp, for machines without a GPU.

The same model, the same reference recording and the same HTTP contract as
server.py (this file only swaps the engine inside it), run from 8-bit GGUF
weights by llama.cpp. Measured on a 4-core Ryzen 7 3800X: 3–5 s of work per
second of speech and first audio in 2–5 s, against 18–23 s of work per second
for PyTorch on the same class of processor. That is a conversation with
pauses, NOT real time: real time needs a GPU worker (deploy/), and /health
reports the measured `rtf` of every sentence so nothing has to be believed.

    bash services/voxcpm/gguf/install.sh <dir>          # builds and fetches, once
    VOXCPM_GGUF_DIR=<dir> python services/voxcpm/server_gguf.py --port 8788

No torch, no voxcpm package: the standard library, numpy and ffmpeg.
"""
from __future__ import annotations

import atexit
import base64
import hashlib
import http.client
import io
import json
import os
import shutil
import signal
import socket
import subprocess
import sys
import threading
import time
import wave
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import server  # noqa: E402  (the contract, the queue, the cache: one copy)

SAMPLE_RATE = 48_000


class GgufEngine(server.Engine):
    def __init__(self, config: server.Config) -> None:
        folder = Path(server._env("VOXCPM_GGUF_DIR", str(server.ROOT / ".voxcpm-gguf")))
        self.binary = server._env("VOXCPM_LLAMA_SERVER", str(folder / "llama-server"))
        self.weights = folder / "VoxCPM2-Q8_0.gguf"
        self.projector = folder / "mmproj-VoxCPM2-Q8_0.gguf"
        self.llama_port = int(server._env("VOXCPM_LLAMA_PORT", "8799"))
        self.llama_threads = int(server._env("VOXCPM_THREADS", str(min(4, os.cpu_count() or 4))))
        # Measured for this engine (docs/missions/live-voice-while-working):
        # the clip is read once, and five seconds of it carry her voice.
        config.reference_seconds = float(server._env("VOXCPM_REFERENCE_SECONDS", "5"))
        config.timesteps = int(server._env("VOXCPM_TIMESTEPS", "4"))
        # Made once and kept, so they can take the steps a live sentence cannot.
        self.phrase_steps = int(server._env("VOXCPM_PHRASE_TIMESTEPS", "8"))
        config.model_id = "ggml-org/VoxCPM2-GGUF (Q8_0)"
        config.device = "cpu (llama.cpp)"
        self._child: "subprocess.Popen | None" = None
        self._reference_b64 = ""
        super().__init__(config)
        self.mid_sentence_cancel = True
        self._child_up = threading.Event()
        self._child_lock = threading.Lock()
        self._paused_until = 0.0
        self.stopped_sentences = 0
        atexit.register(self.close)

    @property
    def sample_rate(self) -> "int | None":
        return SAMPLE_RATE  # fixed for this model, so known while the engine is away

    def close(self) -> None:
        child, self._child = self._child, None
        if child and child.poll() is None:
            child.send_signal(signal.SIGCONT)  # a paused process does not hear "terminate"
            child.terminate()
            try:
                child.wait(5)
            except subprocess.TimeoutExpired:
                child.kill()

    def prepare_reference(self) -> Path:
        if self.reference_path is not None:
            return self.reference_path
        source = self.config.reference
        if not source.exists():
            raise FileNotFoundError(f"reference audio not found: {source}")
        digest = hashlib.sha256(source.read_bytes()).hexdigest()
        self.config.cache_dir.mkdir(parents=True, exist_ok=True)
        target = self.config.cache_dir / f"reference-{digest[:12]}-{self.config.reference_seconds:g}s.wav"
        if not target.exists():
            ffmpeg = shutil.which("ffmpeg")
            if not ffmpeg:
                raise RuntimeError("ffmpeg is needed to read the reference recording")
            subprocess.run(
                [ffmpeg, "-y", "-v", "error", "-i", str(source), "-t", f"{self.config.reference_seconds:g}", "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", str(target)],
                check=True,
            )
        self._reference_b64 = base64.b64encode(target.read_bytes()).decode("ascii")
        with wave.open(str(target)) as clip:
            seconds = round(clip.getnframes() / clip.getframerate(), 2)
        self.reference_path = target
        self.reference_meta = {"source": str(source), "sha256": digest, "seconds": seconds, "sampleRate": 24000, "channels": 1, "wav": str(target)}
        return target

    def ensure_model(self):
        # After a stopped sentence the process is on its way back: wait for it, do not load twice.
        if self._model is not None and self._child_up.wait(30) and self._child and self._child.poll() is None:
            return self._model
        with self._load_lock:
            if self._model is not None and self._child and self._child.poll() is None:
                return self._model
            self._model = None
            missing = [str(path) for path in (Path(self.binary), self.weights, self.projector) if not path.exists()]
            if missing:
                self.load_error = f"weights-missing: {', '.join(missing)} (run services/voxcpm/gguf/install.sh)"
                self._set_state("FAILED", f"load: {self.load_error}")
                raise RuntimeError(self.load_error)
            self._set_state("LOADING")
            with self._child_lock:
                self._child_up.clear()
                self._start_child()
            self.load_error = None
            self._set_state("INITIALIZING")
            self._model = self
            try:
                self.prepare_reference()
                self.selftest_result = self._selftest(self)
            except Exception as exc:
                self.selftest_result = {"ok": False, "error": f"{type(exc).__name__}: {exc}"}
            if not self.selftest_result.get("ok"):
                self._model = None
                self._set_state("FAILED", f"selftest: {self.selftest_result}")
                raise RuntimeError(f"self-test failed: {self.selftest_result}")
            self._set_state("READY")
            threading.Thread(target=self._prepare_phrases, daemon=True).start()
            return self._model

    @staticmethod
    def _step_back(pid: int) -> None:
        """Making a long sentence is the one job here that can wait. Linux shares
        the cores between sessions and ignores `nice` across them, so the value
        goes on the session: ears, page and ready phrases are served first."""
        value = os.environ.get("VOXCPM_ENGINE_NICE", "12")
        for _ in range(5):  # the kernel takes one change per moment and says "try again"
            try:
                Path(f"/proc/{pid}/autogroup").write_text(value)
                return
            except BlockingIOError:
                time.sleep(0.15)
            except OSError:
                return  # no such groups on this system: nothing to step back in

    def _start_child(self) -> None:
        started = time.time()
        self._child = subprocess.Popen(
            [self.binary, "-m", str(self.weights), "-mm", str(self.projector), "-t", str(self.llama_threads), "-np", "1", "-c", "4096", "--host", "127.0.0.1", "--port", str(self.llama_port)],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            # A session of its own is a priority group of its own (see _step_back).
            start_new_session=True,
        )
        self._step_back(self._child.pid)
        while True:
            if self._child.poll() is not None or time.time() - started > 180:
                self.load_error = f"llama-server did not start (exit {self._child.poll()})"
                self._set_state("FAILED", f"load: {self.load_error}")
                self.close()
                raise RuntimeError(self.load_error)
            try:
                probe = http.client.HTTPConnection("127.0.0.1", self.llama_port, timeout=2)
                probe.request("GET", "/health")
                if probe.getresponse().status == 200:
                    break
            except OSError:
                pass
            time.sleep(0.3)
        self.load_seconds = round(time.time() - started, 1)
        self._child_up.set()
        if self._paused_until > time.time():
            self._signal_child(signal.SIGSTOP)  # back in the middle of a pause: it still holds

    # Nobody is listening any more. llama.cpp looks for a closed connection only
    # between two pieces of sound, and on a CPU those are many seconds apart: it
    # kept all four cores for 1.5 to 25 s (over a minute in a conversation) on a
    # sentence nobody would hear, and the person's next words took 8 s to
    # transcribe instead of 1.4 (measured 2027-01-02). If hanging up did not stop
    # it, its process is ended; the weights stay in memory and it is back in ~2 s.
    def _still_working(self) -> bool:
        try:
            ask = http.client.HTTPConnection("127.0.0.1", self.llama_port, timeout=0.3)
            ask.request("GET", "/slots")
            return any(slot.get("is_processing") for slot in json.loads(ask.getresponse().read() or b"[]"))
        except (OSError, ValueError, http.client.HTTPException):
            return True  # too busy to answer

    def _stop_child(self) -> None:
        self._child_up.clear()  # nothing new goes to a process that may be ended
        with self._child_lock:
            time.sleep(0.15)
            if not self._still_working():
                self._child_up.set()
                return
            self.stopped_sentences += 1
            child, self._child = self._child, None
            if child and child.poll() is None:
                child.kill()  # asked politely it finishes its piece of sound first
                child.wait(5)
        threading.Thread(target=self._child_back, daemon=True).start()

    def _child_back(self) -> None:
        with self._child_lock:
            if self._child_up.is_set():
                return
            try:
                self._start_child()
            except Exception as exc:  # ensure_model() tries again, and says why
                sys.stderr.write(json.dumps({"event": "restart_failed", "error": str(exc)[:200]}) + "\n")

    def hush(self, ms: int) -> None:
        """Her ears go first: make no voice for `ms` (0: go on). It always goes on by itself."""
        ms = max(0, min(10_000, ms))
        self._paused_until = time.time() + ms / 1000
        self._signal_child(signal.SIGSTOP if ms else signal.SIGCONT)
        if ms:
            timer = threading.Timer(ms / 1000, self._go_on)
            timer.daemon = True
            timer.start()

    def _go_on(self) -> None:
        if time.time() >= self._paused_until - 0.01:
            self._signal_child(signal.SIGCONT)

    def _signal_child(self, sig: int) -> None:
        child = self._child
        # A process that is still loading is left alone: its start is timed.
        if child and child.poll() is None and (self._child_up.is_set() or sig == signal.SIGCONT):
            child.send_signal(sig)

    # Her fixed short sentences ("On it.") are generated once by the same model,
    # in the same voice, and kept on disk, so the first thing she says does not
    # wait for a slow processor. Such a reply is marked X-Lelu-Cached: 1, and
    # /health counts them apart from generated speech.
    def _phrase_file(self, text: str) -> Path:
        key = self._cache_key(text, self.config.cfg_value, self.phrase_steps)
        return self.config.cache_dir / "phrases" / f"{key[:32]}.pcm"

    def _prepare_phrases(self) -> None:
        listed = Path(__file__).with_name("phrases.txt")
        for text in listed.read_text().splitlines() if listed.exists() else []:
            text = text.strip()
            target = self._phrase_file(text)
            if not text or target.exists():
                continue
            # Somebody waiting to hear her always goes first.
            while self.pending:
                time.sleep(0.5)
            try:
                with self._generation_lock:
                    samples = self._generate(self, text, self.config.cfg_value, self.phrase_steps)
                target.parent.mkdir(parents=True, exist_ok=True)
                part = target.with_suffix(".part")
                part.write_bytes((np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2").tobytes())
                part.rename(target)
            except Exception as exc:
                sys.stderr.write(json.dumps({"event": "phrase_failed", "text": text, "error": str(exc)[:200]}) + "\n")
        sys.stderr.write(json.dumps({"event": "phrases_ready"}) + "\n")

    def _phrase(self, text: str, cfg_value, timesteps) -> "bytes | None":
        if cfg_value is not None or timesteps is not None:
            return None
        self.prepare_reference()
        path = self._phrase_file(text)
        return path.read_bytes() if path.exists() else None

    def prepared(self, text: str, cfg_value, timesteps) -> bool:
        return self._phrase(text, cfg_value, timesteps) is not None

    def stream_for(self, text, cfg_value=None, timesteps=None, cancelled=None):
        pcm = self._phrase(text, cfg_value, timesteps)
        if pcm is None:
            server._step_check.fn = cancelled
            try:
                yield from super().stream_for(text, cfg_value, timesteps, cancelled)
            finally:
                server._step_check.fn = None
            return
        self.served_from_cache += 1
        yield pcm

    def wav_for(self, text, cfg_value=None, timesteps=None, cancelled=None, use_cache=True):
        pcm = self._phrase(text, cfg_value, timesteps) if use_cache else None
        if pcm is None:
            return super().wav_for(text, cfg_value, timesteps, cancelled, use_cache)
        # No ensure_model(): a ready phrase must not wait for an engine that is
        # starting again ("One moment." came 12 s late for that).
        self.served_from_cache += 1
        samples = np.frombuffer(pcm, dtype="<i2").astype("float32") / 32768.0
        return self._wav_bytes(samples), {"cached": True, "ms": 0, "audioSeconds": round(len(samples) / SAMPLE_RATE, 2), "rtf": None}

    def _wav_bytes(self, samples) -> bytes:
        buffer = io.BytesIO()
        with wave.open(buffer, "wb") as out:
            out.setnchannels(1)
            out.setsampwidth(2)
            out.setframerate(SAMPLE_RATE)
            out.writeframes((np.clip(samples, -1.0, 1.0) * 32767.0).astype("<i2").tobytes())
        return buffer.getvalue()

    def _chunks(self, text: str, cfg_value: float, timesteps: int):
        """Float samples as llama.cpp produces them. Closing this stops the generation."""
        body = {
            "input": " ".join(text.split()), "speaker_ref_b64": self._reference_b64, "stream": True, "response_format": "pcm16",
            # One seed: the same sentence is said the same way, and her voice does not wander between sentences.
            "seed": 7, "flow_steps": timesteps, "cfg_scale": cfg_value,
        }
        if not self._child_up.wait(30):
            raise RuntimeError("the speech engine is not back yet")
        connection = http.client.HTTPConnection("127.0.0.1", self.llama_port, timeout=180)
        gone = getattr(server._step_check, "fn", None)
        over = threading.Event()
        stopped = threading.Event()

        def watch() -> None:
            while not over.wait(0.1):
                if gone():
                    stopped.set()
                    self._child_up.clear()
                    if connection.sock:
                        try:
                            connection.sock.shutdown(socket.SHUT_RDWR)
                        except OSError:
                            pass
                    self._stop_child()
                    return

        if gone is not None:
            threading.Thread(target=watch, daemon=True).start()
        finished = False
        try:
            connection.request("POST", "/tts", json.dumps(body), {"Content-Type": "application/json"})
            response = connection.getresponse()
            if response.status != 200:
                raise RuntimeError(f"llama.cpp answered {response.status}: {response.read(300)!r}")
            rest = b""
            while True:
                data = response.read1(65536)
                if not data:
                    break
                data = rest + data
                rest = data[len(data) // 2 * 2 :]
                yield np.frombuffer(data[: len(data) // 2 * 2], dtype="<i2").astype("float32") / 32768.0
            if stopped.is_set():
                raise server.Cancelled()
            finished = True
        except (OSError, http.client.HTTPException, RuntimeError):
            if stopped.is_set():
                raise server.Cancelled() from None
            raise
        finally:
            over.set()
            connection.close()
            # Left before the end (the client's socket broke on a write): the same stop.
            if not finished and not stopped.is_set():
                self._stop_child()

    def _generate(self, model, text: str, cfg_value: float, timesteps: int, streaming: bool = False):
        chunks = self._chunks(text, cfg_value, timesteps)
        if streaming:
            return chunks
        cancelled = getattr(server._step_check, "fn", None)
        parts = []
        try:
            for part in chunks:
                if cancelled and cancelled():
                    raise server.CancelledMidGeneration(len(parts))
                parts.append(part)
        finally:
            chunks.close()
        return np.concatenate(parts) if parts else np.zeros(0, dtype="float32")


if __name__ == "__main__":
    raise SystemExit(server.main(GgufEngine))
