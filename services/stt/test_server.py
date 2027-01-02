"""Her ears answer on the first try, and a looping decode is not taken for words.
Run: .venv-stt/bin/python services/stt/test_server.py"""
import types
import unittest

import server


class Whisper:
    def __init__(self, *segments):
        self.segments = [types.SimpleNamespace(text=t, compression_ratio=c) for t, c in segments]

    def transcribe(self, audio, **options):
        self.options = options
        return iter(self.segments), types.SimpleNamespace(language="en")


class Ears(unittest.TestCase):
    def hear(self, *segments):
        engine = server.ENGINE
        engine.model = Whisper(*segments)
        original, server.decode_16k = server.decode_16k, lambda body, suffix: [0.0] * 16000
        try:
            return engine.transcribe(b"", ".wav", "en")["text"], engine.model.options
        finally:
            server.decode_16k = original

    def test_one_try_and_her_name(self):
        text, options = self.hear((" Hi, LÉLU,", 1.0), (" can you hear me?", 1.1))
        self.assertEqual(text, "Hi, LÉLU, can you hear me?")
        self.assertEqual(options["temperature"], 0.0)
        self.assertEqual(options["hotwords"], "LÉLU")

    def test_a_phrase_going_round_is_dropped(self):
        self.assertEqual(self.hear((" put away the others," * 40, 18.0))[0], "")


if __name__ == "__main__":
    unittest.main()
