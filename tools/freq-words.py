# Word frequency for single-word items only, from wordfreq 3.1.1 (Robyn Speer).
# Licenses (checked in the package itself): code Apache-2.0; data CC BY-SA 4.0; includes SUBTLEX (Brysbaert et al.),
# used with credit as the package's terms require. English data mixes spoken sources (subtitles, social media) and
# written ones (Wikipedia, news, books). Multi-word expressions get no frequency: wordfreq only estimates them from
# their words and says it over-estimates uncommon combinations, so they are left as "not measured".
# Run (in a venv with wordfreq==3.1.1): python tools/freq-words.py app-m5/content
import json, os, sys
from wordfreq import zipf_frequency
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
cdir = os.path.join(root, sys.argv[1] if len(sys.argv) > 1 else "app-m5/content")
course = json.load(open(os.path.join(cdir, "course.json"), encoding="utf-8"))
# a hyphenated word is two tokens for wordfreq (an estimate again); and where the taught sense is a minor sense of a very
# common form, the number would describe the other sense, so these are left unmeasured too
SENSE = {"down", "broke", "ghost", "cc", "bail", "pitch", "terms", "freeze", "draft", "launch", "stretch"}
out, skipped = {}, 0
for f in course["itemFiles"]:
    p = os.path.join(cdir, f) if os.path.exists(os.path.join(cdir, f)) else os.path.join(root, "app/content", f)
    for it in json.load(open(p, encoding="utf-8"))["items"]:
        w = it["en"].strip()
        if " " in w or "-" in w or "'" in w or it.get("type") not in ("word", "slang") or it["id"] in SENSE:
            skipped += 1; continue
        z = zipf_frequency(w, "en")
        if z > 0: out[it["id"]] = round(z, 2)
meta = {"source": "wordfreq 3.1.1 (Robyn Speer), zipf scale, English", "license": "data CC BY-SA 4.0; includes SUBTLEX word lists by Marc Brysbaert et al., freely available data", "scope": "single words only (not hyphenated); frequency of the word form across its senses; mixed spoken and written English", "unmeasured": "multi-word expressions, hyphenated words, and words whose taught sense is a minor sense of a common form", "items": out}
json.dump(meta, open(os.path.join(cdir, "freq.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(len(out), "words measured,", skipped, "items left unmeasured")
