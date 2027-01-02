#!/usr/bin/env python3
"""server_gguf.py against a stand-in llama-server: same contract, no weights.

    python services/voxcpm/test_gguf_engine.py
"""
import os
import socket
import sys
import tempfile
import threading
import time
import unittest
import wave
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

# Answers /tts with one 200 ms tone per word and writes down what it was asked.
FAKE = '''#!%s
import json, math, struct, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
LOG = %r
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        self.send_response(200); self.end_headers(); self.wfile.write(json.dumps([{"is_processing": True}]).encode() if H.deaf else b"{}")
    deaf = False
    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        words = body["input"].split()
        if words[0] == "Deaf":  # as the real one: busy, and no look at who is still there
            H.deaf = True; time.sleep(20)
        sent = 0
        self.send_response(200); self.end_headers()
        try:
            for _ in words:
                self.wfile.write(b"".join(struct.pack("<h", int(9000 * math.sin(i / 20))) for i in range(9600)))
                self.wfile.flush(); sent += 1; time.sleep(0.02)
        except OSError: pass
        open(LOG, "a").write(json.dumps({"input": body["input"], "steps": body["flow_steps"], "seed": body["seed"], "ref": len(body["speaker_ref_b64"]), "sent": sent, "words": len(words)}) + "\\n")
ThreadingHTTPServer(("127.0.0.1", int(sys.argv[sys.argv.index("--port") + 1])), H).serve_forever()
'''


class GgufEngineTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.folder = tempfile.TemporaryDirectory()
        root = Path(cls.folder.name)
        cls.log = root / "asked.jsonl"
        (root / "llama-server").write_text(FAKE % (sys.executable, str(cls.log)))
        (root / "llama-server").chmod(0o755)
        for name in ("VoxCPM2-Q8_0.gguf", "mmproj-VoxCPM2-Q8_0.gguf"):
            (root / name).touch()
        with socket.socket() as probe:
            probe.bind(("127.0.0.1", 0))
            port = probe.getsockname()[1]
        os.environ.update(VOXCPM_GGUF_DIR=str(root), VOXCPM_LLAMA_PORT=str(port), VOXCPM_CACHE_DIR=str(root / "cache"))
        os.environ.pop("VOXCPM_LLAMA_SERVER", None)
        import server
        import server_gguf
        cls.engine = server_gguf.GgufEngine(server.Config())
        cls.engine.ensure_model()
        cls.phrases = [line.strip() for line in (HERE / "phrases.txt").read_text().splitlines() if line.strip()]
        end = time.time() + 40
        while time.time() < end and not all(cls.engine._phrase_file(text).exists() for text in cls.phrases):
            time.sleep(0.1)

    @classmethod
    def tearDownClass(cls):
        cls.engine.close()
        cls.folder.cleanup()

    def asked(self):
        import json
        return [json.loads(line) for line in self.log.read_text().splitlines()]

    def test_ready_only_after_real_sound(self):
        self.assertEqual(self.engine.state, "READY")
        self.assertTrue(self.engine.selftest_result["ok"])

    def test_every_sentence_uses_her_recording_and_one_seed(self):
        list(self.engine.stream_for("A new sentence about hills."))
        asked = self.asked()
        self.assertEqual({entry["seed"] for entry in asked}, {7})
        self.assertEqual(len({entry["ref"] for entry in asked}), 1)
        self.assertGreater(asked[0]["ref"], 100_000)  # five seconds of her, not an empty clip

    def test_sound_arrives_before_the_sentence_is_finished(self):
        started = time.time()
        stream = self.engine.stream_for(" ".join(["word"] * 50))
        next(stream)
        first = time.time() - started
        rest = sum(len(part) for part in stream)
        self.assertGreater(rest, 0)
        self.assertLess(first, (time.time() - started) / 2)

    def test_hanging_up_on_her_stops_the_generation(self):
        # Barge-in, as the app does it: the listener closes the request.
        import http.client
        import json
        import server
        handler = type("Bound", (server.Handler,), {"engine": self.engine, "token": ""})
        web = server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        threading.Thread(target=web.serve_forever, daemon=True).start()
        try:
            call = http.client.HTTPConnection("127.0.0.1", web.server_address[1], timeout=10)
            call.request("POST", "/v1/audio/speech", json.dumps({"text": " ".join(["a"] * 200), "stream": True, "response_format": "pcm"}), {"Content-Type": "application/json"})
            reply = call.getresponse()
            self.assertEqual(reply.status, 200)
            self.assertTrue(reply.read(4000))
            reply.close()
            call.close()
            self._stopped_early()
        finally:
            web.shutdown()
            web.server_close()

    def test_an_engine_that_works_on_for_nobody_is_ended_and_comes_back(self):
        import server
        before = self.engine._child.pid
        gone = threading.Event()
        threading.Timer(0.4, gone.set).start()
        started = time.time()
        with self.assertRaises(server.Cancelled):
            list(self.engine.stream_for("Deaf to everybody.", cancelled=gone.is_set))
        self.assertLess(time.time() - started, 2)
        # What she has ready is said without waiting for it; a new sentence is made by the new one.
        self.assertTrue(list(self.engine.stream_for(self.phrases[0])))
        self.assertTrue(list(self.engine.stream_for("She is back.")))
        self.assertNotEqual(self.engine._child.pid, before)

    def test_her_ears_go_first_and_her_voice_goes_on_by_itself(self):
        state = lambda: Path(f"/proc/{self.engine._child.pid}/stat").read_text().rsplit(")", 1)[1].split()[0]
        self.engine.hush(300)
        time.sleep(0.1)
        self.assertEqual(state(), "T")
        time.sleep(0.5)
        self.assertNotEqual(state(), "T")
        self.engine.hush(5000)
        self.engine.hush(0)
        time.sleep(0.05)
        self.assertNotEqual(state(), "T")

    def test_a_ready_phrase_does_not_wait_for_an_engine_that_is_away(self):
        self.engine._child_up.clear()
        try:
            started = time.time()
            self.assertTrue(list(self.engine.stream_for(self.phrases[0])))
            self.assertGreater(len(self.engine.wav_for(self.phrases[0])[0]), 1000)
            self.assertLess(time.time() - started, 1)
            # …nor on the way the app asks for it (that way waited 28 s in a live run).
            import http.client, json, server
            handler = type("Bound", (server.Handler,), {"engine": self.engine, "token": ""})
            web = server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
            threading.Thread(target=web.serve_forever, daemon=True).start()
            try:
                ask = http.client.HTTPConnection("127.0.0.1", web.server_address[1], timeout=5)
                ask.request("POST", "/v1/audio/speech", json.dumps({"input": self.phrases[0], "response_format": "pcm", "stream": True}), {"Content-Type": "application/json"})
                answer = ask.getresponse()
                self.assertEqual((answer.status, answer.getheader("X-Lelu-Cached"), answer.getheader("X-Sample-Rate")), (200, "1", "48000"))
                self.assertGreater(len(answer.read()), 1000)
            finally:
                web.shutdown()
            self.assertLess(time.time() - started, 2)
        finally:
            self.engine._child_up.set()

    def _stopped_early(self):
        end = time.time() + 10
        cut = []
        while time.time() < end and not cut:
            cut = [entry for entry in self.asked() if entry["words"] == 200]
            time.sleep(0.1)
        self.assertLess(cut[0]["sent"], 200)

    def test_prepared_phrases_are_hers_and_say_they_are_prepared(self):
        before = len(self.asked())
        for text in self.phrases:
            self.assertTrue(self.engine.prepared(text, None, None), text)
            self.assertGreater(sum(len(part) for part in self.engine.stream_for(text)), 1000)
        self.assertEqual(len(self.asked()), before)
        self.assertFalse(self.engine.prepared("Something nobody prepared.", None, None))
        made = [entry for entry in self.asked() if entry["input"] in self.phrases]
        self.assertEqual({entry["steps"] for entry in made}, {8})

    def test_wav_is_48k_mono(self):
        import io
        data, _ = self.engine.wav_for("One plain sentence.", use_cache=False)[:2]
        with wave.open(io.BytesIO(data)) as clip:
            self.assertEqual((clip.getframerate(), clip.getnchannels()), (48000, 1))


if __name__ == "__main__":
    unittest.main()
