"""Run one real image-to-3D generation on a public, free, hosted GPU.

The engine runs on Hugging Face's shared ZeroGPU hardware, not on this machine
and not on Heru's machine. No account, key or card is used. Every run writes a
JSON record with the wall time, the engine, the space and the exact result, so
the benchmark report can only quote measured numbers.

    python run_engine.py --engine trellis2 --image ref/reference-pendant-front.png \
        --out models/pendant-trellis2.glb
"""

import argparse
import json
import os
import shutil
import sys
import time
import traceback

from gradio_client import Client, handle_file

HERE = os.path.dirname(os.path.abspath(__file__))
LOGS = os.path.join(HERE, "logs")
MODELS = os.path.join(HERE, "models")

# engine id -> (space, api endpoint, call style)
ENGINES = {
    "trellis2": ("microsoft/TRELLIS.2", "/generate_glb", "trellis2"),
    "trellis2_fast": ("microsoft/TRELLIS.2", "/start_generation", "trellis2_fast"),
    "hunyuan21": ("tencent/Hunyuan3D-2.1", "/generation_all", "hunyuan21"),
    "hunyuan2": ("tencent/Hunyuan3D-2", "/generation_all", "hunyuan2"),
    "triposr": ("stabilityai/TripoSR", None, "triposr"),
    "triposr_alt": ("cocktailpeanut/TripoSR", None, "triposr"),
    "trellis_comm": ("trellis-community/TRELLIS", "/generate_and_extract_glb", "trellis_comm"),
    "trellis2_text": ("prithivMLmods/TRELLIS.2-Text-to-3D", "/generate_3d", "trellis2_text"),
}


def first_file(result):
    """The first local file path inside whatever gradio returned."""
    if isinstance(result, str):
        return result
    if isinstance(result, dict):
        for key in ("path", "value", "name"):
            if key in result and isinstance(result[key], str):
                return result[key]
        for value in result.values():
            got = first_file(value)
            if got:
                return got
    if isinstance(result, (list, tuple)):
        for value in result:
            got = first_file(value)
            if got:
                return got
    return None


def run(engine, image, out_path, extra):
    space, api, style = ENGINES[engine]
    record = {
        "engine": engine, "space": space, "api": api, "image": image,
        "started_utc": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "host": "huggingface.co ZeroGPU (shared A10G), remote",
    }
    t0 = time.time()
    try:
        client = Client(space, verbose=False)
        kwargs = dict(extra)
        if style == "trellis2":
            result = client.predict(image=handle_file(image), **kwargs, api_name=api)
        elif style == "trellis2_fast":
            # the space's quick path: seed, then a second call collects the GLB
            result = client.predict(randomize_seed=True, seed=1, api_name="/start_generation")
            result = client.predict(image=handle_file(image), **kwargs, api_name="/generate_glb")
        elif style == "hunyuan21":
            result = client.predict(image=handle_file(image), **kwargs, api_name=api)
        elif style == "hunyuan2":
            result = client.predict(caption="", image=handle_file(image), **kwargs, api_name=api)
        elif style in ("trellis_comm", "trellis2_text"):
            result = client.predict(image=handle_file(image), **kwargs, api_name=api)
        else:
            result = client.predict(image=handle_file(image), **kwargs)
        elapsed = time.time() - t0
        src = first_file(result)
        record.update({"ok": True, "seconds": round(elapsed, 2), "raw": str(result)[:4000],
                       "source_file": src})
        if src and os.path.exists(src) and src.lower().endswith((".glb", ".gltf")):
            os.makedirs(os.path.dirname(out_path) or MODELS, exist_ok=True)
            shutil.copyfile(src, out_path)
            record["saved"] = out_path
            record["bytes"] = os.path.getsize(out_path)
        else:
            record["ok"] = False
            record["error"] = "result was not a GLB file: %r" % (src,)
    except Exception as exc:  # recorded, never hidden
        record.update({"ok": False, "seconds": round(time.time() - t0, 2),
                       "error": type(exc).__name__ + ": " + str(exc)[:2000],
                       "trace": traceback.format_exc()[-3000:]})
    os.makedirs(LOGS, exist_ok=True)
    log = os.path.join(LOGS, os.path.basename(out_path).replace(".glb", "") + ".json")
    with open(log, "w") as handle:
        json.dump(record, handle, indent=1)
    print(json.dumps({k: record[k] for k in ("engine", "ok", "seconds") if k in record})
          + ("  " + record.get("error", "") if not record["ok"] else "  -> " + str(record.get("saved"))))
    return 0 if record["ok"] else 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--engine", required=True, choices=sorted(ENGINES))
    ap.add_argument("--image", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--extra", default="{}", help="JSON of extra endpoint arguments")
    args = ap.parse_args()
    sys.exit(run(args.engine, args.image, args.out, json.loads(args.extra)))


if __name__ == "__main__":
    main()
