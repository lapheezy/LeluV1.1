#!/usr/bin/env python3
"""Efficiency pass for the VoxCPM2 sidecar (HTTP only, stdlib).

Measures, against a running services/voxcpm/server.py:
  - first sentence, then 3 different sentences of about the same length
  - repeated sentence (cache hit)
  - 5 concurrent requests past VOXCPM_MAX_QUEUE (expect 503)
  - /health before and after (load time, memory, RTF, threads)
Writes JSON to stdout.
"""
import json
import sys
import threading
import time
import urllib.error
import urllib.request

BASE = "http://127.0.0.1:8788"
OUT = sys.argv[1] if len(sys.argv) > 1 else None


def get_health():
    with urllib.request.urlopen(BASE + "/health", timeout=30) as r:
        return json.loads(r.read())


def speak(text):
    body = json.dumps({"input": text, "response_format": "wav"}).encode()
    req = urllib.request.Request(BASE + "/v1/audio/speech", data=body, method="POST")
    req.add_header("Content-Type", "application/json")
    started = time.time()
    try:
        with urllib.request.urlopen(req, timeout=600) as r:
            audio = r.read()
            headers = dict(r.headers)
            status = r.status
    except urllib.error.HTTPError as e:
        return {"text": text, "status": e.code, "wallMs": int((time.time() - started) * 1000),
                "body": e.read().decode(errors="replace")[:300]}
    return {
        "text": text,
        "status": status,
        "wallMs": int((time.time() - started) * 1000),
        "bytes": len(audio),
        "synthesisMs": int(headers.get("X-Lelu-Synthesis-Ms", 0) or 0),
        "audioSeconds": float(headers["X-Lelu-Audio-Seconds"]) if headers.get("X-Lelu-Audio-Seconds") else None,
        "rtf": float(headers["X-Lelu-Rtf"]) if headers.get("X-Lelu-Rtf") else None,
        "cached": headers.get("X-Lelu-Cached"),
        "engine": headers.get("X-Lelu-Engine"),
        "voice": headers.get("X-Lelu-Voice"),
    }


FIRST = "Hello. I am Lélu, and this is my own voice."
SAME_LENGTH = [
    "Good evening. I am Lélu, and I am glad you are here.",
    "The stars are bright tonight, and the air is very still.",
    "I can hear the wind outside, and it sounds like a song.",
]


def main():
    report = {"healthBefore": get_health(), "sentences": [], "cacheHit": None, "queueTest": None}
    report["sentences"].append(speak(FIRST))
    for text in SAME_LENGTH:
        report["sentences"].append(speak(text))
    report["cacheHit"] = speak(FIRST)

    # Queue bound: 5 at once against the default max_queue=4.
    results = [None] * 5
    barrier = threading.Barrier(5)

    def worker(i):
        barrier.wait()
        results[i] = speak(f"Queue probe number {i + 1}.")

    threads = [threading.Thread(target=worker, args=(i,)) for i in range(5)]
    for t in threads:
        t.start()
    for t in threads:
        t.join()
    report["queueTest"] = results
    report["healthAfter"] = get_health()
    payload = json.dumps(report, indent=2)
    if OUT:
        with open(OUT, "w") as f:
            f.write(payload + "\n")
    print(payload)


if __name__ == "__main__":
    main()
