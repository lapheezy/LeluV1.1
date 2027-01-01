/**
 * Talking with her through VoxCPM2, where the worker is slower than speech.
 *
 *   · a slow worker is sent one sentence at a time, a fast one joined sentences
 *   · with her own voice there, a recorded sentence is a turn and the
 *     microphone stays on; without a voice it goes to the composer
 *   · the llama.cpp worker itself (services/voxcpm/test_gguf_engine.py), when a
 *     Python with numpy is there (VOXCPM_TEST_PYTHON)
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";

import VoiceEngine, { segmentsForVoice } from "../src/core/voice/VoiceEngine";

test("a worker slower than speech gets one sentence at a time, and no word is lost", () => {
  const text = "On it. The Prodigy costs $2,395. Ms. Lee rode it up a 15.5 percent hill! Did it overheat? No.";
  const slow = segmentsForVoice(text, 5.3);
  assert.equal(slow[0], "On it.");
  assert.equal(slow.join(" "), text);
  assert.ok(segmentsForVoice(text, 0.4).length < slow.length, "a fast worker should get longer passages");
  assert.deepEqual(segmentsForVoice(text, null), segmentsForVoice(text, 0.4));
});

/** The engine in the middle of a recorded conversation: only the microphone and the transcriber are stood in for. */
function listening(hasVoice: boolean) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const engine = Object.create(VoiceEngine.prototype) as any;
  const log = { turns: [] as string[], composer: [] as string[], stopped: 0 };
  Object.assign(engine, {
    sessionEpoch: 1, _turn: null, _state: { active: true, phase: "listening" }, whisperFallbackActive: true, transcriptionsInFlight: 0,
    transcriptChain: Promise.resolve(), lastSpokenText: "", bargeIns: 0, elevenLabs: hasVoice,
    composerTranscriptListeners: new Set([(text: string) => log.composer.push(text)]),
    probeElevenLabs: async () => undefined, patchDiagnostics: () => undefined, updateState: () => undefined, emitInterim: () => undefined,
    isSpeaking: () => false, settleHold: () => undefined, stopWhisperFallback: () => undefined,
    stop: () => { log.stopped += 1; engine._state = { active: false, phase: "idle" }; },
    addTurnSegment: (text: string) => log.turns.push(text),
    transcribeUtterance: async (chunk: string) => ({ text: chunk, provenance: { source: "groq-whisper" } }),
  });
  return { engine, log };
}

test("with her voice there, the microphone stays on from sentence to sentence", async () => {
  const { engine, log } = listening(true);
  for (const words of ["Research electric bikes.", "And solar panels.", "Stop."]) engine.transcribeInOrder(words, Date.now());
  await engine.transcriptChain;
  assert.deepEqual(log.turns, ["Research electric bikes.", "And solar panels.", "Stop."]);
  assert.equal(log.stopped, 0);
  assert.deepEqual(log.composer, []);
});

test("without a voice to answer with, the words still go to the composer first", async () => {
  const { engine, log } = listening(false);
  engine.transcribeInOrder("Research electric bikes.", Date.now());
  await engine.transcriptChain;
  assert.deepEqual(log.composer, ["Research electric bikes."]);
  assert.equal(log.stopped, 1);
  assert.deepEqual(log.turns, []);
});

const python = process.env.VOXCPM_TEST_PYTHON ?? "python3";
const ready = spawnSync(python, ["-c", "import numpy"]).status === 0 && spawnSync("ffmpeg", ["-version"]).status === 0;
test("the llama.cpp worker keeps the worker contract", { skip: ready ? false : "needs ffmpeg and a Python with numpy (VOXCPM_TEST_PYTHON)" }, () => {
  const run = spawnSync(python, ["services/voxcpm/test_gguf_engine.py"], { encoding: "utf8", timeout: 90_000 });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stderr, /\nOK/);
});
