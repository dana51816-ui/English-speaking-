# Pre-recorded audio for WORDPLAY (M6.1): every English line the app speaks, in natural American English.
# Voice model: Kokoro-82M (Apache-2.0 weights, https://huggingface.co/hexgrad/Kokoro-82M), run locally, no cost.
# Output: <app>/audio/<pack>.json  { "voice|text": "<base64 mp3>" }  one pack per content file, plus "common".
# Keys are normalized exactly as in ui.js (U.akey): braces removed, whitespace collapsed, trimmed.
# Run (Python 3.12 venv with kokoro + soundfile, ffmpeg on PATH):
#   HF_HUB_DISABLE_XET=1 python tools/gen-audio.py <appDir> <cacheDir>
import os, re, sys, json, base64, hashlib, subprocess

APP, CACHE = sys.argv[1], sys.argv[2]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(CACHE, exist_ok=True)

# one voice per role; characters each have their own
VOICE = {"n": "af_heart", "me": "af_bella", "la": "af_nicole", "lb": "am_michael",
         "sam": "am_michael", "leo": "am_puck", "ben": "am_fenrir", "mia": "af_sarah", "ava": "af_kore", "noa": "af_aoede"}

def norm(t): return re.sub(r"\s+", " ", re.sub(r"[{}]", "", t)).strip()

packs = {}
def add(pack, v, t):
    t = norm(t)
    if t: packs.setdefault(pack, set()).add((v, t))

course = json.load(open(os.path.join(APP, "content", "course.json")))
for f in course["itemFiles"]:
    pk = f.rsplit(".", 1)[0]
    d = json.load(open(os.path.join(APP, "content", f)))
    for i in (d["items"] if isinstance(d, dict) else d):
        add(pk, "n", i["en"])
        for e in i.get("examples", []): add(pk, "n", e["s"])
        cv = i.get("conv")
        if cv:
            for l in cv["lines"]: add(pk, "me" if l["who"] == "me" else cv["with"], l["t"])
        lu = i.get("lu")
        if lu:
            for l in lu["lines"]: add(pk, "l" + l.get("v", "a"), l["t"])
        sy = i.get("say")
        if sy:
            for o in sy["opts"]:
                if o.get("ok"): add(pk, "n", o["t"])
# hotspot scenes (exercises.js) and the sound check
ex = open(os.path.join(ROOT, "app", "js", "exercises.js")).read()
for m in re.finditer(r'en:\s*"([^"]+)"', ex): add("common", "n", m.group(1))
add("common", "n", "This is a sound check. If you can hear me, everything works.")

total = sum(len(s) for s in packs.values()); print("lines", total, flush=True)
from kokoro import KPipeline
import numpy as np, soundfile as sf
pipe = KPipeline(lang_code="a")

def clip(v, t):
    h = hashlib.sha1((VOICE[v] + "|" + t).encode()).hexdigest()[:16]
    mp3 = os.path.join(CACHE, h + ".mp3")
    if not os.path.exists(mp3):
        # very short lines (single words) come out clipped, so they get a closing period for a natural fall
        say = t if len(t) > 12 or t[-1] in ".?!" else t + "."
        a = np.concatenate([r.audio.numpy() for r in pipe(say, voice=VOICE[v], speed=1.0)])
        a = np.concatenate([np.zeros(1200, dtype=a.dtype), a, np.zeros(2400, dtype=a.dtype)])  # 50 ms lead-in, 100 ms tail
        wav = mp3[:-4] + ".wav"; sf.write(wav, a, 24000)
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", wav, "-ac", "1", "-ar", "24000", "-b:a", "48k", mp3], check=True)
        os.remove(wav)
    return mp3

n = 0
os.makedirs(os.path.join(APP, "audio"), exist_ok=True)
index = {}
for pk, lines in sorted(packs.items()):
    out = {}
    for v, t in sorted(lines):
        out[v + "|" + t] = base64.b64encode(open(clip(v, t), "rb").read()).decode()
        n += 1
        if n % 100 == 0: print(n, "/", total, flush=True)
    json.dump(out, open(os.path.join(APP, "audio", pk + ".json"), "w"), separators=(",", ":"))
    index[pk] = len(out)
    print(pk, len(out), os.path.getsize(os.path.join(APP, "audio", pk + ".json")) // 1024, "KB", flush=True)
names = sorted(index); keys = {}
for i, pk in enumerate(names):
    for k in json.load(open(os.path.join(APP, "audio", pk + ".json"))): keys[k] = i
json.dump({"voices": VOICE, "packs": names, "keys": keys}, open(os.path.join(APP, "audio", "index.json"), "w"), separators=(",", ":"), ensure_ascii=False)
print("done", n)
