"""
Speaker consistency of repeated VoxCPM2 renders.

Two measurements on every WAV in --dir:

1. Speaker similarity (WavLM x-vector, `microsoft/wavlm-base-plus-sv`, cosine)
   to HELD-OUT parts of LÉLU's reference recording (12-30 s and 30-48 s; the
   model is conditioned only on the first 12 s), and between renders of the
   same sentence (start, repeat, and after ten turns).

2. Audio fingerprint, independent of any model: median pitch (F0, pYIN),
   pitch spread (IQR), spectral centroid, and a mean-MFCC vector whose cosine
   says whether the timbre is the same.

    .venv-voxcpm/bin/python services/voxcpm/score_consistency.py --dir <wavs> --out <json>
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
REFERENCE = ROOT / "services" / "voice-reference" / "lelu-voice-reference.m4a"
NAME = re.compile(r"^(start|after)-(s\d+|long\d+)-(\d)\.wav$")
SR = 16000


def load16k(path: Path, start: float | None = None, dur: float | None = None):
    import soundfile as sf

    with tempfile.NamedTemporaryFile(suffix=".wav") as tmp:
        cmd = ["ffmpeg", "-v", "error", "-y"]
        if start is not None:
            cmd += ["-ss", str(start)]
        if dur is not None:
            cmd += ["-t", str(dur)]
        cmd += ["-i", str(path), "-ac", "1", "-ar", str(SR), tmp.name]
        subprocess.run(cmd, check=True)
        audio, _ = sf.read(tmp.name, dtype="float32")
    return audio


def cosine(a, b) -> float:
    import numpy as np

    a = np.asarray(a, dtype="float64")
    b = np.asarray(b, dtype="float64")
    denom = float(np.linalg.norm(a) * np.linalg.norm(b))
    return float(a @ b / denom) if denom else 0.0


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", required=True)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()

    import librosa
    import numpy as np
    import torch
    from transformers import AutoFeatureExtractor, WavLMForXVector

    extractor = AutoFeatureExtractor.from_pretrained("microsoft/wavlm-base-plus-sv")
    model = WavLMForXVector.from_pretrained("microsoft/wavlm-base-plus-sv").eval()

    def embed(audio):
        inputs = extractor(audio, sampling_rate=SR, return_tensors="pt", padding=True)
        with torch.inference_mode():
            vector = model(**inputs).embeddings[0]
        return torch.nn.functional.normalize(vector, dim=-1)

    def fingerprint(audio):
        # pYIN occasionally locks to a sub-harmonic (it reported 66 Hz at the
        # floor for one render); YIN with a speech range is steadier and is
        # read only on frames with real energy (not the silence at the edges).
        f0 = librosa.yin(audio, fmin=80, fmax=420, sr=SR, frame_length=1024, hop_length=256)
        rms = librosa.feature.rms(y=audio, frame_length=1024, hop_length=256)[0]
        gate = rms > max(0.01, 0.15 * float(np.percentile(rms, 95)))
        n = min(len(f0), len(gate))
        f0v = f0[:n][gate[:n]]
        centroid = librosa.feature.spectral_centroid(y=audio, sr=SR)[0]
        mfcc = librosa.feature.mfcc(y=audio, sr=SR, n_mfcc=20, n_fft=1024, hop_length=256)
        return {
            "f0MedianHz": round(float(np.median(f0v)), 1) if len(f0v) else None,
            "f0IqrHz": round(float(np.percentile(f0v, 75) - np.percentile(f0v, 25)), 1) if len(f0v) else None,
            "centroidMedianHz": round(float(np.median(centroid)), 1),
            "mfccMean": [round(float(x), 3) for x in mfcc.mean(axis=1)],
            "mfccStd": [round(float(x), 3) for x in mfcc.std(axis=1)],
        }

    held = [embed(load16k(REFERENCE, 12, 18)), embed(load16k(REFERENCE, 30, 18))]
    ceiling = float(held[0] @ held[1])

    rows = {}
    for wav in sorted(Path(args.dir).glob("*.wav")):
        match = NAME.match(wav.name)
        if not match:
            continue
        phase, label, rep = match.groups()
        audio = load16k(wav)
        vector = embed(audio)
        sim = sum(float(vector @ h) for h in held) / len(held)
        fp = fingerprint(audio)
        rows[wav.name] = {
            "phase": phase,
            "label": label,
            "rep": int(rep),
            "seconds": round(len(audio) / SR, 2),
            "speakerSimilarityToReference": round(sim, 4),
            **fp,
            "_vector": vector,
        }

    def group(label):
        return [name for name, row in rows.items() if row["label"] == label]

    def pair(names, field):
        out = []
        for i, a in enumerate(names):
            for b in names[i + 1:]:
                if field == "wavlm":
                    out.append({"a": a, "b": b, "cosine": round(float(rows[a]["_vector"] @ rows[b]["_vector"]), 4)})
                elif field == "mfcc":
                    out.append({"a": a, "b": b, "cosine": round(cosine(rows[a]["mfccMean"], rows[b]["mfccMean"]), 4)})
                elif field == "pitch":
                    fa, fb = rows[a]["f0MedianHz"], rows[b]["f0MedianHz"]
                    delta = round(fb - fa, 1) if fa and fb else None
                    out.append({"a": a, "b": b, "deltaHz": delta, "deltaSemitones": round(12 * np.log2(fb / fa), 2) if fa and fb else None})
                elif field == "centroid":
                    ca, cb = rows[a]["centroidMedianHz"], rows[b]["centroidMedianHz"]
                    out.append({"a": a, "b": b, "deltaHz": round(cb - ca, 1)})
        return out

    checks = {}
    for label in ["s1", "s2", "s3"]:
        names = group(label)
        if len(names) < 2:
            continue
        checks[label] = {
            "renders": names,
            "wavlmPairwise": pair(names, "wavlm"),
            "mfccCosine": pair(names, "mfcc"),
            "pitch": pair(names, "pitch"),
            "centroid": pair(names, "centroid"),
        }
    for phase in ["start", "after"]:
        first, last = f"{phase}-long1-{'1' if phase == 'start' else '2'}.wav", f"{phase}-long6-{'1' if phase == 'start' else '2'}.wav"
        if first in rows and last in rows:
            checks[f"longAnswer-{phase}"] = {
                "first": first,
                "last": last,
                "wavlmCosine": round(float(rows[first]["_vector"] @ rows[last]["_vector"]), 4),
                "mfccCosine": round(cosine(rows[first]["mfccMean"], rows[last]["mfccMean"]), 4),
                "pitchDeltaHz": round(rows[last]["f0MedianHz"] - rows[first]["f0MedianHz"], 1),
                "pitchDeltaSemitones": round(12 * float(np.log2(rows[last]["f0MedianHz"] / rows[first]["f0MedianHz"])), 2),
                "centroidDeltaHz": round(rows[last]["centroidMedianHz"] - rows[first]["centroidMedianHz"], 1),
            }
    longNames = [f"start-long{i}-1.wav" for i in range(1, 7)]
    if all(n in rows for n in longNames):
        checks["longAnswer-allSix"] = {
            "wavlmToFirst": [round(float(rows[n]["_vector"] @ rows[longNames[0]]["_vector"]), 4) for n in longNames],
            "f0MedianHz": [rows[n]["f0MedianHz"] for n in longNames],
            "centroidMedianHz": [rows[n]["centroidMedianHz"] for n in longNames],
            "mfccCosineToFirst": [round(cosine(rows[n]["mfccMean"], rows[longNames[0]]["mfccMean"]), 4) for n in longNames],
        }

    # Start vs end of ONE long answer: the s2 sentence is 117 characters and
    # ~8 s long in a single generation. Split each render in half and compare
    # the two halves (same speaker/tone at the start and at the end?).
    half = {}
    for name, row in rows.items():
        if row["label"] != "s2":
            continue
        audio = load16k(Path(args.dir) / name)
        mid = len(audio) // 2
        half[name] = {
            "firstHalf": {"f0": fingerprint(audio[:mid]), "vector": embed(audio[:mid])},
            "secondHalf": {"f0": fingerprint(audio[mid:]), "vector": embed(audio[mid:])},
        }
    for name, h in half.items():
        a, b = h["firstHalf"], h["secondHalf"]
        fa, fb = a["f0"]["f0MedianHz"], b["f0"]["f0MedianHz"]
        checks[f"longAnswerStartEnd-{name}"] = {
            "wavlmCosine": round(float(a["vector"] @ b["vector"]), 4),
            "mfccCosine": round(cosine(a["f0"]["mfccMean"], b["f0"]["mfccMean"]), 4),
            "firstHalfF0Hz": fa,
            "secondHalfF0Hz": fb,
            "pitchDeltaHz": round(fb - fa, 1) if fa and fb else None,
            "pitchDeltaSemitones": round(12 * float(np.log2(fb / fa)), 2) if fa and fb else None,
            "centroidDeltaHz": round(b["f0"]["centroidMedianHz"] - a["f0"]["centroidMedianHz"], 1),
        }

    for row in rows.values():
        row.pop("_vector", None)
    result = {
        "model": "microsoft/wavlm-base-plus-sv + librosa YIN/MFCC fingerprint",
        "reference": str(REFERENCE.relative_to(ROOT)),
        "heldOut": ["12-30 s", "30-48 s"],
        "ceilingHerOwnRecording": round(ceiling, 4),
        "rows": rows,
        "checks": checks,
    }
    Path(args.out).write_text(json.dumps(result, indent=1))
    print(json.dumps({"ceilingHerOwnRecording": round(ceiling, 4), "files": len(rows)}, indent=1))
    for label in ["s1", "s2", "s3"]:
        if label in checks:
            c = checks[label]
            print(label, "wavlm", [p["cosine"] for p in c["wavlmPairwise"]], "pitchHz", [p["deltaHz"] for p in c["pitch"]], "centroidHz", [p["deltaHz"] for p in c["centroid"]])
    for key, value in checks.items():
        if key.startswith("longAnswer-"):
            print(key, json.dumps({k: v for k, v in value.items() if k not in ("first", "last")}))
    return 0


if __name__ == "__main__":
    sys.exit(main())
